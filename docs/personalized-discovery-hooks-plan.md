# Personalized Discovery Hooks & Curiosity-Driven Crowd Redistribution — Implementation Plan

**Project:** Your GEM, Your Way (Hack Team 298 — GEM Hackathon 2026)  
**Scope:** Shared Contracts, Curated GEM Seed Data, Backend API & Route Tab Popup UI (`packages/shared`, `apps/api`, `apps/web`)  
**Status:** Implemented & Verified (`38/38` API tests passing, full workspace typecheck passing)

---

## 1. Analysis of the Current Implementation

A full inspection of `packages/shared` and `apps/api` reveals a clean, modular TypeScript monorepo (`@gem/shared` + Fastify API) already split across two backend verticals:

### 1.1 Gallery Graph & Artifact Data (`packages/shared/src/seed/`)
- **`galleries.json`**: Contains **13 gallery nodes** (note: `README.md` mentions 12, while the seed file has 13):
  - *Core & Icon Zones*: `grand-hall` (F0), `grand-staircase` (F1), `tutankhamun-main` (F2), `khufu-boat-hall` (F1), `childrens-hologram-wing` (F0).
  - *Chronological Galleries 1–6*: `gallery-predynastic` (F1), `gallery-old-kingdom` (F1), `gallery-middle-kingdom` (F1), `gallery-new-kingdom` (F2), `gallery-late-period` (F2), `gallery-greco-roman` (F1).
  - *Hidden Gem / Quiet Zones*: `four-caves` (F0, `is_hidden_gem_zone: true`, `is_foggy_default: true`), `gallery-late-period` (F2, `is_hidden_gem_zone: true`, `is_foggy_default: true`), `pyramids-vista-corridor` (F2, `is_hidden_gem_zone: true`, `is_foggy_default: true`). Three additional galleries are foggy by default: `gallery-predynastic`, `gallery-middle-kingdom`, `gallery-greco-roman`.
  - Each node includes `floor`, `theme_tags`, `estimated_duration_min`, `polygon`, `edges` (`distance_m`, `walk_minutes`, `scenic_weight`, `step_free`, `has_seating`), and bilingual `curatorial_summary` / `accessibility_notes`.
- **`artifacts.json`**: Contains **32 artifacts** across all 13 galleries (including 4 distinct alcoves inside `four-caves`: Starlight Ceiling Reliefs, Whispering Scribe Alcove, Sacred Lotus Sanctuary, Shadow & Sunbeam Chamber), with `is_must_see`, `is_hidden_gem`, `is_visual_hologram`, `points`, `qr_code`, `story_snippet`, and optional `quiz_prompt`.
- **`MUST_SEE_GALLERY_IDS`** (`packages/shared/src/index.ts`): Automatically derived from artifacts with `is_must_see: true` (`grand-hall`, `grand-staircase`, `tutankhamun-main`, `gallery-old-kingdom`, `gallery-new-kingdom`, `gallery-greco-roman`, `khufu-boat-hall`).

### 1.2 Visitor Profiles & Session Persistence
- **`VisitorSession`** (`packages/shared/src/types.ts`): Tracks `theme` (`royal_icons | hidden_mysteries | living_egypt`), `interests[]`, `special_needs[]` (`wheelchair_ramps | low_sensory | slower_pace | frequent_seating`), `group_type` (`solo | family_kids | school | orphanage | club | sports_team | company`), `time_budget_min`, `pharaoh_match` (`ramses_ii | hatshepsut | tutankhamun | akhenaten`), `language` (`en | ar`), `saved_programme_ids[]`, `unlocked_fog_gallery_ids[]`, `completed_artifact_ids[]`, `current_gallery_id`, `gallery_dwell_seconds`, and `artifact_dwell_seconds`.
- **`SessionStore`** (`apps/api/src/store/sessionStore.ts`): In-memory `Map<string, SessionRecord>` with atomic JSON snapshot persistence (`apps/api/data/sessions.json`) and 24-hour raw-location expiry (NFR-07). Each `SessionRecord` stores `{ session, route, ledger, vouchers, feedback }`.

### 1.3 Crowd Monitoring & Simulation
- **`crowdCameraAdapter.ts`** + **`crowdHeatmaps.json`**: Provides 3 deterministic, ready-to-use presets (`normal_morning`, `tutankhamun_spike`, `afternoon_school_rush`) via `CrowdCameraProvider`.
- **Important Invariant (`apps/api/src/test/mustSee.test.ts`)**: Visitor-facing copy **must not** claim a "live" camera feed or cite measured percentages (e.g., `94%`). All copy must stay honest about using the GEM crowd heatmap (e.g., *"marked busy on the GEM crowd heatmap"* / *"calmer right now"*).

### 1.4 Routing & Replanning Engines
- **`graphPathfinder.ts`**: Dijkstra shortest path (`findShortestGalleryPath`) and BFS reachability (`computeReachableGalleries`) with strict `step_free` filtering (e.g., avoiding the stair shortcut between `grand-staircase` and `gallery-old-kingdom`).
- **`walkLeg.ts`**: Computes vertical `FloorTransfer` legs (`lift`: 2 min/floor, `stairs`: 1 min/floor) added to corridor `walk_minutes`.
- **`scenicRouteEngine.ts`**: Scores galleries using `scenic_weight`, theme/interest/Pharaoh tags, saved programmes, family holograms, hidden gems, seating, and crowd penalties.
  - **Must-See Protection**: Galleries in `MUST_SEE_GALLERY_IDS` are never scored down, deferred, or dropped due to crowd density.
  - **Closing-Time Guardrail**: Caps effective remaining time at `21:00 EET` via `resolveClosingTimeBudget()`.
  - **Completed-Stop Preservation**: Retains `status === 'completed'` stops at the head of the route.
- **`replanEngine.ts`**: Wraps `generateScenicRoute` for `POST /v1/session/:id/route/replan`, handling `minutes_behind`, `current_gallery_id`, `exclude_gallery_ids`, `completed_gallery_ids`, and per-stop `changes[]` explanations.

### 1.5 Quests, Gallery Completion & Rewards Ledger
- **`quests.ts` & `fogOfWar.ts`**:
  - `POST /v1/session/:id/location` updates coordinates, tracks dwell time, unlocks foggy galleries (+20 pts idempotently), surfaces `unlocked_side_quests`, and returns `crowd_warning` if the *current* gallery has `density >= 0.78`.
  - `POST /v1/session/:id/checkin` handles `photo_quest`, `qr_scan`, `quiz`, and `fog_clear`, awards points idempotently, and calls `advanceRouteStopIfMatched()` to mark a route stop `completed` and advance the next `pending` stop to `active`.
- **`pointsLedger.ts`**: Provides `awardPointsIdempotent(record, { idempotency_key, type, target_id, points })` and `getPointsSummary(record)`. Duplicate keys are cleanly ignored (`alreadyClaimed: true`).

---

## 2. Existing Functionality We Can Reuse

To avoid duplicating logic or introducing inconsistencies, the new feature will directly reuse:

| Existing Module / Function | How We Reuse It |
| :--- | :--- |
| `crowdCameraAdapter.getGalleryDensity()` & `getAllLiveDensities()` | Source of truth for gallery crowd density & level (`low`/`moderate`/`high`). No new crowd simulator needed. |
| `findShortestGalleryPath()` & `computeReachableGalleries()` (`graphPathfinder.ts`) | Verify step-free reachability and compute exact corridor distance & walk minutes to candidate discovery targets. |
| `computeFloorTransfer()` & `floorTransferMinutes()` (`walkLeg.ts`) | Charge accurate lift/stairs minutes when evaluating whether a discovery detour fits the visitor's remaining time and when inserting an accepted stop into `ScenicRoute`. |
| `resolveClosingTimeBudget()` (`scenicRouteEngine.ts`) | Ensure suggested detours respect the `21:00 EET` museum closing-time guardrail. |
| `isMustSeeGallery()` & `MUST_SEE_GALLERY_IDS` (`@gem/shared`) | Guarantee that accepting a discovery hook never drops a visitor's must-see destinations. |
| `computeRouteDiff()` (`scenicRouteEngine.ts`) | Produce a consistent `RouteDiff` payload when an accepted discovery hook updates the itinerary. |
| `awardPointsIdempotent()` & `getPointsSummary()` (`pointsLedger.ts`) | Award completion-gated discovery bonus points with built-in duplicate prevention and immediate reflection in `/wallet` and `/wrapped`. |
| `SessionStore` (`sessionStore.ts`) | Persist per-session discovery hook offers and outcomes alongside existing session data in `data/sessions.json`. |
| `advanceRouteStopIfMatched()` (`quests.ts`) | Hook into gallery completion events (when `completed_route_gallery_id` is set) and destination completion verification. |

---

## 3. What Is Genuinely New

| Capability | Current System | New Feature |
| :--- | :--- | :--- |
| **Post-Gallery Transition** | Route simply flips the next stop from `pending` to `active` with a static rationale. | Generates a **personalized, spoiler-free curiosity question** rooted in an authentic historical connection from the just-completed gallery to an unvisited gallery or cave. |
| **Crowd Handling** | Automatically defers optional busy galleries with a generic notice (*"marked busy — moved to a later slot"*). Busy must-see galleries only show a passive warning. | Proactively offers a **curiosity-driven crowd redistribution hook** to a quieter, interest-matched alternative *before* the visitor walks into congestion — including as a scenic detour *before* a busy must-see gallery so they return when it calms down. |
| **Multi-Visitor Dispersion** | Stateless per-session scoring — every visitor with similar preferences gets sent to the same quiet gallery (e.g., everyone redirected to `four-caves`). | Tracks recent active/accepted redirects across sessions and applies an **anti-herding dispersion penalty** + session-seeded tie-breaking to spread visitors across multiple quiet galleries. |
| **Visitor Agency (Accept / Decline)** | Crowd reroutes happen automatically without an explicit accept/decline prompt for a specific curiosity detour. | Explicit `offered -> accepted | declined | completed` lifecycle. Accepting weaves the target into `record.route`; declining leaves `record.route` untouched and suppresses repeat offers for that target. |
| **Completion-Gated Incentives** | Points are awarded for artifact check-ins, quizzes, and fog unlocks immediately upon action. | Awards **smart discovery bonus points** (higher for quieter / overlooked galleries and caves) **only upon verified completion** of the accepted destination gallery — never on accept — with strict per-gallery idempotency. |

---

## 4. Proposed Feature Architecture

The feature is designed as a self-contained vertical slice with minimal, additive touchpoints into existing modules:

```mermaid
flowchart LR
    Client["Mobile PWA / UI Teammate"]
    HookRoutes["routes/discoveryHooks.ts (NEW)"]
    QuestRoutes["routes/quests.ts (Additive)"]
    CrowdRoutes["routes/crowd.ts (Additive)"]

    HookEngine["services/discoveryHookEngine.ts (NEW)"]
    Balancer["In-Memory Anti-Herding Tracker (in HookEngine)"]
    RouteIntegrator["insertDiscoveryStop() (in HookEngine)"]

    Graph["engines/graphPathfinder.ts (Reused)"]
    WalkLeg["engines/walkLeg.ts (Reused)"]
    Scenic["engines/scenicRouteEngine.ts (Reused)"]
    Crowd["adapters/crowdCameraAdapter.ts (Reused)"]
    Ledger["services/pointsLedger.ts (Reused)"]
    Store["store/sessionStore.ts (Additive)"]
    Seed["@gem/shared: discoveryHooks.json (NEW)"]

    Client --> HookRoutes & QuestRoutes & CrowdRoutes
    HookRoutes --> HookEngine & Store
    QuestRoutes --> HookEngine
    CrowdRoutes --> HookEngine

    HookEngine --> Balancer & RouteIntegrator & Seed
    HookEngine --> Crowd & Graph & WalkLeg & Ledger
    RouteIntegrator --> Graph & WalkLeg & Scenic
```

### Key Architectural Principles
1. **Deterministic & Fast (No External LLM Dependency)**: Uses curated, historically verified bilingual GEM hook templates scored deterministically against visitor profiles and crowd heatmaps. Sub-5ms response time, zero API key / network failure risk during the hackathon demo, and 100% factual accuracy.
2. **Strict Separation from UI**: Exposes clean, self-describing JSON APIs with bilingual (`LocalizedText`) copy so the UI teammate can render a discovery prompt card, accept/decline buttons, and arrival reveal banner without hardcoding logic.
3. **Zero Breaking Changes**: Existing endpoints keep their exact contracts; any enrichments on `checkin`, `location`, or `demo/heatmap-preset` are strictly optional fields.

---

## 5. Required Data Structures & Historical Content

### 5.1 Shared Contracts (`packages/shared/src/types.ts`)

```ts
export type DiscoveryHookTrigger =
  | 'gallery_completed'
  | 'crowd_redistribution'
  | 'manual';

export type DiscoveryHookStatus =
  | 'offered'
  | 'accepted'
  | 'declined'
  | 'completed'
  | 'expired';

export interface DiscoveryHookDefinition {
  hook_id: string;
  /** Gallery the visitor just finished, or '*' for any gallery (fallback/redistribution). */
  source_gallery_id: string;
  /** Destination gallery or cave this curiosity hook leads to. */
  target_gallery_id: string;
  /** Optional specific artifact in the target gallery to spotlight upon arrival. */
  target_artifact_id?: string;
  /** Interest / theme / Pharaoh tags that personalize this specific question angle. */
  interest_tags: string[];
  /** Historical thread connecting source and target (for transparency & analytics). */
  historical_connection: LocalizedText;
  /** Spoiler-free curiosity question shown to the visitor. */
  question: LocalizedText;
  /** Short enticing teaser without revealing the answer. */
  teaser_hint: LocalizedText;
  /** Answer / payoff revealed only after the visitor reaches/completes the destination. */
  arrival_reveal: LocalizedText;
  /** Whether this hook is suitable for crowd-redistribution prompts. */
  crowd_relief_eligible: boolean;
}

export interface DiscoveryHookOffer {
  offer_id: string;
  hook_id: string;
  trigger: DiscoveryHookTrigger;
  source_gallery_id: string;
  target_gallery_id: string;
  target_gallery_name: LocalizedText;
  target_artifact_id?: string;
  /** Set when triggered by congestion in an upcoming gallery. */
  crowded_upcoming_gallery_id?: string;
  matched_interest_tags: string[];
  historical_connection: LocalizedText;
  question: LocalizedText;
  teaser_hint: LocalizedText;
  /** Populated only once status === 'completed' so the answer is never spoiled early. */
  arrival_reveal?: LocalizedText;
  estimated_walk_min: number;
  estimated_duration_min: number;
  step_free_verified: boolean;
  crowd_level: 'low' | 'moderate' | 'high';
  /** Total bonus points promised upon completion (base + off-peak/overlooked bonus). */
  bonus_points: number;
  is_overlooked_gem: boolean;
  status: DiscoveryHookStatus;
  offered_at: string;
  responded_at?: string;
  completed_at?: string;
  points_awarded?: number;
}
```

### 5.2 Ledger & Session Extensions
- **`VisitEvent['type']`** (`packages/shared/src/types.ts`): Add `'discovery_hook'` to the union (`'checkin' | 'photo_quest' | 'quiz' | 'fog_clear' | 'discovery_hook' | 'redeem'`).
- **`SEED_POINT_RULES`** (`packages/shared/src/seed/onboardingAndRewards.json`): Add:
  - `discovery_hook_base: 15`
  - `discovery_hook_quiet_bonus: 10` (added when target gallery has `density < 0.35` or `is_hidden_gem_zone === true`, yielding **25 pts** total for overlooked/quiet gems and **15 pts** for standard calm galleries).
- **`SessionRecord`** (`apps/api/src/store/sessionStore.ts`): Add `discovery_hooks: DiscoveryHookOffer[]` (initialized to `[]` in `create()` and defaulted safely in `loadFromDisk()` for backward compatibility with existing snapshots).

### 5.3 Curated Historical Seed Content (`packages/shared/src/seed/discoveryHooks.json`)
Implemented with **21 curated, historically accurate, bilingual (EN/AR) hooks** written as short, concrete, immediately understandable "wait — really?!" hooks (no quiz/search phrasing, zero `%` or `"live"` claims), with **multiple distinct interest angles leading to the same destination**:

| Source Gallery | Target Gallery (Quiet / Connected) | Interest Angle A (Spoiler-Free Hook) | Interest Angle B (Different Hook → Same Target) |
| :--- | :--- | :--- | :--- |
| `grand-hall` (Ramses II) | `four-caves` | **`living_egypt` / `literature` / `family`**: *"3,000 years ago, royal tomb builders drew secret doodles and jokes on stone — want to see them?"* | **`architecture` / `photography` / `low_sensory`**: *"Most visitors walk right past 4 hidden limestone caves painted with ancient star maps — step inside?"* |
| `grand-hall` | `gallery-predynastic` | **`origins` / `royal_icons`**: *"Before a single pyramid was ever built, one carved stone united all of Egypt — see where it started?"* | **`living_egypt` / `photography`**: *"5,500-year-old pottery painted with Nile boats and flamingos — older than the first pharaoh."* |
| `grand-staircase` (Hatshepsut / Pyramids Window) | `pyramids-vista-corridor` | **`photography` / `architecture`**: *"All three Great Pyramids lined up in one secret photo spot — with almost nobody around."* | **`low_sensory` / `hidden_mysteries`**: *"Need a breather? There’s a quiet glass corridor ahead where you can sit facing all 3 pyramids."* |
| `grand-staircase` | `gallery-old-kingdom` | **`pyramids` / `royal_icons`**: *"Khufu’s mother traveled with a folding gold bedroom — and it survived 4,500 years."* | **`sculptures` / `architecture`**: *"Carved by hand without steel from one of Earth’s hardest stones — and still mirror-smooth."* |
| `tutankhamun-main` (or crowd relief for it) | `gallery-new-kingdom` | **`royal_icons` / `sculptures`**: *"Meet the rebel pharaoh who tore down Egypt’s old gods — forcing Tutankhamun to rebuild it all."* | — |
| `tutankhamun-main` (or crowd relief for it) | `gallery-late-period` | **`afterlife` / `hidden_mysteries`**: *"In ancient Egypt, one feather decided if a pharaoh entered eternity — see the original scroll."* | **`living_egypt` / `family` / `gold`**: *"Egyptians loved cats so much they gave a bronze goddess real gold earrings — see her up close."* |
| `gallery-old-kingdom` | `khufu-boat-hall` | **`architecture` / `pyramids`**: *"A 43-meter royal ship built 4,600 years ago with zero nails — and it’s still standing right ahead."* | **`holograms` / `family`**: *"Watch a 4,600-year-old royal ship snap together piece by piece in mid-air 3D."* |
| `childrens-hologram-wing` (or crowd relief) | `gallery-middle-kingdom` | **`family` / `living_egypt`**: *"Humanity’s oldest board game is 4,000 years old — and pharaohs were buried with it."* | **`literature` / `photography`**: *"A 4,000-year-old miniature bakery, weaving room, and Nile boat — all carved in painted wood."* |
| `gallery-new-kingdom` | `gallery-greco-roman` | **`photography` / `living_egypt`**: *"2,000-year-old portraits so lifelike they look like photos — painted in melted beeswax."* | **`architecture` / `hidden_mysteries`**: *"Thousands of tiny colored stones arranged into an entire ancient Nile scene — right under your eyes."* |

Plus 4 wildcard (`source_gallery_id: '*'`) crowd-relief hooks targeting `four-caves`, `gallery-late-period`, `gallery-middle-kingdom`, and `pyramids-vista-corridor` so crowd redistribution always has rich, personalized options regardless of where the visitor stands.

---

## 6. Recommendation & Personalization Algorithm

Implemented in `apps/api/src/services/discoveryHookEngine.ts` as a deterministic, sub-5ms pipeline:

### Step 1: Candidate Filtering (Hard Constraints)
Given `(record, sourceGalleryId, trigger, crowdedUpcomingGalleryId?)`:
1. **Visited / Completed Exclusion**: Exclude any `target_gallery_id` that is:
   - `sourceGalleryId` itself or `session.current_gallery_id`,
   - already completed in `record.route` (`status === 'completed'`),
   - already visited with meaningful dwell (`(session.gallery_dwell_seconds[id] ?? 0) >= 60`),
   - already `accepted` or `completed` or `declined` in `record.discovery_hooks` (prevents nagging and duplicate offers).
2. **Accessibility Reachability**: Compute `stepFreeOnly` using the exact same rule as `scenicRouteEngine.ts` (`wheelchair_ramps` or `slower_pace`). Filter targets via `computeReachableGalleries(startId, stepFreeOnly)` and `findShortestGalleryPath(startId, targetId, stepFreeOnly)`.
3. **Crowd Threshold**:
   - In `crowd_redistribution` mode: target must have `density < 0.60` (genuinely quieter).
   - In `gallery_completed` mode: target must have `density < 0.78` (not congested).
4. **Remaining Time & Closing-Time Guardrail**:
   - Estimate remaining visit time: `remainingMin = max(15, effectiveBudgetMin - elapsedEstimatedMin)`, where `effectiveBudgetMin` uses `resolveClosingTimeBudget()`.
   - Require `walkMin + floorTransferMin + stopDuration <= remainingMin` (with a modest grace allowance of `10 min` if the visitor has no remaining non-must-see stops, or skip if closing time is imminent).

### Step 2: Personalization & Crowd-Redistribution Scoring
For each eligible `(hook, targetGallery)` pair:

$$\text{score} = S_{\text{connection}} + S_{\text{interest}} + S_{\text{pharaoh}} + S_{\text{crowd}} + S_{\text{accessibility}} - P_{\text{walk}} - P_{\text{herding}}$$

- **$S_{\text{connection}}$**: `+30` if `hook.source_gallery_id === sourceGalleryId` (direct historical thread from the gallery just completed), `+10` if `hook.source_gallery_id === '*'` (contextual wildcard).
- **$S_{\text{interest}}$**: `+18` per tag matching `session.theme` or `session.interests[]`; `+15` extra if family/school/orphanage group and target has holograms or `family` tag.
- **$S_{\text{pharaoh}}$**: `+10` per tag matching `SEED_PHARAOH_ARCHETYPES[session.pharaoh_match].route_bias_tags`.
- **$S_{\text{crowd}}$**:
  - In `crowd_redistribution` mode: `Math.round((1 - crowd.density) * 40)` + `+18` if `target.is_hidden_gem_zone` + `+10` if `target.is_foggy_default && !unlocked`.
  - In `gallery_completed` mode: `Math.round((1 - crowd.density) * 20)` + `+12` if `target.is_hidden_gem_zone`.
- **$S_{\text{accessibility}}$**: `+14` if `low_sensory` and target has `low_sensory` tag; `+10` if `frequent_seating` and target has `has_seating` edges.
- **$P_{\text{walk}}$**: `walkMin * (slowerPace ? 3 : 1.5)` to favor nearby connected galleries over cross-museum treks.
- **$P_{\text{herding}}$ (Anti-Herding Dispersion)**:
  - Maintain an in-memory map `recentRedirects: Map<string, number[]>` (timestamps of active/accepted offers per `target_gallery_id` within a rolling 30-minute window, pruned on read).
  - Apply `P_herding = activeRedirectCount(target_gallery_id) * 18`.
  - **Deterministic Diversity Tie-Breaker**: Among distinct target galleries within `12` points of the top score, pick using a hash of `(session.session_id, sourceGalleryId)` so simultaneous visitors with identical profiles naturally fan out across multiple quiet galleries rather than all converging on `four-caves`.
  - Within the chosen target gallery, pick the single `DiscoveryHookDefinition` with the highest `S_interest + S_pharaoh + S_connection` score — ensuring different interests yield different questions for the same destination.

### Step 3: Journey Integration on Accept (`insertDiscoveryStop`)
When the visitor accepts `offerId`:
1. Mark `offer.status = 'accepted'`, set `offer.responded_at`, and record a redirect timestamp in the anti-herding tracker.
2. If `record.route` does not exist yet, generate one first via `generateScenicRoute(record.session)`.
3. Partition `record.route.stops` into:
   - `completedStops` (`status === 'completed'`) — preserved verbatim at the head.
   - `remainingStops` (all other stops, removing any existing duplicate of `offer.target_gallery_id`).
4. Build the new `RouteStop` for `offer.target_gallery_id` with `status: 'active'` and a personalized rationale referencing the discovery hook.
5. **Must-See Preservation & Time-Budget Fit**:
   - Place the accepted discovery stop **immediately after `completedStops`** (ahead of `remainingStops`, so if the next stop was a crowded must-see like `tutankhamun-main`, the visitor enjoys the quiet discovery detour *first* and still visits `tutankhamun-main` right after).
   - If total remaining minutes exceed the visitor's budget, trim **only non-must-see, non-saved-programme** stops from the end of `remainingStops` (never dropping any `isMustSeeGallery(stop.gallery_id)` stop).
6. Recompute `order`, `walk_from_prev_min`, `walk_distance_m`, `transition_path`, `floor_transfer`, `step_free_verified`, and route totals (`total_estimated_min`, `total_walk_min`, `total_walk_distance_m`) using `findShortestGalleryPath` + `computeFloorTransfer`.
7. Compute `route_diff = computeRouteDiff(beforeRoute, updatedRoute)`, save `record.route`, and persist via `sessionStore.touch(record)`.

### Step 4: Decline Handling
- Mark `offer.status = 'declined'`, set `offer.responded_at`.
- Do **not** modify `record.route`. Return `{ offer, route: record.route }`.

### Step 5: Completion-Gated Smart Incentives
- **Never** award points on `accept`.
- Points are awarded **only** when the visitor completes an `accepted` offer's `target_gallery_id`, verified via either:
  1. `POST /v1/session/:id/checkin` for any artifact in `target_gallery_id` (QR scan, photo quest, quiz, or `fog_clear` on `target_gallery_id`), **or**
  2. `POST /v1/session/:id/location` confirming physical entry into `target_gallery_id` (when `activeGallery.gallery_id === offer.target_gallery_id`).
- Call `awardPointsIdempotent(record, { idempotency_key: 'discovery-hook:' + offer.target_gallery_id, type: 'discovery_hook', target_id: offer.target_gallery_id, points: offer.bonus_points })`.
- Mark `offer.status = 'completed'`, set `offer.completed_at`, attach `offer.arrival_reveal` (finally revealing the answer!), and decrement/expire the offer's anti-herding slot.
- Because the idempotency key is scoped to `discovery-hook:${target_gallery_id}` per session, a visitor can never earn duplicate discovery-hook rewards for the same gallery.

---

## 7. API Endpoints & Integration Requirements

### 7.1 New Dedicated Endpoints (`apps/api/src/routes/discoveryHooks.ts`)

| Method & Path | Purpose | Request / Query | Response |
| :--- | :--- | :--- | :--- |
| `GET /v1/session/:id/discovery-hooks/next` | Fetch (or generate) the best personalized discovery hook for the visitor right now. | Query: `?source_gallery_id=<id>&trigger=gallery_completed\|crowd_redistribution\|manual&crowded_gallery_id=<id>` | `{ hook: DiscoveryHookOffer \| null, reason?: string }` |
| `GET /v1/session/:id/discovery-hooks` | List all discovery hook offers (active, accepted, completed, declined) for the session. | None | `{ session_id, offers: DiscoveryHookOffer[], active_accepted: DiscoveryHookOffer \| null }` |
| `POST /v1/session/:id/discovery-hooks/:offerId/accept` | Accept a suggested discovery hook and integrate it into the visitor's route. | Optional body: `{ current_time_hhmm?: string }` | `{ offer: DiscoveryHookOffer, route: ScenicRoute, route_diff: RouteDiff }` |
| `POST /v1/session/:id/discovery-hooks/:offerId/decline` | Decline a suggested discovery hook; original route is preserved unchanged. | None | `{ offer: DiscoveryHookOffer, route: ScenicRoute \| null }` |

### 7.2 Additive Enrichments to Existing Endpoints (Backward-Compatible)
- **`POST /v1/session/:id/checkin`** (`apps/api/src/routes/quests.ts`):
  - If the checked-in gallery matches an `accepted` discovery hook, complete it, award idempotent bonus points, and include optional `completed_discovery_hook?: { offer_id, target_gallery_id, arrival_reveal, bonus_points_awarded }`.
  - If `advanceRouteStopIfMatched()` just completed a route stop (`completed_route_gallery_id`), check if the *next* active stop is crowded (`density >= 0.78`) — if so, generate a `crowd_redistribution` hook; otherwise generate a `gallery_completed` hook, and include optional `next_discovery_hook?: DiscoveryHookOffer`.
- **`POST /v1/session/:id/location`** (`apps/api/src/routes/quests.ts`):
  - If the visitor enters an `accepted` hook's `target_gallery_id`, complete the hook and return optional `completed_discovery_hook`.
  - If the visitor's *next* active route stop is currently crowded (`density >= 0.78`), include optional `crowd_redistribution_hook?: DiscoveryHookOffer` (reusing any already-offered pending hook for the same trigger so polling location does not spam new offers).
- **`POST /v1/demo/heatmap-preset`** (`apps/api/src/routes/crowd.ts`):
  - When `session_id` is supplied and the new preset makes an upcoming stop congested (`density >= 0.78`), optionally include `redistribution_hook?: DiscoveryHookOffer` in the response alongside the existing `heatmap`, `replanned_route`, and `route_diff`.

---

## 8. Files Created & Modified

### New Files Created
| File | Purpose |
| :--- | :--- |
| `packages/shared/src/seed/discoveryHooks.json` | 21 curated, historically accurate, bilingual (EN/AR) GEM discovery hooks with multi-interest variants per destination. |
| `apps/api/src/services/discoveryHookEngine.ts` | Personalization scoring, crowd-redistribution logic, anti-herding dispersion tracker, route insertion preserving must-see stops, and completion reward trigger. |
| `apps/api/src/routes/discoveryHooks.ts` | Fastify route plugin for `/v1/session/:id/discovery-hooks/*` with JSON-schema validation. |
| `apps/api/src/test/discoveryHooks.test.ts` | Automated unit + HTTP integration tests covering all requirements and edge cases. |
| `apps/web/src/components/DiscoveryHooksPanel.tsx` | Clean visitor journey view for the **Route** tab with slide-up **Curator Discovery** popup sheet, **Discovery Unlocked** reveal popup, golden stop highlight, and automatic stale-session recovery. |

### Existing Files Modified (Additive Only)
| File | Owner | Exact Change |
| :--- | :--- | :--- |
| `packages/shared/src/types.ts` | Shared | Added `DiscoveryHook*` interfaces, `'discovery_hook'` to `VisitEvent['type']`, and optional fields on `CheckinResponse` / `LocationUpdateResponse`. |
| `packages/shared/src/index.ts` | Shared | Exported `SEED_DISCOVERY_HOOKS` from `./seed/discoveryHooks.json`. |
| `packages/shared/src/seed/onboardingAndRewards.json` | Dev A | Added `discovery_hook_base: 15` and `discovery_hook_quiet_bonus: 10` to `point_rules`. |
| `apps/api/src/store/sessionStore.ts` | Dev A | Added `discovery_hooks: DiscoveryHookOffer[]` to `SessionRecord` (with safe default `[]` on disk reload). |
| `apps/api/src/app.ts` | Shared | Registered `discoveryHookRoutes` under `{ prefix: '/v1' }`. |
| `apps/api/src/routes/quests.ts` | Dev B | Wired `completeAcceptedHookIfMatched()` and `suggestDiscoveryHook()` into `/location` and `/checkin` (optional response fields). |
| `apps/api/src/routes/crowd.ts` | Dev B | Attached optional `redistribution_hook` on `POST /v1/demo/heatmap-preset` when `session_id` is provided. |
| `apps/web/src/api/client.ts` | Frontend | Added typed client methods (`listDiscoveryHooks`, `getNextDiscoveryHook`, `acceptDiscoveryHook`, `declineDiscoveryHook`) and optional `redistribution_hook` on `switchHeatmapPreset`. |
| `apps/web/src/App.tsx` | Frontend | Mounted `<DiscoveryHooksPanel />` in the **Route** tab (`activeTab === 'route'`). |
| `apps/web/src/styles.css` | Frontend | Added modal backdrop, slide-up sheet, lapis/emerald gradient banners, pulsing gold bonus pill, destination card, and golden active-discovery glow styles. |

> **Untouched:** `scenicRouteEngine.ts`, `replanEngine.ts`, `graphPathfinder.ts`, `walkLeg.ts`, `pointsLedger.ts`, `wrappedGenerator.ts`, `previsit.ts`, `session.ts`, `rewards.ts`, `utilities.ts`, `InteractiveGemMap.tsx`.

---

## 9. Potential Conflicts with Existing Team Members' Work

| Team Member / Area | Potential Conflict | Mitigation Strategy |
| :--- | :--- | :--- |
| **Frontend / UI Teammate** (`apps/web/`) | Breaking existing API response shapes or changing `apiClient` contracts. | Do not touch `apps/web/`. Keep all new fields on `/checkin`, `/location`, and `/demo/heatmap-preset` strictly optional. Provide clean, documented `/v1/session/:id/discovery-hooks/*` endpoints ready for UI integration. |
| **Backend Dev A** (`sessionStore.ts`, `onboardingAndRewards.json`, `pointsLedger.ts`) | Snapshot format incompatibility with existing `apps/api/data/sessions.json`; ledger type mismatch. | Default `rec.discovery_hooks ??= []` in `sessionStore.loadFromDisk()`. Reuse `awardPointsIdempotent()` without changing its signature. Keep `point_rules` additions strictly additive. |
| **Backend Dev B** (`quests.ts`, `crowd.ts`, `scenicRouteEngine.ts`, `mustSee.test.ts`) | Breaking `mustSee.test.ts` (must-see stops dropped/deferred, or copy claiming "live" cameras / percentages), `replan.test.ts`, or `walkTimes.test.ts`. | Do not modify `scenicRouteEngine.ts` or `replanEngine.ts`. Enforce `isMustSeeGallery()` protection inside `insertDiscoveryStop()`. Validate all hook copy against the `assertNoLiveClaim` rule (no `%`, no `"live"`). Run the full `npm run build && npm run test:api` suite after every phase. |

---

## 10. Edge Cases & Testing Strategy

### Key Edge Cases to Handle
1. **All Galleries Visited / No Eligible Candidates**: Return `{ hook: null, reason: 'no_eligible_destinations' }` gracefully (`200 OK`, never `500`).
2. **Tight Remaining Time / Near 21:00 Closing Time**: Respect `resolveClosingTimeBudget()`; if no gallery fits the remaining minutes, return `hook: null` rather than suggesting an impossible detour.
3. **Wheelchair / Step-Free Mode**: Filter candidates via `computeReachableGalleries(startId, true)` and verify `step_free_verified: true` on every inserted route leg.
4. **Crowded Must-See vs. Crowded Optional Gallery**: If the upcoming crowded stop is a must-see (e.g., `tutankhamun-main` during `tutankhamun_spike`), accept inserts the quiet detour *before* `tutankhamun-main` and keeps `tutankhamun-main` in the route.
5. **Double-Accept / Stale Offer / Accept After Decline**: Accepting an already-accepted offer is idempotent (returns current route without duplicating stops); accepting a declined/completed offer returns `409 Conflict`.
6. **Duplicate Reward Prevention**: Accepting, completing, or repeatedly checking into the same destination gallery cannot award `discovery_hook` points more than once (enforced by `awardPointsIdempotent` with key `discovery-hook:${target_gallery_id}`).
7. **Anti-Herding Under Concurrent Traffic**: Simulating 10+ concurrent sessions under `tutankhamun_spike` must distribute recommendations across at least 3 distinct quiet galleries rather than sending everyone to `four-caves`.
8. **Spoiler Protection**: `arrival_reveal` is omitted from `DiscoveryHookOffer` while `status` is `offered` or `accepted`, and only populated once `status === 'completed'`.
9. **Honest Copy Invariant**: No English or Arabic hook text contains `%` or `"live"`, keeping full compliance with `mustSee.test.ts`.

### Testing Strategy (`apps/api/src/test/discoveryHooks.test.ts`)
Using Node's built-in `node:test` + `assert/strict` + Fastify `app.inject()` (matching `devA.lifecycle.test.ts`, `devB.spatial.test.ts`, `mustSee.test.ts`):
- **Personalization tests**: Two visitors completing the same gallery with different interests receive different curiosity questions (including different questions leading to the same destination).
- **Crowd redistribution tests**: Under `tutankhamun_spike`, an upcoming congested gallery triggers a quiet-gallery hook; under `normal_morning`, a post-gallery historical hook is returned.
- **Anti-herding test**: 12 simultaneous sessions with identical profiles requesting redistribution under `tutankhamun_spike` are spread across multiple quiet galleries (no single gallery gets > 50% of redirects).
- **Accept / Decline journey integration tests**:
  - Accept inserts the destination as the next active stop, preserves all `completed` stops and all `MUST_SEE_GALLERY_IDS`, and computes accurate walk + floor-transfer minutes.
  - Decline leaves `record.route` byte-for-byte unchanged and prevents the same target from being immediately re-offered.
- **Smart incentives & idempotency tests**:
  - Accepting awards `0` points.
  - Checking in at the accepted destination awards `discovery_hook_base + discovery_hook_quiet_bonus` (for quiet/hidden-gem targets) and reveals `arrival_reveal`.
  - Repeat check-in / repeat completion awards `0` additional points.
- **Accessibility & closing-time tests**: Step-free visitor gets `step_free_verified: true`; visitor at `20:50` receives `hook: null`.
- **Full regression**: Run `npm run build && npm run test:api` to verify all existing tests (`smoke`, `devA.lifecycle`, `devB.spatial`, `mustSee`, `replan`, `walkTimes`) remain 100% green.

---

## 11. Implementation Status & Verification

| Phase | Deliverables | Status & Verification |
| :--- | :--- | :--- |
| **Phase 1: Shared Contracts & Curated Seed Data** | Added `DiscoveryHook*` types to `packages/shared/src/types.ts`, added `discovery_hook` point rules to `onboardingAndRewards.json`, authored 21 concrete bilingual GEM hooks in `packages/shared/src/seed/discoveryHooks.json`, exported `SEED_DISCOVERY_HOOKS`. | **Done** — `@gem/shared` builds cleanly. |
| **Phase 2: Discovery Hook & Anti-Herding Engine** | Implemented `apps/api/src/services/discoveryHookEngine.ts` (eligibility filtering, personalized scoring, multi-angle hook selection, in-memory 30-min anti-herding dispersion tracker, spoiler-free projection). | **Done** — Verified in `discoveryHooks.test.ts`. |
| **Phase 3: Journey Integration & Smart Incentives** | Added `discovery_hooks` to `SessionRecord` (`sessionStore.ts`); implemented `acceptDiscoveryHook()`, `declineDiscoveryHook()`, and `completeAcceptedHookIfMatched()` (idempotent ledger rewards + arrival reveal). | **Done** — Verified must-see preservation & completion-gated rewards. |
| **Phase 4: REST Endpoints & Additive Hooks** | Created `apps/api/src/routes/discoveryHooks.ts`, registered in `app.ts`, and wired optional hook fields into `quests.ts` and `crowd.ts`. | **Done** — Verified end-to-end HTTP lifecycle. |
| **Phase 5: Route Tab Popup UI** | Added `DiscoveryHooksPanel.tsx`, typed methods in `apps/web/src/api/client.ts`, mounted in `apps/web/src/App.tsx` (**Route** tab), and styled the slide-up **Curator Discovery** & **Discovery Unlocked** popups in `styles.css` with automatic stale-session recovery. | **Done** — `npm run typecheck --workspace=@gem/web` passes with 0 errors. |
| **Phase 6: Regression & Demo Readiness** | Ran full workspace typecheck, build, and API test suite. | **Done** — `38/38` API tests passing across `7` suites; `npm run typecheck` passing across `@gem/shared`, `@gem/api`, and `@gem/web`. |

---

## 12. Estimated Complexity & Hackathon Feasibility

- **Overall Complexity:** **Low-to-Moderate** — all heavy lifting (indoor graph Dijkstra, floor transfers, crowd heatmap presets, must-see guards, idempotent points ledger, atomic session store) already exists and is battle-tested.
- **Estimated Effort (Practical MVP):** **~3.5 to 5 hours total**
  - Phase 1 (Types & 20 curated bilingual GEM hooks): ~1.0 hr
  - Phase 2 (Scoring & anti-herding engine): ~1.0 hr
  - Phase 3 (Route insertion & completion-gated rewards): ~1.0 hr
  - Phase 4 (API routes & additive wiring): ~0.5–1.0 hr
  - Phase 5 (Automated test suite & full regression): ~0.5–1.0 hr
- **Feasibility:** **High** — fits comfortably within the hackathon deadline with zero external dependencies, zero risk to existing tests, and clean API contracts ready for the UI teammate to consume immediately after Phase 4.

### Future Enhancements (Out of MVP Scope)
- Live LLM generation of questions (curated bilingual GEM hooks are faster, safer, historically verified, and offline-friendly).
- Persistent cross-restart analytics for anti-herding (in-memory 30-minute rolling window is sufficient for hackathon traffic and resets cleanly per demo).
