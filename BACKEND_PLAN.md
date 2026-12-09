# Backend Implementation Plan — 2-Developer Split

**Project:** Your GEM, Your Way (Hack Team 298 — GEM Hackathon 2026)  
**Backend Stack:** Node.js + Fastify + TypeScript (`apps/api`), sharing types & GEM seed data from `@gem/shared` (`packages/shared`).

> **Scope Updates Applied:**
> - **Ask AI** is removed entirely; mid-visit itinerary changes use deterministic constraint/heatmap replanning (`POST /v1/session/:id/route/replan`).
> - **CrowdCamera** provides ready-to-use **hardcoded indoor heatmaps** (`packages/shared/src/seed/crowdHeatmaps.json`) with preset switching (`normal_morning`, `tutankhamun_spike`, `afternoon_school_rush`) instead of connecting to a live CCTV pipeline.

---

## Ownership Overview (Zero Merge Conflicts)

| Role | Scope | Owned Vertical Slices | Suggested Branch |
| :--- | :--- | :--- | :--- |
| **Backend Dev A** | Lifecycle, Personalization & Post-Visit Economy | **V1** (Pre-Visit), **V2** (Onboarding & Groups), **V5** (Points, Vouchers, GEM Wrapped, Feedback) | `feat/backend-a-lifecycle` |
| **Backend Dev B** | During-Visit Spatial Core: Routing, Crowd Heatmaps, Quests & Utilities | **V3** (Scenic Route & Crowd Heatmaps), **V4** (Indoor Map Location, Fog-of-War, Quests, 8 Utilities) | `feat/backend-b-spatial` |

---

## Backend Dev A — Pre-Visit, Onboarding & Post-Visit Economy (V1 + V2 + V5)

### Owned Files
- **Store:** `apps/api/src/store/sessionStore.ts`
- **Routes:**
  - `apps/api/src/routes/previsit.ts`
  - `apps/api/src/routes/session.ts`
  - `apps/api/src/routes/rewards.ts`
- **Services:**
  - `apps/api/src/services/pharaohQuiz.ts`
  - `apps/api/src/services/pointsLedger.ts`
  - `apps/api/src/services/wrappedGenerator.ts`

### Owned Endpoints
- `GET /v1/previsit/bundle?date=YYYY-MM-DD&transport=taxi|uber|private_car|school_bus`
- `GET /v1/onboarding/config`
- `POST /v1/session`
- `GET /v1/session/:id`
- `PATCH /v1/session/:id/onboarding`
- `POST /v1/session/:id/programmes/:programmeId/toggle`
- `GET /v1/session/:id/wallet`
- `POST /v1/session/:id/redeem`
- `GET /v1/session/:id/wrapped`
- `POST /v1/session/:id/feedback`

### Task Checklist (In Order)
- [ ] **1. Session Persistence & Validation (~45 min)**
  - Add lightweight JSON-file snapshot persistence to `apps/api/src/store/sessionStore.ts` so server restarts during demo/dev don't wipe active sessions.
  - Add Fastify request-body validation on `POST /v1/session`, `PATCH /v1/session/:id/onboarding`, `POST /v1/session/:id/redeem`, and `POST /v1/session/:id/feedback`.
  - Verify 24h raw-location coordinate expiry logic (NFR-07).
- [ ] **2. Pre-Visit Bundle & Ticket Deep-Link (~45 min)**
  - Enhance `GET /v1/previsit/bundle` in `apps/api/src/routes/previsit.ts` to cleanly normalize ticket deep-link query params (`ticket_ref`, `date`, `transport`) and include live gallery crowd densities from the active heatmap.
- [ ] **3. Group Onboarding & Demo Presets (~60 min)**
  - Add collective group preference blending (`POST /v1/session/:id/group-votes`) in `apps/api/src/routes/session.ts` and `apps/api/src/services/pharaohQuiz.ts` for organized groups (schools, orphanages, clubs, sports teams, companies).
  - Add `GET /v1/demo/presets` returning two contrasting presets for live switching: *"Full-Day Family with Kids"* vs. *"2-Hour Solo Photographer"*.
- [ ] **4. Rewards Economy, GEM Wrapped & Tests (~60 min)**
  - Add `POST /v1/session/:id/vouchers/:code/mark-used` (simulates souvenir/café POS scan) and harden negative-point / double-spend checks in `apps/api/src/services/pointsLedger.ts`.
  - Ensure `GET /v1/session/:id/wrapped` generates rich story cards for both short (2-stop) and full visits, and add `POST /v1/demo/seed-wrapped-session` for the *"Preview Tomorrow's GEM Wrapped"* stage shortcut.
  - Write unit tests for Pharaoh quiz scoring, ledger idempotency, voucher redemption, and Arabic Wrapped localization.

---

## Backend Dev B — During-Visit Spatial Core: Routing, Heatmaps, Fog/Quests & Utilities (V3 + V4)

### Owned Files
- **Routes:**
  - `apps/api/src/routes/route.ts`
  - `apps/api/src/routes/crowd.ts`
  - `apps/api/src/routes/quests.ts`
  - `apps/api/src/routes/utilities.ts`
- **Adapters & Engines:**
  - `apps/api/src/adapters/crowdCameraAdapter.ts`
  - `apps/api/src/adapters/locationAdapter.ts`
  - `apps/api/src/engines/scenicRouteEngine.ts`
  - `apps/api/src/engines/amenityPathfinder.ts`
  - `apps/api/src/services/fogOfWar.ts`
- **Seed Data (Heatmap Tuning):**
  - `packages/shared/src/seed/crowdHeatmaps.json`

### Owned Endpoints
- `POST /v1/session/:id/route/generate`
- `GET /v1/session/:id/route`
- `POST /v1/session/:id/route/replan`
- `GET /v1/crowd/heatmap`
- `GET /v1/crowd/presets`
- `POST /v1/demo/heatmap-preset`
- `GET /v1/artifacts`
- `POST /v1/session/:id/location`
- `POST /v1/session/:id/checkin`
- `GET /v1/utilities`
- `GET /v1/session/:id/utilities/nearest?category=<category>`
- `GET /v1/demo/walk-trace`

### Task Checklist (In Order)
- [ ] **1. Scenic Route Engine & Graph Precision (~60 min)**
  - In `apps/api/src/engines/scenicRouteEngine.ts`, replace the fixed `walkMin = 3` placeholder with exact shortest-path walking times across the gallery graph (strictly filtering `step_free: true` edges when wheelchair/accessible mode is active — e.g. never picking the non-step-free `grand-staircase -> gallery-old-kingdom` edge).
  - Slot saved pre-visit programmes (`session.saved_programme_ids`) into the itinerary.
  - Preserve already-completed stops during `POST /v1/session/:id/route/replan` and enforce museum closing-time guardrails.
- [ ] **2. Hardcoded Crowd Heatmaps & Route Diff (~30 min)**
  - Align hotspot `(x, y, radius)` coordinates in `packages/shared/src/seed/crowdHeatmaps.json` with the frontend's final SVG floor plan.
  - Return a `reordered_galleries` diff in `POST /v1/demo/heatmap-preset` so the frontend can immediately display a *"Rerouted due to gallery crowd"* toast notification.
- [ ] **3. Fog-of-War, Quests & Walk Replay (~60 min)**
  - In `apps/api/src/routes/quests.ts` and `apps/api/src/services/fogOfWar.ts`:
    - Return contextual side-quest prompts whenever a foggy gallery (especially **The Four Caves**) unlocks.
    - Automatically mark the matching route stop as `completed` when a visitor checks into one of its featured artifacts.
    - Keep calling Dev A's exported `awardPointsIdempotent(...)` helper from `apps/api/src/services/pointsLedger.ts`.
- [ ] **4. 8-Category Utility Pathfinder & Routing Tests (~60 min)**
  - In `apps/api/src/engines/amenityPathfinder.ts` and `apps/api/src/routes/utilities.ts`:
    - Add floor-change instructions (e.g., *"Take Panoramic Lift to Floor 0"*) when a utility is on another floor.
    - Add `GET /v1/session/:id/utilities/all-nearest` returning distance & ETA for all 8 utility categories in one request for Utility Dock badges.
  - Add automated tests verifying zero stair edges in step-free mode, proper deferral of `tutankhamun-main` when `tutankhamun_spike` is active, and `< 100 ms` reroute latency.

---

## Cross-Dev Touchpoints (Keep Signatures Stable)

Coordinate before changing any of these shared interfaces:

1. **Shared Contracts:** `packages/shared/src/types.ts`
2. **Dev A → Dev B:**
   - `session.ts` calls `generateScenicRoute(session)` on onboarding completion.
   - `previsit.ts` calls `crowdCameraAdapter.getAllLiveDensities()`.
3. **Dev B → Dev A:**
   - `quests.ts` calls `awardPointsIdempotent(...)` and `getPointsSummary(...)` from `apps/api/src/services/pointsLedger.ts`.

---

## Sprint Integration Checkpoints

- **Before coding:** Commit & push foundation skeleton to `main`; branch off `feat/backend-a-lifecycle` and `feat/backend-b-spatial`.
- **Gate 1 (Wed 22:00 EET):** Merge both backend branches to `main`, run `npm run build && npm run test:api`, and deploy staging API + PWA for phone testing.
- **Gate 2 (Thu 01:30 EET):** End-to-end walkthrough of the full 3-minute live demo flow (Pre-Visit → Onboarding → Scenic Route → Heatmap Spike Reroute → Ramses Quest & Four Caves Fog Unlock → Utility Dock → Voucher & GEM Wrapped).
