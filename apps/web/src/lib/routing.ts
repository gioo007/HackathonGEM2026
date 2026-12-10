import { SEED_ARTIFACTS, SEED_GALLERIES, SEED_QUESTS } from '@/data/seed';
import { formatCrowdSourceLabel } from '@/lib/crowd';
import {
  formatMinutesAsClock,
  getClosingMinutesForDay,
} from '@/lib/museumHours';
import {
  computeWalkLeg,
  toSharedGalleryId,
} from '@/lib/seedGraph';
import type {
  Artifact,
  CrowdSnapshot,
  ReplanChange,
  ReplanSummary,
  Route,
  Stop,
  UnfitMustSee,
  Visitor,
} from '@/lib/types';

/**
 * Client-side scenic routing engine backed by the shared GEM gallery graph
 * (packages/shared/src/seed/galleries.json).
 *
 * Guarantees:
 * - Walk minutes, metres, floor transfers (2 min/floor lift, 1 min/floor stairs),
 *   step-free status, and seating flags come directly from the seed graph edges.
 * - Stop 1 is Ramses II at the entrance (or preserved completed stops first).
 * - Must-see artifacts are pinned before optional stops and never dropped silently:
 *   any must-see that cannot fit the time budget or closing time is listed in `unfitMustSees`.
 * - Crowd rerouting moves busy optional galleries later and never defers or drops a must-see.
 * - Closing-time guardrail stops adding stops once the museum is about to close.
 */

const CONGESTION_THRESHOLD = 0.7;

const MUST_SEE_PRIORITY: readonly string[] = [
  'art-ramses-ii',
  'art-tut-mask',
  'art-hatshepsut-sphinx',
  'art-khufu-boat',
  'art-pyramids-vista',
  'art-tut-throne',
  'art-royal-dyad',
];

const INTEREST_ARTIFACT_MAP: Record<string, string[]> = {
  highlights: [
    'art-ramses-ii',
    'art-hatshepsut-sphinx',
    'art-khufu-boat',
    'art-tut-mask',
    'art-royal-dyad',
    'art-pyramids-vista',
    'art-menkaure-triad',
  ],
  royalty: [
    'art-ramses-ii',
    'art-hatshepsut-sphinx',
    'art-tut-mask',
    'art-tut-throne',
    'art-royal-dyad',
    'art-menkaure-triad',
  ],
  architecture: [
    'art-ramses-ii',
    'art-senusret-pillars',
    'art-khufu-boat',
    'art-menkaure-triad',
    'art-pyramids-vista',
  ],
  'daily-life': [
    'art-ramses-ii',
    'art-scribe-models',
    'art-senet-board',
    'art-artisan-ostracon',
    'art-pyramids-vista',
  ],
  'quiet-gems': [
    'art-ramses-ii',
    'art-khufu-boat',
    'art-scribe-models',
    'art-hathor-sistrum',
    'art-book-of-dead',
    'art-pyramids-vista',
  ],
  family: [
    'art-ramses-ii',
    'art-hologram-kv62',
    'art-scribe-models',
    'art-khufu-boat',
    'art-tut-mask',
    'art-senet-board',
  ],
  afterlife: [
    'art-ramses-ii',
    'art-tut-mask',
    'art-tut-throne',
    'art-book-of-dead',
    'art-khufu-boat',
  ],
  photography: [
    'art-ramses-ii',
    'art-hatshepsut-sphinx',
    'art-khufu-boat',
    'art-pyramids-vista',
    'art-fayoum-portrait',
  ],
};

const STOP_REASONS: Record<string, string> = {
  'art-ramses-ii': 'Welcome in the sunlit Grand Hall at the entrance.',
  'art-hatshepsut-sphinx': 'A natural ascent up the Grand Staircase toward the upper galleries.',
  'art-senusret-pillars': 'White limestone portraits lining the mid-tier staircase.',
  'art-khufu-boat': 'Quiet skylit pavilion holding 4,600 years of nail-free cedar shipcraft.',
  'art-menkaure-triad': 'Connects the Giza plateau outside with the builders’ stone tools.',
  'art-scribe-models': 'Painted wooden Nile scenes showing everyday life along the river.',
  'art-tut-mask': 'Locked must-see: the golden funerary mask of Tomb KV62.',
  'art-tut-throne': 'Locked must-see: royal craftsmanship beside Tutankhamun’s mask.',
  'art-royal-dyad': 'New Kingdom royal statuary along the far limestone wall of Gallery 4.',
  'art-pyramids-vista': 'Glass terrace framing all three Giza Pyramids before you descend.',
  'art-hologram-kv62': 'Short visual 3D tomb reconstruction tailored for families.',
  'art-senet-board': 'An ancient 30-square board game in the family pavilion.',
  'art-hathor-sistrum': 'A quiet side alcove tucked just off the Grand Hall.',
  'art-book-of-dead': 'Dimmed, calm conservation gallery with illuminated scrolls.',
  'art-artisan-ostracon': 'Limestone sketches drawn by the royal tomb builders themselves.',
  'art-fayoum-portrait': 'Wax portraits beside the quiet Greco-Roman galleries.',
};

const SIDE_AREA_ARTIFACT_IDS = new Set([
  'art-hathor-sistrum',
  'art-book-of-dead',
  'art-artisan-ostracon',
  'art-fayoum-portrait',
]);

export function isStepFreeVisitor(needs: Visitor['needs']): boolean {
  return (
    needs.includes('wheelchair') ||
    needs.includes('stepFree') ||
    needs.includes('avoidStairs')
  );
}

export function buildAccessibilityNote(
  needs: Visitor['needs'],
  stops: Stop[],
): string | undefined {
  if (!needs || needs.length === 0) return undefined;
  const parts: string[] = [];

  if (isStepFreeVisitor(needs)) {
    const allStepFree = stops.length > 0 && stops.every((s) => s.stepFreeVerified !== false);
    if (allStepFree) {
      parts.push('Step-free verified on every leg via lifts and ramps');
    }
  }
  if (needs.includes('lowSensory')) {
    const quietCount = stops.filter((s) => s.isQuietGallery).length;
    parts.push(`quiet galleries prioritized (${quietCount} of ${stops.length} stops in low-noise halls)`);
  }
  if (needs.includes('avoidStairs') || needs.includes('wheelchair')) {
    const seatingCount = stops.filter((s) => s.hasSeating).length;
    if (seatingCount > 0) {
      parts.push(`seating available along ${seatingCount} of ${stops.length} stops`);
    }
  }

  if (parts.length === 0) return undefined;
  const joined = parts.join('; ');
  return joined.charAt(0).toUpperCase() + joined.slice(1) + '.';
}

/**
 * Rebuilds exact graph walk legs, floor transfers, clock times, and totals
 * for any ordered list of artifacts. Used by initial plan, replan, manual swaps,
 * and discovery hook insertion so there is always ONE source of walk minutes & metres.
 */
export function buildStopsFromArtifacts(params: {
  artifacts: Artifact[];
  crowd: CrowdSnapshot;
  accessibleOnly: boolean;
  startTimeMinutes: number;
  deferredArtifactIds?: Set<string>;
  discoveryArtifactIds?: Set<string>;
}): {
  stops: Stop[];
  walkMinutes: number;
  lookMinutes: number;
  totalMinutes: number;
  walkingMetres: number;
} {
  const {
    artifacts,
    crowd,
    accessibleOnly,
    startTimeMinutes,
    deferredArtifactIds = new Set<string>(),
    discoveryArtifactIds = new Set<string>(),
  } = params;

  let cursorMin = startTimeMinutes;
  let prevSharedGalleryId = 'grand-hall';

  const stops: Stop[] = artifacts.map((art, index) => {
    const sharedGalleryId = toSharedGalleryId(art.galleryId, art.id);
    const leg =
      index === 0 && sharedGalleryId === 'grand-hall'
        ? {
            walkMinutes: 0,
            corridorWalkMinutes: 0,
            distanceM: 0,
            galleryPath: ['grand-hall'],
            floorTransfer: undefined,
            stepFreeVerified: true,
            hasSeating: true,
          }
        : computeWalkLeg(prevSharedGalleryId, sharedGalleryId, accessibleOnly);

    cursorMin += leg.walkMinutes;
    const stopStart = formatMinutesAsClock(cursorMin);
    cursorMin += art.minutes;
    prevSharedGalleryId = sharedGalleryId;

    const matchingQuest = SEED_QUESTS.find((q) => q.artifactId === art.id);
    const gallery = SEED_GALLERIES.find((g) => g.id === art.galleryId);
    const occ = crowd.galleries[art.galleryId]?.occupancy;
    const deferred = deferredArtifactIds.has(art.id);
    const isDiscovery = discoveryArtifactIds.has(art.id);

    const reason = isDiscovery
      ? `Added from your discovery question: ${art.shortNote}`
      : deferred
        ? 'Moved later in your plan because this gallery is busy.'
        : STOP_REASONS[art.id] ?? art.shortNote;

    return {
      id: `stop-${index + 1}-${art.id}`,
      order: index + 1,
      artifactId: art.id,
      galleryId: art.galleryId,
      sharedGalleryId,
      startTime: stopStart,
      minutes: art.minutes,
      walkingMinutesFromPrevious: leg.walkMinutes,
      walkDistanceM: leg.distanceM,
      floorTransfer: leg.floorTransfer,
      stepFreeVerified: leg.stepFreeVerified,
      hasSeating: Boolean(leg.hasSeating || gallery?.accessibility.seating),
      mustSee: art.mustSee,
      isQuietGallery: Boolean(gallery?.accessibility.quiet),
      isDiscoveryDetour: isDiscovery || undefined,
      deferredDueToCrowd: deferred || undefined,
      reason,
      questId: matchingQuest?.id,
      isSideArea: SIDE_AREA_ARTIFACT_IDS.has(art.id),
      crowdAtArrival: occ,
    };
  });

  const walkMinutes = stops.reduce((sum, s) => sum + s.walkingMinutesFromPrevious, 0);
  const lookMinutes = stops.reduce((sum, s) => sum + s.minutes, 0);
  const walkingMetres = stops.reduce((sum, s) => sum + (s.walkDistanceM ?? 0), 0);

  return {
    stops,
    walkMinutes,
    lookMinutes,
    totalMinutes: walkMinutes + lookMinutes,
    walkingMetres,
  };
}

function galleryNameOf(galleryId: string): string {
  return SEED_GALLERIES.find((g) => g.id === galleryId)?.name ?? galleryId;
}

export function generateScenicRoute(params: {
  visitor: Visitor;
  crowd: CrowdSnapshot;
  startTimeMinutes?: number;
  maxMinutes?: number;
  dayOfWeek?: number;
  pinnedGalleryIds?: string[];
  excludedArtifactIds?: string[];
  completedArtifactIds?: string[];
}): { route: Route; rerouteReason?: string } {
  const { visitor, crowd } = params;
  const requestedBudget = Math.max(25, params.maxMinutes ?? visitor.timeAvailableMinutes ?? 120);
  const startClock = params.startTimeMinutes ?? 10 * 60 + 30; // 10:30 opening demo state
  const closingMinutes = getClosingMinutesForDay(params.dayOfWeek);
  const remainingUntilClose = Math.max(25, closingMinutes - startClock);
  const closingTimeCapped = remainingUntilClose < requestedBudget;
  const budget = Math.min(requestedBudget, remainingUntilClose);

  const accessibleOnly = isStepFreeVisitor(visitor.needs);
  const persona = visitor.pharaohMatch;
  const isQuietRoute = visitor.needs.includes('lowSensory') || Boolean(persona?.preferQuiet);
  const needsSeating = visitor.needs.includes('avoidStairs') || visitor.needs.includes('wheelchair');
  const excluded = new Set(params.excludedArtifactIds ?? []);
  const completedIds = new Set(params.completedArtifactIds ?? []);
  const interests = visitor.interests.length > 0 ? visitor.interests : ['highlights'];

  const preferredSet = new Set<string>();
  for (const tag of interests) {
    for (const id of INTEREST_ARTIFACT_MAP[tag] ?? []) {
      preferredSet.add(id);
    }
  }
  const personaPreferredSet = new Set<string>();
  for (const tag of persona?.boostInterests ?? []) {
    for (const id of INTEREST_ARTIFACT_MAP[tag] ?? []) {
      personaPreferredSet.add(id);
    }
  }
  const familySet = new Set(INTEREST_ARTIFACT_MAP.family ?? []);
  const hiddenGemsSet = new Set(INTEREST_ARTIFACT_MAP['quiet-gems'] ?? []);
  const pinned = new Set(params.pinnedGalleryIds ?? []);

  const ramses = SEED_ARTIFACTS.find((a) => a.id === 'art-ramses-ii')!;

  // 1. Completed stops are frozen at the head of the plan (never dropped).
  const chosen: Artifact[] = [];
  const chosenIds = new Set<string>();

  const pushArtifact = (art: Artifact) => {
    if (chosenIds.has(art.id)) return;
    chosen.push(art);
    chosenIds.add(art.id);
  };

  if (completedIds.has(ramses.id) || !excluded.has(ramses.id)) {
    pushArtifact(ramses);
  }
  for (const cid of completedIds) {
    const art = SEED_ARTIFACTS.find((a) => a.id === cid);
    if (art) pushArtifact(art);
  }

  // Helper to measure exact minutes used by current `chosen` sequence
  const measureMinutes = (list: Artifact[]): number => {
    let mins = 0;
    let prev = 'grand-hall';
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i]!;
      const sharedId = toSharedGalleryId(item.galleryId, item.id);
      const walk =
        i === 0 && sharedId === 'grand-hall'
          ? 0
          : computeWalkLeg(prev, sharedId, accessibleOnly).walkMinutes;
      mins += walk + item.minutes;
      prev = sharedId;
    }
    return mins;
  };

  let minutesUsed = measureMinutes(chosen);

  // 2. Pin must-see artifacts BEFORE optional stops. Any that cannot fit are recorded in unfitMustSees.
  const allMustSees = SEED_ARTIFACTS.filter((a) => a.mustSee).sort((a, b) => {
    const pa = MUST_SEE_PRIORITY.indexOf(a.id);
    const pb = MUST_SEE_PRIORITY.indexOf(b.id);
    return (pa === -1 ? 99 : pa) - (pb === -1 ? 99 : pb);
  });

  const unfitMustSees: UnfitMustSee[] = [];

  for (const art of allMustSees) {
    if (chosenIds.has(art.id)) continue;
    const prev = chosen.length > 0 ? chosen[chosen.length - 1]! : ramses;
    const prevShared = toSharedGalleryId(prev.galleryId, prev.id);
    const nextShared = toSharedGalleryId(art.galleryId, art.id);
    const leg = computeWalkLeg(prevShared, nextShared, accessibleOnly);
    const needed = leg.walkMinutes + art.minutes;

    if (minutesUsed + needed <= budget) {
      pushArtifact(art);
      minutesUsed += needed;
    } else {
      const reason = closingTimeCapped
        ? `Needs ${needed} min (${leg.walkMinutes} min walk + ${art.minutes} min look), which runs past closing time.`
        : `Needs ${needed} min (${leg.walkMinutes} min walk + ${art.minutes} min look) and does not fit your ${budget} min budget.`;
      unfitMustSees.push({
        artifactId: art.id,
        artifactName: art.name,
        galleryId: art.galleryId,
        galleryName: galleryNameOf(art.galleryId),
        requiredMinutes: needed,
        reason,
      });
    }
  }

  // 3. Fill remaining budget with highest-scoring optional stops
  const optionalCandidates = SEED_ARTIFACTS.filter(
    (a) => !a.mustSee && !chosenIds.has(a.id) && !excluded.has(a.id),
  );

  const scoreOptional = (art: Artifact): number => {
    let s = 0;
    if (preferredSet.has(art.id)) s += 10;
    if (personaPreferredSet.has(art.id)) s += 5;
    if (pinned.has(art.galleryId)) s += 8;
    if (visitor.groupType === 'family' && familySet.has(art.id)) s += 7;
    if (visitor.isReturning && hiddenGemsSet.has(art.id)) s += 6;
    if (persona?.falkPersona === 'facilitator' && familySet.has(art.id)) s += 4;
    if (
      persona?.falkPersona === 'professional-hobbyist' &&
      ['art-menkaure-triad', 'art-artisan-ostracon', 'art-book-of-dead', 'art-senusret-pillars'].includes(art.id)
    ) {
      s += 5;
    }
    if (persona?.falkPersona === 'explorer' && hiddenGemsSet.has(art.id)) s += 4;
    const gal = SEED_GALLERIES.find((g) => g.id === art.galleryId);
    if (isQuietRoute && gal?.accessibility.quiet) s += 8;
    if (isQuietRoute && gal && !gal.accessibility.quiet) s -= 4;
    if (needsSeating && gal?.accessibility.seating) s += 3;
    const occ = crowd.galleries[art.galleryId]?.occupancy ?? 0.35;
    if (isQuietRoute) s -= Math.round(occ * 12);
    return s;
  };

  optionalCandidates.sort((a, b) => scoreOptional(b) - scoreOptional(a));

  const maxStops =
    budget <= 35 ? 3 : budget <= 55 ? 4 : budget <= 85 ? 6 : budget <= 125 ? 8 : 9;

  for (const art of optionalCandidates) {
    if (chosen.length >= maxStops) break;
    const prev = chosen[chosen.length - 1]!;
    const prevShared = toSharedGalleryId(prev.galleryId, prev.id);
    const nextShared = toSharedGalleryId(art.galleryId, art.id);
    const leg = computeWalkLeg(prevShared, nextShared, accessibleOnly);
    const needed = leg.walkMinutes + art.minutes;
    if (minutesUsed + needed <= budget) {
      pushArtifact(art);
      minutesUsed += needed;
    }
  }

  // 4. Separate frozen head (Stop 1 + any completed stops) from planned tail
  const head = chosen.filter((a, idx) => idx === 0 || completedIds.has(a.id));
  const tail = chosen.filter((a, idx) => idx > 0 && !completedIds.has(a.id));

  // Order tail naturally by floor progression (0 -> 1 -> 2)
  const floorSortedTail = [...tail].sort((a, b) => {
    const fa = SEED_GALLERIES.find((g) => g.id === a.galleryId)?.floor ?? 1;
    const fb = SEED_GALLERIES.find((g) => g.id === b.galleryId)?.floor ?? 1;
    return fa - fb;
  });

  // 5. Crowd-aware reordering:
  // Only OPTIONAL stops in busy galleries (>= 0.70) are moved later.
  // Must-see stops are NEVER deferred or dropped due to crowd.
  const calmOrProtected: Artifact[] = [];
  const busyOptional: Artifact[] = [];
  const busyMustSeeGalleries: string[] = [];

  for (const art of floorSortedTail) {
    const occ = crowd.galleries[art.galleryId]?.occupancy ?? 0.35;
    const isBusy = occ >= CONGESTION_THRESHOLD;
    if (isBusy && art.mustSee) {
      const gName = galleryNameOf(art.galleryId);
      if (!busyMustSeeGalleries.includes(gName)) busyMustSeeGalleries.push(gName);
      calmOrProtected.push(art);
    } else if (isBusy && !art.mustSee) {
      busyOptional.push(art);
    } else {
      calmOrProtected.push(art);
    }
  }

  const orderedTail = [...calmOrProtected, ...busyOptional];
  const deferredIds = new Set(busyOptional.map((a) => a.id));
  const finalArtifacts = [...head, ...orderedTail];

  const built = buildStopsFromArtifacts({
    artifacts: finalArtifacts,
    crowd,
    accessibleOnly,
    startTimeMinutes: startClock,
    deferredArtifactIds: deferredIds,
  });

  // Build one honest crowd alert message when congestion affects the plan
  const sourceLabel = formatCrowdSourceLabel(crowd.status).toLowerCase();
  let crowdAlertMessage: string | undefined;

  if (busyOptional.length > 0) {
    const movedArt = busyOptional[0]!;
    const movedStop = built.stops.find((s) => s.artifactId === movedArt.id);
    const movedGalName = galleryNameOf(movedArt.galleryId);
    const keptNote =
      busyMustSeeGalleries.length > 0
        ? ` ${busyMustSeeGalleries.join(' and ')} ${busyMustSeeGalleries.length > 1 ? 'are' : 'is'} busy too, but ${busyMustSeeGalleries.length > 1 ? 'hold locked must-see stops and stay' : 'holds a locked must-see stop and stays'} in your plan.`
        : '';
    crowdAlertMessage = `${movedGalName} is busy (${sourceLabel}), so we moved it later to ${movedStop?.startTime ?? 'the end of your route'}.${keptNote}`;
  } else if (busyMustSeeGalleries.length > 0) {
    crowdAlertMessage = `${busyMustSeeGalleries.join(' and ')} ${busyMustSeeGalleries.length > 1 ? 'are' : 'is'} busy (${sourceLabel}), but ${busyMustSeeGalleries.length > 1 ? 'hold locked must-see stops, so they stay' : 'holds a locked must-see stop, so it stays'} in your plan.`;
  }

  const accessibilityNote = buildAccessibilityNote(visitor.needs, built.stops);

  const personaPhrase = persona
    ? ` Tuned for ${persona.name}${persona.falkLabel ? ` (${persona.falkLabel})` : ''}.`
    : '';

  const explainer = crowdAlertMessage
    ? crowdAlertMessage
    : isQuietRoute
      ? `A calmer scenic path favoring quiet galleries and lower-crowd stops.${personaPhrase}`
      : `A scenic ${built.stops.length}-stop arc from the Grand Hall up to the Giza Pyramids horizon.${personaPhrase}`;

  const explainerLong =
    `We ordered these ${built.stops.length} stops for discovery rather than shortest path, starting in the Grand Hall with Ramses II and climbing through the chronological galleries.` +
    (accessibilityNote ? ` ${accessibilityNote}` : '');

  return {
    route: {
      id: `route-${visitor.id}`,
      visitorId: visitor.id,
      stops: built.stops,
      totalMinutes: built.totalMinutes,
      walkMinutes: built.walkMinutes,
      lookMinutes: built.lookMinutes,
      walkingMetres: built.walkingMetres,
      explainer,
      explainerLong,
      crowdStatus: crowd.status,
      crowdAlertMessage,
      accessibilityNote,
      accessibleOnly,
      closingTimeCapped,
      unfitMustSees,
      startedAt: new Date().toISOString(),
    },
    rerouteReason: crowdAlertMessage,
  };
}

/**
 * Rule-based mid-visit replan with an explicit change log against the previous route.
 * Transparently matches visitor wording to deterministic rules (no fake AI claims).
 */
export function replanRouteFromPrompt(params: {
  visitor: Visitor;
  currentRoute: Route;
  crowd: CrowdSnapshot;
  prompt: string;
  completedArtifactIds: string[];
}): { route: Route; reason: string; replan: ReplanSummary } {
  const { visitor, currentRoute, crowd, prompt, completedArtifactIds } = params;
  const text = prompt.trim().toLowerCase();
  const completedSet = new Set(completedArtifactIds);

  const prevWalk =
    currentRoute.walkMinutes ??
    currentRoute.stops.reduce((s, st) => s + st.walkingMinutesFromPrevious, 0);
  const prevLook =
    currentRoute.lookMinutes ??
    currentRoute.stops.reduce((s, st) => s + st.minutes, 0);
  const prevTotal = currentRoute.totalMinutes || prevWalk + prevLook;

  let nextVisitor: Visitor = { ...visitor };
  let targetBudget = visitor.timeAvailableMinutes || prevTotal || 120;
  let minutesBehind: number | undefined;
  let ruleExplanation = '';

  const behindMatch = text.match(/(\d+)\s*(?:min|mins|minute|minutes|m)\s*(?:behind|late)/);
  const leftMatch = text.match(/(\d+)\s*(?:min|mins|minute|minutes|m)\s*(?:left|remaining|only)/);

  if (behindMatch) {
    minutesBehind = Math.max(10, Number(behindMatch[1]));
    targetBudget = Math.max(25, prevTotal - minutesBehind);
    ruleExplanation = `You are ${minutesBehind} min behind, so we trimmed the plan to fit ${targetBudget} min while protecting locked must-see stops.`;
  } else if (leftMatch) {
    targetBudget = Math.max(25, Number(leftMatch[1]));
    ruleExplanation = `Trimmed your plan to fit ${targetBudget} min left while protecting locked must-see stops.`;
  } else if (text.includes('behind') || text.includes('late')) {
    minutesBehind = 40;
    targetBudget = Math.max(25, prevTotal - 40);
    ruleExplanation = `You are 40 min behind, so we trimmed the plan to fit ${targetBudget} min while protecting locked must-see stops.`;
  } else if (text.includes('30') || text.includes('short') || text.includes('hurry') || text.includes('quick')) {
    targetBudget = 30;
    ruleExplanation = 'Trimmed your plan to a 30 min sprint while protecting locked must-see stops.';
  } else if (text.includes('tired') || text.includes('rest') || text.includes('sit') || text.includes('exhausted')) {
    nextVisitor = {
      ...visitor,
      needs: Array.from(new Set([...visitor.needs, 'stepFree', 'avoidStairs', 'lowSensory'])),
      interests: ['quiet-gems'],
    };
    targetBudget = Math.min(prevTotal, 55);
    ruleExplanation = 'Switched to step-free lifts, seating-equipped stops, and quieter galleries.';
  } else if (text.includes('kid') || text.includes('child') || text.includes('family')) {
    nextVisitor = {
      ...visitor,
      groupType: 'family',
      interests: ['family'],
    };
    targetBudget = Math.min(prevTotal, 60);
    ruleExplanation = 'Prioritized visual, family-friendly stops while protecting must-sees.';
  } else if (text.includes('famous') || text.includes('best') || text.includes('icon') || text.includes('tut')) {
    nextVisitor = {
      ...visitor,
      interests: ['highlights', 'royalty'],
    };
    targetBudget = Math.min(prevTotal, 75);
    ruleExplanation = 'Focused on locked must-see highlights within your time budget.';
  } else {
    minutesBehind = 30;
    targetBudget = Math.max(25, prevTotal - 30);
    ruleExplanation = `Shortened the plan to ${targetBudget} min matching "${prompt.trim()}".`;
  }

  const { route: generated } = generateScenicRoute({
    visitor: nextVisitor,
    crowd,
    maxMinutes: targetBudget,
    completedArtifactIds,
  });

  // Build explicit per-stop change log comparing previous stops vs new stops
  const beforeIndex = new Map(currentRoute.stops.map((s, idx) => [s.artifactId, idx]));
  const afterIndex = new Map(generated.stops.map((s, idx) => [s.artifactId, idx]));
  const changes: ReplanChange[] = [];

  for (let i = 0; i < generated.stops.length; i += 1) {
    const stop = generated.stops[i]!;
    const art = SEED_ARTIFACTS.find((a) => a.id === stop.artifactId);
    const name = art?.name ?? stop.artifactId;
    const galName = galleryNameOf(stop.galleryId);
    const was = beforeIndex.get(stop.artifactId);

    if (was === undefined) {
      changes.push({
        artifactId: stop.artifactId,
        artifactName: name,
        galleryName: galName,
        change: 'added',
        reason: 'Added because it fits your updated time and preferences.',
        mustSee: Boolean(stop.mustSee),
      });
    } else if (completedSet.has(stop.artifactId)) {
      changes.push({
        artifactId: stop.artifactId,
        artifactName: name,
        galleryName: galName,
        change: 'kept',
        reason: 'Kept: already visited.',
        mustSee: Boolean(stop.mustSee),
      });
    } else if (was !== i) {
      changes.push({
        artifactId: stop.artifactId,
        artifactName: name,
        galleryName: galName,
        change: 'moved',
        reason: stop.deferredDueToCrowd
          ? 'Moved later because this gallery is busy.'
          : i < was
            ? 'Moved earlier in the updated plan.'
            : 'Moved later to keep floor progression smooth.',
        mustSee: Boolean(stop.mustSee),
      });
    } else {
      changes.push({
        artifactId: stop.artifactId,
        artifactName: name,
        galleryName: galName,
        change: 'kept',
        reason: stop.mustSee
          ? 'Kept: locked must-see stop protected from the time cut.'
          : 'Kept: still fits your remaining time.',
        mustSee: Boolean(stop.mustSee),
      });
    }
  }

  for (const stop of currentRoute.stops) {
    if (!afterIndex.has(stop.artifactId)) {
      const art = SEED_ARTIFACTS.find((a) => a.id === stop.artifactId);
      const galName = galleryNameOf(stop.galleryId);
      const dropReason = minutesBehind
        ? stop.mustSee
          ? `Could not fit: you are ${minutesBehind} min behind and this stop needed more time than left.`
          : `Dropped because you are ${minutesBehind} min behind, so the plan was trimmed to what still fits.`
        : stop.mustSee
          ? `Could not fit within ${targetBudget} min.`
          : `Dropped so the plan fits your ${targetBudget} min budget.`;
      changes.push({
        artifactId: stop.artifactId,
        artifactName: art?.name ?? stop.artifactId,
        galleryName: galName,
        change: 'dropped',
        reason: dropReason,
        mustSee: Boolean(stop.mustSee),
      });
    }
  }

  const droppedCount = changes.filter((c) => c.change === 'dropped').length;
  const movedCount = changes.filter((c) => c.change === 'moved').length;
  const addedCount = changes.filter((c) => c.change === 'added').length;

  const headline =
    droppedCount === 0 && movedCount === 0 && addedCount === 0
      ? `Your plan still fits (${generated.totalMinutes} min), so no stops were dropped.`
      : `${droppedCount} dropped, ${movedCount} moved, ${addedCount} added — ${prevTotal} min → ${generated.totalMinutes} min.`;

  const replan: ReplanSummary = {
    prompt: prompt.trim(),
    minutesBehind,
    previousTotalMinutes: prevTotal,
    newTotalMinutes: generated.totalMinutes,
    previousWalkMinutes: prevWalk,
    newWalkMinutes: generated.walkMinutes ?? 0,
    previousLookMinutes: prevLook,
    newLookMinutes: generated.lookMinutes ?? 0,
    changes,
    unfitMustSees: generated.unfitMustSees ?? [],
    headline,
  };

  const finalRoute: Route = {
    ...generated,
    lastReplan: replan,
  };

  return {
    route: finalRoute,
    reason: ruleExplanation,
    replan,
  };
}
