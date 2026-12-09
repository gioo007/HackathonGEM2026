import {
  SEED_ARTIFACTS,
  SEED_GALLERIES,
  type Artifact,
  type GalleryNode,
  type Point2D,
  type SideQuestPrompt,
} from '@gem/shared';

/**
 * OWNER: Backend Dev B (V4 Fog-of-War & Discovery Spatial Check)
 * Ray-casting point-in-polygon helper to determine which gallery a visitor stands in.
 */
export function isPointInPolygon(point: Point2D, polygon: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const pi = polygon[i];
    const pj = polygon[j];
    if (!pi || !pj) continue;

    const intersect =
      pi.y > point.y !== pj.y > point.y &&
      point.x < ((pj.x - pi.x) * (point.y - pi.y)) / (pj.y - pi.y || 0.0001) + pi.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function euclideanDistance(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Resolves the visitor's active gallery (polygon match first, nearest center fallback).
 */
export function resolveGalleryAtCoords(coords: Point2D): GalleryNode {
  for (const gallery of SEED_GALLERIES) {
    if (isPointInPolygon(coords, gallery.polygon)) {
      return gallery;
    }
  }

  let nearest = SEED_GALLERIES[0]!;
  let minDist = Number.POSITIVE_INFINITY;
  for (const gallery of SEED_GALLERIES) {
    const d = euclideanDistance(coords, gallery.center);
    if (d < minDist) {
      minDist = d;
      nearest = gallery;
    }
  }
  return nearest;
}

/**
 * Finds artifacts within discovery radius (in indoor map coordinate units).
 */
export function findNearbyArtifacts(coords: Point2D, radius = 85): Artifact[] {
  return SEED_ARTIFACTS.filter((art) => euclideanDistance(coords, art.coords) <= radius).sort(
    (a, b) => euclideanDistance(coords, a.coords) - euclideanDistance(coords, b.coords),
  );
}

/**
 * Surfaces contextual side-quest challenges whenever a foggy gallery (e.g., The Four Caves)
 * is unlocked during exploration (FR-19 & FR-21).
 */
export function buildSideQuestsForGallery(galleryId: string): SideQuestPrompt[] {
  const artifacts = SEED_ARTIFACTS.filter((a) => a.gallery_id === galleryId);
  return artifacts.map((art) => ({
    quest_id: `sq-${art.id}`,
    gallery_id: galleryId,
    artifact_id: art.id,
    title: {
      en: art.is_hidden_gem ? `Hidden Gem: ${art.name_en}` : `Explore: ${art.name_en}`,
      ar: art.is_hidden_gem ? `جوهرة مخفية: ${art.name_ar}` : `استكشف: ${art.name_ar}`,
    },
    prompt: art.quiz_prompt
      ? {
          en: `Find ${art.name_en}, scan its QR pedestal or answer the riddle for +${art.quiz_prompt.bonus_points} bonus points!`,
          ar: `ابحث عن ${art.name_ar} وامسح رمز QR أو أجب عن اللغز للحصول على +${art.quiz_prompt.bonus_points} نقطة إضافية!`,
        }
      : {
          en: `Spot ${art.name_en} and tap Check-In or snap a photo to earn +${art.points} discovery points.`,
          ar: `اعثر على ${art.name_ar} وسجّل الوصول أو التقط صورة للحصول على +${art.points} نقطة استكشاف.`,
        },
    points: art.quiz_prompt ? art.quiz_prompt.bonus_points : art.points,
    has_quiz: Boolean(art.quiz_prompt),
    is_hidden_gem: art.is_hidden_gem,
  }));
}
