import type { FastifyPluginAsync } from 'fastify';
import { crowdCameraAdapter } from '../adapters/crowdCameraAdapter.js';
import { sessionStore } from '../store/sessionStore.js';
import { generateScenicRoute } from '../engines/scenicRouteEngine.js';

/**
 * OWNER: Backend Dev B (V3: GEM Traffic Camera Feed & Live Demo Crowd-Spike Controls)
 * Routes:
 *   GET  /v1/crowd/live
 *   POST /v1/demo/crowd-spike
 *   POST /v1/demo/crowd-reset
 */
export const crowdRoutes: FastifyPluginAsync = async (app) => {
  app.get('/crowd/live', async () => ({
    camera_feed: 'simulated_gem_cctv',
    readings: crowdCameraAdapter.getAllLiveDensities(),
  }));

  // V3 H5 Presenter Control: Spike crowd density (e.g., tutankhamun-main -> 0.94) & optionally auto-replan a session
  app.post<{
    Body: { gallery_id?: string; density?: number; session_id?: string };
  }>('/demo/crowd-spike', async (req) => {
    const galleryId = req.body?.gallery_id ?? 'tutankhamun-main';
    const density = req.body?.density ?? 0.94;
    const reading = crowdCameraAdapter.spikeGalleryCrowd(galleryId, density);

    let replannedRoute = null;
    if (req.body?.session_id) {
      const record = sessionStore.get(req.body.session_id);
      if (record) {
        record.route = generateScenicRoute(record.session);
        sessionStore.touch(record);
        replannedRoute = record.route;
      }
    }

    return {
      reading,
      replanned_route: replannedRoute,
    };
  });

  app.post('/demo/crowd-reset', async () => {
    crowdCameraAdapter.resetOverrides();
    return {
      reset: true,
      readings: crowdCameraAdapter.getAllLiveDensities(),
    };
  });
};
