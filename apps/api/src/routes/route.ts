import type { FastifyPluginAsync } from 'fastify';
import type { RouteReplanRequest } from '@gem/shared';
import { sessionStore } from '../store/sessionStore.js';
import { generateScenicRoute } from '../engines/scenicRouteEngine.js';

/**
 * OWNER: Backend Dev B (V3: Scenic Route Generation & Heatmap/Constraint Replanning)
 * Routes:
 *   POST /v1/session/:id/route/generate
 *   GET  /v1/session/:id/route
 *   POST /v1/session/:id/route/replan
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

  // Deterministic replan when active crowd heatmap changes or visitor adjusts time/accessibility constraints
  app.post<{
    Params: { id: string };
    Body: RouteReplanRequest;
  }>('/session/:id/route/replan', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const overrides = req.body ?? {};
    record.route = generateScenicRoute(record.session, overrides);
    sessionStore.touch(record);
    return record.route;
  });
};
