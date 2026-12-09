import type { FastifyPluginAsync } from 'fastify';
import type { CrowdHeatmapPresetId } from '@gem/shared';
import { crowdCameraAdapter } from '../adapters/crowdCameraAdapter.js';
import { sessionStore } from '../store/sessionStore.js';
import { generateScenicRoute } from '../engines/scenicRouteEngine.js';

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

  // Presenter control: switch active hardcoded heatmap preset (e.g. 'tutankhamun_spike')
  // and optionally auto-replan the visitor's active scenic route
  app.post<{
    Body: { preset_id?: CrowdHeatmapPresetId; session_id?: string };
  }>('/demo/heatmap-preset', async (req) => {
    const presetId: CrowdHeatmapPresetId = req.body?.preset_id ?? 'tutankhamun_spike';
    const heatmap = crowdCameraAdapter.setActivePreset(presetId);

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
      heatmap,
      replanned_route: replannedRoute,
    };
  });
};
