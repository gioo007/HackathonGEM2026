import type { Floor } from '@/lib/types';

/**
 * Walking graph for the demo route engine.
 *
 * Copied edge for edge from the team's canonical gallery graph in
 * `packages/shared/src/seed/galleries.json` (distance_m, walk_minutes, step_free per
 * corridor), which is the same graph the API's Dijkstra walks. It lives here because
 * the web app runs standalone in mock mode and has no dependency on the shared
 * workspace package.
 *
 * Galleries the app does not stop in (the Four Caves, Gallery 1, Gallery 5,
 * Gallery 6, the Vista Corridor) are kept as pass-through nodes so a walk between
 * two stops uses the real corridors instead of a straight line.
 */

export interface WalkEdge {
  to: string;
  distanceM: number;
  walkMinutes: number;
  stepFree: boolean;
}

/** Web gallery id -> canonical graph node id. */
export const GALLERY_NODE_ID: Record<string, string> = {
  'gal-grand-hall': 'grand-hall',
  'gal-children-pavilion': 'childrens-hologram-wing',
  'gal-grand-staircase': 'grand-staircase',
  'gal-khufu-boat': 'khufu-boat-hall',
  'gal-old-kingdom': 'gallery-old-kingdom',
  'gal-middle-kingdom': 'gallery-middle-kingdom',
  'gal-tutankhamun': 'tutankhamun-main',
  'gal-new-kingdom': 'gallery-new-kingdom',
};

/** Canonical node -> floor, used to charge the vertical leg. */
export const NODE_FLOOR: Record<string, Floor> = {
  'childrens-hologram-wing': 0,
  'four-caves': 0,
  'gallery-greco-roman': 1,
  'gallery-late-period': 2,
  'gallery-middle-kingdom': 1,
  'gallery-new-kingdom': 2,
  'gallery-old-kingdom': 1,
  'gallery-predynastic': 1,
  'grand-hall': 0,
  'grand-staircase': 1,
  'khufu-boat-hall': 1,
  'pyramids-vista-corridor': 2,
  'tutankhamun-main': 2,
};

export const WALK_GRAPH: Record<string, WalkEdge[]> = {
  'grand-hall': [
    { to: 'grand-staircase', distanceM: 60, walkMinutes: 2, stepFree: true },
    { to: 'childrens-hologram-wing', distanceM: 75, walkMinutes: 3, stepFree: true },
    { to: 'four-caves', distanceM: 90, walkMinutes: 3, stepFree: true },
  ],
  'grand-staircase': [
    { to: 'grand-hall', distanceM: 60, walkMinutes: 2, stepFree: true },
    { to: 'tutankhamun-main', distanceM: 80, walkMinutes: 3, stepFree: true },
    { to: 'gallery-predynastic', distanceM: 70, walkMinutes: 2, stepFree: true },
    { to: 'gallery-old-kingdom', distanceM: 85, walkMinutes: 3, stepFree: false },
    { to: 'pyramids-vista-corridor', distanceM: 65, walkMinutes: 2, stepFree: true },
  ],
  'tutankhamun-main': [
    { to: 'grand-staircase', distanceM: 80, walkMinutes: 3, stepFree: true },
    { to: 'gallery-new-kingdom', distanceM: 75, walkMinutes: 3, stepFree: true },
    { to: 'pyramids-vista-corridor', distanceM: 55, walkMinutes: 2, stepFree: true },
  ],
  'four-caves': [
    { to: 'grand-hall', distanceM: 90, walkMinutes: 3, stepFree: true },
    { to: 'gallery-predynastic', distanceM: 70, walkMinutes: 2, stepFree: true },
    { to: 'khufu-boat-hall', distanceM: 110, walkMinutes: 4, stepFree: true },
  ],
  'childrens-hologram-wing': [
    { to: 'grand-hall', distanceM: 75, walkMinutes: 3, stepFree: true },
    { to: 'gallery-middle-kingdom', distanceM: 95, walkMinutes: 4, stepFree: true },
  ],
  'gallery-predynastic': [
    { to: 'grand-staircase', distanceM: 70, walkMinutes: 2, stepFree: true },
    { to: 'four-caves', distanceM: 70, walkMinutes: 2, stepFree: true },
    { to: 'gallery-old-kingdom', distanceM: 60, walkMinutes: 2, stepFree: true },
  ],
  'gallery-old-kingdom': [
    { to: 'gallery-predynastic', distanceM: 60, walkMinutes: 2, stepFree: true },
    { to: 'grand-staircase', distanceM: 85, walkMinutes: 3, stepFree: false },
    { to: 'khufu-boat-hall', distanceM: 75, walkMinutes: 3, stepFree: true },
    { to: 'gallery-new-kingdom', distanceM: 90, walkMinutes: 3, stepFree: true },
  ],
  'gallery-middle-kingdom': [
    { to: 'childrens-hologram-wing', distanceM: 95, walkMinutes: 4, stepFree: true },
    { to: 'gallery-new-kingdom', distanceM: 85, walkMinutes: 3, stepFree: true },
    { to: 'gallery-greco-roman', distanceM: 90, walkMinutes: 3, stepFree: true },
  ],
  'gallery-new-kingdom': [
    { to: 'tutankhamun-main', distanceM: 75, walkMinutes: 3, stepFree: true },
    { to: 'gallery-old-kingdom', distanceM: 90, walkMinutes: 3, stepFree: true },
    { to: 'gallery-middle-kingdom', distanceM: 85, walkMinutes: 3, stepFree: true },
    { to: 'gallery-late-period', distanceM: 70, walkMinutes: 2, stepFree: true },
    { to: 'pyramids-vista-corridor', distanceM: 60, walkMinutes: 2, stepFree: true },
  ],
  'gallery-late-period': [
    { to: 'gallery-new-kingdom', distanceM: 70, walkMinutes: 2, stepFree: true },
    { to: 'gallery-greco-roman', distanceM: 75, walkMinutes: 3, stepFree: true },
  ],
  'gallery-greco-roman': [
    { to: 'gallery-middle-kingdom', distanceM: 90, walkMinutes: 3, stepFree: true },
    { to: 'gallery-late-period', distanceM: 75, walkMinutes: 3, stepFree: true },
  ],
  'khufu-boat-hall': [
    { to: 'gallery-old-kingdom', distanceM: 75, walkMinutes: 3, stepFree: true },
    { to: 'four-caves', distanceM: 110, walkMinutes: 4, stepFree: true },
  ],
  'pyramids-vista-corridor': [
    { to: 'grand-staircase', distanceM: 65, walkMinutes: 2, stepFree: true },
    { to: 'tutankhamun-main', distanceM: 55, walkMinutes: 2, stepFree: true },
    { to: 'gallery-new-kingdom', distanceM: 60, walkMinutes: 2, stepFree: true },
  ],
};

export interface WalkLeg {
  /** Walking minutes on the corridors, plus the vertical leg when floors change. */
  minutes: number;
  /** Metres along the corridors. A lift or stairs does not add metres. */
  metres: number;
  /** Graph nodes walked through, start and end included. */
  path: string[];
  /** Set when the walk changes floor. */
  floorLeg: { type: 'lift' | 'stairs'; floors: number; minutes: number } | null;
}

export const LIFT_MINUTES_PER_FLOOR = 2;
export const STAIRS_MINUTES_PER_FLOOR = 1;

/**
 * Shortest corridor walk between two galleries, in the same units the API charges:
 * graph walk_minutes per edge, plus 2 min per floor by lift or 1 min per floor by
 * stairs when the walk changes floor (the API's walkLeg.ts).
 */
export function walkLegBetween(
  fromGalleryId: string,
  toGalleryId: string,
  options: { stepFreeOnly?: boolean } = {},
): WalkLeg {
  const from = GALLERY_NODE_ID[fromGalleryId] ?? fromGalleryId;
  const to = GALLERY_NODE_ID[toGalleryId] ?? toGalleryId;

  if (from === to) {
    return { minutes: 0, metres: 0, path: [from], floorLeg: null };
  }

  const best = dijkstra(from, to, Boolean(options.stepFreeOnly));
  if (!best) {
    return { minutes: 0, metres: 0, path: [from, to], floorLeg: null };
  }

  const fromFloor = NODE_FLOOR[from] ?? 0;
  const toFloor = NODE_FLOOR[to] ?? 0;
  const floors = Math.abs(toFloor - fromFloor);
  // A step-free walk can only change floor by lift; a walk that uses a stairs-only
  // edge is charged as stairs. Same rule as the API's computeFloorTransfer.
  const byLift = best.allStepFree;
  const floorLeg = floors === 0
    ? null
    : {
        type: byLift ? ('lift' as const) : ('stairs' as const),
        floors,
        minutes: floors * (byLift ? LIFT_MINUTES_PER_FLOOR : STAIRS_MINUTES_PER_FLOOR),
      };

  return {
    minutes: best.minutes + (floorLeg?.minutes ?? 0),
    metres: best.metres,
    path: best.path,
    floorLeg,
  };
}

interface DijkstraResult {
  minutes: number;
  metres: number;
  path: string[];
  allStepFree: boolean;
}

function dijkstra(start: string, goal: string, stepFreeOnly = false): DijkstraResult | null {
  // Shortest path by distance, then the walking minutes are the sum along that path.
  // That is exactly what the API's findShortestGalleryPath does, so the same two
  // galleries get the same metres and the same minutes in the app and in /v1.
  const nodeOrder = Object.keys(WALK_GRAPH);
  const dist = new Map<string, number>();
  const minutes = new Map<string, number>();
  const previous = new Map<string, { node: string; edge: WalkEdge }>();
  const unvisited = new Set<string>(nodeOrder);

  for (const id of nodeOrder) {
    dist.set(id, Number.POSITIVE_INFINITY);
    minutes.set(id, Number.POSITIVE_INFINITY);
  }
  dist.set(start, 0);
  minutes.set(start, 0);

  while (unvisited.size > 0) {
    let current: string | null = null;
    let smallest = Number.POSITIVE_INFINITY;
    for (const id of unvisited) {
      const d = dist.get(id) ?? Number.POSITIVE_INFINITY;
      if (d < smallest) {
        smallest = d;
        current = id;
      }
    }
    if (current === null || smallest === Number.POSITIVE_INFINITY) return null;
    if (current === goal) break;
    unvisited.delete(current);

    for (const edge of WALK_GRAPH[current] ?? []) {
      if (stepFreeOnly && !edge.stepFree) continue;
      if (!unvisited.has(edge.to)) continue;
      const altDist = smallest + edge.distanceM;
      if (altDist < (dist.get(edge.to) ?? Number.POSITIVE_INFINITY)) {
        dist.set(edge.to, altDist);
        minutes.set(edge.to, (minutes.get(current) ?? 0) + edge.walkMinutes);
        previous.set(edge.to, { node: current, edge });
      }
    }
  }

  const totalDist = dist.get(goal);
  if (totalDist === undefined || totalDist === Number.POSITIVE_INFINITY) return null;

  const path: string[] = [];
  let allStepFree = true;
  let cursor: string | undefined = goal;
  while (cursor) {
    path.unshift(cursor);
    if (cursor !== start && previous.get(cursor)?.edge.stepFree === false) allStepFree = false;
    cursor = previous.get(cursor)?.node;
  }

  return {
    minutes: Math.max(1, minutes.get(goal) ?? Math.ceil(totalDist / 50)),
    metres: totalDist,
    path,
    allStepFree,
  };
}
