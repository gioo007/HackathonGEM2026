import { SEED_DEMO_WALK_TRACE, type Point2D } from '@gem/shared';

export interface WalkTraceStep {
  step: number;
  label: string;
  coords: Point2D;
  gallery_id: string;
  dwell_seconds_delta: number;
}

/**
 * Clean production integration contract (Section 3 & 6.1):
 * Connects to GEM Wi-Fi/BLE indoor radiomap in production, and delivers a deterministic
 * walk-trace player + QR pedestal fallback for reliable zero-hardware stage demos.
 */
export interface IndoorLocationProvider {
  getDemoWalkTrace(): WalkTraceStep[];
}

/**
 * OWNER: Backend Dev B (V4: Dual-Mode IndoorLocationProvider)
 * TODO (Dev B): Add BLE beacon trilateration adapter stub + walk-speed calibration helpers.
 */
class DualModeLocationAdapter implements IndoorLocationProvider {
  getDemoWalkTrace(): WalkTraceStep[] {
    return SEED_DEMO_WALK_TRACE;
  }
}

export const locationAdapter: IndoorLocationProvider = new DualModeLocationAdapter();
