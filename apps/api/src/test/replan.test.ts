import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { crowdCameraAdapter } from '../adapters/crowdCameraAdapter.js';
import { generateScenicRoute } from '../engines/scenicRouteEngine.js';
import { replanScenicRoute } from '../engines/replanEngine.js';
import { makeSession } from './fixtures.js';

const MORNING = { current_time_hhmm: '09:00' };

function plan(session = makeSession(), overrides = MORNING) {
  return generateScenicRoute(session, overrides);
}

describe('Replan: from where the visitor stands, at the time they have left', () => {
  it('starts the new plan from the gallery the visitor reports standing in', () => {
    const before = plan();
    const result = replanScenicRoute({
      session: makeSession(),
      beforeRoute: before,
      request: { current_gallery_id: 'four-caves', ...MORNING },
    });

    assert.equal(result.replan.from_gallery_id, 'four-caves');
    assert.notEqual(result.stops[0]?.gallery_id, 'four-caves', 'the current gallery is a start point, not a stop');
    // The first walk leg is measured from Four Caves, not from the old first stop.
    assert.ok(result.stops[0]!.walk_from_prev_min > 0);
  });

  it('takes minutes_behind off the remaining budget and says why a stop went', () => {
    const before = plan();
    const result = replanScenicRoute({
      session: makeSession(),
      beforeRoute: before,
      request: { minutes_behind: 60, ...MORNING },
    });

    assert.equal(result.replan.minutes_behind, 60);
    assert.equal(result.replan.requested_budget_min, 180);
    assert.equal(result.replan.effective_budget_min, 120);
    assert.ok(
      result.stops.length <= before.stops.length,
      'a visitor 60 min behind cannot fit more than the original plan',
    );

    const dropped = result.replan.changes.filter((c) => c.change === 'dropped');
    if (dropped.length > 0) {
      assert.match(dropped[0]!.reason.en, /60 min behind/);
    }
    assert.match(result.replan.summary.en, /60 min behind/);
  });

  it('reports each change with one reason, and no changes when nothing moved', () => {
    const before = plan();
    const steady = replanScenicRoute({
      session: makeSession(),
      beforeRoute: before,
      request: { ...MORNING },
    });

    assert.equal(steady.replan.changes.length, 0);
    assert.match(steady.replan.summary.en, /nothing changed/);

    const trimmed = replanScenicRoute({
      session: makeSession(),
      beforeRoute: before,
      request: { minutes_behind: 90, ...MORNING },
    });

    for (const change of trimmed.replan.changes) {
      assert.ok(['added', 'dropped', 'moved'].includes(change.change));
      assert.ok(change.reason.en.length > 10, `${change.gallery_id} needs a reason`);
      assert.ok(change.reason.ar.length > 10, `${change.gallery_id} needs an Arabic reason`);
    }
  });

  it('honours exclude_gallery_ids and explains the skip', () => {
    const before = plan();
    const keep = before.stops[1]!.gallery_id;
    const result = replanScenicRoute({
      session: makeSession(),
      beforeRoute: before,
      request: { exclude_gallery_ids: [keep], ...MORNING },
    });

    assert.equal(
      result.stops.some((stop) => stop.gallery_id === keep),
      false,
      `${keep} was excluded and must not be planned`,
    );
    const dropped = result.replan.changes.find(
      (c) => c.gallery_id === keep && c.change === 'dropped',
    );
    assert.ok(dropped);
    assert.match(dropped.reason.en, /asked to skip/);
  });

  it('freezes stops the visitor reports as finished', () => {
    const before = plan();
    const finished = before.stops[1]!.gallery_id;
    const result = replanScenicRoute({
      session: makeSession(),
      beforeRoute: before,
      request: { completed_gallery_ids: [finished], minutes_behind: 30, ...MORNING },
    });

    assert.ok((result.preserved_completed_count ?? 0) >= 1);
    const kept = result.stops.find((stop) => stop.gallery_id === finished);
    assert.ok(kept, 'a completed stop stays in the route');
    assert.equal(kept.status, 'completed');
    assert.equal(result.stops[0]!.gallery_id, finished, 'completed stops stay at the head');
    assert.equal(
      result.replan.changes.some((c) => c.gallery_id === finished && c.change !== 'moved'),
      false,
      'a finished stop is never reported as added or dropped',
    );
  });

  it('keeps the structured route diff for the crowd toast', () => {
    crowdCameraAdapter.setActivePreset('tutankhamun_spike');
    try {
      const before = plan();
      const result = replanScenicRoute({
        session: makeSession(),
        beforeRoute: before,
        request: { ...MORNING },
      });
      assert.ok(result.route_diff);
      assert.ok(Array.isArray(result.route_diff.added_galleries));
      assert.ok(Array.isArray(result.route_diff.removed_galleries));
    } finally {
      crowdCameraAdapter.setActivePreset('normal_morning');
    }
  });
});
