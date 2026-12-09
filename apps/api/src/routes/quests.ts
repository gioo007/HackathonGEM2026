import type { FastifyPluginAsync } from 'fastify';
import {
  SEED_ARTIFACTS,
  SEED_GALLERIES,
  SEED_POINT_RULES,
  isMustSeeGallery,
  type CheckinRequest,
  type CheckinResponse,
  type GpsArtifactAnchor,
  type GpsAnchorsResponse,
  type LocationUpdateRequest,
  type LocationUpdateResponse,
  type SideQuestPrompt,
  type UpdateGpsAnchorsRequest,
} from '@gem/shared';
import { sessionStore, type SessionRecord } from '../store/sessionStore.js';
import {
  buildSideQuestsForGallery,
  findNearbyArtifacts,
  resolveGalleryAtCoords,
} from '../services/fogOfWar.js';
import { awardPointsIdempotent, getPointsSummary } from '../services/pointsLedger.js';
import { crowdCameraAdapter } from '../adapters/crowdCameraAdapter.js';
import { buildLocationAudioRecommendation } from '../services/audioGuideService.js';
import {
  completeAcceptedHookIfMatched,
  findCrowdedUpcomingGallery,
  suggestDiscoveryHook,
} from '../services/discoveryHookEngine.js';

/**
 * Automatically advances the visitor's active ScenicRoute when they complete
 * an artifact check-in or quiz inside one of their scheduled route stops.
 */
function advanceRouteStopIfMatched(
  record: SessionRecord,
  galleryId: string,
): { completedGalleryId?: string; nextActiveGalleryId?: string } {
  const route = record.route;
  if (!route) return {};

  const stop = route.stops.find((s) => s.gallery_id === galleryId);
  if (!stop || stop.status === 'completed') {
    return {};
  }

  stop.status = 'completed';

  // Ensure the next pending stop becomes active
  let nextActive: string | undefined;
  const alreadyActive = route.stops.find((s) => s.status === 'active');
  if (alreadyActive) {
    nextActive = alreadyActive.gallery_id;
  } else {
    const firstPending = route.stops.find((s) => s.status === 'pending');
    if (firstPending) {
      firstPending.status = 'active';
      nextActive = firstPending.gallery_id;
    }
  }

  return {
    completedGalleryId: galleryId,
    nextActiveGalleryId: nextActive,
  };
}

/**
 * Default 2-item GPS anchors positioned at the Grand Egyptian Museum courtyard (Giza).
 * Visitors can overwrite these live from their phone via POST /v1/gps/anchors.
 */
let liveGpsAnchors: GpsArtifactAnchor[] = [
  {
    slot: 1,
    artifact_id: 'art-ramses-ii',
    lat: 29.99472,
    lng: 31.11905,
    radius_m: 10,
    updated_at: new Date().toISOString(),
  },
  {
    slot: 2,
    artifact_id: 'art-tut-mask',
    lat: 29.99492,
    lng: 31.11928,
    radius_m: 10,
    updated_at: new Date().toISOString(),
  },
];

/**
 * OWNER: Backend Dev B (V4: Live Location Fog-of-War Unlock & QR/Photo/Quiz Check-in)
 * Routes:
 *   GET  /v1/artifacts
 *   GET  /v1/gps/anchors
 *   POST /v1/gps/anchors
 *   POST /v1/session/:id/location
 *   POST /v1/session/:id/checkin
 */
export const questRoutes: FastifyPluginAsync = async (app) => {
  app.get('/artifacts', async () => ({
    artifacts: SEED_ARTIFACTS,
    galleries: SEED_GALLERIES,
  }));

  app.get('/gps/anchors', async (): Promise<GpsAnchorsResponse> => ({
    anchors: liveGpsAnchors,
    updated_at: liveGpsAnchors[0]?.updated_at ?? new Date().toISOString(),
  }));

  app.post<{ Body: UpdateGpsAnchorsRequest }>('/gps/anchors', async (req, reply) => {
    const incoming = req.body?.anchors;
    if (!Array.isArray(incoming) || incoming.length === 0 || incoming.length > 2) {
      return reply.code(400).send({ error: 'Provide 1 or 2 GPS artifact anchors' });
    }

    const now = new Date().toISOString();
    const sanitized: GpsArtifactAnchor[] = [];

    for (const item of incoming) {
      if (
        (item.slot !== 1 && item.slot !== 2) ||
        typeof item.lat !== 'number' ||
        typeof item.lng !== 'number' ||
        !Number.isFinite(item.lat) ||
        !Number.isFinite(item.lng) ||
        Math.abs(item.lat) > 90 ||
        Math.abs(item.lng) > 180
      ) {
        return reply.code(400).send({ error: 'Invalid GPS anchor coordinates or slot' });
      }
      const artifactExists = SEED_ARTIFACTS.some((a) => a.id === item.artifact_id);
      if (!artifactExists) {
        return reply.code(404).send({ error: `Artifact ${item.artifact_id} not found` });
      }

      const radius =
        typeof item.radius_m === 'number' && Number.isFinite(item.radius_m)
          ? Math.min(100, Math.max(2, Math.round(item.radius_m)))
          : 10;

      sanitized.push({
        slot: item.slot,
        artifact_id: item.artifact_id,
        lat: item.lat,
        lng: item.lng,
        radius_m: radius,
        updated_at: now,
      });
    }

    liveGpsAnchors = sanitized.sort((a, b) => a.slot - b.slot);
    return {
      anchors: liveGpsAnchors,
      updated_at: now,
    } satisfies GpsAnchorsResponse;
  });

  // FR-17 & FR-19: Live indoor position update + Fog-of-War zone unlock + contextual side quests + dwell tracking
  app.post<{
    Params: { id: string };
    Body: LocationUpdateRequest;
  }>('/session/:id/location', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const { coords, dwell_seconds_delta = 15 } = req.body;
    const { session } = record;
    session.current_location = coords;

    const activeGallery = resolveGalleryAtCoords(coords);
    session.current_gallery_id = activeGallery.gallery_id;
    session.gallery_dwell_seconds[activeGallery.gallery_id] =
      (session.gallery_dwell_seconds[activeGallery.gallery_id] ?? 0) + dwell_seconds_delta;

    // Check Fog-of-War unlock
    const newlyUnlocked: string[] = [];
    const unlockedSideQuests: SideQuestPrompt[] = [];
    let pointsAwarded = 0;

    if (
      activeGallery.is_foggy_default &&
      !session.unlocked_fog_gallery_ids.includes(activeGallery.gallery_id)
    ) {
      session.unlocked_fog_gallery_ids.push(activeGallery.gallery_id);
      newlyUnlocked.push(activeGallery.gallery_id);
      unlockedSideQuests.push(...buildSideQuestsForGallery(activeGallery.gallery_id));

      const grant = awardPointsIdempotent(record, {
        idempotency_key: `fog:${activeGallery.gallery_id}`,
        type: 'fog_clear',
        target_id: activeGallery.gallery_id,
        points: SEED_POINT_RULES.fog_unlock,
      });
      pointsAwarded += grant.awarded;
    }

    const nearbyArtifacts = findNearbyArtifacts(coords);
    if (nearbyArtifacts[0]) {
      const closestId = nearbyArtifacts[0].id;
      session.artifact_dwell_seconds[closestId] =
        (session.artifact_dwell_seconds[closestId] ?? 0) + dwell_seconds_delta;
    }

    // Crowd reading from the hardcoded demo heatmap (not a live camera feed)
    const crowdReading = crowdCameraAdapter.getGalleryDensity(activeGallery.gallery_id);
    const galleryIsMustSee = isMustSeeGallery(activeGallery.gallery_id);
    const crowdWarning =
      crowdReading.density >= 0.78
        ? {
            gallery_id: activeGallery.gallery_id,
            density: crowdReading.density,
            message: galleryIsMustSee
              ? {
                  en: `${activeGallery.name_en} is marked busy on the GEM crowd heatmap — it holds a must-see artifact, so it stays in your plan. Visit it when the crowd thins.`,
                  ar: `${activeGallery.name_ar} مزدحمة وفق خريطة الازدحام — تحتوي على قطعة أثرية لا يمكن تفويتها، لذا تبقى في مسارك. زرها عندما يخف الازدحام.`,
                }
              : {
                  en: `${activeGallery.name_en} is marked busy on the GEM crowd heatmap — follow our scenic reroute to calmer galleries first!`,
                  ar: `${activeGallery.name_ar} مزدحمة وفق خريطة الازدحام — اتبع المسار المعدّل للقاعات الهادئة أولاً!`,
                },
          }
        : undefined;

    // Complete any accepted discovery hook if the visitor has arrived at its destination
    const completedDiscoveryHook = completeAcceptedHookIfMatched(record, activeGallery.gallery_id);
    if (completedDiscoveryHook) {
      pointsAwarded += completedDiscoveryHook.bonus_points_awarded;
    }

    // Proactively surface a curiosity-driven crowd redistribution hook if the upcoming stop is busy
    const crowdedUpcomingId = findCrowdedUpcomingGallery(record);
    const crowdRedistributionHook =
      crowdedUpcomingId && crowdedUpcomingId !== activeGallery.gallery_id
        ? suggestDiscoveryHook(record, {
            sourceGalleryId: activeGallery.gallery_id,
            trigger: 'crowd_redistribution',
            crowdedUpcomingGalleryId: crowdedUpcomingId,
          }).hook ?? undefined
        : undefined;

    const recommendedAudioTrack = buildLocationAudioRecommendation(
      session,
      activeGallery.gallery_id,
      nearbyArtifacts,
    );

    sessionStore.touch(record);

    const response: LocationUpdateResponse = {
      current_gallery_id: activeGallery.gallery_id,
      newly_unlocked_fog_galleries: newlyUnlocked,
      unlocked_side_quests: unlockedSideQuests.length > 0 ? unlockedSideQuests : undefined,
      points_awarded: pointsAwarded,
      total_points: getPointsSummary(record).availablePoints,
      nearby_artifacts: nearbyArtifacts,
      crowd_warning: crowdWarning,
      crowd_redistribution_hook: crowdRedistributionHook,
      completed_discovery_hook: completedDiscoveryHook,
      recommended_audio_track: recommendedAudioTrack,
    };

    return response;
  });

  // FR-18, FR-19 & FR-20: Ramses II opening photo quest, QR pedestal fallback, fog check-in, and artifact quiz redemption
  app.post<{
    Params: { id: string };
    Body: CheckinRequest;
  }>('/session/:id/checkin', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const body = req.body;
    const { session } = record;

    // Handle explicit fog_clear tap/check-in for a gallery
    if (body.type === 'fog_clear') {
      const gallery = SEED_GALLERIES.find((g) => g.gallery_id === body.gallery_id);
      if (!gallery) {
        return reply.code(404).send({ error: 'Gallery not found for fog_clear' });
      }
      if (!session.unlocked_fog_gallery_ids.includes(gallery.gallery_id)) {
        session.unlocked_fog_gallery_ids.push(gallery.gallery_id);
      }
      session.current_gallery_id = gallery.gallery_id;
      session.current_location = gallery.center;

      const grant = awardPointsIdempotent(record, {
        idempotency_key: body.idempotency_key ?? `fog:${gallery.gallery_id}`,
        type: 'fog_clear',
        target_id: gallery.gallery_id,
        points: SEED_POINT_RULES.fog_unlock,
      });

      const completedHook = completeAcceptedHookIfMatched(record, gallery.gallery_id);
      const totalAwarded = grant.awarded + (completedHook?.bonus_points_awarded ?? 0);

      sessionStore.touch(record);

      return {
        accepted: true,
        already_claimed: grant.alreadyClaimed,
        points_awarded: totalAwarded,
        total_points: getPointsSummary(record).availablePoints,
        completed_discovery_hook: completedHook,
        message: {
          en: grant.alreadyClaimed
            ? `${gallery.name_en} is already explored!`
            : `Fog cleared in ${gallery.name_en}! +${grant.awarded} exploration points unlocked.`,
          ar: grant.alreadyClaimed
            ? `تم استكشاف ${gallery.name_ar} مسبقاً!`
            : `تم كشف الضباب في ${gallery.name_ar}! حصلت على +${grant.awarded} نقطة استكشاف.`,
        },
      } satisfies CheckinResponse;
    }

    // Resolve artifact by ID or QR code
    const artifact = SEED_ARTIFACTS.find(
      (a) =>
        (body.artifact_id && a.id === body.artifact_id) ||
        (body.qr_code && a.qr_code.toUpperCase() === body.qr_code.trim().toUpperCase()),
    );

    if (!artifact) {
      return reply.code(404).send({ error: 'Artifact or QR code not found' });
    }

    // Handle Quiz Check-In
    if (body.type === 'quiz') {
      if (!artifact.quiz_prompt) {
        return reply.code(400).send({ error: 'This artifact does not have a quiz challenge' });
      }
      const isCorrect = body.quiz_option_id === artifact.quiz_prompt.correct_option_id;
      if (!isCorrect) {
        const wrongResp: CheckinResponse = {
          accepted: false,
          already_claimed: false,
          quiz_correct: false,
          points_awarded: 0,
          total_points: getPointsSummary(record).availablePoints,
          message: {
            en: 'Not quite! Take a closer look at the artifact placard and try again.',
            ar: 'ليست الإجابة الصحيحة! ألقِ نظرة أقرب على بطاقة الأثر وحاول مجدداً.',
          },
        };
        return wrongResp;
      }

      const grant = awardPointsIdempotent(record, {
        idempotency_key: body.idempotency_key ?? `quiz:${artifact.id}`,
        type: 'quiz',
        target_id: artifact.id,
        points: artifact.quiz_prompt.bonus_points ?? SEED_POINT_RULES.quiz_correct,
      });

      if (!session.completed_artifact_ids.includes(artifact.id)) {
        session.completed_artifact_ids.push(artifact.id);
      }
      const routeProgress = advanceRouteStopIfMatched(record, artifact.gallery_id);
      const completedHook = completeAcceptedHookIfMatched(record, artifact.gallery_id);
      const crowdedUpcomingId = findCrowdedUpcomingGallery(record);
      const nextDiscoveryHook = routeProgress.completedGalleryId
        ? suggestDiscoveryHook(record, {
            sourceGalleryId: routeProgress.completedGalleryId,
            trigger: crowdedUpcomingId ? 'crowd_redistribution' : 'gallery_completed',
            crowdedUpcomingGalleryId: crowdedUpcomingId ?? undefined,
          }).hook ?? undefined
        : undefined;

      sessionStore.touch(record);

      return {
        accepted: true,
        already_claimed: grant.alreadyClaimed,
        quiz_correct: true,
        points_awarded: grant.awarded + (completedHook?.bonus_points_awarded ?? 0),
        total_points: getPointsSummary(record).availablePoints,
        completed_route_gallery_id: routeProgress.completedGalleryId,
        next_active_gallery_id: routeProgress.nextActiveGalleryId,
        next_discovery_hook: nextDiscoveryHook,
        completed_discovery_hook: completedHook,
        message: {
          en: grant.alreadyClaimed
            ? 'Quiz already completed — points already in your wallet!'
            : `Brilliant! You earned +${grant.awarded} discovery points!`,
          ar: grant.alreadyClaimed
            ? 'تم إكمال هذا التحدي مسبقاً ونقاطك محفوظة!'
            : `رائع! لقد حصلت على +${grant.awarded} نقطة استكشاف!`,
        },
      } satisfies CheckinResponse;
    }

    // Handle QR Scan or Photo Quest Check-in (including Universal Ramses II Opening Quest)
    session.current_location = artifact.coords;
    session.current_gallery_id = artifact.gallery_id;
    session.artifact_dwell_seconds[artifact.id] =
      (session.artifact_dwell_seconds[artifact.id] ?? 0) + 90;

    // Also unlock fog if artifact is inside a foggy gallery (e.g. Four Caves)
    const gallery = SEED_GALLERIES.find((g) => g.gallery_id === artifact.gallery_id);
    if (gallery?.is_foggy_default && !session.unlocked_fog_gallery_ids.includes(gallery.gallery_id)) {
      session.unlocked_fog_gallery_ids.push(gallery.gallery_id);
      awardPointsIdempotent(record, {
        idempotency_key: `fog:${gallery.gallery_id}`,
        type: 'fog_clear',
        target_id: gallery.gallery_id,
        points: SEED_POINT_RULES.fog_unlock,
      });
    }

    const isRamsesOpening = Boolean(artifact.is_ramses_opening_quest);
    const pts = isRamsesOpening
      ? SEED_POINT_RULES.ramses_opening_quest
      : artifact.points || SEED_POINT_RULES.artifact_checkin;

    const grant = awardPointsIdempotent(record, {
      idempotency_key: body.idempotency_key ?? `checkin:${body.type}:${artifact.id}`,
      type: body.type === 'photo_quest' ? 'photo_quest' : 'checkin',
      target_id: artifact.id,
      points: pts,
    });

    if (isRamsesOpening) {
      session.ramses_quest_completed = true;
    }
    if (!session.completed_artifact_ids.includes(artifact.id)) {
      session.completed_artifact_ids.push(artifact.id);
    }

    const routeProgress = advanceRouteStopIfMatched(record, artifact.gallery_id);
    const completedHook = completeAcceptedHookIfMatched(record, artifact.gallery_id);
    const crowdedUpcomingId = findCrowdedUpcomingGallery(record);
    const nextDiscoveryHook = routeProgress.completedGalleryId
      ? suggestDiscoveryHook(record, {
          sourceGalleryId: routeProgress.completedGalleryId,
          trigger: crowdedUpcomingId ? 'crowd_redistribution' : 'gallery_completed',
          crowdedUpcomingGalleryId: crowdedUpcomingId ?? undefined,
        }).hook ?? undefined
      : undefined;

    sessionStore.touch(record);

    return {
      accepted: true,
      already_claimed: grant.alreadyClaimed,
      points_awarded: grant.awarded + (completedHook?.bonus_points_awarded ?? 0),
      total_points: getPointsSummary(record).availablePoints,
      unlocked_main_route: isRamsesOpening,
      completed_route_gallery_id: routeProgress.completedGalleryId,
      next_active_gallery_id: routeProgress.nextActiveGalleryId,
      next_discovery_hook: nextDiscoveryHook,
      completed_discovery_hook: completedHook,
      message: {
        en: isRamsesOpening
          ? 'Ramses II Opening Quest complete! Your personalized scenic route is now unlocked.'
          : `Checked in at ${artifact.name_en} (+${grant.awarded} pts)!`,
        ar: isRamsesOpening
          ? 'أتممت مهمة رمسيس الثاني الافتتاحية! تم فتح مسارك المخصص الآن.'
          : `تم تسجيل الوصول عند ${artifact.name_ar} (+${grant.awarded} نقطة)!`,
      },
    } satisfies CheckinResponse;
  });
};
