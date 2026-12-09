import assert from 'node:assert/strict';
import test from 'node:test';
import { buildApp } from '../app.js';

test('Personalized Audio Guide adapts scripts & voice profile by age, interests, special needs, and language', async () => {
  const app = await buildApp();
  try {
    // 1. Create a Kids + Living Egypt session (age 8)
    const kidSessionRes = await app.inject({
      method: 'POST',
      url: '/v1/session',
      payload: { language: 'en' },
    });
    assert.equal(kidSessionRes.statusCode, 201);
    const kidSession = kidSessionRes.json();

    const kidOnboard = await app.inject({
      method: 'PATCH',
      url: `/v1/session/${kidSession.session_id}/onboarding`,
      payload: {
        name: 'Omar',
        age: 8,
        theme: 'living_egypt',
        interests: ['daily_life', 'games'],
        group_type: 'family_kids',
      },
    });
    assert.equal(kidOnboard.statusCode, 200);

    const kidTrackRes = await app.inject({
      method: 'GET',
      url: `/v1/session/${kidSession.session_id}/audio/track?target_type=gallery&target_id=grand-hall`,
    });
    assert.equal(kidTrackRes.statusCode, 200);
    const kidTrack = kidTrackRes.json();
    assert.equal(kidTrack.persona.age_tier, 'kids');
    assert.equal(kidTrack.persona.interest_lens, 'daily_life');
    assert.ok(kidTrack.script_text.toLowerCase().includes('elephants'));
    assert.equal(kidTrack.persona.voice_profile.pitch, 1.08);

    // 2. Create a Senior + Architecture + Low-Sensory session (age 68)
    const seniorSessionRes = await app.inject({
      method: 'POST',
      url: '/v1/session',
      payload: { language: 'en' },
    });
    const seniorSession = seniorSessionRes.json();

    await app.inject({
      method: 'PATCH',
      url: `/v1/session/${seniorSession.session_id}/onboarding`,
      payload: {
        name: 'Dr. Nadia',
        age: 68,
        theme: 'royal_icons',
        interests: ['architecture', 'engineering'],
        special_needs: ['low_sensory', 'slower_pace'],
      },
    });

    const seniorTrackRes = await app.inject({
      method: 'GET',
      url: `/v1/session/${seniorSession.session_id}/audio/track?target_type=gallery&target_id=grand-hall`,
    });
    assert.equal(seniorTrackRes.statusCode, 200);
    const seniorTrack = seniorTrackRes.json();
    assert.equal(seniorTrack.persona.age_tier, 'seniors');
    assert.equal(seniorTrack.persona.interest_lens, 'architecture');
    assert.equal(seniorTrack.persona.low_sensory_adapted, true);
    assert.equal(seniorTrack.persona.voice_profile.ambient_bed, 'none');
    assert.ok(seniorTrack.persona.voice_profile.rate <= 0.85);
    assert.notEqual(seniorTrack.script_text, kidTrack.script_text);

    // 3. Arabic localization check
    const arSessionRes = await app.inject({
      method: 'POST',
      url: '/v1/session',
      payload: { language: 'ar' },
    });
    const arSession = arSessionRes.json();
    const arTrackRes = await app.inject({
      method: 'GET',
      url: `/v1/session/${arSession.session_id}/audio/track?target_type=artifact&target_id=art-tut-mask`,
    });
    assert.equal(arTrackRes.statusCode, 200);
    const arTrack = arTrackRes.json();
    assert.equal(arTrack.language, 'ar');
    assert.equal(arTrack.persona.voice_profile.voice_lang_tag, 'ar-EG');
    assert.ok(arTrack.script_text.includes('توت عنخ آمون'));
  } finally {
    await app.close();
  }
});

test('Audio preferences, progress tracking, and location auto-trigger recommendation', async () => {
  const app = await buildApp();
  try {
    const createRes = await app.inject({
      method: 'POST',
      url: '/v1/session',
      payload: { language: 'en' },
    });
    const session = createRes.json();

    // Location update in Grand Hall should recommend unplayed Grand Hall audio track
    const loc1 = await app.inject({
      method: 'POST',
      url: `/v1/session/${session.session_id}/location`,
      payload: { coords: { x: 150, y: 500 }, source: 'simulated_walk' },
    });
    assert.equal(loc1.statusCode, 200);
    const loc1Body = loc1.json();
    assert.equal(loc1Body.recommended_audio_track?.target_type, 'gallery');
    assert.equal(loc1Body.recommended_audio_track?.target_id, 'grand-hall');
    assert.equal(loc1Body.recommended_audio_track?.auto_trigger_eligible, true);

    // Mark gallery:grand-hall as completed -> awards 5 points idempotently
    const prog1 = await app.inject({
      method: 'POST',
      url: `/v1/session/${session.session_id}/audio/progress`,
      payload: {
        track_id: loc1Body.recommended_audio_track.track_id,
        target_type: 'gallery',
        target_id: 'grand-hall',
        status: 'completed',
        listened_seconds: 40,
      },
    });
    assert.equal(prog1.statusCode, 200);
    assert.equal(prog1.json().points_awarded, 5);

    // Repeat completion should be idempotent (0 extra points)
    const prog2 = await app.inject({
      method: 'POST',
      url: `/v1/session/${session.session_id}/audio/progress`,
      payload: {
        track_id: loc1Body.recommended_audio_track.track_id,
        target_type: 'gallery',
        target_id: 'grand-hall',
        status: 'completed',
      },
    });
    assert.equal(prog2.json().points_awarded, 0);

    // Subsequent location update in Grand Hall should NOT re-recommend grand-hall gallery intro
    const loc2 = await app.inject({
      method: 'POST',
      url: `/v1/session/${session.session_id}/location`,
      payload: { coords: { x: 150, y: 500 }, source: 'simulated_walk' },
    });
    const loc2Body = loc2.json();
    assert.notEqual(loc2Body.recommended_audio_track?.target_id, 'grand-hall');

    // PATCH audio preferences override
    const prefRes = await app.inject({
      method: 'PATCH',
      url: `/v1/session/${session.session_id}/audio/preferences`,
      payload: { age_tier_override: 'teens', interest_lens_override: 'mysteries', speech_rate: 1.2 },
    });
    assert.equal(prefRes.statusCode, 200);
    assert.equal(prefRes.json().persona.age_tier, 'teens');
    assert.equal(prefRes.json().persona.interest_lens, 'mysteries');

    // GET audio guide queue reflects updated persona
    const guideRes = await app.inject({
      method: 'GET',
      url: `/v1/session/${session.session_id}/audio/guide`,
    });
    assert.equal(guideRes.statusCode, 200);
    const guide = guideRes.json();
    assert.equal(guide.persona.age_tier, 'teens');
    assert.ok(guide.queue.length >= 4);
  } finally {
    await app.close();
  }
});
