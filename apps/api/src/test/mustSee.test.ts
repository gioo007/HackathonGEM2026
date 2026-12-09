import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { MUST_SEE_GALLERY_IDS, isMustSeeGallery } from '@gem/shared';
import { buildApp } from '../app.js';
import { crowdCameraAdapter } from '../adapters/crowdCameraAdapter.js';
import { generateScenicRoute } from '../engines/scenicRouteEngine.js';
import { makeSession } from './fixtures.js';

const MORNING = { current_time_hhmm: '09:00' };
const BUSY = 0.78;

/** Copy the visitor reads must not claim a live camera feed or a measured percentage. */
function assertNoLiveClaim(text: string) {
  assert.equal(/\d+\s*%/.test(text), false, `no measured percentage in: ${text}`);
  assert.equal(/live/i.test(text), false, `no live-feed claim in: ${text}`);
}

describe('Must-see galleries are fixed stops, and the crowd copy stays honest', () => {
  after(() => crowdCameraAdapter.setActivePreset('normal_morning'));

  it('knows which galleries hold a must-see artifact', () => {
    assert.ok(MUST_SEE_GALLERY_IDS.includes('tutankhamun-main'));
    assert.ok(MUST_SEE_GALLERY_IDS.includes('grand-hall'));
    assert.equal(isMustSeeGallery('four-caves'), false);
  });

  it('keeps every must-see stop in the plan under a crowd spike', () => {
    crowdCameraAdapter.setActivePreset('normal_morning');
    const calm = generateScenicRoute(makeSession(), MORNING);

    crowdCameraAdapter.setActivePreset('tutankhamun_spike');
    const busy = generateScenicRoute(makeSession(), MORNING);

    const calmMustSee = calm.stops
      .filter((stop) => stop.must_see)
      .map((stop) => stop.gallery_id);
    const busyIds = new Set(busy.stops.map((stop) => stop.gallery_id));

    assert.ok(calmMustSee.length >= 3);
    for (const galleryId of calmMustSee) {
      assert.ok(
        busyIds.has(galleryId),
        `${galleryId} holds a must-see artifact and the spike must not remove it`,
      );
    }
    for (const stop of busy.stops.filter((s) => s.must_see)) {
      assert.notEqual(stop.deferred_due_to_crowd, true, `${stop.gallery_id} must not be deferred`);
    }
  });

  it('tells the visitor a busy must-see gallery is kept, without a fake percentage', () => {
    crowdCameraAdapter.setActivePreset('tutankhamun_spike');
    const route = generateScenicRoute(makeSession(), MORNING);

    const tut = route.stops.find((stop) => stop.gallery_id === 'tutankhamun-main');
    assert.ok(tut);
    assert.equal(tut.must_see, true);
    assert.ok(tut.crowd_density >= BUSY, 'the spike really does mark it busy');

    assert.ok(route.crowd_alert_message, 'the visitor should hear that it is busy');
    assertNoLiveClaim(route.crowd_alert_message!.en);
    assertNoLiveClaim(route.crowd_alert_message!.ar);
    assert.match(route.crowd_alert_message!.en, /must-see/);
  });

  it('fires the crowd reroute on the demo preset and keeps the must-see gallery', () => {
    crowdCameraAdapter.setActivePreset('tutankhamun_spike');
    const route = generateScenicRoute(makeSession(), MORNING);

    assert.equal(route.crowd_reroute_applied, true, 'the spike must change the plan');
    assert.ok(route.crowd_alert_message);
    assert.match(route.crowd_alert_message!.en, /Children's Museum & Hologram Pavilion/);
    assertNoLiveClaim(route.crowd_alert_message!.en);

    const kids = route.stops.find((stop) => stop.gallery_id === 'childrens-hologram-wing');
    if (kids) {
      assert.equal(kids.deferred_due_to_crowd, true, 'a busy optional gallery is deferred, not kept early');
    }
    const tut = route.stops.find((stop) => stop.gallery_id === 'tutankhamun-main');
    assert.ok(tut, 'Tutankhamun stays in the plan');
    assert.equal(tut.must_see, true);
  });

  it('still defers an optional gallery that the heatmap marks busy', () => {
    crowdCameraAdapter.setActivePreset('afternoon_school_rush');
    const route = generateScenicRoute(makeSession(), MORNING);

    for (const stop of route.stops) {
      if (stop.deferred_due_to_crowd) {
        assert.equal(isMustSeeGallery(stop.gallery_id), false, 'only optional stops are deferred');
      }
    }
    // And the busy must-see stops are still scheduled.
    assert.ok(route.stops.some((stop) => stop.must_see));
  });

  it('warns a visitor standing in a busy gallery without claiming live cameras', async () => {
    const app = await buildApp();
    try {
      crowdCameraAdapter.setActivePreset('afternoon_school_rush');
      const created = await app.inject({ method: 'POST', url: '/v1/session', payload: {} });
      const sessionId: string = created.json().session_id;

      // grand-hall is busy in the school-rush preset and holds a must-see artifact.
      const located = await app.inject({
        method: 'POST',
        url: `/v1/session/${sessionId}/location`,
        payload: { coords: { x: 110, y: 500 }, source: 'simulated_walk', dwell_seconds_delta: 30 },
      });
      assert.equal(located.statusCode, 200);
      const warning = located.json().crowd_warning;
      assert.ok(warning, 'a busy gallery should produce a warning');
      assertNoLiveClaim(warning.message.en);
      assertNoLiveClaim(warning.message.ar);
      assert.match(warning.message.en, /must-see/);
    } finally {
      crowdCameraAdapter.setActivePreset('normal_morning');
      await app.close();
    }
  });
});
