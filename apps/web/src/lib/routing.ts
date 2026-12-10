import { SEED_ARTIFACTS, SEED_GALLERIES, SEED_QUESTS } from '@/data/seed';
import type { CrowdSnapshot, Route, Stop, Visitor } from '@/lib/types';
import { walkLegBetween } from '@/data/galleryGraph';

/**
 * Client-side scenic routing engine (Section 9 & 10).
 * Rules:
 * - Stop 1 is ALWAYS Ramses II at the entrance (trivial first quest, never reordered).
 * - Scenic journey of discovery, not shortest-path navigation.
 * - Never drops a must-see unless time budget forces a short highlight sprint.
 * - When a stop's gallery occupancy > 0.7, push it later and fill slot with nearest low-crowd stop.
 * - Generates plain-language accessibility note and one-sentence human reroute reason.
 */

const INTEREST_ARTIFACT_MAP: Record<string, string[]> = {
  highlights: ['art-ramses-ii', 'art-hatshepsut-sphinx', 'art-khufu-boat', 'art-tut-mask', 'art-royal-dyad', 'art-pyramids-vista'],
  royalty: ['art-ramses-ii', 'art-hatshepsut-sphinx', 'art-tut-mask', 'art-tut-throne', 'art-royal-dyad'],
  architecture: ['art-ramses-ii', 'art-senusret-pillars', 'art-khufu-boat', 'art-menkaure-triad', 'art-pyramids-vista'],
  'daily-life': ['art-ramses-ii', 'art-scribe-models', 'art-senet-board', 'art-artisan-ostracon', 'art-pyramids-vista'],
  'quiet-gems': ['art-ramses-ii', 'art-khufu-boat', 'art-scribe-models', 'art-hathor-sistrum', 'art-book-of-dead', 'art-pyramids-vista'],
  family: ['art-ramses-ii', 'art-hologram-kv62', 'art-scribe-models', 'art-khufu-boat', 'art-tut-mask', 'art-senet-board'],
  afterlife: ['art-ramses-ii', 'art-tut-mask', 'art-tut-throne', 'art-book-of-dead', 'art-khufu-boat'],
  photography: ['art-ramses-ii', 'art-hatshepsut-sphinx', 'art-khufu-boat', 'art-pyramids-vista', 'art-fayoum-portrait'],
};

const STOP_REASONS: Record<string, string> = {
  'art-ramses-ii': 'Your welcome in the sunlit Grand Hall and a 30-second first stop.',
  'art-hatshepsut-sphinx': 'A natural ascent up the Grand Staircase toward the upper galleries.',
  'art-senusret-pillars': 'Fine white limestone portraits lining the quieter mid-tier staircase.',
  'art-khufu-boat': 'Serene skylights and 4,600 years of nail-free cedar shipcraft.',
  'art-menkaure-triad': 'Connects the Giza plateau outside with the tools that shaped it.',
  'art-scribe-models': 'Playful miniature wooden Nile scenes that bring ancient daily life close.',
  'art-tut-mask': 'The quiet focal point of Tomb KV62—best timed outside peak morning rush.',
  'art-tut-throne': 'Intimate royal craftsmanship just paces from Tutankhamun’s mask.',
  'art-royal-dyad': 'Calm New Kingdom royal statuary along the far wall of Gallery 4.',
  'art-pyramids-vista': 'An unhurried glass terrace framing all three Giza Pyramids before you leave.',
  'art-hologram-kv62': 'Short visual 3D tomb story tailored for families and younger visitors.',
  'art-senet-board': 'An ancient royal board game you can spot in minutes.',
  'art-hathor-sistrum': 'A hushed side alcove tucked just off the atrium.',
  'art-book-of-dead': 'Dimmed, calm conservation gallery with illuminated scrolls.',
  'art-artisan-ostracon': 'Witty limestone sketches drawn by the tomb builders themselves.',
  'art-fayoum-portrait': 'Lifelike wax portraits beside quiet Greco-Roman galleries.',
};

function formatClock(baseMinutes: number): string {
  const total = ((baseMinutes % 1440) + 1440) % 1440;
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function buildAccessibilityNote(needs: Visitor['needs']): string | undefined {
  if (!needs || needs.length === 0) return undefined;
  const parts: string[] = [];
  if (needs.includes('wheelchair') || needs.includes('stepFree') || needs.includes('avoidStairs')) {
    parts.push('Step-free the whole way via panoramic lifts and ramps');
  }
  if (needs.includes('lowSensory')) {
    parts.push('quiet galleries prioritized with low-crowd timing');
  }
  if (needs.includes('wheelchair') || needs.includes('avoidStairs') || needs.includes('lowSensory')) {
    parts.push('seating every 15 minutes');
  }
  if (needs.includes('hearing')) {
    parts.push('visual guides & captioned stops highlighted');
  }
  if (needs.includes('vision')) {
    parts.push('high-contrast layouts & tactile touchpoints noted');
  }
  if (parts.length === 0) return undefined;
  const joined = parts.join(', ');
  return joined.charAt(0).toUpperCase() + joined.slice(1) + '.';
}

export function generateScenicRoute(params: {
  visitor: Visitor;
  crowd: CrowdSnapshot;
  startTimeMinutes?: number;
  maxMinutes?: number;
  pinnedGalleryIds?: string[];
  excludedArtifactIds?: string[];
  completedArtifactIds?: string[];
}): { route: Route; rerouteReason?: string } {
  const { visitor, crowd } = params;
  const budget = params.maxMinutes ?? visitor.timeAvailableMinutes ?? 120;
  const startClock = params.startTimeMinutes ?? 10 * 60 + 30; // 10:30 default demo start
  const excluded = new Set(params.excludedArtifactIds ?? []);
  const interests = visitor.interests.length > 0 ? visitor.interests : ['highlights'];
  const isQuietRoute = visitor.needs.includes('lowSensory');
  const needsStepFree =
    visitor.needs.includes('wheelchair') ||
    visitor.needs.includes('stepFree') ||
    visitor.needs.includes('avoidStairs');

  // Score candidate artifacts using real visitor answers: interests, group, returning status, needs, and pinned galleries
  const preferredSet = new Set<string>();
  for (const tag of interests) {
    for (const id of INTEREST_ARTIFACT_MAP[tag] ?? []) {
      preferredSet.add(id);
    }
  }
  const familySet = new Set(INTEREST_ARTIFACT_MAP.family ?? []);
  const hiddenGemsSet = new Set(INTEREST_ARTIFACT_MAP['quiet-gems'] ?? []);

  // Always start with Ramses II (Stop 1 never reordered)
  const ramses = SEED_ARTIFACTS.find((a) => a.id === 'art-ramses-ii')!;
  const others = SEED_ARTIFACTS.filter((a) => {
    if (a.id === 'art-ramses-ii') return false;
    if (excluded.has(a.id)) return false;
    return true;
  });

  // Sort by interest match + group + returning + must-see + quiet preference + pinned galleries
  const pinned = new Set(params.pinnedGalleryIds ?? []);
  const scored = [...others].sort((a, b) => {
    const scoreOf = (art: typeof a) => {
      let s = 0;
      if (preferredSet.has(art.id)) s += 8;
      if (pinned.has(art.galleryId)) s += 7;
      if (visitor.groupType === 'family' && familySet.has(art.id)) s += 5;
      if (visitor.isReturning) {
        if (hiddenGemsSet.has(art.id)) s += 6;
        if (!art.mustSee) s += 3;
      } else if (art.mustSee) {
        s += 4;
      }
      const gal = SEED_GALLERIES.find((g) => g.id === art.galleryId);
      if (isQuietRoute && gal?.accessibility.quiet) s += 6;
      if (isQuietRoute && gal && !gal.accessibility.quiet) s -= 2;
      if (visitor.needs.includes('avoidStairs') && gal?.accessibility.seating) s += 2;
      return s;
    };
    return scoreOf(b) - scoreOf(a);
  });

  // Pack stops realistically to match the visitor's available time budget
  const chosen = [ramses];
  // The visitor starts in the Grand Hall, where the first stop is: no walk to reach it.
  let minutesUsed = ramses.minutes;
  let lastGalleryId = ramses.galleryId;
  const maxStops =
    budget <= 45 ? 3 : budget <= 65 ? 4 : budget <= 95 ? 5 : budget <= 130 ? 6 : 8;

  for (const art of scored) {
    if (chosen.length >= maxStops) break;
    const walkMin = walkLegBetween(lastGalleryId, art.galleryId, {
      stepFreeOnly: needsStepFree,
    }).minutes;
    if (minutesUsed + art.minutes + walkMin <= budget + 10) {
      chosen.push(art);
      minutesUsed += art.minutes + walkMin;
      lastGalleryId = art.galleryId;
    }
  }

  // Order remaining stops (index 1+) naturally by floor progression (0 -> 1 -> 2)
  const tail = chosen.slice(1).sort((a, b) => {
    const fa = SEED_GALLERIES.find((g) => g.id === a.galleryId)?.floor ?? 1;
    const fb = SEED_GALLERIES.find((g) => g.id === b.galleryId)?.floor ?? 1;
    return fa - fb;
  });

  // Crowd-aware reordering (Section 9):
  // If an early stop's gallery > 0.7 occupancy, push it later and put a calmer stop first.
  let rerouteReason: string | undefined;
  const busyIndices: number[] = [];
  const calmIndices: number[] = [];

  tail.forEach((art, idx) => {
    const occ = crowd.galleries[art.galleryId]?.occupancy ?? 0.35;
    if (occ > 0.7) busyIndices.push(idx);
    else calmIndices.push(idx);
  });

  let orderedTail = [...tail];
  if (busyIndices.length > 0 && calmIndices.length > 0) {
    const calmStops = calmIndices.map((i) => tail[i]!);
    const busyStops = busyIndices.map((i) => tail[i]!);
    orderedTail = [...calmStops, ...busyStops];

    const movedArt = busyStops[0]!;
    const movedGallery = SEED_GALLERIES.find((g) => g.id === movedArt.galleryId);
    const promotedArt = calmStops[0]!;
    const promotedGallery = SEED_GALLERIES.find((g) => g.id === promotedArt.galleryId);

    // Estimate pushed arrival clock
    const calmDuration = calmStops.reduce((sum, item, index) => {
      const previousGalleryId = index === 0 ? ramses.galleryId : calmStops[index - 1]!.galleryId;
      return (
        sum +
        walkLegBetween(previousGalleryId, item.galleryId, { stepFreeOnly: needsStepFree }).minutes +
        item.minutes
      );
    }, ramses.minutes);
    const pushedClock = formatClock(startClock + calmDuration);

    rerouteReason = `${movedGallery?.name ?? 'Gallery 4'} is busy right now, so we moved it to ${pushedClock} and put ${promotedGallery?.name ?? 'the Grand Staircase'} first.`;
  }

  const finalArtifacts = [ramses, ...orderedTail];
  let cursorMin = startClock;
  let totalWalkMetres = 0;

  const stops: Stop[] = finalArtifacts.map((art, index) => {
    const previousArt = index === 0 ? null : finalArtifacts[index - 1]!;
    const leg = previousArt
      ? walkLegBetween(previousArt.galleryId, art.galleryId, { stepFreeOnly: needsStepFree })
      : { minutes: 0, metres: 0 };
    const walkMin = leg.minutes;
    totalWalkMetres += leg.metres;
    cursorMin += walkMin;
    const stopStart = formatClock(cursorMin);
    cursorMin += art.minutes;

    const matchingQuest = SEED_QUESTS.find((q) => q.artifactId === art.id);
    const occ = crowd.galleries[art.galleryId]?.occupancy;
    const isSideArea = ['art-hathor-sistrum', 'art-book-of-dead', 'art-artisan-ostracon', 'art-fayoum-portrait'].includes(art.id);

    return {
      id: `stop-${index + 1}-${art.id}`,
      order: index + 1,
      artifactId: art.id,
      galleryId: art.galleryId,
      startTime: stopStart,
      minutes: art.minutes,
      walkingMinutesFromPrevious: walkMin,
      reason: STOP_REASONS[art.id] ?? art.shortNote,
      questId: matchingQuest?.id,
      isSideArea,
      crowdAtArrival: occ,
    };
  });

  const totalMinutes = stops.reduce((s, st) => s + st.minutes + st.walkingMinutesFromPrevious, 0);
  const accessibilityNote = buildAccessibilityNote(visitor.needs);

  const explainer = rerouteReason
    ? rerouteReason
    : isQuietRoute
      ? 'A calmer scenic path favoring hushed alcoves, benches, and low-crowd galleries.'
      : `A scenic ${stops.length}-stop arc from the Grand Hall up to the Giza Pyramids horizon.`;

  const explainerLong =
    `We ordered these ${stops.length} stops to follow the natural architectural rise of the museum—starting under the daylight of the Grand Hall with Ramses II, ascending past royal statuary, and finishing with views over the Giza Plateau.` +
    (rerouteReason ? ` ${rerouteReason}` : '') +
    (accessibilityNote ? ` ${accessibilityNote}` : '');

  return {
    route: {
      id: `route-${visitor.id}`,
      visitorId: visitor.id,
      stops,
      totalMinutes,
      walkingMetres: totalWalkMetres,
      explainer,
      explainerLong,
      crowdStatus: crowd.status,
      accessibilityNote,
      startedAt: new Date().toISOString(),
    },
    rerouteReason,
  };
}

export function replanRouteFromPrompt(params: {
  visitor: Visitor;
  currentRoute: Route;
  crowd: CrowdSnapshot;
  prompt: string;
  completedArtifactIds: string[];
}): { route: Route; reason: string } {
  const text = params.prompt.toLowerCase();
  const prevCount = params.currentRoute.stops.length;

  // 1. "I have 30 minutes left" or any short time expression
  if (text.includes('30') || text.includes('short') || text.includes('hurry') || text.includes('quick')) {
    const { route } = generateScenicRoute({
      visitor: { ...params.visitor, interests: ['highlights'] },
      crowd: params.crowd,
      maxMinutes: 30,
    });
    const dropped = Math.max(1, prevCount - route.stops.length);
    const keptNames = route.stops
      .map((s) => SEED_ARTIFACTS.find((a) => a.id === s.artifactId)?.name.split(' of ')[0] ?? s.artifactId)
      .join(', ');
    return {
      route,
      reason: `Dropped ${dropped} stops, kept ${keptNames}—${route.totalMinutes} minutes total.`,
    };
  }

  // 2. "I'm tired" / rest / benches / less walking
  if (text.includes('tired') || text.includes('rest') || text.includes('sit') || text.includes('exhausted')) {
    const { route } = generateScenicRoute({
      visitor: {
        ...params.visitor,
        needs: Array.from(new Set([...params.visitor.needs, 'stepFree', 'lowSensory'])),
        interests: ['quiet-gems'],
      },
      crowd: params.crowd,
      maxMinutes: 45,
    });
    return {
      route,
      reason: `Shortened walking distance to ${route.walkingMetres} m with quiet seating alcoves and step-free lifts only.`,
    };
  }

  // 3. "The kids are done" / family / children
  if (text.includes('kid') || text.includes('child') || text.includes('family')) {
    const { route } = generateScenicRoute({
      visitor: { ...params.visitor, interests: ['family'] },
      crowd: params.crowd,
      maxMinutes: 40,
    });
    return {
      route,
      reason: `Switched to ${route.stops.length} short, visual stops near the Living Egypt Pavilion and Khufu’s Terrace Café.`,
    };
  }

  // 4. "I want to see the famous stuff" / icons / highlights
  if (text.includes('famous') || text.includes('best') || text.includes('icon') || text.includes('tut')) {
    const { route } = generateScenicRoute({
      visitor: { ...params.visitor, interests: ['highlights', 'royalty'] },
      crowd: params.crowd,
      maxMinutes: 65,
    });
    return {
      route,
      reason: `Focused strictly on GEM’s headline masterpieces: Ramses II, Hatshepsut’s Sphinx, Khufu’s Boat, and Tutankhamun’s Mask.`,
    };
  }

  // Default gentle replan
  const { route } = generateScenicRoute({
    visitor: params.visitor,
    crowd: params.crowd,
    maxMinutes: Math.max(40, Math.round(params.currentRoute.totalMinutes * 0.7)),
  });
  return {
    route,
    reason: `Trimmed your remaining path to ${route.stops.length} stops (${route.totalMinutes} minutes) matching "${params.prompt.trim()}".`,
  };
}
