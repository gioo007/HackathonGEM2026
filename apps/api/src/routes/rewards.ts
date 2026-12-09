import type { FastifyPluginAsync } from 'fastify';
import {
  SEED_OFFERS,
  SEED_POINT_RULES,
  type FeedbackRequest,
  type FeedbackResponse,
  type RedeemRequest,
  type WalletResponse,
} from '@gem/shared';
import { sessionStore } from '../store/sessionStore.js';
import {
  awardPointsIdempotent,
  calculatePostVisitDiscountPct,
  getPointsSummary,
  redeemOfferVoucher,
} from '../services/pointsLedger.js';
import { buildGemWrapped } from '../services/wrappedGenerator.js';

/**
 * OWNER: Backend Dev A (V5: Points Wallet, Shop/Café Offers, GEM Wrapped & Feedback)
 * Routes:
 *   GET  /v1/session/:id/wallet
 *   POST /v1/session/:id/redeem
 *   GET  /v1/session/:id/wrapped
 *   POST /v1/session/:id/feedback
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
  }>('/session/:id/redeem', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const result = redeemOfferVoucher(record, req.body.offer_id);
    if (!result.ok) {
      return reply.code(400).send({ error: result.error });
    }

    sessionStore.touch(record);
    return {
      voucher: result.voucher,
      available_points: result.availablePoints,
    };
  });

  // FR-24 & FR-25: Generate "GEM Wrapped" swipeable story cards + post-visit souvenir discount
  app.get<{ Params: { id: string } }>('/session/:id/wrapped', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }
    return buildGemWrapped(record);
  });

  // FR-26: Frictionless 2-step feedback prompt unlocking bonus points & GEM Wrapped
  app.post<{
    Params: { id: string };
    Body: FeedbackRequest;
  }>('/session/:id/feedback', async (req, reply) => {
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
};
