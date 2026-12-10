import discoveryHooksRaw from '../../../../packages/shared/src/seed/discoveryHooks.json';
import { SEED_ARTIFACTS, SEED_GALLERIES } from '@/data/seed';
import { getCrowdBand } from '@/lib/crowd';
import { buildStopsFromArtifacts, isStepFreeVisitor } from '@/lib/routing';
import {
  computeWalkLeg,
  getSharedGallery,
  SHARED_TO_WEB_GALLERY_ID,
  toSharedGalleryId,
} from '@/lib/seedGraph';
import type {
  CrowdSnapshot,
  DiscoveryHookClientOffer,
  Route,
  Visitor,
} from '@/lib/types';

interface RawDiscoveryHook {
  hook_id: string;
  source_gallery_id: string;
  target_gallery_id: string;
  target_artifact_id?: string;
  interest_tags: string[];
  historical_connection: { en: string; ar: string };
  question: { en: string; ar: string };
  teaser_hint: { en: string; ar: string };
  arrival_reveal: { en: string; ar: string };
  crowd_relief_eligible: boolean;
}

export const ALL_DISCOVERY_HOOKS = discoveryHooksRaw as RawDiscoveryHook[];

/** Maps web interest IDs to shared discovery hook interest_tags */
const WEB_INTEREST_TO_HOOK_TAGS: Record<string, string[]> = {
  highlights: ['royal_icons', 'origins', 'pyramids'],
  royalty: ['royal_icons', 'gold', 'sculptures', 'origins'],
  architecture: ['architecture', 'pyramids', 'sculptures'],
  'daily-life': ['living_egypt', 'literature', 'interactive'],
  'quiet-gems': ['hidden_mysteries', 'low_sensory'],
  family: ['family', 'holograms', 'living_egypt', 'interactive'],
  afterlife: ['afterlife', 'hidden_mysteries'],
  photography: ['photography', 'architecture'],
};

const TARGET_GALLERY_TO_WEB_ARTIFACT: Record<string, string> = {
  'four-caves': 'art-artisan-ostracon',
  'gallery-predynastic': 'art-menkaure-triad',
  'gallery-old-kingdom': 'art-menkaure-triad',
  'gallery-middle-kingdom': 'art-scribe-models',
  'gallery-new-kingdom': 'art-royal-dyad',
  'gallery-late-period': 'art-book-of-dead',
  'gallery-greco-roman': 'art-fayoum-portrait',
  'khufu-boat-hall': 'art-khufu-boat',
  'pyramids-vista-corridor': 'art-pyramids-vista',
  'childrens-hologram-wing': 'art-hologram-kv62',
};

const HOOK_SPECIFIC_WEB_ARTIFACT: Record<string, string> = {
  'hook-grandhall-fourcaves-artisans': 'art-artisan-ostracon',
  'hook-grandhall-fourcaves-architecture': 'art-hathor-sistrum',
  'hook-wildcard-fourcaves-relief': 'art-hathor-sistrum',
  'hook-kids-middlekingdom-senet': 'art-senet-board',
  'hook-wildcard-middlekingdom-relief': 'art-senet-board',
  'hook-kids-middlekingdom-meketre': 'art-scribe-models',
};

function resolveWebArtifactForHook(hook: RawDiscoveryHook): string {
  if (HOOK_SPECIFIC_WEB_ARTIFACT[hook.hook_id]) {
    return HOOK_SPECIFIC_WEB_ARTIFACT[hook.hook_id]!;
  }
  if (
    hook.target_artifact_id &&
    SEED_ARTIFACTS.some((a) => a.id === hook.target_artifact_id)
  ) {
    return hook.target_artifact_id;
  }
  return TARGET_GALLERY_TO_WEB_ARTIFACT[hook.target_gallery_id] ?? 'art-artisan-ostracon';
}

function expandInterestTags(visitor: Visitor): Set<string> {
  const tags = new Set<string>();
  const interests = visitor.interests.length > 0 ? visitor.interests : ['highlights'];
  for (const id of interests) {
    tags.add(id);
    for (const mapped of WEB_INTEREST_TO_HOOK_TAGS[id] ?? []) {
      tags.add(mapped);
    }
  }
  if (visitor.groupType === 'family') {
    tags.add('family');
    tags.add('holograms');
  }
  if (visitor.needs.includes('lowSensory')) {
    tags.add('low_sensory');
    tags.add('hidden_mysteries');
  }
  return tags;
}

/**
 * Selects one personalized discovery hook from the 21 seeded hooks based on
 * what the visitor has already looked at (or current stop) and their interests.
 * Two visitors with different interests receive different questions.
 */
export function selectDiscoveryHookForVisitor(params: {
  visitor: Visitor;
  route: Route | null;
  crowd: CrowdSnapshot | null;
  checkedInArtifacts: string[];
  declinedHookIds?: string[];
  acceptedHookIds?: string[];
  sourceArtifactId?: string;
}): DiscoveryHookClientOffer | null {
  const {
    visitor,
    route,
    crowd,
    checkedInArtifacts,
    declinedHookIds = [],
    acceptedHookIds = [],
    sourceArtifactId,
  } = params;

  const lastCheckedId =
    sourceArtifactId ??
    (checkedInArtifacts.length > 0
      ? checkedInArtifacts[checkedInArtifacts.length - 1]
      : route?.stops[0]?.artifactId ?? 'art-ramses-ii');
  const lastArtifact = SEED_ARTIFACTS.find((a) => a.id === lastCheckedId);
  const sourceSharedId = toSharedGalleryId(
    lastArtifact?.galleryId ?? 'gal-grand-hall',
    lastArtifact?.id,
  );

  const stepFreeOnly = isStepFreeVisitor(visitor.needs);
  const interestTags = expandInterestTags(visitor);
  const declinedSet = new Set(declinedHookIds);
  const acceptedSet = new Set(acceptedHookIds);

  // Exclude galleries already visited or artifacts already in the route (prefer folding in a NEW stop)
  const visitedSharedGalleries = new Set<string>([sourceSharedId]);
  const routeArtifactIds = new Set<string>(route?.stops.map((s) => s.artifactId) ?? []);
  for (const artId of checkedInArtifacts) {
    const art = SEED_ARTIFACTS.find((a) => a.id === artId);
    if (art) visitedSharedGalleries.add(toSharedGalleryId(art.galleryId, art.id));
  }

  let best: { hook: RawDiscoveryHook; score: number; matched: string[] } | null = null;

  for (const hook of ALL_DISCOVERY_HOOKS) {
    if (declinedSet.has(hook.hook_id) || acceptedSet.has(hook.hook_id)) continue;
    if (visitedSharedGalleries.has(hook.target_gallery_id)) continue;

    const targetGallery = getSharedGallery(hook.target_gallery_id);
    if (!targetGallery) continue;

    const webArtifactId = resolveWebArtifactForHook(hook);
    const alreadyInRoute = routeArtifactIds.has(webArtifactId);

    const webGalleryId = SHARED_TO_WEB_GALLERY_ID[hook.target_gallery_id] ?? 'gal-grand-hall';
    const occ = crowd?.galleries[webGalleryId]?.occupancy ?? targetGallery.base_crowd_density;
    if (occ >= 0.78) continue;

    const leg = computeWalkLeg(sourceSharedId, hook.target_gallery_id, stepFreeOnly);

    const matched: string[] = [];
    let interestScore = 0;
    for (const tag of hook.interest_tags) {
      if (interestTags.has(tag)) {
        interestScore += 36;
        matched.push(tag);
      }
    }

    const connectionScore =
      hook.source_gallery_id === sourceSharedId
        ? 18
        : hook.source_gallery_id === '*'
          ? 8
          : 4;
    const noveltyBonus = alreadyInRoute ? -12 : 16;
    const calmBonus = Math.round((1 - occ) * 8) + (targetGallery.is_hidden_gem_zone ? 4 : 0);
    const walkPenalty = Math.round(leg.walkMinutes * 1.2);

    const totalScore = connectionScore + interestScore + noveltyBonus + calmBonus - walkPenalty;

    if (!best || totalScore > best.score) {
      best = { hook, score: totalScore, matched };
    }
  }

  if (!best) return null;

  const { hook, matched } = best;
  const targetGallery = getSharedGallery(hook.target_gallery_id)!;
  const targetWebGalleryId = SHARED_TO_WEB_GALLERY_ID[hook.target_gallery_id] ?? 'gal-grand-hall';
  const targetArtifactId = resolveWebArtifactForHook(hook);
  const targetArtifact = SEED_ARTIFACTS.find((a) => a.id === targetArtifactId);
  const leg = computeWalkLeg(sourceSharedId, hook.target_gallery_id, stepFreeOnly);
  const occ = crowd?.galleries[targetWebGalleryId]?.occupancy ?? targetGallery.base_crowd_density;
  const band = getCrowdBand(occ);

  return {
    offerId: `dh-${hook.hook_id}`,
    hookId: hook.hook_id,
    sourceGalleryId: sourceSharedId,
    targetSharedGalleryId: hook.target_gallery_id,
    targetWebGalleryId,
    targetArtifactId,
    targetGalleryName: targetGallery.name_en,
    targetGalleryNameAr: targetGallery.name_ar,
    question: hook.question.en,
    questionAr: hook.question.ar,
    teaserHint: hook.teaser_hint.en,
    historicalConnection: hook.historical_connection.en,
    arrivalReveal: hook.arrival_reveal.en,
    matchedInterests: matched,
    walkMinutes: leg.walkMinutes,
    walkDistanceM: leg.distanceM,
    durationMinutes: targetArtifact?.minutes ?? targetGallery.estimated_duration_min,
    stepFreeVerified: leg.stepFreeVerified,
    crowdBand: band.label,
    status: 'offered',
  };
}

/**
 * Integrates an accepted discovery hook into the active route right after completed stops,
 * recalculating walk/look/total from the seed graph while preserving every completed stop
 * and every locked must-see stop.
 */
export function integrateDiscoveryHookIntoRoute(params: {
  route: Route;
  offer: DiscoveryHookClientOffer;
  visitor: Visitor;
  crowd: CrowdSnapshot;
  checkedInArtifacts: string[];
}): Route {
  const { route, offer, visitor, crowd, checkedInArtifacts } = params;
  const completedSet = new Set(checkedInArtifacts);
  const targetArt = SEED_ARTIFACTS.find((a) => a.id === offer.targetArtifactId);
  if (!targetArt) return route;

  const existingArtifacts = route.stops
    .map((s) => SEED_ARTIFACTS.find((a) => a.id === s.artifactId))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  const completedArts = existingArtifacts.filter((a, idx) => idx === 0 || completedSet.has(a.id));
  const remainingArts = existingArtifacts.filter(
    (a, idx) => idx > 0 && !completedSet.has(a.id) && a.id !== targetArt.id,
  );

  const discoveryIds = new Set<string>([
    ...route.stops.filter((s) => s.isDiscoveryDetour).map((s) => s.artifactId),
    targetArt.id,
  ]);
  const deferredIds = new Set<string>(
    route.stops.filter((s) => s.deferredDueToCrowd).map((s) => s.artifactId),
  );

  const accessibleOnly = Boolean(route.accessibleOnly) || isStepFreeVisitor(visitor.needs);
  const budget = Math.max(visitor.timeAvailableMinutes || 120, route.totalMinutes);

  const workingRemaining = [targetArt, ...remainingArts];
  let built = buildStopsFromArtifacts({
    artifacts: [...completedArts, ...workingRemaining],
    crowd,
    accessibleOnly,
    startTimeMinutes: 10 * 60 + 30,
    deferredArtifactIds: deferredIds,
    discoveryArtifactIds: discoveryIds,
  });

  // If inserting the detour exceeds budget, trim only trailing OPTIONAL stops (never completed, inserted detour, or must-sees)
  while (built.totalMinutes > budget + 10 && workingRemaining.length > 1) {
    let dropIdx = -1;
    for (let i = workingRemaining.length - 1; i >= 1; i -= 1) {
      const candidate = workingRemaining[i]!;
      if (!candidate.mustSee && candidate.id !== targetArt.id) {
        dropIdx = i;
        break;
      }
    }
    if (dropIdx === -1) break;
    workingRemaining.splice(dropIdx, 1);
    built = buildStopsFromArtifacts({
      artifacts: [...completedArts, ...workingRemaining],
      crowd,
      accessibleOnly,
      startTimeMinutes: 10 * 60 + 30,
      deferredArtifactIds: deferredIds,
      discoveryArtifactIds: discoveryIds,
    });
  }

  const gallery = SEED_GALLERIES.find((g) => g.id === targetArt.galleryId);

  return {
    ...route,
    stops: built.stops,
    walkMinutes: built.walkMinutes,
    lookMinutes: built.lookMinutes,
    totalMinutes: built.totalMinutes,
    walkingMetres: built.walkingMetres,
    explainer: `Added ${offer.targetGalleryName} (${targetArt.name}) from your discovery question while keeping every locked must-see stop.`,
    explainerLong: route.explainerLong
      ? `${route.explainerLong} Added ${gallery?.name ?? offer.targetGalleryName} after your discovery choice.`
      : undefined,
  };
}
