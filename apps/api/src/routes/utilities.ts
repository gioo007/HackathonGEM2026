import type { FastifyPluginAsync } from 'fastify';
import { SEED_AMENITIES, type AmenityCategory } from '@gem/shared';
import { sessionStore } from '../store/sessionStore.js';
import { findNearestAmenityPath } from '../engines/amenityPathfinder.js';
import { locationAdapter } from '../adapters/locationAdapter.js';

const VALID_CATEGORIES = new Set<AmenityCategory>([
  'toilet_m',
  'toilet_f',
  'toilet_acc',
  'seating',
  'meeting_point',
  'emergency_exit',
  'clinic',
  'security',
  'restaurant',
  'gate',
]);

/**
 * OWNER: Backend Dev B (M5: Utility Dock Nearest Pathfinder & V4 Walk Trace Replay)
 * Routes:
 *   GET /v1/utilities
 *   GET /v1/session/:id/utilities/nearest?category=toilet_acc
 *   GET /v1/demo/walk-trace
 */
export const utilityRoutes: FastifyPluginAsync = async (app) => {
  app.get('/utilities', async () => ({
    amenities: SEED_AMENITIES,
  }));

  // FR-22: Highlight nearest facility & draw immediate indoor walking path
  app.get<{
    Params: { id: string };
    Querystring: { category?: AmenityCategory; step_free?: string };
  }>('/session/:id/utilities/nearest', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const category = req.query.category;
    if (!category || !VALID_CATEGORIES.has(category)) {
      return reply.code(400).send({
        error: 'Valid category query param required',
        valid_categories: Array.from(VALID_CATEGORIES),
      });
    }

    const stepFreeOnly =
      req.query.step_free === 'true' ||
      category === 'toilet_acc' ||
      record.session.special_needs.includes('wheelchair_ramps');

    const result = findNearestAmenityPath({
      fromCoords: record.session.current_location,
      fromGalleryId: record.session.current_gallery_id,
      category,
      stepFreeOnly,
    });

    if (!result) {
      return reply.code(404).send({ error: `No reachable facility found for category ${category}` });
    }

    return result;
  });

  // V4 H5: Deterministic 30-second walk replay for stage demo
  app.get('/demo/walk-trace', async () => ({
    steps: locationAdapter.getDemoWalkTrace(),
  }));
};
