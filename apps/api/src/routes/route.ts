import type { FastifyPluginAsync } from 'fastify';
import type { RouteReplanRequest } from '@gem/shared';
import { sessionStore } from '../store/sessionStore.js';
import { generateScenicRoute } from '../engines/scenicRouteEngine.js';
import { replanScenicRoute } from '../engines/replanEngine.js';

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

  // Deterministic mid-visit replan: starts from the gallery the visitor is standing in,
  // keeps completed stops, takes `minutes_behind` off the remaining time, and returns the
  // updated route, a structured diff for toasts, and one reason per added/dropped/moved stop.
  app.post<{
    Params: { id: string };
    Body: RouteReplanRequest;
  }>('/session/:id/route/replan', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const beforeRoute = record.route;
    const request = req.body ?? {};

    const result = replanScenicRoute({
      session: record.session,
      beforeRoute,
      request,
    });

    record.route = {
      route_id: result.route_id,
      session_id: result.session_id,
      generated_at: result.generated_at,
      total_estimated_min: result.total_estimated_min,
      total_walk_min: result.total_walk_min,
      total_walk_distance_m: result.total_walk_distance_m,
      accessible_only: result.accessible_only,
      stops: result.stops,
      crowd_reroute_applied: result.crowd_reroute_applied,
      crowd_alert_message: result.crowd_alert_message,
      group_rally_point_id: result.group_rally_point_id,
      closing_time_capped: result.closing_time_capped,
      preserved_completed_count: result.preserved_completed_count,
    };
    if (request.current_gallery_id) {
      record.session.current_gallery_id = request.current_gallery_id;
    }
    sessionStore.touch(record);

    return result;
  });
};
