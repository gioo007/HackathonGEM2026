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

## Backend 2-Developer Split & Documentation

- **[docs/BACKEND_PLAN.md](./docs/BACKEND_PLAN.md)** — Full 2-developer backend split, task checklists, owned endpoints, and sprint gates.
- **[docs/DEV_A_IMPLEMENTATION.md](./docs/DEV_A_IMPLEMENTATION.md)** — Technical architecture, services, and API reference for Dev A's lifecycle, personalization & rewards core (V1 + V2 + V5).
- **[docs/DEV_B_IMPLEMENTATION.md](./docs/DEV_B_IMPLEMENTATION.md)** — Technical architecture, algorithms, and API reference for Dev B's spatial core (V3 + V4).

- **Backend Dev A — Lifecycle, Personalization & Post-Visit Economy (V1 + V2 + V5)**:
  - `src/routes/previsit.ts`, `src/routes/session.ts`, `src/routes/rewards.ts`
  - `src/services/pharaohQuiz.ts`, `src/services/pointsLedger.ts`, `src/services/wrappedGenerator.ts`
  - `src/store/sessionStore.ts`
- **Backend Dev B — During-Visit Spatial Core: Scenic Routing, Hardcoded Crowd Heatmaps, Fog/Quests & Utilities (V3 + V4)**:
  - `src/routes/route.ts`, `src/routes/crowd.ts`, `src/routes/quests.ts`, `src/routes/utilities.ts`
  - `src/adapters/crowdCameraAdapter.ts` (ready-to-use hardcoded heatmaps), `src/adapters/locationAdapter.ts`
  - `src/engines/scenicRouteEngine.ts`, `src/engines/amenityPathfinder.ts`, `src/services/fogOfWar.ts`
