'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Anchor,
  ArrowRight,
  Camera,
  ChatCircleText,
  Check,
  CheckCircle,
  Compass,
  CrosshairSimple,
  Footprints,
  Lightbulb,
  List,
  LockSimple,
  MapPin,
  MapTrifold,
  SlidersHorizontal,
  UserCircle,
  Wheelchair,
  X,
} from '@phosphor-icons/react';
import { DiscoveryHookCard } from '@/components/DiscoveryHookCard';
import { ProfileSheet } from '@/components/ProfileSheet';
import { TutankhamunQueueControl } from '@/components/TutankhamunQueueControl';
import { MustSeeTag } from '@/components/ui/Primitives';
import { useJourney } from '@/context/JourneyContext';
import {
  ERA_META,
  GALLERY_POLYGONS,
  GEM_BUILDING_OUTLINE_SVG,
  GEM_SITE_GARDENS,
  GEM_SITE_LANDMARKS,
  GEM_SITE_PLAZA_SVG,
  GEM_STAIR_ROOMS,
  MAP_VIEWBOX_H,
  MAP_VIEWBOX_W,
  OFFICIAL_GEM_ZONES,
  SIDE_AREAS,
  type OfficialMapZone,
} from '@/data/floorplan';
import { SEED_ARTIFACTS, SEED_FACILITIES, SEED_GALLERIES } from '@/data/seed';
import { getCrowdBand } from '@/lib/crowd';
import { loadMapViewportState, saveMapViewportState } from '@/lib/mapState';
import {
  buildCorridorWaypoints,
  getLegDirections,
  getRemainingRouteStats,
} from '@/lib/navigation';
import { getValidPinnedPanoramas } from '@/lib/panoramas';
import {
  getMotionPermissionState,
  requestMotionAndCompassPermission,
  requiresExplicitSensorGesture,
} from '@/lib/sensors';
import type { FacilityType, Floor, Quest, Route } from '@/lib/types';
import {
  BASE_HALL_HEIGHT_M,
  BASE_HALL_WIDTH_M,
  bearingInHall,
  distMeters,
  formatShortMeters,
  normalizeDeg,
  normToMeters,
  relativeDirectionHint,
  ROOM_SCALE_CONFIG,
  scalePoint,
  smoothAngleDeg,
  START_ANCHOR_BASE,
  StepDetector,
  stepInDirection,
  type MeterPoint,
  type RoomScalePreset,
} from '@/map/indoorPdr';

type SensorState = 'idle' | 'granted' | 'denied' | 'unsupported';
type ControlMode = 'sensors' | 'sim';

const PX_PER_METER = 48;
const DEFAULT_ZOOM = 0.62;

const FLOORS: Array<{ value: Floor; shortLabel: string; ariaLabel: string }> = [
  { value: 0, shortLabel: 'Ground', ariaLabel: 'Ground floor' },
  { value: 1, shortLabel: 'L1', ariaLabel: 'Level 1' },
  { value: 2, shortLabel: 'L2', ariaLabel: 'Level 2' },
];

interface ChevronMarker {
  x: number;
  y: number;
  angleDeg: number;
}

/**
 * Computes direction chevrons spaced every `spacingPx` along an SVG polyline
 * so the route reads as a walk and not a wire.
 */
function samplePolylineChevrons(
  points: Array<[number, number]>,
  spacingPx: number,
): ChevronMarker[] {
  const out: ChevronMarker[] = [];
  if (points.length < 2) return out;

  // Compute total length first so very short legs still get one centred chevron
  let totalLen = 0;
  const segLens: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1]![0] - points[i]![0];
    const dy = points[i + 1]![1] - points[i]![1];
    const len = Math.hypot(dx, dy);
    segLens.push(len);
    totalLen += len;
  }
  if (totalLen < 36) return out;

  const padEnd = 22;
  let nextDist = Math.min(spacingPx * 0.5, totalLen * 0.5);
  let walked = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const [x1, y1] = points[i]!;
    const [x2, y2] = points[i + 1]!;
    const segLen = segLens[i]!;
    if (segLen < 1) continue;
    const angleDeg = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;

    while (nextDist <= walked + segLen && nextDist <= totalLen - padEnd) {
      const t = (nextDist - walked) / segLen;
      if (nextDist >= padEnd || totalLen < spacingPx) {
        out.push({
          x: x1 + (x2 - x1) * t,
          y: y1 + (y2 - y1) * t,
          angleDeg,
        });
      }
      nextDist += spacingPx;
    }
    walked += segLen;
  }
  return out;
}

/**
 * Honest four-state sensor / position description per gem-demo-truth.
 */
function getPositionStatusCopy(
  controlMode: ControlMode,
  sensorState: SensorState,
  receivingEvents: boolean,
): string {
  if (controlMode === 'sensors' && sensorState === 'granted') {
    if (receivingEvents) {
      return 'Compass and steps (beta)';
    }
    return 'Sensors granted, waiting for motion · Demo hall';
  }
  if (sensorState === 'denied') {
    return 'Sensor permission denied · Demo hall, position simulated';
  }
  if (sensorState === 'unsupported') {
    return 'Motion sensors unsupported · Demo hall, position simulated';
  }
  return 'Demo hall, position simulated';
}

function shortArtifactLabel(name: string): string {
  if (name.length <= 22) return name;
  return `${name.slice(0, 20).trimEnd()}…`;
}

function floorLabel(f: Floor): string {
  return f === 0 ? 'Ground' : `Level ${f}`;
}

export interface IndoorMapProps {
  route?: Route | null;
  floor?: Floor;
  onFloorChange?: (f: Floor) => void;
  activeFacilityFilter?: FacilityType[] | null;
  onSelectArtifact?: (artifactId: string) => void;
  onSelectSideArea?: (sideAreaId: string) => void;
  returnPath?: string;
}

/**
 * GEM Indoor Map — Museum-handbook visual system.
 * - At most 3 overlays at once: top-left scale bar, 3-segment floor control,
 *   and one bottom call-to-action bar. Everything else lives in a sheet.
 * - 4px accent route line with direction chevrons every ~80px.
 * - Next stop is the only element with a halo; stop after it is solid;
 *   other upcoming stops are hairline outlines; visited stops go muted.
 * - Must-see stops carry the ochre lock glyph at numeral size.
 * - Exactly one pulsing element: the location dot.
 */
export function IndoorMap({
  route = null,
  floor = 0,
  onFloorChange,
  activeFacilityFilter = null,
  returnPath = '/visit',
}: IndoorMapProps) {
  const router = useRouter();
  const {
    crowd,
    quests,
    checkedInArtifacts,
    clearedSideAreas,
    engagementConfig,
    performCheckIn,
    currentDiscoveryHook,
    acceptDiscoveryHook,
    declineDiscoveryHook,
  } = useJourney();

  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [profileOpen, setProfileOpen] = useState(false);
  const [toolsSheetOpen, setToolsSheetOpen] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [selectedStopArtifactId, setSelectedStopArtifactId] = useState<string | null>(null);
  const [manualFloorChosen, setManualFloorChosen] = useState(false);

  // Room scale & PDR geometry (same interface for demo path & phone sensors)
  const [scalePreset, setScalePreset] = useState<RoomScalePreset>('compact');
  const scaleMultiplier = ROOM_SCALE_CONFIG[scalePreset].multiplier;
  const hallWidthM = BASE_HALL_WIDTH_M * scaleMultiplier;
  const hallHeightM = BASE_HALL_HEIGHT_M * scaleMultiplier;

  const [detectionRadiusM, setDetectionRadiusM] = useState<number>(
    ROOM_SCALE_CONFIG.compact.defaultRadiusM,
  );
  const [stepLengthM, setStepLengthM] = useState<number>(0.75);
  const [stepThreshold, setStepThreshold] = useState<number>(1.2);

  // Position & sensor state (defaults to simulated demo hall until real sensor events arrive)
  const [controlMode, setControlMode] = useState<ControlMode>('sim');
  const [sensorState, setSensorState] = useState<SensorState>('idle');
  const [receivingSensorEvents, setReceivingSensorEvents] = useState<boolean>(false);
  const [playerPos, setPlayerPos] = useState<MeterPoint>(() =>
    scalePoint(START_ANCHOR_BASE, ROOM_SCALE_CONFIG.compact.multiplier),
  );
  const [headingDeg, setHeadingDeg] = useState<number>(0);
  const [stepCount, setStepCount] = useState<number>(0);

  // Camera framed to read the hall, player, and upcoming route in one second
  const [followPlayer, setFollowPlayer] = useState<boolean>(false);
  const [cameraCenter, setCameraCenter] = useState<MeterPoint>(() => ({
    x: BASE_HALL_WIDTH_M * 0.48,
    y: BASE_HALL_HEIGHT_M * 0.56,
  }));
  const [zoomScale, setZoomScale] = useState<number>(DEFAULT_ZOOM);
  const [toast, setToast] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 390,
    height: 780,
  });

  // In-map stop interaction
  const [dismissedPopupId, setDismissedPopupId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<boolean>(false);
  const [hintOpen, setHintOpen] = useState<boolean>(false);
  const [puzzleError, setPuzzleError] = useState<string | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stepDetectorRef = useRef(new StepDetector());
  const rawCompassRef = useRef<number | null>(null);
  const compassOffsetRef = useRef<number | null>(null);
  const headingRef = useRef<number>(0);
  const stepLengthRef = useRef<number>(stepLengthM);
  const stepThresholdRef = useRef<number>(stepThreshold);
  const hallBoundsRef = useRef({ widthM: hallWidthM, heightM: hallHeightM });
  const lastProximityKeyRef = useRef<string | null>(null);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    startCam: MeterPoint;
  } | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);

  headingRef.current = headingDeg;
  stepLengthRef.current = stepLengthM;
  stepThresholdRef.current = stepThreshold;
  hallBoundsRef.current = { widthM: hallWidthM, heightM: hallHeightM };

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  }, []);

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
  }, [viewMode]);

  useEffect(() => {
    const saved = loadMapViewportState();
    if (saved.zoom && saved.zoom >= 0.45 && saved.zoom <= 2.4 && saved.zoom !== 1) {
      setZoomScale(saved.zoom);
    }
  }, []);

  useEffect(() => {
    if (followPlayer) {
      setCameraCenter(playerPos);
    }
  }, [playerPos, followPlayer]);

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

  const facilitiesVisible = useMemo(() => {
    if (!activeFacilityFilter || activeFacilityFilter.length === 0) return [];
    return SEED_FACILITIES.filter((f) => activeFacilityFilter.includes(f.type));
  }, [activeFacilityFilter]);

  const routePoints = useMemo(() => {
    if (!route) return [];
    const seenByGallery: Record<string, number> = {};
    return route.stops.map((stop) => {
      const poly = GALLERY_POLYGONS[stop.galleryId];
      const occ = seenByGallery[stop.galleryId] ?? 0;
      seenByGallery[stop.galleryId] = occ + 1;
      const normCenter: [number, number] = poly
        ? [
            Math.min(0.92, poly.center[0] + occ * 0.045),
            Math.max(0.08, poly.center[1] - occ * 0.03),
          ]
        : [0.22, 0.8];
      const pos = normToMeters(normCenter, hallWidthM, hallHeightM);
      const artifact = SEED_ARTIFACTS.find((a) => a.id === stop.artifactId) ?? SEED_ARTIFACTS[0]!;
      const gallery = SEED_GALLERIES.find((g) => g.id === stop.galleryId);
      const quest = quests.find((q) => q.id === stop.questId || q.artifactId === stop.artifactId);
      const done = checkedInArtifacts.includes(stop.artifactId);
      const distanceM = distMeters(playerPos, pos);
      const bearing = bearingInHall(playerPos, pos);
      return {
        stop,
        artifact,
        gallery,
        floor: (gallery?.floor ?? 0) as Floor,
        quest,
        pos,
        normCenter,
        done,
        distanceM,
        bearing,
        hint: relativeDirectionHint(headingDeg, bearing),
        inRange: distanceM <= detectionRadiusM,
      };
    });
  }, [route, hallWidthM, hallHeightM, quests, checkedInArtifacts, playerPos, headingDeg, detectionRadiusM]);

  const unvisitedPoints = useMemo(() => routePoints.filter((p) => !p.done), [routePoints]);
  const activeStopPoint = unvisitedPoints[0] ?? routePoints[routePoints.length - 1] ?? null;
  const secondStopPoint = unvisitedPoints[1] ?? null;
  const allStopsDone = routePoints.length > 0 && unvisitedPoints.length === 0;

  // Keep floor indicator aligned with the next stop until the visitor switches floors manually
  useEffect(() => {
    if (!manualFloorChosen && activeStopPoint && activeStopPoint.floor !== floor) {
      onFloorChange?.(activeStopPoint.floor);
    }
  }, [manualFloorChosen, activeStopPoint, floor, onFloorChange]);

  const proximityStop = useMemo(() => {
    const inRange = routePoints
      .filter((p) => p.inRange && !p.done)
      .sort((a, b) => a.distanceM - b.distanceM);
    return inRange[0] ?? null;
  }, [routePoints]);

  const proximityCave = useMemo(() => {
    if (!engagementConfig.showFog) return null;
    for (const area of SIDE_AREAS) {
      if (clearedSideAreas.includes(area.id)) continue;
      const pos = normToMeters(area.center, hallWidthM, hallHeightM);
      const d = distMeters(playerPos, pos);
      if (d <= detectionRadiusM) {
        return { area, pos, distanceM: d };
      }
    }
    return null;
  }, [engagementConfig.showFog, clearedSideAreas, hallWidthM, hallHeightM, playerPos, detectionRadiusM]);

  useEffect(() => {
    const key = proximityStop
      ? `stop:${proximityStop.artifact.id}`
      : proximityCave
        ? `cave:${proximityCave.area.id}`
        : null;
    if (key && key !== lastProximityKeyRef.current) {
      setDismissedPopupId(null);
      setHintOpen(false);
      setPuzzleError(null);
    } else if (!key) {
      setDismissedPopupId(null);
    }
    lastProximityKeyRef.current = key;
  }, [proximityStop, proximityCave]);

  const legDirections = useMemo(
    () =>
      getLegDirections({
        route,
        checkedInArtifacts,
        activeStop: activeStopPoint?.stop ?? null,
      }),
    [route, checkedInArtifacts, activeStopPoint],
  );

  const remainingStats = useMemo(
    () => getRemainingRouteStats(route, checkedInArtifacts),
    [route, checkedInArtifacts],
  );

  const takeStep = useCallback((overrideHeadingDeg?: number, customLengthM?: number) => {
    const dir = overrideHeadingDeg ?? headingRef.current;
    const len = customLengthM ?? stepLengthRef.current;
    setPlayerPos((prev) => stepInDirection(prev, dir, len, hallBoundsRef.current));
    setStepCount((c) => c + 1);
    setFollowPlayer(true);
  }, []);

  const stepTowardActiveStop = useCallback(() => {
    if (!activeStopPoint) {
      takeStep();
      return;
    }
    const dist = distMeters(playerPos, activeStopPoint.pos);
    const bearing = bearingInHall(playerPos, activeStopPoint.pos);
    setHeadingDeg(bearing);
    const moveLen = Math.min(Math.max(stepLengthRef.current * 1.4, 1.0), Math.max(0.4, dist - 0.5));
    takeStep(bearing, moveLen);
  }, [activeStopPoint, playerPos, takeStep]);

  const handleResetToStartAnchor = useCallback(() => {
    const anchor = scalePoint(START_ANCHOR_BASE, scaleMultiplier);
    stepDetectorRef.current.reset();
    compassOffsetRef.current = rawCompassRef.current;
    setHeadingDeg(0);
    setPlayerPos(anchor);
    setCameraCenter({
      x: hallWidthM * 0.48,
      y: hallHeightM * 0.56,
    });
    setZoomScale(DEFAULT_ZOOM);
    setStepCount(0);
    setFollowPlayer(false);
    setDismissedPopupId(null);
    flashToast('Reset to Main Entrance');
  }, [scaleMultiplier, hallWidthM, hallHeightM, flashToast]);

  const handleScaleChange = useCallback(
    (nextPreset: RoomScalePreset) => {
      const cfg = ROOM_SCALE_CONFIG[nextPreset];
      const nextAnchor = scalePoint(START_ANCHOR_BASE, cfg.multiplier);
      setScalePreset(nextPreset);
      setDetectionRadiusM(cfg.defaultRadiusM);
      setPlayerPos(nextAnchor);
      setCameraCenter({
        x: BASE_HALL_WIDTH_M * cfg.multiplier * 0.48,
        y: BASE_HALL_HEIGHT_M * cfg.multiplier * 0.56,
      });
      setStepCount(0);
      setFollowPlayer(false);
      flashToast(`Scale: ${cfg.label}`);
    },
    [flashToast],
  );

  // Request phone compass & step sensors with honest 4-state feedback
  const handleEnableSensors = useCallback(async () => {
    const result = await requestMotionAndCompassPermission();
    if (result === 'granted') {
      stepDetectorRef.current.reset();
      compassOffsetRef.current = rawCompassRef.current;
      setSensorState('granted');
      setControlMode('sensors');
      setFollowPlayer(true);
      setCameraCenter(playerPos);
      flashToast('Sensors granted, waiting for motion');
      return;
    }
    if (result === 'unsupported') {
      setSensorState('unsupported');
      setControlMode('sim');
      flashToast('Motion sensors unsupported · Demo hall active');
      return;
    }
    setSensorState('denied');
    setControlMode('sim');
    flashToast('Sensor permission denied · Demo hall active');
  }, [flashToast, playerPos]);

  useEffect(() => {
    if (sensorState !== 'idle') return;
    const perm = getMotionPermissionState();
    if (perm === 'granted') {
      stepDetectorRef.current.reset();
      compassOffsetRef.current = rawCompassRef.current;
      setSensorState('granted');
      setControlMode('sensors');
    } else if (
      typeof window !== 'undefined' &&
      !('DeviceMotionEvent' in window) &&
      !requiresExplicitSensorGesture()
    ) {
      setSensorState('unsupported');
    }
  }, [sensorState]);

  useEffect(() => {
    if (sensorState !== 'granted' || controlMode !== 'sensors') return;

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
      setReceivingSensorEvents(true);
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
      setReceivingSensorEvents(true);
      const now = performance.now();
      const { stepped } = stepDetectorRef.current.feed(
        acc.x,
        acc.y,
        acc.z,
        now,
        stepThresholdRef.current,
        360,
      );
      if (stepped) {
        takeStep();
      }
    };

    const useAbsolute = 'ondeviceorientationabsolute' in window;
    if (useAbsolute) {
      window.addEventListener('deviceorientationabsolute', handleOrientation as EventListener);
    } else {
      window.addEventListener('deviceorientation', handleOrientation);
    }
    window.addEventListener('devicemotion', handleMotion);
    return () => {
      if (useAbsolute) {
        window.removeEventListener('deviceorientationabsolute', handleOrientation as EventListener);
      } else {
        window.removeEventListener('deviceorientation', handleOrientation);
      }
      window.removeEventListener('devicemotion', handleMotion);
    };
  }, [sensorState, controlMode, takeStep]);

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
    if ((e.target as HTMLElement).closest('button, a, [data-map-interactive="true"]')) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      pinchRef.current = { startDist: Math.max(1, dist), startZoom: zoomScale };
      dragRef.current = null;
      return;
    }

    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      startCam: cameraCenter,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y);
      const nextZoom = Math.max(
        0.45,
        Math.min(2.4, Number((pinchRef.current.startZoom * (dist / pinchRef.current.startDist)).toFixed(2))),
      );
      setZoomScale(nextZoom);
      return;
    }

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
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.moved) return;

    if (selectedStopArtifactId || selectedZoneId) {
      setSelectedStopArtifactId(null);
      setSelectedZoneId(null);
      return;
    }

    if (controlMode === 'sim') {
      const pt = clientToHallMeters(e.clientX, e.clientY);
      if (!pt) return;
      const b = bearingInHall(playerPos, pt);
      setHeadingDeg(b);
      setPlayerPos(pt);
      setStepCount((c) => c + Math.max(1, Math.round(distMeters(playerPos, pt) / stepLengthM)));
    }
  };

  function handleSelectFloor(nextFloor: Floor) {
    setManualFloorChosen(true);
    onFloorChange?.(nextFloor);
    saveMapViewportState({ floor: nextFloor, zoom: zoomScale, pan: { x: 0, y: 0 } });
    const firstOnFloor = routePoints.find((p) => p.floor === nextFloor);
    if (firstOnFloor) {
      setFollowPlayer(false);
      setCameraCenter(firstOnFloor.pos);
    }
  }

  async function completeActivePopup(
    artifactId: string,
    quest?: Quest,
    isPhoto = false,
  ) {
    setBusyAction(true);
    setPuzzleError(null);
    if (isPhoto) {
      await new Promise((r) => setTimeout(r, 450));
    }
    const res = await performCheckIn({
      artifactId,
      questId: quest?.id,
      method: sensorState === 'granted' && receivingSensorEvents ? 'gps' : 'manual',
    });
    setBusyAction(false);
    if (res) {
      flashToast(
        res.pointsAwarded > 0
          ? `Checked in · +${res.pointsAwarded.toLocaleString()} pts`
          : 'Checked in',
      );
      setSelectedStopArtifactId(null);
      setHintOpen(false);
    }
  }

  async function completeCaveFog(areaId: string, artifactId: string) {
    setBusyAction(true);
    const res = await performCheckIn({
      artifactId,
      sideAreaId: areaId,
      method: 'manual',
    });
    setBusyAction(false);
    if (res) {
      flashToast(`Alcove uncovered · +${res.pointsAwarded} pts`);
      setSelectedZoneId(null);
    }
  }

  // Pixel coordinate transforms
  const mapWidthPx = hallWidthM * PX_PER_METER;
  const mapHeightPx = hallHeightM * PX_PER_METER;
  const brochureScaleX = mapWidthPx / MAP_VIEWBOX_W;
  const brochureScaleY = mapHeightPx / MAP_VIEWBOX_H;

  const offsetX = viewportSize.width / 2 - cameraCenter.x * PX_PER_METER * zoomScale;
  const offsetY = viewportSize.height / 2 - cameraCenter.y * PX_PER_METER * zoomScale;

  // Calibrated top-left scale bar (once, small)
  const pxPerMeterOnScreen = PX_PER_METER * zoomScale;
  const scaleCandidates = [2, 5, 10, 20, 50];
  const scaleMeters =
    scaleCandidates.find((m) => m * pxPerMeterOnScreen >= 38) ?? scaleCandidates[scaleCandidates.length - 1]!;
  const scaleBarPx = Math.round(scaleMeters * pxPerMeterOnScreen);

  // Route polylines + direction chevrons spaced every ~80 screen px
  const routeGeometry = useMemo(() => {
    const completed: string[] = [];
    const upcoming: string[] = [];
    const chevrons: ChevronMarker[] = [];
    const chevronSpacingSvg = 80 / Math.max(0.45, zoomScale);

    for (let i = 0; i < routePoints.length - 1; i++) {
      const a = routePoints[i]!;
      const b = routePoints[i + 1]!;
      const pixelPts: Array<[number, number]> = buildCorridorWaypoints(
        a.normCenter,
        b.normCenter,
      ).map(([nx, ny]) => [nx * mapWidthPx, ny * mapHeightPx]);
      const ptsStr = pixelPts
        .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
        .join(' ');
      if (a.done && b.done) {
        completed.push(ptsStr);
      } else {
        upcoming.push(ptsStr);
        chevrons.push(...samplePolylineChevrons(pixelPts, chevronSpacingSvg));
      }
    }
    return { completed, upcoming, chevrons };
  }, [routePoints, mapWidthPx, mapHeightPx, zoomScale]);

  const tappedStopPoint = selectedStopArtifactId
    ? routePoints.find((p) => p.artifact.id === selectedStopArtifactId) ?? null
    : null;
  const selectedZone: OfficialMapZone | null = selectedZoneId
    ? OFFICIAL_GEM_ZONES.find((z) => z.id === selectedZoneId) ?? null
    : null;

  const activePopupStop =
    tappedStopPoint ??
    (proximityStop && dismissedPopupId !== proximityStop.artifact.id ? proximityStop : null);

  const activePopupCave =
    !activePopupStop &&
    proximityCave &&
    dismissedPopupId !== proximityCave.area.id
      ? proximityCave
      : !activePopupStop && selectedZone?.kind === 'cave'
        ? (() => {
            const area = SIDE_AREAS.find((s) => s.id === selectedZone.id);
            if (!area) return null;
            const pos = normToMeters(area.center, hallWidthM, hallHeightM);
            return { area, pos, distanceM: distMeters(playerPos, pos) };
          })()
        : null;

  const positionStatusCopy = getPositionStatusCopy(
    controlMode,
    sensorState,
    receivingSensorEvents,
  );

  // Accessible List View alternative (opened from the Map Sheet)
  if (viewMode === 'list') {
    return (
      <div className="flex-1 flex flex-col pb-24 px-gutter py-6 space-y-6 overflow-y-auto bg-bg">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-title text-ink">Your stops</h1>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className="min-h-[44px] px-4 rounded-control bg-accent text-accent-ink text-label font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MapTrifold size={16} weight="regular" aria-hidden="true" />
            <span>Back to map</span>
          </button>
        </div>

        <ol className="divide-y divide-hairline border-y border-hairline">
          {routePoints.map((pt) => (
            <li key={pt.stop.id}>
              <Link
                href={`/visit/stop/${pt.artifact.id}`}
                className="flex items-center justify-between gap-3 py-3.5 min-h-[44px]"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-subhead text-ink truncate">
                      {pt.stop.order}. {pt.artifact.name}
                    </span>
                    {pt.stop.mustSee && <MustSeeTag />}
                  </div>
                  <p className="text-label text-ink-muted tabular-nums">
                    {pt.gallery?.name} · {floorLabel(pt.floor)} · {pt.stop.startTime}
                  </p>
                </div>
                <span className="text-label font-medium text-ink shrink-0">
                  {pt.done ? 'Visited' : 'Open'}
                </span>
              </Link>
            </li>
          ))}
        </ol>

        {allPinnedPanoramas.length > 0 && (
          <div className="space-y-3">
            <h2 className="font-display text-subhead text-ink">360° views</h2>
            <div className="grid grid-cols-2 gap-3">
              {allPinnedPanoramas.map((pano) => (
                <button
                  key={pano.id}
                  type="button"
                  onClick={() => openPanorama(pano.id, pano.thumbPath)}
                  className="min-h-[44px] rounded-control bg-surface border border-hairline px-3 py-2 text-left text-label text-ink truncate cursor-pointer"
                >
                  {pano.title.split('—').pop()?.trim() || pano.title}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex-1 w-full h-[100dvh] overflow-hidden bg-[var(--gem-map-ground)] select-none">
      {/* ===================================================================
          LAYER 0: FULL-SCREEN MUSEUM MAP CANVAS
         =================================================================== */}
      <div
        ref={viewportRef}
        className="pdr-viewport"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={(e) => {
          pointersRef.current.delete(e.pointerId);
          pinchRef.current = null;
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
            aria-label="Grand Egyptian Museum interactive floor map"
          >
            {/* Warm paper map ground */}
            <rect
              x={0}
              y={0}
              width={mapWidthPx}
              height={mapHeightPx}
              fill="var(--gem-map-ground)"
            />

            {/* Architectural building footprint & gallery zones */}
            <g transform={`scale(${brochureScaleX}, ${brochureScaleY})`}>
              <polygon
                points={GEM_SITE_PLAZA_SVG}
                fill="var(--gem-surface-alt)"
                fillOpacity={0.55}
              />

              {GEM_SITE_GARDENS.map((g) => (
                <polygon
                  key={g.id}
                  points={g.svgPoints}
                  fill="var(--gem-secondary)"
                  fillOpacity={0.14}
                  stroke="var(--gem-border)"
                  strokeWidth="0.8"
                  pointerEvents="none"
                />
              ))}

              {GEM_SITE_LANDMARKS.map((lm) => (
                <g key={lm.id} transform={`translate(${lm.x}, ${lm.y})`} pointerEvents="none">
                  {lm.kind === 'parking' ? (
                    <rect
                      x={-9}
                      y={-7}
                      width={18}
                      height={14}
                      rx={3}
                      fill="var(--gem-surface-alt)"
                      stroke="var(--gem-border)"
                      strokeWidth="0.8"
                    />
                  ) : (
                    <circle
                      r={5}
                      fill="var(--gem-surface-alt)"
                      stroke="var(--gem-border)"
                      strokeWidth="0.8"
                    />
                  )}
                </g>
              ))}

              {/* Main GEM building outline */}
              <polygon
                points={GEM_BUILDING_OUTLINE_SVG}
                fill="var(--gem-map-gallery)"
                fillOpacity={0.95}
                stroke="var(--gem-map-stroke)"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />

              {/* Official gallery bays */}
              {OFFICIAL_GEM_ZONES.filter((z) => z.kind !== 'cave').map((z) => {
                const isSelected = selectedZoneId === z.id;
                const isStaircase = z.id === 'zone-grand-staircase';
                const isBuilding = z.kind === 'building';

                return (
                  <g
                    key={z.id}
                    data-map-interactive="true"
                    role="button"
                    tabIndex={0}
                    aria-label={z.name}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedStopArtifactId(null);
                      setSelectedZoneId((cur) => (cur === z.id ? null : z.id));
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <polygon
                      points={z.svgPoints}
                      fill={
                        isSelected
                          ? 'var(--gem-surface-alt)'
                          : isBuilding
                            ? 'var(--gem-surface)'
                            : 'var(--gem-bg)'
                      }
                      fillOpacity={isSelected ? 0.95 : 0.72}
                      stroke={isSelected ? 'var(--gem-accent)' : 'var(--gem-map-stroke)'}
                      strokeOpacity={isSelected ? 1 : 0.75}
                      strokeWidth={isSelected ? 2 : 0.9}
                      strokeLinejoin="round"
                    />

                    {isStaircase && (
                      <g stroke="var(--gem-map-stroke)" strokeWidth="0.9" strokeOpacity="0.7" pointerEvents="none">
                        <line x1={z.labelX - 14} y1={z.labelY + 14} x2={z.labelX + 12} y2={z.labelY + 24} />
                        <line x1={z.labelX - 11} y1={z.labelY + 5} x2={z.labelX + 15} y2={z.labelY + 15} />
                        <line x1={z.labelX - 8} y1={z.labelY - 4} x2={z.labelX + 18} y2={z.labelY + 6} />
                        <line x1={z.labelX - 5} y1={z.labelY - 13} x2={z.labelX + 21} y2={z.labelY - 3} />
                      </g>
                    )}
                  </g>
                );
              })}

              {/* Staircase side rooms */}
              {GEM_STAIR_ROOMS.map((room) => (
                <polygon
                  key={room.id}
                  points={room.svgPoints}
                  fill="var(--gem-bg)"
                  fillOpacity={0.92}
                  stroke="var(--gem-map-stroke)"
                  strokeWidth="0.9"
                  data-map-interactive="true"
                  role="button"
                  tabIndex={0}
                  aria-label={room.label}
                  onClick={(e) => {
                    e.stopPropagation();
                    router.push(`/visit/stop/${room.artifactId}`);
                  }}
                  style={{ cursor: 'pointer' }}
                />
              ))}

              {/* Fog only in playful engagement level, only on off-route side alcoves, never over route */}
              {engagementConfig.showFog &&
                OFFICIAL_GEM_ZONES.filter((z) => z.kind === 'cave').map((z) => {
                  const isFogged = !clearedSideAreas.includes(z.id);
                  const isSelected = selectedZoneId === z.id;
                  return (
                    <polygon
                      key={z.id}
                      points={z.svgPoints}
                      fill={isFogged ? 'var(--gem-map-fog)' : 'var(--gem-secondary)'}
                      fillOpacity={isFogged ? 0.82 : 0.45}
                      stroke={isSelected ? 'var(--gem-accent)' : 'var(--gem-border-strong)'}
                      strokeWidth={isSelected ? 2 : 1.1}
                      data-map-interactive="true"
                      role="button"
                      tabIndex={0}
                      aria-label={z.name}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedStopArtifactId(null);
                        setSelectedZoneId((cur) => (cur === z.id ? null : z.id));
                      }}
                      style={{ cursor: 'pointer' }}
                    />
                  );
                })}
            </g>

            {/* Completed route legs: muted */}
            {routeGeometry.completed.map((pts, i) => (
              <polyline
                key={`done-${i}`}
                points={pts}
                fill="none"
                stroke="var(--gem-border-strong)"
                strokeWidth={2.5}
                strokeDasharray="6 6"
                strokeLinecap="round"
                opacity={0.75}
                pointerEvents="none"
              />
            ))}

            {/* Upcoming route legs: 4px accent line */}
            {routeGeometry.upcoming.map((pts, i) => (
              <polyline
                key={`up-${i}`}
                points={pts}
                fill="none"
                stroke="var(--gem-accent)"
                strokeWidth={4}
                strokeLinecap="round"
                strokeLinejoin="round"
                pointerEvents="none"
              />
            ))}

            {/* Direction chevrons every ~80px along the route */}
            {routeGeometry.chevrons.map((ch, idx) => (
              <g
                key={`chev-${idx}`}
                transform={`translate(${ch.x.toFixed(1)}, ${ch.y.toFixed(1)}) rotate(${ch.angleDeg.toFixed(1)})`}
                pointerEvents="none"
              >
                <path
                  d="M -4.5,-4.5 L 5,0 L -4.5,4.5 Z"
                  fill="var(--gem-accent)"
                  stroke="var(--gem-map-ground)"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
              </g>
            ))}

            {/* Stop Markers:
                - Next stop: ONLY element with a halo
                - Stop after next: solid
                - All other upcoming stops: hairline outline
                - Visited stops: muted, stay visible
                - Must-see: ochre lock glyph at numeral size
                - Labels ONLY on next two stops or the selected stop */}
            {routePoints.map((pt) => {
              const cx = pt.pos.x * PX_PER_METER;
              const cy = pt.pos.y * PX_PER_METER;
              const isNext = activeStopPoint?.stop.id === pt.stop.id && !pt.done;
              const isSecondNext = secondStopPoint?.stop.id === pt.stop.id && !pt.done;
              const isSelected = selectedStopArtifactId === pt.artifact.id;
              const onSelectedFloor = pt.floor === floor;
              const showLabel = isNext || isSecondNext || isSelected;
              const labelText = shortArtifactLabel(pt.artifact.name);
              const labelW = Math.max(76, labelText.length * 6.4 + 16);

              return (
                <g
                  key={pt.stop.id}
                  transform={`translate(${cx}, ${cy})`}
                  opacity={onSelectedFloor || isNext || isSelected ? 1 : 0.42}
                >
                  {/* Halo strictly on the next stop only */}
                  {isNext && (
                    <circle
                      r={24}
                      fill="var(--gem-accent)"
                      fillOpacity={0.18}
                      stroke="var(--gem-accent)"
                      strokeWidth={1.6}
                      strokeOpacity={0.55}
                      pointerEvents="none"
                    />
                  )}

                  <g
                    data-map-interactive="true"
                    role="button"
                    tabIndex={0}
                    aria-label={`Stop ${pt.stop.order}: ${pt.artifact.name}${pt.stop.mustSee ? ', must-see' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedZoneId(null);
                      setSelectedStopArtifactId(pt.artifact.id);
                      setHintOpen(false);
                      setPuzzleError(null);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <circle
                      r={isNext ? 15 : isSecondNext ? 13 : 12}
                      fill={
                        pt.done
                          ? 'var(--gem-surface-alt)'
                          : isNext
                            ? 'var(--gem-accent)'
                            : isSecondNext
                              ? 'var(--gem-text)'
                              : 'var(--gem-bg)'
                      }
                      stroke={
                        pt.done
                          ? 'var(--gem-border)'
                          : isNext || isSecondNext
                            ? 'var(--gem-bg)'
                            : 'var(--gem-border-strong)'
                      }
                      strokeWidth={isNext ? 2.2 : 1.6}
                    />

                    {/* Stop numeral (tabular) or subtle check for visited */}
                    {pt.done ? (
                      <path
                        d="M -4,0.3 L -1.2,3.2 L 4.4,-3"
                        fill="none"
                        stroke="var(--gem-text-muted)"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        pointerEvents="none"
                      />
                    ) : (
                      <text
                        x={0}
                        y={4}
                        textAnchor="middle"
                        fontSize={isNext ? 12 : 11}
                        fontWeight={700}
                        fill={
                          isNext
                            ? 'var(--gem-accent-text)'
                            : isSecondNext
                              ? 'var(--gem-bg)'
                              : 'var(--gem-text)'
                        }
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                        pointerEvents="none"
                      >
                        {pt.stop.order}
                      </text>
                    )}

                    {/* Must-see ochre lock glyph at numeral size */}
                    {pt.stop.mustSee && (
                      <g transform="translate(12, -12)" pointerEvents="none">
                        <circle
                          r={8}
                          fill="var(--gem-bg)"
                          stroke="var(--gem-warn)"
                          strokeWidth="1.4"
                        />
                        <path
                          d="M -2.5,-0.5 V -2.4 A 2.5 2.5 0 0 1 2.5,-2.4 V -0.5"
                          fill="none"
                          stroke="var(--gem-warn)"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                        />
                        <rect
                          x={-3.6}
                          y={-0.6}
                          width={7.2}
                          height={5.4}
                          rx={1.2}
                          fill="var(--gem-warn)"
                        />
                      </g>
                    )}

                    {/* Label strictly for next two stops or selected stop */}
                    {showLabel && (
                      <g transform={`translate(0, ${isNext ? 22 : 19})`} pointerEvents="none">
                        <rect
                          x={-labelW / 2}
                          y={0}
                          width={labelW}
                          height={20}
                          rx={6}
                          fill="var(--gem-bg)"
                          stroke={isNext ? 'var(--gem-accent)' : 'var(--gem-border-strong)'}
                          strokeWidth={1.1}
                        />
                        <text
                          x={0}
                          y={13.5}
                          textAnchor="middle"
                          fontSize={10.5}
                          fontWeight={600}
                          fill="var(--gem-text)"
                        >
                          {labelText}
                        </text>
                      </g>
                    )}
                  </g>
                </g>
              );
            })}

            {/* Help Dock Facility Pins (shown only when visitor toggles a facility category) */}
            {facilitiesVisible.map((f) => {
              const fx = f.point[0] * mapWidthPx;
              const fy = f.point[1] * mapHeightPx;
              return (
                <g key={f.id} transform={`translate(${fx}, ${fy})`} pointerEvents="none">
                  <circle
                    r={8}
                    fill="var(--gem-secondary)"
                    stroke="var(--gem-bg)"
                    strokeWidth={1.8}
                  />
                  <circle r={2.6} fill="var(--gem-bg)" />
                </g>
              );
            })}

            {/* Location dot: the single pulsing element in the app */}
            <g
              transform={`translate(${playerPos.x * PX_PER_METER}, ${playerPos.y * PX_PER_METER})`}
              pointerEvents="none"
            >
              <g transform={`rotate(${headingDeg.toFixed(1)})`}>
                <path
                  d="M 0 0 L -18 -40 A 44 44 0 0 1 18 -40 Z"
                  fill="var(--gem-text)"
                  fillOpacity="0.16"
                />
              </g>
              <circle
                r={18}
                fill="none"
                stroke="var(--gem-text)"
                strokeWidth="1.5"
                strokeOpacity="0.5"
                className="pdr-radar-svg"
              />
              <circle
                r={8.5}
                fill="var(--gem-text)"
                stroke="var(--gem-bg)"
                strokeWidth="2.5"
              />
            </g>
          </svg>
        </div>
      </div>

      {/* ===================================================================
          OVERLAYS 1 & 2: TOP-LEFT SCALE BAR + 3-SEGMENT FLOOR CONTROL
         =================================================================== */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 w-full max-w-[430px] px-gutter flex items-center justify-between gap-2 pointer-events-none">
        {/* Overlay 1: Small scale bar, once, top-left */}
        <div
          aria-label={`Map scale ${scaleMeters} metres`}
          className="pointer-events-auto rounded-control bg-bg border border-hairline-strong shadow-sheet px-2.5 py-2 flex items-center gap-2"
        >
          <span
            className="block h-[2px] bg-ink border-x border-ink"
            style={{ width: `${Math.min(72, Math.max(28, scaleBarPx))}px` }}
            aria-hidden="true"
          />
          <span className="text-micro text-ink tabular-nums normal-case tracking-normal font-semibold">
            {scaleMeters} m
          </span>
        </div>

        {/* Overlay 2: 3-segment floor control, one row, always in the same place */}
        <div
          role="group"
          aria-label="Select floor"
          className="pointer-events-auto inline-flex rounded-control bg-bg border border-hairline-strong shadow-sheet p-0.5"
        >
          {FLOORS.map((f) => {
            const active = floor === f.value;
            return (
              <button
                key={f.value}
                type="button"
                aria-pressed={active}
                aria-label={f.ariaLabel}
                onClick={() => handleSelectFloor(f.value)}
                className={`min-h-[40px] px-3 rounded-[10px] text-label font-medium cursor-pointer transition-colors duration-quiet ${
                  active
                    ? 'bg-accent text-accent-ink'
                    : 'bg-transparent text-ink hover:bg-surface'
                }`}
              >
                {f.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Transient toast (not a persistent overlay) */}
      {toast && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div className="px-3.5 py-1.5 rounded-pill bg-bg border border-hairline-strong text-label text-ink shadow-sheet">
            {toast}
          </div>
        </div>
      )}

      {/* ===================================================================
          OVERLAY 3: SINGLE BOTTOM CALL TO ACTION (strictly 1 card at a time)
         =================================================================== */}
      <div className="absolute bottom-[68px] left-1/2 -translate-x-1/2 z-20 w-full max-w-[430px] px-gutter pointer-events-none">
        {activePopupStop ? (
          <section
            aria-live="polite"
            className="pointer-events-auto rounded-card bg-bg border border-hairline-strong p-4 shadow-sheet space-y-3 animate-sheet-in"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-label text-ink-muted tabular-nums">
                  <span>
                    Stop {activeStopPoint?.stop.id === activePopupStop.stop.id ? `${activePopupStop.stop.order} (next)` : activePopupStop.stop.order}
                    {' · '}
                    {floorLabel(activePopupStop.floor)}
                  </span>
                  {activePopupStop.stop.mustSee && <MustSeeTag />}
                </div>
                <h2 className="font-display text-subhead text-ink truncate">
                  {activePopupStop.artifact.name}
                </h2>
                <p className="text-label text-ink-muted line-clamp-1">
                  {activePopupStop.gallery?.name} · {activePopupStop.stop.walkDistanceM} m ({activePopupStop.stop.walkingMinutesFromPrevious} min walk)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedStopArtifactId(null);
                  setDismissedPopupId(activePopupStop.artifact.id);
                }}
                aria-label="Close stop panel"
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center text-ink cursor-pointer shrink-0"
              >
                <X size={18} weight="regular" aria-hidden="true" />
              </button>
            </div>

            {activePopupStop.stop.galleryId === 'gal-tutankhamun' && (
              <TutankhamunQueueControl variant="compact" />
            )}

            {!activePopupStop.done ? (
              <div className="space-y-3">
                {engagementConfig.showQuestLayer &&
                activePopupStop.quest?.type === 'puzzle' &&
                activePopupStop.quest.puzzle ? (
                  <div className="space-y-2">
                    <p className="text-label font-medium text-ink">
                      {activePopupStop.quest.puzzle.question}
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      {activePopupStop.quest.puzzle.options.map((opt, idx) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={busyAction}
                          onClick={() => {
                            if (idx === activePopupStop.quest!.puzzle!.answerIndex) {
                              void completeActivePopup(
                                activePopupStop.artifact.id,
                                activePopupStop.quest,
                              );
                            } else {
                              setPuzzleError('Try another option, or open the hint.');
                            }
                          }}
                          className="min-h-[44px] px-3 rounded-control bg-surface border border-hairline text-left text-label text-ink cursor-pointer"
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    {puzzleError && <p className="text-label text-warn">{puzzleError}</p>}
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        void completeActivePopup(
                          activePopupStop.artifact.id,
                          activePopupStop.quest,
                          activePopupStop.quest?.type === 'photo',
                        )
                      }
                      className="flex-1 min-h-[44px] px-4 rounded-control bg-accent text-accent-ink text-label font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {activePopupStop.quest?.type === 'photo' ? (
                        <Camera size={16} weight="regular" aria-hidden="true" />
                      ) : (
                        <Check size={16} weight="bold" aria-hidden="true" />
                      )}
                      <span>
                        {busyAction
                          ? 'Saving…'
                          : engagementConfig.showQuestLayer && activePopupStop.quest
                            ? `Check in (+${activePopupStop.quest.points} pts)`
                            : 'Check in here'}
                      </span>
                    </button>

                    <Link
                      href={`/visit/stop/${activePopupStop.artifact.id}`}
                      className="min-h-[44px] px-3.5 rounded-control bg-surface border border-hairline-strong text-label font-medium text-ink inline-flex items-center shrink-0"
                    >
                      Audio &amp; story
                    </Link>
                  </div>
                )}

                {activePopupStop.quest && (
                  <div className="flex items-center justify-between text-label">
                    <button
                      type="button"
                      onClick={() => setHintOpen((v) => !v)}
                      className="min-h-[44px] inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <Lightbulb size={15} weight="regular" aria-hidden="true" />
                      <span>{hintOpen ? 'Hide hint' : 'Hint'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlayerPos(activePopupStop.pos);
                        setCameraCenter(activePopupStop.pos);
                        flashToast(`Positioned at ${activePopupStop.artifact.name}`);
                      }}
                      className="min-h-[44px] inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <MapPin size={15} weight="regular" aria-hidden="true" />
                      <span>Move dot here</span>
                    </button>
                  </div>
                )}

                {hintOpen && activePopupStop.quest && (
                  <p className="text-label text-ink-muted border-t border-hairline pt-2">
                    {activePopupStop.quest.hint}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-label font-medium text-faience">
                  <CheckCircle size={16} weight="fill" aria-hidden="true" />
                  <span>Visited</span>
                </span>
                <Link
                  href={`/visit/stop/${activePopupStop.artifact.id}`}
                  className="min-h-[44px] px-4 rounded-control bg-surface border border-hairline-strong text-label font-medium text-ink inline-flex items-center"
                >
                  Open stop
                </Link>
              </div>
            )}
          </section>
        ) : activePopupCave ? (
          <section
            aria-live="polite"
            className="pointer-events-auto rounded-card bg-bg border border-hairline-strong p-4 shadow-sheet space-y-3 animate-sheet-in"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <p className="text-label text-ink-muted tabular-nums">
                  Side alcove · {formatShortMeters(activePopupCave.distanceM)}
                </p>
                <h2 className="font-display text-subhead text-ink">
                  {activePopupCave.area.name}
                </h2>
                <p className="text-label text-ink-muted line-clamp-2">
                  {activePopupCave.area.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedZoneId(null);
                  setDismissedPopupId(activePopupCave.area.id);
                }}
                aria-label="Close alcove panel"
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center text-ink shrink-0 cursor-pointer"
              >
                <X size={18} weight="regular" aria-hidden="true" />
              </button>
            </div>
            {!clearedSideAreas.includes(activePopupCave.area.id) ? (
              <button
                type="button"
                disabled={busyAction}
                onClick={() =>
                  void completeCaveFog(
                    activePopupCave.area.id,
                    activePopupCave.area.artifactId,
                  )
                }
                className="w-full min-h-[44px] rounded-control bg-accent text-accent-ink text-label font-semibold cursor-pointer"
              >
                {busyAction
                  ? 'Uncovering…'
                  : `Uncover alcove (+${activePopupCave.area.points} pts)`}
              </button>
            ) : (
              <Link
                href={`/visit/stop/${activePopupCave.area.artifactId}`}
                className="w-full min-h-[44px] rounded-control bg-surface border border-hairline-strong text-ink text-label font-medium flex items-center justify-center"
              >
                Read alcove notes
              </Link>
            )}
          </section>
        ) : selectedZone && selectedZone.kind !== 'cave' ? (
          <section
            aria-live="polite"
            className="pointer-events-auto rounded-card bg-bg border border-hairline-strong p-4 shadow-sheet space-y-2.5 animate-sheet-in"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-label text-ink-muted">
                  {ERA_META[selectedZone.era].years} ·{' '}
                  {getCrowdBand(crowd?.galleries[selectedZone.galleryId]?.occupancy).label}
                </p>
                <h2 className="font-display text-subhead text-ink truncate">
                  {selectedZone.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedZoneId(null)}
                aria-label="Close gallery panel"
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 flex items-center justify-center text-ink shrink-0 cursor-pointer"
              >
                <X size={18} weight="regular" aria-hidden="true" />
              </button>
            </div>
            <p className="text-label text-ink-muted line-clamp-1">{selectedZone.highlights}</p>
            <div className="flex items-center justify-between gap-2">
              {selectedZone.hasAccessibleWc && (
                <span className="inline-flex items-center gap-1 text-label text-faience font-medium">
                  <Wheelchair size={14} weight="regular" aria-hidden="true" />
                  <span>Step-free</span>
                </span>
              )}
              <Link
                href={`/visit/stop/${selectedZone.artifactId}`}
                className="min-h-[44px] px-4 rounded-control bg-accent text-accent-ink text-label font-semibold inline-flex items-center gap-1.5 ml-auto"
              >
                <span>Open stop</span>
                <ArrowRight size={14} weight="bold" aria-hidden="true" />
              </Link>
            </div>
          </section>
        ) : allStopsDone ? (
          <div className="pointer-events-auto rounded-card bg-bg border border-hairline-strong p-4 shadow-sheet flex items-center justify-between gap-3">
            <div>
              <p className="font-display text-subhead text-ink">Visit complete</p>
              <p className="text-label text-ink-muted">Your summary is ready.</p>
            </div>
            <Link
              href="/wrapped"
              className="min-h-[44px] px-4 rounded-control bg-accent text-accent-ink text-label font-semibold inline-flex items-center shrink-0"
            >
              View summary
            </Link>
          </div>
        ) : activeStopPoint ? (
          /* DEFAULT RESTING OVERLAY 3: Next stop + 1 primary CTA + sheet trigger */
          <div className="pointer-events-auto rounded-card bg-bg border border-hairline-strong p-3.5 shadow-sheet flex items-center gap-3">
            <button
              type="button"
              onClick={() => setToolsSheetOpen(true)}
              aria-label="Open map options, directions, and route tools"
              className="min-w-[44px] min-h-[44px] rounded-control bg-surface border border-hairline text-ink flex items-center justify-center shrink-0 cursor-pointer"
            >
              <SlidersHorizontal size={18} weight="regular" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setSelectedStopArtifactId(activeStopPoint.artifact.id)}
              className="flex-1 min-w-0 text-left cursor-pointer"
            >
              <div className="flex items-center gap-1.5">
                <span className="text-label font-semibold text-ink truncate">
                  {activeStopPoint.stop.order}. {activeStopPoint.artifact.name}
                </span>
                {activeStopPoint.stop.mustSee && (
                  <LockSimple
                    size={13}
                    weight="fill"
                    className="text-warn shrink-0"
                    aria-label="Must-see"
                  />
                )}
              </div>
              <p className="text-label text-ink-muted truncate tabular-nums">
                {floorLabel(activeStopPoint.floor)} · {activeStopPoint.stop.walkDistanceM ?? 0} m ·{' '}
                {remainingStats.remainingMinutes} min left
              </p>
              <p className="text-micro normal-case tracking-normal font-normal text-ink-muted truncate">
                {positionStatusCopy}
              </p>
            </button>

            <Link
              href={`/visit/stop/${activeStopPoint.artifact.id}`}
              className="min-h-[44px] px-4 rounded-control bg-accent text-accent-ink text-label font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <span>Open</span>
              <ArrowRight size={14} weight="bold" aria-hidden="true" />
            </Link>
          </div>
        ) : null}
      </div>

      {/* ===================================================================
          SHEET: ALL SECONDARY MAP TOOLS, DIRECTIONS, DISCOVERY HOOK, SENSORS
         =================================================================== */}
      {toolsSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-granite/45 flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Map tools and visit options"
        >
          <div className="w-full max-w-[430px] rounded-t-card bg-bg border-t border-hairline p-5 space-y-5 shadow-sheet animate-sheet-in max-h-[84dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-title text-ink">Map &amp; route</h2>
              <button
                type="button"
                onClick={() => setToolsSheetOpen(false)}
                aria-label="Close map sheet"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-ink cursor-pointer"
              >
                <X size={20} weight="regular" aria-hidden="true" />
              </button>
            </div>

            {/* 1-tap navigation to core beats */}
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/visit/ask"
                onClick={() => setToolsSheetOpen(false)}
                className="min-h-[44px] px-3 rounded-control bg-surface border border-hairline text-label font-medium text-ink inline-flex items-center justify-center gap-1.5"
              >
                <ChatCircleText size={16} weight="regular" aria-hidden="true" />
                <span>Adjust my route</span>
              </Link>
              <Link
                href="/route"
                onClick={() => setToolsSheetOpen(false)}
                className="min-h-[44px] px-3 rounded-control bg-surface border border-hairline text-label font-medium text-ink inline-flex items-center justify-center gap-1.5"
              >
                <List size={16} weight="regular" aria-hidden="true" />
                <span>Full plan</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setToolsSheetOpen(false);
                  setViewMode('list');
                }}
                className="min-h-[44px] px-3 rounded-control bg-surface border border-hairline text-label font-medium text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <MapTrifold size={16} weight="regular" aria-hidden="true" />
                <span>Stop list</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setToolsSheetOpen(false);
                  setProfileOpen(true);
                }}
                className="min-h-[44px] px-3 rounded-control bg-surface border border-hairline text-label font-medium text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserCircle size={16} weight="regular" aria-hidden="true" />
                <span>Profile</span>
              </button>
            </div>

            {/* Active Discovery Hook (Beat 5) */}
            {currentDiscoveryHook && (
              <DiscoveryHookCard
                offer={currentDiscoveryHook}
                onAccept={async (offer) => {
                  await acceptDiscoveryHook(offer);
                  setToolsSheetOpen(false);
                  flashToast(`Added ${offer.targetGalleryName} to your route`);
                }}
                onDecline={(offer) => declineDiscoveryHook(offer)}
              />
            )}

            {/* Turn-by-turn steps for the current leg */}
            {legDirections && legDirections.steps.length > 0 && (
              <div className="space-y-2 border-t border-hairline pt-4">
                <h3 className="text-subhead text-ink">To next stop</h3>
                <ol className="space-y-2">
                  {legDirections.steps.map((s, idx) => (
                    <li key={s.id} className="flex items-start gap-2.5 text-label text-ink">
                      <span className="font-semibold tabular-nums text-ink-muted shrink-0">
                        {idx + 1}.
                      </span>
                      <span>{s.instruction}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* Position source & demo walk controls */}
            <div className="space-y-3 border-t border-hairline pt-4">
              <div>
                <h3 className="text-subhead text-ink">Position</h3>
                <p className="text-label text-ink-muted mt-0.5">{positionStatusCopy}</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    stepTowardActiveStop();
                    setToolsSheetOpen(false);
                  }}
                  className="min-h-[44px] px-3 rounded-control bg-surface border border-hairline text-label font-medium text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Footprints size={16} weight="regular" aria-hidden="true" />
                  <span>Step toward next</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFollowPlayer(true);
                    setCameraCenter(playerPos);
                    setToolsSheetOpen(false);
                  }}
                  className="min-h-[44px] px-3 rounded-control bg-surface border border-hairline text-label font-medium text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CrosshairSimple size={16} weight="regular" aria-hidden="true" />
                  <span>Center on dot</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setControlMode('sensors');
                    if (sensorState !== 'granted') void handleEnableSensors();
                  }}
                  className={`min-h-[44px] px-3 rounded-control border text-label font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    controlMode === 'sensors'
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink border-hairline'
                  }`}
                >
                  <Compass size={15} weight="regular" aria-hidden="true" />
                  <span>Phone sensors</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setControlMode('sim');
                    flashToast('Demo hall: tap map to move');
                  }}
                  className={`min-h-[44px] px-3 rounded-control border text-label font-medium cursor-pointer ${
                    controlMode === 'sim'
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-ink border-hairline'
                  }`}
                >
                  Demo tap-to-walk
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(['compact', 'hall'] as RoomScalePreset[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleScaleChange(key)}
                    className={`min-h-[44px] px-2 rounded-control border text-label font-medium cursor-pointer ${
                      scalePreset === key
                        ? 'bg-surface-alt border-hairline-strong text-ink'
                        : 'bg-surface border-hairline text-ink-muted'
                    }`}
                  >
                    {ROOM_SCALE_CONFIG[key].label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    handleResetToStartAnchor();
                    setToolsSheetOpen(false);
                  }}
                  className="min-h-[44px] px-2 rounded-control bg-surface border border-hairline text-label font-medium text-ink inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Anchor size={14} weight="regular" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="space-y-3 pt-1">
                <label className="pdr-slider-row text-label text-ink tabular-nums">
                  <span>
                    Step length: <strong>{stepLengthM.toFixed(2)} m</strong>
                  </span>
                  <input
                    type="range"
                    min={0.45}
                    max={1.0}
                    step={0.05}
                    value={stepLengthM}
                    onChange={(e) => setStepLengthM(Number(e.target.value))}
                  />
                </label>
                <label className="pdr-slider-row text-label text-ink tabular-nums">
                  <span>
                    Arrival radius: <strong>{detectionRadiusM.toFixed(1)} m</strong>
                  </span>
                  <input
                    type="range"
                    min={1.0}
                    max={4.5}
                    step={0.2}
                    value={detectionRadiusM}
                    onChange={(e) => setDetectionRadiusM(Number(e.target.value))}
                  />
                </label>
                <label className="pdr-slider-row text-label text-ink tabular-nums">
                  <span>
                    Step threshold: <strong>{stepThreshold.toFixed(2)}</strong>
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
                <p className="text-label text-ink-muted tabular-nums">
                  Steps recorded in session: {stepCount}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <ProfileSheet open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  );
}
