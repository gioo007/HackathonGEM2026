import type { FastifyPluginAsync } from 'fastify';
import {
  SEED_OFFERS,
  SEED_POINT_RULES,
  type FeedbackRequest,
  type FeedbackResponse,
  type MarkVoucherUsedResponse,
  type RedeemRequest,
  type SeedWrappedSessionRequest,
  type SeedWrappedSessionResponse,
  type WalletResponse,
} from '@gem/shared';
import { sessionStore } from '../store/sessionStore.js';
import {
  awardPointsIdempotent,
  calculatePostVisitDiscountPct,
  getPointsSummary,
  markVoucherUsed,
  redeemOfferVoucher,
} from '../services/pointsLedger.js';
import { buildGemWrapped } from '../services/wrappedGenerator.js';
import { generateScenicRoute } from '../engines/scenicRouteEngine.js';

const redeemSchema = {
  body: {
    type: 'object',
    required: ['offer_id'],
    properties: {
      offer_id: { type: 'string', minLength: 1, maxLength: 64 },
      idempotency_key: { type: 'string', minLength: 1, maxLength: 120 },
    },
  },
} as const;

const feedbackSchema = {
  body: {
    type: 'object',
    required: ['mood_rating'],
    properties: {
      mood_rating: { type: 'integer', minimum: 1, maximum: 5 },
      quick_tag: {
        type: 'string',
        enum: [
          'loved_quests',
          'helpful_rerouting',
          'great_for_kids',
          'accessible_easy',
          'too_crowded',
        ],
      },
      comment: { type: 'string', maxLength: 500 },
    },
  },
} as const;

const seedWrappedSchema = {
  body: {
    type: 'object',
    properties: {
      language: { type: 'string', enum: ['en', 'ar'] },
      mode: { type: 'string', enum: ['short', 'full'] },
      name: { type: 'string', maxLength: 80 },
    },
  },
} as const;

/**
 * OWNER: Backend Dev A (V5: Points Wallet, Shop/Café Offers, GEM Wrapped & Feedback)
 * Routes:
 *   GET  /v1/session/:id/wallet
 *   POST /v1/session/:id/redeem
 *   POST /v1/session/:id/vouchers/:code/mark-used
 *   GET  /v1/session/:id/wrapped
 *   POST /v1/session/:id/feedback
 *   POST /v1/demo/seed-wrapped-session
 */
export const rewardRoutes: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { id: string } }>('/session/:id/wallet', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const { totalEarned, availablePoints } = getPointsSummary(record);

    const response: WalletResponse = {
      session_id: record.session.session_id,
      total_earned_points: totalEarned,
      available_points: availablePoints,
      ledger: record.ledger,
      offers: SEED_OFFERS,
      vouchers: record.vouchers,
      post_visit_projected_discount_pct: calculatePostVisitDiscountPct(availablePoints),
    };
    return response;
  });

  // FR-23: Redeem points for single-use restaurant/souvenir offer code
  app.post<{
    Params: { id: string };
    Body: RedeemRequest;
  }>('/session/:id/redeem', { schema: redeemSchema }, async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const result = redeemOfferVoucher(record, req.body.offer_id, req.body.idempotency_key);
    if (!result.ok) {
      return reply.code(400).send({ error: result.error });
    }

    sessionStore.touch(record);
    return {
      voucher: result.voucher,
      available_points: result.availablePoints,
    };
  });

  // FR-23: Simulate souvenir shop / café POS scan marking voucher as used
  app.post<{
    Params: { id: string; code: string };
  }>('/session/:id/vouchers/:code/mark-used', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const result = markVoucherUsed(record, req.params.code);
    if (!result.ok) {
      return reply.code(result.status).send({ error: result.error });
    }

    sessionStore.touch(record);
    const response: MarkVoucherUsedResponse = {
      ok: true,
      voucher: result.voucher,
    };
    return response;
  });

  // FR-24 & FR-25: Generate "GEM Wrapped" swipeable story cards + post-visit souvenir discount
  app.get<{ Params: { id: string } }>('/session/:id/wrapped', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }
    const wrapped = buildGemWrapped(record);
    sessionStore.touch(record);
    return wrapped;
  });

  // FR-26: Frictionless 2-step feedback prompt unlocking bonus points & GEM Wrapped
  app.post<{
    Params: { id: string };
    Body: FeedbackRequest;
  }>('/session/:id/feedback', { schema: feedbackSchema }, async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    record.feedback = {
      ...req.body,
      submitted_at: new Date().toISOString(),
    };

    const grant = awardPointsIdempotent(record, {
      idempotency_key: `feedback:${record.session.session_id}`,
      type: 'checkin',
      target_id: 'visit-feedback',
      points: SEED_POINT_RULES.feedback_bonus,
    });

    sessionStore.touch(record);

    const response: FeedbackResponse = {
      saved: true,
      wrapped_unlocked: true,
      bonus_points_awarded: grant.awarded,
      total_points: grant.totalAvailable,
    };
    return response;
  });

  // Demo Stage Shortcut: "Preview Tomorrow's GEM Wrapped"
  app.post<{ Body: SeedWrappedSessionRequest }>(
    '/demo/seed-wrapped-session',
    { schema: seedWrappedSchema },
    async (req, reply) => {
      const body = req.body ?? {};
      const language = body.language ?? 'en';
      const mode = body.mode ?? 'full';

      const record = sessionStore.create({
        ticket_ref: 'GEM-DEMO-WRAPPED',
        visit_date: '2026-12-10',
        language,
      });
      const { session } = record;
      session.name =
        body.name?.trim() || (language === 'ar' ? 'سارة ومحمد' : 'Sarah & Team 298');
      session.theme = mode === 'short' ? 'royal_icons' : 'hidden_mysteries';
      session.group_type = mode === 'short' ? 'solo' : 'family_kids';
      session.pharaoh_match = mode === 'short' ? 'ramses_ii' : 'hatshepsut';
      session.time_budget_min = mode === 'short' ? 90 : 240;
      session.onboarding_completed = true;
      session.ramses_quest_completed = true;

      if (mode === 'short') {
        session.gallery_dwell_seconds = {
          'grand-hall': 420,
          'grand-staircase': 540,
        };
        session.artifact_dwell_seconds = {
          'art-ramses-ii': 360,
        };
        session.completed_artifact_ids = ['art-ramses-ii'];
        session.unlocked_fog_gallery_ids = [];
        awardPointsIdempotent(record, {
          idempotency_key: 'demo:ramses',
          type: 'photo_quest',
          target_id: 'art-ramses-ii',
          points: SEED_POINT_RULES.ramses_opening_quest,
        });
        awardPointsIdempotent(record, {
          idempotency_key: 'demo:feedback',
          type: 'checkin',
          target_id: 'visit-feedback',
          points: SEED_POINT_RULES.feedback_bonus,
        });
      } else {
        session.gallery_dwell_seconds = {
          'grand-hall': 480,
          'grand-staircase': 600,
          'four-caves': 720,
          'tutankhamun-main': 900,
          'khufu-boat': 540,
          'new-kingdom': 420,
        };
        session.artifact_dwell_seconds = {
          'art-ramses-ii': 360,
          'art-tut-mask': 660,
          'art-four-caves-relief': 420,
          'art-khufu-boat': 480,
        };
        session.completed_artifact_ids = [
          'art-ramses-ii',
          'art-tut-mask',
          'art-four-caves-relief',
          'art-khufu-boat',
        ];
        session.unlocked_fog_gallery_ids = ['four-caves', 'khufu-boat'];
        awardPointsIdempotent(record, {
          idempotency_key: 'demo:ramses',
          type: 'photo_quest',
          target_id: 'art-ramses-ii',
          points: SEED_POINT_RULES.ramses_opening_quest,
        });
        awardPointsIdempotent(record, {
          idempotency_key: 'demo:fog-four-caves',
          type: 'fog_clear',
          target_id: 'four-caves',
          points: SEED_POINT_RULES.fog_unlock,
        });
        awardPointsIdempotent(record, {
          idempotency_key: 'demo:fog-khufu',
          type: 'fog_clear',
          target_id: 'khufu-boat',
          points: SEED_POINT_RULES.fog_unlock,
        });
        awardPointsIdempotent(record, {
          idempotency_key: 'demo:quiz-tut',
          type: 'quiz',
          target_id: 'art-tut-mask',
          points: SEED_POINT_RULES.quiz_correct,
        });
        awardPointsIdempotent(record, {
          idempotency_key: 'demo:feedback',
          type: 'checkin',
          target_id: 'visit-feedback',
          points: SEED_POINT_RULES.feedback_bonus,
        });
      }

      record.feedback = {
        mood_rating: 5,
        quick_tag: 'loved_quests',
        submitted_at: new Date().toISOString(),
      };
      record.route = generateScenicRoute(session);
      const wrapped = buildGemWrapped(record);
      sessionStore.touch(record);

      const response: SeedWrappedSessionResponse = {
        session_id: session.session_id,
        session,
        wrapped,
      };
      return reply.code(201).send(response);
    },
  );
};
