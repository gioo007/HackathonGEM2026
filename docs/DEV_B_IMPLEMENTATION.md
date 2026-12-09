# Backend Dev B Implementation Guide — During-Visit Spatial Core (V3 + V4)

**Owner:** Backend Dev B  
**Slices Covered:**
- **V3:** Scenic Discovery Route Engine, Hardcoded Crowd Camera Heatmaps & Deterministic Replanning
- **V4 & M5:** Indoor Map Location Tracking, Fog-of-War & Contextual Side Quests, QR/Photo/Quiz Check-ins, Walk-Trace Replay & 8-Category Utility Dock Pathfinder

---

## 1. Architecture Overview

```mermaid
flowchart LR
    Web["Mobile PWA Client (apps/web)"]
    RouteAPI["routes/route.ts"]
    CrowdAPI["routes/crowd.ts"]
    QuestAPI["routes/quests.ts"]
    UtilAPI["routes/utilities.ts"]

    Scenic["engines/scenicRouteEngine.ts"]
    Graph["engines/graphPathfinder.ts (Dijkstra)"]
    Amenity["engines/amenityPathfinder.ts"]
    Fog["services/fogOfWar.ts"]
    Heatmap["adapters/crowdCameraAdapter.ts"]
    Loc["adapters/locationAdapter.ts"]

    Store["store/sessionStore.ts (Shared)"]
    Ledger["services/pointsLedger.ts (Dev A)"]
    Seed["@gem/shared Seed JSON"]

    Web --> RouteAPI & CrowdAPI & QuestAPI & UtilAPI
    RouteAPI --> Scenic
    CrowdAPI --> Heatmap & Scenic
    QuestAPI --> Fog & Heatmap & Ledger
    UtilAPI --> Amenity & Loc

    Scenic --> Graph & Heatmap & Seed
    Amenity --> Graph & Seed
    Fog --> Seed
    RouteAPI & CrowdAPI & QuestAPI & UtilAPI --> Store
```

### Module Inventory

| File | Responsibility |
| :--- | :--- |
| `apps/api/src/engines/graphPathfinder.ts` | Reusable Dijkstra shortest-path & BFS reachability over GEM's 12-gallery indoor graph with strict `step_free` edge filtering. |
| `apps/api/src/engines/scenicRouteEngine.ts` | Scenic discovery scoring, saved-programme slotting, closing-time guardrail, completed-stop preservation, heatmap deferral, and `computeRouteDiff()`. |
| `apps/api/src/adapters/crowdCameraAdapter.ts` | `CrowdCameraProvider` interface + `HardcodedGemHeatmapProvider` backed by 3 ready-to-use indoor heatmap snapshots. |
| `apps/api/src/engines/amenityPathfinder.ts` | Nearest-facility pathfinding across all 10 `AmenityCategory` types (8 Utility Dock groups), floor-transition instructions, and single-call `all-nearest` dock badges. |
| `apps/api/src/services/fogOfWar.ts` | Ray-casting point-in-polygon gallery detection, nearby artifact lookup, and contextual side-quest generation when foggy zones unlock. |
| `apps/api/src/adapters/locationAdapter.ts` | `IndoorLocationProvider` interface serving the deterministic 7-step demo walk trace (`SEED_DEMO_WALK_TRACE`). |
| `apps/api/src/routes/route.ts` | `POST /v1/session/:id/route/generate`, `GET /v1/session/:id/route`, `POST /v1/session/:id/route/replan`. |
| `apps/api/src/routes/crowd.ts` | `GET /v1/crowd/heatmap`, `GET /v1/crowd/presets`, `POST /v1/demo/heatmap-preset`. |
| `apps/api/src/routes/quests.ts` | `GET /v1/artifacts`, `POST /v1/session/:id/location`, `POST /v1/session/:id/checkin`. |
| `apps/api/src/routes/utilities.ts` | `GET /v1/utilities`, `GET /v1/session/:id/utilities/nearest`, `GET /v1/session/:id/utilities/all-nearest`, `GET /v1/demo/walk-trace`. |
| `packages/shared/src/seed/crowdHeatmaps.json` | Hardcoded ready-to-use indoor heatmap presets (`normal_morning`, `tutankhamun_spike`, `afternoon_school_rush`). |
| `apps/api/src/test/devB.spatial.test.ts` | Automated verification suite + 50-scenario latency benchmark. |

---

## 2. Core Algorithms & Design Decisions

### 2.1 Strict Step-Free Indoor Graph (`graphPathfinder.ts`)
- Models GEM's 12 chronological & feature zones (`grand-hall`, `grand-staircase`, `tutankhamun-main`, `four-caves`, `childrens-hologram-wing`, Galleries 1–6, `khufu-boat-hall`, `pyramids-vista-corridor`) as a weighted adjacency graph.
- When `stepFreeOnly` is active (wheelchair/ramp need, slower pace, `force_step_free`, or `toilet_acc` lookup), edges with `step_free: false` are excluded **before** relaxation.
- Example verified in tests: `grand-staircase -> gallery-old-kingdom` has a direct stair shortcut (`step_free: false`, 85m / 3 min). In step-free mode, Dijkstra automatically routes via `grand-staircase -> gallery-predynastic -> gallery-old-kingdom` (130m / 4 min, `usedOnlyStepFree: true`).

### 2.2 Scenic Discovery Route Engine (`scenicRouteEngine.ts`)
Instead of minimizing raw walking distance, each candidate gallery is scored for **discovery value**:

$$\text{score} = 40 \cdot \overline{\text{scenic\_weight}} + 16 \cdot |\text{theme/interest matches}| + 10 \cdot |\text{Pharaoh matches}| + B_{\text{prog}} + B_{\text{holo}} + B_{\text{gem}} + B_{\text{seat}} - P_{\text{crowd}}$$

- **$B_{\text{prog}} = +45$**: Galleries hosting a visitor's saved *"Programmes on the Day of Your Visit"* (`saved_programme_ids`).
- **$B_{\text{holo}} = +32$**: Galleries with interactive 3D holograms when `group_type` is `family_kids`, `school`, or `orphanage` (or `boost_kids_holograms` is set).
- **$B_{\text{gem}} = +30$ (or $+12$ baseline)**: Hidden gem zones such as **The Four Caves** and **Pyramids Vista Quiet Corridor**.
- **$B_{\text{seat}} = +14$**: Galleries with accessible seating edges when rest breaks / frequent seating are enabled.
- **Crowd Deferral ($P_{\text{crowd}}$)**: Any gallery with heatmap density $\ge 0.78$ is automatically sorted **after** calmer galleries so visitors explore peaceful spaces first and loop back later (`deferred_due_to_crowd: true`).
- **Mid-Visit Replanning**: Passing `existingRoute` preserves all stops already marked `status: 'completed'` at the start of the itinerary and re-optimizes only the remaining stops.
- **Closing-Time Guardrail**: During operating hours (`08:00–21:00 EET`) or when `current_time_hhmm` is passed, effective remaining time is capped at minutes remaining until `21:00` (`closing_time_capped: true`).
- **Route Diff (`computeRouteDiff`)**: Compares before/after stop sequences to return `reordered_galleries`, `deferred_galleries`, `promoted_galleries`, `added_galleries`, `removed_galleries`, and a bilingual EN/AR `toast_message`.

### 2.3 Hardcoded Crowd Heatmaps (`crowdCameraAdapter.ts`)
Three ready-to-use presets live in `packages/shared/src/seed/crowdHeatmaps.json`:
1. `normal_morning` — balanced calm flow (default).
2. `tutankhamun_spike` — stage-demo trigger pushing `tutankhamun-main` to **94%** and `grand-staircase` to **82%**, while `four-caves` stays at **14%**.
3. `afternoon_school_rush` — heavy density in `grand-hall` (85%), `childrens-hologram-wing` (80%), and `gallery-old-kingdom` (79%).

Each snapshot returns both:
- `galleries`: per-gallery `{ density, level }` consumed by `ScenicRouteEngine` and crowd warning banners.
- `hotspots`: `{ id, gallery_id, x, y, radius, intensity }[]` aligned to the indoor `0..1000 × 0..850` SVG floor plan for instant heatmap overlay rendering.

### 2.4 Fog-of-War, Quests & Automatic Stop Progression (`fogOfWar.ts`, `quests.ts`)
- **Polygon Unlock**: `POST /v1/session/:id/location` runs ray-casting point-in-polygon against every gallery. Entering an unvisited foggy zone (`four-caves`, `gallery-predynastic`, `gallery-late-period`, `pyramids-vista-corridor`):
  1. Adds the gallery to `session.unlocked_fog_gallery_ids`.
  2. Awards **+20 points** idempotently via Dev A's `awardPointsIdempotent()`.
  3. Returns `unlocked_side_quests[]` (for **The Four Caves**, surfaces all 4 cave quests including the Cave II trivia challenge).
- **Check-in & Route Progression**: `POST /v1/session/:id/checkin` handles `photo_quest` (Ramses II opening quest unlocks main route + 25 pts), `qr_scan` (snaps indoor position as offline/radio-free fallback), `quiz` (validates answer & awards bonus points), and `fog_clear`. Whenever an artifact check-in matches a gallery in the visitor's active route, that stop automatically flips to `completed` and the next pending stop flips to `active`.

### 2.5 8-Category Utility Dock Pathfinder (`amenityPathfinder.ts`, `utilities.ts`)
Supports all 8 Utility Dock categories (`toilet_m`, `toilet_f`, `toilet_acc`, `seating`, `meeting_point`, `emergency_exit`, `clinic`, `security`, `restaurant`, `gate`):
- Computes nearest reachable facility using step-free-aware Dijkstra, returning indoor `(x, y)` `waypoints` to draw directly on the map.
- Detects every floor change along `gallery_path` and generates bilingual `floor_transitions` and turn-by-turn `directions` (e.g., *"Take the Panoramic Lift / Step-Free Ramp from Floor 2 to Floor 0"*).
- `GET /v1/session/:id/utilities/all-nearest` returns compact distance & ETA badges for **all categories in a single round-trip**.

---

## 3. API Endpoint Reference (Dev B)

### Scenic Routing
- **`POST /v1/session/:id/route/generate`** — Generates a fresh `ScenicRoute` from the visitor's session profile and active heatmap.
- **`GET /v1/session/:id/route`** — Returns the current `ScenicRoute` (generates one if none exists).
- **`POST /v1/session/:id/route/replan`** — Deterministically replans remaining stops while preserving completed stops.
  - Request body (`RouteReplanRequest`):
    ```json
    {
      "time_budget_min": 60,
      "force_step_free": true,
      "strict_avoid_crowds": true,
      "prefer_rest_breaks": false,
      "boost_kids_holograms": false,
      "boost_hidden_gems": true,
      "current_time_hhmm": "14:30"
    }
    ```
  - Response: `ScenicRoute` merged with `route_diff: RouteDiff`.

### Hardcoded Crowd Heatmaps
- **`GET /v1/crowd/heatmap`** — Returns active `CrowdHeatmapSnapshot` (`preset_id`, `galleries`, `hotspots`).
- **`GET /v1/crowd/presets`** — Lists available hardcoded presets + `active_preset_id`.
- **`POST /v1/demo/heatmap-preset`** — Switches active heatmap preset and optionally auto-replans a session.
  - Request body: `{ "preset_id": "tutankhamun_spike", "session_id": "gem_..." }`
  - Response: `{ "heatmap": CrowdHeatmapSnapshot, "replanned_route": ScenicRoute | null, "route_diff": RouteDiff | null }`.

### Indoor Location, Fog-of-War & Quests
- **`GET /v1/artifacts`** — Returns seeded `artifacts` (32) and `galleries` (12).
- **`POST /v1/session/:id/location`** — Updates indoor coordinates, tracks gallery/artifact dwell seconds, unlocks foggy zones + returns `unlocked_side_quests`, nearby artifacts, and crowd warnings.
  - Request body: `{ "coords": { "x": 180, "y": 280 }, "source": "simulated_walk", "dwell_seconds_delta": 60 }`
- **`POST /v1/session/:id/checkin`** — Validates `photo_quest`, `qr_scan`, `quiz`, or `fog_clear`, awards idempotent points, and advances route progress (`completed_route_gallery_id`, `next_active_gallery_id`).
  - Request body (QR / Photo): `{ "type": "photo_quest", "artifact_id": "art-ramses-ii" }` or `{ "type": "qr_scan", "qr_code": "GEM-QR-CAVE2-12" }`
  - Request body (Quiz): `{ "type": "quiz", "artifact_id": "art-cave-2-whisper", "quiz_option_id": "a" }`

### Utilities & Demo Walk Replay
- **`GET /v1/utilities`** — Returns all 18 seeded amenities.
- **`GET /v1/session/:id/utilities/nearest?category=toilet_acc&step_free=true`** — Returns `NearestAmenityResponse` (`amenity`, `distance_m`, `estimated_walk_min`, `step_free_verified`, `gallery_path`, `waypoints`, `floor_transitions`, `directions`).
- **`GET /v1/session/:id/utilities/all-nearest?step_free=true`** — Returns `AllNearestAmenitiesResponse` with live distance/ETA/floor badges for all utility dock categories.
- **`GET /v1/demo/walk-trace`** — Returns the 7-step simulated walk replay from Grand Hall → Ramses II → Four Caves → Grand Staircase → Pyramids Vista Corridor.

---

## 4. Verification & Test Coverage

Run the full build and test suites from repo root:

```bash
npm run build
npm run test:api
```

Automated tests in `apps/api/src/test/devB.spatial.test.ts` and `apps/api/src/test/smoke.test.ts` verify:
- Strict step-free Dijkstra routing avoiding non-step-free stair edges.
- Saved pre-visit programme slotting & 21:00 closing-time capping.
- Hardcoded crowd heatmap preset switching (`tutankhamun_spike`), stop deferral, completed-stop preservation, and `route_diff` generation.
- Fog-of-war unlock in **The Four Caves** returning 4 contextual side quests + automatic route stop completion on Ramses II check-in.
- All 10 amenity categories in `utilities/all-nearest` + Floor 2 → Floor 0 lift/ramp transition instructions.
- **Performance (NFR-02):** 50 consecutive reroute scenarios verified at `p95 < 100 ms` (target: `<= 2,000 ms`).
