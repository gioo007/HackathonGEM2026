import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CheckinResponse, VisitorSession } from '@gem/shared';
import { apiClient } from '../api/client.js';
import { useI18n } from '../i18n.js';
import {
  BASE_HALL_HEIGHT_M,
  BASE_HALL_WIDTH_M,
  bearingInHall,
  DEFAULT_VIRTUAL_ARTIFACTS,
  distMeters,
  formatShortMeters,
  normalizeDeg,
  relativeDirectionHint,
  resolveArtifactById,
  ROOM_SCALE_CONFIG,
  scalePoint,
  smoothAngleDeg,
  START_ANCHOR_BASE,
  StepDetector,
  stepInDirection,
  VIRTUAL_ZONES,
  type MeterPoint,
  type RoomScalePreset,
  type VirtualArtifactSpot,
} from '../map/indoorPdr.js';

type SensorState = 'idle' | 'active' | 'denied' | 'unsupported';
type ControlMode = 'sensors' | 'sim';

interface IndoorMapProps {
  session: VisitorSession | null;
  onPointsUpdated?: (totalPoints: number) => void;
}

const PX_PER_METER = 34;

export function IndoorMap({ session, onPointsUpdated }: IndoorMapProps) {
  const { lang, t } = useI18n();

  // Room scale & layout state
  const [scalePreset, setScalePreset] = useState<RoomScalePreset>('compact');
  const scaleMultiplier = ROOM_SCALE_CONFIG[scalePreset].multiplier;
  const hallWidthM = BASE_HALL_WIDTH_M * scaleMultiplier;
  const hallHeightM = BASE_HALL_HEIGHT_M * scaleMultiplier;
  const startAnchor = useMemo(
    () => scalePoint(START_ANCHOR_BASE, scaleMultiplier),
    [scaleMultiplier],
  );

  // Editable artifact positions in base coordinates (automatically scaled with room preset)
  const [artifactSpots, setArtifactSpots] = useState<VirtualArtifactSpot[]>(
    DEFAULT_VIRTUAL_ARTIFACTS,
  );
  const [detectionRadiusM, setDetectionRadiusM] = useState<number>(
    ROOM_SCALE_CONFIG.compact.defaultRadiusM,
  );
  const [stepLengthM, setStepLengthM] = useState<number>(0.7);
  const [stepThreshold, setStepThreshold] = useState<number>(1.2);

  // Live PDR State (Anchor + Steps + Compass)
  const [controlMode, setControlMode] = useState<ControlMode>('sensors');
  const [sensorState, setSensorState] = useState<SensorState>('idle');
  const [sensorMsg, setSensorMsg] = useState<string | null>(null);
  const [playerPos, setPlayerPos] = useState<MeterPoint>(() =>
    scalePoint(START_ANCHOR_BASE, ROOM_SCALE_CONFIG.compact.multiplier),
  );
  const [headingDeg, setHeadingDeg] = useState<number>(0); // 0° = Straight ahead (Up on map)
  const [stepCount, setStepCount] = useState<number>(0);
  const [distanceWalkedM, setDistanceWalkedM] = useState<number>(0);
  const [trail, setTrail] = useState<MeterPoint[]>(() => [
    scalePoint(START_ANCHOR_BASE, ROOM_SCALE_CONFIG.compact.multiplier),
  ]);
  const [motionPulse, setMotionPulse] = useState<number>(0);

  // Camera & UI State
  const [followPlayer, setFollowPlayer] = useState<boolean>(true);
  const [cameraCenter, setCameraCenter] = useState<MeterPoint>(() =>
    scalePoint(START_ANCHOR_BASE, ROOM_SCALE_CONFIG.compact.multiplier),
  );
  const [zoomScale, setZoomScale] = useState<number>(1.35);
  const [tilt3D, setTilt3D] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [movingSlot, setMovingSlot] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 390,
    height: 520,
  });

  // Discovery / Check-in / Quiz State
  const [discoveredIds, setDiscoveredIds] = useState<string[]>(
    session?.completed_artifact_ids ?? [],
  );
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const [checkinFeedback, setCheckinFeedback] = useState<CheckinResponse | null>(null);
  const [checkingIn, setCheckingIn] = useState<boolean>(false);
  const [quizOpenFor, setQuizOpenFor] = useState<string | null>(null);

  // Mutable refs for zero-lag 60Hz IMU event listeners
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stepDetectorRef = useRef(new StepDetector());
  const rawCompassRef = useRef<number | null>(null);
  const compassOffsetRef = useRef<number | null>(null);
  const headingRef = useRef<number>(0);
  const stepLengthRef = useRef<number>(stepLengthM);
  const stepThresholdRef = useRef<number>(stepThreshold);
  const hallBoundsRef = useRef({ widthM: hallWidthM, heightM: hallHeightM });
  const lastDetectedIdRef = useRef<string | null>(null);
  const lastPulseUpdateRef = useRef<number>(0);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    startCam: MeterPoint;
  } | null>(null);

  headingRef.current = headingDeg;
  stepLengthRef.current = stepLengthM;
  stepThresholdRef.current = stepThreshold;
  hallBoundsRef.current = { widthM: hallWidthM, heightM: hallHeightM };

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Sync discovered IDs from session
  useEffect(() => {
    if (session?.completed_artifact_ids?.length) {
      setDiscoveredIds((prev) =>
        Array.from(new Set([...prev, ...session.completed_artifact_ids])),
      );
    }
  }, [session?.completed_artifact_ids]);

  // Measure viewport cleanly
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setViewportSize({ width: r.width, height: r.height });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keep camera following explorer when followPlayer is enabled
  useEffect(() => {
    if (followPlayer) {
      setCameraCenter(playerPos);
    }
  }, [playerPos, followPlayer]);

  // Advance avatar by 1 step along heading
  const takeStep = useCallback((overrideHeadingDeg?: number, customLengthM?: number) => {
    const dir = overrideHeadingDeg ?? headingRef.current;
    const len = customLengthM ?? stepLengthRef.current;
    setPlayerPos((prev) => {
      const next = stepInDirection(prev, dir, len, hallBoundsRef.current);
      setTrail((tPrev) => [...tPrev.slice(-59), next]);
      return next;
    });
    setStepCount((c) => c + 1);
    setDistanceWalkedM((d) => Number((d + len).toFixed(2)));
    setFollowPlayer(true);
  }, []);

  // Reset to Start Anchor & calibrate current phone direction as "Forward (0°)"
  const handleResetToStartAnchor = useCallback(() => {
    const anchor = scalePoint(START_ANCHOR_BASE, scaleMultiplier);
    stepDetectorRef.current.reset();
    if (rawCompassRef.current !== null) {
      compassOffsetRef.current = rawCompassRef.current;
    } else {
      compassOffsetRef.current = null;
    }
    setHeadingDeg(0);
    setPlayerPos(anchor);
    setCameraCenter(anchor);
    setTrail([anchor]);
    setStepCount(0);
    setDistanceWalkedM(0);
    setFollowPlayer(true);
    setDismissedId(null);
    flashToast(
      lang === 'ar'
        ? 'تمت المعايرة عند نقطة البداية (الأمام = اتجاهك الحالي)'
        : 'Anchored at Start! Your current facing direction is now straight ahead.',
    );
  }, [scaleMultiplier, lang, flashToast]);

  // Switch between Small Room (3-5m) and Hall (5-10m)
  const handleScaleChange = useCallback(
    (nextPreset: RoomScalePreset) => {
      const cfg = ROOM_SCALE_CONFIG[nextPreset];
      const nextAnchor = scalePoint(START_ANCHOR_BASE, cfg.multiplier);
      setScalePreset(nextPreset);
      setDetectionRadiusM(cfg.defaultRadiusM);
      setPlayerPos(nextAnchor);
      setCameraCenter(nextAnchor);
      setTrail([nextAnchor]);
      setStepCount(0);
      setDistanceWalkedM(0);
      setFollowPlayer(true);
      flashToast(
        lang === 'ar'
          ? `تم التبديل إلى: ${cfg.label.ar}`
          : `Switched floor scale: ${cfg.label.en}`,
      );
    },
    [lang, flashToast],
  );

  // Re-anchor player cleanly at a specific artifact (eliminates step drift)
  const handleReAnchorAt = useCallback(
    (pt: MeterPoint, name: string) => {
      setPlayerPos(pt);
      setCameraCenter(pt);
      setTrail((prev) => [...prev.slice(-59), pt]);
      setFollowPlayer(true);
      flashToast(
        lang === 'ar' ? `تم تثبيت موقعك عند ${name}` : `Re-anchored at ${name}`,
      );
    },
    [lang, flashToast],
  );

  // Request iOS Safari / Android Chrome Motion & Compass sensors inside a single user tap
  const handleEnableSensors = useCallback(async () => {
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setSensorState('unsupported');
      setSensorMsg(
        lang === 'ar'
          ? 'هذا الجهاز لا يدعم مستشعر الخطوات. استخدم وضع المحاكاة أو زر "+1 خطوة".'
          : 'Motion sensors unavailable on this device. Use Sim mode or the +1 Step button.',
      );
      return;
    }

    if (
      !window.isSecureContext &&
      location.hostname !== 'localhost' &&
      location.hostname !== '127.0.0.1'
    ) {
      setSensorState('denied');
      setSensorMsg(
        lang === 'ar'
          ? 'مستشعرات الهاتف تتطلب رابط HTTPS.'
          : 'Phone motion sensors require HTTPS.',
      );
      return;
    }

    try {
      const MotionCtor = DeviceMotionEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };
      const OrientCtor = DeviceOrientationEvent as unknown as {
        requestPermission?: () => Promise<'granted' | 'denied'>;
      };

      if (typeof MotionCtor.requestPermission === 'function') {
        const res = await MotionCtor.requestPermission();
        if (res !== 'granted') {
          setSensorState('denied');
          setSensorMsg(
            lang === 'ar'
              ? 'تم رفض إذن مستشعر الحركة. أعد تحميل الصفحة للمحاولة مجدداً.'
              : 'Motion permission denied. Reload the page to try again.',
          );
          return;
        }
      }

      if (typeof OrientCtor.requestPermission === 'function') {
        const res = await OrientCtor.requestPermission();
        if (res !== 'granted') {
          setSensorState('denied');
          setSensorMsg(
            lang === 'ar'
              ? 'تم رفض إذن البوصلة.'
              : 'Compass orientation permission denied.',
          );
          return;
        }
      }

      stepDetectorRef.current.reset();
      compassOffsetRef.current = rawCompassRef.current; // Calibrate current facing direction as 0° Forward
      setSensorMsg(null);
      setSensorState('active');
      setControlMode('sensors');
      flashToast(
        lang === 'ar'
          ? 'البوصلة وعداد الخطوات قيد العمل! ابدأ المشي للأمام.'
          : 'Compass & step counter active! Walk forward toward Ramses II.',
      );
    } catch {
      setSensorState('denied');
      setSensorMsg(
        lang === 'ar'
          ? 'تعذر تفعيل المستشعرات على هذا المتصفح.'
          : 'Could not enable motion/compass sensors on this browser.',
      );
    }
  }, [lang, flashToast]);

  // Attach real-time 60Hz accelerometer + compass listeners when sensors are active
  useEffect(() => {
    if (sensorState !== 'active' || controlMode !== 'sensors') return;

    const handleOrientation = (ev: DeviceOrientationEvent) => {
      const webkitHeading = (ev as DeviceOrientationEvent & { webkitCompassHeading?: number })
        .webkitCompassHeading;
      let rawDeg: number | null = null;
      if (typeof webkitHeading === 'number' && !Number.isNaN(webkitHeading)) {
        rawDeg = normalizeDeg(webkitHeading);
      } else if (typeof ev.alpha === 'number' && !Number.isNaN(ev.alpha)) {
        rawDeg = normalizeDeg(360 - ev.alpha);
      }
      if (rawDeg === null) return;

      rawCompassRef.current = rawDeg;
      if (compassOffsetRef.current === null) {
        compassOffsetRef.current = rawDeg;
      }
      const relativeTarget = normalizeDeg(rawDeg - compassOffsetRef.current);
      setHeadingDeg((prev) => smoothAngleDeg(prev, relativeTarget, 0.28));
    };

    const handleMotion = (ev: DeviceMotionEvent) => {
      const acc = ev.accelerationIncludingGravity;
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return;

      const now = performance.now();
      const { stepped, dynamicMag } = stepDetectorRef.current.feed(
        acc.x,
        acc.y,
        acc.z,
        now,
        stepThresholdRef.current,
        360,
      );

      // Update lightweight motion meter at ~10Hz (zero React overhead)
      if (now - lastPulseUpdateRef.current > 100) {
        lastPulseUpdateRef.current = now;
        setMotionPulse(Math.min(1, Math.max(0, Math.abs(dynamicMag) / 2.5)));
      }

      if (stepped) {
        takeStep();
      }
    };

    // Android Chrome prefers deviceorientationabsolute when available
    const useAbsolute = 'ondeviceorientationabsolute' in window;
    if (useAbsolute) {
      window.addEventListener(
        'deviceorientationabsolute',
        handleOrientation as EventListener,
      );
    } else {
      window.addEventListener('deviceorientation', handleOrientation);
    }
    window.addEventListener('devicemotion', handleMotion);

    return () => {
      if (useAbsolute) {
        window.removeEventListener(
          'deviceorientationabsolute',
          handleOrientation as EventListener,
        );
      } else {
        window.removeEventListener('deviceorientation', handleOrientation);
      }
      window.removeEventListener('devicemotion', handleMotion);
    };
  }, [sensorState, controlMode, takeStep]);

  // Compute live scaled positions & distances for all 4 virtual artifacts
  const enrichedArtifacts = useMemo(() => {
    return artifactSpots.map((spot) => {
      const artifact = resolveArtifactById(spot.artifact_id);
      const pos = scalePoint(spot.pos, scaleMultiplier);
      const distanceM = distMeters(playerPos, pos);
      const bearing = bearingInHall(playerPos, pos);
      const inRange = distanceM <= detectionRadiusM;
      const discovered = discoveredIds.includes(artifact.id);
      return {
        spot,
        artifact,
        pos,
        distanceM,
        bearing,
        hint: relativeDirectionHint(headingDeg, bearing, lang),
        inRange,
        discovered,
      };
    });
  }, [artifactSpots, scaleMultiplier, playerPos, detectionRadiusM, discoveredIds, headingDeg, lang]);

  const closestItem = useMemo(() => {
    if (enrichedArtifacts.length === 0) return null;
    return [...enrichedArtifacts].sort((a, b) => a.distanceM - b.distanceM)[0]!;
  }, [enrichedArtifacts]);

  const nearbyItem = useMemo(() => {
    const inside = enrichedArtifacts
      .filter((item) => item.inRange)
      .sort((a, b) => a.distanceM - b.distanceM);
    return inside[0] ?? null;
  }, [enrichedArtifacts]);

  // Trigger subtle haptic vibration + backend location sync when stepping near an artifact
  useEffect(() => {
    const detectedId = nearbyItem?.artifact.id ?? null;
    if (detectedId && detectedId !== lastDetectedIdRef.current) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([50, 35, 70]);
      }
      setDismissedId(null);
      setCheckinFeedback(null);
      setQuizOpenFor(null);

      const sid = session?.session_id ?? localStorage.getItem('gem_session_id');
      if (sid && nearbyItem) {
        apiClient
          .updateLocation(sid, {
            coords: nearbyItem.artifact.coords,
            source: controlMode === 'sensors' ? 'indoor_ble_wifi' : 'simulated_walk',
            dwell_seconds_delta: 20,
          })
          .then((res) => {
            if (onPointsUpdated) onPointsUpdated(res.total_points);
          })
          .catch(() => undefined);
      }
    } else if (!detectedId) {
      setDismissedId(null);
    }
    lastDetectedIdRef.current = detectedId;
  }, [nearbyItem, session?.session_id, controlMode, onPointsUpdated]);

  // Convert screen tap on viewport -> virtual hall meter point
  const clientToHallMeters = useCallback(
    (clientX: number, clientY: number): MeterPoint | null => {
      const el = viewportRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const pxPerM = PX_PER_METER * zoomScale;
      const dxPx = clientX - rect.left - rect.width / 2;
      const dyPx = clientY - rect.top - rect.height / 2;
      return {
        x: Math.max(0.8, Math.min(hallWidthM - 0.8, cameraCenter.x + dxPx / pxPerM)),
        y: Math.max(0.8, Math.min(hallHeightM - 0.8, cameraCenter.y + dyPx / pxPerM)),
      };
    },
    [cameraCenter, zoomScale, hallWidthM, hallHeightM],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      startCam: cameraCenter,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !drag.active) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 6) {
      drag.moved = true;
      setFollowPlayer(false);
      const pxPerM = PX_PER_METER * zoomScale;
      setCameraCenter({
        x: drag.startCam.x - dx / pxPerM,
        y: drag.startCam.y - dy / pxPerM,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.moved) return;

    const pt = clientToHallMeters(e.clientX, e.clientY);
    if (!pt) return;

    // Relocate an artifact spot if in placement mode
    if (movingSlot !== null) {
      const basePt: MeterPoint = {
        x: Number((pt.x / scaleMultiplier).toFixed(2)),
        y: Number((pt.y / scaleMultiplier).toFixed(2)),
      };
      setArtifactSpots((prev) =>
        prev.map((s) => (s.slot === movingSlot ? { ...s, pos: basePt } : s)),
      );
      flashToast(
        lang === 'ar'
          ? `تم نقل الأثر #${movingSlot} على الخريطة!`
          : `Moved Artifact #${movingSlot} on the floor plan!`,
      );
      setMovingSlot(null);
      return;
    }

    // In Sim mode, tapping anywhere on the floor plan walks the avatar directly there
    if (controlMode === 'sim') {
      const b = bearingInHall(playerPos, pt);
      const d = distMeters(playerPos, pt);
      setHeadingDeg(b);
      setPlayerPos(pt);
      setTrail((prev) => [...prev.slice(-59), pt]);
      setStepCount((c) => c + Math.max(1, Math.round(d / stepLengthM)));
      setDistanceWalkedM((total) => Number((total + d).toFixed(2)));
    }
  };

  const handleCheckin = async (artifactId: string, isRamses?: boolean) => {
    const sid = session?.session_id ?? localStorage.getItem('gem_session_id');
    setCheckingIn(true);
    try {
      if (sid) {
        const res = await apiClient.checkin(sid, {
          type: isRamses ? 'photo_quest' : 'qr_scan',
          artifact_id: artifactId,
        });
        setCheckinFeedback(res);
        setDiscoveredIds((prev) => Array.from(new Set([...prev, artifactId])));
        if (onPointsUpdated) onPointsUpdated(res.total_points);
      } else {
        setDiscoveredIds((prev) => Array.from(new Set([...prev, artifactId])));
      }
    } catch {
      setDiscoveredIds((prev) => Array.from(new Set([...prev, artifactId])));
    } finally {
      setCheckingIn(false);
    }
  };

  const handleQuizAnswer = async (artifactId: string, optionId: string) => {
    const sid = session?.session_id ?? localStorage.getItem('gem_session_id');
    if (!sid) return;
    setCheckingIn(true);
    try {
      const res = await apiClient.checkin(sid, {
        type: 'quiz',
        artifact_id: artifactId,
        quiz_option_id: optionId,
      });
      setCheckinFeedback(res);
      if (res.accepted) {
        setDiscoveredIds((prev) => Array.from(new Set([...prev, artifactId])));
        setQuizOpenFor(null);
        if (onPointsUpdated) onPointsUpdated(res.total_points);
      }
    } catch {
      // ignore
    } finally {
      setCheckingIn(false);
    }
  };

  // Compute SVG map camera transform (pure GPU translate3d — locked 60fps!)
  const mapWidthPx = hallWidthM * PX_PER_METER;
  const mapHeightPx = hallHeightM * PX_PER_METER;
  const offsetX = viewportSize.width / 2 - cameraCenter.x * PX_PER_METER * zoomScale;
  const offsetY = viewportSize.height / 2 - cameraCenter.y * PX_PER_METER * zoomScale;

  const showEncounterSheet =
    nearbyItem !== null && dismissedId !== nearbyItem.artifact.id && !settingsOpen;

  const trailSvgPoints = trail
    .map((p) => `${(p.x * PX_PER_METER).toFixed(1)},${(p.y * PX_PER_METER).toFixed(1)}`)
    .join(' ');

  return (
    <section className={`pdr-stage ${movingSlot !== null ? 'placing-mode' : ''}`}>
      {/* Ultra-Fast 60fps Virtual Museum Floor Plan Viewport */}
      <div
        ref={viewportRef}
        className={`pdr-viewport ${tilt3D && movingSlot === null ? 'tilt-3d' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
      >
        <div
          className="pdr-world-plane"
          style={{
            width: `${mapWidthPx}px`,
            height: `${mapHeightPx}px`,
            transform: `translate3d(${offsetX.toFixed(1)}px, ${offsetY.toFixed(1)}px, 0) scale(${zoomScale})`,
          }}
        >
          <svg
            width={mapWidthPx}
            height={mapHeightPx}
            viewBox={`0 0 ${mapWidthPx} ${mapHeightPx}`}
            className="pdr-floor-svg"
          >
            <defs>
              {/* Crisp 1-meter floor tile grid so every step is visually tangible */}
              <pattern
                id="gem-meter-grid"
                width={PX_PER_METER}
                height={PX_PER_METER}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M ${PX_PER_METER} 0 L 0 0 0 ${PX_PER_METER}`}
                  fill="none"
                  stroke="#d9ccb2"
                  strokeWidth="1"
                />
              </pattern>
            </defs>

            {/* Museum Limestone Floor Base */}
            <rect
              x={0}
              y={0}
              width={mapWidthPx}
              height={mapHeightPx}
              rx={24}
              fill="#f7f1e3"
              stroke="#8b7355"
              strokeWidth="6"
            />
            <rect
              x={4}
              y={4}
              width={mapWidthPx - 8}
              height={mapHeightPx - 8}
              rx={20}
              fill="url(#gem-meter-grid)"
            />

            {/* Named Virtual Gallery Wings */}
            {VIRTUAL_ZONES.map((z) => {
              const x = z.x * scaleMultiplier * PX_PER_METER;
              const y = z.y * scaleMultiplier * PX_PER_METER;
              const w = z.w * scaleMultiplier * PX_PER_METER;
              const h = z.h * scaleMultiplier * PX_PER_METER;
              return (
                <g key={z.id}>
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={h}
                    rx={14}
                    fill={z.fill}
                    fillOpacity={0.78}
                    stroke="#cbb794"
                    strokeWidth="2"
                  />
                  <text
                    x={x + w / 2}
                    y={y + 18}
                    textAnchor="middle"
                    fill="#7c684a"
                    fontSize="11"
                    fontWeight="700"
                    letterSpacing="0.04em"
                  >
                    {t(z.label)}
                  </text>
                </g>
              );
            })}

            {/* Central Royal Processional Walkway */}
            <rect
              x={(hallWidthM / 2 - 1.1 * scaleMultiplier) * PX_PER_METER}
              y={3.6 * scaleMultiplier * PX_PER_METER}
              width={2.2 * scaleMultiplier * PX_PER_METER}
              height={15.6 * scaleMultiplier * PX_PER_METER}
              rx={8}
              fill="#e7d6b4"
              fillOpacity={0.55}
              stroke="#d1ba8d"
              strokeDasharray="6 6"
              strokeWidth="1.5"
            />

            {/* Architectural Entrance Columns */}
            {[6.2, 11.8].map((cx) =>
              [15.8, 17.8].map((cy) => (
                <circle
                  key={`${cx}-${cy}`}
                  cx={cx * scaleMultiplier * PX_PER_METER}
                  cy={cy * scaleMultiplier * PX_PER_METER}
                  r={7}
                  fill="#b89f78"
                  stroke="#7c684a"
                  strokeWidth="2"
                />
              )),
            )}

            {/* Starting Anchor Medallion */}
            <g
              transform={`translate(${startAnchor.x * PX_PER_METER}, ${startAnchor.y * PX_PER_METER})`}
            >
              <circle
                r={22}
                fill="#142334"
                fillOpacity={0.12}
                stroke="#142334"
                strokeWidth="2"
                strokeDasharray="4 3"
              />
              <circle r={8} fill="#142334" />
              <text
                y={34}
                textAnchor="middle"
                fill="#142334"
                fontSize="10"
                fontWeight="800"
              >
                {t({ en: 'START ANCHOR', ar: 'نقطة البداية' })}
              </text>
            </g>

            {/* Walking Breadcrumb Trail */}
            {trail.length > 1 && (
              <polyline
                points={trailSvgPoints}
                fill="none"
                stroke="#d97706"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeOpacity="0.82"
              />
            )}

            {/* Dashed Guide Line to Closest Artifact */}
            {closestItem && (
              <line
                x1={playerPos.x * PX_PER_METER}
                y1={playerPos.y * PX_PER_METER}
                x2={closestItem.pos.x * PX_PER_METER}
                y2={closestItem.pos.y * PX_PER_METER}
                stroke={closestItem.inRange ? '#10b981' : '#1b5e74'}
                strokeWidth="2.5"
                strokeDasharray="6 5"
                strokeOpacity="0.75"
              />
            )}

            {/* Artifact Proximity Circles & Pedestals */}
            {enrichedArtifacts.map((item) => {
              const cx = item.pos.x * PX_PER_METER;
              const cy = item.pos.y * PX_PER_METER;
              const rPx = detectionRadiusM * PX_PER_METER;
              const shortName = (
                lang === 'ar' ? item.artifact.name_ar : item.artifact.name_en
              )
                .split(' ')
                .slice(0, 2)
                .join(' ');

              return (
                <g key={item.spot.slot} transform={`translate(${cx}, ${cy})`}>
                  {/* Exact Meter Proximity Circle */}
                  <circle
                    r={rPx}
                    fill={item.inRange ? '#10b981' : item.spot.accent}
                    fillOpacity={item.inRange ? 0.24 : 0.13}
                    stroke={item.inRange ? '#059669' : item.spot.accent}
                    strokeWidth={item.inRange ? 3 : 2}
                    strokeDasharray={item.inRange ? undefined : '6 4'}
                  />
                  {/* Pedestal Base */}
                  <circle
                    r={19}
                    fill={item.inRange ? '#059669' : item.spot.accent}
                    stroke="#ffffff"
                    strokeWidth="3"
                  />
                  <text
                    y={6}
                    textAnchor="middle"
                    fontSize="18"
                  >
                    {item.spot.icon}
                  </text>
                  {/* Distance Pill Label */}
                  <rect
                    x={-54}
                    y={23}
                    width={108}
                    height={21}
                    rx={10.5}
                    fill="#142334"
                    fillOpacity={0.92}
                  />
                  <text
                    y={37}
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="10"
                    fontWeight="700"
                  >
                    {shortName} · {formatShortMeters(item.distanceM, lang)}
                  </text>
                  {item.discovered && (
                    <circle cx={15} cy={-15} r={8} fill="#10b981" stroke="#ffffff" strokeWidth="2" />
                  )}
                </g>
              );
            })}

            {/* Explorer Live Avatar with Rotating Compass View Cone */}
            <g
              transform={`translate(${playerPos.x * PX_PER_METER}, ${playerPos.y * PX_PER_METER})`}
              className="pdr-player-group"
            >
              {/* Rotating Directional View Cone */}
              <g transform={`rotate(${headingDeg.toFixed(1)})`}>
                <path
                  d="M 0 0 L -24 -52 A 57 57 0 0 1 24 -52 Z"
                  fill="#0ea5e9"
                  fillOpacity="0.28"
                />
                <polygon points="0,-24 -6,-13 6,-13" fill="#0284c7" />
              </g>
              {/* Pulsing Radar Ring */}
              <circle r={24} fill="none" stroke="#0ea5e9" strokeWidth="2" className="pdr-radar-svg" />
              {/* Explorer Dot */}
              <circle r={13} fill="#0284c7" stroke="#ffffff" strokeWidth="3.5" />
              <circle r={4} fill="#ffffff" />
            </g>
          </svg>
        </div>

        {/* Scale Bar Legend */}
        <div className="pdr-scale-bar" aria-hidden="true">
          <span
            className="pdr-scale-line"
            style={{ width: `${Math.round(PX_PER_METER * zoomScale * 2)}px` }}
          />
          <span>2m</span>
        </div>
      </div>

      {/* Top Crisp HUD (Solid surfaces — zero backdrop-filter lag on iPhone!) */}
      <div className="pdr-top-hud">
        <div className="pdr-status-row">
          <div
            className="pdr-status-chip"
            data-state={controlMode === 'sim' ? 'sim' : sensorState}
          >
            <span className="pdr-dot" />
            <span>
              {controlMode === 'sim'
                ? t({ en: `Sim · ${stepCount} steps`, ar: `محاكاة · ${stepCount} خطوة` })
                : sensorState === 'active'
                  ? t({
                      en: `Walking · ${stepCount} steps · ${Math.round(headingDeg)}°`,
                      ar: `مشي · ${stepCount} خطوة · ${Math.round(headingDeg)}°`,
                    })
                  : t({ en: 'Ready at Start Anchor', ar: 'جاهز عند نقطة البداية' })}
            </span>
          </div>

          <div className="pdr-mode-switch" role="group" aria-label="Tracking mode">
            <button
              type="button"
              className={controlMode === 'sensors' ? 'active' : ''}
              onClick={() => setControlMode('sensors')}
            >
              {t({ en: 'Walk', ar: 'مشي' })}
            </button>
            <button
              type="button"
              className={controlMode === 'sim' ? 'active' : ''}
              onClick={() => setControlMode('sim')}
            >
              {t({ en: 'Sim', ar: 'تجربة' })}
            </button>
          </div>
        </div>

        {/* Closest 2 Artifacts Live Distance Strip */}
        <div className="pdr-radar-strip">
          {[...enrichedArtifacts]
            .sort((a, b) => a.distanceM - b.distanceM)
            .slice(0, 2)
            .map((item) => (
              <button
                key={item.spot.slot}
                type="button"
                className={`pdr-radar-chip ${item.inRange ? 'in-range' : ''}`}
                style={{ borderInlineStartColor: item.inRange ? '#10b981' : item.spot.accent }}
                onClick={() => {
                  setFollowPlayer(false);
                  setCameraCenter(item.pos);
                }}
              >
                <span className="pdr-chip-icon">{item.spot.icon}</span>
                <div className="pdr-chip-text">
                  <span className="pdr-chip-name">
                    {lang === 'ar' ? item.artifact.name_ar : item.artifact.name_en}
                  </span>
                  <span className="pdr-chip-meta">
                    <strong>{formatShortMeters(item.distanceM, lang)}</strong> · {item.hint}
                  </span>
                </div>
              </button>
            ))}
        </div>

        {/* 1-Tap Sensor Activation CTA */}
        {controlMode === 'sensors' && sensorState === 'idle' && (
          <button
            type="button"
            className="pdr-cta-btn"
            onClick={handleEnableSensors}
          >
            {t({
              en: '🧭 Start Walking (Enable Compass & Step Counter)',
              ar: '🧭 ابدأ المشي (تفعيل البوصلة وعداد الخطوات)',
            })}
          </button>
        )}

        {sensorMsg && controlMode === 'sensors' && (
          <div className="pdr-warn-banner">
            <span>{sensorMsg}</span>
            <button type="button" onClick={() => setControlMode('sim')}>
              {t({ en: 'Use Sim', ar: 'استخدم المحاكاة' })}
            </button>
          </div>
        )}

        {movingSlot !== null && (
          <div className="pdr-placing-banner">
            <span>
              {t({
                en: `Tap anywhere on the floor plan to place Artifact #${movingSlot}`,
                ar: `اضغط على الخريطة لوضع الأثر #${movingSlot}`,
              })}
            </span>
            <button type="button" onClick={() => setMovingSlot(null)}>
              {t({ en: 'Cancel', ar: 'إلغاء' })}
            </button>
          </div>
        )}

        {toast && <div className="pdr-toast">{toast}</div>}
      </div>

      {/* Right-Side Compact Controls */}
      <div className="pdr-side-controls">
        <button
          type="button"
          className="pdr-fab"
          onClick={handleResetToStartAnchor}
          title="Reset to Start Anchor & Calibrate Forward"
          aria-label="Reset to Start Anchor"
        >
          🎯
        </button>
        <button
          type="button"
          className={`pdr-fab ${followPlayer ? 'active' : ''}`}
          onClick={() => {
            setFollowPlayer(true);
            setCameraCenter(playerPos);
          }}
          aria-label="Follow explorer"
        >
          ◎
        </button>
        <button
          type="button"
          className={`pdr-fab ${tilt3D ? 'active' : ''}`}
          onClick={() => setTilt3D((v) => !v)}
          aria-label="Toggle 3D tilt"
        >
          {tilt3D ? '3D' : '2D'}
        </button>
        <button
          type="button"
          className="pdr-fab"
          onClick={() => setZoomScale((z) => Math.min(2.1, Number((z + 0.2).toFixed(2))))}
          aria-label="Zoom in"
        >
          +
        </button>
        <button
          type="button"
          className="pdr-fab"
          onClick={() => setZoomScale((z) => Math.max(0.75, Number((z - 0.2).toFixed(2))))}
          aria-label="Zoom out"
        >
          −
        </button>
        <button
          type="button"
          className={`pdr-fab ${settingsOpen ? 'active' : ''}`}
          onClick={() => setSettingsOpen((v) => !v)}
          aria-label="Room calibration settings"
        >
          ⚙️
        </button>
      </div>

      {/* Left-Side Quick Action: Manual +1 Step (for Sensors test) OR Sim D-Pad */}
      {!showEncounterSheet && !settingsOpen && (
        <div className="pdr-left-controls">
          {controlMode === 'sim' ? (
            <div className="pdr-sim-pad">
              <button
                type="button"
                onClick={() => {
                  setHeadingDeg(0);
                  takeStep(0);
                }}
                aria-label="Walk North"
              >
                ↑
              </button>
              <div className="pdr-sim-mid">
                <button
                  type="button"
                  onClick={() => {
                    setHeadingDeg(270);
                    takeStep(270);
                  }}
                  aria-label="Walk West"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeadingDeg(180);
                    takeStep(180);
                  }}
                  aria-label="Walk South"
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHeadingDeg(90);
                    takeStep(90);
                  }}
                  aria-label="Walk East"
                >
                  →
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="pdr-step-btn"
              onClick={() => takeStep()}
              title="Tap to manually advance 1 step along your compass heading"
            >
              <span>+1 {t({ en: 'Step', ar: 'خطوة' })}</span>
              {sensorState === 'active' && (
                <span className="pdr-motion-bar">
                  <span style={{ width: `${Math.round(motionPulse * 100)}%` }} />
                </span>
              )}
            </button>
          )}
        </div>
      )}

      {/* Bottom Slim Guidance Pill */}
      {!showEncounterSheet && !settingsOpen && (
        <div className="pdr-bottom-dock">
          <button
            type="button"
            className={`pdr-compass-pill ${nearbyItem ? 'detected' : ''}`}
            onClick={() => {
              if (nearbyItem) {
                setDismissedId(null);
              } else {
                setSettingsOpen(true);
              }
            }}
          >
            {nearbyItem ? (
              <>
                <span className="pdr-pulse-dot" />
                <span>
                  {t({
                    en: `Near ${nearbyItem.artifact.name_en} (${formatShortMeters(nearbyItem.distanceM, lang)}) — Tap`,
                    ar: `بالقرب من ${nearbyItem.artifact.name_ar} (${formatShortMeters(nearbyItem.distanceM, lang)}) — اضغط`,
                  })}
                </span>
              </>
            ) : closestItem ? (
              <span>
                {t({
                  en: `${formatShortMeters(closestItem.distanceM, lang)} ${closestItem.hint} → ${closestItem.artifact.name_en}`,
                  ar: `${formatShortMeters(closestItem.distanceM, lang)} ${closestItem.hint} ← ${closestItem.artifact.name_ar}`,
                })}
              </span>
            ) : null}
          </button>
        </div>
      )}

      {/* Nearby Artifact Discovery Bottom Sheet */}
      {showEncounterSheet && nearbyItem && (
        <div className="pdr-sheet encounter" aria-live="polite">
          <div className="pdr-sheet-head">
            <span className="pdr-sheet-badge">
              {nearbyItem.spot.icon}{' '}
              {t({
                en: `NEARBY · ${formatShortMeters(nearbyItem.distanceM, lang)}`,
                ar: `قريب منك · ${formatShortMeters(nearbyItem.distanceM, lang)}`,
              })}
            </span>
            <button
              type="button"
              className="pdr-sheet-close"
              onClick={() => setDismissedId(nearbyItem.artifact.id)}
              aria-label="Minimize"
            >
              ✕
            </button>
          </div>

          <h3>{lang === 'ar' ? nearbyItem.artifact.name_ar : nearbyItem.artifact.name_en}</h3>
          <p>{t(nearbyItem.artifact.story_snippet)}</p>

          <div className="pdr-sheet-actions">
            <button
              type="button"
              className="primary-btn"
              disabled={checkingIn}
              onClick={() =>
                handleCheckin(
                  nearbyItem.artifact.id,
                  nearbyItem.artifact.is_ramses_opening_quest,
                )
              }
            >
              {nearbyItem.discovered
                ? t({ en: 'Discovered ✓', ar: 'تم الاكتشاف ✓' })
                : checkingIn
                  ? t({ en: 'Checking in...', ar: 'جاري التسجيل...' })
                  : t({
                      en: `Check In (+${nearbyItem.artifact.points} pts)`,
                      ar: `سجّل الوصول (+${nearbyItem.artifact.points} نقطة)`,
                    })}
            </button>

            <button
              type="button"
              className="pdr-ghost-btn"
              onClick={() =>
                handleReAnchorAt(
                  nearbyItem.pos,
                  lang === 'ar' ? nearbyItem.artifact.name_ar : nearbyItem.artifact.name_en,
                )
              }
              title="Snap your indoor position to this artifact to clear drift"
            >
              {t({ en: '📍 Re-Anchor', ar: '📍 معايرة هنا' })}
            </button>

            {nearbyItem.artifact.quiz_prompt && (
              <button
                type="button"
                className="pdr-ghost-btn"
                onClick={() =>
                  setQuizOpenFor((cur) =>
                    cur === nearbyItem.artifact.id ? null : nearbyItem.artifact.id,
                  )
                }
              >
                {t({
                  en: `Quiz +${nearbyItem.artifact.quiz_prompt.bonus_points}`,
                  ar: `لغز +${nearbyItem.artifact.quiz_prompt.bonus_points}`,
                })}
              </button>
            )}
          </div>

          {quizOpenFor === nearbyItem.artifact.id && nearbyItem.artifact.quiz_prompt && (
            <div className="pdr-quiz-box">
              <div className="pdr-quiz-q">{t(nearbyItem.artifact.quiz_prompt.question)}</div>
              <div className="pdr-quiz-opts">
                {nearbyItem.artifact.quiz_prompt.options.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={checkingIn}
                    onClick={() => handleQuizAnswer(nearbyItem.artifact.id, opt.id)}
                  >
                    {t(opt.label)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {checkinFeedback && (
            <div className={`pdr-feedback ${checkinFeedback.accepted ? 'ok' : 'retry'}`}>
              {t(checkinFeedback.message)}
            </div>
          )}
        </div>
      )}

      {/* Room Calibration & Virtual Floor Plan Settings Sheet */}
      {settingsOpen && (
        <div className="pdr-sheet setup">
          <div className="pdr-sheet-head">
            <strong>
              {t({ en: '⚙️ Indoor Walk Calibration', ar: '⚙️ معايرة المشي الداخلي' })}
            </strong>
            <button
              type="button"
              className="pdr-sheet-close"
              onClick={() => setSettingsOpen(false)}
              aria-label="Close"
            >
              ✕
            </button>
          </div>

          <div className="pdr-stat-bar">
            <span>
              {t({ en: 'Steps:', ar: 'الخطوات:' })} <strong>{stepCount}</strong>
            </span>
            <span>
              {t({ en: 'Walked:', ar: 'المسافة:' })}{' '}
              <strong>{formatShortMeters(distanceWalkedM, lang)}</strong>
            </span>
            <span>
              {t({ en: 'Heading:', ar: 'الاتجاه:' })} <strong>{Math.round(headingDeg)}°</strong>
            </span>
          </div>

          <div className="pdr-preset-row">
            {(['compact', 'hall'] as RoomScalePreset[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`pdr-preset-btn ${scalePreset === key ? 'active' : ''}`}
                onClick={() => handleScaleChange(key)}
              >
                {t(ROOM_SCALE_CONFIG[key].label)}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="primary-btn"
            style={{ width: '100%' }}
            onClick={() => {
              handleResetToStartAnchor();
              setSettingsOpen(false);
            }}
          >
            {t({
              en: '🎯 Reset to Start Anchor & Calibrate Forward',
              ar: '🎯 العودة لنقطة البداية ومعايرة الاتجاه',
            })}
          </button>

          <label className="pdr-slider-row">
            <span>
              {t({ en: 'Step Length:', ar: 'طول الخطوة:' })}{' '}
              <strong>{stepLengthM.toFixed(2)}m</strong>
            </span>
            <input
              type="range"
              min={0.45}
              max={0.95}
              step={0.05}
              value={stepLengthM}
              onChange={(e) => setStepLengthM(Number(e.target.value))}
            />
          </label>

          <label className="pdr-slider-row">
            <span>
              {t({ en: 'Detection Radius:', ar: 'نطاق الاكتشاف:' })}{' '}
              <strong>{detectionRadiusM.toFixed(1)}m</strong>
            </span>
            <input
              type="range"
              min={1.0}
              max={4.0}
              step={0.1}
              value={detectionRadiusM}
              onChange={(e) => setDetectionRadiusM(Number(e.target.value))}
            />
          </label>

          <label className="pdr-slider-row">
            <span>
              {t({ en: 'Step Sensitivity (lower = more sensitive):', ar: 'حساسية الخطوة:' })}{' '}
              <strong>{stepThreshold.toFixed(2)}</strong>
            </span>
            <input
              type="range"
              min={0.75}
              max={2.2}
              step={0.05}
              value={stepThreshold}
              onChange={(e) => setStepThreshold(Number(e.target.value))}
            />
          </label>

          <div className="pdr-relocate-list">
            <div className="pdr-relocate-title">
              {t({ en: 'Move an artifact on the floor plan:', ar: 'انقل أثراً على الخريطة:' })}
            </div>
            <div className="pdr-relocate-grid">
              {enrichedArtifacts.map((item) => (
                <button
                  key={item.spot.slot}
                  type="button"
                  onClick={() => {
                    setMovingSlot(item.spot.slot);
                    setSettingsOpen(false);
                  }}
                >
                  {item.spot.icon}{' '}
                  {(lang === 'ar' ? item.artifact.name_ar : item.artifact.name_en)
                    .split(' ')
                    .slice(0, 2)
                    .join(' ')}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
