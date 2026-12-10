# Your GEM, Your Way — Timed Stage Demo Script

**Target runtime:** Under 4 minutes (verified twice in a row with no manual fix).
**Viewport:** `390×844` (phone-first stage projection).
**Pre-demo state:** API stopped, `NEXT_PUBLIC_USE_MOCK` unset (default mock mode), no network required.

## Two Numbers to Say Out Loud

1. **Opening 2-hour plan (10:30 start):** **27 min walk (645 m) + 81 min looking = 108 min total** across 8 stops, computed from the GEM gallery graph plus floor-transfer legs (2 min/lift floor, 1 min/stairs floor).
2. **40 minutes behind replan:** **108 min → 64 min** with every dropped, moved, and kept stop listed in a change log while Tutankhamun stays locked.

---

## Cold Start to End — Exact Taps & Spoken Lines

### Setup / Cold Start (0:00 – 0:20)
1. Load `/` with empty `localStorage`.
2. Tap **Plan my visit** → `/onboarding/theme`.
3. Keep **2 hrs**, **Solo**, **First visit**, tap **Step-free** and **Quiet halls** (or leave defaults for Beat 1 first and return for Beat 7). For a linear single pass: keep defaults (**2 hrs**, **Solo**, **First visit**) and tap **Continue** → `/onboarding/engagement`.
4. Tap **Continue** (keeps **Highlights**) → `/onboarding/start`.
5. Tap **Build my route** → lands on `/route`.

### Beat 1 — The plan, with honest minutes (0:20 – 0:50)
- Point to the three tabular numbers on one line (`Walk`, `Look`, `Total`), the legend naming the gallery graph, and the crowd badge (`Estimated from typical days`).
- **Say out loud:**
  - *"The route is planned for discovery, not shortest path, and here is the walk and the looking time separately."*
  - *"This is estimated from typical days, not a live camera count."*
- *(Optional judge prompt — "Is this for Egyptian visitors too?")* Tap **العربية** at top-right of `/route` to show the RTL Arabic plan with gallery/artifact `name_ar` and LTR tabular times, then tap **English** to switch back.

### Beat 2 — The replan (0:50 – 1:25)
1. From `/route`, tap **Adjust my route** → `/visit/ask`.
2. Point to the honest rule line: *"We match your words to a rule and show you the change."*
3. Tap the quick chip **"I'm 40 minutes behind"** (or type it) and submit.
4. Show the change log: old total vs. new total (`108 min → 64 min`) and each dropped, moved, or kept stop with its plain reason.
- **Say out loud:**
  - *"The visitor is 40 minutes behind, and here is every change and why."*

### Beat 3 — Must-see that cannot be lost (1:25 – 1:50)
1. Still on `/visit/ask`, tap **"I only have 30 minutes left"** (or point to the locked Tutankhamun row and the explicit *"Could not fit in this time budget"* notice).
2. Confirm Ramses II and Tutankhamun remain locked with the ochre lock glyph + `"Must-see"` label, and every must-see that cannot fit inside 30 minutes is explicitly named rather than silently dropped.
- **Say out loud:**
  - *"Tutankhamun cannot be dropped, so the plan protects it and says what it gave up instead."*
3. Tap **Back to my plan** → `/route`, then tap **Demo controls** (quiet footer) → **Reset to 10:30 demo** (2 taps back to the full 2-hour plan).

### Beat 4 — Crowd reroute that keeps Tutankhamun (1:50 – 2:20)
1. On `/route`, tap **Demo controls** → toggle **Simulate gallery congestion (0.90)** → close the sheet.
2. Show the crowd badge switch to **Simulated for this demo**, the one-sentence notice explaining that Gallery 2 moved later while busy must-see galleries (Tutankhamun) stayed locked in the plan.
- **Say out loud:**
  - *"That gallery is busy, so the plan moved it and kept the must-see."*
3. *(Reset crowd toggle off via Demo controls if desired, or keep going straight into Beat 5.)*

### Beat 5 — A discovery hook (2:20 – 2:50)
1. Scroll to the **Discovery question** card on `/route` (or inside `/visit/stop/[id]`).
2. Read the visitor-specific question pulled from the 21 seeded hooks.
3. Tap **Add this gallery to my route** — confirm the target gallery folds into the plan while preserving completed and must-see stops.
- **Say out loud:**
  - *"This question is for this visitor, because of what they have already looked at. A different visitor gets a different one."*

### Beat 6 — The map & audio guide (2:50 – 3:25)
1. From `/route`, tap **Start my visit** → `/visit`.
2. Point out the three clean map overlays: top-left scale bar, top-right 3-segment floor control (`Ground` · `L1` · `L2`), and single bottom stop bar with `"Demo hall, position simulated"`, 4px accent route line with direction chevrons, halo strictly on Stop 1, and ochre locks on must-see stops.
- **Say out loud:**
  - *"The position is a demo path. The sensor plugs in behind the same interface, which is why the routing does not change."*
3. Tap **Open** on the bottom bar → `/visit/stop/art-ramses-ii`.
4. Point to **Audio guide · 7 stops, scripted for the demo**, tap **Play** (runs 100% offline with captions), and show the expandable list of all 7 scripted stops.

### Beat 7 — Accessibility (3:25 – 3:50)
1. From `/route` (via `Back to plan` or `Full plan`), tap **Accessibility & pace** → `/onboarding/theme`.
2. Toggle **Step-free**, **Quiet halls**, and **Rest often**, then tap **Continue** → **Continue** → **Build my route** → `/route`.
3. Point to the teal **Step-free** badges on verified lift legs, **Seating** callouts, **Quiet hall** tags, and the accessibility summary line at the top of the plan.

### Optional Closing Beat (if early)
- Open Profile (from the Map tools sheet) → **Finish visit & open GEM Wrapped** (`/wrapped`) for the honest visit summary.

---

## Resetting Between Runs (2 Taps)

1. Tap **Demo controls** in the footer of `/route` (or `/`).
2. Tap **Reset to 10:30 demo** — clears check-ins, pins, crowd simulation, dev flags, and map viewport, returning directly to the 10:30 opening plan on `/route`.
