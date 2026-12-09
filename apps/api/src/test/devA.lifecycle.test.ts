import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildApp } from '../app.js';
import { SessionStore } from '../store/sessionStore.js';
import { blendGroupVotes, computePharaohMatch } from '../services/pharaohQuiz.js';
import {
  awardPointsIdempotent,
  getPointsSummary,
  markVoucherUsed,
  redeemOfferVoucher,
} from '../services/pointsLedger.js';
import { buildGemWrapped } from '../services/wrappedGenerator.js';

describe('Backend Dev A — Lifecycle, Personalization & Post-Visit Economy', async () => {
  const app = await buildApp();

  after(async () => {
    await app.close();
  });

  it('persists sessions to JSON snapshot across restarts and enforces 24h raw-location expiry (NFR-07)', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gem-session-test-'));
    const snapshotFile = path.join(tmpDir, 'sessions.json');

    try {
      const store1 = new SessionStore(snapshotFile);
      const created = store1.create({
        ticket_ref: 'GEM-PERSIST-01',
        visit_date: '2026-12-10',
        language: 'ar',
      });
      created.session.name = 'Layla';
      created.session.current_location = { x: 245, y: 310 };
      created.session.gallery_dwell_seconds['tutankhamun-main'] = 420;
      store1.touch(created);

      assert.ok(fs.existsSync(snapshotFile), 'Snapshot JSON file should be created');

      // Simulate server restart by loading a fresh store from the same snapshot file
      const store2 = new SessionStore(snapshotFile);
      const reloaded = store2.get(created.session.session_id);
      assert.ok(reloaded, 'Session should survive restart');
      assert.equal(reloaded.session.name, 'Layla');
      assert.deepEqual(reloaded.session.current_location, { x: 245, y: 310 });

      // Simulate 25 hours elapsed -> raw coordinates purged, aggregated dwell kept for Wrapped
      reloaded.session.location_expires_at = new Date(Date.now() - 60_000).toISOString();
      const afterExpiry = store2.get(created.session.session_id);
      assert.ok(afterExpiry);
      assert.deepEqual(afterExpiry.session.current_location, { x: 0, y: 0 });
      assert.equal(afterExpiry.session.gallery_dwell_seconds['tutankhamun-main'], 420);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('validates request bodies on session, onboarding, redeem, and feedback endpoints', async () => {
    const badSession = await app.inject({
      method: 'POST',
      url: '/v1/session',
      payload: { visit_date: 'not-a-date', language: 'fr' },
    });
    assert.equal(badSession.statusCode, 400);

    const goodSession = await app.inject({
      method: 'POST',
      url: '/v1/session',
      payload: { ticket_ref: 'GEM-VAL-1', visit_date: '2026-12-10', language: 'en' },
    });
    assert.equal(goodSession.statusCode, 201);
    const sessionId: string = goodSession.json().session_id;

    const badOnboarding = await app.inject({
      method: 'PATCH',
      url: `/v1/session/${sessionId}/onboarding`,
      payload: { theme: 'invalid_theme', time_budget_min: 5 },
    });
    assert.equal(badOnboarding.statusCode, 400);

    const badRedeem = await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/redeem`,
      payload: {},
    });
    assert.equal(badRedeem.statusCode, 400);

    const badFeedback = await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/feedback`,
      payload: { mood_rating: 9, quick_tag: 'unknown_tag' },
    });
    assert.equal(badFeedback.statusCode, 400);
  });

  it('normalizes ticket deep-link query params and includes live crowd densities in GET /v1/previsit/bundle', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/v1/previsit/bundle?ticket_ref=%20gem-2026-abc!!%20&date=invalid-date&transport=Car',
    });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.ticket_ref, 'GEM-2026-ABC');
    assert.equal(body.ticket_date, '2026-12-10');
    assert.equal(body.transport_mode, 'private_car');
    assert.equal(body.recommended_arrival.dropoff_or_parking_gate.role, 'parking_entry');
    assert.ok(body.galleries.length >= 12);
    assert.ok(
      body.galleries.every((g: { crowd_density: number }) => typeof g.crowd_density === 'number'),
      'Pre-visit bundle should include live gallery crowd densities for the interactive heatmap toggle',
    );
  });

  it('scores Pharaoh quiz answers accurately and blends collective group votes', async () => {
    // Unit check for Pharaoh quiz scoring
    const match = computePharaohMatch([
      { question_id: 'q1', option_id: 'a' },
      { question_id: 'q2', option_id: 'a' },
      { question_id: 'q3', option_id: 'a' },
    ]);
    assert.ok(['ramses_ii', 'hatshepsut', 'tutankhamun', 'akhenaten'].includes(match));

    // Unit check for blendGroupVotes
    const blended = blendGroupVotes({
      groupType: 'school',
      fallbackTheme: 'royal_icons',
      existingInterests: ['royal_icons'],
      existingSpecialNeeds: [],
      votes: [
        {
          member_label: 'Student 1',
          theme: 'living_egypt',
          interests: ['daily_life', 'holograms'],
          time_budget_min: 180,
          quiz_answers: [{ question_id: 'q1', option_id: 'b' }],
        },
        {
          member_label: 'Student 2',
          theme: 'living_egypt',
          interests: ['daily_life', 'architecture'],
          special_needs: ['wheelchair_ramps'],
          time_budget_min: 120,
          quiz_answers: [{ question_id: 'q2', option_id: 'b' }],
        },
      ],
    });

    assert.equal(blended.theme, 'living_egypt');
    assert.equal(blended.timeBudgetMin, 120);
    assert.ok(blended.specialNeeds.includes('wheelchair_ramps'));
    assert.ok(blended.interests.includes('holograms'));
    assert.equal(blended.rallyPointId, 'am-meeting-1');

    // HTTP endpoint check for POST /v1/session/:id/group-votes & GET /v1/demo/presets
    const presetsRes = await app.inject({ method: 'GET', url: '/v1/demo/presets' });
    assert.equal(presetsRes.statusCode, 200);
    const presets = presetsRes.json().presets;
    assert.equal(presets.length, 2);
    assert.equal(presets[0].id, 'full_day_family');
    assert.equal(presets[1].id, 'solo_photographer');

    const sessionRes = await app.inject({
      method: 'POST',
      url: '/v1/session',
      payload: { visit_date: '2026-12-10', language: 'en' },
    });
    const sessionId: string = sessionRes.json().session_id;

    await app.inject({
      method: 'PATCH',
      url: `/v1/session/${sessionId}/onboarding`,
      payload: { group_type: 'school', name: 'Cairo Science School' },
    });

    const votesRes = await app.inject({
      method: 'POST',
      url: `/v1/session/${sessionId}/group-votes`,
      payload: {
        votes: [
          { theme: 'hidden_mysteries', interests: ['mystery'], special_needs: ['wheelchair_ramps'] },
          { theme: 'hidden_mysteries', interests: ['mystery', 'architecture'], time_budget_min: 150 },
        ],
      },
    });
    assert.equal(votesRes.statusCode, 200);
    const votesBody = votesRes.json();
    assert.equal(votesBody.vote_summary.total_votes, 2);
    assert.equal(votesBody.vote_summary.consensus_theme, 'hidden_mysteries');
    assert.equal(votesBody.route.accessible_only, true);
  });

  it('enforces points ledger idempotency, blocks negative/double-spend, and supports voucher POS mark-used', async () => {
    const store = new SessionStore(null);
    const record = store.create({ language: 'en' });

    // Reject negative / zero point grants
    const neg = awardPointsIdempotent(record, {
      idempotency_key: 'bad-neg',
      type: 'checkin',
      target_id: 'x',
      points: -50,
    });
    assert.equal(neg.awarded, 0);
    assert.equal(getPointsSummary(record).availablePoints, 0);

    // Idempotent award
    const g1 = awardPointsIdempotent(record, {
      idempotency_key: 'quest:1',
      type: 'photo_quest',
      target_id: 'art-ramses-ii',
      points: 40,
    });
    const g2 = awardPointsIdempotent(record, {
      idempotency_key: 'quest:1',
      type: 'photo_quest',
      target_id: 'art-ramses-ii',
      points: 40,
    });
    assert.equal(g1.awarded, 40);
    assert.equal(g2.awarded, 0);
    assert.equal(g2.alreadyClaimed, true);

    // Redeem with idempotency key (30 pts -> 10 pts remaining)
    const r1 = redeemOfferVoucher(record, 'offer-cafe-5', 'redeem-req-1');
    assert.equal(r1.ok, true);
    if (!r1.ok) return;
    assert.equal(r1.availablePoints, 10);

    // Duplicate redemption key blocked
    const rDup = redeemOfferVoucher(record, 'offer-cafe-5', 'redeem-req-1');
    assert.equal(rDup.ok, false);

    // Insufficient balance blocked (cannot go negative)
    const rInsufficient = redeemOfferVoucher(record, 'offer-cafe-5', 'redeem-req-2');
    assert.equal(rInsufficient.ok, false);
    assert.equal(getPointsSummary(record).availablePoints, 10);

    // Mark voucher used once (200), second scan rejected (409)
    const use1 = markVoucherUsed(record, r1.voucher.voucher_code);
    assert.equal(use1.ok, true);
    const use2 = markVoucherUsed(record, r1.voucher.voucher_code);
    assert.equal(use2.ok, false);
    if (!use2.ok) assert.equal(use2.status, 409);

    // HTTP endpoint check for POST /v1/session/:id/vouchers/:code/mark-used
    const seeded = await app.inject({
      method: 'POST',
      url: '/v1/demo/seed-wrapped-session',
      payload: { language: 'en', mode: 'full' },
    });
    assert.equal(seeded.statusCode, 201);
    const { session_id: sid, wrapped } = seeded.json();
    assert.ok(wrapped.post_visit_voucher);
    const voucherCode: string = wrapped.post_visit_voucher.voucher_code;

    const mark1 = await app.inject({
      method: 'POST',
      url: `/v1/session/${sid}/vouchers/${voucherCode}/mark-used`,
    });
    assert.equal(mark1.statusCode, 200);
    assert.equal(mark1.json().voucher.redeemed, true);
    assert.ok(mark1.json().voucher.redeemed_at);

    const mark2 = await app.inject({
      method: 'POST',
      url: `/v1/session/${sid}/vouchers/${voucherCode}/mark-used`,
    });
    assert.equal(mark2.statusCode, 409);
  });

  it('localizes GEM Wrapped story cards in Arabic and handles both short (2-stop) and full visits', async () => {
    const arShortRes = await app.inject({
      method: 'POST',
      url: '/v1/demo/seed-wrapped-session',
      payload: { language: 'ar', mode: 'short', name: 'سارة' },
    });
    assert.equal(arShortRes.statusCode, 201);
    const arShort = arShortRes.json().wrapped;
    assert.equal(arShort.visitor_name, 'سارة');
    assert.equal(arShort.story_cards.length, 4);
    assert.match(arShort.story_cards[3].metric_value, /نقطة/);
    assert.match(arShort.story_cards[0].subtext.ar, /السريعة/);
    assert.match(arShort.story_cards[2].metric_value, /[\u0600-\u06FF]/);
    assert.match(arShort.share_caption.ar, /المتحف المصري الكبير/);

    const store = new SessionStore(null);
    const fullRecord = store.create({ language: 'ar' });
    fullRecord.session.gallery_dwell_seconds = {
      'grand-hall': 300,
      'grand-staircase': 300,
      'four-caves': 400,
      'tutankhamun-main': 600,
    };
    const arFull = buildGemWrapped(fullRecord);
    assert.equal(arFull.story_cards.length, 4);
    assert.match(arFull.story_cards[0]!.subtext.ar, /مستكشف كبير/);
  });
});
