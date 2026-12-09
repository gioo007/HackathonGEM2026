import crypto from 'node:crypto';
import {
  SEED_ARTIFACTS,
  SEED_DISCOVERY_HOOKS,
  SEED_GALLERIES,
  SEED_PHARAOH_ARCHETYPES,
  SEED_POINT_RULES,
  isMustSeeGallery,
  type CompletedDiscoveryHookSummary,
  type DiscoveryHookDefinition,
  type DiscoveryHookOffer,
  type DiscoveryHookTrigger,
  type GalleryNode,
  type RouteDiff,
  type RouteStop,
  type ScenicRoute,
  type VisitorSession,
} from '@gem/shared';
import { crowdCameraAdapter } from '../adapters/crowdCameraAdapter.js';
import {
  computeReachableGalleries,
  findShortestGalleryPath,
  getGalleryNode,
} from '../engines/graphPathfinder.js';
import {
  computeRouteDiff,
  generateScenicRoute,
  resolveClosingTimeBudget,
} from '../engines/scenicRouteEngine.js';
import { computeFloorTransfer, floorTransferMinutes } from '../engines/walkLeg.js';
import type { SessionRecord } from '../store/sessionStore.js';
import { awardPointsIdempotent } from './pointsLedger.js';

const CONGESTION_THRESHOLD = 0.78;
const REDISTRIBUTION_MAX_TARGET_DENSITY = 0.60;
const QUIET_BONUS_DENSITY_THRESHOLD = 0.35;
const REDIRECT_WINDOW_MS = 30 * 60 * 1000; // 30-minute rolling dispersion window
const HERDING_PENALTY_PER_REDIRECT = 18;
const TOP_BAND_SCORE_DELTA = 12;

interface ActiveRedirectEntry {
  sessionId: string;
  timestamp: number;
}

/**
 * In-memory anti-herding tracker: prevents redirecting every visitor leaving a
 * congested gallery into the exact same quieter gallery.
 */
const activeRedirectsByGallery = new Map<string, ActiveRedirectEntry[]>();

function pruneStaleRedirects(now = Date.now()): void {
  for (const [galleryId, entries] of activeRedirectsByGallery.entries()) {
    const fresh = entries.filter((e) => now - e.timestamp < REDIRECT_WINDOW_MS);
    if (fresh.length === 0) {
      activeRedirectsByGallery.delete(galleryId);
    } else if (fresh.length !== entries.length) {
      activeRedirectsByGallery.set(galleryId, fresh);
    }
  }
}

export function getActiveRedirectCount(galleryId: string): number {
  pruneStaleRedirects();
  return activeRedirectsByGallery.get(galleryId)?.length ?? 0;
}

function recordRedirect(galleryId: string, sessionId: string): void {
  const now = Date.now();
  pruneStaleRedirects(now);
  const list = activeRedirectsByGallery.get(galleryId) ?? [];
  const existing = list.find((e) => e.sessionId === sessionId);
  if (existing) {
    existing.timestamp = now;
  } else {
    list.push({ sessionId, timestamp: now });
  }
  activeRedirectsByGallery.set(galleryId, list);
}

function releaseRedirect(galleryId: string, sessionId: string): void {
  const list = activeRedirectsByGallery.get(galleryId);
  if (!list) return;
  const filtered = list.filter((e) => e.sessionId !== sessionId);
  if (filtered.length === 0) {
    activeRedirectsByGallery.delete(galleryId);
  } else {
    activeRedirectsByGallery.set(galleryId, filtered);
  }
}

/** Test helper to clear the in-memory anti-herding state between test cases. */
export function resetRedistributionTracker(): void {
  activeRedirectsByGallery.clear();
}

function deterministicHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function isStepFreeRequired(session: VisitorSession): boolean {
  return (
    session.special_needs.includes('wheelchair_ramps') ||
    session.special_needs.includes('slower_pace')
  );
}

function estimateRemainingMinutes(
  record: SessionRecord,
  currentTimeHhmm?: string,
): number {
  const { session, route } = record;
  const requestedBudget = Math.max(25, session.time_budget_min ?? 120);
  const { effectiveBudgetMin } = resolveClosingTimeBudget(requestedBudget, currentTimeHhmm);

  const completedMin = (route?.stops ?? [])
    .filter((s) => s.status === 'completed')
    .reduce((sum, s) => sum + s.estimated_duration_min + s.walk_from_prev_min, 0);

  return Math.max(0, effectiveBudgetMin - completedMin);
}

/**
 * Checks whether the visitor's next upcoming route stop is currently marked busy
 * on the GEM crowd heatmap (density >= 0.78).
 */
export function findCrowdedUpcomingGallery(record: SessionRecord): string | null {
  const stops = record.route?.stops ?? [];
  const upcoming = stops.find((s) => s.status === 'active' || s.status === 'pending');
  if (!upcoming) return null;
  const reading = crowdCameraAdapter.getGalleryDensity(upcoming.gallery_id);
  return reading.density >= CONGESTION_THRESHOLD ? upcoming.gallery_id : null;
}

export interface SuggestDiscoveryHookOptions {
  sourceGalleryId?: string;
  trigger?: DiscoveryHookTrigger;
  crowdedUpcomingGalleryId?: string;
  currentTimeHhmm?: string;
  /** If true, always compute a fresh offer rather than reusing a pending offer. */
  forceFresh?: boolean;
}

export interface SuggestDiscoveryHookResult {
  hook: DiscoveryHookOffer | null;
  reason?: string;
}

/**
 * Selects or generates a personalized, spoiler-free discovery hook for the visitor.
 *
 * Factors in:
 * - Historical connection from the completed/current gallery
 * - Visitor interests, theme, Pharaoh archetype, and group type
 * - Crowd density & quiet/overlooked gallery preference
 * - Step-free accessibility, low-sensory / seating needs, and remaining time budget
 * - Anti-herding dispersion so concurrent visitors spread across multiple quiet galleries
 */
export function suggestDiscoveryHook(
  record: SessionRecord,
  options: SuggestDiscoveryHookOptions = {},
): SuggestDiscoveryHookResult {
  const { session } = record;
  const sourceGalleryId = options.sourceGalleryId || session.current_gallery_id || 'grand-hall';
  const crowdedUpcomingGalleryId =
    options.crowdedUpcomingGalleryId ?? findCrowdedUpcomingGallery(record) ?? undefined;
  const trigger: DiscoveryHookTrigger =
    options.trigger ??
    (crowdedUpcomingGalleryId ? 'crowd_redistribution' : 'gallery_completed');

  // Reuse an already-offered pending hook for the same context so polling doesn't spam offers
  if (!options.forceFresh) {
    const existingOffer = record.discovery_hooks.find(
      (o) =>
        o.status === 'offered' &&
        o.source_gallery_id === sourceGalleryId &&
        o.trigger === trigger &&
        o.crowded_upcoming_gallery_id === crowdedUpcomingGalleryId,
    );
    if (existingOffer) {
      return { hook: existingOffer };
    }
  }

  const stepFreeOnly = isStepFreeRequired(session);
  const lowSensory = session.special_needs.includes('low_sensory');
  const needsSeating = session.special_needs.includes('frequent_seating');
  const slowerPace = session.special_needs.includes('slower_pace');
  const isFamilyOrYouth =
    session.group_type === 'family_kids' ||
    session.group_type === 'school' ||
    session.group_type === 'orphanage';

  const remainingMin = estimateRemainingMinutes(record, options.currentTimeHhmm);
  if (remainingMin < 12) {
    return { hook: null, reason: 'insufficient_remaining_time' };
  }

  // Build exclusion set of already-visited, completed, declined, or accepted targets
  const excludedTargets = new Set<string>([sourceGalleryId, session.current_gallery_id]);
  if (crowdedUpcomingGalleryId) {
    excludedTargets.add(crowdedUpcomingGalleryId);
  }
  for (const stop of record.route?.stops ?? []) {
    if (stop.status === 'completed') {
      excludedTargets.add(stop.gallery_id);
    }
  }
  for (const [galleryId, dwellSec] of Object.entries(session.gallery_dwell_seconds)) {
    if (dwellSec >= 60) {
      excludedTargets.add(galleryId);
    }
  }
  for (const prior of record.discovery_hooks) {
    if (
      prior.status === 'accepted' ||
      prior.status === 'completed' ||
      prior.status === 'declined'
    ) {
      excludedTargets.add(prior.target_gallery_id);
    }
  }

  const reachableIds = computeReachableGalleries(sourceGalleryId, stepFreeOnly);
  const interestTags = new Set<string>([session.theme, ...session.interests]);
  const pharaohBiasTags = new Set<string>(
    SEED_PHARAOH_ARCHETYPES[session.pharaoh_match]?.route_bias_tags ?? [],
  );

  const maxTargetDensity =
    trigger === 'crowd_redistribution'
      ? REDISTRIBUTION_MAX_TARGET_DENSITY
      : CONGESTION_THRESHOLD;

  interface ScoredCandidate {
    hook: DiscoveryHookDefinition;
    target: GalleryNode;
    matchedTags: string[];
    walkMin: number;
    stopDuration: number;
    stepFreeVerified: boolean;
    crowdDensity: number;
    crowdLevel: 'low' | 'moderate' | 'high';
    score: number;
    variantScore: number;
  }

  const bestByTarget = new Map<string, ScoredCandidate>();

  for (const hook of SEED_DISCOVERY_HOOKS) {
    if (trigger === 'crowd_redistribution' && !hook.crowd_relief_eligible) {
      continue;
    }

    const isDirectSource = hook.source_gallery_id === sourceGalleryId;
    const isWildcardSource = hook.source_gallery_id === '*';
    const isCrowdedSource =
      Boolean(crowdedUpcomingGalleryId) && hook.source_gallery_id === crowdedUpcomingGalleryId;

    // In gallery_completed mode, allow direct source hooks, wildcard hooks, or any
    // crowd-relief-eligible hook as a lower-priority fallback so visitors don't hit dead ends.
    if (!isDirectSource && !isWildcardSource && !isCrowdedSource && !hook.crowd_relief_eligible) {
      continue;
    }

    if (excludedTargets.has(hook.target_gallery_id)) continue;
    if (!reachableIds.has(hook.target_gallery_id)) continue;

    const target = getGalleryNode(hook.target_gallery_id);
    if (!target) continue;

    const crowd = crowdCameraAdapter.getGalleryDensity(target.gallery_id);
    if (crowd.density >= maxTargetDensity) continue;

    const shortest = findShortestGalleryPath(sourceGalleryId, target.gallery_id, stepFreeOnly);
    if (!shortest) continue;

    const floorTransfer = computeFloorTransfer(
      sourceGalleryId,
      target.gallery_id,
      shortest.usedOnlyStepFree,
    );
    const walkMin = shortest.walkMinutes + floorTransferMinutes(floorTransfer);
    const stopDuration = slowerPace
      ? Math.min(16, target.estimated_duration_min)
      : target.estimated_duration_min;

    if (walkMin + stopDuration > remainingMin) {
      continue;
    }

    // Score personalization & historical connection (variant-level)
    const matchedTags: string[] = [];
    let interestScore = 0;
    let pharaohScore = 0;

    for (const tag of hook.interest_tags) {
      if (interestTags.has(tag)) {
        interestScore += 18;
        matchedTags.push(tag);
      }
      if (pharaohBiasTags.has(tag)) {
        pharaohScore += 10;
        if (!matchedTags.includes(tag)) matchedTags.push(tag);
      }
    }

    // Also credit gallery-level theme tags if not already matched on the hook
    for (const tag of target.theme_tags) {
      if (interestTags.has(tag) && !matchedTags.includes(tag)) {
        interestScore += 6;
        matchedTags.push(tag);
      }
    }

    if (isFamilyOrYouth && (hook.interest_tags.includes('family') || hook.interest_tags.includes('holograms'))) {
      interestScore += 15;
    }

    const connectionScore = isDirectSource
      ? 30
      : isCrowdedSource
        ? 26
        : isWildcardSource
          ? 12
          : 4;

    // Crowd relief & overlooked gem bonus
    const isUnvisitedFog =
      target.is_foggy_default && !session.unlocked_fog_gallery_ids.includes(target.gallery_id);
    const crowdScore =
      trigger === 'crowd_redistribution'
        ? Math.round((1 - crowd.density) * 40) +
          (target.is_hidden_gem_zone ? 18 : 0) +
          (isUnvisitedFog ? 10 : 0)
        : Math.round((1 - crowd.density) * 20) +
          (target.is_hidden_gem_zone ? 12 : 0) +
          (isUnvisitedFog ? 6 : 0);

    // Accessibility & comfort fit
    let accessibilityScore = 0;
    if (lowSensory && target.theme_tags.includes('low_sensory')) {
      accessibilityScore += 14;
    }
    if (needsSeating && target.edges.some((e) => e.has_seating)) {
      accessibilityScore += 10;
    }

    const walkPenalty = Math.round(walkMin * (slowerPace ? 3 : 1.5));
    const herdingPenalty = getActiveRedirectCount(target.gallery_id) * HERDING_PENALTY_PER_REDIRECT;

    const variantScore = connectionScore + interestScore + pharaohScore;
    const totalScore =
      variantScore + crowdScore + accessibilityScore - walkPenalty - herdingPenalty;

    const existingForTarget = bestByTarget.get(target.gallery_id);
    if (!existingForTarget || variantScore > existingForTarget.variantScore) {
      bestByTarget.set(target.gallery_id, {
        hook,
        target,
        matchedTags,
        walkMin,
        stopDuration,
        stepFreeVerified: shortest.usedOnlyStepFree,
        crowdDensity: crowd.density,
        crowdLevel: crowd.level,
        score: totalScore,
        variantScore,
      });
    }
  }

  const rankedTargets = Array.from(bestByTarget.values()).sort((a, b) => b.score - a.score);
  if (rankedTargets.length === 0) {
    return { hook: null, reason: 'no_eligible_destinations' };
  }

  // Anti-herding tie-breaker: among distinct targets within TOP_BAND_SCORE_DELTA of the
  // leader, deterministically select by session hash so simultaneous visitors disperse.
  const topScore = rankedTargets[0]!.score;
  const topBand = rankedTargets.filter((c) => topScore - c.score <= TOP_BAND_SCORE_DELTA);
  const pickIdx =
    topBand.length > 1
      ? deterministicHash(`${session.session_id}:${sourceGalleryId}:${trigger}`) % topBand.length
      : 0;
  const chosen = topBand[pickIdx]!;

  const isOverlookedGem =
    chosen.target.is_hidden_gem_zone ||
    chosen.target.is_foggy_default ||
    chosen.crowdDensity < QUIET_BONUS_DENSITY_THRESHOLD;

  const baseBonus = SEED_POINT_RULES.discovery_hook_base ?? 15;
  const quietBonus = isOverlookedGem ? (SEED_POINT_RULES.discovery_hook_quiet_bonus ?? 10) : 0;

  // Record a soft redirect reservation on crowd redistribution so concurrent requests
  // immediately see the dispersion pressure even before accept.
  if (trigger === 'crowd_redistribution') {
    recordRedirect(chosen.target.gallery_id, session.session_id);
  }

  const offer: DiscoveryHookOffer = {
    offer_id: `dh_${crypto.randomBytes(5).toString('hex')}`,
    hook_id: chosen.hook.hook_id,
    trigger,
    source_gallery_id: sourceGalleryId,
    target_gallery_id: chosen.target.gallery_id,
    target_gallery_name: { en: chosen.target.name_en, ar: chosen.target.name_ar },
    target_artifact_id: chosen.hook.target_artifact_id,
    crowded_upcoming_gallery_id: crowdedUpcomingGalleryId,
    matched_interest_tags: chosen.matchedTags,
    historical_connection: chosen.hook.historical_connection,
    question: chosen.hook.question,
    teaser_hint: chosen.hook.teaser_hint,
    // arrival_reveal intentionally omitted here so the answer is never spoiled early
    estimated_walk_min: chosen.walkMin,
    estimated_duration_min: chosen.stopDuration,
    step_free_verified: chosen.stepFreeVerified,
    crowd_level: chosen.crowdLevel,
    bonus_points: baseBonus + quietBonus,
    is_overlooked_gem: isOverlookedGem,
    status: 'offered',
    offered_at: new Date().toISOString(),
  };

  record.discovery_hooks.push(offer);
  return { hook: offer };
}

/**
 * Rebuilds walk legs, floor transfers, and totals for an ordered list of stops.
 */
function rebuildRouteLegs(
  stops: RouteStop[],
  startGalleryId: string,
  accessibleOnly: boolean,
): {
  stops: RouteStop[];
  totalEstimatedMin: number;
  totalWalkMin: number;
  totalWalkDistanceM: number;
} {
  let prevGalleryId = startGalleryId;
  const rebuilt: RouteStop[] = [];

  for (let i = 0; i < stops.length; i += 1) {
    const stop = stops[i]!;
    if (stop.status === 'completed') {
      rebuilt.push({ ...stop, order: i + 1 });
      prevGalleryId = stop.gallery_id;
      continue;
    }

    const shortest = findShortestGalleryPath(prevGalleryId, stop.gallery_id, accessibleOnly);
    const floorTransfer = shortest
      ? computeFloorTransfer(prevGalleryId, stop.gallery_id, shortest.usedOnlyStepFree)
      : stop.floor_transfer;
    const walkMin = shortest
      ? shortest.walkMinutes + floorTransferMinutes(floorTransfer)
      : stop.walk_from_prev_min;

    rebuilt.push({
      ...stop,
      order: i + 1,
      walk_from_prev_min: walkMin,
      walk_distance_m: shortest?.distanceM ?? stop.walk_distance_m,
      transition_path: shortest?.galleryPath ?? stop.transition_path,
      floor_transfer: floorTransfer,
      step_free_verified: shortest?.usedOnlyStepFree ?? stop.step_free_verified,
    });
    prevGalleryId = stop.gallery_id;
  }

  const totalEstimatedMin = rebuilt.reduce(
    (sum, s) => sum + s.estimated_duration_min + s.walk_from_prev_min,
    0,
  );
  const totalWalkMin = rebuilt.reduce((sum, s) => sum + s.walk_from_prev_min, 0);
  const totalWalkDistanceM = rebuilt.reduce((sum, s) => sum + (s.walk_distance_m ?? 0), 0);

  return { stops: rebuilt, totalEstimatedMin, totalWalkMin, totalWalkDistanceM };
}

function buildDiscoveryRouteStop(
  offer: DiscoveryHookOffer,
  target: GalleryNode,
  session: VisitorSession,
): RouteStop {
  const crowd = crowdCameraAdapter.getGalleryDensity(target.gallery_id);
  const galleryArtifacts = SEED_ARTIFACTS.filter((a) => a.gallery_id === target.gallery_id);
  const featured = offer.target_artifact_id
    ? [
        offer.target_artifact_id,
        ...galleryArtifacts
          .filter((a) => a.id !== offer.target_artifact_id)
          .slice(0, 1)
          .map((a) => a.id),
      ]
    : galleryArtifacts.slice(0, 2).map((a) => a.id);

  const mustSee = isMustSeeGallery(target.gallery_id);
  const stopDuration = session.special_needs.includes('slower_pace')
    ? Math.min(16, target.estimated_duration_min)
    : target.estimated_duration_min;

  return {
    order: 1,
    gallery_id: target.gallery_id,
    gallery_name: { en: target.name_en, ar: target.name_ar },
    featured_artifact_ids: featured,
    estimated_duration_min: stopDuration,
    walk_from_prev_min: offer.estimated_walk_min,
    scenic_score: 95,
    crowd_level: crowd.level,
    crowd_density: crowd.density,
    step_free_verified: offer.step_free_verified,
    must_see: mustSee || undefined,
    must_see_artifact_ids: mustSee
      ? galleryArtifacts.filter((a) => a.is_must_see).map((a) => a.id)
      : undefined,
    deferred_due_to_crowd: false,
    rationale: {
      en: `Curiosity Discovery Detour (+${offer.bonus_points} bonus pts on completion): ${offer.teaser_hint.en}`,
      ar: `جولة استكشاف فضولية (+${offer.bonus_points} نقطة إضافية عند الإتمام): ${offer.teaser_hint.ar}`,
    },
    status: 'active',
  };
}

export type AcceptHookResult =
  | { ok: true; offer: DiscoveryHookOffer; route: ScenicRoute; routeDiff: RouteDiff }
  | { ok: false; status: 404 | 409; error: string };

/**
 * Accepts a suggested discovery hook and integrates the destination into the
 * visitor's active ScenicRoute while preserving completed stops and must-see galleries.
 *
 * NOTE: Points are NOT awarded here — they are awarded only upon completion.
 */
export function acceptDiscoveryHook(
  record: SessionRecord,
  offerId: string,
  options: { currentTimeHhmm?: string } = {},
): AcceptHookResult {
  const offer = record.discovery_hooks.find((o) => o.offer_id === offerId);
  if (!offer) {
    return { ok: false, status: 404, error: 'Discovery hook offer not found' };
  }

  if (offer.status === 'declined' || offer.status === 'completed' || offer.status === 'expired') {
    return {
      ok: false,
      status: 409,
      error: `Discovery hook offer cannot be accepted because its status is '${offer.status}'`,
    };
  }

  // Idempotent accept if already accepted
  if (offer.status === 'accepted' && record.route) {
    return {
      ok: true,
      offer,
      route: record.route,
      routeDiff: computeRouteDiff(record.route, record.route),
    };
  }

  const target = getGalleryNode(offer.target_gallery_id);
  if (!target) {
    return { ok: false, status: 404, error: 'Target gallery not found' };
  }

  const beforeRoute = record.route ?? generateScenicRoute(record.session);
  const accessibleOnly =
    beforeRoute.accessible_only || isStepFreeRequired(record.session);

  const completedStops = beforeRoute.stops.filter((s) => s.status === 'completed');
  const remainingStops = beforeRoute.stops
    .filter((s) => s.status !== 'completed' && s.gallery_id !== offer.target_gallery_id)
    .map((s) => ({ ...s, status: 'pending' as const }));

  const insertedStop = buildDiscoveryRouteStop(offer, target, record.session);

  // Trim only optional (non-must-see, non-programme) trailing stops if remaining budget is tight
  const requestedBudget = Math.max(25, record.session.time_budget_min ?? 120);
  const { effectiveBudgetMin, closingTimeCapped } = resolveClosingTimeBudget(
    requestedBudget,
    options.currentTimeHhmm,
  );

  const startGalleryId =
    completedStops.length > 0
      ? completedStops[completedStops.length - 1]!.gallery_id
      : record.session.current_gallery_id || 'grand-hall';

  const workingRemaining: RouteStop[] = [insertedStop, ...remainingStops];

  let rebuilt = rebuildRouteLegs(
    [...completedStops, ...workingRemaining],
    startGalleryId,
    accessibleOnly,
  );

  // If over budget, drop lowest-priority non-must-see stops from the tail (never drop insertedStop or must-see stops)
  while (rebuilt.totalEstimatedMin > effectiveBudgetMin && workingRemaining.length > 1) {
    let dropIdx = -1;
    for (let i = workingRemaining.length - 1; i >= 1; i -= 1) {
      const candidate = workingRemaining[i]!;
      const isProtected =
        isMustSeeGallery(candidate.gallery_id) ||
        Boolean(candidate.must_see) ||
        Boolean(candidate.slotted_programme_ids?.length);
      if (!isProtected) {
        dropIdx = i;
        break;
      }
    }
    if (dropIdx === -1) break; // All remaining stops are must-see or saved programmes
    workingRemaining.splice(dropIdx, 1);
    rebuilt = rebuildRouteLegs(
      [...completedStops, ...workingRemaining],
      startGalleryId,
      accessibleOnly,
    );
  }

  const updatedRoute: ScenicRoute = {
    ...beforeRoute,
    route_id: `rt_${crypto.randomBytes(5).toString('hex')}`,
    generated_at: new Date().toISOString(),
    total_estimated_min: rebuilt.totalEstimatedMin,
    total_walk_min: rebuilt.totalWalkMin,
    total_walk_distance_m: rebuilt.totalWalkDistanceM,
    accessible_only: accessibleOnly,
    stops: rebuilt.stops,
    closing_time_capped: closingTimeCapped,
    preserved_completed_count: completedStops.length,
  };

  offer.status = 'accepted';
  offer.responded_at = new Date().toISOString();
  recordRedirect(offer.target_gallery_id, record.session.session_id);

  record.route = updatedRoute;
  const routeDiff = computeRouteDiff(beforeRoute, updatedRoute);

  return {
    ok: true,
    offer,
    route: updatedRoute,
    routeDiff,
  };
}

export type DeclineHookResult =
  | { ok: true; offer: DiscoveryHookOffer; route: ScenicRoute | null }
  | { ok: false; status: 404 | 409; error: string };

/**
 * Declines a suggested discovery hook without altering the visitor's itinerary.
 */
export function declineDiscoveryHook(
  record: SessionRecord,
  offerId: string,
): DeclineHookResult {
  const offer = record.discovery_hooks.find((o) => o.offer_id === offerId);
  if (!offer) {
    return { ok: false, status: 404, error: 'Discovery hook offer not found' };
  }

  if (offer.status === 'accepted' || offer.status === 'completed') {
    return {
      ok: false,
      status: 409,
      error: `Discovery hook offer cannot be declined because its status is '${offer.status}'`,
    };
  }

  if (offer.status !== 'declined') {
    offer.status = 'declined';
    offer.responded_at = new Date().toISOString();
    releaseRedirect(offer.target_gallery_id, record.session.session_id);
  }

  return {
    ok: true,
    offer,
    route: record.route,
  };
}

/**
 * Awards completion-gated bonus points and reveals the historical answer when
 * the visitor verifies arrival or check-in at an accepted discovery hook's target gallery.
 *
 * Uses `awardPointsIdempotent` with key `discovery-hook:<target_gallery_id>` so duplicate
 * rewards for the same gallery are impossible.
 */
export function completeAcceptedHookIfMatched(
  record: SessionRecord,
  galleryId: string,
): CompletedDiscoveryHookSummary | undefined {
  const acceptedOffer = record.discovery_hooks.find(
    (o) => o.status === 'accepted' && o.target_gallery_id === galleryId,
  );
  if (!acceptedOffer) return undefined;

  const definition = SEED_DISCOVERY_HOOKS.find((d) => d.hook_id === acceptedOffer.hook_id);
  const reveal = definition?.arrival_reveal ?? acceptedOffer.historical_connection;

  const grant = awardPointsIdempotent(record, {
    idempotency_key: `discovery-hook:${acceptedOffer.target_gallery_id}`,
    type: 'discovery_hook',
    target_id: acceptedOffer.target_gallery_id,
    points: acceptedOffer.bonus_points,
  });

  acceptedOffer.status = 'completed';
  acceptedOffer.completed_at = new Date().toISOString();
  acceptedOffer.arrival_reveal = reveal;
  acceptedOffer.points_awarded = grant.awarded;

  releaseRedirect(acceptedOffer.target_gallery_id, record.session.session_id);

  return {
    offer_id: acceptedOffer.offer_id,
    target_gallery_id: acceptedOffer.target_gallery_id,
    target_gallery_name: acceptedOffer.target_gallery_name,
    arrival_reveal: reveal,
    bonus_points_awarded: grant.awarded,
    already_claimed: grant.alreadyClaimed,
  };
}
