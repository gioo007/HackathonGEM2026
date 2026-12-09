# Panorama Build Report

- **Chosen input folder:** `../../files` (resolved: `files`, selected for having the most 2:1 equirectangular JPEGs in the repository)
- **Total JPEGs scanned:** 8
- **Passed 2:1 ratio check (1.98–2.02):** 8
- **Invalid ratio (excluded from map):** 0
- **Pinned on floorplan:** 7
- **Unresolved pin (needs sidecar or map placement):** 1

| File | Slug (`id`) | Real Dimensions | Ratio Check | Resolved Title | Floor | Pin Source | Pin `[x, y]` |
|---|---|---|---|---|---|---|---|
| `screens.jpeg` | `screens` | 4160×2080 | PASS (2) | Screens | — | unresolved | `null` (no marker) |
| `Entrance.jpeg` | `entrance` | 4160×2080 | PASS (2) | Main Entrance | 0 | polygon (lm-entrance) | [0.12, 0.56] |
| `kingsStaircase.jpeg` | `kings-staircase` | 4160×2080 | PASS (2) | Grand Staircase — Kings Staircase | 1 | polygon (gal-grand-staircase) | [0.2875, 0.5125] |
| `RamsesII.jpeg` | `ramses-ii` | 4160×2080 | PASS (2) | Grand Hall (Atrium) — Ramses II | 0 | polygon (gal-grand-hall) | [0.29, 0.525] |
| `ShopsArea.jpeg` | `shops-area` | 4160×2080 | PASS (2) | GEM Official Souvenir Shop — Shops Area | 0 | polygon (fac-shop-0) | [0.42, 0.8] |
| `tutankhamun.jpeg` | `tutankhamun` | 4160×2080 | PASS (2) | Tutankhamun Galleries | 2 | polygon (gal-tutankhamun) | [0.34, 0.36] |
| `tutankhamunCoffins.jpeg` | `tutankhamun-coffins` | 4160×2080 | PASS (2) | Tutankhamun Galleries — Tutankhamun Coffins | 2 | polygon (gal-tutankhamun) | [0.395, 0.395] |
| `two statues.jpeg` | `two-statues` | 4160×2080 | PASS (2) | Grand Hall (Atrium) — Two Statues | 0 | polygon (gal-grand-hall) | [0.345, 0.56] |

To assign or refine any panorama pin, floor, title, or Street View hotspots without changing app code, add an optional `<slug>.json` sidecar next to the JPEG in the input folder with `{ "title": "...", "floor": 0, "pin": [0.42, 0.55], "neighbours": [{ "id": "other-slug", "direction": "ahead", "yaw": 12, "pitch": -2 }] }` and re-run `npm run panoramas`.
