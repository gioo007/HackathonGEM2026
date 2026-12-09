import type { FastifyPluginAsync } from 'fastify';
import {
  SEED_GALLERIES,
  SEED_GATES,
  SEED_PANORAMAS,
  SEED_PARKING_FEES,
  SEED_PROGRAMMES,
  type PrevisitBundleResponse,
  type TransportMode,
} from '@gem/shared';
import { crowdCameraAdapter } from '../adapters/crowdCameraAdapter.js';

/**
 * OWNER: Backend Dev A (V1: Pre-Visit Portal, 3D Walkthrough & Arrival Logistics)
 * Routes:
 *   GET /v1/previsit/bundle?date=YYYY-MM-DD&transport=taxi|uber|private_car|school_bus
 */
export const previsitRoutes: FastifyPluginAsync = async (app) => {
  app.get<{
    Querystring: { date?: string; transport?: TransportMode };
  }>('/previsit/bundle', async (req) => {
    const ticketDate = req.query.date ?? '2026-12-10';
    const transportMode: TransportMode =
      req.query.transport &&
      ['taxi', 'uber', 'private_car', 'school_bus'].includes(req.query.transport)
        ? req.query.transport
        : 'uber';

    const dropoffOrParking =
      SEED_GATES.find(
        (g) =>
          g.role !== 'pedestrian_entry' &&
          g.role !== 'exit' &&
          g.supported_modes.includes(transportMode),
      ) ?? SEED_GATES[0]!;

    const entryGate = SEED_GATES.find((g) => g.role === 'pedestrian_entry') ?? SEED_GATES[0]!;
    const exitGate = SEED_GATES.find((g) => g.role === 'exit') ?? SEED_GATES[SEED_GATES.length - 1]!;

    // Filter programmes for the visitor's ticket date (fallback to full schedule if another date is passed in demo)
    const matchingProgrammes = SEED_PROGRAMMES.filter((p) => p.date === ticketDate);
    const programmes = matchingProgrammes.length > 0 ? matchingProgrammes : SEED_PROGRAMMES;

    // Enrich galleries with live simulated camera densities
    const liveReadings = crowdCameraAdapter.getAllLiveDensities();
    const galleries = SEED_GALLERIES.map((g) => {
      const reading = liveReadings.find((r) => r.gallery_id === g.gallery_id);
      return {
        ...g,
        crowd_density: reading ? reading.density : g.base_crowd_density,
      };
    });

    const response: PrevisitBundleResponse = {
      ticket_date: ticketDate,
      transport_mode: transportMode,
      recommended_arrival: {
        dropoff_or_parking_gate: dropoffOrParking,
        entry_gate: entryGate,
        exit_gate: exitGate,
      },
      all_gates: SEED_GATES,
      parking_fees: SEED_PARKING_FEES,
      panoramas: SEED_PANORAMAS,
      galleries,
      programmes,
    };

    return response;
  });
};
