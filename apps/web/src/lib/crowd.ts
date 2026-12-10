import crowdCurves from '@/data/crowd-curves.json';
import type { CrowdProvider, CrowdSnapshot } from '@/lib/types';

/**
 * Crowd data providers (honest status at the source):
 * 1. HistoricalCrowdProvider: interpolates data/crowd-curves.json to current minute -> status: 'estimated'
 * 2. SimulatedCrowdProvider: DevSwitcher trigger forcing Gallery 4 (optional) & Tutankhamun (must-see)
 *    busy for the crowd-reroute demo -> status: 'simulated'
 * 3. LiveCrowdProvider: only used when NEXT_PUBLIC_USE_MOCK=false and /v1 endpoint succeeds -> status: 'live'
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
        { ...val, occupancy: Math.min(val.occupancy, 0.52) },
      ]),
    );
    return {
      status: 'simulated',
      takenAt: new Date().toISOString(),
      galleries: {
        ...calmGalleries,
        // Force optional galleries (Old Kingdom, Family Pavilion, Gallery 4) and Tutankhamun
        // (must-see) busy so the demo defers optional galleries while keeping Tutankhamun locked.
        [this.congestedGalleryId]: { occupancy: 0.9, trend: 'rising' },
        'gal-old-kingdom': { occupancy: 0.88, trend: 'rising' },
        'gal-children-pavilion': { occupancy: 0.86, trend: 'rising' },
        'gal-tutankhamun': { occupancy: 0.92, trend: 'rising' },
      },
    };
  }
}

export class LiveCrowdProvider implements CrowdProvider {
  private readonly endpoint: string;
  private readonly simulate503: boolean;

  constructor(endpoint = '/v1/crowd/heatmap', simulate503 = false) {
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
    // In mock mode, crowd comes from historical curves (never falsely stamped as live).
    // When simulateLive503 is toggled, it also falls back cleanly to historical curves.
    return historical.getSnapshot();
  }

  try {
    const base = process.env.NEXT_PUBLIC_API_BASE ?? 'http://localhost:3001';
    const live = new LiveCrowdProvider(`${base}/v1/crowd/heatmap`, options.simulateLive503);
    return await live.getSnapshot();
  } catch {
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

export function formatCrowdSourceLabel(
  status?: 'live' | 'estimated' | 'simulated' | 'unavailable',
): string {
  if (status === 'simulated') return 'Simulated for this demo';
  if (status === 'unavailable') return 'Crowd data unavailable';
  if (status === 'live') return 'Measured feed';
  return 'Estimated from typical days';
}
