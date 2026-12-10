'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Anchor,
  ArrowBendUpLeft,
  ArrowBendUpRight,
  ArrowRight,
  ArrowUp,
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
  Minus,
  Plus,
  SlidersHorizontal,
  Sparkle,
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
  CAVE_TO_CORRIDOR_NODE,
  CORRIDOR_NODES,
  CORRIDOR_STREETS,
  findCorridorPath,
  GALLERY_TO_CORRIDOR_NODE,
  getGalleryCorridorPoint,
  nearestCorridorNode,
} from '@/data/corridorMap';
import {
  ERA_META,
  GALLERY_AMENITY_ICONS,
  GALLERY_POLYGONS,
  getHeatmapTone,
  getZoneOccupancy,
  MAP_VIEWBOX_H,
  MAP_VIEWBOX_W,
  OFFICIAL_GEM_ZONES,
  SIDE_AREAS,
  type OfficialMapZone,
} from '@/data/floorplan';
import { SEED_ARTIFACTS, SEED_FACILITIES, SEED_GALLERIES } from '@/data/seed';
import { loadMapViewportState, saveMapViewportState } from '@/lib/mapState';
import {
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
const DEFAULT_ZOOM = 0.74;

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
  const [selectedDiscoveryOpen, setSelectedDiscoveryOpen] = useState(false);
  const [manualFloorChosen, setManualFloorChosen] = useState(false);
  const [showSideRoutes, setShowSideRoutes] = useState(true);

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

  // Camera framed to read the 12 galleries, heatmap, player, and upcoming route in one second
  const [followPlayer, setFollowPlayer] = useState<boolean>(false);
  const [cameraCenter, setCameraCenter] = useState<MeterPoint>(() => ({
    x: BASE_HALL_WIDTH_M * ROOM_SCALE_CONFIG.compact.multiplier * 0.5,
    y: BASE_HALL_HEIGHT_M * ROOM_SCALE_CONFIG.compact.multiplier * 0.5,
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
    if (
      saved.zoom &&
      saved.zoom >= 0.65 &&
      saved.zoom <= 2.4 &&
      saved.zoom !== 1
    ) {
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
      const corrPt = getGalleryCorridorPoint(stop.galleryId);
      const occ = seenByGallery[stop.galleryId] ?? 0;
      seenByGallery[stop.galleryId] = occ + 1;
      const baseNorm: [number, number] = corrPt
        ? [corrPt[0] / MAP_VIEWBOX_W, corrPt[1] / MAP_VIEWBOX_H]
        : poly
          ? poly.center
          : [0.5, 0.8];
      const normCenter: [number, number] = [
        Math.min(0.92, baseNorm[0] + occ * 0.032),
        Math.max(0.08, baseNorm[1] - occ * 0.025),
      ];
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
        corridorNodeId: GALLERY_TO_CORRIDOR_NODE[stop.galleryId] ?? 'hub-grand-hall',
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
      x: hallWidthM * 0.5,
      y: hallHeightM * 0.52,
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
        x: BASE_HALL_WIDTH_M * cfg.multiplier * 0.5,
        y: BASE_HALL_HEIGHT_M * cfg.multiplier * 0.52,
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

    if (selectedStopArtifactId || selectedZoneId || selectedDiscoveryOpen) {
      setSelectedStopArtifactId(null);
      setSelectedZoneId(null);
      setSelectedDiscoveryOpen(false);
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

  // Street-snapped Google Maps-style personalized route (blue) + direction chevrons + ETA callout
  const routeGeometry = useMemo(() => {
    const completed: string[] = [];
    const upcoming: string[] = [];
    let activeLegPoly: string | null = null;
    let activeLegMid: { x: number; y: number } | null = null;
    const chevrons: ChevronMarker[] = [];
    const chevronSpacingSvg = 68 / Math.max(0.5, zoomScale);

    const toPixel = ([vx, vy]: [number, number]): [number, number] => [
      vx * brochureScaleX,
      vy * brochureScaleY,
    ];

    for (let i = 0; i < routePoints.length - 1; i++) {
      const a = routePoints[i]!;
      const b = routePoints[i + 1]!;
      const rawPath = findCorridorPath(a.corridorNodeId, b.corridorNodeId);
      const pixelPts: Array<[number, number]> =
        rawPath.length >= 2
          ? rawPath.map(toPixel)
          : [
              [a.pos.x * PX_PER_METER, a.pos.y * PX_PER_METER],
              [b.pos.x * PX_PER_METER, b.pos.y * PX_PER_METER],
            ];
      const ptsStr = pixelPts
        .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
        .join(' ');
      if (a.done && b.done) {
        completed.push(ptsStr);
      } else {
        const isActiveLeg = activeStopPoint?.stop.id === b.stop.id;
        if (isActiveLeg) {
          activeLegPoly = ptsStr;
          const midIdx = Math.floor(pixelPts.length / 2);
          const p1 = pixelPts[Math.max(0, midIdx - 1)]!;
          const p2 = pixelPts[midIdx]!;
          activeLegMid = {
            x: (p1[0] + p2[0]) / 2,
            y: (p1[1] + p2[1]) / 2,
          };
        } else {
          upcoming.push(ptsStr);
        }
        chevrons.push(...samplePolylineChevrons(pixelPts, chevronSpacingSvg));
      }
    }

    // If first stop isn't visited yet, also draw active blue walking path from player dot -> first stop
    if (!activeLegPoly && activeStopPoint) {
      const playerVx = (playerPos.x * PX_PER_METER) / brochureScaleX;
      const playerVy = (playerPos.y * PX_PER_METER) / brochureScaleY;
      const startNode = nearestCorridorNode(playerVx, playerVy);
      const rawPath = findCorridorPath(startNode, activeStopPoint.corridorNodeId);
      const pixelPts: Array<[number, number]> = [
        [playerPos.x * PX_PER_METER, playerPos.y * PX_PER_METER],
        ...rawPath.map(toPixel),
      ];
      if (pixelPts.length >= 2) {
        activeLegPoly = pixelPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
        const midIdx = Math.floor(pixelPts.length / 2);
        const p1 = pixelPts[Math.max(0, midIdx - 1)]!;
        const p2 = pixelPts[midIdx]!;
        activeLegMid = { x: (p1[0] + p2[0]) / 2, y: (p1[1] + p2[1]) / 2 };
        chevrons.push(...samplePolylineChevrons(pixelPts, chevronSpacingSvg));
      }
    }

    return { completed, upcoming, activeLegPoly, activeLegMid, chevrons };
  }, [routePoints, activeStopPoint, playerPos, brochureScaleX, brochureScaleY, zoomScale]);

  // Yellow Side-Quest & Suggested Exploratory Routes branching off the walkable streets
  const exploratoryRoutes = useMemo(() => {
    const toPixel = ([vx, vy]: [number, number]): [number, number] => [
      vx * brochureScaleX,
      vy * brochureScaleY,
    ];

    const caveBranches = SIDE_AREAS.map((area) => {
      const mapping = CAVE_TO_CORRIDOR_NODE[area.id];
      const rawPath = mapping
        ? findCorridorPath(mapping.anchorNode, mapping.caveNode)
        : [];
      const pixelPts = rawPath.map(toPixel);
      const endPt = pixelPts[pixelPts.length - 1] ?? [
        area.center[0] * mapWidthPx,
        area.center[1] * mapHeightPx,
      ];
      return {
        id: area.id,
        kind: 'cave' as const,
        shortLabel: area.shortTag,
        title: area.name,
        cleared: clearedSideAreas.includes(area.id),
        polyStr: pixelPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '),
        pinX: endPt[0],
        pinY: endPt[1],
      };
    });

    // Suggested exploratory detour from currentDiscoveryHook (or quiet Gallery 09 / 03 spur)
    let suggestedBranch: {
      id: string;
      label: string;
      sublabel: string;
      polyStr: string;
      pinX: number;
      pinY: number;
      isHook: boolean;
      targetZoneId: string;
    } | null = null;

    if (currentDiscoveryHook) {
      const targetNode =
        GALLERY_TO_CORRIDOR_NODE[currentDiscoveryHook.targetWebGalleryId] ??
        GALLERY_TO_CORRIDOR_NODE[currentDiscoveryHook.targetSharedGalleryId] ??
        'hub-09';
      const anchorNode = activeStopPoint?.corridorNodeId ?? 'ce-r2';
      const rawPath = findCorridorPath(anchorNode, targetNode);
      if (rawPath.length >= 2) {
        const pixelPts = rawPath.map(toPixel);
        const endPt = pixelPts[pixelPts.length - 1]!;
        suggestedBranch = {
          id: `detour-${currentDiscoveryHook.offerId}`,
          label: `Suggested · +${currentDiscoveryHook.walkMinutes}m`,
          sublabel: currentDiscoveryHook.targetGalleryName,
          polyStr: pixelPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '),
          pinX: endPt[0],
          pinY: endPt[1],
          isHook: true,
          targetZoneId: 'gal-09',
        };
      }
    } else {
      const rawPath = findCorridorPath('ce-r1', 'hub-03');
      if (rawPath.length >= 2) {
        const pixelPts = rawPath.map(toPixel);
        const endPt = pixelPts[pixelPts.length - 1]!;
        suggestedBranch = {
          id: 'detour-gal-03',
          label: 'Explore · Gal 03',
          sublabel: 'Quiet beliefs wing',
          polyStr: pixelPts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '),
          pinX: endPt[0],
          pinY: endPt[1],
          isHook: false,
          targetZoneId: 'gal-03',
        };
      }
    }

    return { caveBranches, suggestedBranch };
  }, [
    brochureScaleX,
    brochureScaleY,
    mapWidthPx,
    mapHeightPx,
    clearedSideAreas,
    currentDiscoveryHook,
    activeStopPoint,
  ]);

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
            aria-label="Grand Egyptian Museum Google Maps style indoor walking navigation map"
          >
            {/* Clean cartographic base ground */}
            <rect
              x={0}
              y={0}
              width={mapWidthPx}
              height={mapHeightPx}
              fill="var(--gem-map-ground)"
            />

            {/* ==============================================================
                GOOGLE MAPS INDOOR LAYER: GALLERY BLOCKS + WALKABLE STREETS
               ============================================================== */}
            <g transform={`scale(${brochureScaleX}, ${brochureScaleY})`}>
              {/* LAYER 1: Clean architectural gallery blocks (quiet Google Maps indoor rooms) */}
              {OFFICIAL_GEM_ZONES.filter((z) => z.kind !== 'cave').map((z) => {
                const isSelected = selectedZoneId === z.id;
                const isGallery = z.kind === 'gallery';
                const shortRoomTitle =
                  z.id === 'gal-08'
                    ? 'Tutankhamun'
                    : z.id === 'gal-02'
                      ? 'Old Kingdom'
                      : z.id === 'gal-06'
                        ? 'Middle Kingdom'
                        : z.id === 'gal-11'
                          ? 'New Kingdom'
                          : z.id === 'gal-12'
                            ? 'Graeco-Roman'
                            : z.id === 'gal-01'
                              ? 'Early Society'
                              : z.id === 'gal-03'
                                ? 'Early Beliefs'
                                : z.id === 'gal-04'
                                  ? 'Beliefs'
                                  : z.id === 'gal-05'
                                    ? 'Kingship'
                                    : z.id === 'gal-07'
                                      ? 'Artisans'
                                      : z.id === 'gal-09'
                                        ? 'Temples'
                                        : z.id === 'gal-10'
                                          ? 'Vista Hall'
                                          : z.code;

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
                      setSelectedDiscoveryOpen(false);
                      setSelectedZoneId((cur) => (cur === z.id ? null : z.id));
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <polygon
                      points={z.svgPoints}
                      fill={isSelected ? 'var(--gem-surface-alt)' : 'var(--gem-surface)'}
                      fillOpacity={0.94}
                      stroke={isSelected ? '#1A73E8' : 'var(--gem-border)'}
                      strokeWidth={isSelected ? 2 : 1}
                      strokeLinejoin="round"
                    />
                    <text
                      x={z.labelX}
                      y={z.labelY - (isGallery ? 2 : -3)}
                      textAnchor="middle"
                      fontSize={isGallery ? '9.5' : '8'}
                      fontWeight="700"
                      fill="var(--gem-text-muted)"
                      opacity={0.85}
                      pointerEvents="none"
                    >
                      {isGallery ? `Gal ${z.code}` : z.code}
                    </text>
                    {isGallery && (
                      <text
                        x={z.labelX}
                        y={z.labelY + 9}
                        textAnchor="middle"
                        fontSize="7.4"
                        fontWeight="500"
                        fill="var(--gem-text-muted)"
                        opacity={0.72}
                        pointerEvents="none"
                      >
                        {shortRoomTitle}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* LAYER 2: Walkable Indoor Streets / Paths (Google Maps cased pedestrian avenues) */}
              {/* 2A: Outer street casing */}
              <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
                {CORRIDOR_STREETS.map((st) => {
                  const pts = st.nodeIds
                    .map((id) => CORRIDOR_NODES[id])
                    .filter(Boolean)
                    .map((n) => `${n!.x.toFixed(1)},${n!.y.toFixed(1)}`)
                    .join(' ');
                  const width =
                    st.kind === 'avenue'
                      ? 16
                      : st.kind === 'crosswalk'
                        ? 13
                        : st.kind === 'exploratory'
                          ? 8
                          : 9;
                  return (
                    <polyline
                      key={`casing-${st.id}`}
                      points={pts}
                      stroke="var(--gem-border-strong)"
                      strokeOpacity={st.kind === 'exploratory' ? 0.35 : 0.55}
                      strokeWidth={width}
                    />
                  );
                })}
              </g>

              {/* 2B: Inner bright walkable pavement */}
              <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
                {CORRIDOR_STREETS.map((st) => {
                  const pts = st.nodeIds
                    .map((id) => CORRIDOR_NODES[id])
                    .filter(Boolean)
                    .map((n) => `${n!.x.toFixed(1)},${n!.y.toFixed(1)}`)
                    .join(' ');
                  const width =
                    st.kind === 'avenue'
                      ? 12.5
                      : st.kind === 'crosswalk'
                        ? 9.8
                        : st.kind === 'exploratory'
                          ? 5.5
                          : 6.5;
                  return (
                    <polyline
                      key={`pave-${st.id}`}
                      points={pts}
                      stroke="var(--gem-bg)"
                      strokeWidth={width}
                    />
                  );
                })}
              </g>

              {/* 2C: Subtle Google Maps street labels aligned along main corridors */}
              <g pointerEvents="none">
                {CORRIDOR_STREETS.filter((st) => st.name).map((st) => {
                  const idx = st.labelSegmentIndex ?? 0;
                  const a = CORRIDOR_NODES[st.nodeIds[idx] ?? ''];
                  const b = CORRIDOR_NODES[st.nodeIds[idx + 1] ?? ''];
                  if (!a || !b) return null;
                  const mx = (a.x + b.x) / 2;
                  const my = (a.y + b.y) / 2;
                  let deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
                  if (deg > 90) deg -= 180;
                  if (deg < -90) deg += 180;
                  return (
                    <text
                      key={`stlbl-${st.id}`}
                      x={mx}
                      y={my}
                      textAnchor="middle"
                      dominantBaseline="central"
                      transform={`rotate(${deg.toFixed(1)}, ${mx.toFixed(1)}, ${my.toFixed(1)})`}
                      fontSize="6.8"
                      fontWeight="600"
                      letterSpacing="0.4"
                      fill="var(--gem-text-muted)"
                      opacity={0.78}
                    >
                      {st.name}
                    </text>
                  );
                })}
              </g>

              {/* Subtle Google Maps indoor amenity icons (WC & step-free lifts) */}
              <g pointerEvents="none">
                {GALLERY_AMENITY_ICONS.map((am) => (
                  <g
                    key={am.id}
                    transform={`translate(${am.x.toFixed(1)}, ${am.y.toFixed(1)})`}
                    opacity={0.78}
                  >
                    <circle
                      r={6.5}
                      fill="var(--gem-bg)"
                      stroke="var(--gem-border-strong)"
                      strokeWidth="0.8"
                    />
                    <text
                      x={0}
                      y={2.5}
                      textAnchor="middle"
                      fontSize="6"
                      fontWeight="700"
                      fill="var(--gem-text-muted)"
                    >
                      {am.kind === 'wc' ? 'WC' : '♿'}
                    </text>
                  </g>
                ))}
              </g>
            </g>

            {/* ==============================================================
                YELLOW ROUTES: SIDE QUESTS & SUGGESTED EXPLORATORY PATHS
               ============================================================== */}
            {showSideRoutes && (
              <g>
                {exploratoryRoutes.caveBranches.map((branch) =>
                  branch.polyStr ? (
                    <g key={`exp-${branch.id}`} pointerEvents="none">
                      <polyline
                        points={branch.polyStr}
                        fill="none"
                        stroke="#B06000"
                        strokeWidth={7.5}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeOpacity={0.85}
                      />
                      <polyline
                        points={branch.polyStr}
                        fill="none"
                        stroke="#FBBC04"
                        strokeWidth={4.6}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <polyline
                        points={branch.polyStr}
                        fill="none"
                        stroke="#FFF8E1"
                        strokeWidth={1.6}
                        strokeDasharray="2 9"
                        strokeLinecap="round"
                      />
                    </g>
                  ) : null,
                )}

                {exploratoryRoutes.suggestedBranch && (
                  <g pointerEvents="none">
                    <polyline
                      points={exploratoryRoutes.suggestedBranch.polyStr}
                      fill="none"
                      stroke="#B06000"
                      strokeWidth={8}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeOpacity={0.9}
                    />
                    <polyline
                      points={exploratoryRoutes.suggestedBranch.polyStr}
                      fill="none"
                      stroke="#FBBC04"
                      strokeWidth={5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <polyline
                      points={exploratoryRoutes.suggestedBranch.polyStr}
                      fill="none"
                      stroke="#FFF8E1"
                      strokeWidth={1.8}
                      strokeDasharray="2 9"
                      strokeLinecap="round"
                    />
                  </g>
                )}
              </g>
            )}

            {/* ==============================================================
                BLUE ROUTE: YOUR PERSONALIZED WALKING ROUTE (GOOGLE MAPS BLUE)
               ============================================================== */}
            {/* Completed personalized route segments */}
            {routeGeometry.completed.map((pts, i) => (
              <polyline
                key={`done-${i}`}
                points={pts}
                fill="none"
                stroke="#8AB4F8"
                strokeWidth={5}
                strokeDasharray="7 7"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.78}
                pointerEvents="none"
              />
            ))}

            {/* Later upcoming personalized route segments (Google Maps cased blue) */}
            {routeGeometry.upcoming.map((pts, i) => (
              <g key={`up-${i}`} pointerEvents="none">
                <polyline
                  points={pts}
                  fill="none"
                  stroke="#1557B0"
                  strokeWidth={10}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeOpacity={0.9}
                />
                <polyline
                  points={pts}
                  fill="none"
                  stroke="#4285F4"
                  strokeWidth={6.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            ))}

            {/* Active next-stop walking leg (vivid Google Maps navigation blue) */}
            {routeGeometry.activeLegPoly && (
              <g pointerEvents="none">
                <polyline
                  points={routeGeometry.activeLegPoly}
                  fill="none"
                  stroke="#0D47A1"
                  strokeWidth={11.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <polyline
                  points={routeGeometry.activeLegPoly}
                  fill="none"
                  stroke="#1A73E8"
                  strokeWidth={7.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            )}

            {/* White directional walking chevrons along the blue route */}
            {routeGeometry.chevrons.map((ch, idx) => (
              <g
                key={`chev-${idx}`}
                transform={`translate(${ch.x.toFixed(1)}, ${ch.y.toFixed(1)}) rotate(${ch.angleDeg.toFixed(1)})`}
                pointerEvents="none"
              >
                <path
                  d="M -3.6,-3.6 L 4.2,0 L -3.6,3.6"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            ))}

            {/* Google Maps-style floating ETA pill on the active blue leg */}
            {routeGeometry.activeLegMid && legDirections && (
              <g
                transform={`translate(${routeGeometry.activeLegMid.x.toFixed(1)}, ${(routeGeometry.activeLegMid.y - 16).toFixed(1)})`}
                pointerEvents="none"
              >
                <rect
                  x={-42}
                  y={-11}
                  width={84}
                  height={22}
                  rx={11}
                  fill="#FFFFFF"
                  stroke="#1A73E8"
                  strokeWidth="1.6"
                />
                <text
                  x={0}
                  y={3.6}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="700"
                  fill="#1557B0"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {legDirections.walkMinutes} min · {legDirections.totalMetres}m
                </text>
              </g>
            )}

            {/* ==============================================================
                YELLOW SIDE-QUEST & EXPLORATORY DESTINATION PINS
               ============================================================== */}
            {showSideRoutes &&
              exploratoryRoutes.caveBranches.map((branch) => (
                <g
                  key={`pin-${branch.id}`}
                  transform={`translate(${branch.pinX.toFixed(1)}, ${branch.pinY.toFixed(1)})`}
                  data-map-interactive="true"
                  role="button"
                  tabIndex={0}
                  aria-label={`Side quest: ${branch.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedStopArtifactId(null);
                    setSelectedDiscoveryOpen(false);
                    setSelectedZoneId(branch.id);
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <circle
                    r={11.5}
                    fill={branch.cleared ? '#FEF7E0' : '#FBBC04'}
                    stroke="#B06000"
                    strokeWidth="2"
                  />
                  <text
                    x={0}
                    y={3.8}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="800"
                    fill="#3E2723"
                    pointerEvents="none"
                  >
                    {branch.cleared ? '✓' : '★'}
                  </text>
                  <g transform="translate(0, 15)" pointerEvents="none">
                    <rect
                      x={-26}
                      y={0}
                      width={52}
                      height={15}
                      rx={5}
                      fill="#FEF7E0"
                      stroke="#B06000"
                      strokeWidth="0.9"
                    />
                    <text
                      x={0}
                      y={10.5}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="700"
                      fill="#5D3A00"
                    >
                      {branch.shortLabel}
                    </text>
                  </g>
                </g>
              ))}

            {showSideRoutes && exploratoryRoutes.suggestedBranch && (
              <g
                transform={`translate(${exploratoryRoutes.suggestedBranch.pinX.toFixed(1)}, ${exploratoryRoutes.suggestedBranch.pinY.toFixed(1)})`}
                data-map-interactive="true"
                role="button"
                tabIndex={0}
                aria-label={exploratoryRoutes.suggestedBranch.label}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedStopArtifactId(null);
                  if (exploratoryRoutes.suggestedBranch?.isHook) {
                    setSelectedZoneId(null);
                    setSelectedDiscoveryOpen(true);
                  } else {
                    setSelectedDiscoveryOpen(false);
                    setSelectedZoneId(exploratoryRoutes.suggestedBranch?.targetZoneId ?? 'gal-03');
                  }
                }}
                style={{ cursor: 'pointer' }}
              >
                <circle r={13} fill="#FBBC04" stroke="#B06000" strokeWidth="2.2" />
                <text
                  x={0}
                  y={4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="800"
                  fill="#3E2723"
                  pointerEvents="none"
                >
                  ✦
                </text>
                <g transform="translate(0, 16)" pointerEvents="none">
                  <rect
                    x={-48}
                    y={0}
                    width={96}
                    height={17}
                    rx={6}
                    fill="#FEF7E0"
                    stroke="#B06000"
                    strokeWidth="1.1"
                  />
                  <text
                    x={0}
                    y={11.5}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="700"
                    fill="#5D3A00"
                  >
                    {exploratoryRoutes.suggestedBranch.label}
                  </text>
                </g>
              </g>
            )}

            {/* ==============================================================
                BLUE ROUTE STOP PINS (GOOGLE MAPS RED TARGET + BLUE WAYPOINTS)
               ============================================================== */}
            {routePoints.map((pt) => {
              const cx = pt.pos.x * PX_PER_METER;
              const cy = pt.pos.y * PX_PER_METER;
              const isNext = activeStopPoint?.stop.id === pt.stop.id && !pt.done;
              const isSecondNext = secondStopPoint?.stop.id === pt.stop.id && !pt.done;
              const isSelected = selectedStopArtifactId === pt.artifact.id;
              const showLabel = isNext || isSecondNext || isSelected;
              const labelText = shortArtifactLabel(pt.artifact.name);
              const labelW = Math.max(82, labelText.length * 6.5 + 18);

              return (
                <g key={pt.stop.id} transform={`translate(${cx}, ${cy})`}>
                  {/* Next destination: Google Maps signature red teardrop pin */}
                  {isNext ? (
                    <g
                      data-map-interactive="true"
                      role="button"
                      tabIndex={0}
                      aria-label={`Next stop ${pt.stop.order}: ${pt.artifact.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedZoneId(null);
                        setSelectedDiscoveryOpen(false);
                        setSelectedStopArtifactId(pt.artifact.id);
                        setHintOpen(false);
                        setPuzzleError(null);
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      <circle
                        r={24}
                        fill="#1A73E8"
                        fillOpacity={0.16}
                        stroke="#1A73E8"
                        strokeWidth={1.4}
                        strokeOpacity={0.45}
                        pointerEvents="none"
                      />
                      {/* Red Google Maps teardrop marker anchored at (0,0) */}
                      <path
                        d="M 0,2 C -11,-10 -15,-16 -15,-23 A 15,15 0 1 1 15,-23 C 15,-16 11,-10 0,2 Z"
                        fill="#EA4335"
                        stroke="#FFFFFF"
                        strokeWidth="2.2"
                      />
                      <circle cx={0} cy={-23} r={7.5} fill="#FFFFFF" pointerEvents="none" />
                      <text
                        x={0}
                        y={-19.2}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="800"
                        fill="#B31412"
                        style={{ fontVariantNumeric: 'tabular-nums' }}
                        pointerEvents="none"
                      >
                        {pt.stop.order}
                      </text>
                      {pt.stop.mustSee && (
                        <g transform="translate(14, -33)" pointerEvents="none">
                          <circle r={8} fill="#FFFFFF" stroke="var(--gem-warn)" strokeWidth="1.4" />
                          <path
                            d="M -2.5,-0.5 V -2.4 A 2.5 2.5 0 0 1 2.5,-2.4 V -0.5"
                            fill="none"
                            stroke="var(--gem-warn)"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                          />
                          <rect x={-3.6} y={-0.6} width={7.2} height={5.4} rx={1.2} fill="var(--gem-warn)" />
                        </g>
                      )}
                      {showLabel && (
                        <g transform="translate(0, 10)" pointerEvents="none">
                          <rect
                            x={-labelW / 2}
                            y={0}
                            width={labelW}
                            height={22}
                            rx={7}
                            fill="var(--gem-bg)"
                            stroke="#EA4335"
                            strokeWidth={1.4}
                          />
                          <text
                            x={0}
                            y={14.5}
                            textAnchor="middle"
                            fontSize={11}
                            fontWeight={700}
                            fill="var(--gem-text)"
                          >
                            {labelText}
                          </text>
                        </g>
                      )}
                    </g>
                  ) : (
                    <g
                      data-map-interactive="true"
                      role="button"
                      tabIndex={0}
                      aria-label={`Stop ${pt.stop.order}: ${pt.artifact.name}${pt.stop.mustSee ? ', must-see' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedZoneId(null);
                        setSelectedDiscoveryOpen(false);
                        setSelectedStopArtifactId(pt.artifact.id);
                        setHintOpen(false);
                        setPuzzleError(null);
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      <circle
                        r={isSecondNext ? 13 : 11.5}
                        fill={pt.done ? '#E8F0FE' : '#FFFFFF'}
                        stroke={pt.done ? '#8AB4F8' : '#1A73E8'}
                        strokeWidth={isSecondNext ? 3 : 2.4}
                      />
                      {pt.done ? (
                        <path
                          d="M -4,0.3 L -1.2,3.2 L 4.4,-3"
                          fill="none"
                          stroke="#1A73E8"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          pointerEvents="none"
                        />
                      ) : (
                        <text
                          x={0}
                          y={4}
                          textAnchor="middle"
                          fontSize={11.5}
                          fontWeight={800}
                          fill="#1557B0"
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                          pointerEvents="none"
                        >
                          {pt.stop.order}
                        </text>
                      )}
                      {pt.stop.mustSee && (
                        <g transform="translate(11, -11)" pointerEvents="none">
                          <circle r={7.5} fill="#FFFFFF" stroke="var(--gem-warn)" strokeWidth="1.4" />
                          <path
                            d="M -2.2,-0.5 V -2.2 A 2.2 2.2 0 0 1 2.2,-2.2 V -0.5"
                            fill="none"
                            stroke="var(--gem-warn)"
                            strokeWidth="1.3"
                            strokeLinecap="round"
                          />
                          <rect x={-3.3} y={-0.6} width={6.6} height={5} rx={1.1} fill="var(--gem-warn)" />
                        </g>
                      )}
                      {showLabel && (
                        <g transform="translate(0, 17)" pointerEvents="none">
                          <rect
                            x={-labelW / 2}
                            y={0}
                            width={labelW}
                            height={20}
                            rx={6}
                            fill="var(--gem-bg)"
                            stroke="#1A73E8"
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
                  )}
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
                    stroke="#FFFFFF"
                    strokeWidth={2}
                  />
                  <circle r={2.6} fill="#FFFFFF" />
                </g>
              );
            })}

            {/* Google Maps-style pulsing blue location dot + directional heading cone */}
            <g
              transform={`translate(${playerPos.x * PX_PER_METER}, ${playerPos.y * PX_PER_METER})`}
              pointerEvents="none"
            >
              <g transform={`rotate(${headingDeg.toFixed(1)})`}>
                <path
                  d="M 0 0 L -22 -48 A 52 52 0 0 1 22 -48 Z"
                  fill="#4285F4"
                  fillOpacity="0.26"
                />
              </g>
              <circle
                r={20}
                fill="#4285F4"
                fillOpacity="0.18"
                stroke="#4285F4"
                strokeWidth="1.5"
                strokeOpacity="0.55"
                className="pdr-radar-svg"
              />
              <circle
                r={9.5}
                fill="#1A73E8"
                stroke="#FFFFFF"
                strokeWidth="3"
              />
            </g>
          </svg>
        </div>
      </div>

      {/* ===================================================================
          TOP GOOGLE MAPS TURN-BY-TURN BANNER + FLOOR CONTROL
         =================================================================== */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 w-full max-w-[430px] px-gutter space-y-2 pointer-events-none">
        {legDirections && activeStopPoint && !allStopsDone && (
          <div className="pointer-events-auto rounded-card bg-accent text-accent-ink shadow-sheet px-3.5 py-2.5 flex items-center gap-3">
            <span className="w-9 h-9 rounded-control bg-bg/15 flex items-center justify-center shrink-0">
              {legDirections.steps[0]?.maneuver === 'left' ? (
                <ArrowBendUpLeft size={20} weight="bold" aria-hidden="true" />
              ) : legDirections.steps[0]?.maneuver === 'right' ? (
                <ArrowBendUpRight size={20} weight="bold" aria-hidden="true" />
              ) : (
                <ArrowUp size={20} weight="bold" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-label font-semibold leading-snug truncate">
                {legDirections.steps[0]?.instruction ?? `Walk to ${activeStopPoint.artifact.name}`}
              </p>
              <p className="text-micro normal-case tracking-normal opacity-85 truncate tabular-nums">
                {legDirections.walkMinutes} min · {legDirections.totalMetres} m · Stop{' '}
                {activeStopPoint.stop.order} ({activeStopPoint.artifact.name})
              </p>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          {/* Scale bar */}
          <div
            aria-label={`Map scale ${scaleMeters} metres`}
            className="pointer-events-auto rounded-control bg-bg border border-hairline-strong shadow-sheet px-2.5 py-1.5 flex items-center gap-2"
          >
            <span
              className="block h-[2px] bg-ink border-x border-ink"
              style={{ width: `${Math.min(64, Math.max(24, scaleBarPx))}px` }}
              aria-hidden="true"
            />
            <span className="text-micro text-ink tabular-nums normal-case tracking-normal font-semibold">
              {scaleMeters} m
            </span>
          </div>

          {/* 3-segment floor control */}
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
                  className={`min-h-[36px] px-2.5 rounded-[10px] text-label font-medium cursor-pointer transition-colors duration-quiet ${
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
      </div>

      {/* Right-side Google Maps floating controls: Zoom + / -, Recenter, Galleries Map */}
      <div className="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-1.5">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => setZoomScale((z) => Math.min(2.2, Number((z + 0.18).toFixed(2))))}
          className="w-10 h-10 rounded-control bg-bg border border-hairline-strong text-ink shadow-sheet flex items-center justify-center cursor-pointer"
        >
          <Plus size={18} weight="bold" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => setZoomScale((z) => Math.max(0.48, Number((z - 0.18).toFixed(2))))}
          className="w-10 h-10 rounded-control bg-bg border border-hairline-strong text-ink shadow-sheet flex items-center justify-center cursor-pointer"
        >
          <Minus size={18} weight="bold" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Recenter on my location"
          onClick={() => {
            setFollowPlayer(true);
            setCameraCenter(playerPos);
          }}
          className="w-10 h-10 rounded-control bg-bg border border-hairline-strong text-ink shadow-sheet flex items-center justify-center cursor-pointer"
        >
          <CrosshairSimple size={18} weight="regular" aria-hidden="true" />
        </button>
        <Link
          href="/galleries?view=map"
          aria-label="Open galleries heatmap floorplan"
          title="Galleries & Heatmap"
          className="w-10 h-10 rounded-control bg-bg border border-hairline-strong text-ink shadow-sheet flex items-center justify-center"
        >
          <MapTrifold size={18} weight="regular" aria-hidden="true" />
        </Link>
      </div>

      {/* Transient toast (not a persistent overlay) */}
      {toast && (
        <div className="absolute top-28 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div className="px-3.5 py-1.5 rounded-pill bg-bg border border-hairline-strong text-label text-ink shadow-sheet">
            {toast}
          </div>
        </div>
      )}

      {/* ===================================================================
          BOTTOM ROUTE LEGEND (BLUE ROUTE + YELLOW SIDE QUESTS) + CTA CARD
         =================================================================== */}
      <div className="absolute bottom-[68px] left-1/2 -translate-x-1/2 z-20 w-full max-w-[430px] px-gutter pointer-events-none space-y-2">
        {/* Compact route color key + toggle for yellow side-quest/exploratory routes */}
        <div className="flex items-center justify-between gap-2">
          <div className="pointer-events-auto min-h-[36px] inline-flex items-center gap-2 px-3 py-1.5 rounded-control bg-bg border border-hairline-strong shadow-sheet text-label text-ink">
            <span className="w-4 h-1.5 rounded-full bg-[#1A73E8] inline-block" aria-hidden="true" />
            <span className="font-semibold">Your route</span>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={showSideRoutes}
            onClick={() => setShowSideRoutes((v) => !v)}
            className={`pointer-events-auto min-h-[36px] inline-flex items-center gap-2 px-3 py-1.5 rounded-control border shadow-sheet text-label font-semibold cursor-pointer transition-colors duration-quiet ${
              showSideRoutes
                ? 'bg-bg text-ink border-[#B06000]'
                : 'bg-surface text-ink-muted border-hairline'
            }`}
          >
            <Sparkle
              size={14}
              weight={showSideRoutes ? 'fill' : 'regular'}
              className="text-[#D97706]"
              aria-hidden="true"
            />
            <span className="w-3.5 h-1.5 rounded-full bg-[#FBBC04] border border-[#B06000] inline-block" aria-hidden="true" />
            <span>Side quests</span>
          </button>
        </div>

        {selectedDiscoveryOpen && currentDiscoveryHook ? (
          <div className="pointer-events-auto animate-sheet-in">
            <DiscoveryHookCard
              offer={currentDiscoveryHook}
              onAccept={async (offer) => {
                await acceptDiscoveryHook(offer);
                setSelectedDiscoveryOpen(false);
                flashToast(`Added ${offer.targetGalleryName} to your route`);
              }}
              onDecline={(offer) => {
                declineDiscoveryHook(offer);
                setSelectedDiscoveryOpen(false);
              }}
            />
          </div>
        ) : activePopupStop ? (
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
                <p className="text-label text-ink-muted inline-flex items-center gap-1.5">
                  <span>{ERA_META[selectedZone.era].years} ·</span>
                  <span
                    className="w-2 h-2 rounded-full inline-block shrink-0"
                    style={{
                      backgroundColor: getHeatmapTone(getZoneOccupancy(selectedZone, crowd)).dot,
                    }}
                    aria-hidden="true"
                  />
                  <span>{getHeatmapTone(getZoneOccupancy(selectedZone, crowd)).label}</span>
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
