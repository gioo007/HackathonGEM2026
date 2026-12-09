import {
  SEED_AMENITIES,
  type AllNearestAmenitiesResponse,
  type AmenityBadgeSummary,
  type AmenityCategory,
  type FloorTransitionStep,
  type LocalizedText,
  type NearestAmenityResponse,
  type Point2D,
} from '@gem/shared';
import { findShortestGalleryPath, getGalleryNode } from './graphPathfinder.js';

export const ALL_AMENITY_CATEGORIES: AmenityCategory[] = [
  'toilet_m',
  'toilet_f',
  'toilet_acc',
  'seating',
  'meeting_point',
  'emergency_exit',
  'clinic',
  'security',
  'restaurant',
  'gate',
];

/**
 * OWNER: Backend Dev B (M5: Persistent One-Tap Utility Dock Pathfinder — FR-22)
 * Finds the nearest facility across all utility categories, enforces strict step-free routing
 * when active, and produces bilingual floor-transition guidance & indoor (x, y) waypoints.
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
    const graphResult = findShortestGalleryPath(
      params.fromGalleryId,
      amenity.gallery_id,
      params.stepFreeOnly,
    );

    if (!graphResult) continue;

    // Combine graph edge distance with local euclidean distance inside start/end galleries
    const directDist = Math.round(
      Math.hypot(amenity.coords.x - params.fromCoords.x, amenity.coords.y - params.fromCoords.y) *
        0.4,
    );
    const totalDistanceM =
      graphResult.distanceM > 0 ? graphResult.distanceM : Math.max(10, directDist);
    // One walking model: the graph pathfinder's own walk minutes, the same number the
    // scenic route engine charges, instead of a second speed in metres per minute.
    const walkMin = Math.max(1, graphResult.walkMinutes);

    const waypoints: Point2D[] = [params.fromCoords];
    for (const gid of graphResult.galleryPath.slice(1, -1)) {
      const node = getGalleryNode(gid);
      if (node) waypoints.push(node.center);
    }
    waypoints.push(amenity.coords);

    const { floorTransitions, directions } = buildDirections(
      graphResult.galleryPath,
      amenity.name,
      params.stepFreeOnly,
    );

    if (!best || totalDistanceM < best.distance_m) {
      best = {
        amenity,
        distance_m: totalDistanceM,
        estimated_walk_min: walkMin,
        step_free_verified: params.stepFreeOnly
          ? graphResult.usedOnlyStepFree && amenity.step_free
          : amenity.step_free,
        gallery_path: graphResult.galleryPath,
        waypoints,
        floor_transitions: floorTransitions,
        directions,
      };
    }
  }

  return best;
}

/**
 * Computes nearest facility summary across ALL utility categories in one call
 * so the persistent 8-button Utility Dock can render live distance/ETA badges.
 */
export function findAllNearestAmenities(params: {
  fromCoords: Point2D;
  fromGalleryId: string;
  stepFreeOnly: boolean;
}): AllNearestAmenitiesResponse {
  const startNode = getGalleryNode(params.fromGalleryId);
  const startFloor = startNode?.floor ?? 0;

  const categories = {} as Record<AmenityCategory, AmenityBadgeSummary | null>;

  for (const category of ALL_AMENITY_CATEGORIES) {
    const stepFree = params.stepFreeOnly || category === 'toilet_acc';
    const nearest = findNearestAmenityPath({
      fromCoords: params.fromCoords,
      fromGalleryId: params.fromGalleryId,
      category,
      stepFreeOnly: stepFree,
    });

    categories[category] = nearest
      ? {
          amenity_id: nearest.amenity.id,
          name: nearest.amenity.name,
          distance_m: nearest.distance_m,
          estimated_walk_min: nearest.estimated_walk_min,
          floor: nearest.amenity.floor,
          requires_floor_change: nearest.amenity.floor !== startFloor,
          step_free_verified: nearest.step_free_verified,
        }
      : null;
  }

  return {
    from_gallery_id: params.fromGalleryId,
    step_free_only: params.stepFreeOnly,
    categories,
  };
}

function buildDirections(
  galleryPath: string[],
  destinationName: LocalizedText,
  stepFreeOnly: boolean,
): { floorTransitions: FloorTransitionStep[]; directions: LocalizedText[] } {
  const floorTransitions: FloorTransitionStep[] = [];
  const directions: LocalizedText[] = [];

  for (let i = 0; i < galleryPath.length - 1; i++) {
    const fromNode = getGalleryNode(galleryPath[i]!);
    const toNode = getGalleryNode(galleryPath[i + 1]!);
    if (!fromNode || !toNode) continue;

    if (fromNode.floor !== toNode.floor) {
      const modeEn = stepFreeOnly
        ? 'Take the Panoramic Lift / Step-Free Ramp'
        : 'Use the Panoramic Lift or Grand Staircase';
      const modeAr = stepFreeOnly
        ? 'استخدم المصعد البانورامي أو المنحدر الخالي من الدرجات'
        : 'استخدم المصعد البانورامي أو الدرج العظيم';

      const instruction: LocalizedText = {
        en: `${modeEn} from Floor ${fromNode.floor} to Floor ${toNode.floor} toward ${toNode.name_en}.`,
        ar: `${modeAr} من الطابق ${fromNode.floor} إلى الطابق ${toNode.floor} باتجاه ${toNode.name_ar}.`,
      };

      floorTransitions.push({
        from_floor: fromNode.floor,
        to_floor: toNode.floor,
        via_gallery_id: toNode.gallery_id,
        instruction,
      });
      directions.push(instruction);
    } else {
      directions.push({
        en: `Continue through ${toNode.name_en} (Floor ${toNode.floor}).`,
        ar: `تابع السير عبر ${toNode.name_ar} (الطابق ${toNode.floor}).`,
      });
    }
  }

  directions.push({
    en: `Arrive at ${destinationName.en}.`,
    ar: `الوصول إلى ${destinationName.ar}.`,
  });

  return { floorTransitions, directions };
}
