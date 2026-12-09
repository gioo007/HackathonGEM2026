# Your GEM, Your Way — Hack Team 298 (GEM Hackathon 2026)

Phone-first, zero-download PWA transforming a visit to the Grand Egyptian Museum (GEM) into a personalized, crowd-aware indoor discovery quest across **pre-visit**, **during-visit**, and **post-visit** stages.

## Monorepo Structure

```text
.
├── packages/
│   └── shared/          # Shared TypeScript contracts + GEM seed JSON (12 galleries, 30+ artifacts, gates, programmes, utilities, quizzes, offers)
├── apps/
│   ├── api/             # Fastify + TypeScript Backend API & Scenic Routing Engine (port 3001)
│   └── web/             # React + Vite + TypeScript Mobile-First PWA Shell (port 5173)
├── index.html           # Team 298 landing page (preserved)
├── team-photo.jpg
└── favicon.ico
```

## Quick Start

```bash
npm install
npm run dev
```

- **Backend API**: `http://localhost:3001` (Health check: `GET /health`)
- **Frontend PWA**: `http://localhost:5173` (Proxies `/v1/*` and `/health` to API)

## Backend 2-Developer Split

See the module ownership markers in `apps/api/src/`:

- **Backend Dev A (Core Sessions, Content, Quests & Economy)**:
  - `src/routes/previsit.ts`, `src/routes/session.ts`, `src/routes/quests.ts`, `src/routes/rewards.ts`
  - `src/services/pharaohQuiz.ts`, `src/services/fogOfWar.ts`, `src/services/pointsLedger.ts`, `src/services/wrappedGenerator.ts`
- **Backend Dev B (Routing Engine, Crowd Cameras, Ask AI & Spatial Pathfinding)**:
  - `src/routes/route.ts`, `src/routes/crowd.ts`, `src/routes/utilities.ts`
  - `src/adapters/crowdCameraAdapter.ts`, `src/adapters/locationAdapter.ts`
  - `src/engines/scenicRouteEngine.ts`, `src/engines/askAiEngine.ts`, `src/engines/amenityPathfinder.ts`
