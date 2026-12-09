import type { FastifyPluginAsync } from 'fastify';
import type { AskAiRequest } from '@gem/shared';
import { sessionStore } from '../store/sessionStore.js';
import { generateScenicRoute } from '../engines/scenicRouteEngine.js';
import { runAskAiReroute } from '../engines/askAiEngine.js';

/**
 * OWNER: Backend Dev B (V3: Scenic Route Generation & "Ask AI" Rerouter)
 * Routes:
 *   POST /v1/session/:id/route/generate
 *   GET  /v1/session/:id/route
 *   POST /v1/session/:id/ask-ai
 */
export const routeRoutes: FastifyPluginAsync = async (app) => {
  app.post<{ Params: { id: string } }>('/session/:id/route/generate', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    record.route = generateScenicRoute(record.session);
    sessionStore.touch(record);
    return record.route;
  });

  app.get<{ Params: { id: string } }>('/session/:id/route', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    if (!record.route) {
      record.route = generateScenicRoute(record.session);
    }
    return record.route;
  });

  // FR-16: "Ask AI" natural-language rerouter (<= 2.0s p95)
  app.post<{
    Params: { id: string };
    Body: AskAiRequest;
  }>('/session/:id/ask-ai', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const result = await runAskAiReroute(record.session, record.route, {
      prompt: req.body?.prompt ?? '',
      quick_intent: req.body?.quick_intent,
    });

    record.route = result.updated_route;
    sessionStore.touch(record);
    return result;
  });
};
