import crypto from 'node:crypto';
import {
  SEED_ARTIFACTS,
  SEED_GALLERIES,
  isMustSeeGallery,
  SEED_PHARAOH_ARCHETYPES,
  SEED_PROGRAMMES,
  type GalleryNode,
  type RouteDiff,
  type RouteStop,
  type ScenicRoute,
  type VisitorSession,
} from '@gem/shared';
import { crowdCameraAdapter } from '../adapters/crowdCameraAdapter.js';
import { computeReachableGalleries, findShortestGalleryPath } from './graphPathfinder.js';
import { computeFloorTransfer, floorTransferMinutes } from './walkLeg.js';

export interface RouteGenerationOverrides {
  time_budget_min?: number;
  prefer_rest_breaks?: boolean;
  boost_kids_holograms?: boolean;
  strict_avoid_crowds?: boolean;
  force_step_free?: boolean;
  boost_hidden_gems?: boolean;
  exclude_gallery_ids?: string[];
  current_time_hhmm?: string;
}

const CONGESTION_THRESHOLD = 0.78;
const GEM_OPEN_MINUTE = 8 * 60; // 08:00 EET
const GEM_CLOSE_MINUTE = 21 * 60; // 21:00 EET
const MAX_STOPS = 6;

/**
 * Computes effective remaining minutes before GEM closing time.
 * Only caps the visitor's budget during active museum operating hours (08:00-20:55)
 * or when an explicit `current_time_hhmm` is supplied (so off-hours testing still works).
 */
export function resolveClosingTimeBudget(
  requestedBudgetMin: number,
  currentTimeHhmm?: string,
): { effectiveBudgetMin: number; closingTimeCapped: boolean } {
  let minuteOfDay: number | null = null;

  if (currentTimeHhmm) {
    const match = currentTimeHhmm.match(/^(\d{1,2}):(\d{2})$/);
    if (match) {
      const h = Number(match[1]);
      const m = Number(match[2]);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        minuteOfDay = h * 60 + m;
      }
    }
  } else {
    const now = new Date();
    const currentMin = now.getHours() * 60 + now.getMinutes();
    if (currentMin >= GEM_OPEN_MINUTE && currentMin < GEM_CLOSE_MINUTE) {
      minuteOfDay = currentMin;
    }
  }

  if (minuteOfDay === null) {
    return { effectiveBudgetMin: requestedBudgetMin, closingTimeCapped: false };
  }

  const remainingUntilClose = Math.max(15, GEM_CLOSE_MINUTE - minuteOfDay);
  if (remainingUntilClose < requestedBudgetMin) {
    return { effectiveBudgetMin: remainingUntilClose, closingTimeCapped: true };
  }

  return { effectiveBudgetMin: requestedBudgetMin, closingTimeCapped: false };
}

/**
 * OWNER: Backend Dev B (V3: AI Scenic Route Engine)
 * Features:
 * - Scenic discovery scoring (sightlines, theme/interest/Pharaoh fit, family holograms, hidden gems)
 * - Exact Dijkstra walking minutes & distance between consecutive stops with strict step-free filtering
 * - Hardcoded crowd heatmap deferral (moves congested galleries to later slots automatically)
 * - Pre-visit saved programme slotting (`session.saved_programme_ids`)
 * - Preserves already-completed stops during mid-visit replanning
 * - GEM museum closing-time guardrail
 */
export function generateScenicRoute(
  session: VisitorSession,
  overrides: RouteGenerationOverrides = {},
  existingRoute?: ScenicRoute | null,
): ScenicRoute {
  const accessibleOnly =
    Boolean(overrides.force_step_free) ||
    session.special_needs.includes('wheelchair_ramps') ||
    session.special_needs.includes('slower_pace');

  const lowSensory =
    Boolean(overrides.strict_avoid_crowds) || session.special_needs.includes('low_sensory');

  const needsSeating =
    Boolean(overrides.prefer_rest_breaks) || session.special_needs.includes('frequent_seating');

  const requestedBudget = Math.max(25, overrides.time_budget_min ?? session.time_budget_min ?? 120);
  const { effectiveBudgetMin, closingTimeCapped } = resolveClosingTimeBudget(
    requestedBudget,
    overrides.current_time_hhmm,
  );

  // Preserve already-completed stops from an active mid-visit route
  const preservedCompleted: RouteStop[] = (existingRoute?.stops ?? [])
    .filter((s) => s.status === 'completed')
    .map((s, idx) => ({
      ...s,
      order: idx + 1,
    }));
  const completedGalleryIds = new Set(preservedCompleted.map((s) => s.gallery_id));

  // Map saved pre-visit programmes to their host galleries
  const savedProgrammesByGallery = new Map<string, string[]>();
  for (const progId of session.saved_programme_ids) {
    const prog = SEED_PROGRAMMES.find((p) => p.id === progId);
    if (!prog) continue;
    const list = savedProgrammesByGallery.get(prog.gallery_id) ?? [];
    list.push(prog.id);
    savedProgrammesByGallery.set(prog.gallery_id, list);
  }

  const pharaohBiasTags = new Set(SEED_PHARAOH_ARCHETYPES[session.pharaoh_match].route_bias_tags);
  const interestTags = new Set([session.theme, ...session.interests]);
  const isFamilyOrYouth =
    Boolean(overrides.boost_kids_holograms) ||
    session.group_type === 'family_kids' ||
    session.group_type === 'school' ||
    session.group_type === 'orphanage';

  const excluded = new Set(overrides.exclude_gallery_ids ?? []);
  const startGalleryId = session.current_gallery_id || 'grand-hall';
  const reachableIds = computeReachableGalleries(startGalleryId, accessibleOnly);

  // Score all remaining candidate galleries
  const candidates = SEED_GALLERIES.filter(
    (g) =>
      reachableIds.has(g.gallery_id) &&
      !excluded.has(g.gallery_id) &&
      !completedGalleryIds.has(g.gallery_id),
  ).map((gallery) => {
    const crowd = crowdCameraAdapter.getGalleryDensity(gallery.gallery_id);
    const mustSee = isMustSeeGallery(gallery.gallery_id);
    const galleryArtifacts = SEED_ARTIFACTS.filter((a) => a.gallery_id === gallery.gallery_id);
    const slottedProgrammes = savedProgrammesByGallery.get(gallery.gallery_id) ?? [];

    const avgScenic =
      gallery.edges.length > 0
        ? gallery.edges.reduce((sum, e) => sum + e.scenic_weight, 0) / gallery.edges.length
        : 0.75;

    let score = avgScenic * 40;

    // Theme, interest & Pharaoh match affinity
    for (const tag of gallery.theme_tags) {
      if (interestTags.has(tag)) score += 16;
      if (pharaohBiasTags.has(tag)) score += 10;
    }

    // Saved pre-visit programme slotting boost (FR-04)
    if (slottedProgrammes.length > 0) {
      score += 45;
    }

    // Family / Kids hologram boost (FR-11)
    const hasHologram = galleryArtifacts.some((a) => a.is_visual_hologram);
    if (isFamilyOrYouth && hasHologram) {
      score += 32;
    }

    // Hidden Gems & Four Caves boost (FR-21)
    if (gallery.is_hidden_gem_zone) {
      score += overrides.boost_hidden_gems || session.theme === 'hidden_mysteries' ? 30 : 12;
    }

    // Seating / rest-friendly bonus
    if (needsSeating && gallery.edges.some((e) => e.has_seating)) {
      score += 14;
    }

    // Crowd heatmap penalty. The heatmap is demo data, and a must-see gallery is a
    // fixed stop: it is never scored down, deferred or dropped because it looks busy.
    if (!mustSee) {
      if (lowSensory) {
        score -= crowd.density * 45;
      } else if (crowd.density >= CONGESTION_THRESHOLD) {
        score -= 22;
      }
    }

    const isOpeningAnchor =
      gallery.gallery_id === 'grand-hall' && !session.ramses_quest_completed;

    return {
      gallery,
      crowd,
      galleryArtifacts,
      slottedProgrammes,
      score: Math.round(score),
      isOpeningAnchor,
      mustSee,
      isCongested: !mustSee && crowd.density >= CONGESTION_THRESHOLD,
    };
  });

  // Sort: opening anchor first -> non-congested high-scenic stops -> congested stops deferred to return loop
  candidates.sort((a, b) => {
    if (a.isOpeningAnchor !== b.isOpeningAnchor) return a.isOpeningAnchor ? -1 : 1;
    if (a.isCongested !== b.isCongested) return a.isCongested ? 1 : -1;
    return b.score - a.score;
  });

  const stops: RouteStop[] = [...preservedCompleted];
  let remainingMinutesUsed = 0;
  let crowdRerouteApplied = false;
  let deferredGalleryName: { en: string; ar: string } | null = null;
  const busyMustSeeNames: Array<{ en: string; ar: string }> = [];
  let crowdSkippedName: { en: string; ar: string } | null = null;
  let prevGalleryId =
    stops.length > 0 ? stops[stops.length - 1]!.gallery_id : startGalleryId;
  let hasActiveStop = false;

  for (const item of candidates) {
    const shortest = findShortestGalleryPath(
      prevGalleryId,
      item.gallery.gallery_id,
      accessibleOnly,
    );

    // Strictly skip if unreachable under step-free constraints
    if (!shortest) continue;

    // Measured from where the visitor is, or from the last stop: the opening stop is a
    // 0-minute walk only when they are already standing in it. The floor change is
    // charged here too, because edge walk_minutes only cover the corridors.
    const floorTransfer = computeFloorTransfer(
      prevGalleryId,
      item.gallery.gallery_id,
      shortest.usedOnlyStepFree,
    );
    const walkMin = shortest.walkMinutes + floorTransferMinutes(floorTransfer);
    const walkDistM = shortest.distanceM;
    const stopDuration =
      overrides.prefer_rest_breaks || session.special_needs.includes('slower_pace')
        ? Math.min(16, item.gallery.estimated_duration_min)
        : item.gallery.estimated_duration_min;

    const isFirstPlannedStop = stops.length === preservedCompleted.length;
    if (!isFirstPlannedStop && remainingMinutesUsed + walkMin + stopDuration > effectiveBudgetMin) {
      continue;
    }

    if (item.isCongested) {
      crowdRerouteApplied = true;
      deferredGalleryName = { en: item.gallery.name_en, ar: item.gallery.name_ar };
    }
    if (item.mustSee && item.crowd.density >= CONGESTION_THRESHOLD) {
      busyMustSeeNames.push({ en: item.gallery.name_en, ar: item.gallery.name_ar });
    }

    const featuredArtifacts = item.galleryArtifacts
      .sort(
        (a, b) =>
          Number(b.is_must_see || b.is_visual_hologram) -
          Number(a.is_must_see || a.is_visual_hologram),
      )
      .slice(0, 2)
      .map((a) => a.id);

    const status: RouteStop['status'] = !hasActiveStop ? 'active' : 'pending';
    if (!hasActiveStop) hasActiveStop = true;

    stops.push({
      order: stops.length + 1,
      gallery_id: item.gallery.gallery_id,
      gallery_name: { en: item.gallery.name_en, ar: item.gallery.name_ar },
      featured_artifact_ids: featuredArtifacts,
      estimated_duration_min: stopDuration,
      walk_from_prev_min: walkMin,
      walk_distance_m: walkDistM,
      transition_path: shortest.galleryPath,
      floor_transfer: floorTransfer,
      slotted_programme_ids:
        item.slottedProgrammes.length > 0 ? item.slottedProgrammes : undefined,
      scenic_score: item.score,
      crowd_level: item.crowd.level,
      crowd_density: item.crowd.density,
      step_free_verified: shortest.usedOnlyStepFree,
      must_see: item.mustSee || undefined,
      must_see_artifact_ids: item.mustSee
        ? item.galleryArtifacts.filter((artifact) => artifact.is_must_see).map((artifact) => artifact.id)
        : undefined,
      deferred_due_to_crowd: item.isCongested,
      rationale: buildStopRationale(
        item.gallery,
        item.isCongested,
        item.mustSee,
        isFamilyOrYouth,
        accessibleOnly,
        item.slottedProgrammes.length > 0,
      ),
      status,
    });

    prevGalleryId = item.gallery.gallery_id;
    remainingMinutesUsed += walkMin + stopDuration;

    if (stops.length >= MAX_STOPS) break;
  }

  // A congested gallery the heatmap pushed to the back of the queue can end up out of
  // the plan entirely, either because it no longer fits the budget or because the stop
  // limit was reached first. Either way the crowd changed the plan, so say so.
  if (!crowdRerouteApplied && !crowdSkippedName) {
    const congestedAbsent = candidates.find(
      (item) =>
        item.isCongested && !stops.some((stop) => stop.gallery_id === item.gallery.gallery_id),
    );
    if (congestedAbsent) {
      crowdSkippedName = {
        en: congestedAbsent.gallery.name_en,
        ar: congestedAbsent.gallery.name_ar,
      };
    }
  }

  const totalEstimatedMin = stops.reduce(
    (sum, s) => sum + s.estimated_duration_min + s.walk_from_prev_min,
    0,
  );
  const totalWalkMin = stops.reduce((sum, s) => sum + s.walk_from_prev_min, 0);
  const totalWalkDistanceM = stops.reduce((sum, s) => sum + (s.walk_distance_m ?? 0), 0);

  return {
    route_id: `rt_${crypto.randomBytes(5).toString('hex')}`,
    session_id: session.session_id,
    generated_at: new Date().toISOString(),
    total_estimated_min: totalEstimatedMin,
    total_walk_min: totalWalkMin,
    total_walk_distance_m: totalWalkDistanceM,
    accessible_only: accessibleOnly,
    stops,
    crowd_reroute_applied: crowdRerouteApplied || crowdSkippedName !== null,
    crowd_alert_message: buildCrowdAlertMessage({
      deferred: crowdRerouteApplied ? deferredGalleryName : null,
      skipped: crowdSkippedName,
      busyMustSee: busyMustSeeNames,
    }),
    group_rally_point_id: session.group_rally_point_id,
    closing_time_capped: closingTimeCapped,
    preserved_completed_count: preservedCompleted.length,
  };
}

/**
 * Computes a structured route diff between two itineraries so the UI can display
 * crisp "Rerouted due to gallery crowd" toast notifications and highlight moved stops.
 */
export function computeRouteDiff(
  beforeRoute: ScenicRoute | null,
  afterRoute: ScenicRoute,
): RouteDiff {
  const beforeStops = beforeRoute?.stops ?? [];
  const afterStops = afterRoute.stops;

  const beforeOrder = new Map<string, number>();
  beforeStops.forEach((s, idx) => beforeOrder.set(s.gallery_id, idx));

  const afterOrder = new Map<string, number>();
  afterStops.forEach((s, idx) => afterOrder.set(s.gallery_id, idx));

  const added: string[] = [];
  const removed: string[] = [];
  const deferred: string[] = [];
  const promoted: string[] = [];
  const reordered: string[] = [];

  for (const stop of afterStops) {
    const prevIdx = beforeOrder.get(stop.gallery_id);
    const nextIdx = afterOrder.get(stop.gallery_id)!;
    if (prevIdx === undefined) {
      added.push(stop.gallery_id);
    } else if (prevIdx !== nextIdx) {
      reordered.push(stop.gallery_id);
      if (nextIdx > prevIdx || stop.deferred_due_to_crowd) {
        deferred.push(stop.gallery_id);
      } else {
        promoted.push(stop.gallery_id);
      }
    } else if (stop.deferred_due_to_crowd) {
      deferred.push(stop.gallery_id);
    }
  }

  for (const stop of beforeStops) {
    if (!afterOrder.has(stop.gallery_id)) {
      removed.push(stop.gallery_id);
    }
  }

  const toastMessage =
    afterRoute.crowd_alert_message ??
    (reordered.length > 0 || added.length > 0 || removed.length > 0
      ? {
          en: `Route updated: ${reordered.length} stop(s) reordered and ${afterStops.length} scenic galleries scheduled.`,
          ar: `تم تحديث المسار: إعادة ترتيب ${reordered.length} محطة وجدولة ${afterStops.length} قاعات.`,
        }
      : undefined);

  return {
    reordered_galleries: reordered,
    deferred_galleries: deferred,
    promoted_galleries: promoted,
    added_galleries: added,
    removed_galleries: removed,
    toast_message: toastMessage,
  };
}

/**
 * One honest crowd notice. A deferred gallery is reported as moved; a busy gallery that
 * holds a must-see artifact is reported as busy but kept, because the heatmap is demo
 * data and must-see stops are fixed.
 */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function buildCrowdAlertMessage({
  deferred,
  skipped,
  busyMustSee,
}: {
  deferred: { en: string; ar: string } | null;
  skipped: { en: string; ar: string } | null;
  busyMustSee: Array<{ en: string; ar: string }>;
}): { en: string; ar: string } | undefined {
  const mustSeeEn = joinNames(busyMustSee.map((item) => item.en));
  const mustSeeAr = busyMustSee.map((item) => item.ar).join(' و');
  const plural = busyMustSee.length > 1;
  const keptNote = busyMustSee.length
    ? {
        en: ` ${mustSeeEn} ${plural ? 'are' : 'is'} busy too, but ${plural ? 'they hold' : 'it holds'} a must-see artifact, so ${plural ? 'they stay' : 'it stays'} in your plan.`,
        ar: ` ${mustSeeAr} مزدحمة أيضاً، لكنها تحتوي على قطعة أثرية لا يمكن تفويتها، لذا تبقى في مسارك.`,
      }
    : null;

  if (deferred) {
    return {
      en: `The GEM crowd heatmap has ${deferred.en} marked busy — moved to a later slot so you explore calm scenic galleries first.${keptNote?.en ?? ''}`,
      ar: `خريطة الازدحام تُظهر ازدحاماً في ${deferred.ar} — تم تأجيلها لنهاية المسار لتستمتع بالقاعات الهادئة أولاً.${keptNote?.ar ?? ''}`,
    };
  }
  if (skipped) {
    return {
      en: `The GEM crowd heatmap has ${skipped.en} marked busy, and it no longer fits the time you have left, so it is not in this plan.${keptNote?.en ?? ''}`,
      ar: `خريطة الازدحام تُظهر ازدحاماً في ${skipped.ar}، ولم يعد يتسع له الوقت المتبقي، لذا ليس في هذا المسار.${keptNote?.ar ?? ''}`,
    };
  }
  if (keptNote) {
    return {
      en: `The GEM crowd heatmap has${keptNote.en}`,
      ar: `خريطة الازدحام:${keptNote.ar}`,
    };
  }
  return undefined;
}

function buildStopRationale(
  gallery: GalleryNode,
  isCongested: boolean,
  isMustSee: boolean,
  isFamilyOrYouth: boolean,
  accessibleOnly: boolean,
  hasSavedProgramme: boolean,
): { en: string; ar: string } {
  if (gallery.gallery_id === 'grand-hall') {
    return {
      en: 'Universal Opening Quest: Snap a photo with Ramses II to unlock your full journey.',
      ar: 'المهمة الافتتاحية: التقط صورة مع تمثال رمسيس الثاني لفتح مسارك الكامل.',
    };
  }
  if (hasSavedProgramme) {
    return {
      en: 'Slotted for your saved "Day of Visit" programme session.',
      ar: 'مجدولة خصيصاً لحضور فعاليتك المحفوظة من برنامج اليوم.',
    };
  }
  if (isMustSee) {
    return {
      en: 'Must-see: holds an artifact you cannot skip, so it stays in your plan whatever the crowd heatmap shows.',
      ar: 'لا يمكن تفويتها: تحتوي على قطعة أثرية أساسية، لذا تبقى في مسارك مهما أظهرت خريطة الازدحام.',
    };
  }
  if (isCongested) {
    return {
      en: 'Scheduled later in your loop so the busiest galleries come last.',
      ar: 'مجدولة لاحقاً في مسارك حتى تأتي القاعات الأكثر ازدحاماً في النهاية.',
    };
  }
  if (gallery.is_hidden_gem_zone) {
    return {
      en: 'Hidden Gem Discovery: Calm scenic space most visitors walk right past.',
      ar: 'جوهرة مخفية: مساحة هادئة وساحرة يغفل عنها معظم الزوار.',
    };
  }
  if (isFamilyOrYouth && gallery.theme_tags.includes('holograms')) {
    return {
      en: 'Family Highlight: Interactive 3D holograms & kid-friendly storytelling.',
      ar: 'مفضلة للعائلات: عروض هولوجرام ثلاثية الأبعاد وقصص تفاعلية للأطفال.',
    };
  }
  if (accessibleOnly) {
    return {
      en: 'Step-free scenic corridor via panoramic lifts and gentle ramps.',
      ar: 'مسار خالٍ من الدرجات عبر المصاعد البانورامية والمنحدرات المريحة.',
    };
  }
  return {
    en: 'Selected for architectural sightlines and thematic fit with your Pharaoh profile.',
    ar: 'تم اختيارها لروعة الإطلالات المعمارية وتوافقها مع شخصيتك الفرعونية.',
  };
}
