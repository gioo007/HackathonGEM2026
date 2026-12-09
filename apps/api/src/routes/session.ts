import type { FastifyPluginAsync } from 'fastify';
import {
  SEED_GROUP_PRESETS,
  SEED_PHARAOH_ARCHETYPES,
  SEED_PHARAOH_QUIZ,
  SEED_THEMES,
  type CreateSessionRequest,
  type DemoPreset,
  type DemoPresetsResponse,
  type GroupVotesRequest,
  type GroupVotesResponse,
  type UpdateOnboardingRequest,
} from '@gem/shared';
import { sessionStore } from '../store/sessionStore.js';
import {
  applyGroupProfileRules,
  blendGroupVotes,
  computePharaohMatch,
} from '../services/pharaohQuiz.js';
import { generateScenicRoute } from '../engines/scenicRouteEngine.js';

const THEME_ENUM = ['royal_icons', 'hidden_mysteries', 'living_egypt'] as const;
const SPECIAL_NEED_ENUM = [
  'wheelchair_ramps',
  'low_sensory',
  'slower_pace',
  'frequent_seating',
] as const;
const GROUP_TYPE_ENUM = [
  'solo',
  'family_kids',
  'school',
  'orphanage',
  'club',
  'sports_team',
  'company',
] as const;
const LANGUAGE_ENUM = ['en', 'ar'] as const;

const createSessionSchema = {
  body: {
    type: 'object',
    properties: {
      ticket_ref: { type: 'string', maxLength: 64 },
      visit_date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
      language: { type: 'string', enum: LANGUAGE_ENUM },
    },
  },
} as const;

const updateOnboardingSchema = {
  body: {
    type: 'object',
    properties: {
      name: { type: 'string', maxLength: 80 },
      age: { type: 'number', minimum: 1, maximum: 120 },
      theme: { type: 'string', enum: THEME_ENUM },
      interests: { type: 'array', items: { type: 'string', maxLength: 40 }, maxItems: 20 },
      special_needs: { type: 'array', items: { type: 'string', enum: SPECIAL_NEED_ENUM } },
      group_type: { type: 'string', enum: GROUP_TYPE_ENUM },
      time_budget_min: { type: 'number', minimum: 15, maximum: 600 },
      quiz_answers: {
        type: 'array',
        maxItems: 20,
        items: {
          type: 'object',
          required: ['question_id', 'option_id'],
          properties: {
            question_id: { type: 'string', minLength: 1 },
            option_id: { type: 'string', minLength: 1 },
          },
        },
      },
      avatar_config: {
        type: 'object',
        properties: {
          base_character: {
            type: 'string',
            enum: ['explorer', 'scribe', 'archaeologist', 'guardian'],
          },
          headwear: { type: 'string', enum: ['none', 'nemes', 'lotus_crown', 'sun_hat'] },
          badge_color: { type: 'string', maxLength: 32 },
        },
      },
      language: { type: 'string', enum: LANGUAGE_ENUM },
      skip_to_defaults: { type: 'boolean' },
    },
  },
} as const;

const groupVotesSchema = {
  body: {
    type: 'object',
    required: ['votes'],
    properties: {
      votes: {
        type: 'array',
        minItems: 1,
        maxItems: 100,
        items: {
          type: 'object',
          properties: {
            member_label: { type: 'string', maxLength: 60 },
            theme: { type: 'string', enum: THEME_ENUM },
            interests: { type: 'array', items: { type: 'string', maxLength: 40 }, maxItems: 20 },
            special_needs: { type: 'array', items: { type: 'string', enum: SPECIAL_NEED_ENUM } },
            time_budget_min: { type: 'number', minimum: 15, maximum: 600 },
            quiz_answers: {
              type: 'array',
              maxItems: 20,
              items: {
                type: 'object',
                required: ['question_id', 'option_id'],
                properties: {
                  question_id: { type: 'string', minLength: 1 },
                  option_id: { type: 'string', minLength: 1 },
                },
              },
            },
          },
        },
      },
    },
  },
} as const;

const DEMO_PRESETS: DemoPreset[] = [
  {
    id: 'full_day_family',
    label: {
      en: 'Full-Day Family with Kids',
      ar: 'يوم كامل لعائلة مع أطفال',
    },
    description: {
      en: '5-hour relaxed journey with interactive holograms, family quests, frequent seating, and calm pacing.',
      ar: 'جولة مريحة لمدة 5 ساعات تشمل الهولوجرام التفاعلي ومهام عائلية وأماكن استراحة متكررة.',
    },
    onboarding_payload: {
      name: 'Hossam Family',
      theme: 'living_egypt',
      group_type: 'family_kids',
      interests: ['holograms', 'family', 'royal_icons', 'living_egypt'],
      special_needs: ['frequent_seating'],
      time_budget_min: 300,
      quiz_answers: [
        { question_id: 'q1', option_id: 'c' },
        { question_id: 'q2', option_id: 'b' },
        { question_id: 'q3', option_id: 'a' },
      ],
      avatar_config: {
        base_character: 'explorer',
        headwear: 'lotus_crown',
        badge_color: '#1E6B7B',
      },
    },
  },
  {
    id: 'solo_photographer',
    label: {
      en: '2-Hour Solo Photographer',
      ar: 'مصور منفرد — جولتان في ساعتين',
    },
    description: {
      en: 'Focused 120-minute scenic sprint prioritizing grand sightlines, hidden mysteries, and low-crowd galleries.',
      ar: 'جولة مركزة لمدة ساعتين بأفضل الزوايا المعمارية والكنوز المخفية بعيداً عن الازدحام.',
    },
    onboarding_payload: {
      name: 'Nadia Lens',
      theme: 'hidden_mysteries',
      group_type: 'solo',
      interests: ['architecture', 'hidden_mysteries', 'sculptures', 'photography'],
      special_needs: [],
      time_budget_min: 120,
      quiz_answers: [
        { question_id: 'q1', option_id: 'd' },
        { question_id: 'q2', option_id: 'c' },
        { question_id: 'q3', option_id: 'd' },
      ],
      avatar_config: {
        base_character: 'archaeologist',
        headwear: 'sun_hat',
        badge_color: '#6E4C9E',
      },
    },
  },
];

/**
 * OWNER: Backend Dev A (V2: Frictionless Onboarding, Pharaoh Quiz, Group Mode & Avatar)
 * Routes:
 *   GET   /v1/onboarding/config
 *   GET   /v1/demo/presets
 *   POST  /v1/session
 *   GET   /v1/session/:id
 *   PATCH /v1/session/:id/onboarding
 *   POST  /v1/session/:id/group-votes
 *   POST  /v1/session/:id/programmes/:programmeId/toggle
 */
export const sessionRoutes: FastifyPluginAsync = async (app) => {
  // Static metadata bundle for Page 1 & Page 2 onboarding UI
  app.get('/onboarding/config', async () => ({
    themes: SEED_THEMES,
    group_presets: SEED_GROUP_PRESETS,
    pharaoh_quiz: SEED_PHARAOH_QUIZ,
    pharaoh_archetypes: SEED_PHARAOH_ARCHETYPES,
  }));

  // Contrasting live-demo presets ("Full-Day Family with Kids" vs "2-Hour Solo Photographer")
  app.get('/demo/presets', async (): Promise<DemoPresetsResponse> => ({
    presets: DEMO_PRESETS,
  }));

  // FR-01: Initialize persistent anonymous session from ticket redirect / QR
  app.post<{ Body: CreateSessionRequest }>(
    '/session',
    { schema: createSessionSchema },
    async (req, reply) => {
      const body = req.body ?? {};
      const record = sessionStore.create({
        ticket_ref: body.ticket_ref,
        visit_date: body.visit_date,
        language: body.language,
      });
      return reply.code(201).send(record.session);
    },
  );

  app.get<{ Params: { id: string } }>('/session/:id', async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }
    return {
      session: record.session,
      pharaoh_archetype: SEED_PHARAOH_ARCHETYPES[record.session.pharaoh_match],
      has_route: Boolean(record.route),
    };
  });

  // FR-08..FR-12: Save Page 1 & Page 2 onboarding, compute Pharaoh match, apply group rules & build initial route
  app.patch<{
    Params: { id: string };
    Body: UpdateOnboardingRequest;
  }>('/session/:id/onboarding', { schema: updateOnboardingSchema }, async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const body = req.body ?? {};
    const { session } = record;

    if (body.name !== undefined) session.name = body.name.trim() || 'Explorer';
    if (body.age !== undefined) session.age = body.age;
    if (body.theme !== undefined) session.theme = body.theme;
    if (body.special_needs !== undefined) session.special_needs = body.special_needs;
    if (body.group_type !== undefined) session.group_type = body.group_type;
    if (body.time_budget_min !== undefined) {
      session.time_budget_min = Math.max(30, Math.min(480, body.time_budget_min));
    }
    if (body.language !== undefined) session.language = body.language;

    if (body.avatar_config) {
      session.avatar_config = {
        ...session.avatar_config,
        ...body.avatar_config,
      };
    }

    const baseInterests = body.interests ?? session.interests;
    const groupAdjusted = applyGroupProfileRules(session.group_type, baseInterests);
    session.interests = groupAdjusted.interests;
    session.group_rally_point_id = groupAdjusted.rallyPointId;

    if (body.quiz_answers && body.quiz_answers.length > 0) {
      session.pharaoh_match = computePharaohMatch(body.quiz_answers);
    }

    session.onboarding_completed = true;
    // Immediately generate personalized scenic route so the client gets an itinerary in one round-trip
    record.route = generateScenicRoute(session);
    sessionStore.touch(record);

    return {
      session,
      pharaoh_archetype: SEED_PHARAOH_ARCHETYPES[session.pharaoh_match],
      route: record.route,
    };
  });

  // FR-11: Collective group preference blending for organized groups (schools, orphanages, clubs, companies)
  app.post<{
    Params: { id: string };
    Body: GroupVotesRequest;
  }>('/session/:id/group-votes', { schema: groupVotesSchema }, async (req, reply) => {
    const record = sessionStore.get(req.params.id);
    if (!record) {
      return reply.code(404).send({ error: 'Session not found' });
    }

    const { session } = record;
    const blended = blendGroupVotes({
      groupType: session.group_type,
      fallbackTheme: session.theme,
      existingInterests: session.interests,
      existingSpecialNeeds: session.special_needs,
      votes: req.body.votes,
    });

    session.theme = blended.theme;
    session.interests = blended.interests;
    session.special_needs = blended.specialNeeds;
    session.pharaoh_match = blended.pharaohMatch;
    session.group_rally_point_id = blended.rallyPointId;
    if (blended.timeBudgetMin !== undefined) {
      session.time_budget_min = blended.timeBudgetMin;
    }
    session.onboarding_completed = true;

    record.route = generateScenicRoute(session);
    sessionStore.touch(record);

    const response: GroupVotesResponse = {
      session,
      pharaoh_archetype: SEED_PHARAOH_ARCHETYPES[session.pharaoh_match],
      vote_summary: blended.summary,
      route: record.route,
    };
    return response;
  });

  // FR-04: Toggle "Add to My Journey" for a daily programme
  app.post<{ Params: { id: string; programmeId: string } }>(
    '/session/:id/programmes/:programmeId/toggle',
    async (req, reply) => {
      const record = sessionStore.get(req.params.id);
      if (!record) {
        return reply.code(404).send({ error: 'Session not found' });
      }
      const { programmeId } = req.params;
      const list = record.session.saved_programme_ids;
      const idx = list.indexOf(programmeId);
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        list.push(programmeId);
      }
      sessionStore.touch(record);
      return { saved_programme_ids: list };
    },
  );
};
