# Backend Implementation Plan — 2-Developer Split

**Project:** Your GEM, Your Way (Hack Team 298 — GEM Hackathon 2026)  
**Backend Stack:** Node.js + Fastify + TypeScript (`apps/api`), sharing types & GEM seed data from `@gem/shared` (`packages/shared`).

> **Scope Updates Applied:**
> - **Ask AI** is removed entirely; mid-visit itinerary changes use deterministic constraint/heatmap replanning (`POST /v1/session/:id/route/replan`).
> - **CrowdCamera** provides ready-to-use **hardcoded indoor heatmaps** (`packages/shared/src/seed/crowdHeatmaps.json`) with preset switching (`normal_morning`, `tutankhamun_spike`, `afternoon_school_rush`) instead of connecting to a live CCTV pipeline.

---

## Ownership Overview (Zero Merge Conflicts)

| Role | Scope | Owned Vertical Slices | Status | Documentation |
| :--- | :--- | :--- | :--- | :--- |
| **Backend Dev A** | Lifecycle, Personalization & Post-Visit Economy | **V1** (Pre-Visit), **V2** (Onboarding & Groups), **V5** (Points, Vouchers, GEM Wrapped, Feedback) | **Implemented & Verified** | [DEV_A_IMPLEMENTATION.md](./DEV_A_IMPLEMENTATION.md) |
| **Backend Dev B** | During-Visit Spatial Core: Routing, Crowd Heatmaps, Quests & Utilities | **V3** (Scenic Route & Crowd Heatmaps), **V4** (Indoor Map Location, Fog-of-War, Quests, 8 Utilities) | **Implemented & Verified** | [DEV_B_IMPLEMENTATION.md](./DEV_B_IMPLEMENTATION.md) |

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
- `GET /v1/previsit/bundle?ticket_ref=...&date=YYYY-MM-DD&transport=taxi|uber|private_car|school_bus`
- `GET /v1/onboarding/config`
- `GET /v1/demo/presets`
- `POST /v1/session`
- `GET /v1/session/:id`
- `PATCH /v1/session/:id/onboarding`
- `POST /v1/session/:id/group-votes`
- `POST /v1/session/:id/programmes/:programmeId/toggle`
- `GET /v1/session/:id/wallet`
- `POST /v1/session/:id/redeem`
- `POST /v1/session/:id/vouchers/:code/mark-used`
- `GET /v1/session/:id/wrapped`
- `POST /v1/session/:id/feedback`
- `POST /v1/demo/seed-wrapped-session`

### Task Checklist (Completed)
- [x] **1. Session Persistence & Validation**
  - Added atomic JSON-file snapshot persistence to `apps/api/src/store/sessionStore.ts` so server restarts during demo/dev don't wipe active sessions.
  - Added Fastify request-body validation schemas on `POST /v1/session`, `PATCH /v1/session/:id/onboarding`, `POST /v1/session/:id/group-votes`, `POST /v1/session/:id/redeem`, `POST /v1/session/:id/feedback`, and `POST /v1/demo/seed-wrapped-session`.
  - Verified 24h raw-location coordinate expiry logic (NFR-07) while preserving aggregated Wrapped metrics.
- [x] **2. Pre-Visit Bundle & Ticket Deep-Link**
  - Enhanced `GET /v1/previsit/bundle` in `apps/api/src/routes/previsit.ts` to cleanly normalize ticket deep-link query params (`ticket_ref`, `date`, `transport` aliases) and include live gallery crowd densities from the active heatmap for the interactive map's heat-signature toggle.
- [x] **3. Group Onboarding & Demo Presets**
  - Added collective group preference blending (`POST /v1/session/:id/group-votes`) in `apps/api/src/routes/session.ts` and `apps/api/src/services/pharaohQuiz.ts` for organized groups (schools, orphanages, clubs, sports teams, companies).
  - Added `GET /v1/demo/presets` returning two contrasting presets for live switching: *"Full-Day Family with Kids"* vs. *"2-Hour Solo Photographer"*.
- [x] **4. Rewards Economy, GEM Wrapped & Tests**
  - Added `POST /v1/session/:id/vouchers/:code/mark-used` (simulates souvenir/café POS scan) and hardened negative-point / double-spend checks in `apps/api/src/services/pointsLedger.ts`.
  - Localized `GET /v1/session/:id/wrapped` story cards for English & Arabic across short (2-stop) and full visits, and added `POST /v1/demo/seed-wrapped-session` for the *"Preview Tomorrow's GEM Wrapped"* stage shortcut.
  - Added `apps/api/src/test/devA.lifecycle.test.ts` covering persistence, NFR-07 expiry, schema validation, deep-link normalization, Pharaoh quiz scoring, group vote blending, ledger idempotency/double-spend, voucher mark-used, and Arabic Wrapped localization.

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
  - `apps/api/src/engines/graphPathfinder.ts`
  - `apps/api/src/engines/scenicRouteEngine.ts`
  - `apps/api/src/engines/amenityPathfinder.ts`
  - `apps/api/src/services/fogOfWar.ts`
- **Seed Data (Heatmap Tuning):**
  - `packages/shared/src/seed/crowdHeatmaps.json`
- **Tests:**
  - `apps/api/src/test/devB.spatial.test.ts`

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
- `GET /v1/session/:id/utilities/all-nearest`
- `GET /v1/demo/walk-trace`

### Task Checklist (Completed)
- [x] **1. Scenic Route Engine & Graph Precision**
  - Replaced fixed `walkMin = 3` placeholder with exact Dijkstra shortest-path walking minutes & distance (`graphPathfinder.ts`) strictly filtering `step_free: true` edges in accessible mode.
  - Slotted saved pre-visit programmes (`session.saved_programme_ids`) into host galleries.
  - Preserved already-completed stops during mid-visit `POST /v1/session/:id/route/replan` and enforced GEM closing-time guardrails (21:00 EET).
- [x] **2. Hardcoded Crowd Heatmaps & Route Diff**
  - Expanded hotspot `(x, y, radius, intensity)` coordinates across all 3 hardcoded presets in `packages/shared/src/seed/crowdHeatmaps.json`.
  - Returned structured `route_diff` (`reordered_galleries`, `deferred_galleries`, `promoted_galleries`, `toast_message`) on `POST /v1/demo/heatmap-preset` and `POST /v1/session/:id/route/replan`.
- [x] **3. Fog-of-War, Quests & Walk Replay**
  - Surfaced contextual `unlocked_side_quests` whenever foggy galleries (such as **The Four Caves**) unlock in `POST /v1/session/:id/location`.
  - Added automatic route-stop progression (`completed_route_gallery_id`, `next_active_gallery_id`) on Ramses II / artifact / quiz check-ins in `POST /v1/session/:id/checkin`, plus explicit `fog_clear` check-in support.
  - Preserved Dev A's `awardPointsIdempotent(...)` ledger integration cleanly.
- [x] **4. 8-Category Utility Pathfinder & Routing Tests**
  - Added bilingual floor-transition instructions (`floor_transitions`, `directions`) in `amenityPathfinder.ts`.
  - Added `GET /v1/session/:id/utilities/all-nearest` returning live distance/ETA badges for all utility categories in one call.
  - Added `apps/api/src/test/devB.spatial.test.ts` verifying step-free Dijkstra avoidance, heatmap deferral, saved programme slotting, closing-time guard, Four Caves fog side quests, floor-transition utility directions, and a 50-scenario reroute benchmark (`p95 < 100 ms`).

---

## Cross-Dev Touchpoints (Keep Signatures Stable)

1. **Shared Contracts:** `packages/shared/src/types.ts`
2. **Dev A → Dev B:**
   - `session.ts` calls `generateScenicRoute(session)` on onboarding completion and group vote blending.
   - `previsit.ts` calls `crowdCameraAdapter.getAllLiveDensities()` to supply live crowd levels for the interactive map heat-signature toggle.
3. **Dev B → Dev A:**
   - `quests.ts` calls `awardPointsIdempotent(...)` and `getPointsSummary(...)` from `apps/api/src/services/pointsLedger.ts`.

---

## Sprint Integration Checkpoints

- **Before coding:** Foundation skeleton on `main`; Dev A works on `feat/backend-a-lifecycle`, Dev B on `feat/backend-b-spatial`.
- **Gate 1 (Wed 22:00 EET):** Merge both backend branches to `main`, run `npm run build && npm run test:api`, and deploy staging API + PWA for phone testing.
- **Gate 2 (Thu 01:30 EET):** End-to-end walkthrough of the full 3-minute live demo flow (Pre-Visit → Onboarding → Scenic Route → Heatmap Spike Reroute → Ramses Quest & Four Caves Fog Unlock → Utility Dock → Voucher & GEM Wrapped).
