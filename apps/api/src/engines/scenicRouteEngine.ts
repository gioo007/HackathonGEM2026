import crypto from 'node:crypto';
import {
  SEED_ARTIFACTS,
  SEED_GALLERIES,
  SEED_PHARAOH_ARCHETYPES,
  type GalleryNode,
  type RouteStop,
  type ScenicRoute,
  type VisitorSession,
} from '@gem/shared';
import { crowdCameraAdapter } from '../adapters/crowdCameraAdapter.js';

export interface RouteGenerationOverrides {
  time_budget_min?: number;
  prefer_rest_breaks?: boolean;
  boost_kids_holograms?: boolean;
  strict_avoid_crowds?: boolean;
  force_step_free?: boolean;
  boost_hidden_gems?: boolean;
  exclude_gallery_ids?: string[];
}

const CONGESTION_THRESHOLD = 0.78;
const MUSEUM_CLOSING_MINUTES_FROM_NOW = 360; // Guardrail: never exceed museum closing window

/**
 * OWNER: Backend Dev B (V3: AI Scenic Route Engine)
 * Core intelligence:
 * - Rewards scenic discovery value, architectural sightlines, theme/interest/Pharaoh fit,
 *   family hologram highlights, and hidden gems (Four Caves) over raw shortest-path distance (FR-13).
 * - Automatically defers high-density galleries to later return slots via CrowdCameraAdapter (FR-14).
 * - Strictly enforces step-free ramp/lift graph reachability when accessibility needs are active (FR-15).
 *
 * TODO (Dev B):
 * 1. Upgrade transition walking times using exact Dijkstra shortest step-free path between consecutive stops.
 * 2. Add real clock-based GEM closing-time guardrail (e.g., 19:00 / 21:00 EET).
 * 3. Add automated 50-scenario latency & constraint verification test harness (NFR-02).
 */
export function generateScenicRoute(
  session: VisitorSession,
  overrides: RouteGenerationOverrides = {},
): ScenicRoute {
  const accessibleOnly =
    Boolean(overrides.force_step_free) ||
    session.special_needs.includes('wheelchair_ramps') ||
    session.special_needs.includes('slower_pace');

  const lowSensory =
    Boolean(overrides.strict_avoid_crowds) || session.special_needs.includes('low_sensory');

  const needsSeating =
    Boolean(overrides.prefer_rest_breaks) || session.special_needs.includes('frequent_seating');

  const timeBudget = Math.min(
    overrides.time_budget_min ?? session.time_budget_min ?? 120,
    MUSEUM_CLOSING_MINUTES_FROM_NOW,
  );

  const pharaohBiasTags = new Set(SEED_PHARAOH_ARCHETYPES[session.pharaoh_match].route_bias_tags);
  const interestTags = new Set([session.theme, ...session.interests]);
  const isFamilyOrYouth =
    Boolean(overrides.boost_kids_holograms) ||
    session.group_type === 'family_kids' ||
    session.group_type === 'school' ||
    session.group_type === 'orphanage';

  const excluded = new Set(overrides.exclude_gallery_ids ?? []);

  // Filter graph to galleries reachable via step-free edges when accessibility is active
  const reachableIds = computeReachableGalleries(session.current_gallery_id || 'grand-hall', accessibleOnly);

  // Score every candidate gallery
  const candidates = SEED_GALLERIES.filter(
    (g) => reachableIds.has(g.gallery_id) && !excluded.has(g.gallery_id),
  ).map((gallery) => {
    const crowd = crowdCameraAdapter.getGalleryDensity(gallery.gallery_id);
    const galleryArtifacts = SEED_ARTIFACTS.filter((a) => a.gallery_id === gallery.gallery_id);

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

    // Crowd penalty
    if (lowSensory) {
      score -= crowd.density * 45;
    } else if (crowd.density >= CONGESTION_THRESHOLD) {
      score -= 22;
    }

    // Universal opening stop (Grand Hall / Ramses II) pinned first if not completed yet
    const isOpeningAnchor =
      gallery.gallery_id === 'grand-hall' && !session.ramses_quest_completed;

    return {
      gallery,
      crowd,
      galleryArtifacts,
      score: Math.round(score),
      isOpeningAnchor,
      isCongested: crowd.density >= CONGESTION_THRESHOLD,
    };
  });

  // Sort: opening anchor first -> non-congested high-scenic stops -> congested stops deferred to return loop!
  candidates.sort((a, b) => {
    if (a.isOpeningAnchor !== b.isOpeningAnchor) return a.isOpeningAnchor ? -1 : 1;
    if (a.isCongested !== b.isCongested) return a.isCongested ? 1 : -1;
    return b.score - a.score;
  });

  const stops: RouteStop[] = [];
  let accumulatedMin = 0;
  let crowdRerouteApplied = false;
  let deferredGalleryName: { en: string; ar: string } | null = null;

  for (const item of candidates) {
    const walkMin = stops.length === 0 ? 0 : 3;
    const stopDuration =
      overrides.prefer_rest_breaks || session.special_needs.includes('slower_pace')
        ? Math.min(18, item.gallery.estimated_duration_min)
        : item.gallery.estimated_duration_min;

    if (stops.length >= 2 && accumulatedMin + walkMin + stopDuration > timeBudget) {
      continue;
    }

    if (item.isCongested) {
      crowdRerouteApplied = true;
      deferredGalleryName = { en: item.gallery.name_en, ar: item.gallery.name_ar };
    }

    const featuredArtifacts = item.galleryArtifacts
      .sort((a, b) => Number(b.is_must_see || b.is_visual_hologram) - Number(a.is_must_see || a.is_visual_hologram))
      .slice(0, 2)
      .map((a) => a.id);

    stops.push({
      order: stops.length + 1,
      gallery_id: item.gallery.gallery_id,
      gallery_name: { en: item.gallery.name_en, ar: item.gallery.name_ar },
      featured_artifact_ids: featuredArtifacts,
      estimated_duration_min: stopDuration,
      walk_from_prev_min: walkMin,
      scenic_score: item.score,
      crowd_level: item.crowd.level,
      crowd_density: item.crowd.density,
      step_free_verified: accessibleOnly ? true : item.gallery.edges.some((e) => e.step_free),
      deferred_due_to_crowd: item.isCongested,
      rationale: buildStopRationale(item.gallery, item.isCongested, isFamilyOrYouth, accessibleOnly),
      status: stops.length === 0 ? 'active' : 'pending',
    });

    accumulatedMin += walkMin + stopDuration;
    if (stops.length >= 6) break;
  }

  return {
    route_id: `rt_${crypto.randomBytes(5).toString('hex')}`,
    session_id: session.session_id,
    generated_at: new Date().toISOString(),
    total_estimated_min: accumulatedMin,
    accessible_only: accessibleOnly,
    stops,
    crowd_reroute_applied: crowdRerouteApplied,
    crowd_alert_message:
      crowdRerouteApplied && deferredGalleryName
        ? {
            en: `Live GEM cameras detected high density in ${deferredGalleryName.en} — moved to a later slot so you explore calm scenic galleries first.`,
            ar: `رصدت كاميرات المتحف ازدحاماً في ${deferredGalleryName.ar} — تم تأجيلها لنهاية المسار لتستمتع بالقاعات الهادئة أولاً.`,
          }
        : undefined,
    group_rally_point_id: session.group_rally_point_id,
  };
}

function computeReachableGalleries(startGalleryId: string, stepFreeOnly: boolean): Set<string> {
  const visited = new Set<string>();
  const queue: string[] = [startGalleryId];
  visited.add(startGalleryId);

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const node = SEED_GALLERIES.find((g) => g.gallery_id === currentId);
    if (!node) continue;

    for (const edge of node.edges) {
      if (stepFreeOnly && !edge.step_free) continue;
      if (!visited.has(edge.to_gallery_id)) {
        visited.add(edge.to_gallery_id);
        queue.push(edge.to_gallery_id);
      }
    }
  }
  return visited;
}

function buildStopRationale(
  gallery: GalleryNode,
  isCongested: boolean,
  isFamilyOrYouth: boolean,
  accessibleOnly: boolean,
): { en: string; ar: string } {
  if (gallery.gallery_id === 'grand-hall') {
    return {
      en: 'Universal Opening Quest: Snap a photo with Ramses II to unlock your full journey.',
      ar: 'المهمة الافتتاحية: التقط صورة مع تمثال رمسيس الثاني لفتح مسارك الكامل.',
    };
  }
  if (isCongested) {
    return {
      en: 'Scheduled later in your loop to let live camera crowd levels cool down.',
      ar: 'مجدولة لاحقاً في مسارك حتى يهدأ الازدحام المرصود بالكاميرات.',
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
