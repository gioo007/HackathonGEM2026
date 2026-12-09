import { describe, it, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  MUST_SEE_GALLERY_IDS,
  SEED_DISCOVERY_HOOKS,
  SEED_GALLERIES,
  SEED_POINT_RULES,
  type DiscoveryHookAcceptResponse,
  type DiscoveryHookDeclineResponse,
  type DiscoveryHookNextResponse,
  type ScenicRoute,
} from '@gem/shared';
import { buildApp } from '../app.js';
import { crowdCameraAdapter } from '../adapters/crowdCameraAdapter.js';
import { generateScenicRoute } from '../engines/scenicRouteEngine.js';
import {
  acceptDiscoveryHook,
  completeAcceptedHookIfMatched,
  declineDiscoveryHook,
  resetRedistributionTracker,
  suggestDiscoveryHook,
} from '../services/discoveryHookEngine.js';
import { getPointsSummary } from '../services/pointsLedger.js';
import type { SessionRecord } from '../store/sessionStore.js';
import { makeSession } from './fixtures.js';

const GALLERY_ID_SET = new Set(SEED_GALLERIES.map((g) => g.gallery_id));

function makeRecord(overrides: Parameters<typeof makeSession>[0] = {}): SessionRecord {
  const session = makeSession(overrides);
  return {
    session,
    route: generateScenicRoute(session, { current_time_hhmm: '10:00' }),
    ledger: [],
    vouchers: [],
    feedback: null,
    discovery_hooks: [],
  };
}

describe('Personalized Discovery Hooks & Curiosity-Driven Crowd Redistribution', () => {
  beforeEach(() => {
    resetRedistributionTracker();
    crowdCameraAdapter.setActivePreset('normal_morning');
  });

  after(() => {
    resetRedistributionTracker();
    crowdCameraAdapter.setActivePreset('normal_morning');
  });

  it('validates all seeded GEM discovery hooks for referential integrity and honest bilingual copy', () => {
    assert.ok(SEED_DISCOVERY_HOOKS.length >= 18, 'should have a rich curated set of GEM hooks');

    for (const hook of SEED_DISCOVERY_HOOKS) {
      assert.ok(
        hook.source_gallery_id === '*' || GALLERY_ID_SET.has(hook.source_gallery_id),
        `invalid source_gallery_id: ${hook.source_gallery_id}`,
      );
      assert.ok(
        GALLERY_ID_SET.has(hook.target_gallery_id),
        `invalid target_gallery_id: ${hook.target_gallery_id}`,
      );
      assert.ok(hook.question.en.length > 15 && hook.question.ar.length > 10);
      assert.ok(hook.teaser_hint.en.length > 10 && hook.teaser_hint.ar.length > 10);
      assert.ok(hook.arrival_reveal.en.length > 15 && hook.arrival_reveal.ar.length > 10);

      // Must comply with honest crowd copy invariant (no fake percentages or live camera claims)
      for (const text of [hook.question.en, hook.question.ar, hook.teaser_hint.en, hook.teaser_hint.ar]) {
        assert.equal(/\d+\s*%/.test(text), false, `no measured percentage in: ${text}`);
        assert.equal(/\blive\b/i.test(text), false, `no live-feed claim in: ${text}`);
      }
    }
  });

  it('selects different curiosity questions for the same destination based on visitor interests', () => {
    const storyVisitor = makeRecord({
      session_id: 'gem_story_visitor',
      theme: 'living_egypt',
      interests: ['living_egypt', 'literature', 'family'],
      pharaoh_match: 'hatshepsut',
      gallery_dwell_seconds: {
        'grand-hall': 120,
        'gallery-predynastic': 120,
        'pyramids-vista-corridor': 120,
        'gallery-middle-kingdom': 120,
        'gallery-late-period': 120,
        'gallery-greco-roman': 120,
        'khufu-boat-hall': 120,
      },
    });

    const archVisitor = makeRecord({
      session_id: 'gem_arch_visitor',
      theme: 'hidden_mysteries',
      interests: ['architecture', 'photography', 'low_sensory'],
      pharaoh_match: 'akhenaten',
      gallery_dwell_seconds: {
        'grand-hall': 120,
        'gallery-predynastic': 120,
        'pyramids-vista-corridor': 120,
        'gallery-middle-kingdom': 120,
        'gallery-late-period': 120,
        'gallery-greco-roman': 120,
        'khufu-boat-hall': 120,
      },
    });

    const resStory = suggestDiscoveryHook(storyVisitor, {
      sourceGalleryId: 'grand-hall',
      trigger: 'gallery_completed',
      currentTimeHhmm: '10:00',
    });
    const resArch = suggestDiscoveryHook(archVisitor, {
      sourceGalleryId: 'grand-hall',
      trigger: 'gallery_completed',
      currentTimeHhmm: '10:00',
    });

    assert.ok(resStory.hook);
    assert.ok(resArch.hook);
    assert.equal(resStory.hook.target_gallery_id, 'four-caves');
    assert.equal(resArch.hook.target_gallery_id, 'four-caves');
    assert.notEqual(
      resStory.hook.hook_id,
      resArch.hook.hook_id,
      'different interests should receive different curiosity questions for the same destination',
    );
    assert.notEqual(resStory.hook.question.en, resArch.hook.question.en);

    // Spoiler protection: arrival_reveal must not be exposed before completion
    assert.equal(resStory.hook.arrival_reveal, undefined);
    assert.equal(resArch.hook.arrival_reveal, undefined);
  });

  it('distributes concurrent visitors across multiple quiet galleries under a crowd spike (anti-herding)', () => {
    crowdCameraAdapter.setActivePreset('tutankhamun_spike');

    const chosenTargets: string[] = [];
    for (let i = 0; i < 12; i += 1) {
      const record = makeRecord({
        session_id: `gem_concurrent_${i}`,
        theme: 'hidden_mysteries',
        interests: ['hidden_mysteries', 'architecture', 'photography'],
        current_gallery_id: 'grand-staircase',
        time_budget_min: 180,
      });

      const res = suggestDiscoveryHook(record, {
        sourceGalleryId: 'grand-staircase',
        trigger: 'crowd_redistribution',
        crowdedUpcomingGalleryId: 'tutankhamun-main',
        currentTimeHhmm: '11:00',
      });

      assert.ok(res.hook, `session ${i} should receive a quiet redistribution hook`);
      assert.notEqual(res.hook.target_gallery_id, 'tutankhamun-main');
      assert.notEqual(res.hook.crowd_level, 'high');
      chosenTargets.push(res.hook.target_gallery_id);
    }

    const counts = new Map<string, number>();
    for (const target of chosenTargets) {
      counts.set(target, (counts.get(target) ?? 0) + 1);
    }

    assert.ok(
      counts.size >= 3,
      `expected anti-herding dispersion across >= 3 quiet galleries, got: ${JSON.stringify(Array.from(counts.entries()))}`,
    );
    for (const [galleryId, count] of counts.entries()) {
      assert.ok(
        count <= 6,
        `gallery ${galleryId} received ${count}/12 visitors — anti-herding should prevent piling into one gallery`,
      );
    }
  });

  it('respects step-free accessibility and closing-time guardrails', () => {
    const wheelchairRecord = makeRecord({
      special_needs: ['wheelchair_ramps'],
      current_gallery_id: 'grand-staircase',
      time_budget_min: 150,
    });

    const stepFreeRes = suggestDiscoveryHook(wheelchairRecord, {
      sourceGalleryId: 'grand-staircase',
      trigger: 'gallery_completed',
      currentTimeHhmm: '10:30',
    });
    assert.ok(stepFreeRes.hook);
    assert.equal(stepFreeRes.hook.step_free_verified, true);

    // Near 21:00 closing time: insufficient remaining time should return null gracefully
    const lateRecord = makeRecord({
      time_budget_min: 120,
      current_gallery_id: 'grand-hall',
    });
    // Mark 15 min already completed so remaining until 21:00 (from 20:55 -> 15 min cap) is 0
    if (lateRecord.route?.stops[0]) {
      lateRecord.route.stops[0].status = 'completed';
    }
    const lateRes = suggestDiscoveryHook(lateRecord, {
      sourceGalleryId: 'grand-hall',
      trigger: 'gallery_completed',
      currentTimeHhmm: '20:55',
    });
    assert.equal(lateRes.hook, null);
    assert.ok(lateRes.reason);
  });

  it('integrates accepted hook into route while preserving completed and must-see stops, and preserves route on decline', () => {
    crowdCameraAdapter.setActivePreset('tutankhamun_spike');

    const record = makeRecord({
      theme: 'royal_icons',
      interests: ['royal_icons', 'gold', 'afterlife'],
      time_budget_min: 180,
      current_gallery_id: 'grand-hall',
    });

    // Complete stop 1 (grand-hall)
    assert.ok(record.route);
    record.route.stops[0]!.status = 'completed';

    const originalMustSeeIds = record.route.stops
      .filter((s) => s.must_see || MUST_SEE_GALLERY_IDS.includes(s.gallery_id))
      .map((s) => s.gallery_id);

    const suggested = suggestDiscoveryHook(record, {
      sourceGalleryId: 'grand-hall',
      trigger: 'crowd_redistribution',
      crowdedUpcomingGalleryId: 'tutankhamun-main',
      currentTimeHhmm: '10:00',
    });
    assert.ok(suggested.hook);

    // Decline path test on a separate clone
    const declineRecord = makeRecord({
      session_id: 'gem_decline_case',
      theme: 'royal_icons',
      interests: ['royal_icons', 'gold'],
      time_budget_min: 180,
    });
    const beforeDeclineSnapshot = JSON.stringify(declineRecord.route);
    const declineSuggested = suggestDiscoveryHook(declineRecord, {
      sourceGalleryId: 'grand-hall',
      trigger: 'gallery_completed',
      currentTimeHhmm: '10:00',
    });
    assert.ok(declineSuggested.hook);

    const declined = declineDiscoveryHook(declineRecord, declineSuggested.hook.offer_id);
    assert.equal(declined.ok, true);
    assert.equal(
      JSON.stringify(declineRecord.route),
      beforeDeclineSnapshot,
      'declining must preserve the original itinerary untouched',
    );

    // Accept path test
    const accepted = acceptDiscoveryHook(record, suggested.hook.offer_id, {
      currentTimeHhmm: '10:00',
    });
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;

    // Points must NOT be awarded on accept
    assert.equal(getPointsSummary(record).totalEarned, 0);

    // Completed stop stays first, accepted discovery stop becomes immediate next active stop
    assert.equal(accepted.route.stops[0]!.status, 'completed');
    assert.equal(accepted.route.stops[1]!.gallery_id, suggested.hook.target_gallery_id);
    assert.equal(accepted.route.stops[1]!.status, 'active');

    // Every original must-see stop is preserved
    const updatedIds = new Set(accepted.route.stops.map((s) => s.gallery_id));
    for (const mustSeeId of originalMustSeeIds) {
      assert.ok(
        updatedIds.has(mustSeeId),
        `must-see gallery ${mustSeeId} must be preserved after accepting a discovery hook`,
      );
    }

    // Complete the accepted destination -> awards bonus points + reveals answer
    const completed = completeAcceptedHookIfMatched(record, suggested.hook.target_gallery_id);
    assert.ok(completed);
    const expectedPoints = suggested.hook.is_overlooked_gem
      ? SEED_POINT_RULES.discovery_hook_base + SEED_POINT_RULES.discovery_hook_quiet_bonus
      : SEED_POINT_RULES.discovery_hook_base;
    assert.equal(completed.bonus_points_awarded, expectedPoints);
    assert.equal(completed.already_claimed, false);
    assert.ok(completed.arrival_reveal.en.length > 15);
    assert.equal(getPointsSummary(record).totalEarned, expectedPoints);

    // Repeat completion cannot award duplicate points
    const repeat = completeAcceptedHookIfMatched(record, suggested.hook.target_gallery_id);
    assert.equal(repeat, undefined);
    assert.equal(getPointsSummary(record).totalEarned, expectedPoints);
  });

  it('supports end-to-end HTTP lifecycle: checkin -> hook -> accept -> destination checkin -> bonus points & reveal', async () => {
    const app = await buildApp();
    try {
      // 1. Create session & complete onboarding
      const created = await app.inject({
        method: 'POST',
        url: '/v1/session',
        payload: { language: 'en' },
      });
      assert.equal(created.statusCode, 201);
      const sessionId: string = created.json().session_id;

      const onboarded = await app.inject({
        method: 'PATCH',
        url: `/v1/session/${sessionId}/onboarding`,
        payload: {
          name: 'Curiosity Tester',
          theme: 'hidden_mysteries',
          interests: ['architecture', 'photography', 'hidden_mysteries'],
          time_budget_min: 180,
        },
      });
      assert.equal(onboarded.statusCode, 200);

      // 2. Complete Ramses II opening quest in grand-hall -> surfaces next_discovery_hook
      const ramsesCheckin = await app.inject({
        method: 'POST',
        url: `/v1/session/${sessionId}/checkin`,
        payload: { type: 'photo_quest', artifact_id: 'art-ramses-ii' },
      });
      assert.equal(ramsesCheckin.statusCode, 200);
      const checkinJson = ramsesCheckin.json();
      assert.equal(checkinJson.completed_route_gallery_id, 'grand-hall');
      assert.ok(checkinJson.next_discovery_hook, 'completing a gallery should surface a discovery hook');
      const offerId: string = checkinJson.next_discovery_hook.offer_id;
      const targetGalleryId: string = checkinJson.next_discovery_hook.target_gallery_id;
      const promisedBonus: number = checkinJson.next_discovery_hook.bonus_points;
      const pointsBeforeAccept: number = checkinJson.total_points;

      // 3. Accept the discovery hook -> route updated, 0 points awarded yet
      const acceptRes = await app.inject({
        method: 'POST',
        url: `/v1/session/${sessionId}/discovery-hooks/${offerId}/accept`,
        payload: { current_time_hhmm: '10:00' },
      });
      assert.equal(acceptRes.statusCode, 200);
      const acceptJson = acceptRes.json() as DiscoveryHookAcceptResponse;
      assert.equal(acceptJson.offer.status, 'accepted');
      assert.ok(acceptJson.route.stops.some((s) => s.gallery_id === targetGalleryId && s.status === 'active'));

      const walletBeforeArrival = await app.inject({
        method: 'GET',
        url: `/v1/session/${sessionId}/wallet`,
      });
      assert.equal(
        walletBeforeArrival.json().available_points,
        pointsBeforeAccept,
        'accepting a hook must not award points before completion',
      );

      // 4. Verify declining an already-accepted hook returns 409
      const badDecline = await app.inject({
        method: 'POST',
        url: `/v1/session/${sessionId}/discovery-hooks/${offerId}/decline`,
      });
      assert.equal(badDecline.statusCode, 409);

      // 5. Complete the target gallery via fog_clear check-in -> awards bonus points & reveals answer
      const destCheckin = await app.inject({
        method: 'POST',
        url: `/v1/session/${sessionId}/checkin`,
        payload: { type: 'fog_clear', gallery_id: targetGalleryId },
      });
      assert.equal(destCheckin.statusCode, 200);
      const destJson = destCheckin.json();
      assert.ok(destJson.completed_discovery_hook, 'completing accepted destination should resolve the hook');
      assert.equal(destJson.completed_discovery_hook.bonus_points_awarded, promisedBonus);
      assert.ok(destJson.completed_discovery_hook.arrival_reveal.en.length > 15);

      // 6. Verify ledger contains the discovery_hook event and repeat check-in awards 0 extra
      const repeatDest = await app.inject({
        method: 'POST',
        url: `/v1/session/${sessionId}/checkin`,
        payload: { type: 'fog_clear', gallery_id: targetGalleryId },
      });
      assert.equal(repeatDest.statusCode, 200);
      assert.equal(repeatDest.json().points_awarded, 0);

      const walletAfter = await app.inject({
        method: 'GET',
        url: `/v1/session/${sessionId}/wallet`,
      });
      const discoveryEvents = walletAfter
        .json()
        .ledger.filter((e: { type: string }) => e.type === 'discovery_hook');
      assert.equal(discoveryEvents.length, 1);
      assert.equal(discoveryEvents[0].points_delta, promisedBonus);

      // 7. Test GET /discovery-hooks/next + decline preserves route
      const routeBeforeDeclineRes = await app.inject({
        method: 'GET',
        url: `/v1/session/${sessionId}/route`,
      });
      const routeBeforeDecline = routeBeforeDeclineRes.json() as ScenicRoute;

      const nextRes = await app.inject({
        method: 'GET',
        url: `/v1/session/${sessionId}/discovery-hooks/next?source_gallery_id=${targetGalleryId}&current_time_hhmm=10:30`,
      });
      assert.equal(nextRes.statusCode, 200);
      const nextJson = nextRes.json() as DiscoveryHookNextResponse;
      assert.ok(nextJson.hook);

      const declineRes = await app.inject({
        method: 'POST',
        url: `/v1/session/${sessionId}/discovery-hooks/${nextJson.hook.offer_id}/decline`,
      });
      assert.equal(declineRes.statusCode, 200);
      const declineJson = declineRes.json() as DiscoveryHookDeclineResponse;
      assert.equal(declineJson.offer.status, 'declined');
      assert.deepEqual(declineJson.route, routeBeforeDecline);
    } finally {
      await app.close();
    }
  });
});
