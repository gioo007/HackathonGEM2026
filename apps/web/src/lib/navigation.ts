import {
  FLOOR_META,
  GALLERY_POLYGONS,
  OFFICIAL_GEM_ZONES,
  WING_META,
} from '@/data/floorplan';
import { SEED_ARTIFACTS, SEED_GALLERIES } from '@/data/seed';
import { computeWalkLeg, toSharedGalleryId } from '@/lib/seedGraph';
import type { Floor, Route, Stop } from '@/lib/types';

export type ManeuverType =
  | 'straight'
  | 'left'
  | 'right'
  | 'lift-up'
  | 'lift-down'
  | 'arrive';

export interface NavStep {
  id: string;
  maneuver: ManeuverType;
  instruction: string;
  detail: string;
  distanceMetres: number;
  walkMinutes: number;
  floor: Floor;
  stepFreeVerified: boolean;
}

export interface LegDirections {
  fromFloor: Floor;
  toFloor: Floor;
  fromPoint: [number, number];
  toPoint: [number, number];
  corridorPath: Array<[number, number]>;
  totalMetres: number;
  walkMinutes: number;
  stepFreeVerified: boolean;
  steps: NavStep[];
  targetArtifactName: string;
  targetGalleryName: string;
}

/**
 * Corridor waypoints following the GEM fan layout between two normalized points.
 */
export function buildCorridorWaypoints(
  from: [number, number],
  to: [number, number],
): Array<[number, number]> {
  const dx = Math.abs(to[0] - from[0]);
  const dy = Math.abs(to[1] - from[1]);
  if (dx < 0.1 || dy < 0.1) {
    return [from, to];
  }
  const midX = Number(((from[0] + to[0]) / 2 + (to[1] < from[1] ? -0.04 : 0.04)).toFixed(4));
  const midY = Number(((from[1] + to[1]) / 2).toFixed(4));
  return [from, [midX, midY], to];
}

/**
 * Turn-by-turn leg directions backed by the single seed-graph metre & walk-minute source.
 */
export function getLegDirections(params: {
  route: Route | null;
  checkedInArtifacts: string[];
  activeStop?: Stop | null;
}): LegDirections | null {
  const { route, checkedInArtifacts } = params;
  if (!route || route.stops.length === 0) return null;

  const targetStop =
    params.activeStop ??
    route.stops.find((s) => !checkedInArtifacts.includes(s.artifactId)) ??
    route.stops[route.stops.length - 1]!;

  const targetIdx = route.stops.findIndex((s) => s.id === targetStop.id);
  const prevStop = targetIdx > 0 ? route.stops[targetIdx - 1]! : null;

  const targetArt = SEED_ARTIFACTS.find((a) => a.id === targetStop.artifactId);
  const targetGal = SEED_GALLERIES.find((g) => g.id === targetStop.galleryId);
  const targetZone = OFFICIAL_GEM_ZONES.find(
    (z) => z.galleryId === targetStop.galleryId && z.kind !== 'cave',
  );
  const targetGeo = GALLERY_POLYGONS[targetStop.galleryId];
  if (!targetGeo) return null;

  const toFloor = targetGeo.floor;
  const toPoint = targetGeo.center;

  const fromGeo = prevStop ? GALLERY_POLYGONS[prevStop.galleryId] : null;
  const fromZone = prevStop
    ? OFFICIAL_GEM_ZONES.find((z) => z.galleryId === prevStop.galleryId && z.kind !== 'cave')
    : null;
  const fromFloor: Floor = fromGeo ? fromGeo.floor : 0;
  const fromPoint: [number, number] = fromGeo
    ? fromGeo.center
    : FLOOR_META[0].landmarks[0]!.point;

  // Single source of metres & walk minutes: the seed graph
  const fromShared = prevStop
    ? prevStop.sharedGalleryId ?? toSharedGalleryId(prevStop.galleryId, prevStop.artifactId)
    : 'grand-hall';
  const toShared =
    targetStop.sharedGalleryId ?? toSharedGalleryId(targetStop.galleryId, targetStop.artifactId);
  const computedLeg = computeWalkLeg(fromShared, toShared, Boolean(route.accessibleOnly));

  const totalMetres = targetStop.walkDistanceM ?? computedLeg.distanceM;
  const walkMinutes = targetStop.walkingMinutesFromPrevious ?? computedLeg.walkMinutes;
  const stepFreeVerified = targetStop.stepFreeVerified ?? computedLeg.stepFreeVerified;
  const floorTransfer = targetStop.floorTransfer ?? computedLeg.floorTransfer;
  const corridorPath = buildCorridorWaypoints(fromPoint, toPoint);

  const steps: NavStep[] = [];
  const targetWingLabel = targetZone ? WING_META[targetZone.wing] : 'Main Galleries';
  const targetShortName = targetZone?.name ?? targetGal?.name ?? 'Next Gallery';

  if (!prevStop) {
    steps.push({
      id: 'step-entry',
      maneuver: 'straight',
      instruction: `Start in the Grand Hall Atrium`,
      detail: 'Step past ticket control toward the Colossal Statue of Ramses II.',
      distanceMetres: totalMetres,
      walkMinutes,
      floor: toFloor,
      stepFreeVerified,
    });
  } else if (floorTransfer) {
    const goingUp = floorTransfer.toFloor > floorTransfer.fromFloor;
    const modeLabel = floorTransfer.type === 'lift' ? 'Panoramic Lift' : 'Stairs';

    steps.push({
      id: 'step-to-spine',
      maneuver: goingUp ? 'lift-up' : 'lift-down',
      instruction: goingUp
        ? `Take ${modeLabel} up to Floor ${floorTransfer.toFloor} (${floorTransfer.minutes} min)`
        : `Take ${modeLabel} down to Floor ${floorTransfer.toFloor === 0 ? 'Ground' : floorTransfer.toFloor} (${floorTransfer.minutes} min)`,
      detail:
        floorTransfer.type === 'lift'
          ? 'Step-free lift transfer (2 min per floor).'
          : 'Stairs transfer (1 min per floor).',
      distanceMetres: 0,
      walkMinutes: floorTransfer.minutes,
      floor: toFloor,
      stepFreeVerified: floorTransfer.type === 'lift',
    });

    const turnDir: ManeuverType =
      toPoint[0] > fromPoint[0] + 0.08
        ? 'right'
        : toPoint[0] < fromPoint[0] - 0.08
          ? 'left'
          : 'straight';

    steps.push({
      id: 'step-wing-entry',
      maneuver: turnDir,
      instruction: `Walk ${totalMetres} m into ${targetShortName}`,
      detail: `${targetWingLabel} Wing${stepFreeVerified ? ' · Step-free corridor' : ''}`,
      distanceMetres: totalMetres,
      walkMinutes: Math.max(1, walkMinutes - floorTransfer.minutes),
      floor: toFloor,
      stepFreeVerified,
    });
  } else {
    const switchingWings = fromZone && targetZone && fromZone.wing !== targetZone.wing;
    const turnDir: ManeuverType =
      toPoint[0] > fromPoint[0] + 0.08
        ? 'right'
        : toPoint[0] < fromPoint[0] - 0.08
          ? 'left'
          : 'straight';

    steps.push({
      id: 'step-same-level',
      maneuver: turnDir,
      instruction: switchingWings
        ? `Walk ${totalMetres} m into ${targetWingLabel} Wing (${targetShortName})`
        : `Walk ${totalMetres} m along ${targetWingLabel} Wing to ${targetShortName}`,
      detail: stepFreeVerified ? 'Verified step-free corridor.' : 'Standard gallery corridor.',
      distanceMetres: totalMetres,
      walkMinutes,
      floor: toFloor,
      stepFreeVerified,
    });
  }

  steps.push({
    id: 'step-arrive',
    maneuver: 'arrive',
    instruction: `Arrive at ${targetArt?.name ?? 'your stop'}`,
    detail: `Suggested look time: ${targetStop.minutes} min`,
    distanceMetres: 0,
    walkMinutes: 0,
    floor: toFloor,
    stepFreeVerified,
  });

  return {
    fromFloor,
    toFloor,
    fromPoint,
    toPoint,
    corridorPath,
    totalMetres,
    walkMinutes,
    stepFreeVerified,
    steps,
    targetArtifactName: targetArt?.name ?? targetStop.artifactId,
    targetGalleryName: targetShortName,
  };
}

export function getRemainingRouteStats(route: Route | null, checkedInArtifacts: string[]) {
  if (!route) {
    return {
      remainingMinutes: 0,
      remainingWalkMinutes: 0,
      remainingLookMinutes: 0,
      remainingMetres: 0,
      stopsLeft: 0,
      finishTime: '',
    };
  }
  const remaining = route.stops.filter((s) => !checkedInArtifacts.includes(s.artifactId));
  const remainingWalkMinutes = remaining.reduce((sum, s) => sum + s.walkingMinutesFromPrevious, 0);
  const remainingLookMinutes = remaining.reduce((sum, s) => sum + s.minutes, 0);
  const remainingMinutes = remainingWalkMinutes + remainingLookMinutes;
  const remainingMetres = remaining.reduce((sum, s) => sum + (s.walkDistanceM ?? 0), 0);
  const lastStop = remaining[remaining.length - 1] ?? route.stops[route.stops.length - 1];
  return {
    remainingMinutes,
    remainingWalkMinutes,
    remainingLookMinutes,
    remainingMetres,
    stopsLeft: remaining.length,
    finishTime: lastStop?.startTime ?? '',
  };
}
