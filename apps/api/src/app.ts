import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { sessionStore } from './store/sessionStore.js';
import { previsitRoutes } from './routes/previsit.js';
import { sessionRoutes } from './routes/session.js';
import { questRoutes } from './routes/quests.js';
import { rewardRoutes } from './routes/rewards.js';
import { routeRoutes } from './routes/route.js';
import { crowdRoutes } from './routes/crowd.js';
import { utilityRoutes } from './routes/utilities.js';
import { discoveryHookRoutes } from './routes/discoveryHooks.js';
import { audioRoutes } from './routes/audio.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: process.env.NODE_ENV !== 'test',
  });

  await app.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  // Health Check (S0 Foundation)
  app.get('/health', async () => ({
    status: 'ok',
    service: 'your-gem-your-way-api',
    team: 'Hack Team 298',
    active_sessions: sessionStore.listCount(),
    timestamp: new Date().toISOString(),
  }));

  // ---- Backend Dev A Routes (Pre-Visit, Onboarding/Sessions, Rewards/Wrapped: V1 + V2 + V5) ----
  await app.register(previsitRoutes, { prefix: '/v1' });
  await app.register(sessionRoutes, { prefix: '/v1' });
  await app.register(rewardRoutes, { prefix: '/v1' });

  // ---- Backend Dev B Routes (Scenic Routing, Hardcoded Crowd Heatmaps, Fog/Quests, Utilities: V3 + V4) ----
  await app.register(routeRoutes, { prefix: '/v1' });
  await app.register(crowdRoutes, { prefix: '/v1' });
  await app.register(questRoutes, { prefix: '/v1' });
  await app.register(utilityRoutes, { prefix: '/v1' });
  await app.register(discoveryHookRoutes, { prefix: '/v1' });
  await app.register(audioRoutes, { prefix: '/v1' });

  return app;
}
