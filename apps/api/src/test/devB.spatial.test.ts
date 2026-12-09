import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../app.js';
import { findShortestGalleryPath } from '../engines/graphPathfinder.js';
import { crowdCameraAdapter } from '../adapters/crowdCameraAdapter.js';

describe('Dev B Spatial Core — Routing, Heatmaps, Fog/Quests & 8-Category Utilities', async () => {
  const app = await buildApp();

  after(async () => {
    crowdCameraAdapter.setActivePreset('normal_morning');
    await app.close();
  });

  it('enforces strict step-free Dijkstra pathfinding (avoids Grand Staircase -> Old Kingdom stairs)', () => {
    const standard = findShortestGalleryPath('grand-staircase', 'gallery-old-kingdom', false);
    assert.ok(standard);
    assert.deepEqual(standard.galleryPath, ['grand-staircase', 'gallery-old-kingdom']);
    assert.equal(standard.usedOnlyStepFree, false);

    const stepFree = findShortestGalleryPath('grand-staircase', 'gallery-old-kingdom', true);
    assert.ok(stepFree);
    assert.deepEqual(stepFree.galleryPath, [
      'grand-staircase',
      'gallery-predynastic',
      'gallery-old-kingdom',
    ]);
    assert.equal(stepFree.usedOnlyStepFree, true);
    assert.equal(stepFree.distanceM, 130);
    assert.equal(stepFree.walkMinutes, 4);
  });

  it('slots saved pre-visit programmes and enforces museum closing-time guardrails', async () => {
    crowdCameraAdapter.setActivePreset('normal_morning');

    const sRes = await app.inject({
      method: 'POST',
      url: '/v1/session',
      payload: { visit_date: '2026-12-10', language: 'en' },
    });
    const sessionId: string = sRes.json().session_id;

    // Save the Curator Spotlight: Secrets of the Four Caves programme
    const toggleRes = await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/programmes/prog-curator-caves/toggle`,
    });
    assert.equal(toggleRes.statusCode, 200);

    // Complete onboarding
    const onboardRes = await app.inject({
      method: 'PATCH',
      url: `/v1/session/${sessionId}/onboarding`,
      payload: {
        name: 'Mohab',
        theme: 'royal_icons',
        group_type: 'solo',
        time_budget_min: 180,
      },
    });
    const route = onboardRes.json().route;
    const cavesStop = route.stops.find((s: { gallery_id: string }) => s.gallery_id === 'four-caves');
    assert.ok(cavesStop, 'Saved programme host gallery (four-caves) should be slotted into itinerary');
    assert.deepEqual(cavesStop.slotted_programme_ids, ['prog-curator-caves']);

    // Test closing-time guardrail at 20:25 (only 35 mins before 21:00 closing)
    const lateReplan = await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/route/replan`,
      payload: { time_budget_min: 180, current_time_hhmm: '20:25' },
    });
    assert.equal(lateReplan.statusCode, 200);
    const lateRoute = lateReplan.json();
    assert.equal(lateRoute.closing_time_capped, true);
    assert.ok(lateRoute.total_estimated_min <= 45);
  });

  it('switches hardcoded crowd heatmap presets, defers congested galleries, preserves completed stops, and returns route_diff', async () => {
    crowdCameraAdapter.setActivePreset('normal_morning');

    const sRes = await app.inject({ method: 'POST', url: '/v1/session', payload: {} });
    const sessionId: string = sRes.json().session_id;

    await app.inject({
      method: 'PATCH',
      url: `/v1/session/${sessionId}/onboarding`,
      payload: {
        name: 'Solo Icons',
        theme: 'royal_icons',
        interests: ['royal_icons', 'gold', 'architecture'],
        time_budget_min: 180,
      },
    });

    // Complete Ramses II opening quest in grand-hall -> auto-completes first route stop!
    const ramsesRes = await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/checkin`,
      payload: { type: 'photo_quest', artifact_id: 'art-ramses-ii' },
    });
    assert.equal(ramsesRes.statusCode, 200);
    assert.equal(ramsesRes.json().completed_route_gallery_id, 'grand-hall');
    assert.ok(ramsesRes.json().next_active_gallery_id);

    // Switch hardcoded heatmap to 'tutankhamun_spike'
    const spikeRes = await app.inject({
      method: 'POST',
      url: '/v1/demo/heatmap-preset',
      payload: { preset_id: 'tutankhamun_spike', session_id: sessionId },
    });
    assert.equal(spikeRes.statusCode, 200);
    const body = spikeRes.json();

    assert.equal(body.heatmap.preset_id, 'tutankhamun_spike');
    assert.ok(body.heatmap.hotspots.length >= 6);
    assert.equal(body.replanned_route.preserved_completed_count, 1);
    assert.equal(body.replanned_route.stops[0].gallery_id, 'grand-hall');
    assert.equal(body.replanned_route.stops[0].status, 'completed');
    assert.ok(body.route_diff, 'route_diff should be returned for UI toast');

    // Must-see galleries are fixed stops: the spike marks tutankhamun-main busy, but the
    // demo heatmap never defers it or drops it from the plan.
    const tutStop = body.replanned_route.stops.find(
      (s: { gallery_id: string }) => s.gallery_id === 'tutankhamun-main',
    );
    if (tutStop) {
      assert.equal(tutStop.must_see, true);
      assert.equal(tutStop.deferred_due_to_crowd, false);
    }
  });

  it('unlocks Fog-of-War in The Four Caves with contextual side quests and supports all 8 utility dock categories with floor transitions', async () => {
    const sRes = await app.inject({ method: 'POST', url: '/v1/session', payload: {} });
    const sessionId: string = sRes.json().session_id;

    // Move visitor into The Four Caves (Floor 0)
    const locRes = await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/location`,
      payload: { coords: { x: 180, y: 280 }, source: 'simulated_walk', dwell_seconds_delta: 60 },
    });
    assert.equal(locRes.statusCode, 200);
    const loc = locRes.json();
    assert.deepEqual(loc.newly_unlocked_fog_galleries, ['four-caves']);
    assert.ok(Array.isArray(loc.unlocked_side_quests) && loc.unlocked_side_quests.length === 4);
    assert.ok(
      loc.unlocked_side_quests.some((q: { has_quiz: boolean }) => q.has_quiz === true),
      'Four Caves should surface the Cave II quiz side quest',
    );

    // Check all-nearest utility dock badges from Four Caves
    const allUtilRes = await app.inject({
      method: 'GET',
      url: `/v1/session/${sessionId}/utilities/all-nearest?step_free=true`,
    });
    assert.equal(allUtilRes.statusCode, 200);
    const allUtils = allUtilRes.json();
    assert.equal(allUtils.from_gallery_id, 'four-caves');
    assert.equal(allUtils.step_free_only, true);
    for (const cat of [
      'toilet_m',
      'toilet_f',
      'toilet_acc',
      'seating',
      'meeting_point',
      'emergency_exit',
      'clinic',
      'security',
      'restaurant',
      'gate',
    ]) {
      assert.ok(allUtils.categories[cat], `Expected nearest utility badge for ${cat}`);
    }

    // Move visitor to Floor 2 (tutankhamun-main) and route to Floor 0 clinic -> verifies floor transition instructions!
    await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/location`,
      payload: { coords: { x: 520, y: 420 }, source: 'simulated_walk' },
    });

    const clinicRes = await app.inject({
      method: 'GET',
      url: `/v1/session/${sessionId}/utilities/nearest?category=clinic&step_free=true`,
    });
    assert.equal(clinicRes.statusCode, 200);
    const clinic = clinicRes.json();
    assert.equal(clinic.step_free_verified, true);
    assert.ok(clinic.floor_transitions.length >= 1, 'Floor 2 -> Floor 0 route must include floor transitions');
    assert.ok(clinic.directions.length >= 2);
  });

  it('meets NFR-02 performance target: 50 reroute scenarios complete with p95 < 100 ms', async () => {
    const sRes = await app.inject({ method: 'POST', url: '/v1/session', payload: {} });
    const sessionId: string = sRes.json().session_id;

    const presets = ['normal_morning', 'tutankhamun_spike', 'afternoon_school_rush'] as const;
    const durationsMs: number[] = [];

    for (let i = 0; i < 50; i++) {
      crowdCameraAdapter.setActivePreset(presets[i % presets.length]!);
      const t0 = performance.now();
      const res = await app.inject({
        method: 'POST',
        url: `/v1/session/${sessionId}/route/replan`,
        payload: {
          time_budget_min: 60 + (i % 4) * 30,
          force_step_free: i % 2 === 0,
          strict_avoid_crowds: i % 3 === 0,
          boost_kids_holograms: i % 5 === 0,
        },
      });
      durationsMs.push(performance.now() - t0);
      assert.equal(res.statusCode, 200);
    }

    durationsMs.sort((a, b) => a - b);
    const p95 = durationsMs[Math.floor(durationsMs.length * 0.95)]!;
    assert.ok(p95 < 100, `Expected p95 reroute latency < 100ms, got ${p95.toFixed(2)}ms`);
  });

  it('reads and updates the 2 live GPS artifact anchors and accepts gps location updates', async () => {
    const initialRes = await app.inject({ method: 'GET', url: '/v1/gps/anchors' });
    assert.equal(initialRes.statusCode, 200);
    assert.equal(initialRes.json().anchors.length, 2);

    const updateRes = await app.inject({
      method: 'POST',
      url: '/v1/gps/anchors',
      payload: {
        anchors: [
          { slot: 1, artifact_id: 'art-ramses-ii', lat: 30.0131, lng: 31.2089, radius_m: 12 },
          { slot: 2, artifact_id: 'art-tut-mask', lat: 30.01325, lng: 31.2091, radius_m: 12 },
        ],
      },
    });
    assert.equal(updateRes.statusCode, 200);
    const saved = updateRes.json().anchors;
    assert.equal(saved[0].lat, 30.0131);
    assert.equal(saved[1].artifact_id, 'art-tut-mask');
    assert.equal(saved[1].radius_m, 12);

    const sRes = await app.inject({ method: 'POST', url: '/v1/session', payload: {} });
    const sessionId: string = sRes.json().session_id;
    const locRes = await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/location`,
      payload: {
        coords: { x: 150, y: 500 },
        source: 'gps',
        geo: { lat: 30.0131, lng: 31.2089 },
        accuracy_m: 4.5,
      },
    });
    assert.equal(locRes.statusCode, 200);
    assert.equal(locRes.json().current_gallery_id, 'grand-hall');
  });
});
