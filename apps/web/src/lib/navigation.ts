import { FLOOR_META, GALLERY_POLYGONS } from '@/data/floorplan';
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
  /** Corridor-snapped waypoints on the active floor (normalized 0..1) */
  corridorPath: Array<[number, number]>;
  totalMetres: number;
  walkMinutes: number;
  steps: NavStep[];
  targetArtifactName: string;
  targetGalleryName: string;
}

const LIFT_POINT: Record<Floor, [number, number]> = {
  0: [0.46, 0.50],
  1: [0.42, 0.50],
  2: [0.40, 0.52],
};

function distMetres(a: [number, number], b: [number, number]): number {
  const dx = (b[0] - a[0]) * 260;
  const dy = (b[1] - a[1]) * 180;
  return Math.max(20, Math.round(Math.hypot(dx, dy) / 5) * 5);
}

/**
 * Generates clean L-shaped corridor waypoints between two points on the same floor
 * so paths hug architectural walkways rather than slicing awkwardly across corners.
 */
export function buildCorridorWaypoints(
  from: [number, number],
  to: [number, number],
): Array<[number, number]> {
  const dx = Math.abs(to[0] - from[0]);
  const dy = Math.abs(to[1] - from[1]);
  if (dx < 0.06 || dy < 0.06) {
    return [from, to];
  }
  // Route along central horizontal spine (y ≈ 0.50) when crossing far sides
  const midY = Math.abs(from[1] - 0.5) < Math.abs(to[1] - 0.5) ? from[1] : to[1];
  const elbow: [number, number] =
    midY === from[1] ? [to[0], from[1]] : [from[0], to[1]];
  return [from, elbow, to];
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
  const targetGeo = GALLERY_POLYGONS[targetStop.galleryId];
  if (!targetGeo) return null;

  const toFloor = targetGeo.floor;
  const toPoint = targetGeo.center;

  const fromGeo = prevStop ? GALLERY_POLYGONS[prevStop.galleryId] : null;
  const fromFloor: Floor = fromGeo ? fromGeo.floor : 0;
  const fromPoint: [number, number] = fromGeo
    ? fromGeo.center
    : FLOOR_META[0].landmarks[0]!.point; // Main Entrance

  const steps: NavStep[] = [];
  let totalMetres = 0;

  if (fromFloor === toFloor) {
    const legM = distMetres(fromPoint, toPoint);
    totalMetres = legM;
    const turnDir: ManeuverType =
      toPoint[1] < fromPoint[1] - 0.1
        ? 'left'
        : toPoint[1] > fromPoint[1] + 0.1
          ? 'right'
          : 'straight';

    if (!prevStop) {
      steps.push({
        id: 'step-start',
        maneuver: 'straight',
        instruction: `Walk ${legM} m straight into ${targetGal?.name.split('·')[0]?.trim() ?? 'Grand Hall'}`,
        detail: 'Follow the sunlit stone atrium directly past ticket control.',
        distanceMetres: legM,
        walkMinutes: Math.max(1, Math.round(legM / 55)),
        floor: toFloor,
      });
    } else {
      steps.push({
        id: 'step-corridor',
        maneuver: turnDir,
        instruction:
          turnDir === 'left'
            ? `Head north-left ${legM} m toward ${targetGal?.name.split('·')[0]?.trim()}`
            : turnDir === 'right'
              ? `Head south-right ${legM} m toward ${targetGal?.name.split('·')[0]?.trim()}`
              : `Continue straight ${legM} m to ${targetGal?.name.split('·')[0]?.trim()}`,
        detail: `Stay on ${FLOOR_META[toFloor].shortLabel} · Step-free gallery corridor`,
        distanceMetres: legM,
        walkMinutes: Math.max(1, Math.round(legM / 55)),
        floor: toFloor,
      });
    }
  } else {
    const liftFrom = LIFT_POINT[fromFloor];
    const liftTo = LIFT_POINT[toFloor];
    const m1 = distMetres(fromPoint, liftFrom);
    const m2 = distMetres(liftTo, toPoint);
    totalMetres = m1 + m2 + 25;

    steps.push({
      id: 'step-to-lift',
      maneuver: 'straight',
      instruction: `Walk ${m1} m to Panoramic Lifts (${FLOOR_META[fromFloor].shortLabel})`,
      detail: 'Wide step-free corridor beside the central spine.',
      distanceMetres: m1,
      walkMinutes: Math.max(1, Math.round(m1 / 55)),
      floor: fromFloor,
    });

    const goingUp = toFloor > fromFloor;
    steps.push({
      id: 'step-lift',
      maneuver: goingUp ? 'lift-up' : 'lift-down',
      instruction: `Take Panoramic Lift ${goingUp ? 'up' : 'down'} to ${FLOOR_META[toFloor].shortLabel}`,
      detail: 'Step-free glass elevator (or parallel travelator).',
      distanceMetres: 25,
      walkMinutes: 1,
      floor: toFloor,
    });

    const exitDir: ManeuverType =
      toPoint[1] < liftTo[1] - 0.08
        ? 'left'
        : toPoint[1] > liftTo[1] + 0.08
          ? 'right'
          : 'straight';

    steps.push({
      id: 'step-after-lift',
      maneuver: exitDir,
      instruction:
        exitDir === 'left'
          ? `Exit lift and bear left ${m2} m to ${targetGal?.name.split('·')[0]?.trim()}`
          : exitDir === 'right'
            ? `Exit lift and bear right ${m2} m to ${targetGal?.name.split('·')[0]?.trim()}`
            : `Exit lift and walk straight ${m2} m to ${targetGal?.name.split('·')[0]?.trim()}`,
      detail: `${FLOOR_META[toFloor].shortLabel} main concourse`,
      distanceMetres: m2,
      walkMinutes: Math.max(1, Math.round(m2 / 55)),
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

  const walkMinutes = Math.max(1, targetStop.walkingMinutesFromPrevious || Math.round(totalMetres / 55));
  const corridorPath =
    fromFloor === toFloor
      ? buildCorridorWaypoints(fromPoint, toPoint)
      : buildCorridorWaypoints(LIFT_POINT[toFloor], toPoint);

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
    targetGalleryName: targetGal?.name ?? targetStop.galleryId,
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
