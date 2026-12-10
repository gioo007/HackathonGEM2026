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
  CaretDown,
  CaretUp,
  ChatCircleText,
  Check,
  CheckCircle,
  Compass,
  CrosshairSimple,
  Cube,
  Elevator,
  FlagCheckered,
  Footprints,
  Lightbulb,
  List,
  MapPin,
  MapTrifold,
  Minus,
  Plus,
  QrCode,
  SlidersHorizontal,
  Sparkle,
  UserCircle,
  Wheelchair,
  X,
} from '@phosphor-icons/react';
import { ProfileSheet } from '@/components/ProfileSheet';
import { AvatarEmblem } from '@/components/ui/Primitives';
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
  type ManeuverType,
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

type SensorState = 'idle' | 'active' | 'denied' | 'unsupported';
type ControlMode = 'sensors' | 'sim';

// High-detail close-up scale: 48 px/m * 1.25 default zoom = 60 px/m (~6.5m wide, max ~10m around user)
const PX_PER_METER = 48;

/**
 * Distinct crisp SVG glyph for every museum artifact (centered at 0,0 inside a ~14x14 box).
 */
function ArtifactMapIcon({ artifactId, color }: { artifactId: string; color: string }) {
  switch (artifactId) {
    case 'art-ramses-ii':
      // Royal Pharaoh Nemes Crown / Bust
      return (
        <g fill={color}>
          <path d="M-5.5,4.5 L-4,-2.5 C-4,-5.5 4,-5.5 4,-2.5 L5.5,4.5 L2.6,4.5 L2,1.5 L-2,1.5 L-2.6,4.5 Z" opacity="0.92" />
          <circle cx="0" cy="-1.2" r="2.1" fill="#16171B" fillOpacity="0.22" />
        </g>
      );
    case 'art-merenptah-column':
      // Obelisk / Victory Column
      return (
        <path d="M0,-6.2 L2.2,-3.6 L1.8,5.5 L-1.8,5.5 L-2.2,-3.6 Z" fill={color} />
      );
    case 'art-hatshepsut-sphinx':
      // Crouching Sphinx Silhouette
      return (
        <path
          d="M-5.5,4 L-5.5,1.2 C-5.5,-0.5 -3.5,-1.5 -1.5,-1.5 L0,-4.5 L2.6,-4.5 L3.6,-1.5 L2.4,1 L5.6,1.6 L5.6,4 Z"
          fill={color}
        />
      );
    case 'art-senusret-pillars':
      // Twin Seated Royal Pillars
      return (
        <g fill={color}>
          <rect x="-5" y="-4" width="3.5" height="9" rx="1" />
          <rect x="1.5" y="-4" width="3.5" height="9" rx="1" />
          <rect x="-6" y="4.2" width="12" height="1.5" rx="0.5" />
        </g>
      );
    case 'art-khufu-boat':
      // Curved Papyrus Solar Boat
      return (
        <g fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M-6.2,-1.5 C-4.2,4.2 4.2,4.2 6.2,-1.5" />
          <path d="M-3.5,1.4 L3.5,1.4" />
          <path d="M-1.5,1.4 L-1.5,-2.2 L1.5,-2.2 L1.5,1.4" />
        </g>
      );
    case 'art-menkaure-triad':
      // Great Pyramid
      return (
        <path d="M0,-5.6 L6,4.6 L-6,4.6 Z" fill={color} />
      );
    case 'art-scribe-models':
      // Scribe Feather / Quill
      return (
        <path
          d="M4.5,-5.2 C1,-4.5 -2.2,-1.8 -3.6,2.2 L-5,5 L-2.2,3.6 C1.8,2.2 4.5,-1 5.2,-4.5 Z"
          fill={color}
        />
      );
    case 'art-tut-mask':
      // Tutankhamun Golden Funerary Mask
      return (
        <g fill={color}>
          <path d="M-5.2,3.8 L-4.2,-3.2 C-3.6,-5.6 3.6,-5.6 4.2,-3.2 L5.2,3.8 L2.2,3.8 L0,5.6 L-2.2,3.8 Z" />
          <line x1="-2.5" y1="-1" x2="-0.8" y2="-1" stroke="#16171B" strokeWidth="1" />
          <line x1="0.8" y1="-1" x2="2.5" y2="-1" stroke="#16171B" strokeWidth="1" />
        </g>
      );
    case 'art-tut-throne':
      // Royal Throne / Crown
      return (
        <path d="M-5.2,4 L-5.2,-2.2 L-2.5,0.6 L0,-4.2 L2.5,0.6 L5.2,-2.2 L5.2,4 Z" fill={color} />
      );
    case 'art-royal-dyad':
      // Sacred Ankh
      return (
        <g fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round">
          <ellipse cx="0" cy="-2.8" rx="2.2" ry="2.6" />
          <line x1="0" y1="-0.2" x2="0" y2="5.6" />
          <line x1="-3.4" y1="1.6" x2="3.4" y2="1.6" />
        </g>
      );
    case 'art-pyramids-vista':
      // Three Giza Pyramids Horizon
      return (
        <g fill={color}>
          <path d="M-6.2,4.2 L-3,-1.2 L0.2,4.2 Z" opacity="0.85" />
          <path d="M-2.2,4.2 L1.6,-3.8 L5.4,4.2 Z" />
          <path d="M2.6,4.2 L4.8,0.4 L6.8,4.2 Z" opacity="0.75" />
        </g>
      );
    case 'art-hologram-kv62':
      // 3D Hologram Cube
      return (
        <g fill="none" stroke={color} strokeWidth="1.4" strokeLinejoin="round">
          <polygon points="0,-5.4 5,-2.6 5,2.6 0,5.4 -5,2.6 -5,-2.6" />
          <polyline points="-5,-2.6 0,0.2 5,-2.6" />
          <line x1="0" y1="0.2" x2="0" y2="5.4" />
        </g>
      );
    case 'art-senet-board':
      // Senet Game Board Grid
      return (
        <g fill="none" stroke={color} strokeWidth="1.3">
          <rect x="-5" y="-3.4" width="10" height="6.8" rx="1" />
          <line x1="-1.6" y1="-3.4" x2="-1.6" y2="3.4" />
          <line x1="1.6" y1="-3.4" x2="1.6" y2="3.4" />
          <line x1="-5" y1="0" x2="5" y2="0" />
        </g>
      );
    case 'art-hathor-sistrum':
      // Sacred Sistrum
      return (
        <g fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round">
          <path d="M-3,-4.5 C-3,-1 3,-1 3,-4.5" />
          <rect x="-3" y="-4.5" width="6" height="4.8" rx="2.5" />
          <line x1="0" y1="0.3" x2="0" y2="5.4" />
        </g>
      );
    case 'art-book-of-dead':
      // Papyrus Scroll
      return (
        <g fill="none" stroke={color} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
          <rect x="-4.8" y="-3.8" width="9.6" height="7.6" rx="1.2" />
          <line x1="-2.2" y1="-1.2" x2="2.2" y2="-1.2" />
          <line x1="-2.2" y1="1.2" x2="2.2" y2="1.2" />
        </g>
      );
    case 'art-artisan-ostracon':
      // Eye of Horus
      return (
        <g fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round">
          <path d="M-5.5,0 C-3,-3.5 3,-3.5 5.5,0 C3,3.5 -3,3.5 -5.5,0 Z" />
          <circle cx="0" cy="0" r="1.6" fill={color} />
        </g>
      );
    case 'art-fayoum-portrait':
      // Portrait Frame
      return (
        <g fill="none" stroke={color} strokeWidth="1.4">
          <rect x="-4.4" y="-5" width="8.8" height="10" rx="1.2" />
          <circle cx="0" cy="-1.2" r="1.8" fill={color} />
          <path d="M-2.6,3.4 C-2,1.6 2,1.6 2.6,3.4" strokeLinecap="round" />
        </g>
      );
    default:
      // Classic Museum Star / Relic
      return (
        <path d="M0,-5.4 L1.6,-1.6 L5.4,0 L1.6,1.6 L0,5.4 L-1.6,1.6 L-5.4,0 L-1.6,-1.6 Z" fill={color} />
      );
  }
}

function ManeuverGlyph({ maneuver, size = 18 }: { maneuver: ManeuverType; size?: number }) {
  switch (maneuver) {
    case 'left':
      return <ArrowBendUpLeft size={size} weight="bold" aria-hidden="true" />;
    case 'right':
      return <ArrowBendUpRight size={size} weight="bold" aria-hidden="true" />;
    case 'lift-up':
    case 'lift-down':
      return <Elevator size={size} weight="bold" aria-hidden="true" />;
    case 'arrive':
      return <FlagCheckered size={size} weight="bold" aria-hidden="true" />;
    default:
      return <ArrowUp size={size} weight="bold" aria-hidden="true" />;
  }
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
 * Full-Viewport Pokemon GO + Google Maps Live Museum Map.
 * - Full-screen interactive GEM floorplan with player avatar, live rotating compass cone,
 *   Google Maps route path in front of the user, and numbered stop markers.
 * - Proximity-triggered quest & artifact pop-ups completed right on top of the map.
 * - Minimal floating overlays — zero cluttered cards or walls of text.
 */
export function IndoorMap({
  route = null,
  floor = 0,
  activeFacilityFilter = null,
  returnPath = '/visit',
}: IndoorMapProps) {
  const router = useRouter();
  const {
    visitor,
    crowd,
    quests,
    checkedInArtifacts,
    clearedSideAreas,
    engagementConfig,
    performCheckIn,
    shouldShowOfferCard,
    dismissOfferCard,
    levelUpBanner,
    dismissLevelUp,
  } = useJourney();

  // Mode & overlays
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [profileOpen, setProfileOpen] = useState(false);
  const [stepsExpanded, setStepsExpanded] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [selectedStopArtifactId, setSelectedStopArtifactId] = useState<string | null>(null);
  const [rerouteDismissed, setRerouteDismissed] = useState(false);

  // Room scale & PDR geometry
  const [scalePreset, setScalePreset] = useState<RoomScalePreset>('compact');
  const scaleMultiplier = ROOM_SCALE_CONFIG[scalePreset].multiplier;
  const hallWidthM = BASE_HALL_WIDTH_M * scaleMultiplier;
  const hallHeightM = BASE_HALL_HEIGHT_M * scaleMultiplier;
  const startAnchor = useMemo(
    () => scalePoint(START_ANCHOR_BASE, scaleMultiplier),
    [scaleMultiplier],
  );

  const [detectionRadiusM, setDetectionRadiusM] = useState<number>(
    ROOM_SCALE_CONFIG.compact.defaultRadiusM,
  );
  const [stepLengthM, setStepLengthM] = useState<number>(0.75);
  const [stepThreshold, setStepThreshold] = useState<number>(1.2);

  // Live PDR State
  const [controlMode, setControlMode] = useState<ControlMode>('sensors');
  const [sensorState, setSensorState] = useState<SensorState>('idle');
  const [playerPos, setPlayerPos] = useState<MeterPoint>(() =>
    scalePoint(START_ANCHOR_BASE, ROOM_SCALE_CONFIG.compact.multiplier),
  );
  const [headingDeg, setHeadingDeg] = useState<number>(0);
  const [stepCount, setStepCount] = useState<number>(0);
  const [trail, setTrail] = useState<MeterPoint[]>(() => [
    scalePoint(START_ANCHOR_BASE, ROOM_SCALE_CONFIG.compact.multiplier),
  ]);

  // Camera — zoomed close (~6–9m around user, Google Maps / Pokemon GO walking scale)
  const [followPlayer, setFollowPlayer] = useState<boolean>(true);
  const [cameraCenter, setCameraCenter] = useState<MeterPoint>(() =>
    scalePoint(START_ANCHOR_BASE, ROOM_SCALE_CONFIG.compact.multiplier),
  );
  const [zoomScale, setZoomScale] = useState<number>(1.25);
  const [tilt3D, setTilt3D] = useState<boolean>(true);
  const [toast, setToast] = useState<string | null>(null);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 390,
    height: 780,
  });

  // In-Map Quest Interaction State (Pokemon GO style pop-up)
  const [dismissedPopupId, setDismissedPopupId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<boolean>(false);
  const [hintOpen, setHintOpen] = useState<boolean>(false);
  const [puzzleError, setPuzzleError] = useState<string | null>(null);

  // Zero-lag IMU refs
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

  // Measure full viewport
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

  // Restore saved zoom on return from 360° panorama (keep close-up scale)
  useEffect(() => {
    const saved = loadMapViewportState();
    if (saved.zoom && saved.zoom >= 1.05 && saved.zoom <= 2.8 && saved.zoom !== 1.25) {
      setZoomScale(saved.zoom);
    }
  }, []);

  // Smooth camera follow
  useEffect(() => {
    if (followPlayer) {
      setCameraCenter(playerPos);
    }
  }, [playerPos, followPlayer]);

  // 360° panoramas from manifest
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

  // Map every stop in the visitor's personalized route to live meter coordinates
  const routePoints = useMemo(() => {
    if (!route) return [];
    const seenByGallery: Record<string, number> = {};
    return route.stops.map((stop) => {
      const poly = GALLERY_POLYGONS[stop.galleryId];
      const occ = seenByGallery[stop.galleryId] ?? 0;
      seenByGallery[stop.galleryId] = occ + 1;
      const normCenter: [number, number] = poly
        ? [
            Math.min(0.94, poly.center[0] + occ * 0.045),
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

  // Active next unvisited stop
  const activeStopPoint = useMemo(() => {
    return routePoints.find((p) => !p.done) ?? routePoints[routePoints.length - 1] ?? null;
  }, [routePoints]);

  const allStopsDone =
    routePoints.length > 0 && routePoints.every((p) => p.done);

  // Nearby unvisited stop OR cave that auto-pops like Pokemon GO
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

  // Trigger subtle haptic vibration when walking into a new proximity target
  useEffect(() => {
    const key = proximityStop
      ? `stop:${proximityStop.artifact.id}`
      : proximityCave
        ? `cave:${proximityCave.area.id}`
        : null;

    if (key && key !== lastProximityKeyRef.current) {
      if (stepCount > 0 && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate([45, 30, 65]);
        } catch {
          // ignore browser gesture policy
        }
      }
      setDismissedPopupId(null);
      setHintOpen(false);
      setPuzzleError(null);
    } else if (!key) {
      setDismissedPopupId(null);
    }
    lastProximityKeyRef.current = key;
  }, [proximityStop, proximityCave, stepCount]);

  // Turn-by-turn leg directions & remaining route stats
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

  // Movement helpers
  const takeStep = useCallback((overrideHeadingDeg?: number, customLengthM?: number) => {
    const dir = overrideHeadingDeg ?? headingRef.current;
    const len = customLengthM ?? stepLengthRef.current;
    setPlayerPos((prev) => {
      const next = stepInDirection(prev, dir, len, hallBoundsRef.current);
      setTrail((tPrev) => [...tPrev.slice(-59), next]);
      return next;
    });
    setStepCount((c) => c + 1);
    setFollowPlayer(true);
  }, []);

  // Friendly 1-tap "Walk toward next stop" step for effortless testing & indoor couch demos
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
    setCameraCenter(anchor);
    setTrail([anchor]);
    setStepCount(0);
    setFollowPlayer(true);
    setDismissedPopupId(null);
    flashToast('Reset to Main Entrance');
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
      setFollowPlayer(true);
      flashToast(`Scale: ${cfg.label}`);
    },
    [flashToast],
  );

  // Enable iOS Safari / Android Chrome compass + step counter
  const handleEnableSensors = useCallback(async () => {
    const result = await requestMotionAndCompassPermission();
    if (result === 'granted') {
      stepDetectorRef.current.reset();
      compassOffsetRef.current = rawCompassRef.current;
      setSensorState('active');
      setControlMode('sensors');
      setFollowPlayer(true);
      setCameraCenter(playerPos);
      flashToast('Live compass & steps active!');
      return;
    }
    if (result === 'unsupported') {
      setSensorState('unsupported');
      setControlMode('sim');
      flashToast('Tap anywhere on map to walk');
      return;
    }
    setSensorState('denied');
    setControlMode('sim');
    flashToast('Sensors unavailable — tap map to walk');
  }, [flashToast, playerPos]);

  // Auto-activate live compass & step tracking on map mount if already permitted (or on Android Chrome)
  useEffect(() => {
    if (sensorState !== 'idle') return;
    const perm = getMotionPermissionState();
    if (perm === 'granted' || (!requiresExplicitSensorGesture() && typeof window !== 'undefined' && 'DeviceMotionEvent' in window && window.isSecureContext)) {
      stepDetectorRef.current.reset();
      compassOffsetRef.current = rawCompassRef.current;
      setSensorState('active');
      setControlMode('sensors');
    }
  }, [sensorState]);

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

  // Pointer pan + Sim tap-to-walk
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
        0.65,
        Math.min(2.8, Number((pinchRef.current.startZoom * (dist / pinchRef.current.startDist)).toFixed(2))),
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

    // Close expanded panels on bare map tap
    if (stepsExpanded) {
      setStepsExpanded(false);
      return;
    }

    if (controlMode === 'sim') {
      const pt = clientToHallMeters(e.clientX, e.clientY);
      if (!pt) return;
      const b = bearingInHall(playerPos, pt);
      setHeadingDeg(b);
      setPlayerPos(pt);
      setTrail((prev) => [...prev.slice(-59), pt]);
      setStepCount((c) => c + Math.max(1, Math.round(distMeters(playerPos, pt) / stepLengthM)));
    }
  };

  // Complete a stop/quest directly on top of the map!
  async function completeActivePopup(
    artifactId: string,
    quest?: Quest,
    isPhoto = false,
  ) {
    setBusyAction(true);
    setPuzzleError(null);
    if (isPhoto) {
      await new Promise((r) => setTimeout(r, 750));
    }
    const res = await performCheckIn({
      artifactId,
      questId: quest?.id,
      method: sensorState === 'active' ? 'gps' : 'manual',
    });
    setBusyAction(false);
    if (res) {
      flashToast(
        res.pointsAwarded > 0
          ? `Completed! +${res.pointsAwarded.toLocaleString()} pts`
          : 'Checked in!',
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
      flashToast(`Cave uncovered! +${res.pointsAwarded} pts`);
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

  // Google Maps-style corridor polylines
  const routeLegs = useMemo(() => {
    const completed: string[] = [];
    const upcoming: string[] = [];
    for (let i = 0; i < routePoints.length - 1; i++) {
      const a = routePoints[i]!;
      const b = routePoints[i + 1]!;
      const pts = buildCorridorWaypoints(a.normCenter, b.normCenter)
        .map(([nx, ny]) => `${(nx * mapWidthPx).toFixed(1)},${(ny * mapHeightPx).toFixed(1)}`)
        .join(' ');
      if (a.done && b.done) completed.push(pts);
      else upcoming.push(pts);
    }
    return { completed, upcoming };
  }, [routePoints, mapWidthPx, mapHeightPx]);

  const trailSvgPoints = trail
    .map((p) => `${(p.x * PX_PER_METER).toFixed(1)},${(p.y * PX_PER_METER).toFixed(1)}`)
    .join(' ');

  // Determine the SINGLE active bottom popup card (zero stacking!)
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

  const showReroutePill =
    !rerouteDismissed && Boolean(route?.explainer.toLowerCase().includes('busy'));

  // Accessible List View alternative (opened cleanly from Settings)
  if (viewMode === 'list') {
    return (
      <div className="flex-1 flex flex-col pb-20 px-gutter py-4 space-y-4 overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <h1 className="font-display text-title text-ink">Your stops</h1>
          <button
            type="button"
            onClick={() => setViewMode('map')}
            className="min-h-[40px] px-3.5 rounded-full bg-accent text-accent-ink text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <MapTrifold size={16} weight="regular" aria-hidden="true" />
            <span>Back to Map</span>
          </button>
        </div>

        <ol className="space-y-2">
          {routePoints.map((pt) => (
            <li key={pt.stop.id}>
              <Link
                href={`/visit/stop/${pt.artifact.id}`}
                className="flex items-center justify-between gap-3 rounded-card bg-surface border border-hairline p-3.5"
              >
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-ink truncate">
                    {pt.stop.order}. {pt.artifact.name}
                  </p>
                  <p className="text-[12px] text-ink-muted">
                    {pt.gallery?.name} · {formatShortMeters(pt.distanceM)} {pt.hint}
                  </p>
                </div>
                <span className="text-[12px] font-semibold text-gold-ink shrink-0">
                  {pt.done ? 'Visited' : 'Open'}
                </span>
              </Link>
            </li>
          ))}
        </ol>

        {allPinnedPanoramas.length > 0 && (
          <div className="space-y-2">
            <p className="text-[12px] uppercase tracking-[0.08em] text-ink-muted font-medium">
              360° Views
            </p>
            <div className="grid grid-cols-2 gap-2">
              {allPinnedPanoramas.map((pano) => (
                <button
                  key={pano.id}
                  type="button"
                  onClick={() => openPanorama(pano.id, pano.thumbPath)}
                  className="rounded-control bg-surface border border-hairline p-2.5 text-left text-[12px] font-medium text-ink truncate cursor-pointer"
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
          LAYER 0: FULL-SCREEN INTERACTIVE MUSEUM MAP CANVAS
         =================================================================== */}
      <div
        ref={viewportRef}
        className={`pdr-viewport ${tilt3D ? 'tilt-3d' : ''}`}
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
            aria-label="Live Grand Egyptian Museum interactive walking map"
          >
            {/* Clean Google Maps-Style Ground */}
            <rect
              x={0}
              y={0}
              width={mapWidthPx}
              height={mapHeightPx}
              fill="var(--gem-map-ground)"
            />

            {/* PURE GOOGLE MAPS ARCHITECTURAL SHAPES & COLOR ZONES (ZERO TEXT LABELS) */}
            <g transform={`scale(${brochureScaleX}, ${brochureScaleY})`}>
              {/* Soft Entry Plaza & Walkways */}
              <polygon
                points={GEM_SITE_PLAZA_SVG}
                fill="var(--gem-surface-alt)"
                fillOpacity={0.55}
              />

              {/* Soft Sage Gardens (shapes + tiny tree accents only, zero text) */}
              {GEM_SITE_GARDENS.map((g) => (
                <g key={g.id} pointerEvents="none">
                  <polygon
                    points={g.svgPoints}
                    fill="#95C490"
                    fillOpacity={0.34}
                    stroke="#84B57E"
                    strokeOpacity={0.35}
                    strokeWidth="0.7"
                  />
                  <circle cx={g.labelX} cy={g.labelY} r={4.5} fill="#76A870" fillOpacity={0.45} />
                  <circle cx={g.labelX - 14} cy={g.labelY + 12} r={3.5} fill="#76A870" fillOpacity={0.38} />
                  <circle cx={g.labelX + 12} cy={g.labelY - 10} r={3.2} fill="#76A870" fillOpacity={0.38} />
                </g>
              ))}

              {/* Subtle Architectural Landmark Objects (Obelisk plinth, Parking blocks — zero labels) */}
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
                    <>
                      <circle r={6} fill="var(--gem-surface-alt)" stroke="var(--gem-border)" strokeWidth="0.8" />
                      <circle r={2.4} fill="var(--gem-border-strong)" />
                    </>
                  )}
                </g>
              ))}

              {/* THE 60-POINT TRACED GEM MAIN BUILDING FOOTPRINT */}
              <polygon
                points={GEM_BUILDING_OUTLINE_SVG}
                fill="#E8D8BE"
                fillOpacity={0.92}
                stroke="#B89B72"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />

              {/* Grand Hall, Grand Staircase, Khufu's Boats Museum & 12 Color-Coded Gallery Bays (ZERO TEXT) */}
              {OFFICIAL_GEM_ZONES.filter((z) => z.kind !== 'cave').map((z) => {
                const era = ERA_META[z.era];
                const isSelected = selectedZoneId === z.id;
                const isGallery = z.kind === 'gallery';
                const isBuilding = z.kind === 'building';
                const isStaircase = z.id === 'zone-grand-staircase';

                return (
                  <g
                    key={z.id}
                    data-map-interactive={controlMode === 'sensors' ? 'true' : undefined}
                    role="button"
                    tabIndex={0}
                    aria-label={z.name}
                    onClick={(e) => {
                      if (controlMode === 'sim') return;
                      e.stopPropagation();
                      setSelectedStopArtifactId(null);
                      setSelectedZoneId((cur) => (cur === z.id ? null : z.id));
                    }}
                    style={{ cursor: controlMode === 'sim' ? 'crosshair' : 'pointer' }}
                  >
                    <polygon
                      points={z.svgPoints}
                      fill={
                        isGallery
                          ? era.color
                          : isBuilding
                            ? '#D8D2C5'
                            : '#D8C3A0'
                      }
                      fillOpacity={
                        isGallery
                          ? isSelected
                            ? 0.45
                            : 0.24
                          : isBuilding
                            ? 0.9
                            : 0.65
                      }
                      stroke={isSelected ? '#C09A3E' : isGallery ? era.color : '#A89476'}
                      strokeOpacity={isSelected ? 1 : isGallery ? 0.5 : 0.75}
                      strokeWidth={isSelected ? 2.2 : 0.9}
                      strokeLinejoin="round"
                    />

                    {/* Architectural step lines inside the Grand Staircase (visual cue, no words) */}
                    {isStaircase && (
                      <g stroke="#9B8260" strokeWidth="0.9" strokeOpacity="0.65" pointerEvents="none">
                        <line x1={z.labelX - 14} y1={z.labelY + 14} x2={z.labelX + 12} y2={z.labelY + 24} />
                        <line x1={z.labelX - 11} y1={z.labelY + 5} x2={z.labelX + 15} y2={z.labelY + 15} />
                        <line x1={z.labelX - 8} y1={z.labelY - 4} x2={z.labelX + 18} y2={z.labelY + 6} />
                        <line x1={z.labelX - 5} y1={z.labelY - 13} x2={z.labelX + 21} y2={z.labelY - 3} />
                      </g>
                    )}

                    {/* Subtle boat silhouette shape on Khufu's Boats Museum roof */}
                    {isBuilding && (
                      <path
                        d={`M${z.labelX - 16},${z.labelY - 3} C${z.labelX - 10},${z.labelY + 8} ${z.labelX + 10},${z.labelY + 8} ${z.labelX + 16},${z.labelY - 3}`}
                        fill="none"
                        stroke="#8F8474"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                        pointerEvents="none"
                      />
                    )}
                  </g>
                );
              })}

              {/* The 4 Staircase Side Rooms (Crisp Architectural Room Blocks — zero labels) */}
              {GEM_STAIR_ROOMS.map((room) => (
                <polygon
                  key={room.id}
                  points={room.svgPoints}
                  fill="#FAF6EE"
                  fillOpacity={0.95}
                  stroke="#B5A48B"
                  strokeWidth="0.9"
                  data-map-interactive={controlMode === 'sensors' ? 'true' : undefined}
                  role="button"
                  tabIndex={0}
                  aria-label={room.label}
                  onClick={(e) => {
                    if (controlMode === 'sim') return;
                    e.stopPropagation();
                    router.push(`/visit/stop/${room.artifactId}`);
                  }}
                  style={{ cursor: controlMode === 'sim' ? 'crosshair' : 'pointer' }}
                />
              ))}

              {/* The 4 Official Caves (Clean Diamond Shapes — zero text) */}
              {OFFICIAL_GEM_ZONES.filter((z) => z.kind === 'cave').map((z) => {
                const isFogged =
                  engagementConfig.showFog && !clearedSideAreas.includes(z.id);
                const isSelected = selectedZoneId === z.id;
                return (
                  <polygon
                    key={z.id}
                    points={z.svgPoints}
                    fill={isFogged ? '#2A2D34' : '#2E8B87'}
                    fillOpacity={isFogged ? 0.88 : 0.8}
                    stroke={isSelected || isFogged ? '#C09A3E' : '#FFFFFF'}
                    strokeWidth={isSelected ? 2.2 : 1.3}
                    data-map-interactive={controlMode === 'sensors' ? 'true' : undefined}
                    role="button"
                    tabIndex={0}
                    aria-label={z.name}
                    onClick={(e) => {
                      if (controlMode === 'sim') return;
                      e.stopPropagation();
                      setSelectedStopArtifactId(null);
                      setSelectedZoneId((cur) => (cur === z.id ? null : z.id));
                    }}
                    style={{ cursor: controlMode === 'sim' ? 'crosshair' : 'pointer' }}
                  />
                );
              })}
            </g>

            {/* Google Maps Route Path: Completed legs */}
            {routeLegs.completed.map((pts, i) => (
              <polyline
                key={`done-${i}`}
                points={pts}
                fill="none"
                stroke="#2E8B87"
                strokeWidth={3.5}
                strokeDasharray="6 6"
                strokeLinecap="round"
                opacity={0.75}
              />
            ))}

            {/* Google Maps Route Path: Upcoming legs */}
            {routeLegs.upcoming.map((pts, i) => (
              <g key={`up-${i}`} pointerEvents="none">
                <polyline
                  points={pts}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth={8.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={0.92}
                />
                <polyline
                  points={pts}
                  fill="none"
                  stroke="#2B6CB0"
                  strokeWidth={4.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            ))}

            {/* Dynamic Live Guide Line directly from Player Avatar to Active Next Stop */}
            {activeStopPoint && !activeStopPoint.done && (
              <line
                x1={playerPos.x * PX_PER_METER}
                y1={playerPos.y * PX_PER_METER}
                x2={activeStopPoint.pos.x * PX_PER_METER}
                y2={activeStopPoint.pos.y * PX_PER_METER}
                stroke={activeStopPoint.inRange ? '#2E8B87' : '#3B82F6'}
                strokeWidth="3.5"
                strokeDasharray="7 6"
                strokeLinecap="round"
              />
            )}

            {/* Player Breadcrumb Trail */}
            {trail.length > 1 && (
              <polyline
                points={trailSvgPoints}
                fill="none"
                stroke="#94A3B8"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.7}
              />
            )}

            {/* Artifact Markers — Unique Icon for Each Artifact */}
            {routePoints.map((pt) => {
              const cx = pt.pos.x * PX_PER_METER;
              const cy = pt.pos.y * PX_PER_METER;
              const isCurrent = activeStopPoint?.stop.id === pt.stop.id && !pt.done;
              const rPx = detectionRadiusM * PX_PER_METER;

              return (
                <g key={pt.stop.id} transform={`translate(${cx}, ${cy})`}>
                  {(isCurrent || pt.inRange) && !pt.done && (
                    <circle
                      r={rPx}
                      fill={pt.inRange ? '#2E8B87' : '#C09A3E'}
                      fillOpacity={pt.inRange ? 0.18 : 0.1}
                      stroke={pt.inRange ? '#2E8B87' : '#C09A3E'}
                      strokeWidth={pt.inRange ? 2 : 1.4}
                      strokeDasharray={pt.inRange ? undefined : '5 4'}
                      pointerEvents="none"
                    />
                  )}
                  <g
                    data-map-interactive="true"
                    role="button"
                    tabIndex={0}
                    aria-label={pt.artifact.name}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedZoneId(null);
                      setSelectedStopArtifactId(pt.artifact.id);
                      setHintOpen(false);
                      setPuzzleError(null);
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    {/* Clean circular pin badge with unique artifact icon */}
                    <circle
                      r={isCurrent ? 16 : 13.5}
                      fill={pt.done ? '#2E8B87' : isCurrent ? '#C09A3E' : '#1C3C6E'}
                      stroke="#FFFFFF"
                      strokeWidth={2.2}
                    />
                    <g transform={isCurrent ? 'scale(1.12)' : 'scale(0.95)'} pointerEvents="none">
                      <ArtifactMapIcon
                        artifactId={pt.artifact.id}
                        color={isCurrent ? '#16171B' : '#F4EDDD'}
                      />
                    </g>
                    {pt.done && (
                      <g transform="translate(10, -10)" pointerEvents="none">
                        <circle r={5} fill="#1E7A46" stroke="#FFFFFF" strokeWidth="1.4" />
                        <path
                          d="M-2.2,0.2 L-0.5,2 L2.5,-1.6"
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </g>
                    )}
                  </g>
                </g>
              );
            })}

            {/* Help Dock Facility Pins (icons only, shown when selected) */}
            {facilitiesVisible.map((f) => {
              const fx = f.point[0] * mapWidthPx;
              const fy = f.point[1] * mapHeightPx;
              const urgent = f.type === 'exit' || f.type === 'clinic';
              return (
                <g key={f.id} transform={`translate(${fx}, ${fy})`}>
                  <circle
                    r={9.5}
                    fill={urgent ? '#B4572A' : '#1C3C6E'}
                    stroke="#FFFFFF"
                    strokeWidth={1.8}
                  />
                  <circle r={3} fill="#FFFFFF" />
                </g>
              );
            })}

            {/* 360° Camera Markers */}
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
                  transform={`translate(${px - 18}, ${py + 16})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    openPanorama(pano.id, pano.thumbPath);
                  }}
                  style={{ cursor: 'pointer' }}
                >
                  <circle r={10.5} fill="#1F242D" stroke="#C09A3E" strokeWidth={1.6} />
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
                  <circle cx={0} cy={0.1} r={1.7} fill="none" stroke="#C09A3E" strokeWidth={1.2} />
                </g>
              );
            })}

            {/* Grayed-Out User Avatar + Soft Translucent Heading Fan (NO arrow) */}
            <g transform={`translate(${playerPos.x * PX_PER_METER}, ${playerPos.y * PX_PER_METER})`}>
              {/* Soft translucent heading beam (no sharp arrow tip) */}
              <g transform={`rotate(${headingDeg.toFixed(1)})`}>
                <path
                  d="M 0 0 L -24 -52 A 56 56 0 0 1 24 -52 Z"
                  fill="#64748B"
                  fillOpacity="0.22"
                />
              </g>
              {/* Soft proximity pulse ring */}
              <circle
                r={22}
                fill="none"
                stroke="#94A3B8"
                strokeWidth="1.5"
                className="pdr-radar-svg"
              />
              {/* Muted Grayed-Out Avatar Disc with Human Silhouette */}
              <circle r={14} fill="#7B828E" stroke="#FFFFFF" strokeWidth="2.8" />
              <circle cx={0} cy={-3.4} r={4.2} fill="#E5E7EB" />
              <path
                d="M-7.5,8.2 C-6.8,3.2 6.8,3.2 7.5,8.2"
                fill="#E5E7EB"
              />
            </g>
          </svg>
        </div>
      </div>

      {/* ===================================================================
          LAYER 1: SLIM TOP FLOATING HEADER (Centered inside full-screen map)
         =================================================================== */}
      <div className="absolute top-2.5 left-1/2 -translate-x-1/2 z-20 w-full max-w-[430px] px-3 space-y-2 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          {/* Google Maps-Style Compact Next Stop Pill */}
          <button
            type="button"
            onClick={() => setStepsExpanded((v) => !v)}
            className="flex-1 min-w-0 h-12 px-3 rounded-2xl bg-accent/95 backdrop-blur-md text-accent-ink border border-gold/50 shadow-soft flex items-center gap-2.5 text-left cursor-pointer"
          >
            <span className="w-7 h-7 rounded-full bg-black/15 flex items-center justify-center shrink-0">
              <ManeuverGlyph maneuver={legDirections?.steps[0]?.maneuver ?? 'straight'} size={16} />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold leading-tight truncate">
                {allStopsDone
                  ? 'All stops complete!'
                  : activeStopPoint
                    ? activeStopPoint.artifact.name
                    : 'Explore GEM'}
              </p>
              <p className="text-[11px] opacity-85 truncate">
                {allStopsDone
                  ? 'Tap Wrapped to see your recap'
                  : activeStopPoint
                    ? `${formatShortMeters(activeStopPoint.distanceM)} ${activeStopPoint.hint} · ${remainingStats.remainingMinutes}m left`
                    : 'Tap any hall'}
              </p>
            </div>
            {stepsExpanded ? (
              <CaretUp size={15} weight="bold" className="shrink-0 opacity-80" aria-hidden="true" />
            ) : (
              <CaretDown size={15} weight="bold" className="shrink-0 opacity-80" aria-hidden="true" />
            )}
          </button>

          {/* Compact Circular Action Buttons: QR, Ask AI, Avatar */}
          <Link
            href="/visit/scan"
            aria-label="Scan QR"
            className="w-11 h-11 rounded-full bg-bg/95 backdrop-blur-md border border-hairline-strong text-ink shadow-soft flex items-center justify-center shrink-0"
          >
            <QrCode size={19} weight="regular" aria-hidden="true" />
          </Link>

          <Link
            href="/visit/ask"
            aria-label="Ask AI to adjust route"
            className="w-11 h-11 rounded-full bg-bg/95 backdrop-blur-md border border-hairline-strong text-ink shadow-soft flex items-center justify-center shrink-0"
          >
            <ChatCircleText size={19} weight="regular" aria-hidden="true" />
          </Link>

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            aria-label="Open profile and rewards"
            className="relative w-11 h-11 rounded-full bg-bg/95 backdrop-blur-md border border-gold text-ink shadow-soft flex items-center justify-center shrink-0 cursor-pointer"
          >
            {engagementConfig.showAvatarHeader ? (
              <AvatarEmblem avatar={visitor?.avatar} size={38} />
            ) : (
              <UserCircle size={22} weight="regular" aria-hidden="true" />
            )}
            {engagementConfig.showPointsHeader && (
              <span className="absolute -bottom-1.5 px-1.5 py-0.5 rounded-full bg-granite text-gold text-[9px] font-bold leading-none border border-gold/60">
                {(visitor?.points ?? 0) >= 1000
                  ? `${((visitor?.points ?? 0) / 1000).toFixed(1)}k`
                  : visitor?.points ?? 0}
              </span>
            )}
          </button>
        </div>

        {/* Expandable Turn-by-Turn Dropdown (only when user taps top pill) */}
        {stepsExpanded && legDirections && (
          <div className="pointer-events-auto rounded-2xl bg-bg/95 backdrop-blur-md border border-hairline-strong shadow-sheet p-3 space-y-2 animate-sheet-in">
            <ol className="space-y-1.5">
              {legDirections.steps.map((s, idx) => (
                <li key={s.id} className="flex items-start gap-2.5 text-[12px] text-ink">
                  <span className="w-5 h-5 rounded-full bg-surface border border-hairline flex items-center justify-center shrink-0 mt-0.5 font-semibold text-[11px]">
                    {idx + 1}
                  </span>
                  <span className="leading-snug">{s.instruction}</span>
                </li>
              ))}
            </ol>
            <div className="pt-2 border-t border-hairline flex items-center justify-between text-[12px]">
              <Link href="/route" className="font-semibold text-ink underline underline-offset-4">
                Full route details
              </Link>
              <Link href="/route/detail" className="text-ink-muted hover:text-ink">
                Change stops
              </Link>
            </div>
          </div>
        )}

        {/* Slim Crowd Reroute Notice (only when congestion triggered) */}
        {showReroutePill && (
          <div className="pointer-events-auto flex items-center justify-between gap-2 px-3 py-1.5 rounded-full bg-surface/95 backdrop-blur-md border border-warn text-[11px] text-ink shadow-soft">
            <span className="truncate">{route?.explainer}</span>
            <button
              type="button"
              onClick={() => setRerouteDismissed(true)}
              aria-label="Dismiss crowd notice"
              className="shrink-0 text-ink-muted cursor-pointer"
            >
              <X size={14} weight="bold" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Transient Toast */}
        {toast && (
          <div className="flex justify-center">
            <div className="px-3.5 py-1.5 rounded-full bg-granite/90 text-bone border border-gold text-[12px] font-medium shadow-soft">
              {toast}
            </div>
          </div>
        )}

        {/* Slim Level-Up Pill */}
        {levelUpBanner && (
          <div className="pointer-events-auto flex items-center justify-between gap-2 px-3.5 py-2 rounded-full bg-granite text-bone border border-gold text-[12px] shadow-soft animate-sheet-in">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Sparkle size={14} weight="fill" className="text-gold" aria-hidden="true" />
              <span>Level up! New rewards unlocked in Profile.</span>
            </span>
            <button type="button" onClick={dismissLevelUp} aria-label="Dismiss" className="cursor-pointer">
              <X size={14} weight="bold" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* ===================================================================
          LAYER 2: RIGHT-EDGE MINIMAL FLOATING CONTROLS (4 Clean Circles)
         =================================================================== */}
      <div className="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex flex-col gap-2">
        <button
          type="button"
          onClick={sensorState === 'active' ? () => setFollowPlayer(true) : handleEnableSensors}
          aria-label="Enable live phone compass and step counter"
          title={sensorState === 'active' ? 'Live walking active' : 'Enable compass & steps'}
          className={`w-10 h-10 rounded-full shadow-soft border flex items-center justify-center cursor-pointer transition-colors ${
            sensorState === 'active' && controlMode === 'sensors'
              ? 'bg-faience text-bone border-bone'
              : 'bg-bg/95 backdrop-blur-md text-ink border-hairline-strong'
          }`}
        >
          <Compass size={19} weight={sensorState === 'active' ? 'fill' : 'regular'} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => {
            setFollowPlayer(true);
            setCameraCenter(playerPos);
          }}
          aria-label="Center on my avatar"
          className={`w-10 h-10 rounded-full shadow-soft border flex items-center justify-center cursor-pointer ${
            followPlayer
              ? 'bg-accent text-accent-ink border-gold'
              : 'bg-bg/95 backdrop-blur-md text-ink border-hairline-strong'
          }`}
        >
          <CrosshairSimple size={18} weight="regular" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setTilt3D((v) => !v)}
          aria-label="Toggle 3D tilt"
          className={`w-10 h-10 rounded-full shadow-soft border flex items-center justify-center cursor-pointer ${
            tilt3D
              ? 'bg-accent text-accent-ink border-gold'
              : 'bg-bg/95 backdrop-blur-md text-ink border-hairline-strong'
          }`}
        >
          <Cube size={18} weight="regular" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          aria-label="Map tools and walk settings"
          className="w-10 h-10 rounded-full bg-bg/95 backdrop-blur-md text-ink border border-hairline-strong shadow-soft flex items-center justify-center cursor-pointer"
        >
          <SlidersHorizontal size={18} weight="regular" aria-hidden="true" />
        </button>
      </div>

      {/* ===================================================================
          LAYER 3: BOTTOM FLOATING POP-UP (Centered inside full-screen map)
         =================================================================== */}
      <div className="absolute bottom-[64px] left-1/2 -translate-x-1/2 z-20 w-full max-w-[430px] px-3 space-y-2 pointer-events-none">
        {/* Compact Bonus Offer Pill (after Stop 1 — non-blocking!) */}
        {shouldShowOfferCard && !activePopupStop && !activePopupCave && !selectedZone && (
          <div className="pointer-events-auto flex items-center justify-between gap-2 px-3.5 py-2 rounded-full bg-surface/95 backdrop-blur-md border border-gold shadow-soft animate-sheet-in">
            <button
              type="button"
              onClick={() => router.push('/profile/quiz')}
              className="flex items-center gap-2 text-[12px] font-semibold text-ink cursor-pointer truncate"
            >
              <Sparkle size={15} weight="fill" className="text-gold-ink shrink-0" aria-hidden="true" />
              <span className="truncate">Bonus: Earn +10,000 pts in Profile</span>
              <ArrowRight size={13} weight="bold" className="shrink-0" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={dismissOfferCard}
              aria-label="Dismiss bonus"
              className="text-ink-muted shrink-0 cursor-pointer"
            >
              <X size={14} weight="bold" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* POP-UP A: Pokemon GO Proximity / Tapped Stop & Quest Card */}
        {activePopupStop ? (
          <section
            aria-live="polite"
            className="pointer-events-auto rounded-2xl bg-bg/95 backdrop-blur-md border border-gold p-3.5 shadow-sheet space-y-3 animate-sheet-in"
          >
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-xl overflow-hidden bg-surface-alt shrink-0 border border-hairline">
                <img
                  src={activePopupStop.artifact.photoUrl}
                  alt={activePopupStop.artifact.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em]">
                  <span className={activePopupStop.inRange ? 'text-faience' : 'text-gold-ink'}>
                    {activePopupStop.done
                      ? 'Visited'
                      : activePopupStop.inRange
                        ? `Nearby · ${formatShortMeters(activePopupStop.distanceM)}`
                        : `Stop ${activePopupStop.stop.order} · ${formatShortMeters(activePopupStop.distanceM)}`}
                  </span>
                  {engagementConfig.showQuestLayer && activePopupStop.quest && !activePopupStop.done && (
                    <span className="text-gold-ink">· +{activePopupStop.quest.points} pts</span>
                  )}
                </div>
                <h2 className="font-display text-[17px] leading-snug text-ink truncate">
                  {activePopupStop.artifact.name}
                </h2>
                <p className="text-[12px] text-ink-muted line-clamp-1">
                  {engagementConfig.showQuestLayer && activePopupStop.quest
                    ? activePopupStop.quest.objective
                    : activePopupStop.artifact.shortNote}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedStopArtifactId(null);
                  setDismissedPopupId(activePopupStop.artifact.id);
                }}
                aria-label="Close"
                className="w-8 h-8 rounded-full bg-surface text-ink flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X size={15} weight="bold" aria-hidden="true" />
              </button>
            </div>

            {/* Interactive In-Map Quest Actions */}
            {!activePopupStop.done ? (
              <div className="space-y-2">
                {engagementConfig.showQuestLayer &&
                activePopupStop.quest?.type === 'puzzle' &&
                activePopupStop.quest.puzzle ? (
                  <div className="space-y-2">
                    <p className="text-[13px] font-medium text-ink">
                      {activePopupStop.quest.puzzle.question}
                    </p>
                    <div className="grid grid-cols-1 gap-1.5">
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
                              setPuzzleError('Try another choice — or tap Hint.');
                            }
                          }}
                          className="min-h-[38px] px-3 rounded-control bg-surface border border-hairline-strong text-left text-[13px] font-medium text-ink hover:border-gold cursor-pointer"
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                    {puzzleError && <p className="text-[12px] text-warn">{puzzleError}</p>}
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    {activePopupStop.quest?.type === 'photo' ? (
                      <>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() =>
                            void completeActivePopup(
                              activePopupStop.artifact.id,
                              activePopupStop.quest,
                              true,
                            )
                          }
                          className="flex-1 min-h-[42px] px-3.5 rounded-control bg-accent text-accent-ink text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Camera size={16} weight="regular" aria-hidden="true" />
                          <span>
                            {busyAction
                              ? 'Checking...'
                              : `Snap photo (+${activePopupStop.quest.points})`}
                          </span>
                        </button>
                        <label
                          title="Use phone camera"
                          className="min-h-[42px] px-3 rounded-control bg-surface border border-hairline-strong text-[12px] font-medium text-ink inline-flex items-center cursor-pointer"
                        >
                          <span>Cam</span>
                          <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="sr-only"
                            onChange={() =>
                              void completeActivePopup(
                                activePopupStop.artifact.id,
                                activePopupStop.quest,
                                true,
                              )
                            }
                          />
                        </label>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          void completeActivePopup(
                            activePopupStop.artifact.id,
                            activePopupStop.quest,
                          )
                        }
                        className="flex-1 min-h-[42px] px-3.5 rounded-control bg-accent text-accent-ink text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Check size={16} weight="bold" aria-hidden="true" />
                        <span>
                          {busyAction
                            ? 'Saving...'
                            : engagementConfig.showQuestLayer && activePopupStop.quest
                              ? `Complete (+${activePopupStop.quest.points} pts)`
                              : 'Check in here'}
                        </span>
                      </button>
                    )}

                    <Link
                      href={`/visit/stop/${activePopupStop.artifact.id}`}
                      className="min-h-[42px] px-3 rounded-control bg-surface border border-hairline-strong text-[12px] font-medium text-ink inline-flex items-center"
                    >
                      Story
                    </Link>
                  </div>
                )}

                {activePopupStop.quest && (
                  <div className="flex items-center justify-between text-[12px] pt-0.5">
                    <button
                      type="button"
                      onClick={() => setHintOpen((v) => !v)}
                      className="inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <Lightbulb size={13} weight="regular" aria-hidden="true" />
                      <span>{hintOpen ? 'Hide hint' : 'Hint'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlayerPos(activePopupStop.pos);
                        setCameraCenter(activePopupStop.pos);
                        flashToast(`Anchored at ${activePopupStop.artifact.name}`);
                      }}
                      className="inline-flex items-center gap-1 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      <MapPin size={13} weight="regular" aria-hidden="true" />
                      <span>I’m here</span>
                    </button>
                  </div>
                )}

                {hintOpen && activePopupStop.quest && (
                  <p className="text-[12px] text-ink-muted bg-surface rounded-lg px-2.5 py-1.5 border border-hairline">
                    {activePopupStop.quest.hint}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-faience">
                  <CheckCircle size={17} weight="fill" aria-hidden="true" />
                  <span>Already discovered</span>
                </span>
                <Link
                  href={`/visit/stop/${activePopupStop.artifact.id}`}
                  className="min-h-[38px] px-3 rounded-control bg-surface border border-hairline-strong text-[12px] font-medium text-ink inline-flex items-center"
                >
                  Read story
                </Link>
              </div>
            )}
          </section>
        ) : activePopupCave ? (
          /* POP-UP B: Fogged Cave Discovery Pop-Up */
          <section
            aria-live="polite"
            className="pointer-events-auto rounded-2xl bg-bg/95 backdrop-blur-md border border-gold p-3.5 shadow-sheet space-y-2.5 animate-sheet-in"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] uppercase tracking-[0.08em] text-gold-ink font-semibold">
                  Hidden Cave · {formatShortMeters(activePopupCave.distanceM)}
                </p>
                <h2 className="font-display text-[17px] text-ink">
                  {activePopupCave.area.name}
                </h2>
                <p className="text-[12px] text-ink-muted line-clamp-2 mt-0.5">
                  {activePopupCave.area.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedZoneId(null);
                  setDismissedPopupId(activePopupCave.area.id);
                }}
                aria-label="Close"
                className="w-8 h-8 rounded-full bg-surface text-ink flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X size={15} weight="bold" aria-hidden="true" />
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
                className="w-full min-h-[42px] rounded-control bg-accent text-accent-ink text-[13px] font-semibold cursor-pointer"
              >
                {busyAction
                  ? 'Uncovering...'
                  : `Explore & clear fog (+${activePopupCave.area.points} pts)`}
              </button>
            ) : (
              <Link
                href={`/visit/stop/${activePopupCave.area.artifactId}`}
                className="w-full min-h-[42px] rounded-control bg-surface border border-hairline-strong text-ink text-[13px] font-medium flex items-center justify-center"
              >
                Read alcove story
              </Link>
            )}
          </section>
        ) : selectedZone && selectedZone.kind !== 'cave' ? (
          /* POP-UP C: Compact Tapped Gallery Inspector */
          <section
            aria-live="polite"
            className="pointer-events-auto rounded-2xl bg-bg/95 backdrop-blur-md border border-hairline-strong p-3.5 shadow-sheet space-y-2 animate-sheet-in"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] text-ink-muted font-medium">
                  {ERA_META[selectedZone.era].years} · Crowd:{' '}
                  <strong className="text-ink">
                    {getCrowdBand(crowd?.galleries[selectedZone.galleryId]?.occupancy).label}
                  </strong>
                </p>
                <h2 className="font-display text-[17px] text-ink truncate">
                  {selectedZone.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedZoneId(null)}
                aria-label="Close"
                className="w-8 h-8 rounded-full bg-surface text-ink flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X size={15} weight="bold" aria-hidden="true" />
              </button>
            </div>
            <p className="text-[12px] text-ink-muted line-clamp-1">{selectedZone.highlights}</p>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              {selectedZone.hasAccessibleWc && (
                <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted">
                  <Wheelchair size={13} weight="regular" aria-hidden="true" />
                  Step-free
                </span>
              )}
              <Link
                href={`/visit/stop/${selectedZone.artifactId}`}
                className="min-h-[36px] px-3.5 rounded-control bg-accent text-accent-ink text-[12px] font-semibold inline-flex items-center gap-1 ml-auto"
              >
                <span>Open</span>
                <ArrowRight size={13} weight="bold" aria-hidden="true" />
              </Link>
            </div>
          </section>
        ) : allStopsDone ? (
          /* POP-UP D: Route Complete -> GEM Wrapped */
          <div className="pointer-events-auto rounded-2xl bg-bg/95 backdrop-blur-md border border-gold p-3.5 shadow-sheet flex items-center justify-between gap-3">
            <div>
              <p className="font-display text-[16px] text-ink">Journey complete!</p>
              <p className="text-[12px] text-ink-muted">Your GEM Wrapped & vouchers are ready.</p>
            </div>
            <Link
              href="/wrapped"
              className="min-h-[40px] px-4 rounded-control bg-accent text-accent-ink text-[13px] font-semibold inline-flex items-center shrink-0"
            >
              Wrapped
            </Link>
          </div>
        ) : (
          /* DEFAULT RESTING STATE: Slim, Friendly 1-Row Walking Bar (80%+ pure map!) */
          <div className="pointer-events-auto space-y-1.5">
            {controlMode === 'sensors' && sensorState === 'idle' && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={handleEnableSensors}
                  className="h-8 px-3.5 rounded-full bg-granite/90 text-bone border border-gold/80 text-[12px] font-medium inline-flex items-center gap-1.5 shadow-soft cursor-pointer"
                >
                  <Compass size={14} weight="regular" className="text-gold" aria-hidden="true" />
                  <span>Tap to enable live compass &amp; steps</span>
                </button>
              </div>
            )}

            {activeStopPoint && (
              <div className="rounded-2xl bg-bg/95 backdrop-blur-md border border-hairline-strong px-3 py-2 shadow-sheet flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={stepTowardActiveStop}
                  title="Walk one step toward your next stop"
                  className="h-10 px-3 rounded-xl bg-surface border border-hairline-strong text-ink text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer active:scale-95 transition-transform"
                >
                  <Footprints size={15} weight="regular" aria-hidden="true" />
                  <span>Step</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedStopArtifactId(activeStopPoint.artifact.id)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                >
                  <p className="text-[13px] font-semibold text-ink truncate">
                    {activeStopPoint.stop.order}. {activeStopPoint.artifact.name}
                  </p>
                  <p className="text-[11px] text-ink-muted truncate">
                    {formatShortMeters(activeStopPoint.distanceM)} ·{' '}
                    {controlMode === 'sim' ? 'Tap map to walk' : activeStopPoint.hint}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedStopArtifactId(activeStopPoint.artifact.id)}
                  className="h-10 px-3.5 rounded-xl bg-accent text-accent-ink text-[12px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <span>{engagementConfig.showQuestLayer ? 'Quest' : 'Open'}</span>
                  <ArrowRight size={13} weight="bold" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ===================================================================
          LAYER 4: CLEAN MAP TOOLS & CALIBRATION SHEET (Tucked Away!)
         =================================================================== */}
      {settingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-granite/45 flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Map and walking controls"
        >
          <div className="w-full max-w-[430px] rounded-t-card bg-bg border-t border-hairline p-5 space-y-4 shadow-sheet animate-sheet-in max-h-[82dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-subhead text-ink">Map &amp; walking</h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Close"
                className="w-10 h-10 flex items-center justify-center text-ink cursor-pointer"
              >
                <X size={20} weight="regular" aria-hidden="true" />
              </button>
            </div>

            {/* Walk vs Sim Toggle */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setControlMode('sensors');
                  if (sensorState !== 'active') void handleEnableSensors();
                }}
                className={`min-h-[44px] rounded-control border text-[13px] font-medium cursor-pointer ${
                  controlMode === 'sensors'
                    ? 'bg-accent text-accent-ink border-accent'
                    : 'bg-surface text-ink border-hairline'
                }`}
              >
                Real Walk (Sensors)
              </button>
              <button
                type="button"
                onClick={() => {
                  setControlMode('sim');
                  flashToast('Sim mode: tap anywhere on map');
                }}
                className={`min-h-[44px] rounded-control border text-[13px] font-medium cursor-pointer ${
                  controlMode === 'sim'
                    ? 'bg-accent text-accent-ink border-accent'
                    : 'bg-surface text-ink border-hairline'
                }`}
              >
                Tap-to-Walk (Sim)
              </button>
            </div>

            {/* Room Scale */}
            <div className="grid grid-cols-2 gap-2">
              {(['compact', 'hall'] as RoomScalePreset[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleScaleChange(key)}
                  className={`min-h-[40px] px-2 rounded-control border text-[12px] font-medium cursor-pointer ${
                    scalePreset === key
                      ? 'bg-surface border-gold text-ink'
                      : 'bg-surface/60 border-hairline text-ink-muted'
                  }`}
                >
                  {ROOM_SCALE_CONFIG[key].label}
                </button>
              ))}
            </div>

            {/* Zoom + Reset Anchor */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setZoomScale((z) => Math.max(0.65, Number((z - 0.25).toFixed(2))))}
                className="min-h-[42px] rounded-control bg-surface border border-hairline text-ink flex items-center justify-center gap-1 text-[13px] cursor-pointer"
              >
                <Minus size={15} weight="bold" aria-hidden="true" />
                <span>Zoom</span>
              </button>
              <button
                type="button"
                onClick={() => setZoomScale((z) => Math.min(2.8, Number((z + 0.25).toFixed(2))))}
                className="min-h-[42px] rounded-control bg-surface border border-hairline text-ink flex items-center justify-center gap-1 text-[13px] cursor-pointer"
              >
                <Plus size={15} weight="bold" aria-hidden="true" />
                <span>Zoom</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  handleResetToStartAnchor();
                  setSettingsOpen(false);
                }}
                className="min-h-[42px] rounded-control bg-surface border border-hairline text-ink flex items-center justify-center gap-1 text-[13px] cursor-pointer"
              >
                <Anchor size={15} weight="regular" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>

            {/* Compact Calibration Sliders */}
            <div className="space-y-3 pt-1">
              <label className="pdr-slider-row text-[12px] text-ink">
                <span>
                  Step length: <strong>{stepLengthM.toFixed(2)}m</strong>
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

              <label className="pdr-slider-row text-[12px] text-ink">
                <span>
                  Popup trigger radius: <strong>{detectionRadiusM.toFixed(1)}m</strong>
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

              <label className="pdr-slider-row text-[12px] text-ink">
                <span>
                  Step sensitivity: <strong>{stepThreshold.toFixed(2)}</strong>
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
            </div>

            {/* Quick links: Accessible List View + Pitch Demo Controls */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-hairline">
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  setViewMode('list');
                }}
                className="min-h-[42px] rounded-control bg-surface border border-hairline text-[13px] font-medium text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <List size={16} weight="regular" aria-hidden="true" />
                <span>List view</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(false);
                  window.dispatchEvent(new Event('gem:open-demo'));
                }}
                className="min-h-[42px] rounded-control bg-surface border border-hairline text-[13px] font-medium text-ink inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal size={16} weight="regular" aria-hidden="true" />
                <span>Demo panel</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ProfileSheet open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  );
}
