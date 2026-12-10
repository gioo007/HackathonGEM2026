import { SEED_ARTIFACTS } from '@/data/seed';
import type { Artifact } from '@/lib/types';

export interface MeterPoint {
  x: number; // meters East (left -> right)
  y: number; // meters South (top -> bottom; 0° North = decreasing y)
}

export type ArtifactMarkerIcon = 'crown' | 'mask' | 'sphinx' | 'boat';

export interface VirtualArtifactSpot {
  slot: number;
  artifact_id: string;
  gallery_code: string;
  iconKey: ArtifactMarkerIcon;
  accent: string;
  /** Position in meters inside the base 29m x 21m official GEM brochure grid */
  pos: MeterPoint;
}

export type RoomScalePreset = 'compact' | 'hall';

/**
 * Matches the exact 560x658 true aspect ratio of the traced GEM building footprint
 * in `src/data/floorplan.ts`, so every normalized [nx, ny] coordinate maps 1:1 to meters.
 */
export const BASE_HALL_WIDTH_M = 28;
export const BASE_HALL_HEIGHT_M = 32.9;

/** Main Entrance / Gallery 05–01 spine anchor (matches floorplan.ts) */
export const START_ANCHOR_BASE: MeterPoint = { x: 14.4, y: 21.8 };

export const ROOM_SCALE_CONFIG: Record<
  RoomScalePreset,
  { multiplier: number; defaultRadiusM: number; label: string }
> = {
  compact: {
    multiplier: 0.55, // ~16m x 11.5m (ideal for live phone walk testing in a room / booth)
    defaultRadiusM: 2.0,
    label: 'Small Room (3–6m)',
  },
  hall: {
    multiplier: 1.0, // 29m x 21m (ideal for open gallery / hall walk)
    defaultRadiusM: 2.8,
    label: 'Museum Hall (5–11m)',
  },
};

/**
 * Anchored directly to the exact official GEM gallery centroids from `OFFICIAL_GEM_ZONES`:
 * - Ramses II: Grand Hall Atrium ([0.1724, 0.8381])
 * - Hatshepsut Sphinx: Grand Staircase ([0.1448, 0.6000])
 * - Tutankhamun Mask: Gallery 08 New Kingdom Kingship ([0.4517, 0.4000])
 * - Khufu Solar Boat: Gallery 03 Early Beliefs ([0.8190, 0.8381])
 */
export const DEFAULT_VIRTUAL_ARTIFACTS: VirtualArtifactSpot[] = [
  {
    slot: 1,
    artifact_id: 'art-ramses-ii',
    gallery_code: 'Atrium',
    iconKey: 'crown',
    accent: '#C09A3E',
    pos: { x: 5.0, y: 17.6 },
  },
  {
    slot: 2,
    artifact_id: 'art-hatshepsut-sphinx',
    gallery_code: 'Staircase',
    iconKey: 'sphinx',
    accent: '#1C3C6E',
    pos: { x: 4.2, y: 12.6 },
  },
  {
    slot: 3,
    artifact_id: 'art-tut-mask',
    gallery_code: '08',
    iconKey: 'mask',
    accent: '#B4572A',
    pos: { x: 13.1, y: 8.4 },
  },
  {
    slot: 4,
    artifact_id: 'art-khufu-boat',
    gallery_code: '03',
    iconKey: 'boat',
    accent: '#2E8B87',
    pos: { x: 23.75, y: 17.6 },
  },
];

export function resolveArtifactById(id: string): Artifact {
  return SEED_ARTIFACTS.find((a) => a.id === id) ?? SEED_ARTIFACTS[0]!;
}

export function scalePoint(pt: MeterPoint, multiplier: number): MeterPoint {
  return { x: pt.x * multiplier, y: pt.y * multiplier };
}

export function normToMeters(
  norm: [number, number],
  widthM: number,
  heightM: number,
): MeterPoint {
  return { x: norm[0] * widthM, y: norm[1] * heightM };
}

export function distMeters(a: MeterPoint, b: MeterPoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Bearing in degrees [0, 360) in floor-plan space where 0° = Up (North, -y).
 */
export function bearingInHall(from: MeterPoint, to: MeterPoint): number {
  const dx = to.x - from.x;
  const dy = -(to.y - from.y);
  const rad = Math.atan2(dx, dy);
  return ((rad * 180) / Math.PI + 360) % 360;
}

export function stepInDirection(
  pos: MeterPoint,
  headingDeg: number,
  stepMeters: number,
  bounds: { widthM: number; heightM: number },
): MeterPoint {
  const rad = (headingDeg * Math.PI) / 180;
  const nextX = pos.x + Math.sin(rad) * stepMeters;
  const nextY = pos.y - Math.cos(rad) * stepMeters;
  const margin = 0.6;
  return {
    x: Math.max(margin, Math.min(bounds.widthM - margin, nextX)),
    y: Math.max(margin, Math.min(bounds.heightM - margin, nextY)),
  };
}

export function smoothAngleDeg(current: number, target: number, alpha = 0.25): number {
  const diff = ((((target - current) % 360) + 540) % 360) - 180;
  return (current + diff * alpha + 360) % 360;
}

export function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export function relativeDirectionHint(
  playerHeadingDeg: number,
  targetBearingDeg: number,
): string {
  const diff = ((((targetBearingDeg - playerHeadingDeg) % 360) + 540) % 360) - 180;
  const abs = Math.abs(diff);
  if (abs <= 30) return 'straight ahead';
  if (abs >= 150) return 'behind you';
  if (diff > 30 && diff < 150) return 'to your right';
  return 'to your left';
}

export function formatShortMeters(m: number): string {
  const val = m < 10 ? m.toFixed(1) : Math.round(m).toString();
  return `${val}m`;
}

/**
 * Lightweight accelerometer step detector tuned for holding a phone while walking indoors.
 */
export class StepDetector {
  private gravityEst = 9.81;
  private initialized = false;
  private aboveThreshold = false;
  private lastStepTimeMs = 0;

  reset() {
    this.gravityEst = 9.81;
    this.initialized = false;
    this.aboveThreshold = false;
    this.lastStepTimeMs = 0;
  }

  feed(
    ax: number,
    ay: number,
    az: number,
    nowMs: number,
    threshold = 1.25,
    minIntervalMs = 360,
  ): { stepped: boolean; dynamicMag: number } {
    const mag = Math.hypot(ax, ay, az);
    if (!this.initialized) {
      this.gravityEst = mag;
      this.initialized = true;
      return { stepped: false, dynamicMag: 0 };
    }

    this.gravityEst = this.gravityEst * 0.9 + mag * 0.1;
    const dynamic = mag - this.gravityEst;

    if (!this.aboveThreshold && dynamic >= threshold) {
      this.aboveThreshold = true;
      if (nowMs - this.lastStepTimeMs >= minIntervalMs) {
        this.lastStepTimeMs = nowMs;
        return { stepped: true, dynamicMag: dynamic };
      }
    } else if (this.aboveThreshold && dynamic < threshold * 0.45) {
      this.aboveThreshold = false;
    }

    return { stepped: false, dynamicMag: dynamic };
  }
}
