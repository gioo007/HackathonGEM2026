'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Anchor,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Boat,
  Camera,
  Check,
  Compass,
  CrosshairSimple,
  Crown,
  Cube,
  Footprints,
  List,
  MapPin,
  MapTrifold,
  MaskHappy,
  Minus,
  NavigationArrow,
  Plus,
  SlidersHorizontal,
  Sparkle,
  Wheelchair,
  X,
} from '@phosphor-icons/react';
import { useJourney } from '@/context/JourneyContext';
import {
  ERA_META,
  GALLERY_POLYGONS,
  MAP_VIEWBOX_H,
  MAP_VIEWBOX_W,
  OFFICIAL_GEM_ZONES,
  SIDE_AREAS,
  WING_META,
  type EraId,
  type OfficialMapZone,
  type ThemeWingId,
} from '@/data/floorplan';
import { SEED_ARTIFACTS, SEED_FACILITIES, SEED_GALLERIES } from '@/data/seed';
import { getCrowdBand } from '@/lib/crowd';
import { loadMapViewportState, saveMapViewportState } from '@/lib/mapState';
import { buildCorridorWaypoints, getLegDirections } from '@/lib/navigation';
import { getValidPinnedPanoramas } from '@/lib/panoramas';
import type { FacilityType, Floor, Route } from '@/lib/types';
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
  type ArtifactMarkerIcon,
  type MeterPoint,
  type RoomScalePreset,
  type VirtualArtifactSpot,
} from '@/map/indoorPdr';

type SensorState = 'idle' | 'active' | 'denied' | 'unsupported';
type ControlMode = 'sensors' | 'sim';

const ERA_LEGEND_IDS: EraId[] = ['era_early', 'era_middle', 'era_new', 'era_late'];
const PX_PER_METER = 26;

export interface IndoorMapProps {
  route?: Route | null;
  floor?: Floor;
  onFloorChange?: (f: Floor) => void;
  activeFacilityFilter?: FacilityType[] | null;
  onSelectArtifact?: (artifactId: string) => void;
  onSelectSideArea?: (sideAreaId: string) => void;
  returnPath?: string;
}

function ArtifactGlyph({
  iconKey,
  size = 15,
}: {
  iconKey: ArtifactMarkerIcon;
  size?: number;
}) {
  switch (iconKey) {
    case 'crown':
      return <Crown size={size} weight="fill" aria-hidden="true" />;
    case 'mask':
      return <MaskHappy size={size} weight="fill" aria-hidden="true" />;
    case 'boat':
      return <Boat size={size} weight="fill" aria-hidden="true" />;
    default:
      return <Sparkle size={size} weight="fill" aria-hidden="true" />;
  }
}

export function IndoorMap({
  route = null,
  floor = 0,
  activeFacilityFilter = null,
  onSelectArtifact,
  onSelectSideArea,
  returnPath = '/visit',
}: IndoorMapProps) {
  const router = useRouter();
  const {
    crowd,
    checkedInArtifacts,
    clearedSideAreas,
    engagementConfig,
    performCheckIn,
  } = useJourney();

  // Accessible Map vs List view toggle & Official GEM Wing focus
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [wingFilter, setWingFilter] = useState<'all' | ThemeWingId>('all');
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);

  // Room scale & PDR geometry state (exact 29:21 match to 580x420 official GEM brochure)
  const [scalePreset, setScalePreset] = useState<RoomScalePreset>('compact');
  const scaleMultiplier = ROOM_SCALE_CONFIG[scalePreset].multiplier;
  const hallWidthM = BASE_HALL_WIDTH_M * scaleMultiplier;
  const hallHeightM = BASE_HALL_HEIGHT_M * scaleMultiplier;
  const startAnchor = useMemo(
    () => scalePoint(START_ANCHOR_BASE, scaleMultiplier),
    [scaleMultiplier],
  );

  // Editable artifact positions in base 29m x 21m coordinates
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

  // Camera & UI State — start framed cleanly on the entire official GEM museum plan
  const [followPlayer, setFollowPlayer] = useState<boolean>(false);
  const [cameraCenter, setCameraCenter] = useState<MeterPoint>(() => ({
    x: (BASE_HALL_WIDTH_M * ROOM_SCALE_CONFIG.compact.multiplier) * 0.5,
    y: (BASE_HALL_HEIGHT_M * ROOM_SCALE_CONFIG.compact.multiplier) * 0.51,
  }));
  const [zoomScale, setZoomScale] = useState<number>(0.78);
  const autoFittedRef = useRef<boolean>(false);
  const [tilt3D, setTilt3D] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [movingSlot, setMovingSlot] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 350,
    height: 360,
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

  // Hydrate saved zoom after returning from /panorama/[id]
  useEffect(() => {
    const saved = loadMapViewportState();
    if (saved.zoom && saved.zoom >= 0.55 && saved.zoom <= 2.2 && saved.zoom !== 1) {
      setZoomScale(saved.zoom);
      autoFittedRef.current = true;
    }
  }, []);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Measure viewport and auto-fit the full official GEM plan edge-to-edge on first load
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setViewportSize({ width: r.width, height: r.height });
        if (!autoFittedRef.current) {
          const fitW = (r.width - 14) / (hallWidthM * PX_PER_METER);
          const fitH = (r.height - 14) / (hallHeightM * PX_PER_METER);
          const fit = Number(Math.max(0.48, Math.min(1.15, Math.min(fitW, fitH))).toFixed(2));
          setZoomScale(fit);
          autoFittedRef.current = true;
        }
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewMode, hallWidthM, hallHeightM]);

  // Keep camera following explorer once active
  useEffect(() => {
    if (followPlayer) {
      setCameraCenter(playerPos);
    }
  }, [playerPos, followPlayer]);

  // Manifest-driven 360° panoramas (single source of truth, zero hardcoded paths)
  const allPinnedPanoramas = useMemo(() => getValidPinnedPanoramas(), []);

  function openPanorama(panoId: string, thumbPath: string) {
    saveMapViewportState({ floor, zoom: zoomScale, pan: { x: 0, y: 0 } });
    if (typeof window !== 'undefined') {
      const img = new window.Image();
      img.src = thumbPath;
    }
    const qs = returnPath !== '/visit' ? `?from=${encodeURIComponent(returnPath)}` : '';
    router.push(`/panorama/${panoId}${qs}`);
  }

  // Help Dock facilities
  const facilitiesVisible = useMemo(() => {
    if (!activeFacilityFilter || activeFacilityFilter.length === 0) return [];
    return SEED_FACILITIES.filter((f) => activeFacilityFilter.includes(f.type));
  }, [activeFacilityFilter]);

  // Current active route stop & Google Maps corridor geometry
  const currentStop = useMemo(() => {
    if (!route || route.stops.length === 0) return null;
    return (
      route.stops.find((s) => !checkedInArtifacts.includes(s.artifactId)) ??
      route.stops[route.stops.length - 1]!
    );
  }, [route, checkedInArtifacts]);

  const activeLeg = useMemo(
    () => getLegDirections({ route, checkedInArtifacts, activeStop: currentStop }),
    [route, checkedInArtifacts, currentStop],
  );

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
    flashToast('Anchored at Main Entrance. Current facing is straight ahead.');
  }, [scaleMultiplier, flashToast]);

  const computeFitZoom = useCallback(
    (wM: number, hM: number) => {
      const fitW = (viewportSize.width - 14) / (wM * PX_PER_METER);
      const fitH = (viewportSize.height - 14) / (hM * PX_PER_METER);
      return Number(Math.max(0.45, Math.min(1.15, Math.min(fitW, fitH))).toFixed(2));
    },
    [viewportSize.width, viewportSize.height],
  );

  const handleScaleChange = useCallback(
    (nextPreset: RoomScalePreset) => {
      const cfg = ROOM_SCALE_CONFIG[nextPreset];
      const nextW = BASE_HALL_WIDTH_M * cfg.multiplier;
      const nextH = BASE_HALL_HEIGHT_M * cfg.multiplier;
      const nextAnchor = scalePoint(START_ANCHOR_BASE, cfg.multiplier);
      setScalePreset(nextPreset);
      setDetectionRadiusM(cfg.defaultRadiusM);
      setPlayerPos(nextAnchor);
      setCameraCenter({ x: nextW * 0.5, y: nextH * 0.51 });
      setZoomScale(computeFitZoom(nextW, nextH));
      setTrail([nextAnchor]);
      setStepCount(0);
      setDistanceWalkedM(0);
      setFollowPlayer(false);
      flashToast(`Floor scale: ${cfg.label}`);
    },
    [flashToast, computeFitZoom],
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

  const focusWing = useCallback(
    (next: 'all' | ThemeWingId) => {
      setWingFilter(next);
      setFollowPlayer(false);
      if (next === 'all') {
        setCameraCenter({ x: hallWidthM * 0.5, y: hallHeightM * 0.51 });
        setZoomScale(computeFitZoom(hallWidthM, hallHeightM));
        return;
      }
      const normTarget: [number, number] =
        next === 'society'
          ? [0.34, 0.52]
          : next === 'kingship'
            ? [0.51, 0.48]
            : next === 'beliefs'
              ? [0.68, 0.52]
              : [0.18, 0.72];
      setCameraCenter({
        x: normTarget[0] * hallWidthM,
        y: normTarget[1] * hallHeightM,
      });
      setZoomScale(Number((computeFitZoom(hallWidthM, hallHeightM) * 1.45).toFixed(2)));
    },
    [hallWidthM, hallHeightM, computeFitZoom],
  );

  // Enable iOS Safari / Android Chrome Motion & Compass sensors inside a single user tap
  const handleEnableSensors = useCallback(async () => {
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setSensorState('unsupported');
      setSensorMsg('Motion sensors unavailable here. Switch to Sim or tap +1 Step.');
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
          setSensorMsg('Motion permission denied. Reload to try again.');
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
      setFollowPlayer(true);
      setCameraCenter(playerPos);
      flashToast('Compass & step counter live. Walk toward Ramses II.');
    } catch {
      setSensorState('denied');
      setSensorMsg('Could not enable motion/compass sensors on this browser.');
    }
  }, [flashToast, playerPos]);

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

  // Enrich the 4 PDR virtual artifacts with live meter distances & directional hints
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

  // Subtle haptic pulse whenever walking into a new artifact's proximity ring (only after user interaction)
  useEffect(() => {
    const detectedId = nearbyItem?.artifact.id ?? null;
    if (detectedId && detectedId !== lastDetectedIdRef.current) {
      if (stepCount > 0 && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([50, 35, 70]);
        } catch {
          // Ignore browser gesture-policy blocks
        }
      }
      setDismissedId(null);
      setCheckinMsg(null);
    } else if (!detectedId) {
      setDismissedId(null);
    }
    lastDetectedIdRef.current = detectedId;
  }, [nearbyItem, stepCount]);

  const clientToHallMeters = useCallback(
    (clientX: number, clientY: number): MeterPoint | null => {
      const el = viewportRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const pxPerM = PX_PER_METER * zoomScale;
      const dxPx = clientX - rect.left - rect.width / 2;
      const dyPx = clientY - rect.top - rect.height / 2;
      return {
        x: Math.max(0.6, Math.min(hallWidthM - 0.6, cameraCenter.x + dxPx / pxPerM)),
        y: Math.max(0.6, Math.min(hallHeightM - 0.6, cameraCenter.y + dyPx / pxPerM)),
      };
    },
    [cameraCenter, zoomScale, hallWidthM, hallHeightM],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, [data-map-interactive="true"]')) return;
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
      flashToast(`Relocated Artifact #${movingSlot} on the GEM plan.`);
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
        setCheckinMsg(`Checked in at ${name} (+${res.pointsAwarded} pts)`);
      } else {
        setCheckinMsg(`Discovered ${name}`);
      }
    } finally {
      setCheckingIn(false);
    }
  };

  const handleZoneTap = (zone: OfficialMapZone) => {
    if (movingSlot !== null || controlMode === 'sim') return;
    if (zone.kind === 'cave' && onSelectSideArea) {
      onSelectSideArea(zone.id);
    }
    setSelectedZoneId((cur) => (cur === zone.id ? null : zone.id));
  };

  const selectedZone = useMemo(
    () => OFFICIAL_GEM_ZONES.find((z) => z.id === selectedZoneId) ?? null,
    [selectedZoneId],
  );

  // Map pixel dimensions (exact 29:21 match with 580x420 brochure viewBox)
  const mapWidthPx = hallWidthM * PX_PER_METER;
  const mapHeightPx = hallHeightM * PX_PER_METER;
  const brochureScaleX = mapWidthPx / MAP_VIEWBOX_W;
  const brochureScaleY = mapHeightPx / MAP_VIEWBOX_H;

  const offsetX = viewportSize.width / 2 - cameraCenter.x * PX_PER_METER * zoomScale;
  const offsetY = viewportSize.height / 2 - cameraCenter.y * PX_PER_METER * zoomScale;

  // Google Maps-style corridor route polylines in map pixel space
  const routeLegs = useMemo(() => {
    const completed: string[] = [];
    const upcoming: string[] = [];
    if (!route) return { completed, upcoming };
    for (let i = 0; i < route.stops.length - 1; i++) {
      const a = route.stops[i]!;
      const b = route.stops[i + 1]!;
      const ca = GALLERY_POLYGONS[a.galleryId]?.center;
      const cb = GALLERY_POLYGONS[b.galleryId]?.center;
      if (!ca || !cb) continue;
      const pts = buildCorridorWaypoints(ca, cb)
        .map(([nx, ny]) => `${(nx * mapWidthPx).toFixed(1)},${(ny * mapHeightPx).toFixed(1)}`)
        .join(' ');
      if (
        checkedInArtifacts.includes(a.artifactId) &&
        checkedInArtifacts.includes(b.artifactId)
      ) {
        completed.push(pts);
      } else {
        upcoming.push(pts);
      }
    }
    return { completed, upcoming };
  }, [route, checkedInArtifacts, mapWidthPx, mapHeightPx]);

  const activeCorridor = useMemo(() => {
    if (!activeLeg || activeLeg.corridorPath.length < 2) return null;
    const pts = activeLeg.corridorPath.map(
      ([nx, ny]) => [nx * mapWidthPx, ny * mapHeightPx] as [number, number],
    );
    const polyStr = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const pLast = pts[pts.length - 1]!;
    const pPrev = pts[pts.length - 2]!;
    const midX = (pPrev[0] + pLast[0]) / 2;
    const midY = (pPrev[1] + pLast[1]) / 2;
    const arrowDeg =
      (Math.atan2(pLast[1] - pPrev[1], pLast[0] - pPrev[0]) * 180) / Math.PI;
    return {
      polyStr,
      midX,
      midY,
      arrowDeg,
      pillText: `${activeLeg.walkMinutes}m · ${activeLeg.totalMetres}m`,
    };
  }, [activeLeg, mapWidthPx, mapHeightPx]);

  const trailSvgPoints = trail
    .map((p) => `${(p.x * PX_PER_METER).toFixed(1)},${(p.y * PX_PER_METER).toFixed(1)}`)
    .join(' ');

  const showEncounterCard =
    nearbyItem !== null && dismissedId !== nearbyItem.artifact.id && !settingsOpen;

  return (
    <section aria-label="Official Grand Egyptian Museum live indoor map" className="space-y-3">
      {/* 1. CLEAN TOP CONTROL BAR (Above map — zero overlap with SVG pins) */}
      <div className="px-gutter space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div
            className="pdr-status-chip"
            data-state={controlMode === 'sim' ? 'sim' : sensorState}
          >
            <span className="pdr-dot" />
            <span className="truncate">
              {controlMode === 'sim'
                ? `Sim · ${stepCount} steps · ${formatShortMeters(distanceWalkedM)}`
                : sensorState === 'active'
                  ? `Live · ${stepCount} steps · ${Math.round(headingDeg)}°`
                  : stepCount > 0
                    ? `Walk · ${stepCount} steps · ${formatShortMeters(distanceWalkedM)}`
                    : 'Atrium Start Anchor'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="pdr-mode-switch" role="group" aria-label="Walking tracking mode">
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

            <button
              type="button"
              onClick={() => setViewMode((m) => (m === 'map' ? 'list' : 'map'))}
              aria-pressed={viewMode === 'list'}
              className="min-h-[38px] px-2.5 rounded-control bg-surface border border-hairline-strong text-label font-medium text-ink inline-flex items-center gap-1 cursor-pointer"
            >
              {viewMode === 'map' ? (
                <>
                  <List size={15} weight="regular" aria-hidden="true" />
                  <span>List</span>
                </>
              ) : (
                <>
                  <MapTrifold size={15} weight="regular" aria-hidden="true" />
                  <span>Map</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Enable Phone Compass & Step Counter CTA (Walk mode idle) */}
        {controlMode === 'sensors' && sensorState === 'idle' && (
          <button
            type="button"
            onClick={handleEnableSensors}
            className="w-full min-h-[44px] px-4 rounded-control bg-accent text-accent-ink text-label font-medium flex items-center justify-center gap-2 cursor-pointer"
          >
            <Compass size={18} weight="regular" aria-hidden="true" />
            <span>Enable Phone Compass &amp; Step Counter</span>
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
            <span>Tap anywhere on the GEM layout to move Artifact #{movingSlot}</span>
            <button type="button" onClick={() => setMovingSlot(null)}>
              Cancel
            </button>
          </div>
        )}

        {/* Live Proximity Radar Strip (Closest 2 Artifacts with meter distance & relative direction) */}
        <div className="pdr-radar-strip">
          {[...enrichedArtifacts]
            .sort((a, b) => a.distanceM - b.distanceM)
            .slice(0, 2)
            .map((item) => (
              <button
                key={item.spot.slot}
                type="button"
                className={`pdr-radar-chip ${item.inRange ? 'in-range' : ''}`}
                style={{
                  borderInlineStartColor: item.inRange ? '#2E8B87' : item.spot.accent,
                }}
                onClick={() => {
                  setViewMode('map');
                  setFollowPlayer(false);
                  setCameraCenter(item.pos);
                  setZoomScale(scalePreset === 'hall' ? 0.95 : 1.35);
                }}
              >
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-bone"
                  style={{
                    backgroundColor: item.inRange ? '#2E8B87' : item.spot.accent,
                  }}
                >
                  <ArtifactGlyph iconKey={item.spot.iconKey} size={14} />
                </span>
                <div className="pdr-chip-text">
                  <span className="pdr-chip-name">{item.artifact.name}</span>
                  <span className="pdr-chip-meta">
                    <strong>{formatShortMeters(item.distanceM)}</strong> · {item.hint}
                  </span>
                </div>
              </button>
            ))}
        </div>

        {/* Official GEM Thematic Wings & Chronological Era Legend (Map mode) */}
        {viewMode === 'map' && (
          <div className="space-y-2">
            <div
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
              role="tablist"
              aria-label="Official museum wings"
            >
              {(
                [
                  ['all', 'Full GEM Plan'],
                  ['society', 'Society'],
                  ['kingship', 'Kingship'],
                  ['beliefs', 'Beliefs'],
                ] as Array<['all' | ThemeWingId, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={wingFilter === id}
                  onClick={() => focusWing(id)}
                  className={`min-h-[34px] px-3 rounded-control border text-[12px] font-medium whitespace-nowrap cursor-pointer ${
                    wingFilter === id
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink border-hairline'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
              {ERA_LEGEND_IDS.map((eraId) => (
                <span key={eraId} className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-[3px] shrink-0"
                    style={{ backgroundColor: ERA_META[eraId].color }}
                    aria-hidden="true"
                  />
                  <span>{ERA_META[eraId].label}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 2. ACCESSIBLE LIST VIEW (WCAG 2.2 AA — Section 8) */}
      {viewMode === 'list' ? (
        <div className="px-gutter space-y-4">
          <div className="space-y-2">
            <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
              Live walking distances from your position
            </h2>
            <ul className="space-y-2">
              {[...enrichedArtifacts]
                .sort((a, b) => a.distanceM - b.distanceM)
                .map((item) => (
                  <li key={item.spot.slot}>
                    <button
                      type="button"
                      onClick={() => onSelectArtifact?.(item.artifact.id)}
                      className="w-full text-left rounded-card bg-surface border border-hairline p-4 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-body font-medium text-ink truncate">
                          {item.artifact.name}
                        </p>
                        <p className="text-label text-ink-muted">
                          Gallery {item.spot.gallery_code} ·{' '}
                          {formatShortMeters(item.distanceM)} {item.hint}
                        </p>
                      </div>
                      <span className="text-label font-medium text-gold-ink shrink-0">
                        {item.discovered ? 'Checked in' : item.inRange ? 'Nearby' : 'Open'}
                      </span>
                    </button>
                  </li>
                ))}
            </ul>
          </div>

          <div className="space-y-2">
            <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
              Your route stops in order
            </h2>
            {!route || route.stops.length === 0 ? (
              <p className="text-label text-ink-muted rounded-card bg-surface border border-hairline p-4">
                No scheduled route stops yet.
              </p>
            ) : (
              <ol className="space-y-2">
                {route.stops.map((stop) => {
                  const art = SEED_ARTIFACTS.find((a) => a.id === stop.artifactId);
                  const gal = SEED_GALLERIES.find((g) => g.id === stop.galleryId);
                  const done = checkedInArtifacts.includes(stop.artifactId);
                  return (
                    <li key={stop.id}>
                      <Link
                        href={`/visit/stop/${stop.artifactId}`}
                        className="flex items-center justify-between gap-3 rounded-card bg-surface border border-hairline p-4"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-body font-medium text-ink">
                            Stop {stop.order}: {art?.name}
                          </p>
                          <p className="text-label text-ink-muted">
                            {gal?.name} · {stop.startTime} · {stop.minutes} min
                          </p>
                        </div>
                        <span className="text-label font-medium text-gold-ink shrink-0">
                          {done ? 'Visited' : 'Open'}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          <div className="space-y-2">
            <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
              {engagementConfig.showFog ? 'Four Caves to uncover' : 'The Four Official Caves'}
            </h2>
            <ul className="space-y-2">
              {SIDE_AREAS.map((area) => {
                const cleared = clearedSideAreas.includes(area.id);
                return (
                  <li key={area.id}>
                    <button
                      type="button"
                      onClick={() => onSelectSideArea?.(area.id)}
                      className="w-full text-left rounded-card bg-surface border border-hairline p-4 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-body font-medium text-ink">{area.name}</p>
                        <p className="text-label text-ink-muted">{area.description}</p>
                      </div>
                      <span className="text-label text-gold-ink font-medium shrink-0">
                        {cleared ? 'Explored' : engagementConfig.showFog ? '? +300' : 'View'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {allPinnedPanoramas.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
                360° panoramic views across GEM
              </h2>
              <ul className="space-y-2">
                {allPinnedPanoramas.map((pano) => (
                  <li key={pano.id}>
                    <button
                      type="button"
                      onClick={() => openPanorama(pano.id, pano.thumbPath)}
                      className="w-full text-left rounded-card bg-surface border border-hairline p-4 flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-control bg-granite text-bone border border-gold flex items-center justify-center shrink-0">
                          <Camera size={17} weight="regular" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-body font-medium text-ink truncate">
                            {pano.title}
                          </p>
                          <p className="text-label text-ink-muted truncate">
                            Interactive 360° Street View
                          </p>
                        </div>
                      </div>
                      <span className="text-label font-medium text-gold-ink shrink-0">
                        Open 360°
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {facilitiesVisible.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-label uppercase tracking-[0.08em] text-ink-muted font-medium">
                Highlighted facilities
              </h2>
              <ul className="space-y-2">
                {facilitiesVisible.map((f) => (
                  <li
                    key={f.id}
                    className="rounded-card bg-surface border border-hairline p-3.5 flex items-center justify-between text-label"
                  >
                    <span className="font-medium text-ink">{f.label}</span>
                    <span className="text-ink-muted">Floor {f.floor}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        /* 3. OFFICIAL GEM INTERACTIVE SVG + UNOBSTRUCTED DOCKED PDR CONTROLS */
        <div className="px-gutter">
          <div className="rounded-card border border-hairline-strong bg-surface overflow-hidden">
            <div className={`pdr-stage ${movingSlot !== null ? 'placing-mode' : ''}`}>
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
                  role="img"
                  aria-label="Official Grand Egyptian Museum 12 galleries and 4 caves floorplan with live walking tracker"
                >
                  <defs>
                    <pattern
                      id="gem-pdr-grid"
                      width={PX_PER_METER}
                      height={PX_PER_METER}
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d={`M ${PX_PER_METER} 0 L 0 0 0 ${PX_PER_METER}`}
                        fill="none"
                        stroke="var(--gem-border)"
                        strokeOpacity="0.45"
                        strokeWidth="0.8"
                      />
                    </pattern>
                  </defs>

                  {/* Architectural Limestone Slab Base */}
                  <rect
                    x={0}
                    y={0}
                    width={mapWidthPx}
                    height={mapHeightPx}
                    rx={14}
                    fill="var(--gem-map-ground)"
                    stroke="var(--gem-map-outline)"
                    strokeOpacity="0.35"
                    strokeWidth="2"
                  />
                  <rect
                    x={2}
                    y={2}
                    width={mapWidthPx - 4}
                    height={mapHeightPx - 4}
                    rx={12}
                    fill="url(#gem-pdr-grid)"
                  />

                  {/* LAYER 1: OFFICIAL GEM BROCHURE ARCHITECTURAL POLYGONS (scaled 1:1 from 580x420) */}
                  <g transform={`scale(${brochureScaleX}, ${brochureScaleY})`}>
                    {/* Giza Pyramids Horizon Vista */}
                    <text
                      x={290}
                      y={18}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      letterSpacing="2"
                      fill="var(--gem-ink-muted)"
                    >
                      GIZA PYRAMIDS HORIZON
                    </text>

                    {/* Diagonal Thematic Wing Labels */}
                    <text
                      x={198}
                      y={399}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="var(--gem-ink)"
                    >
                      Society
                    </text>
                    <text
                      x={365}
                      y={399}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="var(--gem-ink)"
                    >
                      Kingship
                    </text>
                    <text
                      x={495}
                      y={404}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="var(--gem-ink)"
                    >
                      Beliefs
                    </text>

                    {/* Entrance & Exit Markers */}
                    <text
                      x={116}
                      y={404}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="var(--gem-accent)"
                    >
                      Entrance →
                    </text>
                    <text
                      x={52}
                      y={308}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="700"
                      fill="var(--gem-ink-muted)"
                    >
                      ← Exit
                    </text>

                    {/* All 12 Official Galleries + Grand Hall Atrium + Grand Staircase + 4 Caves */}
                    {OFFICIAL_GEM_ZONES.map((z) => {
                      const era = ERA_META[z.era];
                      const isDimmed =
                        wingFilter !== 'all' && z.wing !== wingFilter && z.wing !== 'approach';
                      const isSelected = selectedZoneId === z.id;
                      const isCave = z.kind === 'cave';
                      const isFogged =
                        isCave &&
                        engagementConfig.showFog &&
                        !clearedSideAreas.includes(z.id);

                      const fill = isFogged
                        ? 'var(--gem-fog)'
                        : z.kind === 'atrium'
                          ? 'var(--gem-map-gallery)'
                          : era.color;

                      return (
                        <g
                          key={z.id}
                          data-map-interactive={
                            movingSlot === null && controlMode === 'sensors'
                              ? 'true'
                              : undefined
                          }
                          role="button"
                          tabIndex={0}
                          aria-label={z.name}
                          onClick={(e) => {
                            if (movingSlot === null && controlMode === 'sensors') {
                              e.stopPropagation();
                              handleZoneTap(z);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleZoneTap(z);
                            }
                          }}
                          style={{
                            cursor:
                              movingSlot !== null || controlMode === 'sim'
                                ? 'crosshair'
                                : 'pointer',
                            opacity: isDimmed ? 0.28 : 1,
                            transition: 'opacity 180ms ease',
                          }}
                        >
                          <polygon
                            points={z.svgPoints}
                            fill={fill}
                            fillOpacity={
                              isFogged
                                ? 0.88
                                : z.kind === 'atrium'
                                  ? 0.92
                                  : isSelected
                                    ? 0.98
                                    : 0.82
                            }
                            stroke={isSelected ? '#C09A3E' : era.stroke}
                            strokeWidth={isSelected ? 2.8 : isCave ? 1.4 : 1.2}
                            strokeDasharray={isFogged ? '4 2.5' : undefined}
                            strokeLinejoin="round"
                          />
                          <text
                            x={z.labelX}
                            y={z.labelY}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fontSize={
                              z.kind === 'gallery'
                                ? '12.5'
                                : z.kind === 'cave'
                                  ? '8.5'
                                  : '9.5'
                            }
                            fontWeight="700"
                            fill={
                              isFogged
                                ? '#F4EDDD'
                                : z.kind === 'atrium'
                                  ? 'var(--gem-ink)'
                                  : '#FFFFFF'
                            }
                            style={{ pointerEvents: 'none' }}
                          >
                            {isFogged ? '?' : z.code}
                          </text>
                        </g>
                      );
                    })}
                  </g>

                  {/* LAYER 2: GOOGLE MAPS-STYLE MUSEUM CORRIDOR ROUTE OVERLAYS */}
                  {routeLegs.completed.map((pts, i) => (
                    <polyline
                      key={`done-${i}`}
                      points={pts}
                      fill="none"
                      stroke="#2E8B87"
                      strokeWidth={3.5}
                      strokeDasharray="6 4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity={0.75}
                    />
                  ))}

                  {routeLegs.upcoming.map((pts, i) => (
                    <g key={`up-${i}`}>
                      <polyline
                        points={pts}
                        fill="none"
                        stroke="#F4EDDD"
                        strokeWidth={6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        opacity={0.85}
                      />
                      <polyline
                        points={pts}
                        fill="none"
                        stroke="#1C3C6E"
                        strokeWidth={3.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </g>
                  ))}

                  {activeCorridor && (
                    <g>
                      <polyline
                        points={activeCorridor.polyStr}
                        fill="none"
                        stroke="#F4EDDD"
                        strokeWidth={7.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <polyline
                        points={activeCorridor.polyStr}
                        fill="none"
                        stroke="#1C3C6E"
                        strokeWidth={4.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <g
                        transform={`translate(${activeCorridor.midX}, ${activeCorridor.midY}) rotate(${activeCorridor.arrowDeg})`}
                      >
                        <polygon
                          points="7,0 -4,-4.5 -2,0 -4,4.5"
                          fill="#C09A3E"
                          stroke="#16171B"
                          strokeWidth={0.8}
                        />
                      </g>
                      <g
                        transform={`translate(${activeCorridor.midX}, ${activeCorridor.midY - 13})`}
                      >
                        <rect
                          x={-30}
                          y={-8}
                          width={60}
                          height={15}
                          rx={7.5}
                          fill="#16171B"
                          fillOpacity={0.92}
                          stroke="#C09A3E"
                          strokeWidth={0.9}
                        />
                        <text
                          y={2.5}
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="700"
                          fill="#F4EDDD"
                        >
                          {activeCorridor.pillText}
                        </text>
                      </g>
                    </g>
                  )}

                  {/* Numbered Route Stop Pins (offset when multiple stops share a gallery) */}
                  {(() => {
                    const seenByGallery: Record<string, number> = {};
                    return route?.stops.map((stop) => {
                      const poly = GALLERY_POLYGONS[stop.galleryId];
                      if (!poly) return null;
                      const occ = seenByGallery[stop.galleryId] ?? 0;
                      seenByGallery[stop.galleryId] = occ + 1;
                      const cx = poly.center[0] * mapWidthPx + 12 + occ * 16;
                      const cy = poly.center[1] * mapHeightPx - 12 - occ * 6;
                      const done = checkedInArtifacts.includes(stop.artifactId);
                      const isCurrent = currentStop?.id === stop.id;
                      return (
                        <g
                          key={stop.id}
                          data-map-interactive="true"
                          role="button"
                          tabIndex={0}
                          aria-label={`Route stop ${stop.order}`}
                          transform={`translate(${cx}, ${cy})`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectArtifact?.(stop.artifactId);
                          }}
                          style={{ cursor: 'pointer' }}
                        >
                          <circle
                            r={isCurrent ? 9.5 : 8}
                            fill={done ? '#2E8B87' : isCurrent ? '#C09A3E' : '#1C3C6E'}
                            stroke="#F4EDDD"
                            strokeWidth={1.6}
                          />
                          <text
                            y={3}
                            textAnchor="middle"
                            fontSize="8"
                            fontWeight="800"
                            fill={isCurrent ? '#16171B' : '#F4EDDD'}
                          >
                            {done ? '✓' : stop.order}
                          </text>
                        </g>
                      );
                    });
                  })()}

                  {/* LAYER 3: HELP DOCK FACILITY PINS */}
                  {facilitiesVisible.map((f) => {
                    const fx = f.point[0] * mapWidthPx;
                    const fy = f.point[1] * mapHeightPx;
                    const urgent = f.type === 'exit' || f.type === 'clinic';
                    return (
                      <g key={f.id} transform={`translate(${fx}, ${fy})`}>
                        <circle
                          r={7.5}
                          fill={urgent ? '#B4572A' : '#1C3C6E'}
                          stroke="#F4EDDD"
                          strokeWidth={1.5}
                        />
                        <text
                          y={2.5}
                          textAnchor="middle"
                          fontSize="7"
                          fontWeight="800"
                          fill="#F4EDDD"
                        >
                          {f.type === 'exit'
                            ? 'EX'
                            : f.type === 'clinic'
                              ? '+'
                              : f.type.startsWith('toilet')
                                ? 'WC'
                                : '•'}
                        </text>
                      </g>
                    );
                  })}

                  {/* LAYER 4: MANIFEST-DRIVEN 360° CAMERA MARKERS (Always above fog) */}
                  {allPinnedPanoramas.map((pano) => {
                    if (!pano.pin) return null;
                    const px = pano.pin[0] * mapWidthPx;
                    const py = pano.pin[1] * mapHeightPx;
                    return (
                      <g
                        key={pano.id}
                        data-map-interactive="true"
                        role="button"
                        tabIndex={0}
                        aria-label={`Open 360 view: ${pano.title}`}
                        transform={`translate(${px - 13}, ${py + 12})`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openPanorama(pano.id, pano.thumbPath);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openPanorama(pano.id, pano.thumbPath);
                          }
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <circle
                          r={9.5}
                          fill="#16171B"
                          stroke="#C09A3E"
                          strokeWidth={1.6}
                        />
                        <rect
                          x={-4.8}
                          y={-3}
                          width={9.6}
                          height={6.2}
                          rx={1.5}
                          fill="none"
                          stroke="#F4EDDD"
                          strokeWidth={1.2}
                        />
                        <circle
                          cx={0}
                          cy={0.2}
                          r={1.7}
                          fill="none"
                          stroke="#C09A3E"
                          strokeWidth={1.2}
                        />
                      </g>
                    );
                  })}

                  {/* LAYER 5: LIVE PDR NAVIGATION (Anchor, Breadcrumb Trail, Guide Line, Proximity Rings, Compass Avatar) */}
                  <g
                    transform={`translate(${startAnchor.x * PX_PER_METER}, ${startAnchor.y * PX_PER_METER})`}
                  >
                    <circle
                      r={11}
                      fill="#1C3C6E"
                      fillOpacity={0.14}
                      stroke="#1C3C6E"
                      strokeWidth="1.4"
                      strokeDasharray="3 2"
                    />
                    <circle r={4} fill="#1C3C6E" />
                  </g>

                  {trail.length > 1 && (
                    <polyline
                      points={trailSvgPoints}
                      fill="none"
                      stroke="#B4572A"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity="0.88"
                    />
                  )}

                  {closestItem && (
                    <line
                      x1={playerPos.x * PX_PER_METER}
                      y1={playerPos.y * PX_PER_METER}
                      x2={closestItem.pos.x * PX_PER_METER}
                      y2={closestItem.pos.y * PX_PER_METER}
                      stroke={closestItem.inRange ? '#2E8B87' : '#C09A3E'}
                      strokeWidth="2"
                      strokeDasharray="5 4"
                      strokeOpacity="0.85"
                    />
                  )}

                  {/* PDR Artifact Proximity Rings */}
                  {enrichedArtifacts.map((item) => {
                    const cx = item.pos.x * PX_PER_METER;
                    const cy = item.pos.y * PX_PER_METER;
                    const rPx = detectionRadiusM * PX_PER_METER;
                    return (
                      <g key={item.spot.slot} transform={`translate(${cx}, ${cy})`}>
                        <circle
                          r={rPx}
                          fill={item.inRange ? '#2E8B87' : item.spot.accent}
                          fillOpacity={item.inRange ? 0.22 : 0.11}
                          stroke={item.inRange ? '#2E8B87' : item.spot.accent}
                          strokeWidth={item.inRange ? 2.2 : 1.4}
                          strokeDasharray={item.inRange ? undefined : '4 3'}
                          style={{ pointerEvents: 'none' }}
                        />
                        <circle
                          r={7.5}
                          fill={item.inRange ? '#2E8B87' : item.spot.accent}
                          stroke="#F4EDDD"
                          strokeWidth="1.8"
                          data-map-interactive="true"
                          style={{ cursor: 'pointer' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectArtifact?.(item.artifact.id);
                          }}
                        />
                        <text
                          y={2.8}
                          textAnchor="middle"
                          fontSize="7.5"
                          fontWeight="800"
                          fill="#F4EDDD"
                          style={{ pointerEvents: 'none' }}
                        >
                          {item.spot.slot}
                        </text>
                        {item.discovered && (
                          <circle
                            cx={6.5}
                            cy={-6.5}
                            r={4}
                            fill="#2E8B87"
                            stroke="#F4EDDD"
                            strokeWidth="1.2"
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
                        d="M 0 0 L -16 -36 A 40 40 0 0 1 16 -36 Z"
                        fill="#1C3C6E"
                        fillOpacity="0.26"
                      />
                      <polygon points="0,-16 -4.5,-8.5 4.5,-8.5" fill="#C09A3E" />
                    </g>
                    <circle
                      r={16}
                      fill="none"
                      stroke="#1C3C6E"
                      strokeWidth="1.6"
                      className="pdr-radar-svg"
                    />
                    <circle r={8.5} fill="#1C3C6E" stroke="#F4EDDD" strokeWidth="2.5" />
                    <circle r={3} fill="#C09A3E" />
                  </g>
                </svg>
              </div>

              {/* Scale Bar (Top-Left Inset) */}
              <div className="pdr-scale-bar" aria-hidden="true">
                <span
                  className="pdr-scale-line"
                  style={{
                    width: `${Math.max(24, Math.min(84, Math.round(PX_PER_METER * zoomScale * 2)))}px`,
                  }}
                />
                <span>2m</span>
              </div>

              {/* Transient Toast (Top-Center Inset) */}
              {toast && <div className="pdr-toast-inset">{toast}</div>}
            </div>
            </div>

            {/* Docked Controls Below SVG — 0% overlap over galleries, pins, or 360° markers */}
            <div className="border-t border-hairline bg-surface p-3 space-y-2.5">
              {/* Row A: Live Distance Guidance + Step / Sim D-Pad */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  className={`pdr-compass-pill flex-1 min-w-0 ${nearbyItem ? 'detected' : ''}`}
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
                      <span className="truncate">
                        Near {nearbyItem.artifact.name} ({formatShortMeters(nearbyItem.distanceM)})
                      </span>
                    </>
                  ) : closestItem ? (
                    <>
                      <NavigationArrow size={13} weight="fill" aria-hidden="true" />
                      <span className="truncate">
                        {formatShortMeters(closestItem.distanceM)} {closestItem.hint} →{' '}
                        {closestItem.artifact.name.split(' ').slice(0, 3).join(' ')}
                      </span>
                    </>
                  ) : null}
                </button>

                {controlMode === 'sim' ? (
                  <div className="inline-flex items-center gap-1 shrink-0" role="group" aria-label="Simulate walking">
                    <button
                      type="button"
                      className="pdr-dock-btn"
                      onClick={() => {
                        setHeadingDeg(0);
                        takeStep(0);
                      }}
                      aria-label="Walk North"
                    >
                      <ArrowUp size={15} weight="bold" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="pdr-dock-btn"
                      onClick={() => {
                        setHeadingDeg(270);
                        takeStep(270);
                      }}
                      aria-label="Walk West"
                    >
                      <ArrowLeft size={15} weight="bold" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="pdr-dock-btn"
                      onClick={() => {
                        setHeadingDeg(180);
                        takeStep(180);
                      }}
                      aria-label="Walk South"
                    >
                      <ArrowDown size={15} weight="bold" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="pdr-dock-btn"
                      onClick={() => {
                        setHeadingDeg(90);
                        takeStep(90);
                      }}
                      aria-label="Walk East"
                    >
                      <ArrowRight size={15} weight="bold" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="pdr-step-btn shrink-0"
                    onClick={() => takeStep()}
                    title="Advance 1 step along your compass heading"
                  >
                    <span className="inline-flex items-center gap-1">
                      <Footprints size={15} weight="regular" aria-hidden="true" />
                      <span>+1 Step</span>
                    </span>
                    {sensorState === 'active' && (
                      <span className="pdr-motion-bar">
                        <span style={{ width: `${Math.round(motionPulse * 100)}%` }} />
                      </span>
                    )}
                  </button>
                )}
              </div>

              {/* Row B: Clean 6-Button Map & PDR Toolbar */}
              <div className="grid grid-cols-6 gap-1.5" role="toolbar" aria-label="Map and walking controls">
                <button
                  type="button"
                  className="pdr-fab w-full"
                  onClick={handleResetToStartAnchor}
                  title="Reset to Start Anchor & Calibrate Forward"
                  aria-label="Reset to Start Anchor"
                >
                  <Anchor size={16} weight="regular" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={`pdr-fab w-full ${followPlayer ? 'active' : ''}`}
                  onClick={() => {
                    setFollowPlayer(true);
                    setCameraCenter(playerPos);
                  }}
                  aria-label="Follow explorer"
                  title="Follow explorer"
                >
                  <CrosshairSimple size={16} weight="regular" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={`pdr-fab w-full ${tilt3D ? 'active' : ''}`}
                  onClick={() => setTilt3D((v) => !v)}
                  aria-label="Toggle 3D tilt"
                  title="Toggle 2D / 3D tilt"
                >
                  <Cube size={16} weight="regular" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="pdr-fab w-full"
                  onClick={() =>
                    setZoomScale((z) => Math.max(0.45, Number((z - 0.18).toFixed(2))))
                  }
                  aria-label="Zoom out"
                >
                  <Minus size={16} weight="bold" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="pdr-fab w-full"
                  onClick={() =>
                    setZoomScale((z) => Math.min(2.1, Number((z + 0.18).toFixed(2))))
                  }
                  aria-label="Zoom in"
                >
                  <Plus size={16} weight="bold" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className={`pdr-fab w-full ${settingsOpen ? 'active' : ''}`}
                  onClick={() => setSettingsOpen((v) => !v)}
                  aria-label="Indoor walk calibration"
                  title="Calibration & floor scale"
                >
                  <SlidersHorizontal size={16} weight="regular" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. BELOW-MAP STACKED CARDS (Zero clipping, zero Help Dock overlap) */}

      {/* Nearby Artifact Encounter Card */}
      {showEncounterCard && nearbyItem && (
        <div className="px-gutter">
          <div className="pdr-card encounter" aria-live="polite">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-faience">
                <ArtifactGlyph iconKey={nearbyItem.spot.iconKey} size={14} />
                <span>
                  Nearby · {formatShortMeters(nearbyItem.distanceM)} · Gallery{' '}
                  {nearbyItem.spot.gallery_code}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setDismissedId(nearbyItem.artifact.id)}
                aria-label="Minimize encounter"
                className="w-8 h-8 rounded-full bg-surface-alt text-ink flex items-center justify-center cursor-pointer"
              >
                <X size={15} weight="bold" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-1">
              <h3 className="font-display text-subhead text-ink">
                {nearbyItem.artifact.name}
              </h3>
              <p className="text-label text-ink-muted">{nearbyItem.artifact.shortNote}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={checkingIn}
                onClick={() =>
                  handleCheckin(nearbyItem.artifact.id, nearbyItem.artifact.name)
                }
                className="flex-1 min-w-[130px] min-h-[44px] px-4 rounded-control bg-accent text-accent-ink text-label font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {nearbyItem.discovered ? (
                  <>
                    <Check size={16} weight="bold" aria-hidden="true" />
                    <span>Discovered</span>
                  </>
                ) : checkingIn ? (
                  <span>Checking in...</span>
                ) : (
                  <span>Check In Here</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleReAnchorAt(nearbyItem.pos, nearbyItem.artifact.name)}
                className="min-h-[44px] px-3 rounded-control bg-bg border border-hairline-strong text-label font-medium text-ink inline-flex items-center gap-1.5 cursor-pointer"
                title="Snap your indoor position to this artifact to clear drift"
              >
                <MapPin size={15} weight="regular" aria-hidden="true" />
                <span>Re-Anchor</span>
              </button>

              {onSelectArtifact && (
                <button
                  type="button"
                  onClick={() => onSelectArtifact(nearbyItem.artifact.id)}
                  className="min-h-[44px] px-3 rounded-control bg-bg border border-hairline-strong text-label font-medium text-ink cursor-pointer"
                >
                  Open Story
                </button>
              )}
            </div>

            {checkinMsg && (
              <p className="text-label font-medium text-faience">{checkinMsg}</p>
            )}
          </div>
        </div>
      )}

      {/* Official Gallery Zone Inspector (Appears when tapping any of the 12 galleries / Atrium / Staircase) */}
      {selectedZone && selectedZone.kind !== 'cave' && !settingsOpen && (
        <div className="px-gutter">
          <div className="pdr-card">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium uppercase tracking-[0.06em]">
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-bone"
                    style={{ backgroundColor: ERA_META[selectedZone.era].color }}
                  >
                    {ERA_META[selectedZone.era].years}
                  </span>
                  <span className="text-ink-muted">{WING_META[selectedZone.wing]}</span>
                </div>
                <h3 className="font-display text-subhead text-ink">
                  {selectedZone.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedZoneId(null)}
                aria-label="Close gallery inspector"
                className="w-8 h-8 rounded-full bg-surface-alt text-ink flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X size={15} weight="bold" aria-hidden="true" />
              </button>
            </div>

            <p className="text-label text-ink-muted">{selectedZone.focus}</p>
            <p className="text-label text-ink">
              <span className="font-medium">Highlights:</span> {selectedZone.highlights}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2 text-[12px] text-ink-muted">
                {selectedZone.hasAccessibleWc && (
                  <span className="inline-flex items-center gap-1">
                    <Wheelchair size={14} weight="regular" aria-hidden="true" />
                    <span>Step-free</span>
                  </span>
                )}
                {(() => {
                  const occ = crowd?.galleries[selectedZone.galleryId]?.occupancy ?? 0.35;
                  const band = getCrowdBand(occ);
                  return (
                    <span>
                      · Crowd: <strong className="text-ink">{band.label}</strong>
                    </span>
                  );
                })()}
              </div>

              <button
                type="button"
                onClick={() => onSelectArtifact?.(selectedZone.artifactId)}
                className="min-h-[40px] px-3.5 rounded-control bg-accent text-accent-ink text-label font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Open highlight</span>
                <ArrowRight size={15} weight="regular" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Indoor Walk Calibration Card (Never clips off screen) */}
      {settingsOpen && (
        <div className="px-gutter">
          <div className="pdr-card">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-body font-semibold text-ink">
                <SlidersHorizontal size={18} weight="regular" aria-hidden="true" />
                <span>Indoor Walk Calibration</span>
              </span>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Close calibration"
                className="w-8 h-8 rounded-full bg-surface-alt text-ink flex items-center justify-center cursor-pointer"
              >
                <X size={15} weight="bold" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-control bg-bg border border-hairline p-2.5 text-center text-label">
              <div>
                <p className="text-ink-muted text-[11px]">Steps</p>
                <p className="font-semibold text-ink">{stepCount}</p>
              </div>
              <div>
                <p className="text-ink-muted text-[11px]">Walked</p>
                <p className="font-semibold text-ink">{formatShortMeters(distanceWalkedM)}</p>
              </div>
              <div>
                <p className="text-ink-muted text-[11px]">Heading</p>
                <p className="font-semibold text-ink">{Math.round(headingDeg)}°</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['compact', 'hall'] as RoomScalePreset[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleScaleChange(key)}
                  className={`min-h-[42px] px-2.5 rounded-control border text-label font-medium cursor-pointer ${
                    scalePreset === key
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-bg text-ink border-hairline-strong'
                  }`}
                >
                  {ROOM_SCALE_CONFIG[key].label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                handleResetToStartAnchor();
                setSettingsOpen(false);
              }}
              className="w-full min-h-[44px] px-4 rounded-control bg-accent text-accent-ink text-label font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Anchor size={16} weight="regular" aria-hidden="true" />
              <span>Reset to Start Anchor &amp; Calibrate Forward</span>
            </button>

            <label className="pdr-slider-row text-label text-ink">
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

            <label className="pdr-slider-row text-label text-ink">
              <span>
                Detection Radius: <strong>{detectionRadiusM.toFixed(1)}m</strong>
              </span>
              <input
                type="range"
                min={1.0}
                max={4.5}
                step={0.1}
                value={detectionRadiusM}
                onChange={(e) => setDetectionRadiusM(Number(e.target.value))}
              />
            </label>

            <label className="pdr-slider-row text-label text-ink">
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

            <div className="space-y-1.5">
              <p className="text-label font-medium text-ink-muted">
                Relocate an artifact on the GEM floorplan:
              </p>
              <div className="grid grid-cols-2 gap-2">
                {enrichedArtifacts.map((item) => (
                  <button
                    key={item.spot.slot}
                    type="button"
                    onClick={() => {
                      setMovingSlot(item.spot.slot);
                      setSettingsOpen(false);
                    }}
                    className="min-h-[40px] px-2.5 rounded-control bg-bg border border-hairline-strong text-label font-medium text-ink inline-flex items-center gap-1.5 truncate cursor-pointer"
                  >
                    <ArtifactGlyph iconKey={item.spot.iconKey} size={14} />
                    <span className="truncate">
                      {item.artifact.name.split(' ').slice(0, 2).join(' ')}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
