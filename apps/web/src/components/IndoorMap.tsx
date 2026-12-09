'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useJourney } from '@/context/JourneyContext';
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
} from '@/map/indoorPdr';

type SensorState = 'idle' | 'active' | 'denied' | 'unsupported';
type ControlMode = 'sensors' | 'sim';

interface IndoorMapProps {
  onSelectArtifact?: (artifactId: string) => void;
}

const PX_PER_METER = 34;

export function IndoorMap({ onSelectArtifact }: IndoorMapProps) {
  const { checkedInArtifacts, performCheckIn } = useJourney();

  // Room scale & layout state
  const [scalePreset, setScalePreset] = useState<RoomScalePreset>('compact');
  const scaleMultiplier = ROOM_SCALE_CONFIG[scalePreset].multiplier;
  const hallWidthM = BASE_HALL_WIDTH_M * scaleMultiplier;
  const hallHeightM = BASE_HALL_HEIGHT_M * scaleMultiplier;
  const startAnchor = useMemo(
    () => scalePoint(START_ANCHOR_BASE, scaleMultiplier),
    [scaleMultiplier],
  );

  // Editable artifact positions in base coordinates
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
  const [headingDeg, setHeadingDeg] = useState<number>(0);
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
  const [zoomScale, setZoomScale] = useState<number>(1.25);
  const [tilt3D, setTilt3D] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [movingSlot, setMovingSlot] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 390,
    height: 480,
  });

  // Discovery / Check-in State
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const [checkinMsg, setCheckinMsg] = useState<string | null>(null);
  const [checkingIn, setCheckingIn] = useState<boolean>(false);

  // Mutable refs for zero-lag 60Hz IMU listeners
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

  // Measure viewport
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

  // Keep camera following explorer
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

  // Reset to Start Anchor & calibrate current phone direction as Forward (0°)
  const handleResetToStartAnchor = useCallback(() => {
    const anchor = scalePoint(START_ANCHOR_BASE, scaleMultiplier);
    stepDetectorRef.current.reset();
    compassOffsetRef.current = rawCompassRef.current;
    setHeadingDeg(0);
    setPlayerPos(anchor);
    setCameraCenter(anchor);
    setTrail([anchor]);
    setStepCount(0);
    setDistanceWalkedM(0);
    setFollowPlayer(true);
    setDismissedId(null);
    flashToast('Anchored at Start! Your current facing direction is straight ahead.');
  }, [scaleMultiplier, flashToast]);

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
      flashToast(`Switched floor scale: ${cfg.label}`);
    },
    [flashToast],
  );

  const handleReAnchorAt = useCallback(
    (pt: MeterPoint, name: string) => {
      setPlayerPos(pt);
      setCameraCenter(pt);
      setTrail((prev) => [...prev.slice(-59), pt]);
      setFollowPlayer(true);
      flashToast(`Re-anchored at ${name}`);
    },
    [flashToast],
  );

  // Enable iOS Safari / Android Chrome Motion & Compass sensors inside a single user tap
  const handleEnableSensors = useCallback(async () => {
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setSensorState('unsupported');
      setSensorMsg(
        'Motion sensors unavailable on this device. Use Sim mode or the +1 Step button.',
      );
      return;
    }

    if (
      !window.isSecureContext &&
      location.hostname !== 'localhost' &&
      location.hostname !== '127.0.0.1'
    ) {
      setSensorState('denied');
      setSensorMsg('Phone motion sensors require HTTPS.');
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
          setSensorMsg('Motion permission denied. Reload the page to try again.');
          return;
        }
      }

      if (typeof OrientCtor.requestPermission === 'function') {
        const res = await OrientCtor.requestPermission();
        if (res !== 'granted') {
          setSensorState('denied');
          setSensorMsg('Compass orientation permission denied.');
          return;
        }
      }

      stepDetectorRef.current.reset();
      compassOffsetRef.current = rawCompassRef.current;
      setSensorMsg(null);
      setSensorState('active');
      setControlMode('sensors');
      flashToast('Compass & step counter active! Walk forward toward Ramses II.');
    } catch {
      setSensorState('denied');
      setSensorMsg('Could not enable motion/compass sensors on this browser.');
    }
  }, [flashToast]);

  // Real-time 60Hz accelerometer + compass listeners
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

      if (now - lastPulseUpdateRef.current > 100) {
        lastPulseUpdateRef.current = now;
        setMotionPulse(Math.min(1, Math.max(0, Math.abs(dynamicMag) / 2.5)));
      }

      if (stepped) {
        takeStep();
      }
    };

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

  // Enrich the 4 virtual artifacts with live meter distances & directional hints
  const enrichedArtifacts = useMemo(() => {
    return artifactSpots.map((spot) => {
      const artifact = resolveArtifactById(spot.artifact_id);
      const pos = scalePoint(spot.pos, scaleMultiplier);
      const distanceM = distMeters(playerPos, pos);
      const bearing = bearingInHall(playerPos, pos);
      const inRange = distanceM <= detectionRadiusM;
      const discovered = checkedInArtifacts.includes(artifact.id);
      return {
        spot,
        artifact,
        pos,
        distanceM,
        bearing,
        hint: relativeDirectionHint(headingDeg, bearing),
        inRange,
        discovered,
      };
    });
  }, [artifactSpots, scaleMultiplier, playerPos, detectionRadiusM, checkedInArtifacts, headingDeg]);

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

  // Subtle haptic pulse whenever entering a new artifact's proximity ring
  useEffect(() => {
    const detectedId = nearbyItem?.artifact.id ?? null;
    if (detectedId && detectedId !== lastDetectedIdRef.current) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate([50, 35, 70]);
      }
      setDismissedId(null);
      setCheckinMsg(null);
    } else if (!detectedId) {
      setDismissedId(null);
    }
    lastDetectedIdRef.current = detectedId;
  }, [nearbyItem]);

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

    if (movingSlot !== null) {
      const basePt: MeterPoint = {
        x: Number((pt.x / scaleMultiplier).toFixed(2)),
        y: Number((pt.y / scaleMultiplier).toFixed(2)),
      };
      setArtifactSpots((prev) =>
        prev.map((s) => (s.slot === movingSlot ? { ...s, pos: basePt } : s)),
      );
      flashToast(`Moved Artifact #${movingSlot} on the floor plan!`);
      setMovingSlot(null);
      return;
    }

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

  const handleCheckin = async (artifactId: string, name: string) => {
    setCheckingIn(true);
    try {
      const res = await performCheckIn({ artifactId, method: 'gps' });
      if (res) {
        setCheckinMsg(`Checked in at ${name} (+${res.pointsAwarded} pts)!`);
      } else {
        setCheckinMsg(`Discovered ${name}!`);
      }
    } finally {
      setCheckingIn(false);
    }
  };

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
    <section
      aria-label="Live indoor museum floorplan"
      className={`pdr-stage ${movingSlot !== null ? 'placing-mode' : ''}`}
    >
      {/* 60fps Virtual Museum Floor Plan Viewport */}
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
                    {z.label}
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

            {/* Entrance Columns */}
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
                START ANCHOR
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
              const shortName = item.artifact.name.split(' ').slice(0, 2).join(' ');

              return (
                <g key={item.spot.slot} transform={`translate(${cx}, ${cy})`}>
                  <circle
                    r={rPx}
                    fill={item.inRange ? '#10b981' : item.spot.accent}
                    fillOpacity={item.inRange ? 0.24 : 0.13}
                    stroke={item.inRange ? '#059669' : item.spot.accent}
                    strokeWidth={item.inRange ? 3 : 2}
                    strokeDasharray={item.inRange ? undefined : '6 4'}
                  />
                  <circle
                    r={19}
                    fill={item.inRange ? '#059669' : item.spot.accent}
                    stroke="#ffffff"
                    strokeWidth="3"
                  />
                  <text y={6} textAnchor="middle" fontSize="18">
                    {item.spot.icon}
                  </text>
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
                    {shortName} · {formatShortMeters(item.distanceM)}
                  </text>
                  {item.discovered && (
                    <circle
                      cx={15}
                      cy={-15}
                      r={8}
                      fill="#10b981"
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                  )}
                </g>
              );
            })}

            {/* Explorer Live Avatar with Rotating Compass View Cone */}
            <g
              transform={`translate(${playerPos.x * PX_PER_METER}, ${playerPos.y * PX_PER_METER})`}
              className="pdr-player-group"
            >
              <g transform={`rotate(${headingDeg.toFixed(1)})`}>
                <path
                  d="M 0 0 L -24 -52 A 57 57 0 0 1 24 -52 Z"
                  fill="#0ea5e9"
                  fillOpacity="0.28"
                />
                <polygon points="0,-24 -6,-13 6,-13" fill="#0284c7" />
              </g>
              <circle
                r={24}
                fill="none"
                stroke="#0ea5e9"
                strokeWidth="2"
                className="pdr-radar-svg"
              />
              <circle r={13} fill="#0284c7" stroke="#ffffff" strokeWidth="3.5" />
              <circle r={4} fill="#ffffff" />
            </g>
          </svg>
        </div>

        {/* Scale Bar */}
        <div className="pdr-scale-bar" aria-hidden="true">
          <span
            className="pdr-scale-line"
            style={{ width: `${Math.round(PX_PER_METER * zoomScale * 2)}px` }}
          />
          <span>2m</span>
        </div>
      </div>

      {/* Top Crisp HUD */}
      <div className="pdr-top-hud">
        <div className="pdr-status-row">
          <div
            className="pdr-status-chip"
            data-state={controlMode === 'sim' ? 'sim' : sensorState}
          >
            <span className="pdr-dot" />
            <span>
              {controlMode === 'sim'
                ? `Sim · ${stepCount} steps`
                : sensorState === 'active'
                  ? `Walking · ${stepCount} steps · ${Math.round(headingDeg)}°`
                  : 'Ready at Start Anchor'}
            </span>
          </div>

          <div className="pdr-mode-switch" role="group" aria-label="Tracking mode">
            <button
              type="button"
              className={controlMode === 'sensors' ? 'active' : ''}
              onClick={() => setControlMode('sensors')}
            >
              Walk
            </button>
            <button
              type="button"
              className={controlMode === 'sim' ? 'active' : ''}
              onClick={() => setControlMode('sim')}
            >
              Sim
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
                  <span className="pdr-chip-name">{item.artifact.name}</span>
                  <span className="pdr-chip-meta">
                    <strong>{formatShortMeters(item.distanceM)}</strong> · {item.hint}
                  </span>
                </div>
              </button>
            ))}
        </div>

        {controlMode === 'sensors' && sensorState === 'idle' && (
          <button type="button" className="pdr-cta-btn" onClick={handleEnableSensors}>
            🧭 Start Walking (Enable Compass &amp; Step Counter)
          </button>
        )}

        {sensorMsg && controlMode === 'sensors' && (
          <div className="pdr-warn-banner">
            <span>{sensorMsg}</span>
            <button type="button" onClick={() => setControlMode('sim')}>
              Use Sim
            </button>
          </div>
        )}

        {movingSlot !== null && (
          <div className="pdr-placing-banner">
            <span>Tap anywhere on the floor plan to place Artifact #{movingSlot}</span>
            <button type="button" onClick={() => setMovingSlot(null)}>
              Cancel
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

      {/* Left-Side +1 Step / Sim D-Pad */}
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
              <span>+1 Step</span>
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
                  Near {nearbyItem.artifact.name} ({formatShortMeters(nearbyItem.distanceM)}) — Tap
                </span>
              </>
            ) : closestItem ? (
              <span>
                {formatShortMeters(closestItem.distanceM)} {closestItem.hint} →{' '}
                {closestItem.artifact.name}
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
              {nearbyItem.spot.icon} NEARBY · {formatShortMeters(nearbyItem.distanceM)}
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

          <h3>{nearbyItem.artifact.name}</h3>
          <p>{nearbyItem.artifact.shortNote}</p>

          <div className="pdr-sheet-actions">
            <button
              type="button"
              className="pdr-primary-btn"
              disabled={checkingIn}
              onClick={() => handleCheckin(nearbyItem.artifact.id, nearbyItem.artifact.name)}
            >
              {nearbyItem.discovered
                ? 'Discovered ✓'
                : checkingIn
                  ? 'Checking in...'
                  : 'Check In Here'}
            </button>

            <button
              type="button"
              className="pdr-ghost-btn"
              onClick={() => handleReAnchorAt(nearbyItem.pos, nearbyItem.artifact.name)}
              title="Snap your indoor position to this artifact to clear drift"
            >
              📍 Re-Anchor
            </button>

            {onSelectArtifact && (
              <button
                type="button"
                className="pdr-ghost-btn"
                onClick={() => onSelectArtifact(nearbyItem.artifact.id)}
              >
                Open Story
              </button>
            )}
          </div>

          {checkinMsg && <div className="pdr-feedback ok">{checkinMsg}</div>}
        </div>
      )}

      {/* Room Calibration & Virtual Floor Plan Settings Sheet */}
      {settingsOpen && (
        <div className="pdr-sheet setup">
          <div className="pdr-sheet-head">
            <strong>⚙️ Indoor Walk Calibration</strong>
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
              Steps: <strong>{stepCount}</strong>
            </span>
            <span>
              Walked: <strong>{formatShortMeters(distanceWalkedM)}</strong>
            </span>
            <span>
              Heading: <strong>{Math.round(headingDeg)}°</strong>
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
                {ROOM_SCALE_CONFIG[key].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="pdr-primary-btn"
            style={{ width: '100%' }}
            onClick={() => {
              handleResetToStartAnchor();
              setSettingsOpen(false);
            }}
          >
            🎯 Reset to Start Anchor &amp; Calibrate Forward
          </button>

          <label className="pdr-slider-row">
            <span>
              Step Length: <strong>{stepLengthM.toFixed(2)}m</strong>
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
              Detection Radius: <strong>{detectionRadiusM.toFixed(1)}m</strong>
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
              Step Sensitivity (lower = more sensitive):{' '}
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
            <div className="pdr-relocate-title">Move an artifact on the floor plan:</div>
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
                  {item.spot.icon} {item.artifact.name.split(' ').slice(0, 2).join(' ')}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
