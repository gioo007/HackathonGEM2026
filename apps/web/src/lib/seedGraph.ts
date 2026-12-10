import sharedGalleriesRaw from '../../../../packages/shared/src/seed/galleries.json';
import sharedArtifactsRaw from '../../../../packages/shared/src/seed/artifacts.json';
import type { FloorTransfer } from '@/lib/types';

export interface SharedGalleryEdge {
  to_gallery_id: string;
  distance_m: number;
  walk_minutes: number;
  scenic_weight: number;
  step_free: boolean;
  has_seating: boolean;
}

export interface SharedGalleryNode {
  gallery_id: string;
  floor: number;
  name_en: string;
  name_ar: string;
  theme_tags: string[];
  estimated_duration_min: number;
  base_crowd_density: number;
  is_hidden_gem_zone: boolean;
  accessibility_notes: { en: string; ar: string };
  edges: SharedGalleryEdge[];
}

export interface SharedArtifactNode {
  id: string;
  name_en: string;
  name_ar: string;
  gallery_id: string;
  is_must_see: boolean;
}

export const SHARED_GALLERIES = sharedGalleriesRaw as SharedGalleryNode[];
export const SHARED_ARTIFACTS = sharedArtifactsRaw as SharedArtifactNode[];

const SHARED_GALLERY_MAP = new Map<string, SharedGalleryNode>(
  SHARED_GALLERIES.map((g) => [g.gallery_id, g]),
);

const SHARED_ARTIFACT_MAP = new Map<string, SharedArtifactNode>(
  SHARED_ARTIFACTS.map((a) => [a.id, a]),
);

/** Matches apps/api/src/engines/walkLeg.ts exactly. */
export const LIFT_MINUTES_PER_FLOOR = 2;
export const STAIRS_MINUTES_PER_FLOOR = 1;

/** Maps apps/web/src/data/seed.ts gallery IDs to canonical packages/shared gallery_ids. */
export const WEB_TO_SHARED_GALLERY_ID: Record<string, string> = {
  'gal-grand-hall': 'grand-hall',
  'gal-children-pavilion': 'childrens-hologram-wing',
  'gal-grand-staircase': 'grand-staircase',
  'gal-khufu-boat': 'khufu-boat-hall',
  'gal-old-kingdom': 'gallery-old-kingdom',
  'gal-middle-kingdom': 'gallery-middle-kingdom',
  'gal-tutankhamun': 'tutankhamun-main',
  'gal-new-kingdom': 'gallery-new-kingdom',
};

/** Maps canonical packages/shared gallery_ids back to the closest web gallery ID. */
export const SHARED_TO_WEB_GALLERY_ID: Record<string, string> = {
  'grand-hall': 'gal-grand-hall',
  'childrens-hologram-wing': 'gal-children-pavilion',
  'grand-staircase': 'gal-grand-staircase',
  'khufu-boat-hall': 'gal-khufu-boat',
  'gallery-predynastic': 'gal-old-kingdom',
  'gallery-old-kingdom': 'gal-old-kingdom',
  'gallery-middle-kingdom': 'gal-middle-kingdom',
  'tutankhamun-main': 'gal-tutankhamun',
  'gallery-new-kingdom': 'gal-new-kingdom',
  'gallery-late-period': 'gal-new-kingdom',
  'gallery-greco-roman': 'gal-new-kingdom',
  'four-caves': 'gal-grand-hall',
  'pyramids-vista-corridor': 'gal-new-kingdom',
};

/** Artifact-specific shared gallery overrides for web artifacts in alcoves / vista corridor. */
const ARTIFACT_TO_SHARED_GALLERY_ID: Record<string, string> = {
  'art-pyramids-vista': 'pyramids-vista-corridor',
  'art-hathor-sistrum': 'four-caves',
  'art-book-of-dead': 'gallery-late-period',
  'art-artisan-ostracon': 'four-caves',
  'art-fayoum-portrait': 'gallery-greco-roman',
};

export function toSharedGalleryId(galleryId: string, artifactId?: string): string {
  if (artifactId && ARTIFACT_TO_SHARED_GALLERY_ID[artifactId]) {
    return ARTIFACT_TO_SHARED_GALLERY_ID[artifactId]!;
  }
  if (SHARED_GALLERY_MAP.has(galleryId)) return galleryId;
  return WEB_TO_SHARED_GALLERY_ID[galleryId] ?? 'grand-hall';
}

export function getSharedGallery(galleryId: string): SharedGalleryNode | undefined {
  return SHARED_GALLERY_MAP.get(toSharedGalleryId(galleryId));
}

export interface GraphPathResult {
  galleryPath: string[];
  distanceM: number;
  corridorWalkMinutes: number;
  usedOnlyStepFree: boolean;
  hasSeating: boolean;
}

/**
 * Exact Dijkstra over packages/shared/src/seed/galleries.json — mirrors
 * apps/api/src/engines/graphPathfinder.ts so walk metres and minutes match /v1.
 */
export function findShortestGalleryPath(
  startGalleryId: string,
  targetGalleryId: string,
  stepFreeOnly: boolean,
): GraphPathResult | null {
  const startId = toSharedGalleryId(startGalleryId);
  const targetId = toSharedGalleryId(targetGalleryId);

  if (!SHARED_GALLERY_MAP.has(startId) || !SHARED_GALLERY_MAP.has(targetId)) {
    return null;
  }

  if (startId === targetId) {
    const node = SHARED_GALLERY_MAP.get(startId);
    return {
      galleryPath: [startId],
      distanceM: 0,
      corridorWalkMinutes: 0,
      usedOnlyStepFree: true,
      hasSeating: Boolean(node?.edges.some((e) => e.has_seating)),
    };
  }

  const dist = new Map<string, number>();
  const walkMin = new Map<string, number>();
  const prev = new Map<string, string>();
  const prevEdgeStepFree = new Map<string, boolean>();
  const prevEdgeSeating = new Map<string, boolean>();
  const unvisited = new Set<string>(SHARED_GALLERY_MAP.keys());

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

    const node = SHARED_GALLERY_MAP.get(current);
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
        prevEdgeSeating.set(edge.to_gallery_id, edge.has_seating);
      }
    }
  }

  const totalDist = dist.get(targetId);
  if (totalDist === undefined || totalDist === Number.POSITIVE_INFINITY) {
    return null;
  }

  const path: string[] = [];
  let usedOnlyStepFree = true;
  let hasSeating = false;
  let cursor: string | undefined = targetId;

  while (cursor) {
    path.unshift(cursor);
    if (cursor !== startId) {
      if (prevEdgeStepFree.get(cursor) === false) usedOnlyStepFree = false;
      if (prevEdgeSeating.get(cursor) === true) hasSeating = true;
    }
    cursor = prev.get(cursor);
  }

  return {
    galleryPath: path,
    distanceM: totalDist,
    corridorWalkMinutes: Math.max(1, walkMin.get(targetId) ?? Math.ceil(totalDist / 50)),
    usedOnlyStepFree,
    hasSeating,
  };
}

/**
 * Mirrors apps/api/src/engines/walkLeg.ts exactly:
 * 2 min per floor via lift when step-free, 1 min per floor via stairs otherwise.
 */
export function computeFloorTransfer(
  fromGalleryId: string,
  toGalleryId: string,
  usedOnlyStepFree: boolean,
): FloorTransfer | undefined {
  const from = getSharedGallery(fromGalleryId);
  const to = getSharedGallery(toGalleryId);
  if (!from || !to || from.floor === to.floor) return undefined;

  const type: FloorTransfer['type'] = usedOnlyStepFree ? 'lift' : 'stairs';
  const floors = Math.abs(to.floor - from.floor);

  return {
    type,
    fromFloor: from.floor,
    toFloor: to.floor,
    floors,
    minutes: floors * (type === 'lift' ? LIFT_MINUTES_PER_FLOOR : STAIRS_MINUTES_PER_FLOOR),
  };
}

export interface WalkLegComputation {
  walkMinutes: number;
  corridorWalkMinutes: number;
  distanceM: number;
  galleryPath: string[];
  floorTransfer?: FloorTransfer;
  stepFreeVerified: boolean;
  hasSeating: boolean;
}

export function computeWalkLeg(
  fromGalleryId: string,
  toGalleryId: string,
  stepFreeOnly: boolean,
): WalkLegComputation {
  const shortest = findShortestGalleryPath(fromGalleryId, toGalleryId, stepFreeOnly);
  if (!shortest) {
    return {
      walkMinutes: 0,
      corridorWalkMinutes: 0,
      distanceM: 0,
      galleryPath: [toSharedGalleryId(toGalleryId)],
      stepFreeVerified: stepFreeOnly,
      hasSeating: false,
    };
  }
  const floorTransfer = computeFloorTransfer(
    fromGalleryId,
    toGalleryId,
    shortest.usedOnlyStepFree,
  );
  return {
    walkMinutes: shortest.corridorWalkMinutes + (floorTransfer?.minutes ?? 0),
    corridorWalkMinutes: shortest.corridorWalkMinutes,
    distanceM: shortest.distanceM,
    galleryPath: shortest.galleryPath,
    floorTransfer,
    stepFreeVerified: shortest.usedOnlyStepFree,
    hasSeating: shortest.hasSeating,
  };
}

/** Arabic gallery name sourced from packages/shared/src/seed/galleries.json */
export function getGalleryNameAr(galleryId: string, artifactId?: string): string {
  const node = SHARED_GALLERY_MAP.get(toSharedGalleryId(galleryId, artifactId));
  return node?.name_ar ?? 'القاعة';
}

const WEB_ARTIFACT_AR_FALLBACKS: Record<string, string> = {
  'art-menkaure-triad': 'ثلاثية الملك منقرع وأدوات بناة الأهرام',
  'art-scribe-models': 'نماذج القوارب النيلية والمخابز الملونة',
  'art-royal-dyad': 'التمثال الملكي المزدوج في القاعة الرابعة',
  'art-pyramids-vista': 'ممر إطلالة أهرامات الجيزة',
  'art-hathor-sistrum': 'نقوش معبد حتحور والصلاصل البرونزية (الكهف 1)',
  'art-artisan-ostracon': 'رسوم حرفيي دير المدينة (الكهف 3)',
  'art-fayoum-portrait': 'بورتريهات الفيوم والآثار الغارقة (الكهف 4)',
  'art-hologram-kv62': 'عرض هولوجرام حجرة مقبرة توت عنخ آمون',
};

/** Arabic artifact name sourced from packages/shared/src/seed/artifacts.json */
export function getArtifactNameAr(artifactId: string, fallbackEn: string): string {
  const direct = SHARED_ARTIFACT_MAP.get(artifactId);
  if (direct) return direct.name_ar;
  return WEB_ARTIFACT_AR_FALLBACKS[artifactId] ?? fallbackEn;
}
