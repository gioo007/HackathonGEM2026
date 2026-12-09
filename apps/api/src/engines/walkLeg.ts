import type { FloorTransfer } from '@gem/shared';
import { getGalleryNode } from './graphPathfinder.js';

/**
 * Floor-change legs for the scenic route.
 *
 * graphPathfinder's walkMinutes is the sum of the edge walk_minutes, which
 * covers the corridors but not the vertical move between floors. A stop that
 * changes floor therefore carries its own lift or stairs leg, so the plan's
 * minutes match the walk the visitor actually makes.
 *
 * Amenity directions already describe the vertical move in words
 * (see amenityPathfinder buildDirections); this is the time budget for it.
 */

/** One lift leg per floor changed: call button, wait, ride, exit. */
export const LIFT_MINUTES_PER_FLOOR = 2;

/** One stairs leg per floor changed, when the walk uses the stairs. */
export const STAIRS_MINUTES_PER_FLOOR = 1;

/**
 * The vertical leg for a walk between two galleries, or undefined when the
 * walk stays on one floor. A step-free path can only change floor by lift;
 * a path that uses a stairs-only edge is charged as stairs.
 */
export function computeFloorTransfer(
  fromGalleryId: string,
  toGalleryId: string,
  usedOnlyStepFree: boolean,
): FloorTransfer | undefined {
  const from = getGalleryNode(fromGalleryId);
  const to = getGalleryNode(toGalleryId);
  if (!from || !to || from.floor === to.floor) return undefined;

  const type: FloorTransfer['type'] = usedOnlyStepFree ? 'lift' : 'stairs';
  const floors = Math.abs(to.floor - from.floor);

  return {
    type,
    from_floor: from.floor,
    to_floor: to.floor,
    floors,
    minutes: floors * (type === 'lift' ? LIFT_MINUTES_PER_FLOOR : STAIRS_MINUTES_PER_FLOOR),
  };
}

export function floorTransferMinutes(transfer: FloorTransfer | undefined): number {
  return transfer?.minutes ?? 0;
}
