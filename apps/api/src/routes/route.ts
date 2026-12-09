import type { FastifyPluginAsync } from 'fastify';
import type { RouteReplanRequest } from '@gem/shared';
import { sessionStore } from '../store/sessionStore.js';
import { computeRouteDiff, generateScenicRoute } from '../engines/scenicRouteEngine.js';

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

  // Deterministic mid-visit replan: preserves completed stops, applies heatmap/time/step-free constraints,
  // and returns the updated route plus a structured diff for toast notifications.
  app.post<{
    Params: { id: string };
    Body: RouteReplanRequest;
  }>('/session/:id/route/replan', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const beforeRoute = record.route;
    const overrides = req.body ?? {};
    const updatedRoute = generateScenicRoute(record.session, overrides, beforeRoute);
    const routeDiff = computeRouteDiff(beforeRoute, updatedRoute);

    record.route = updatedRoute;
    sessionStore.touch(record);

    return {
      ...updatedRoute,
      route_diff: routeDiff,
    };
  });
};
