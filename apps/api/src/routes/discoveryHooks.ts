import type { FastifyPluginAsync } from 'fastify';
import type {
  DiscoveryHookAcceptRequest,
  DiscoveryHookAcceptResponse,
  DiscoveryHookDeclineResponse,
  DiscoveryHookListResponse,
  DiscoveryHookNextResponse,
  DiscoveryHookTrigger,
} from '@gem/shared';
import { sessionStore } from '../store/sessionStore.js';
import {
  acceptDiscoveryHook,
  declineDiscoveryHook,
  suggestDiscoveryHook,
} from '../services/discoveryHookEngine.js';

const nextHookQuerySchema = {
  querystring: {
    type: 'object',
    properties: {
      source_gallery_id: { type: 'string', maxLength: 64 },
      trigger: {
        type: 'string',
        enum: ['gallery_completed', 'crowd_redistribution', 'manual'],
      },
      crowded_gallery_id: { type: 'string', maxLength: 64 },
      current_time_hhmm: { type: 'string', pattern: '^\\d{1,2}:\\d{2}$' },
      force_fresh: { type: 'string', enum: ['true', 'false'] },
    },
  },
} as const;

const acceptHookSchema = {
  body: {
    type: 'object',
    properties: {
      current_time_hhmm: { type: 'string', pattern: '^\\d{1,2}:\\d{2}$' },
    },
  },
} as const;

/**
 * Personalized Discovery Hooks & Curiosity-Driven Crowd Redistribution API.
 *
 * Routes:
 *   GET  /v1/session/:id/discovery-hooks
 *   GET  /v1/session/:id/discovery-hooks/next
 *   POST /v1/session/:id/discovery-hooks/:offerId/accept
 *   POST /v1/session/:id/discovery-hooks/:offerId/decline
 */
export const discoveryHookRoutes: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { id: string } }>('/session/:id/discovery-hooks', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const activeAccepted =
      record.discovery_hooks.find((o) => o.status === 'accepted') ?? null;

    const response: DiscoveryHookListResponse = {
      session_id: record.session.session_id,
      offers: record.discovery_hooks,
      active_accepted: activeAccepted,
    };
    return response;
  });

  app.get<{
    Params: { id: string };
    Querystring: {
      source_gallery_id?: string;
      trigger?: DiscoveryHookTrigger;
      crowded_gallery_id?: string;
      current_time_hhmm?: string;
      force_fresh?: 'true' | 'false';
    };
  }>('/session/:id/discovery-hooks/next', { schema: nextHookQuerySchema }, async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const result = suggestDiscoveryHook(record, {
      sourceGalleryId: req.query.source_gallery_id,
      trigger: req.query.trigger,
      crowdedUpcomingGalleryId: req.query.crowded_gallery_id,
      currentTimeHhmm: req.query.current_time_hhmm,
      forceFresh: req.query.force_fresh === 'true',
    });

    if (result.hook) {
      sessionStore.touch(record);
    }

    const response: DiscoveryHookNextResponse = {
      hook: result.hook,
      reason: result.reason,
    };
    return response;
  });

  app.post<{
    Params: { id: string; offerId: string };
    Body: DiscoveryHookAcceptRequest;
  }>(
    '/session/:id/discovery-hooks/:offerId/accept',
    { schema: acceptHookSchema },
    async (req, reply) => {
      const record = sessionStore.get(req.params.id);
      if (!record) {
        return reply.code(404).send({ error: 'Session not found' });
      }

      const result = acceptDiscoveryHook(record, req.params.offerId, {
        currentTimeHhmm: req.body?.current_time_hhmm,
      });
      if (!result.ok) {
        return reply.code(result.status).send({ error: result.error });
      }

      sessionStore.touch(record);
      const response: DiscoveryHookAcceptResponse = {
        offer: result.offer,
        route: result.route,
        route_diff: result.routeDiff,
      };
      return response;
    },
  );

  app.post<{
    Params: { id: string; offerId: string };
  }>('/session/:id/discovery-hooks/:offerId/decline', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const result = declineDiscoveryHook(record, req.params.offerId);
    if (!result.ok) {
      return reply.code(result.status).send({ error: result.error });
    }

    sessionStore.touch(record);
    const response: DiscoveryHookDeclineResponse = {
      offer: result.offer,
      route: result.route,
    };
    return response;
  });
};
