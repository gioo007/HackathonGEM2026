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
- **Frontend PWA**: `http://localhost:3000` (Next.js App Router, client-heavy interactive app with bundled MockClient; set `NEXT_PUBLIC_USE_MOCK=false` to target a live `/api/*` backend)
- **Printable Entrance Desk QR**: `http://localhost:3000/qr`

## Frontend Architecture, Dev Toggles & Assumptions

### Run Commands
```bash
npm install
npm run panoramas      # Scans configured 360° JPEG folder, checks 2:1 ratios, generates thumbnails, manifest & report
npm run dev:web        # Runs predev panorama build + Next.js app on http://localhost:3000
npm run typecheck      # Runs TypeScript checks across shared, api, and web
npm run build          # Runs prebuild panorama build + production build across the monorepo
```

### 360° Panorama Support
- **Report**: **[panorama-report.md](./panorama-report.md)** — Generated at build time with real pixel dimensions, 2:1 aspect-ratio checks (`1.98–2.02`), resolved titles, and pin sources.
- **Configuration**: `apps/web/panorama.config.ts` (the single place the source folder `../../files` is declared).
- **Manifest**: `apps/web/panoramas.manifest.json` — Single source of truth consumed by the indoor SVG floorplan camera markers, accessible List view, and full-screen local Pannellum viewer (`/panorama/[id]`).
- **Zero-code updates**: Drop any 2:1 equirectangular JPEG (and optional `<slug>.json` sidecar `{ title, floor, pin, neighbours }`) into the configured folder and run `npm run panoramas`.

### Demo URL & Cold Entries
- **Pre-visit (Ticket PDF link)**: `http://localhost:3000/?date=2026-12-10&time=10:30`
- **Door QR scan (20-second onboarding)**: `http://localhost:3000/onboarding/theme`
- **Printable Entrance Placard**: `http://localhost:3000/qr`

### Pitch & QA Dev Toggles (`Demo` pill in top-right corner)
- **Theme switch (visual only)**: Instant toggle between **Limestone**, **Lapis**, and **Papyrus** with identical layout/information and WCAG 2.2 AA contrast.
- **Engagement switch (depth & game layer)**: Instant toggle between **Quiet**, **Curious**, and **Playful** without resetting route, check-ins, or accumulated points.
- **Simulate Gallery 4 congestion (0.90)**: Forces high occupancy via `SimulatedCrowdProvider` and triggers a live crowd-aware reroute with a plain-English explanation.
- **Live crowd 503 (fallback to estimated)**: Simulates `/api/crowd/snapshot` failing so the app silently falls back to `HistoricalCrowdProvider` (`data/crowd-curves.json`) and displays the **Estimated crowd** badge.
- **Simulate offline / network failure**: Triggers network failures in `MockClient` to demonstrate the quiet offline strip and localStorage-cached route/points resilience.
- **Reduced motion**: Disables animations immediately alongside `prefers-reduced-motion`.
- **Reset session**: Clears `localStorage` and returns to `/` for a clean pitch run.

### Seed-Data Placeholders
All demo content in `apps/web/src/data/seed.ts`, `apps/web/src/data/floorplan.ts`, and `apps/web/src/data/crowd-curves.json` is clearly commented as demo placeholder data (8 galleries across 3 floors, 14 primary artifacts plus side-alcove objects, 6 quests starting with Ramses II at the entrance, 4 fogged side areas representing the Four Caves, 4 gates with arrival details and EGP parking fees, 14 facilities, 6 timed programmes, and 4 pharaoh quiz archetypes) with bundled photography in `apps/web/public/images/` so the demo survives flaky venue wifi with zero broken images.

### Assumptions Made Where Spec Was Silent
1. **Default Mock Mode**: `NEXT_PUBLIC_USE_MOCK` defaults to `true` (every component calls only `lib/api.ts`, which implements the exact Section 10 `/api/*` contract against `localStorage` with 150–340ms simulated latency). Setting `NEXT_PUBLIC_USE_MOCK=false` switches cleanly to live `/api/*` fetches.
2. **Stop 1 Photo Validation**: In `/visit/quest/[id]`, photo quests provide both a one-tap shutter button and a native camera file picker, running a 1-second client-side checking state before awarding points and triggering the 10,000-point Offer Card on the home screen.
3. **Manual Plaque Demo Codes**: Artifact plaques map to 4-digit codes `1001`–`1012` (e.g., `1001` = Ramses II, `1004` = Tutankhamun's Mask), and `/visit/scan` also provides one-tap demo plaque chips beneath the manual input for dark auditorium pitches.
4. **3D Panorama Assets**: `/map/site/3d` dynamically imports `three` only when that route is opened (zero impact on initial bundle) and renders bundled photography onto an interactive drag-to-look sphere, with a one-tap and automatic WebGL-error fallback to three large editorial stills.
5. **Monorepo Integrity**: `apps/api` and `packages/shared` were left untouched per the instruction never to build a server, database, or auth. `apps/web` was upgraded in place from Vite to Next.js App Router so there are no parallel UI systems in the repository.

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

---

## Starting point (Frontend Audit)

Before implementing the "Your GEM, Your Way" specification, every existing frontend route, component, style file, and asset in `apps/web` (plus shared seed references in `packages/shared`) was audited:

| Existing file | Status | Assessment & decision |
|---|---|---|
| `apps/web/package.json` & `vite.config.ts` | Replaced | React 19 + Vite SPA stub without Tailwind or file-based routing. Replaced in-place with **Next.js (App Router) + TypeScript + Tailwind CSS** per Section 2 so there are never two parallel UI systems. |
| `apps/web/src/App.tsx` | Replaced | Single-file 5-tab shell (`previsit`, `onboarding`, `route`, `map`, `wrapped`) where Onboarding, Route, and Rewards were text-only placeholder cards. Replaced with full App Router screens across pre-visit, 3-screen onboarding, route reveal, during-visit map/quests, deferred profile hook, and post-visit Wrapped. |
| `apps/web/src/components/InteractiveGemMap.tsx` | Reimagined / Replaced | Usable domain insight: authentic GEM gallery names, the four official Caves (*Priestesses of Hathor*, *Valley of the Kings*, *Deir El-Medina*, *Underwater Cities*), and accessible clickable polygons. Conflicted with Sections 3 & 9 by using a dark radial-gradient thermal heatmap, pulsing red glows, emoji (`♿`, `✋`), and a single-floor layout without pan/zoom or list view. Replaced with a data-driven 3-floor SVG floorplan (`data/floorplan.ts`) supporting pan/zoom, bone/sand/lapis styling, route polyline, gold pins, fogged side areas, and a full accessible list view. |
| `apps/web/src/styles.css` | Replaced | Basic warm-limestone CSS custom properties (`#faf6ee`, `#142334`), but lacked the exact Section 3 palette (`bone`, `sand`, `limestone`, `lapis`, `faience`, `gold`, `granite`, `ochre`), the 8px grid, the Marcellus + Inter typography scale, and the three-theme token engine. Replaced with Tailwind CSS + semantic CSS variables for Limestone, Lapis, and Papyrus. |
| `apps/web/src/i18n.tsx` | Dropped | Bilingual EN/AR toggle with RTL switching. Dropped per Sections 1 & 2 ("English only for the demo; no Arabic or RTL build") and replaced with centralized `lib/strings.ts`. |
| `apps/web/src/api/client.ts` | Replaced | Called `/v1/*` endpoints with old schemas (group modes, 10–90 point scale). Replaced with `lib/api.ts` implementing the exact Section 10 `/api/*` contract plus `MockClient` (`NEXT_PUBLIC_USE_MOCK`, default `true`). |
| `apps/web/public/manifest.webmanifest` & `public/sw.js` | Kept & refined | Kept PWA manifest and offline service worker concept; updated theme colors (`#F4EDDD` / `#1C3C6E`) and offline caching for Next.js routes without any install prompt. |
| `packages/shared/src/seed/*` | Reused as reference | Rich GEM domain content (Ramses II, Grand Staircase, Tutankhamun, Four Caves, Khufu Solar Boat, gates, parking fees, programmes, facilities, pharaoh archetypes) adapted into `apps/web/src/data/seed.ts` and `data/crowd-curves.json` matching Section 10's types and Section 7's 10,000-point profile economy. `apps/api` and `packages/shared` are left untouched. |
