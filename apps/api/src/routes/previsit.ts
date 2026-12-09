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

const DEFAULT_TICKET_DATE = '2026-12-10';
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const TRANSPORT_ALIASES: Record<string, TransportMode> = {
  taxi: 'taxi',
  cab: 'taxi',
  uber: 'uber',
  careem: 'uber',
  rideshare: 'uber',
  private_car: 'private_car',
  car: 'private_car',
  private: 'private_car',
  school_bus: 'school_bus',
  bus: 'school_bus',
  coach: 'school_bus',
  tour_bus: 'school_bus',
};

function normalizeTicketRef(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 40);
  return cleaned.length > 0 ? cleaned : undefined;
}

function normalizeTicketDate(raw?: string): string {
  if (!raw) return DEFAULT_TICKET_DATE;
  const trimmed = raw.trim();
  if (!DATE_PATTERN.test(trimmed)) return DEFAULT_TICKET_DATE;
  const parsed = Date.parse(`${trimmed}T00:00:00Z`);
  return Number.isFinite(parsed) ? trimmed : DEFAULT_TICKET_DATE;
}

function normalizeTransportMode(raw?: string): TransportMode {
  if (!raw) return 'uber';
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return TRANSPORT_ALIASES[key] ?? 'uber';
}

/**
 * OWNER: Backend Dev A (V1: Pre-Visit Portal, 3D Walkthrough & Arrival Logistics)
 * Routes:
 *   GET /v1/previsit/bundle?ticket_ref=...&date=YYYY-MM-DD&transport=taxi|uber|private_car|school_bus
 */
export const previsitRoutes: FastifyPluginAsync = async (app) => {
  app.get<{
    Querystring: { ticket_ref?: string; date?: string; transport?: string };
  }>('/previsit/bundle', async (req) => {
    const ticketRef = normalizeTicketRef(req.query.ticket_ref);
    const ticketDate = normalizeTicketDate(req.query.date);
    const transportMode = normalizeTransportMode(req.query.transport);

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

    // Enrich galleries with live simulated camera densities from active heatmap (used by the interactive map heat-signature toggle)
    const liveReadings = crowdCameraAdapter.getAllLiveDensities();
    const galleries = SEED_GALLERIES.map((g) => {
      const reading = liveReadings.find((r) => r.gallery_id === g.gallery_id);
      return {
        ...g,
        crowd_density: reading ? reading.density : g.base_crowd_density,
      };
    });

    const response: PrevisitBundleResponse = {
      ...(ticketRef ? { ticket_ref: ticketRef } : {}),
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
