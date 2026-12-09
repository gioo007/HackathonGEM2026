import { SEED_ARTIFACTS, type Artifact } from '@gem/shared';

export interface MeterPoint {
  x: number; // meters East (left -> right)
  y: number; // meters South (top -> bottom; 0° North = decreasing y)
}

export interface VirtualRoomZone {
  id: string;
  label: { en: string; ar: string };
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
}

export interface VirtualArtifactSpot {
  slot: number;
  artifact_id: string;
  icon: string;
  accent: string;
  /** Position in meters inside the base 18m x 22m virtual hall */
  pos: MeterPoint;
}

export type RoomScalePreset = 'compact' | 'hall';

/** Base virtual museum dimensions in meters (scaled by preset multiplier) */
export const BASE_HALL_WIDTH_M = 18;
export const BASE_HALL_HEIGHT_M = 22;

export const START_ANCHOR_BASE: MeterPoint = { x: 9, y: 18.5 };

export const ROOM_SCALE_CONFIG: Record<
  RoomScalePreset,
  { multiplier: number; defaultRadiusM: number; label: { en: string; ar: string } }
> = {
  compact: {
    multiplier: 0.6, // Artifacts ~2.7m - 4.5m apart (great for a bedroom / small room)
    defaultRadiusM: 1.6,
    label: { en: 'Small Room (3–5m)', ar: 'غرفة صغيرة (3–5م)' },
  },
  hall: {
    multiplier: 1.0, // Artifacts ~4.5m - 9.5m apart (great for a hall / open space)
    defaultRadiusM: 2.3,
    label: { en: 'Hall / Gallery (5–10m)', ar: 'قاعة واسعة (5–10م)' },
  },
};

export const VIRTUAL_ZONES: VirtualRoomZone[] = [
  {
    id: 'grand-entrance',
    label: { en: 'Entrance Atrium', ar: 'البهو الرئيسي' },
    x: 4.5,
    y: 12.2,
    w: 9,
    h: 8.6,
    fill: '#f5ebd6',
  },
  {
    id: 'west-alcove',
    label: { en: 'West Sculpture Wing', ar: 'جناح التماثيل الغربي' },
    x: 1.2,
    y: 6.2,
    w: 5.8,
    h: 6.8,
    fill: '#efe3ca',
  },
  {
    id: 'east-treasury',
    label: { en: 'Royal Gold Treasury', ar: 'خزينة الذهب الملكي' },
    x: 11.0,
    y: 6.2,
    w: 5.8,
    h: 6.8,
    fill: '#f3e5c3',
  },
  {
    id: 'north-pavilion',
    label: { en: 'Solar Boat Pavilion', ar: 'جناح مركب خفرع وخوفو' },
    x: 4.2,
    y: 1.4,
    w: 9.6,
    h: 5.4,
    fill: '#ebe0c9',
  },
];

export const DEFAULT_VIRTUAL_ARTIFACTS: VirtualArtifactSpot[] = [
  {
    slot: 1,
    artifact_id: 'art-ramses-ii',
    icon: '👑',
    accent: '#c98a1c',
    pos: { x: 9, y: 14.0 }, // 4.5m straight ahead of Start Anchor
  },
  {
    slot: 2,
    artifact_id: 'art-tut-mask',
    icon: '⚱️',
    accent: '#0284c7',
    pos: { x: 13.8, y: 9.5 }, // Front-right (~6.6m from Ramses II)
  },
  {
    slot: 3,
    artifact_id: 'art-hatshepsut-sphinx',
    icon: '🦁',
    accent: '#7c3aed',
    pos: { x: 4.2, y: 9.5 }, // Front-left (~6.6m from Ramses II)
  },
  {
    slot: 4,
    artifact_id: 'art-khufu-boat',
    icon: '⛵',
    accent: '#0f766e',
    pos: { x: 9, y: 4.2 }, // Far north pavilion (~9.8m ahead of Ramses II)
  },
];

export function resolveArtifactById(id: string): Artifact {
  return SEED_ARTIFACTS.find((a) => a.id === id) ?? SEED_ARTIFACTS[0]!;
}

export function scalePoint(pt: MeterPoint, multiplier: number): MeterPoint {
  return { x: pt.x * multiplier, y: pt.y * multiplier };
}

export function distMeters(a: MeterPoint, b: MeterPoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Bearing in degrees [0, 360) in our floor-plan space where:
 *   0° = Up (North, -y)
 *  90° = Right (East, +x)
 * 180° = Down (South, +y)
 * 270° = Left (West, -x)
 */
export function bearingInHall(from: MeterPoint, to: MeterPoint): number {
  const dx = to.x - from.x;
  const dy = -(to.y - from.y); // flip screen Y so North is +dy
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
  const margin = 0.8;
  return {
    x: Math.max(margin, Math.min(bounds.widthM - margin, nextX)),
    y: Math.max(margin, Math.min(bounds.heightM - margin, nextY)),
  };
}

/**
 * Smooth shortest-arc angular interpolation so compass crossings at 359° -> 0° never jump.
 */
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
  lang: 'en' | 'ar',
): string {
  const diff = ((((targetBearingDeg - playerHeadingDeg) % 360) + 540) % 360) - 180;
  const abs = Math.abs(diff);
  if (abs <= 30) return lang === 'ar' ? 'أمامك مباشرة' : 'straight ahead';
  if (abs >= 150) return lang === 'ar' ? 'خلفك' : 'behind you';
  if (diff > 30 && diff < 150) return lang === 'ar' ? 'على يمينك' : 'to your right';
  return lang === 'ar' ? 'على يسارك' : 'to your left';
}

export function formatShortMeters(m: number, lang: 'en' | 'ar'): string {
  const val = m < 10 ? m.toFixed(1) : Math.round(m).toString();
  return lang === 'ar' ? `${val} م` : `${val}m`;
}

/**
 * Lightweight accelerometer step detector tuned for holding a phone while walking indoors.
 * Uses a low-pass gravity estimate + peak threshold + refractory period to avoid double-counting.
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

  /**
   * Feed accelerometer sample (including gravity, m/s^2).
   * Returns true if a footstep was detected on this sample.
   */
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

    // Smooth gravity baseline (low-pass filter)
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
