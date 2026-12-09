import {
  SEED_AMENITIES,
  SEED_GALLERIES,
  type AmenityCategory,
  type NearestAmenityResponse,
  type Point2D,
} from '@gem/shared';

/**
 * OWNER: Backend Dev B (M5: Persistent One-Tap Utility Dock Pathfinder — FR-22)
 * Finds the nearest facility across all 8 utility categories (Men/Women/Accessible Toilets,
 * Seating, Meeting Points, Emergency Exits, Clinic/Ambulance, Security, Restaurants, Nearest Gate)
 * and computes a step-free-aware indoor gallery path + (x, y) waypoints for map rendering.
 *
 * TODO (Dev B): Add multi-floor elevator waypoint annotations when path changes floors.
 */
export function findNearestAmenityPath(params: {
  fromCoords: Point2D;
  fromGalleryId: string;
  category: AmenityCategory;
  stepFreeOnly: boolean;
}): NearestAmenityResponse | null {
  const candidates = SEED_AMENITIES.filter(
    (a) => a.category === params.category && (!params.stepFreeOnly || a.step_free),
  );
  if (candidates.length === 0) return null;

  let best: NearestAmenityResponse | null = null;

  for (const amenity of candidates) {
    const graphResult = shortestGalleryPath(
      params.fromGalleryId,
      amenity.gallery_id,
      params.stepFreeOnly,
    );

    if (!graphResult) continue;

    // Combine graph edge distance with local euclidean distance inside start/end galleries
    const directDist = Math.round(
      Math.hypot(amenity.coords.x - params.fromCoords.x, amenity.coords.y - params.fromCoords.y) * 0.4,
    );
    const totalDistanceM = graphResult.distanceM > 0 ? graphResult.distanceM : Math.max(10, directDist);
    const walkMin = Math.max(1, Math.ceil(totalDistanceM / 55));

    const waypoints: Point2D[] = [params.fromCoords];
    for (const gid of graphResult.galleryPath.slice(1, -1)) {
      const node = SEED_GALLERIES.find((g) => g.gallery_id === gid);
      if (node) waypoints.push(node.center);
    }
    waypoints.push(amenity.coords);

    if (!best || totalDistanceM < best.distance_m) {
      best = {
        amenity,
        distance_m: totalDistanceM,
        estimated_walk_min: walkMin,
        step_free_verified: params.stepFreeOnly ? true : amenity.step_free,
        gallery_path: graphResult.galleryPath,
        waypoints,
      };
    }
  }

  return best;
}

function shortestGalleryPath(
  startId: string,
  targetId: string,
  stepFreeOnly: boolean,
): { galleryPath: string[]; distanceM: number } | null {
  if (startId === targetId) {
    return { galleryPath: [startId], distanceM: 0 };
  }

  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const unvisited = new Set<string>(SEED_GALLERIES.map((g) => g.gallery_id));

  for (const g of SEED_GALLERIES) {
    dist.set(g.gallery_id, Number.POSITIVE_INFINITY);
  }
  dist.set(startId, 0);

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

    const node = SEED_GALLERIES.find((g) => g.gallery_id === current);
    if (!node) continue;

    for (const edge of node.edges) {
      if (stepFreeOnly && !edge.step_free) continue;
      if (!unvisited.has(edge.to_gallery_id)) continue;

      const alt = smallest + edge.distance_m;
      if (alt < (dist.get(edge.to_gallery_id) ?? Number.POSITIVE_INFINITY)) {
        dist.set(edge.to_gallery_id, alt);
        prev.set(edge.to_gallery_id, current);
      }
    }
  }

  const finalDist = dist.get(targetId);
  if (finalDist === undefined || finalDist === Number.POSITIVE_INFINITY) {
    return null;
  }

  const path: string[] = [];
  let cursor: string | undefined = targetId;
  while (cursor) {
    path.unshift(cursor);
    cursor = prev.get(cursor);
  }

  return { galleryPath: path, distanceM: finalDist };
}
