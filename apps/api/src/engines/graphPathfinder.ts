import { SEED_GALLERIES, type GalleryNode } from '@gem/shared';

export interface GalleryPathResult {
  galleryPath: string[];
  distanceM: number;
  walkMinutes: number;
  usedOnlyStepFree: boolean;
}

const GALLERY_MAP = new Map<string, GalleryNode>(
  SEED_GALLERIES.map((g) => [g.gallery_id, g]),
);

export function getGalleryNode(galleryId: string): GalleryNode | undefined {
  return GALLERY_MAP.get(galleryId);
}

/**
 * OWNER: Backend Dev B (Shared Indoor Graph Pathfinder)
 * Dijkstra shortest path over GEM's indoor gallery graph.
 * When `stepFreeOnly` is true, edges with `step_free === false` (e.g. stairs) are strictly excluded.
 */
export function findShortestGalleryPath(
  startId: string,
  targetId: string,
  stepFreeOnly: boolean,
): GalleryPathResult | null {
  if (!GALLERY_MAP.has(startId) || !GALLERY_MAP.has(targetId)) {
    return null;
  }

  if (startId === targetId) {
    return {
      galleryPath: [startId],
      distanceM: 0,
      walkMinutes: 0,
      usedOnlyStepFree: true,
    };
  }

  const dist = new Map<string, number>();
  const walkMin = new Map<string, number>();
  const prev = new Map<string, string>();
  const prevEdgeStepFree = new Map<string, boolean>();
  const unvisited = new Set<string>(GALLERY_MAP.keys());

  for (const id of unvisited) {
    dist.set(id, Number.POSITIVE_INFINITY);
    walkMin.set(id, Number.POSITIVE_INFINITY);
  }
  dist.set(startId, 0);
  walkMin.set(startId, 0);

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

    if (!current || smallest === Number.POSITIVE_INFINITY) break;
    if (current === targetId) break;
    unvisited.delete(current);

    const node = GALLERY_MAP.get(current);
    if (!node) continue;

    for (const edge of node.edges) {
      if (stepFreeOnly && !edge.step_free) continue;
      if (!unvisited.has(edge.to_gallery_id)) continue;

      const altDist = smallest + edge.distance_m;
      if (altDist < (dist.get(edge.to_gallery_id) ?? Number.POSITIVE_INFINITY)) {
        dist.set(edge.to_gallery_id, altDist);
        walkMin.set(edge.to_gallery_id, (walkMin.get(current) ?? 0) + edge.walk_minutes);
        prev.set(edge.to_gallery_id, current);
        prevEdgeStepFree.set(edge.to_gallery_id, edge.step_free);
      }
    }
  }

  const totalDist = dist.get(targetId);
  if (totalDist === undefined || totalDist === Number.POSITIVE_INFINITY) {
    return null;
  }

  const path: string[] = [];
  let usedOnlyStepFree = true;
  let cursor: string | undefined = targetId;

  while (cursor) {
    path.unshift(cursor);
    if (cursor !== startId && prevEdgeStepFree.get(cursor) === false) {
      usedOnlyStepFree = false;
    }
    cursor = prev.get(cursor);
  }

  return {
    galleryPath: path,
    distanceM: totalDist,
    walkMinutes: Math.max(1, walkMin.get(targetId) ?? Math.ceil(totalDist / 50)),
    usedOnlyStepFree,
  };
}

/**
 * BFS reachability check over the indoor gallery graph.
 */
export function computeReachableGalleries(startGalleryId: string, stepFreeOnly: boolean): Set<string> {
  const visited = new Set<string>();
  const start = GALLERY_MAP.has(startGalleryId) ? startGalleryId : 'grand-hall';
  const queue: string[] = [start];
  visited.add(start);

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const node = GALLERY_MAP.get(currentId);
    if (!node) continue;

    for (const edge of node.edges) {
      if (stepFreeOnly && !edge.step_free) continue;
      if (!visited.has(edge.to_gallery_id)) {
        visited.add(edge.to_gallery_id);
        queue.push(edge.to_gallery_id);
      }
    }
  }

  return visited;
}
