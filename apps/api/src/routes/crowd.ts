import type { FastifyPluginAsync } from 'fastify';
import type {
  CrowdHeatmapPresetId,
  DiscoveryHookOffer,
  RouteDiff,
  ScenicRoute,
} from '@gem/shared';
import { crowdCameraAdapter } from '../adapters/crowdCameraAdapter.js';
import { sessionStore } from '../store/sessionStore.js';
import { computeRouteDiff, generateScenicRoute } from '../engines/scenicRouteEngine.js';
import {
  findCrowdedUpcomingGallery,
  suggestDiscoveryHook,
} from '../services/discoveryHookEngine.js';

/**
 * OWNER: Backend Dev B (V3: Ready-to-Use Hardcoded Crowd Camera Heatmaps & Demo Controls)
 * Routes:
 *   GET  /v1/crowd/heatmap
 *   GET  /v1/crowd/presets
 *   POST /v1/demo/heatmap-preset
 */
export const crowdRoutes: FastifyPluginAsync = async (app) => {
  // Returns the active ready-to-use indoor heatmap (per-gallery density + x/y hotspot blobs)
  app.get('/crowd/heatmap', async () => crowdCameraAdapter.getActiveHeatmap());

  // Lists all hardcoded heatmap scenarios available for testing & live demo
  app.get('/crowd/presets', async () => ({
    active_preset_id: crowdCameraAdapter.getActiveHeatmap().preset_id,
    presets: crowdCameraAdapter.listPresets(),
  }));

  // Presenter control: switch active hardcoded heatmap preset (e.g. 'tutankhamun_spike'),
  // auto-replan the visitor's active route (preserving completed stops), and return route_diff for UI toasts.
  app.post<{
    Body: { preset_id?: CrowdHeatmapPresetId; session_id?: string };
  }>('/demo/heatmap-preset', async (req) => {
    const presetId: CrowdHeatmapPresetId = req.body?.preset_id ?? 'tutankhamun_spike';
    const heatmap = crowdCameraAdapter.setActivePreset(presetId);

    let replannedRoute: ScenicRoute | null = null;
    let routeDiff: RouteDiff | null = null;
    let redistributionHook: DiscoveryHookOffer | null = null;

    if (req.body?.session_id) {
      const record = sessionStore.get(req.body.session_id);
      if (record) {
        const beforeRoute = record.route;
        replannedRoute = generateScenicRoute(record.session, {}, beforeRoute);
        routeDiff = computeRouteDiff(beforeRoute, replannedRoute);
        record.route = replannedRoute;

        const crowdedUpcomingId = findCrowdedUpcomingGallery(record);
        if (crowdedUpcomingId) {
          redistributionHook = suggestDiscoveryHook(record, {
            sourceGalleryId: record.session.current_gallery_id,
            trigger: 'crowd_redistribution',
            crowdedUpcomingGalleryId: crowdedUpcomingId,
          }).hook;
        }

        sessionStore.touch(record);
      }
    }

    return {
      heatmap,
      replanned_route: replannedRoute,
      route_diff: routeDiff,
      redistribution_hook: redistributionHook,
    };
  });
};
