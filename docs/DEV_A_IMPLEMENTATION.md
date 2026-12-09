# Backend Dev A Implementation Guide — Lifecycle, Personalization & Post-Visit Economy (V1 + V2 + V5)

**Owner:** Backend Dev A  
**Slices Covered:**
- **V1:** Pre-Visit Portal, Ticket Deep-Link Normalization, 3D Walkthrough Panoramas, Arrival Logistics & Interactive Galleries Map with Live Heat-Signature Toggle
- **V2:** Frictionless Onboarding, Pharaoh Archetype Quiz, Organized Group Vote Blending, Avatar Config & Live Demo Presets
- **V5:** Idempotent Points Ledger, Shop/Café Voucher Redemption & POS Scan, Localized "GEM Wrapped" Story Cards & Post-Visit Feedback

---

## 1. Architecture Overview

```mermaid
flowchart LR
    Web["Mobile PWA Client (apps/web)"]
    PrevisitAPI["routes/previsit.ts"]
    SessionAPI["routes/session.ts"]
    RewardsAPI["routes/rewards.ts"]

    Quiz["services/pharaohQuiz.ts"]
    Ledger["services/pointsLedger.ts"]
    Wrapped["services/wrappedGenerator.ts"]
    Store["store/sessionStore.ts"]
    Disk["data/sessions.json (Snapshot)"]

    Heatmap["adapters/crowdCameraAdapter.ts (Dev B)"]
    Scenic["engines/scenicRouteEngine.ts (Dev B)"]
    Seed["@gem/shared Seed JSON"]

    Web --> PrevisitAPI & SessionAPI & RewardsAPI
    PrevisitAPI --> Heatmap & Seed
    SessionAPI --> Quiz & Scenic & Store & Seed
    RewardsAPI --> Ledger & Wrapped & Scenic & Store & Seed

    Quiz --> Seed
    Ledger --> Seed
    Wrapped --> Ledger & Seed
    Store --> Disk
```

### Module Inventory

| File | Responsibility |
| :--- | :--- |
| `apps/api/src/store/sessionStore.ts` | Anonymous session store with atomic JSON-file snapshot persistence (`data/sessions.json`) and 24h raw-location coordinate expiry enforcement (NFR-07). |
| `apps/api/src/routes/previsit.ts` | `GET /v1/previsit/bundle` with `ticket_ref`, `date`, and `transport` alias normalization + live gallery crowd densities for the interactive map heat-signature toggle. |
| `apps/api/src/routes/session.ts` | `GET /v1/onboarding/config`, `GET /v1/demo/presets`, `POST /v1/session`, `GET /v1/session/:id`, `PATCH /v1/session/:id/onboarding`, `POST /v1/session/:id/group-votes`, `POST /v1/session/:id/programmes/:programmeId/toggle` with Fastify JSON-schema validation. |
| `apps/api/src/services/pharaohQuiz.ts` | 3-question Pharaoh archetype scoring (`computePharaohMatch`), group profile rules (`applyGroupProfileRules`), and multi-member vote blending (`blendGroupVotes`). |
| `apps/api/src/routes/rewards.ts` | `GET /v1/session/:id/wallet`, `POST /v1/session/:id/redeem`, `POST /v1/session/:id/vouchers/:code/mark-used`, `GET /v1/session/:id/wrapped`, `POST /v1/session/:id/feedback`, `POST /v1/demo/seed-wrapped-session`. |
| `apps/api/src/services/pointsLedger.ts` | Idempotent points awarding (`awardPointsIdempotent`), double-spend/negative-balance hardened redemption (`redeemOfferVoucher`), POS voucher usage (`markVoucherUsed`), and tiered post-visit discount calculation. |
| `apps/api/src/services/wrappedGenerator.ts` | Aggregates dwell times, fog-of-war progress, quests, hidden gems, and Pharaoh match into 4 localized EN/AR swipeable story cards + automatic post-visit souvenir voucher. |
| `apps/api/src/test/devA.lifecycle.test.ts` | Automated unit & integration test suite covering all Dev A capabilities. |

---

## 2. Core Services & Design Decisions

### 2.1 Session Snapshot Persistence & NFR-07 Privacy (`sessionStore.ts`)
- **Atomic Snapshot Persistence:** Every `create()` and `touch()` writes a JSON snapshot to `apps/api/data/sessions.json` (via temporary file + `renameSync`) so server restarts during live demos do not lose active visitor sessions.
- **Test Isolation:** Disk persistence is automatically disabled during `--test` / `NODE_ENV=test` runs unless an explicit path is passed to `new SessionStore(path)` or `SESSION_SNAPSHOT_PATH`.
- **24-Hour Raw Location Expiry (NFR-07):** Each session stores `location_expires_at = created_at + 24h`. On read (`get()`) or reload (`loadFromDisk()`), once expired, raw `current_location` coordinates are purged to `{ x: 0, y: 0 }` while aggregated metrics (`gallery_dwell_seconds`, `artifact_dwell_seconds`, `unlocked_fog_gallery_ids`, `completed_artifact_ids`) are preserved for **GEM Wrapped**.

### 2.2 Pre-Visit Deep-Link Normalization (`previsit.ts`)
- Cleanly normalizes query parameters arriving from ticket confirmation links or QR redirects:
  - `ticket_ref`: trimmed, uppercased, stripped of unsafe characters, capped at 40 chars.
  - `date`: validated against `YYYY-MM-DD`, safely falling back to `'2026-12-10'` if missing or malformed.
  - `transport`: case-insensitive alias mapping (`car`/`private` → `private_car`, `bus`/`coach`/`tour_bus` → `school_bus`, `careem`/`rideshare` → `uber`, `cab` → `taxi`).
- Enriches all 12 galleries with live densities from `crowdCameraAdapter.getAllLiveDensities()`, powering the interactive live map's **Heat Signatures** toggle so visitors can spot busy zones and plan their trip accordingly alongside gallery themes, eras, and caves.

### 2.3 Pharaoh Quiz, Group Vote Blending & Demo Presets (`pharaohQuiz.ts`, `session.ts`)
- **Pharaoh Scoring:** Sums weighted archetype points across submitted quiz answers (`ramses_ii`, `hatshepsut`, `tutankhamun`, `akhenaten`).
- **Collective Group Preference Blending (`blendGroupVotes`):** Designed for schools, orphanages, clubs, sports teams, companies, and families:
  - **Consensus Theme:** Plurality winner across member votes.
  - **Blended Interests:** Top frequency-ranked interests merged with group preset rules (auto-enabling `holograms` and `family` tags + shared rally point `am-meeting-1` where applicable).
  - **Accessibility Union:** Unions all `special_needs` across members so if *any* member requires `wheelchair_ramps` or `frequent_seating`, the entire group's scenic route stays step-free and accommodating.
  - **Conservative Time Budget:** Uses the minimum submitted time budget (clamped to `30–480` min) so no group member is rushed.
  - **Collective Pharaoh Match:** Aggregates all members' quiz answers.
- **Live Demo Presets (`GET /v1/demo/presets`):** Returns two contrasting presets ready to feed into `PATCH /v1/session/:id/onboarding`:
  1. `full_day_family` — *"Full-Day Family with Kids"* (300 min, `living_egypt`, `family_kids`, `frequent_seating`, holograms).
  2. `solo_photographer` — *"2-Hour Solo Photographer"* (120 min, `hidden_mysteries`, `solo`, architecture & photography).

### 2.4 Hardened Points Ledger & Voucher Lifecycle (`pointsLedger.ts`, `rewards.ts`)
- **Idempotency & Integrity:** `awardPointsIdempotent()` rejects non-positive/non-finite point grants and ignores duplicate `idempotency_key` submissions (used by both Dev A feedback bonuses and Dev B check-ins/fog unlocks).
- **Double-Spend & Negative-Balance Guards:** `redeemOfferVoucher()` validates positive offer cost, checks optional request `idempotency_key` against the ledger, and verifies `availablePoints >= offer.points_cost` so balances can never go negative.
- **POS Voucher Scan (`markVoucherUsed`):** Marks a voucher `redeemed: true` with a `redeemed_at` timestamp; returns `404` for unknown codes and `409` on repeat scan attempts.
- **Tiered Post-Visit Auto-Conversion (FR-24):** Unspent points automatically map to souvenir shop discounts (`≥ 100 pts → 15%`, `≥ 60 pts → 10%`, `≥ 25 pts → 5%`).

### 2.5 Localized GEM Wrapped & Stage Shortcut (`wrappedGenerator.ts`, `rewards.ts`)
- Generates 4 swipeable story cards (`card-galleries`, `card-top-artifact`, `card-pharaoh`, `card-rewards`) with full **English & Arabic** localization (including `metric_value` localized to `session.language`).
- Adapts messaging for both **short visits** ($\le 2$ galleries: *"Express highlights tour"* / *"جولة أبرز المعالم السريعة"*) and **full visits** (*"Grand explorer journey"* / *"رحلة مستكشف كبير"*).
- `POST /v1/demo/seed-wrapped-session` creates a realistic completed session (`mode: 'short' | 'full'`, `language: 'en' | 'ar'`) for the *"Preview Tomorrow's GEM Wrapped"* stage shortcut.

---

## 3. API Endpoint Reference (Dev A)

### Pre-Visit Portal (V1)
- **`GET /v1/previsit/bundle?ticket_ref=...&date=YYYY-MM-DD&transport=taxi|uber|private_car|school_bus`** — Returns normalized arrival gates, parking fees, 3D panoramas, daily programmes, and crowd-enriched galleries for the interactive map & heat-signature toggle.

### Onboarding, Sessions & Group Mode (V2)
- **`GET /v1/onboarding/config`** — Static metadata for themes, group presets, Pharaoh quiz, and archetypes.
- **`GET /v1/demo/presets`** — Returns contrasting live-demo presets (`full_day_family`, `solo_photographer`).
- **`POST /v1/session`** — Creates an anonymous session (validated body: `{ ticket_ref?, visit_date?, language? }`).
- **`GET /v1/session/:id`** — Returns session state, matched Pharaoh archetype, and `has_route`.
- **`PATCH /v1/session/:id/onboarding`** — Saves onboarding preferences, computes Pharaoh match, applies group rules, and generates the initial `ScenicRoute`.
- **`POST /v1/session/:id/group-votes`** — Blends multi-member group votes and regenerates the group's `ScenicRoute`.
  - Request body: `{ "votes": [{ "member_label": "Student 1", "theme": "living_egypt", "interests": ["holograms"], "special_needs": ["wheelchair_ramps"], "time_budget_min": 150, "quiz_answers": [...] }] }`
- **`POST /v1/session/:id/programmes/:programmeId/toggle`** — Adds/removes a daily programme from `saved_programme_ids`.

### Rewards, Vouchers, GEM Wrapped & Feedback (V5)
- **`GET /v1/session/:id/wallet`** — Returns earned/available points, ledger events, offers, issued vouchers, and projected post-visit discount.
- **`POST /v1/session/:id/redeem`** — Redeems points for a single-use voucher (`{ "offer_id": "offer-cafe-5", "idempotency_key"?: "..." }`).
- **`POST /v1/session/:id/vouchers/:code/mark-used`** — Simulates POS scan marking a voucher as used (`200 OK`, `404` unknown, `409` already used).
- **`GET /v1/session/:id/wrapped`** — Generates localized 4-card GEM Wrapped summary + auto-converted post-visit souvenir voucher.
- **`POST /v1/session/:id/feedback`** — Saves 1–5 mood rating + optional quick tag/comment (`+15` bonus points idempotently) and unlocks Wrapped.
- **`POST /v1/demo/seed-wrapped-session`** — Seeds a ready-to-preview Wrapped session (`{ "language"?: "en"|"ar", "mode"?: "short"|"full", "name"?: "..." }`).

---

## 4. Verification & Test Coverage

Run the full workspace build and API test suites from repo root:

```bash
npm run build
npm run test:api
```

Automated tests in `apps/api/src/test/devA.lifecycle.test.ts` and `apps/api/src/test/smoke.test.ts` verify:
- Atomic JSON snapshot persistence across store restarts and 24h raw-location coordinate expiry (NFR-07) while retaining Wrapped dwell stats.
- Fastify request-body validation rejecting invalid dates, themes, mood ratings, and missing `offer_id` with `400`.
- Ticket deep-link normalization (`ticket_ref`, malformed `date`, `transport` aliases) and live crowd density enrichment for the interactive map heat-signature toggle.
- Pharaoh quiz scoring, multi-member group vote blending (`POST /v1/session/:id/group-votes`), and `GET /v1/demo/presets`.
- Points ledger idempotency, negative-point / double-spend protection, and voucher POS `mark-used` (`200` → `409` on second scan).
- Arabic & English GEM Wrapped story cards across both short (2-stop) and full visits via `POST /v1/demo/seed-wrapped-session`.
