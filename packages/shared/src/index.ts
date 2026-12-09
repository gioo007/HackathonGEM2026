import galleriesData from './seed/galleries.json' with { type: 'json' };
import artifactsData from './seed/artifacts.json' with { type: 'json' };
import gatesAndParkingData from './seed/gatesAndParking.json' with { type: 'json' };
import programmesData from './seed/programmes.json' with { type: 'json' };
import amenitiesData from './seed/amenities.json' with { type: 'json' };
import onboardingAndRewardsData from './seed/onboardingAndRewards.json' with { type: 'json' };
import crowdHeatmapsData from './seed/crowdHeatmaps.json' with { type: 'json' };
import discoveryHooksData from './seed/discoveryHooks.json' with { type: 'json' };
import audioScriptsData from './seed/audioScripts.json' with { type: 'json' };

import type {
  Amenity,
  Artifact,
  AudioScriptSeedEntry,
  CrowdHeatmapPreset,
  DiscoveryHookDefinition,
  GalleryNode,
  GateInfo,
  PanoramaNode,
  ParkingFeeRule,
  PharaohArchetype,
  PharaohArchetypeId,
  Point2D,
  ProgrammeEvent,
  RewardOffer,
} from './types.js';

export * from './types.js';

export const SEED_GALLERIES = galleriesData as GalleryNode[];
export const SEED_ARTIFACTS = artifactsData as Artifact[];
export const SEED_GATES = gatesAndParkingData.gates as GateInfo[];
export const SEED_PARKING_FEES = gatesAndParkingData.parking_fees as ParkingFeeRule[];
export const SEED_PANORAMAS = gatesAndParkingData.panoramas as PanoramaNode[];
export const SEED_PROGRAMMES = programmesData as ProgrammeEvent[];
export const SEED_AMENITIES = amenitiesData as Amenity[];
export const SEED_THEMES = onboardingAndRewardsData.themes;
export const SEED_GROUP_PRESETS = onboardingAndRewardsData.group_presets;
export const SEED_PHARAOH_QUIZ = onboardingAndRewardsData.pharaoh_quiz;
export const SEED_PHARAOH_ARCHETYPES = onboardingAndRewardsData.pharaoh_archetypes as Record<
  PharaohArchetypeId,
  PharaohArchetype
>;
export const SEED_POINT_RULES = onboardingAndRewardsData.point_rules;
export const SEED_OFFERS = onboardingAndRewardsData.offers as RewardOffer[];
export const SEED_CROWD_HEATMAPS = crowdHeatmapsData as CrowdHeatmapPreset[];
export const SEED_DISCOVERY_HOOKS = discoveryHooksData as DiscoveryHookDefinition[];
export const SEED_AUDIO_SCRIPTS = audioScriptsData as AudioScriptSeedEntry[];

/**
 * Galleries that hold at least one must-see artifact.
 *
 * These are fixed stops: the crowd heatmap is demo data, and a must-see gallery is
 * never scored down, moved to the end of the loop or dropped because of it.
 */
export const MUST_SEE_GALLERY_IDS: string[] = Array.from(
  new Set(SEED_ARTIFACTS.filter((artifact) => artifact.is_must_see).map((artifact) => artifact.gallery_id)),
).sort();

const MUST_SEE_GALLERY_ID_SET = new Set(MUST_SEE_GALLERY_IDS);

export function isMustSeeGallery(galleryId: string): boolean {
  return MUST_SEE_GALLERY_ID_SET.has(galleryId);
}
export const SEED_DEMO_WALK_TRACE = onboardingAndRewardsData.demo_walk_trace as Array<{
  step: number;
  label: string;
  coords: Point2D;
  gallery_id: string;
  dwell_seconds_delta: number;
}>;
