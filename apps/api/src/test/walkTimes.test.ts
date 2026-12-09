import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { findShortestGalleryPath } from '../engines/graphPathfinder.js';
import { computeFloorTransfer, floorTransferMinutes } from '../engines/walkLeg.js';
import { generateScenicRoute } from '../engines/scenicRouteEngine.js';
import { findNearestAmenityPath } from '../engines/amenityPathfinder.js';
import { makeSession } from './fixtures.js';

// 09:00 so the closing-time guardrail never caps these plans: the numbers below
// are about walking, not about what time the test suite happens to run.
const MORNING = { current_time_hhmm: '09:00' };

describe('Walk times: graph distances plus a floor-change leg', () => {
  it('charges no vertical leg when the walk stays on one floor', () => {
    const transfer = computeFloorTransfer('grand-hall', 'four-caves', false);
    assert.equal(transfer, undefined);
    assert.equal(floorTransferMinutes(transfer), 0);
  });

  it('charges a lift leg, per floor, on a step-free walk that changes floor', () => {
    const transfer = computeFloorTransfer('grand-hall', 'tutankhamun-main', true);
    assert.ok(transfer);
    assert.equal(transfer.type, 'lift');
    assert.equal(transfer.from_floor, 0);
    assert.equal(transfer.to_floor, 2);
    assert.equal(transfer.floors, 2);
    assert.equal(transfer.minutes, 4);
  });

  it('charges a stairs leg when the walk changes floor over the stairs-only edge', () => {
    const shortest = findShortestGalleryPath('grand-hall', 'gallery-old-kingdom', false);
    assert.ok(shortest);
    assert.equal(shortest.usedOnlyStepFree, false);

    const transfer = computeFloorTransfer('grand-hall', 'gallery-old-kingdom', shortest.usedOnlyStepFree);
    assert.ok(transfer);
    assert.equal(transfer.type, 'stairs');
    assert.equal(transfer.floors, 1);
    assert.equal(transfer.minutes, 1);
  });

  it('adds the floor leg to the stop, and keeps the graph walk time underneath it', () => {
    const route = generateScenicRoute(makeSession(), MORNING);
    let changedFloor = 0;

    for (const stop of route.stops) {
      const previous = route.stops[stop.order - 2];
      const fromId = previous?.gallery_id ?? 'grand-hall';
      const shortest = findShortestGalleryPath(fromId, stop.gallery_id, route.accessible_only);
      assert.ok(shortest, `${stop.gallery_id} should be reachable`);

      assert.equal(stop.walk_distance_m, shortest.distanceM);
      assert.deepEqual(stop.transition_path, shortest.galleryPath);
      assert.equal(
        stop.walk_from_prev_min,
        shortest.walkMinutes + floorTransferMinutes(stop.floor_transfer),
        `${stop.gallery_id} walk minutes must be graph walk plus floor transfer`,
      );
      if (stop.floor_transfer) changedFloor += 1;
    }

    assert.ok(changedFloor > 0, 'a family route should change floor at least once');
  });

  it('reports route walk totals', () => {
    const route = generateScenicRoute(makeSession(), MORNING);
    assert.equal(
      route.total_walk_min,
      route.stops.reduce((sum, stop) => sum + stop.walk_from_prev_min, 0),
    );
    assert.equal(
      route.total_walk_distance_m,
      route.stops.reduce((sum, stop) => sum + (stop.walk_distance_m ?? 0), 0),
    );
    assert.ok((route.total_walk_distance_m ?? 0) > 200);
  });

  it('gives an accessible route lifts only, all verified step-free', () => {
    const route = generateScenicRoute(makeSession({ special_needs: ['wheelchair_ramps'] }), MORNING);
    assert.equal(route.accessible_only, true);
    assert.ok(route.stops.length >= 2);
    for (const stop of route.stops) {
      assert.equal(stop.step_free_verified, true, `${stop.gallery_id} should be verified step-free`);
      if (stop.floor_transfer) {
        assert.equal(stop.floor_transfer.type, 'lift');
      }
    }
  });

  it('never claims a step-free stop when the walk used the stairs', () => {
    const route = generateScenicRoute(
      makeSession({ group_type: 'solo', time_budget_min: 480 }),
      MORNING,
    );

    let stairsStops = 0;
    for (const stop of route.stops) {
      const previous = route.stops[stop.order - 2];
      const fromId = previous?.gallery_id ?? 'grand-hall';
      const shortest = findShortestGalleryPath(fromId, stop.gallery_id, route.accessible_only);
      assert.ok(shortest);
      assert.equal(
        stop.step_free_verified,
        shortest.usedOnlyStepFree,
        `${stop.gallery_id} must report the path it actually walks`,
      );
      if (!shortest.usedOnlyStepFree) stairsStops += 1;
    }

    assert.ok(stairsStops > 0, 'the stairs-only edge is on a shortest path, so a stop should use it');
  });

  it('quotes the same walk minutes for an amenity as the graph does', () => {
    const nearest = findNearestAmenityPath({
      fromCoords: { x: 180, y: 280 },
      fromGalleryId: 'four-caves',
      category: 'clinic',
      stepFreeOnly: true,
    });
    assert.ok(nearest);

    const shortest = findShortestGalleryPath('four-caves', nearest.amenity.gallery_id, true);
    assert.ok(shortest);
    assert.equal(nearest.estimated_walk_min, Math.max(1, shortest.walkMinutes));
  });
});
