import type { FastifyPluginAsync } from 'fastify';
import type {
  AudioAgeTier,
  AudioInterestLens,
  AudioProgressRequest,
  AudioProgressResponse,
  AudioTrackTargetType,
  UpdateAudioPreferencesRequest,
} from '@gem/shared';
import { sessionStore } from '../store/sessionStore.js';
import {
  buildAudioQueue,
  composePersonalizedTrack,
  getEffectiveAudioPreferences,
  resolveAudioPersona,
} from '../services/audioGuideService.js';
import { awardPointsIdempotent, getPointsSummary } from '../services/pointsLedger.js';

const AGE_TIERS: AudioAgeTier[] = ['kids', 'teens', 'adults', 'seniors'];
const INTEREST_LENSES: AudioInterestLens[] = [
  'royal_power',
  'architecture',
  'mysteries',
  'daily_life',
  'craftsmanship',
  'general',
];

/**
 * Personalized Museum Audio Guide ("Smart Headset Mode") routes:
 *   GET   /v1/session/:id/audio/guide
 *   GET   /v1/session/:id/audio/track?target_type=gallery|artifact&target_id=...
 *   PATCH /v1/session/:id/audio/preferences
 *   POST  /v1/session/:id/audio/progress
 */
export const audioRoutes: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { id: string } }>('/session/:id/audio/guide', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }
    return buildAudioQueue(record.session, record.route ?? undefined);
  });

  app.get<{
    Params: { id: string };
    Querystring: {
      target_type?: string;
      target_id?: string;
      preview_age_tier?: string;
      preview_lens?: string;
    };
  }>('/session/:id/audio/track', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const rawType = req.query.target_type ?? 'gallery';
    if (rawType !== 'gallery' && rawType !== 'artifact') {
      return reply.code(400).send({ error: 'target_type must be gallery or artifact' });
    }
    const targetType: AudioTrackTargetType = rawType;
    const targetId = req.query.target_id || record.session.current_gallery_id;

    const previewAge =
      req.query.preview_age_tier && AGE_TIERS.includes(req.query.preview_age_tier as AudioAgeTier)
        ? (req.query.preview_age_tier as AudioAgeTier)
        : undefined;
    const previewLens =
      req.query.preview_lens &&
      INTEREST_LENSES.includes(req.query.preview_lens as AudioInterestLens)
        ? (req.query.preview_lens as AudioInterestLens)
        : undefined;

    const track = await composePersonalizedTrack(record.session, targetType, targetId, {
      age_tier: previewAge,
      interest_lens: previewLens,
    });

    if (!track) {
      return reply.code(404).send({ error: `${targetType} '${targetId}' not found` });
    }

    return track;
  });

  app.patch<{
    Params: { id: string };
    Body: UpdateAudioPreferencesRequest;
  }>(
    '/session/:id/audio/preferences',
    {
      schema: {
        body: {
          type: 'object',
          properties: {
            enabled: { type: 'boolean' },
            auto_play_on_enter: { type: 'boolean' },
            speech_rate: { type: 'number', minimum: 0.75, maximum: 1.3 },
            captions_enabled: { type: 'boolean' },
            ambient_sound: { type: 'boolean' },
            age_tier_override: { type: ['string', 'null'], enum: [...AGE_TIERS, null] },
            interest_lens_override: { type: ['string', 'null'], enum: [...INTEREST_LENSES, null] },
          },
          additionalProperties: false,
        },
      },
    },
    async (req, reply) => {
      const record = sessionStore.get(req.params.id);
      if (!record) {
        return reply.code(404).send({ error: 'Session not found' });
      }

      const current = getEffectiveAudioPreferences(record.session);
      const body = req.body ?? {};

      const updated = {
        ...current,
        ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
        ...(body.auto_play_on_enter !== undefined
          ? { auto_play_on_enter: body.auto_play_on_enter }
          : {}),
        ...(body.speech_rate !== undefined ? { speech_rate: body.speech_rate } : {}),
        ...(body.captions_enabled !== undefined ? { captions_enabled: body.captions_enabled } : {}),
        ...(body.ambient_sound !== undefined ? { ambient_sound: body.ambient_sound } : {}),
      };

      if (body.age_tier_override === null) {
        delete updated.age_tier_override;
      } else if (body.age_tier_override !== undefined) {
        updated.age_tier_override = body.age_tier_override;
      }

      if (body.interest_lens_override === null) {
        delete updated.interest_lens_override;
      } else if (body.interest_lens_override !== undefined) {
        updated.interest_lens_override = body.interest_lens_override;
      }

      record.session.audio_preferences = updated;
      sessionStore.touch(record);

      return {
        session_id: record.session.session_id,
        preferences: updated,
        persona: resolveAudioPersona(record.session),
      };
    },
  );

  app.post<{
    Params: { id: string };
    Body: AudioProgressRequest;
  }>(
    '/session/:id/audio/progress',
    {
      schema: {
        body: {
          type: 'object',
          required: ['track_id', 'target_type', 'target_id', 'status'],
          properties: {
            track_id: { type: 'string', minLength: 1 },
            target_type: { type: 'string', enum: ['gallery', 'artifact'] },
            target_id: { type: 'string', minLength: 1 },
            status: { type: 'string', enum: ['started', 'completed'] },
            listened_seconds: { type: 'number', minimum: 0 },
          },
          additionalProperties: false,
        },
      },
    },
    async (req, reply) => {
      const record = sessionStore.get(req.params.id);
      if (!record) {
        return reply.code(404).send({ error: 'Session not found' });
      }

      const { target_type, target_id, status } = req.body;
      const played = new Set(record.session.played_audio_track_ids ?? []);
      const canonicalKey = `${target_type}:${target_id}`;
      played.add(canonicalKey);
      record.session.played_audio_track_ids = Array.from(played);

      let pointsAwarded = 0;
      if (status === 'completed') {
        const grant = awardPointsIdempotent(record, {
          idempotency_key: `audio_completed:${canonicalKey}`,
          type: 'checkin',
          target_id: `audio:${canonicalKey}`,
          points: 5,
        });
        pointsAwarded = grant.awarded;
      }

      sessionStore.touch(record);

      const summary = getPointsSummary(record);
      const response: AudioProgressResponse = {
        recorded: true,
        played_audio_track_ids: record.session.played_audio_track_ids,
        points_awarded: pointsAwarded,
        total_points: summary.availablePoints,
      };
      return response;
    },
  );
};
