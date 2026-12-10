# Demo Truth Audit — `apps/web`

- **Repository SHA:** `97b79d0bbb9514e5d447337f1d17752c1a3dbb27`
- **Branch:** `demo/ux`
- **Scope:** Read-only audit of all 30 page routes in `apps/web/src/app` (+ `not-found.tsx`, `layout.tsx`), shared UI components, client libraries (`lib/`, `data/`, `config/`, `context/`, `audio/`, `map/`, `styles/globals.css`), cross-checked against `apps/api/src/engines` and `packages/shared/src/seed`.
- **Standards applied:** `gem-demo-truth`, `gem-visual-system`, and the 7 demo beats.

---

## 1. Verification of Repo State at `97b79d0`

Every item in the handoff brief was verified against the live tree:

| Brief claim | Verified? | Tree details & nuances |
| --- | --- | --- |
| `lib/api.ts` defaults `USE_MOCK` to `true`, uses `gem_your_way_mock_db_v1`, and calls `/api/*` when mock is off | **Yes** | `apps/web/src/lib/api.ts:39-40, 229-870`. Server lives under `/v1/*`; `/api/*` 404s on every endpoint. |
| `lib/routing.ts` is a second route engine with flat 4 min hops (3 for stop 2), `walkMin * 65` m, `+4` must-see bonus, regex replan | **Yes** | `apps/web/src/lib/routing.ts:119-144, 188-190, 245-325`. Worse: there are **three** separate metre formulas in `apps/web`: `routing.ts:190` (`walkMin * 65`, floor 180m), `route/page.tsx:256` (`Math.max(45, walkMin * 65)`), and `navigation.ts:42-46` (`hypot(dx*310, dy*230)`), plus a fourth virtual-room scale (`28m x 32.9m * 0.55`) in `map/indoorPdr.ts`. |
| `apps/api/src/engines` has Dijkstra, floor legs (2m lift / 1m stairs), closing guardrail (08:00–21:00), must-see fixed, bilingual `replan.changes[]` | **Yes** | Confirmed in `scenicRouteEngine.ts`, `replanEngine.ts`, `walkLeg.ts`, `graphPathfinder.ts`, and `apps/api/src/test/*.test.ts`. |
| `globals.css` defines `--gem-text`/`--gem-border` etc., while PDR block uses undefined `--gem-ink`, `--gem-ink-muted`, `--gem-accent-ink`, `--gem-shadow-soft` | **Yes** | `apps/web/src/styles/globals.css:343-685` uses 4 undefined CSS variables. |
| Three themes x three engagements applied on `<html>`, reachable via `DevSwitcher` | **Yes** | `context/JourneyContext.tsx:241-247`, `components/DevSwitcher.tsx`. `DevSwitcher` renders a persistent top bar on every non-`/visit` screen (`DevSwitcher.tsx:42-57`). |
| `IndoorMap.tsx` (2,159 lines) & `IndoorFloorplan.tsx` (1,098 lines); polygons in `data/floorplan.ts` (560x658) | **Yes** | Verified exact line counts. `NavBanner.tsx` (146 lines) is dead/unmounted code. |
| Discovery hooks (21 seeded hooks in `packages/shared`) have no web UI | **Yes** | Confirmed 21 entries in `packages/shared/src/seed/discoveryHooks.json`; zero imports or UI anywhere in `apps/web/src`. |
| `lib/crowd.ts` stamps historical JSON curve as `status: 'live'` in mock mode | **Yes** | `apps/web/src/lib/crowd.ts:118-119`: returns `{ ...base, status: 'live' }` directly from `HistoricalCrowdProvider`. |
| `packages/shared` has Arabic (`name_ar`, `curatorial_summary.ar`); `apps/web` is English-only | **Mostly yes** | Zero mounted web screens support Arabic. Unmounted `audio/AudioGuideContext.tsx` and `components/AudioHeadsetPlayer.tsx` contain bilingual stubs, and are **not mounted anywhere** in `apps/web/src/app`. |
| `apps/web` has no tests; `apps/api` has 41 | **Yes** | Confirmed zero test files under `apps/web`; 9 test files under `apps/api/src/test`. Also note: `apps/web/package.json` does not currently declare `@gem/shared`, and `apps/web/src/data/seed.ts` uses completely different gallery IDs (`gal-grand-hall`, `gal-tutankhamun`, etc.) than `packages/shared/src/seed/galleries.json` (`grand-hall`, `tutankhamun-main`, etc.). |

---

## 2. Ten Worst Offenders

1. **False "Live crowd" & "Live museum camera counts" backed by a static JSON curve**
   - **Where:** `apps/web/src/lib/crowd.ts:113-120`, `apps/web/src/lib/strings.ts:78`, `apps/web/src/components/ui/Primitives.tsx:450-474`, `apps/web/src/app/route/page.tsx:82`, `apps/web/src/app/route/why/page.tsx:61-63`.
   - **On screen:** Green dot badge `"Live crowd"` on `/route`; `"Live museum camera counts"` on `/route/why`.
   - **Backing:** `apps/web/src/data/crowd-curves.json` (labeled `"DEMO PLACEHOLDER historical occupancy curves"`). In mock mode, `resolveCrowdSnapshot` deliberately overwrites `status: 'estimated'` with `status: 'live'`.
   - **Verdict:** **Fix** — Return `status: 'estimated'` for historical curves and `'simulated'` (or labeled simulated) when DevSwitcher congestion is toggled; never claim `"Live crowd"` or `"Live museum camera counts"` without a live feed.

2. **Invented walk minutes, invented metres (3 conflicting formulas), and unsplit totals**
   - **Where:** `apps/web/src/lib/routing.ts:133, 139, 189-190, 234`, `apps/web/src/lib/navigation.ts:42-46, 218-221`, `apps/web/src/app/route/page.tsx:114-142, 256, 271-279`, `apps/web/src/components/HelpDock.tsx:47-50, 208`.
   - **On screen:** Plan shows `"114 min"`, `"0.9 km"`, `"Walk 260 m (4 min)"`, `"Panoramic Lift to Floor 2 · Step-free"`, `"2 min walk"` for facilities.
   - **Backing:** None of these read `packages/shared/src/seed/galleries.json` edge `distance_m` / `walk_minutes` or floor-transfer rules. `routing.ts` hardcodes `3 min` (stop 2) and `4 min` (all other hops) and invents metres as `walkMin * 65`. `navigation.ts` invents a *second* distance from normalized polygon centers (`hypot(dx*310, dy*230)`). `route/page.tsx` hides walk minutes inside total duration instead of separating walk / look / total, and labels every leg `"· Step-free"` even when `grand-staircase -> gallery-old-kingdom` has `step_free: false` in the shared graph.
   - **Verdict:** **Fix** — Compute walk minutes, metres, floor transfers (2 min/lift floor, 1 min/stairs floor), and step-free verification from the shared seed graph edges in one place, and show walk / look / total separately with a legend naming the graph.

3. **"Ask AI" label over a 4-branch `.includes()` regex + hardcoded fake stop summary**
   - **Where:** `apps/web/src/lib/strings.ts:86`, `apps/web/src/components/VisitHeader.tsx:105, 109`, `apps/web/src/components/IndoorMap.tsx:1432`, `apps/web/src/app/visit/ask/page.tsx`, `apps/web/src/lib/routing.ts:245-325`.
   - **On screen:** `"Ask AI"` buttons in map and visit headers; replan result replaces the whole list without showing what was dropped/moved/kept, and for `"famous"/"tut"` hardcodes the sentence `"Focused strictly on GEM's headline masterpieces: Ramses II, Hatshepsut's Sphinx, Khufu's Boat, and Tutankhamun's Mask."` regardless of which stops are actually in the returned route.
   - **Backing:** Pure keyword `.includes()` over 4 phrases in `routing.ts`. No LLM, no diff log against the previous plan, and `completedArtifactIds` is passed into `replanRouteFromPrompt` (`api.ts:543`) and **ignored**.
   - **Verdict:** **Fix** — Rename entry point to `"Adjust my route"` with honest subtitle (`"We match your words to a rule and show you the change."`); support `"40 minutes behind"` (and chips); output a structured per-stop change log (dropped / moved / kept / added with reasons) comparing old vs new total and preserving completed stops.

4. **Must-see artifacts silently dropped by time budget, with no lock in UI**
   - **Where:** `apps/web/src/lib/routing.ts:119-121, 134-144, 256-270`, `apps/web/src/app/route/page.tsx:284-325`, `apps/web/src/app/route/detail/page.tsx:32-39`.
   - **On screen:** Plan implies must-see protection (and `routing.ts` comments claim "Never drops a must-see unless time budget forces a short highlight sprint").
   - **Backing:** `mustSee` only adds `+4` to score (`routing.ts:120`) and is completely ignored for returning visitors (`isReturning` skips the `+4` and adds `+3` to non-must-see!). When budget is 30–60 min, Tutankhamun (`art-tut-mask`) is silently dropped without notice. On `/route`, must-see stops have no lock glyph or heavier treatment, and `/route/detail` lets the visitor delete/skip must-see stops while only blocking `art-ramses-ii`.
   - **Verdict:** **Fix** — Pin must-see stops before the time cut; if budget genuinely cannot hold a must-see, explicitly name it in a "could not fit" notice; show ochre lock glyph + word `"Must-see"` on plan and map.

5. **False "Live compass & steps active!" / "Live museum map" over a virtual 15m × 18m room**
   - **Where:** `apps/web/src/components/IndoorMap.tsx:608, 979, 1528-1529, 1933`, `apps/web/src/app/page.tsx:83`, `apps/web/src/app/not-found.tsx:23`, `apps/web/src/config/engagement.ts:56`, `apps/web/src/app/onboarding/start/page.tsx:16`.
   - **On screen:** Toast `"Live compass & steps active!"`, button `"Tap to enable live compass & steps"`, CTA `"Resume live map"`, engagement copy `"Live map quests, points & hidden caves."`
   - **Backing:** No indoor beacons, Wi-Fi RTT, or UWB. `IndoorMap.tsx` runs client-side dead-reckoning over a scaled virtual box (`28m * 0.55 = 15.4m` wide) and defaults to a simulated walk / tap-to-walk demo anchor. Even when browser permissions resolve `'granted'` (e.g. desktop Chrome over HTTPS/localhost), `sensorState` flips to `'active'` even when zero IMU events ever fire!
   - **Verdict:** **Fix** — Distinguish 4 real sensor states (`Compass and steps (beta)` when receiving events, granted & idle, denied, unsupported; and `Demo hall, position simulated` when not receiving). Remove `"live"` from map/quest labels.

6. **Invented comparative visitor statistics & inflated counts in GEM Wrapped**
   - **Where:** `apps/web/src/lib/api.ts:892-909, 963-967`, `apps/web/src/app/wrapped/page.tsx:186-218`.
   - **On screen:** `"24% calmer"`, `"You spent 24% less time in peak queues than the average midday visitor."`, `"You explored quieter alcoves that 78% of visitors walk right past."`, and at least `"4"` artifacts seen / `"3 of 8"` galleries cleared even if the visitor checked into **zero** stops.
   - **Backing:** Hardcoded string literals and `Math.max(..., 4)` / `Math.max(..., 3)` floors in `api.ts`. Zero visitor telemetry exists in the repo.
   - **Verdict:** **Fix** — Remove fake `"24%"` / `"78%"` comparisons and artificial `Math.max` floors; report real session counts from checked-in stops and planned route.

7. **Contradictory museum opening hours and zero closing-time guardrail in web engine**
   - **Where:** `apps/web/src/app/route/why/page.tsx:70` (`"08:30 – 19:00"`), `apps/web/src/data/seed.ts:588, 596, 604, 613` (4 different gate hours: `08:30–19:00`, `08:00–20:00`, `08:00–21:00`, `08:00–19:00`), `apps/api/src/engines/scenicRouteEngine.ts:30-31` (`08:00–21:00`), `apps/web/src/lib/routing.ts` (no closing rule at all).
   - **On screen:** `/route/why` claims `"08:30 – 19:00"` while neither enforcing 19:00 nor matching the API's 21:00 guardrail, and a route started late can schedule stops past closing.
   - **Verdict:** **Fix** — Define one opening-hours constant with day rule and last-entry rule, display that one sentence wherever hours appear, and stop adding stops in `routing.ts` when approaching closing time.

8. **Unverified accessibility promises ("seating every 15 minutes", "Step-free" on every leg)**
   - **Where:** `apps/web/src/lib/routing.ts:51-72`, `apps/web/src/app/profile/you/page.tsx:178-180`, `apps/web/src/app/route/page.tsx:279`, `apps/web/src/components/NavBanner.tsx:73`, `apps/web/src/data/seed.ts:114`.
   - **On screen:** `"Step-free the whole way via panoramic lifts and ramps, seating every 15 minutes."`, `"shaded benches every 15 minutes"`, `"· Step-free"` hardcoded on every leg of `/route`.
   - **Backing:** `routing.ts` does **not** filter out non-step-free edges (it has no graph at all!) and does **not** verify bench spacing against `has_seating` edges or facility coordinates. `hearing` and `vision` needs produce claims (`"visual guides & captioned stops highlighted"`, `"high-contrast layouts & tactile touchpoints noted"`) that have zero effect on the route or stop cards.
   - **Verdict:** **Fix** — Back step-free and seating claims directly from graph edges (`step_free`, `has_seating`) and gallery accessibility metadata; mark verified step-free legs with teal (`--gem-secondary`) only when confirmed by the graph; remove unbacked `"every 15 minutes"` / unimplemented caption/tactile claims.

9. **Audio Guide is unmounted, calls live localhost API directly, and claims "Smart Audio Headset"**
   - **Where:** `apps/web/src/audio/AudioGuideContext.tsx:134-145, 407`, `apps/web/src/components/AudioHeadsetPlayer.tsx:63, 73, 291`, `apps/web/src/app/visit/stop/[id]/page.tsx` (missing).
   - **On screen (if mounted):** `"🎧 Smart Museum Headset"`, `"Smart Audio Headset · Tap to Listen"`, emoji icons (`🎧`, `🏛`, `🏺`), non-tokenized Tailwind colors (`bg-white`, `bg-slate-900`, `text-amber-700`). Currently unreachable anywhere in the UI.
   - **Backing:** `packages/shared/src/seed/audioScripts.json` has 7 real scripted stops (5 galleries, 2 artifacts) with 4 age tiers and interest hooks, playable via Web Speech API (`speechSynthesis`). `AudioGuideContext` hardcodes `http://localhost:3001/v1/...`, breaking the no-network / mock-default rule.
   - **Verdict:** **Fix** — Mount an offline-capable audio guide directly on stop detail screens (Beat 6) backed by the 7 scripts in `audioScripts.json`, labelled honestly (`"7 stops, scripted for the demo"`), using Phosphor icons and semantic tokens.

10. **Persistent DevSwitcher chrome, dead-end `/in-development` links, and missing Discovery Hooks UI**
    - **Where:** `apps/web/src/components/DevSwitcher.tsx:42-57` (renders a `"GEM | Demo"` strip above 29 of 30 screens), `apps/web/src/app/profile/avatar/page.tsx:115, 189` (links locked items to `/in-development`), `apps/web/src/app/in-development/page.tsx`, `apps/web/src/app/not-found.tsx`, `apps/web/src/app/page.tsx:138` (`"Step inside 8 museum halls now"` when only 7 panoramas are pinned), and zero UI for the 21 real discovery hooks in `packages/shared/src/seed/discoveryHooks.json`.
    - **Verdict:** **Fix / Cut** — Remove the persistent DevSwitcher bar from every screen (one deliberate entry point); remove `/in-development` dead-end navigation; fix panorama count claim on `/`; build the Discovery Hook card (Beat 5) backed by the real 21-hook dataset.

---

## 3. Baseline Verification Counts (at `97b79d0`)

### Official banned-claims grep (`gem-demo-verification`)
Command: `rg -n -i "live compass|ask ai|live crowd|live museum|ai-powered|real-time|realtime|% match|thousands of|smart route" apps/web/src`

**14 hits across 8 files:**
- `apps/web/src/components/VisitHeader.tsx:105, 109` (`Ask AI`)
- `apps/web/src/lib/strings.ts:78, 86` (`Live crowd`, `Ask AI`)
- `apps/web/src/components/DevSwitcher.tsx:13, 154` (`Live crowd 503`)
- `apps/web/src/components/IndoorMap.tsx:273, 608, 622, 634, 1421, 1432, 1933` (`Live Museum Map`, `Live compass & steps active!`, `Real-time 60Hz`, `Ask AI`, `Tap to enable live compass & steps`)
- `apps/web/src/app/not-found.tsx:23` (`live museum map`)
- `apps/web/src/app/visit/page.tsx:12` (`live museum experience`)
- `apps/web/src/app/visit/ask/page.tsx:13` (`Ask AI`)
- `apps/web/src/app/route/why/page.tsx:62` (`Live museum camera counts`)

Additional soft-banned / dishonest phrasing caught by reading copy:
- `"Smart Audio Headset"` / `"Smart Museum Headset"` / `"GEM Smart Headset"` (`AudioHeadsetPlayer.tsx:63,73,291`, `AudioGuideContext.tsx:407`)
- `"Resume live map"` (`app/page.tsx:83`), `"Live map quests"` (`config/engagement.ts:56`, `app/onboarding/start/page.tsx:16`), `"Live demo triggers"` (`DevSwitcher.tsx:135`), `"Live walking active"` (`IndoorMap.tsx:1529`)
- `"24% calmer"`, `"24% less time"`, `"78% of visitors"` (`lib/api.ts:908-909, 965`)

### Anti-slop baseline (`gem-visual-system`)
Measured in `apps/web/src`:
- Arbitrary font sizes (`text-[...px|rem]`): **127** (target: 0)
- `backdrop-blur`: **19** (target: 0)
- `rounded-full`: **63** (reduce to true pills/chips only)
- `shadow-`: **44** (sheets, overlays, toasts only — 0 on cards)
- `bg-surface border border-hairline`: **75** (one bordered card per section, borders only on pressable items)
- `border-gold`: **72** (gold hairline/small mark only, never fill behind text or button border)
- `uppercase tracking`: **61** (micro label at most once per screen)
- `animate-`: **24** (only `.animate-sheet-in` / location dot pulse / skeleton)

---

## 4. Shared Shell, Engines & Components Audit

| File | On-screen / runtime claims | Backing in repo | Verdict |
| --- | --- | --- | --- |
| `app/layout.tsx` | Sets `<html lang="en">`, fonts Marcellus & Inter, wraps `JourneyProvider` + `AppShell`. AudioGuideProvider is NOT mounted. | `next/font/google`, `JourneyContext.tsx`. | **Fix** (support RTL/Arabic surface on plan; wire offline audio provider if needed) |
| `components/AppShell.tsx` | Renders `DevSwitcher` strip on every non-`/visit` screen; omits `OfflineStrip` on `/visit` (`AppShell.tsx:22-30`). | `useJourney().offline` is true on network loss or dev flag, but hidden on `/visit`! | **Fix** (show `OfflineStrip` on `/visit` too; remove always-on `DevSwitcher` strip in Phase 3) |
| `components/DevSwitcher.tsx` | `"GEM \| Demo"` strip on every page; `"Live demo triggers"`; `"Simulate Gallery 4 congestion (0.90)"`; `"Live crowd 503 (fallback to estimated)"`; `Reset session` does not reset map viewport/scroll or create the opening demo state (it empties DB and pushes `/`). | `setDevFlags` in `lib/api.ts`; `resetMockSession` clears localStorage (`gem_your_way_mock_db_v1`) and `PREFS_STORAGE_KEY`, does **not** clear `sessionStorage` (`gem_map_viewport_v1`, `gem_motion_sensor_permission_v1`). | **Fix** (tuck behind one deliberate entry point in Phase 3; reset must reach the defined 10:30 2h curious/limestone opening state in <=2 taps, including map state and link to `/debug/parity`) |
| `components/VisitHeader.tsx` | `"Ask AI"` button (`:109`); level + points bar in Playful mode; `"Your GEM · <mode> mode"` in Quiet/Curious. | `lib/api.ts` deterministic ledger; `/visit/ask` is regex replan. | **Fix** (rename `"Ask AI"` -> `"Adjust my route"`, remove duplicate header chrome in Phase 3) |
| `components/IndoorMap.tsx` | `"Live compass & steps active!"` (`:608`), `"Tap to enable live compass & steps"` (`:1933`), `"Live walking active"` (`:1529`), `"Ask AI"` (`:1432`), `"10m"`/`"4.2m"` distances computed in scaled virtual hall (`28m * 0.55`), `4m` / `remainingMinutes` from flat-4-min engine, `"Step-free"` badge on zones (`:1896`), `19` uses of `backdrop-blur-md`, 4+ floating overlays, no floor switcher (accepts `floor` prop and ignores it!), no scale bar, no must-see lock glyph, no direction chevrons on route line. | `map/indoorPdr.ts` (virtual hall), `lib/navigation.ts` (third distance formula), `lib/routing.ts` (flat 4m). | **Fix** (major Beat 1/3/4/5/7 map alignment: honest 4-state sensor copy, real floor control 3 segments, scale bar top-left, max 3 overlays, direction chevrons on 4px accent route line, halo only on next stop, must-see lock glyph, remove `backdrop-blur`) |
| `components/IndoorFloorplan.tsx` | `"You are here"` dot + heading cone placed at `activeLeg.fromPoint` (fake fixed start); `"3m · 140m"` pill from `navigation.ts` pixel heuristic; zoom buttons (`+`/`-`/`Reset`) + era legend + bottom legend; `"Step-free & WC nearby"` on zones. | Used only on `/galleries` map view. | **Keep / Low priority** (chrome route; ensure crowd label stays honest) |
| `components/HelpDock.tsx` | Hardcoded facility walk times (`floorDiff === 0 ? '2 min walk' : 2 + floorDiff * 2 min via lift`, `:47-50`); `"3 min walk past the souvenir promenade"` (`:208`); `backdrop-blur-md` (`:77`); urgent red/ochre border on Clinic/Exits buttons (violates signal rule: ochre is must-see lock & crowd warning only). | `SEED_FACILITIES` has no edges; walk times are fabricated constants. | **Fix** (label facility walk times as approximate or compute from gallery graph; remove `backdrop-blur` and ochre signal misuse) |
| `components/OfferCard.tsx` | `"+10,000 points to finish your profile"` (4,000 + 3,000 + 1,500 + 1,500 = 10,000 — math checks out!). | Deterministic mock ledger in `lib/api.ts`. | **Keep** (chrome / off demo path; fix typography/card-border clutter if touched) |
| `components/ProfileSheet.tsx` | Visitor name, level, points, 4 checklist tasks summing to 10,000 pts, links to `/rewards`, `/profile/settings`, `/wrapped`. | Deterministic mock ledger. | **Keep** (chrome / off demo path) |
| `components/AudioHeadsetPlayer.tsx` & `audio/AudioGuideContext.tsx` | **Unmounted anywhere in app.** Calls `http://localhost:3001/v1/...` directly (fails offline); labels itself `"Smart Museum Headset"` / `"Smart Audio Headset"`; uses emojis (`🎧`, `🏛`, `🏺`) and hardcoded Tailwind slate/amber colors. | `packages/shared/src/seed/audioScripts.json` has 7 real scripts. | **Fix** (replace/refactor into offline-safe, tokenized Audio Guide component mounted on Beat 6 stop screens, labelled `"7 stops, scripted for the demo"`) |
| `components/NavBanner.tsx` | **Dead code** (0 imports). Hardcodes `"Step-free"` (`:73`). | None. | **Cut** (Phase 3) |
| `components/PanoramaViewer.tsx` | `"360° Area Preview"`, Pannellum local viewer, fallback still image. | `panoramas.manifest.json` + local JPEGs in `public/panoramas/`. | **Keep** (chrome; no design time) |
| `styles/globals.css` | Undefined CSS variables `--gem-ink`, `--gem-ink-muted`, `--gem-accent-ink`, `--gem-shadow-soft` (`:343-685`). | Never defined in `:root` or themes. | **Fix** (Phase 1: replace with `--gem-text`, `--gem-text-muted`, `--gem-accent-text`, and token shadow) |

---

## 5. Complete Page Route Audit (All 30 Routes + `not-found.tsx`)

Verdict legend:
- **Keep**: Factual backing is sound and route stays as-is (or off demo path with no design time).
- **Fix**: Route is on the demo path or makes false/unbacked claims that must be corrected.
- **Cut**: Dead-end or competing chrome to be removed or folded in Phase 3.

### Core Demo Path & Onboarding Routes

#### 1. `/` — Landing (`apps/web/src/app/page.tsx`)
- **Role:** Entry to demo (should reach `/route` cleanly).
- **On-screen claims:**
  - Photo of Ramses II (`/images/ramses-ii.jpg`) with gradient scrim + headline `"Your GEM, your way."`
  - `"Resume live map"` (`:83`) — claims map is `"live"`.
  - `"Build your personal route in 20s"` (`:107`) — illustrative timing estimate (3 short steps).
  - `"Preview in 360° — Step inside 8 museum halls now"` (`:135-138`) — **False count:** `panoramas.manifest.json` has 8 entries total, but `screens` has `pin: null` so `getValidPinnedPanoramas()` renders **7** views (and 4 of those are sub-views of Grand Hall/Entrance/Shops, not 8 distinct halls).
  - `"No account or app download needed."` (`:176`) — True (PWA/localStorage).
  - Ticket query badge (`?date=&time=`) — Echoes URL params truthfully.
- **Backing:** `JourneyContext`, `public/images/ramses-ii.jpg`, `public/panoramas/thumbs/ramses-ii.jpg`.
- **Verdict:** **Fix** — Remove `"live"` from `"Resume live map"`, fix `"8 museum halls"` count (or fold competing pre-visit chrome off the linear demo path in Phase 3).

#### 2. `/onboarding/theme` — Onboarding Step 1: About Your Visit (`apps/web/src/app/onboarding/theme/page.tsx`)
- **Role:** Demo Beat 7 (Accessibility input) & initial plan setup. Note route slug is `/onboarding/theme` even though screen asks Time / Group / First vs Returning / Comfort!
- **On-screen claims:**
  - Time options: `1 hr (60)`, `1.5 hrs (90)`, `2 hrs (120)`, `3+ hrs (180)` — Passed to `onboardingDraft.timeAvailableMinutes` and `routing.ts`.
  - Group options: `Solo`, `Friends / Couple`, `Family & Kids`, `Group`; `First visit` / `Returning` — Passed to `routing.ts`.
  - Comfort options: `Step-free`, `Quiet halls`, `Rest often` (`stepFree`, `lowSensory`, `avoidStairs`) — Passed to `routing.ts`, but `stepFree` currently **does not filter edges** in `routing.ts` (it only appends an unverified text banner!), and `avoidStairs` only adds `+2` score to galleries with `seating: true`.
- **Backing:** `JourneyContext.onboardingDraft` -> `lib/routing.ts`.
- **Verdict:** **Fix** — Make `Step-free`, `Quiet halls`, and `Rest often` genuinely drive graph pathfinding (`step_free` edges, `has_seating` callouts, quiet gallery preference) and verify on Beat 7. Keep route path unchanged (hard rule).

#### 3. `/onboarding/engagement` — Onboarding Step 2: Interests (`apps/web/src/app/onboarding/engagement/page.tsx`)
- **Role:** Demo setup (also enables Beat 5: two visitors with different interests get different discovery hooks).
- **On-screen claims:**
  - `"Pick one or more — we'll prioritize these galleries."` — Backed by `INTEREST_ARTIFACT_MAP` (`+8` score in `routing.ts`).
  - 8 interest options from `INTEREST_OPTIONS` in `data/seed.ts`.
- **Backing:** `data/seed.ts` + `lib/routing.ts`.
- **Verdict:** **Fix** — Ensure interests map cleanly into the shared-graph routing engine AND the discovery hook selector so different interests yield genuinely different routes and different discovery questions.

#### 4. `/onboarding/start` — Onboarding Step 3: Pick Your Style (`apps/web/src/app/onboarding/start/page.tsx`)
- **Role:** Demo setup -> builds route -> `/route`.
- **On-screen claims:**
  - Theme selector: `Limestone`, `Lapis`, `Papyrus` — Real (`data-theme` on `<html>`).
  - Experience selector: `Quiet`, `Curious`, `Playful`. Playful description says `"Live map quests, points & hidden caves."` (`:16`) — **False `"Live"` claim.**
  - Calls `requestMotionAndCompassPermission()` synchronously on tap (`:37`) — Real iOS/browser sensor permission request.
- **Backing:** `config/themes.ts`, `config/engagement.ts`, `lib/sensors.ts`.
- **Verdict:** **Fix** — Replace `"Live map quests..."` with honest wording (e.g., `"Map quests, points & hidden caves"`).

#### 5. `/route` — The Plan (`apps/web/src/app/route/page.tsx`)
- **Role:** **Demo Beats 1, 3, 4, 7 + Arabic RTL surface + Phase 1 Visual System Reference Screen.**
- **On-screen claims:**
  - `CrowdStatusBadge`: prints `"Live crowd"` in mock mode (`:82`) — **FALSE** (backed by static JSON curve).
  - Stats strip (`:114-142`): `"<N> min"` (mixes walk + look together), `"<K> stops"`, `"<X.X> km"` (`walkMin * 65`, invented). Does **not** separate walk, look, total, and has no legend explaining how walk is computed.
  - Floor header (`:240`): hardcodes `"Ground → Level 1 → Level 2"` even if a short route never visits Level 2 or reorders due to congestion!
  - Walking leg connectors (`:256-280`): computes `Math.max(45, stop.walkingMinutesFromPrevious * 65)` inline; prints `"Panoramic Lift to Floor X"` on floor change (omitting walk minutes and metres entirely when floor changes!); hardcodes `"· Step-free"` on **every** leg regardless of whether the graph path is step-free.
  - Must-see stops: zero lock glyph, zero protection against time cut, zero "could not fit" explanation.
  - Accessibility banner (`:205-215`): claims `"seating every 15 minutes"` (unverified).
  - No Arabic RTL toggle.
  - Visual system violations: stack of bordered cards, accent circles on every stop number, uppercase eyebrow above heading, arbitrary `text-[12px]`.
- **Backing:** `lib/routing.ts` (flat 4m, `* 65`), `lib/crowd.ts` (fake `live`), `data/seed.ts`.
- **Verdict:** **Fix (Priority 1 — Phase 1 & Phase 2)** — Complete visual system reference rebuild + honest graph-computed walk/look/total with legend, real floor legs (lift vs stairs), real verified step-free & seating callouts, must-see lock + cannot-fit notice, honest crowd source & reroute notice, and Arabic RTL toggle using `packages/shared` `name_ar`.

#### 6. `/route/detail` — Edit Stops (`apps/web/src/app/route/detail/page.tsx`)
- **Role:** Supporting plan editor.
- **On-screen claims:**
  - `"<X> min walk"` (`:86`) — Flat 3/4 min from `routing.ts`.
  - `"Swap this"` (`:130`): mutates local component state `swappedMap` only — **never persists to `JourneyContext` or `localStorage`**, so tapping `"Continue to map"` silently discards every swap!
  - `"Skip"` (`:32-39`): blocks skipping Ramses II only, allows skipping Tutankhamun (must-see) without warning.
- **Backing:** Local React state (swaps lost on navigation); `refreshRoute` for skips.
- **Verdict:** **Fix** — Either persist swaps & enforce must-see lock with real walk minutes, or clearly restrict skipping must-see stops and ensure no half-state.

#### 7. `/route/why` — How We Built This (`apps/web/src/app/route/why/page.tsx`)
- **Role:** Transparency / jury proof screen linked from `/route`.
- **On-screen claims:**
  - `"Live museum camera counts"` (`:62`) — **FALSE** (fires in mock mode on `crowd-curves.json`!).
  - `"Any gallery above 70% occupancy is pushed later and replaced with a calmer stop of similar interest weight."` (`:65`) — Partly inaccurate: `routing.ts` moves busy galleries to the end (does not pick a replacement of similar weight) and currently defers must-see Tutankhamun too if busy!
  - `"08:30 – 19:00 · Scenic floor progression"` (`:70`) — Contradicts API (`08:00–21:00`) and gate table (`08:00–20:00` / `21:00`), and web engine has no closing-time rule at all.
  - `"All main galleries include step-free lift links and bench niches along the route."` (`:55`) — Contradicts `packages/shared` graph where `grand-staircase -> gallery-old-kingdom` has `step_free: false`, `has_seating: false`.
  - `"Refine interests (+4,000 pts)"` (`:113`) — Real mock points.
- **Backing:** `JourneyContext`, `lib/crowd.ts`, hardcoded strings.
- **Verdict:** **Fix** — Make every line match the real web engine: honest crowd source, single opening-hours constant with closing rule, honest must-see lock rule, real graph-distance source.

#### 8. `/visit` — Live Visit Map (`apps/web/src/app/visit/page.tsx`)
- **Role:** **Demo Beats 1, 3, 4, 5, 7 map surface.**
- **On-screen claims:** Delegates entirely to `IndoorMap` + `HelpDock`. See Section 4 (`IndoorMap.tsx` & `HelpDock.tsx`):
  - `"Live compass & steps active!"`, `"Tap to enable live compass & steps"`, `"Ask AI"`, virtual room metres conflicting with route metres, unverified `"Step-free"`, missing floor switcher, missing scale bar, missing must-see lock, missing discovery hook surface, `OfflineStrip` omitted by `AppShell` on `/visit`.
- **Backing:** `IndoorMap.tsx`, `HelpDock.tsx`, `map/indoorPdr.ts`.
- **Verdict:** **Fix** — Align map to `gem-visual-system` (one-second test, 3-segment floor control, top-left scale bar, <=3 overlays, 4px accent route line with chevrons, halo only on next stop, must-see lock, honest 4-state sensor/demo label) and surface Beat 5 (Discovery Hook) + Beat 2 entry (`Adjust my route`).

#### 9. `/visit/ask` — Adjust Your Route / Replan (`apps/web/src/app/visit/ask/page.tsx`)
- **Role:** **Demo Beat 2 (The Replan — "40 minutes behind").**
- **On-screen claims:**
  - Comment & links call it `"Ask AI"`.
  - Four chips: `"I have 30 minutes left"`, `"I'm tired"`, `"The kids are done"`, `"I want to see the famous stuff"` — None offers `"I'm 40 minutes behind"`!
  - No explanation under the field that it matches rules rather than an LLM.
  - Result card shows new total & new stop list, **not** old total vs new total, **not** per-stop change log (dropped / moved / kept / added with reasons), and for `"famous"` prints hardcoded stop names that can contradict the list directly below it (`routing.ts:311`).
- **Backing:** `replanRouteFromPrompt` in `lib/routing.ts` (4 `.includes()` branches).
- **Verdict:** **Fix** — Rename entry to `"Adjust my route"`, add rule-matching transparency line (`"We match your words to a rule and show you the change."`), add `"I'm 40 minutes behind"` chip + arbitrary minutes-behind parsing, preserve completed & must-see stops, and render a real change log (old total -> new total, each dropped/moved/added/kept stop with its reason).

#### 10. `/visit/stop/[id]` — Stop Detail (`apps/web/src/app/visit/stop/[id]/page.tsx`)
- **Role:** **Demo Beat 6 (Audio Guide) + stop stories + check-in + Beat 5 (Discovery Hook trigger on check-in).**
- **On-screen claims:**
  - Artifact photo, era, suggested minutes, floor, curatorial notes (`shortNote`, `longNote`, `whatToLookFor`) — Backed by `data/seed.ts` and real GEM images in `public/images/`.
  - Check-in: QR scan, GPS check-in (only shown if `navigator.permissions` geolocation is `'granted'`, honest!), manual 4-digit plaque code (`1001`–`1012`, labeled `demo code: 1001` — honest!).
  - **Missing:** No Audio Guide player (Beat 6), no must-see lock badge, no Discovery Hook prompt after check-in (Beat 5).
- **Backing:** `data/seed.ts`, `lib/api.ts` check-in ledger.
- **Verdict:** **Fix** — Integrate Beat 6 Audio Guide player directly into stop detail (for the 7 scripted stops from `packages/shared/src/seed/audioScripts.json`, labelled `"7 stops, scripted for the demo"`, working offline via Web Speech + readable transcript/captions), show must-see lock when applicable, and surface Beat 5 Discovery Hook upon check-in.

---

### Secondary / Chrome Routes (Keep Working, Off Demo Path, Fix Only Dishonest Claims)

#### 11. `/visit/quests` — Quest Chain (`apps/web/src/app/visit/quests/page.tsx`)
- **Role:** Playful-mode quest home (chrome / off demo path).
- **On-screen claims:**
  - Uses `VisitHeader` (`"Ask AI"` — fixed via component).
  - 6 quests with points (`500`, `400`, `200`, `400`, `250`, `250`), 4 fogged caves (`+300` pts each) — Backed by `SEED_QUESTS`, `SIDE_AREAS`, deterministic ledger.
- **Backing:** `data/seed.ts`, `data/floorplan.ts`, `lib/api.ts`.
- **Verdict:** **Keep** (inherits `VisitHeader` fix; off demo path).

#### 12. `/visit/quest/[id]` — Quest Card (`apps/web/src/app/visit/quest/[id]/page.tsx`)
- **Role:** Playful-mode quest completion (chrome).
- **On-screen claims:**
  - Photo quest shows `"Checking your photo..."` for 950ms and accepts any tap without computer vision (`:40-48`). That's a scripted demo action, acceptable if not claiming AI vision (it doesn't say AI).
  - Puzzle questions (Punt, Lapis Lazuli) — Factually accurate, checked deterministically.
  - Points (`+500`, `+400`, etc.) — Backed by mock ledger.
- **Backing:** `SEED_QUESTS`, `lib/api.ts`.
- **Verdict:** **Keep** (off demo path).

#### 13. `/visit/scan` — QR Scanner (`apps/web/src/app/visit/scan/page.tsx`)
- **Role:** Artifact check-in utility (chrome).
- **On-screen claims:**
  - Real `getUserMedia` camera preview + torch check, honest `"Camera access is off"` fallback, 4-digit plaque entry + `"Demo plaques (one tap)"` (`1001`–`1004`).
  - Note: Camera viewfinder does **not** actually decode QR codes from video frames — it only displays the video stream while check-in happens via the 4-digit code form below!
- **Backing:** `navigator.mediaDevices.getUserMedia`, `ARTIFACT_CODES` in `data/seed.ts`.
- **Verdict:** **Keep / Minor fix** — Clarify that QR camera is preview-only and check-in uses the 4-digit plaque code (or leave off demo path).

#### 14. `/galleries` — Galleries & Floorplan (`apps/web/src/app/galleries/page.tsx`)
- **Role:** Pre-visit gallery browser (chrome).
- **On-screen claims:**
  - 8 galleries with floor, `typicalMinutes`, crowd band (`Calm`/`Moderate`/`Busy` from `crowd-curves.json` without stating source), `"Step-free"` (all 8 claim `stepFree: true` in web `seed.ts`).
  - Map toggle renders `IndoorFloorplan` (1,098-line separate map component with different markers/layout from `IndoorMap`).
- **Backing:** `data/seed.ts`, `lib/crowd.ts`, `IndoorFloorplan.tsx`.
- **Verdict:** **Keep** (off demo path; crowd badge inherits honest source if shown).

#### 15. `/galleries/[id]` — Gallery Detail (`apps/web/src/app/galleries/[id]/page.tsx`)
- **Role:** Pre-visit gallery detail (chrome).
- **On-screen claims:**
  - Floor, `typicalMinutes`, crowd band (`Calm`/`Moderate`/`Busy`), `sensoryNote`, `"Add to my route"` (pins gallery in `localStorage` and boosts `+7` in `routing.ts`), highlight artifacts.
  - Note: `gal-middle-kingdom` `sensoryNote` (`data/seed.ts:114`) says `"stone rest benches every 20 metres"` while `packages/shared` says `"every 25 meters"`. Minor demo-placeholder discrepancy.
- **Backing:** `data/seed.ts`, `lib/api.ts` (`pinnedGalleries`).
- **Verdict:** **Keep** (off demo path).

#### 16. `/arrival` — Arrival Planner (`apps/web/src/app/arrival/page.tsx`)
- **Role:** Pre-visit arrival planner (chrome).
- **On-screen claims:**
  - 5 transport modes -> 4 gates (`SEED_GATES`), Google Maps links (`29.9949,31.1194` etc.), drop-off points, entry/exit doors, `"3–6 min (step-free)"` walk to Grand Hall, parking fees (`50 EGP`, `100 EGP`, `150 EGP`).
  - Note: `data/seed.ts:18` notes all fees/times are demo placeholders; matches `packages/shared/src/seed/gatesAndParking.json` fees (`50/100/150 EGP`).
- **Backing:** `data/seed.ts` (`SEED_GATES`, `GATE_DETAILS`, `ARRIVAL_GATE_MAP`), aligned with `packages/shared/src/seed/gatesAndParking.json`.
- **Verdict:** **Keep** (off demo path).

#### 17. `/map/site` — Exterior Site Map (`apps/web/src/app/map/site/page.tsx`)
- **Role:** Pre-visit exterior gate map (chrome).
- **On-screen claims:**
  - Static image `/images/gem-site-map.jpg` + 4 gate pins + list view.
  - Gate opening hours (`08:30–19:00`, `08:00–20:00`, `08:00–21:00`, `08:00–19:00`) conflict with each other and with `/route/why`.
- **Backing:** `data/seed.ts`, `public/images/gem-site-map.jpg`.
- **Verdict:** **Keep** (off demo path; align hours if single constant is shared in `seed.ts`).

#### 18. `/map/site/3d` — 360° Preview Directory (`apps/web/src/app/map/site/3d/page.tsx`)
- **Role:** Pre-visit panorama directory (chrome).
- **On-screen claims:** Lists `getValidPinnedPanoramas()` (7 entries) cleanly with thumbnails. No false claims on this screen itself (the false `"8 museum halls"` claim is on `/`).
- **Backing:** `panoramas.manifest.json` + local thumbnails.
- **Verdict:** **Keep** (off demo path).

#### 19. `/panorama/[id]` — 360° Panorama Viewer (`apps/web/src/app/panorama/[id]/page.tsx`)
- **Role:** Full-screen Pannellum 360° viewer (chrome).
- **On-screen claims:** Local 360° photos and neighbour hotspots. Graceful WebGL / save-data fallback.
- **Backing:** `panoramas.manifest.json`, `public/panoramas/*.jpg`, bundled `pannellum`.
- **Verdict:** **Keep** (off demo path).

#### 20. `/programmes` — On the Day Programmes (`apps/web/src/app/programmes/page.tsx`)
- **Role:** Pre-visit events schedule (chrome).
- **On-screen claims:**
  - 6 timed programmes (`10:30`–`16:30`), `"Save any event and we will weave it into your route."` (`:28`).
  - **False integration claim:** `pinProgramme` saves to `db.pinnedProgrammes`, which `lib/routing.ts` **never reads**! (Unlike the API engine, which slots `saved_programme_ids`.)
- **Backing:** `SEED_PROGRAMMES` in `data/seed.ts`; `pinnedProgrammes` is stored in `localStorage` only.
- **Verdict:** **Keep / Minor copy fix** (off demo path; change `"we will weave it into your route"` to `"save events to keep track of today's times"` so it isn't a broken promise).

#### 21. `/qr` — Printable Entrance Desk QR (`apps/web/src/app/qr/page.tsx`)
- **Role:** Printable entrance placard (chrome).
- **On-screen claims:** `"No app download or account required. Choose your look and pace in 20 seconds for a personalised scenic route."` Generates real QR to `${origin}/onboarding/theme`.
- **Backing:** `qrcode` npm library.
- **Verdict:** **Keep** (off demo path).

#### 22. `/rewards` — Points & Vouchers (`apps/web/src/app/rewards/page.tsx`)
- **Role:** Points ledger and voucher redemption (chrome).
- **On-screen claims:**
  - Points balance, level tier (`Old Kingdom`, `Middle Kingdom`, `New Kingdom`, `Ptolemaic`), voucher thresholds (`10,000` / `14,000` / `20,000` pts), generated voucher codes + QR, append-only ledger events.
  - All derived deterministically from `db.events`. No fake visitor rank.
- **Backing:** `lib/api.ts`, `VOUCHER_TIERS` in `data/seed.ts`.
- **Verdict:** **Keep** (off demo path).

#### 23. `/profile/interests` — Deferred Profile 1/4 (`apps/web/src/app/profile/interests/page.tsx`)
- **Role:** Profile interests & time editor (chrome).
- **On-screen claims:** `"+4,000 pts"` (idempotent), `"Your route adapts right away"` — True (`updateProfile` regenerates route).
- **Backing:** `JourneyContext.updateProfile`, `completeProfileTask('interests')`.
- **Verdict:** **Keep** (off demo path).

#### 24. `/profile/you` — Deferred Profile 2/4 (`apps/web/src/app/profile/you/page.tsx`)
- **Role:** Profile name, age band, accessibility needs (chrome / overlaps Beat 7).
- **On-screen claims:**
  - `"+1,000 pts"` age band, `"+2,000 pts"` needs — Backed by mock ledger.
  - Line `:179`: `"Quiet route enabled: we avoid the loudest halls and busiest peak windows, with shaded benches every 15 minutes."` — **Unbacked claim** (`"shaded benches every 15 minutes"` is not computed).
  - `hearing` and `vision` chips promise visual captions / tactile stops that aren't implemented on stop cards.
- **Backing:** `JourneyContext.updateProfile` -> `lib/routing.ts`.
- **Verdict:** **Fix** — Remove `"shaded benches every 15 minutes"` and keep copy honest to what the route actually changes (step-free legs, seating callouts, quiet galleries).

#### 25. `/profile/quiz` — Pharaoh Quiz (`apps/web/src/app/profile/quiz/page.tsx`)
- **Role:** Deferred profile 3/4 (chrome).
- **On-screen claims:** 3 illustrated questions -> 1 of 4 pharaoh matches + `"+1,500 pts"`, saved for Wrapped. Note: `pharaohMatch` does not affect the web route (unlike API), and this screen honestly says `"Saved for your GEM Wrapped"` without claiming it changes the route.
- **Backing:** `PHARAOH_QUIZ_QUESTIONS`, `PHARAOH_MATCHES`, mock ledger.
- **Verdict:** **Keep** (off demo path).

#### 26. `/profile/avatar` — Museum Avatar (`apps/web/src/app/profile/avatar/page.tsx`)
- **Role:** Deferred profile 4/4 (chrome).
- **On-screen claims:** Headdress/colour/accessory emblem + `"+1,500 pts"`. Locked items route to `/in-development` (`:115, :189`) — **dead-end UX**.
- **Backing:** `AVATAR_CATALOG`, `AvatarEmblem`, mock ledger.
- **Verdict:** **Fix (Phase 3)** — Stop routing locked items to `/in-development` (show inline locked state instead). Off demo path.

#### 27. `/profile/settings` — Display & Pace Settings (`apps/web/src/app/profile/settings/page.tsx`)
- **Role:** Theme, engagement, home screen override, text size, reduced motion (chrome).
- **On-screen claims:** All 5 controls work and persist in `localStorage` / `<html>` attributes. Inherits `ENGAGEMENTS.playful.oneLine` (`"Live map quests..."`) from `config/engagement.ts`.
- **Backing:** `JourneyContext`, `globals.css`.
- **Verdict:** **Keep** (inherits `config/engagement.ts` copy fix; off demo path).

#### 28. `/wrapped` — GEM Wrapped (`apps/web/src/app/wrapped/page.tsx`)
- **Role:** Optional closing beat if demo runs early (chrome — fix false stats only, no redesign).
- **On-screen claims:**
  - `artifactsSeen` floored at `4` even when 0 stops checked in (`api.ts:892`).
  - `galleriesCleared` floored at `3` (`"3 of 8"`) even when 0 stops checked in (`api.ts:893-900, 931`).
  - `distanceMetres` defaults to `920 m` if no route (`api.ts:901`), otherwise uses invented `* 65` metres.
  - Slide 7 (`:963-967`): `"24% calmer"`, `"You spent 24% less time in peak queues than the average midday visitor."` or `"You explored quieter alcoves that 78% of visitors walk right past."` — **Completely fabricated statistics.**
  - Awards `+150 pts` once for opening — Real mock ledger.
- **Backing:** `lib/api.ts` `getWrapped`.
- **Verdict:** **Fix (truth only)** — Remove fabricated `"24%"` / `"78%"` comparisons and artificial count floors; use real route/check-in numbers. No visual redesign.

#### 29. `/wrapped/feedback` — Post-Visit Feedback (`apps/web/src/app/wrapped/feedback/page.tsx`)
- **Role:** Post-visit feedback form (chrome).
- **On-screen claims:** 3 tap questions -> awards `+300 pts` + thank-you souvenir voucher (`5%` or `10%` off). Backed by `api.submitFeedback` mock ledger.
- **Backing:** `lib/api.ts:812-863`.
- **Verdict:** **Keep** (off demo path).

#### 30. `/in-development` — Still in Development (`apps/web/src/app/in-development/page.tsx`)
- **Role:** Dead-end placeholder route.
- **On-screen claims:** `"Still in development"` — Only linked from locked avatar items on `/profile/avatar`.
- **Backing:** None (placeholder screen).
- **Verdict:** **Cut (Phase 3)** — Remove route and its links from `/profile/avatar` (prompt Phase 3 explicitly lists removing the dead-end `"still in development"` route).

#### 31. `not-found.tsx` — 404 Fallback (`apps/web/src/app/not-found.tsx`)
- **Role:** Next.js 404 fallback.
- **On-screen claims:** `"Still in development. Head back to your live museum map or start page."` (`:19, :23`) — Calls map `"live"` and mislabels 404s as `"Still in development"`.
- **Backing:** Next.js App Router fallback.
- **Verdict:** **Fix (Phase 3)** — Honest 404 copy (`"Page not found"`), remove `"live museum map"`, link cleanly back to `/route` and `/`.

---

## 6. Missing Surfaces Required for the 7 Demo Beats & Verification

These capabilities exist in `packages/shared` / `apps/api` (or are required by the skills) and have **no web UI today**:

1. **Beat 5 — Discovery Hooks UI:** 21 curated bilingual hooks in `packages/shared/src/seed/discoveryHooks.json` + real selection logic in `apps/api/src/services/discoveryHookEngine.ts`, zero UI in `apps/web`. Must surface a visitor-specific curiosity question (different for two visitors with different interests), fold the target gallery into the route on accept while preserving completed and must-see stops, and leave the route untouched on decline.
2. **Beat 6 — Mounted, Offline-Safe Audio Guide:** 7 scripted stops in `packages/shared/src/seed/audioScripts.json`, currently unmounted and hardcoded to `http://localhost:3001`. Must play on stop screens with zero network dependency and honest label (`"7 stops, scripted for the demo"`).
3. **Arabic RTL Surface (`gem-demo-verification`):** Language toggle on `/route` rendering Arabic labels + `name_ar` from `packages/shared/src/seed/galleries.json` and `artifacts.json`, `dir="rtl"` `lang="ar"`, tabular LTR numbers/times, verified at 390px.
4. **Parity Page (`gem-demo-verification`):** `apps/web/src/app/debug/parity/page.tsx` + committed `apps/web/src/data/parity-fixture.json` comparing web engine vs `/v1` API for Visitor A (2h, highlights, solo, first visit, 10:30) and Visitor B (4h, family, returning, step-free, 11:00), linked only from `DevSwitcher`.
5. **Must-See Invariant Test (`gem-demo-verification`):** Automated check across 30, 45, 60, 90, 120 minute budgets confirming no must-see artifact is silently dropped.
6. **Non-Mock `/v1` Alignment (`gem-demo-verification`):** Either wire `!USE_MOCK` branch in `lib/api.ts` to `/v1` with one base URL constant or remove the dead `/api/*` branch (keeping `USE_MOCK` default `true`).

---

## 7. Image Authenticity Check

Checked `apps/web/public/images/` (14 files) and every `photoUrl` in `apps/web/src/data/seed.ts`:
- All 14 files exist locally (`book-of-dead.jpg`, `fayoum-portrait.jpg`, `four-caves.jpg`, `gem-site-map.jpg`, `grand-staircase.jpg`, `hatshepsut-sphinx.jpg`, `khufu-boat.jpg`, `pharaoh-tut.jpg`, `pyramids-vista.jpg`, `ramses-ii.jpg`, `scribe-models.jpg`, `senusret-statues.jpg`, `tut-throne.jpg`, `tutankhamun-mask.jpg`).
- **Minor photo reuse in `data/seed.ts`:**
  - `art-merenptah-column` reuses `/images/grand-staircase.jpg`
  - `art-menkaure-triad` reuses `/images/senusret-statues.jpg`
  - `art-royal-dyad` reuses `/images/hatshepsut-sphinx.jpg`
  - `art-hologram-kv62` reuses `/images/tut-throne.jpg`
  - `art-senet-board` reuses `/images/scribe-models.jpg`
  - `art-hathor-sistrum` and `art-artisan-ostracon` share `/images/four-caves.jpg`
- No external stock URLs or remote image requests exist. Keep existing genuine GEM images and avoid presenting a reused photo as a different named object on primary demo beats where avoidable.
