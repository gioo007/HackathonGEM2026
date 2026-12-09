import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../app.js';

describe('Your GEM, Your Way — End-to-End API Smoke Flow', async () => {
  const app = await buildApp();

  after(async () => {
    await app.close();
  });

  it('runs the full pre-visit -> onboarding -> scenic route -> crowd spike -> Ask AI -> fog/quests -> wallet -> wrapped journey', async () => {
    // 1. Health check
    const healthRes = await app.inject({ method: 'GET', url: '/health' });
    assert.equal(healthRes.statusCode, 200);
    assert.equal(healthRes.json().status, 'ok');

    // 2. V1 Pre-visit bundle (School Bus mode)
    const previsitRes = await app.inject({
      method: 'GET',
      url: '/v1/previsit/bundle?date=2026-12-10&transport=school_bus',
    });
    assert.equal(previsitRes.statusCode, 200);
    const previsit = previsitRes.json();
    assert.equal(previsit.recommended_arrival.dropoff_or_parking_gate.id, 'gate-bus-zone');
    assert.ok(previsit.panoramas.length >= 4);
    assert.ok(previsit.galleries.length >= 12);

    // 3. V2 Create session & complete 2-page onboarding (Family with Kids + Wheelchair)
    const sessionRes = await app.inject({
      method: 'POST',
      url: '/v1/session',
      payload: { ticket_ref: 'GEM-2026-298', visit_date: '2026-12-10', language: 'en' },
    });
    assert.equal(sessionRes.statusCode, 201);
    const sessionId: string = sessionRes.json().session_id;

    const onboardRes = await app.inject({
      method: 'PATCH',
      url: `/v1/session/${sessionId}/onboarding`,
      payload: {
        name: 'Mohab Family',
        theme: 'living_egypt',
        group_type: 'family_kids',
        special_needs: ['wheelchair_ramps'],
        time_budget_min: 150,
        quiz_answers: [
          { question_id: 'q1', option_id: 'c' },
          { question_id: 'q2', option_id: 'b' },
          { question_id: 'q3', option_id: 'a' },
        ],
      },
    });
    assert.equal(onboardRes.statusCode, 200);
    const onboarded = onboardRes.json();
    assert.equal(onboarded.route.accessible_only, true);
    assert.ok(onboarded.session.interests.includes('holograms'));

    // 4. V3 Crowd Spike on Tutankhamun + Ask AI ("I have 30 minutes left")
    const spikeRes = await app.inject({
      method: 'POST',
      url: '/v1/demo/crowd-spike',
      payload: { gallery_id: 'tutankhamun-main', density: 0.94, session_id: sessionId },
    });
    assert.equal(spikeRes.statusCode, 200);
    assert.equal(spikeRes.json().reading.level, 'high');

    const askAiRes = await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/ask-ai`,
      payload: { prompt: 'I have 30 minutes left' },
    });
    assert.equal(askAiRes.statusCode, 200);
    const askAi = askAiRes.json();
    assert.equal(askAi.intent_detected, 'compress_time_budget');
    assert.ok(askAi.latency_ms < 2000);

    // 5. V4 Ramses II Opening Photo Quest (idempotent double-tap check!)
    const ramses1 = await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/checkin`,
      payload: { type: 'photo_quest', artifact_id: 'art-ramses-ii' },
    });
    assert.equal(ramses1.statusCode, 200);
    assert.equal(ramses1.json().points_awarded, 25);
    assert.equal(ramses1.json().unlocked_main_route, true);

    const ramses2 = await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/checkin`,
      payload: { type: 'photo_quest', artifact_id: 'art-ramses-ii' },
    });
    assert.equal(ramses2.json().already_claimed, true);
    assert.equal(ramses2.json().points_awarded, 0);

    // 6. V4 Walk into Foggy Four Caves -> unlocks fog (+20 pts) + Nearest Accessible Toilet
    const locRes = await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/location`,
      payload: { coords: { x: 180, y: 280 }, source: 'simulated_walk', dwell_seconds_delta: 120 },
    });
    assert.equal(locRes.statusCode, 200);
    assert.deepEqual(locRes.json().newly_unlocked_fog_galleries, ['four-caves']);
    assert.equal(locRes.json().points_awarded, 20);

    const utilRes = await app.inject({
      method: 'GET',
      url: `/v1/session/${sessionId}/utilities/nearest?category=toilet_acc`,
    });
    assert.equal(utilRes.statusCode, 200);
    assert.equal(utilRes.json().step_free_verified, true);
    assert.ok(utilRes.json().waypoints.length >= 2);

    // 7. V5 Redeem 5% Café Voucher (30 pts) + Feedback + GEM Wrapped
    const redeemRes = await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/redeem`,
      payload: { offer_id: 'offer-cafe-5' },
    });
    assert.equal(redeemRes.statusCode, 200);
    assert.match(redeemRes.json().voucher.voucher_code, /^GEM-5OFF-/);

    const fbRes = await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/feedback`,
      payload: { mood_rating: 5, quick_tag: 'loved_quests' },
    });
    assert.equal(fbRes.statusCode, 200);
    assert.equal(fbRes.json().wrapped_unlocked, true);

    const wrappedRes = await app.inject({
      method: 'GET',
      url: `/v1/session/${sessionId}/wrapped`,
    });
    assert.equal(wrappedRes.statusCode, 200);
    const wrapped = wrappedRes.json();
    assert.ok(wrapped.stats.fog_cleared_pct > 0);
    assert.equal(wrapped.story_cards.length, 4);
  });
});
