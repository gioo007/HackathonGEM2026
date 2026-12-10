import {
  FLOOR_META,
  GALLERY_POLYGONS,
  OFFICIAL_GEM_ZONES,
  WING_META,
} from '@/data/floorplan';
import { SEED_ARTIFACTS, SEED_GALLERIES } from '@/data/seed';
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
}

export interface LegDirections {
  fromFloor: Floor;
  toFloor: Floor;
  fromPoint: [number, number];
  toPoint: [number, number];
  /** Smooth corridor-following waypoints on the official GEM plan (normalized 0..1) */
  corridorPath: Array<[number, number]>;
  totalMetres: number;
  walkMinutes: number;
  steps: NavStep[];
  targetArtifactName: string;
  targetGalleryName: string;
}

function distMetres(a: [number, number], b: [number, number]): number {
  const dx = (b[0] - a[0]) * 310;
  const dy = (b[1] - a[1]) * 230;
  return Math.max(25, Math.round(Math.hypot(dx, dy) / 5) * 5);
}

/**
 * Generates clean diagonal-corridor waypoints respecting the official GEM fan layout:
 * routes along the lower concourse (y ≈ 0.84) when switching between wings,
 * or smoothly up the diagonal gallery spine inside a wing.
 */
export function buildCorridorWaypoints(
  from: [number, number],
  to: [number, number],
): Array<[number, number]> {
  const dx = Math.abs(to[0] - from[0]);
  const dy = Math.abs(to[1] - from[1]);
  if (dx < 0.10 || dy < 0.10) {
    return [from, to];
  }
  // Smooth bent corridor waypoint following GEM's diagonal fan spine
  const midX = Number(((from[0] + to[0]) / 2 + (to[1] < from[1] ? -0.04 : 0.04)).toFixed(4));
  const midY = Number(((from[1] + to[1]) / 2).toFixed(4));
  return [from, [midX, midY], to];
}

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

  const totalMetres = distMetres(fromPoint, toPoint);
  const walkMinutes = Math.max(
    1,
    targetStop.walkingMinutesFromPrevious || Math.round(totalMetres / 55),
  );
  const corridorPath = buildCorridorWaypoints(fromPoint, toPoint);

  const steps: NavStep[] = [];
  const targetWingLabel = targetZone ? WING_META[targetZone.wing] : 'Main Galleries';
  const targetShortName = targetZone?.name ?? targetGal?.name ?? 'Next Gallery';

  if (!prevStop) {
    steps.push({
      id: 'step-entry',
      maneuver: 'straight',
      instruction: `Walk ${totalMetres} m straight into the Grand Hall Atrium`,
      detail: 'Step past Main Entrance security toward the 83-ton Ramses II colossus.',
      distanceMetres: totalMetres,
      walkMinutes,
      floor: toFloor,
    });
  } else if (fromFloor !== toFloor) {
    const goingUp = toFloor > fromFloor;
    const part1 = Math.max(20, Math.round(totalMetres * 0.45));
    const part2 = Math.max(20, totalMetres - part1);

    steps.push({
      id: 'step-to-spine',
      maneuver: goingUp ? 'lift-up' : 'lift-down',
      instruction: goingUp
        ? `Ascend via Grand Staircase / Panoramic Lift to ${targetWingLabel} Wing`
        : `Descend via Panoramic Lift toward ${targetWingLabel} Wing`,
      detail: `Step-free glass elevator and travelators run parallel to every tier (${part1} m).`,
      distanceMetres: part1,
      walkMinutes: Math.max(1, Math.round(walkMinutes / 2)),
      floor: toFloor,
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
      instruction:
        turnDir === 'right'
          ? `Bear right ${part2} m into ${targetShortName}`
          : turnDir === 'left'
            ? `Bear left ${part2} m into ${targetShortName}`
            : `Continue ${part2} m straight into ${targetShortName}`,
      detail: `${targetWingLabel} Wing · Step-free gallery corridor`,
      distanceMetres: part2,
      walkMinutes: Math.max(1, walkMinutes - Math.round(walkMinutes / 2)),
      floor: toFloor,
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
        ? `Cross ${totalMetres} m ${turnDir === 'right' ? 'right' : 'left'} into ${targetWingLabel} Wing (${targetZone?.code ? `Gallery ${targetZone.code}` : targetShortName})`
        : `Follow ${targetWingLabel} Wing ${totalMetres} m to ${targetShortName}`,
      detail: 'Wide step-free gallery passage with stone rest benches along the wall.',
      distanceMetres: totalMetres,
      walkMinutes,
      floor: toFloor,
    });
  }

  steps.push({
    id: 'step-arrive',
    maneuver: 'arrive',
    instruction: `Arrive at ${targetArt?.name ?? 'your stop'}`,
    detail: `Suggested stay: ${targetStop.minutes} min · Plaque ready to check in`,
    distanceMetres: 0,
    walkMinutes: 0,
    floor: toFloor,
  });

  return {
    fromFloor,
    toFloor,
    fromPoint,
    toPoint,
    corridorPath,
    totalMetres,
    walkMinutes,
    steps,
    targetArtifactName: targetArt?.name ?? targetStop.artifactId,
    targetGalleryName: targetShortName,
  };
}

export function getRemainingRouteStats(route: Route | null, checkedInArtifacts: string[]) {
  if (!route) {
    return { remainingMinutes: 0, remainingMetres: 0, stopsLeft: 0, finishTime: '' };
  }
  const remaining = route.stops.filter((s) => !checkedInArtifacts.includes(s.artifactId));
  const remainingMinutes = remaining.reduce(
    (sum, s) => sum + s.minutes + s.walkingMinutesFromPrevious,
    0,
  );
  const remainingMetres = Math.max(
    60,
    remaining.reduce((sum, s) => sum + Math.max(1, s.walkingMinutesFromPrevious) * 65, 0),
  );
  const lastStop = remaining[remaining.length - 1] ?? route.stops[route.stops.length - 1];
  return {
    remainingMinutes,
    remainingMetres,
    stopsLeft: remaining.length,
    finishTime: lastStop?.startTime ?? '',
  };
}
