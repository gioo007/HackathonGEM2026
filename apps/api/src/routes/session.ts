import type { FastifyPluginAsync } from 'fastify';
import {
  SEED_GROUP_PRESETS,
  SEED_PHARAOH_ARCHETYPES,
  SEED_PHARAOH_QUIZ,
  SEED_THEMES,
  type CreateSessionRequest,
  type UpdateOnboardingRequest,
} from '@gem/shared';
import { sessionStore } from '../store/sessionStore.js';
import { applyGroupProfileRules, computePharaohMatch } from '../services/pharaohQuiz.js';
import { generateScenicRoute } from '../engines/scenicRouteEngine.js';

/**
 * OWNER: Backend Dev A (V2: Frictionless Onboarding, Pharaoh Quiz, Group Mode & Avatar)
 * Routes:
 *   GET   /v1/onboarding/config
 *   POST  /v1/session
 *   GET   /v1/session/:id
 *   PATCH /v1/session/:id/onboarding
 *   POST  /v1/session/:id/programmes/:programmeId/toggle
 */
export const sessionRoutes: FastifyPluginAsync = async (app) => {
  // Static metadata bundle for Page 1 & Page 2 onboarding UI
  app.get('/onboarding/config', async () => ({
    themes: SEED_THEMES,
    group_presets: SEED_GROUP_PRESETS,
    pharaoh_quiz: SEED_PHARAOH_QUIZ,
    pharaoh_archetypes: SEED_PHARAOH_ARCHETYPES,
  }));

  // FR-01: Initialize persistent anonymous session from ticket redirect / QR
  app.post<{ Body: CreateSessionRequest }>('/session', async (req, reply) => {
    const body = req.body ?? {};
    const record = sessionStore.create({
      ticket_ref: body.ticket_ref,
      visit_date: body.visit_date,
      language: body.language,
    });
    return reply.code(201).send(record.session);
  });

  app.get<{ Params: { id: string } }>('/session/:id', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }
    return {
      session: record.session,
      pharaoh_archetype: SEED_PHARAOH_ARCHETYPES[record.session.pharaoh_match],
      has_route: Boolean(record.route),
    };
  });

  // FR-08..FR-12: Save Page 1 & Page 2 onboarding, compute Pharaoh match, apply group rules & build initial route
  app.patch<{
    Params: { id: string };
    Body: UpdateOnboardingRequest;
  }>('/session/:id/onboarding', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const body = req.body ?? {};
    const { session } = record;

    if (body.name !== undefined) session.name = body.name.trim() || 'Explorer';
    if (body.age !== undefined) session.age = body.age;
    if (body.theme !== undefined) session.theme = body.theme;
    if (body.special_needs !== undefined) session.special_needs = body.special_needs;
    if (body.group_type !== undefined) session.group_type = body.group_type;
    if (body.time_budget_min !== undefined) {
      session.time_budget_min = Math.max(30, Math.min(480, body.time_budget_min));
    }
    if (body.language !== undefined) session.language = body.language;

    if (body.avatar_config) {
      session.avatar_config = {
        ...session.avatar_config,
        ...body.avatar_config,
      };
    }

    const baseInterests = body.interests ?? session.interests;
    const groupAdjusted = applyGroupProfileRules(session.group_type, baseInterests);
    session.interests = groupAdjusted.interests;
    session.group_rally_point_id = groupAdjusted.rallyPointId;

    if (body.quiz_answers && body.quiz_answers.length > 0) {
      session.pharaoh_match = computePharaohMatch(body.quiz_answers);
    }

    session.onboarding_completed = true;
    sessionStore.touch(record);

    // Immediately generate personalized scenic route so the client gets an itinerary in one round-trip
    record.route = generateScenicRoute(session);

    return {
      session,
      pharaoh_archetype: SEED_PHARAOH_ARCHETYPES[session.pharaoh_match],
      route: record.route,
    };
  });

  // FR-04: Toggle "Add to My Journey" for a daily programme
  app.post<{ Params: { id: string; programmeId: string } }>(
    '/session/:id/programmes/:programmeId/toggle',
    async (req, reply) => {
      const record = sessionStore.get(req.params.id);
      if (!record) {
        return reply.code(404).send({ error: 'Session not found' });
      }
      const { programmeId } = req.params;
      const list = record.session.saved_programme_ids;
      const idx = list.indexOf(programmeId);
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        list.push(programmeId);
      }
      sessionStore.touch(record);
      return { saved_programme_ids: list };
    },
  );
};
