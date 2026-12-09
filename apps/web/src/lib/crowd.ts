import crowdCurves from '@/data/crowd-curves.json';
import type { CrowdProvider, CrowdSnapshot } from '@/lib/types';

/**
 * Crowd data interface with three implementations (Section 9):
 * 1. LiveCrowdProvider (calls /api/crowd/snapshot, may 503 or return stale >10min)
 * 2. HistoricalCrowdProvider (interpolates data/crowd-curves.json to current minute)
 * 3. SimulatedCrowdProvider (dev toggle forcing a gallery to 0.90 occupancy for live reroute demo)
 */

const STALE_MS = 10 * 60 * 1000;

type CurveMap = Record<string, { weekday: Record<string, number>; weekend: Record<string, number> }>;

export class HistoricalCrowdProvider implements CrowdProvider {
  async getSnapshot(): Promise<CrowdSnapshot> {
    const now = new Date();
    const isWeekend = now.getDay() === 5 || now.getDay() === 6; // Fri/Sat weekend in Egypt
    const dayKey = isWeekend ? 'weekend' : 'weekday';
    const rawHour = now.getHours();
    const hour = Math.max(9, Math.min(17, rawHour < 9 || rawHour > 18 ? 11 : rawHour));
    const nextHour = Math.min(18, hour + 1);
    const minuteFraction = now.getMinutes() / 60;

    const curves = crowdCurves.galleries as CurveMap;
    const galleries: CrowdSnapshot['galleries'] = {};

    for (const [galleryId, series] of Object.entries(curves)) {
      const table = series[dayKey];
      const h0 = table[String(hour)] ?? 0.35;
      const h1 = table[String(nextHour)] ?? h0;
      const interpolated = Number((h0 + (h1 - h0) * minuteFraction).toFixed(2));
      const diff = h1 - h0;
      const trend: 'rising' | 'falling' | 'flat' =
        diff > 0.04 ? 'rising' : diff < -0.04 ? 'falling' : 'flat';
      galleries[galleryId] = { occupancy: interpolated, trend };
    }

    return {
      status: 'estimated',
      takenAt: now.toISOString(),
      galleries,
    };
  }
}

export class SimulatedCrowdProvider implements CrowdProvider {
  private readonly congestedGalleryId: string;
  private readonly base = new HistoricalCrowdProvider();

  constructor(congestedGalleryId = 'gal-new-kingdom') {
    this.congestedGalleryId = congestedGalleryId;
  }

  async getSnapshot(): Promise<CrowdSnapshot> {
    const snapshot = await this.base.getSnapshot();
    const calmGalleries = Object.fromEntries(
      Object.entries(snapshot.galleries).map(([id, val]) => [
        id,
        { ...val, occupancy: Math.min(val.occupancy, 0.58) },
      ]),
    );
    return {
      status: 'estimated',
      takenAt: new Date().toISOString(),
      galleries: {
        ...calmGalleries,
        [this.congestedGalleryId]: { occupancy: 0.9, trend: 'rising' },
      },
    };
  }
}

export class LiveCrowdProvider implements CrowdProvider {
  private readonly endpoint: string;
  private readonly simulate503: boolean;

  constructor(endpoint = '/api/crowd/snapshot', simulate503 = false) {
    this.endpoint = endpoint;
    this.simulate503 = simulate503;
  }

  async getSnapshot(): Promise<CrowdSnapshot> {
    if (this.simulate503) {
      throw new Error('503 Service Unavailable');
    }
    const res = await fetch(this.endpoint, { cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`Crowd endpoint ${res.status}`);
    }
    const data = (await res.json()) as CrowdSnapshot;
    const ageMs = Date.now() - new Date(data.takenAt).getTime();
    if (!Number.isFinite(ageMs) || ageMs > STALE_MS) {
      throw new Error('Stale crowd snapshot (>10m)');
    }
    return { ...data, status: 'live' };
  }
}

export async function resolveCrowdSnapshot(options: {
  useMock: boolean;
  simulateCongestion: boolean;
  simulateLive503: boolean;
  congestedGalleryId?: string;
}): Promise<CrowdSnapshot> {
  if (options.simulateCongestion) {
    const sim = new SimulatedCrowdProvider(options.congestedGalleryId ?? 'gal-new-kingdom');
    return sim.getSnapshot();
  }

  const historical = new HistoricalCrowdProvider();

  if (options.useMock) {
    // In mock mode: simulate live returning 503 if toggled, otherwise return live-status snapshot from curves
    if (options.simulateLive503) {
      return historical.getSnapshot(); // silent fallback with status: 'estimated'
    }
    const base = await historical.getSnapshot();
    return { ...base, status: 'live' };
  }

  try {
    const live = new LiveCrowdProvider('/api/crowd/snapshot', options.simulateLive503);
    return await live.getSnapshot();
  } catch {
    // Silent fallback to historical — never show an error (Section 9)
    return historical.getSnapshot();
  }
}

export function getCrowdBand(occupancy?: number): {
  label: 'Calm' | 'Moderate' | 'Busy';
  isBusy: boolean;
} {
  const val = occupancy ?? 0.35;
  if (val >= 0.7) return { label: 'Busy', isBusy: true };
  if (val >= 0.45) return { label: 'Moderate', isBusy: false };
  return { label: 'Calm', isBusy: false };
}
