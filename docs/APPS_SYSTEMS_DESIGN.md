# ATW. Studio — Apps & Systems: design system and spatial spec

Scope: the four showcase pages under Apps & Systems — ClearView, FleetRelay, Careem Auto-Analyst, VerifyDesk.
Implemented in `dist/apps/` (`apps.css`, `tunnel.js`, `telemetry.js`, `index.html`) and served at `/?app=clearview|fleetrelay|careem|verifydesk`.
The Home page and Case Studies stay as they are. These pages reuse the house tokens already in `dist/maison.css`
(obsidian, pearl, champagne, `--maison-ease`). They add one muted accent per product and nothing else.

---

## 1. Colour system

### Studio base (shared by every page, already in the house palette)

| Token | Value | Use |
|---|---|---|
| `--obsidian` | `#0B0E0C` | page background |
| `--obsidian-2` | `#0E1210` | the far end of the tunnel (radial fade from `--obsidian`) |
| `--surface` | `#111613` | solid cards, for when glass is unavailable |
| `--glass` | `rgba(17,22,19,.56)` + `backdrop-filter: blur(18px) saturate(115%)` | floating planes |
| `--glass-edge` | `rgba(244,241,234,.08)` | 1px hairline border on every plane |
| `--glass-lip` | `inset 0 1px 0 rgba(255,255,255,.06)` | top highlight that makes glass read as glass |
| `--hair` | `rgba(244,241,234,.06)` | chart grids and dividers |
| `--pearl` | `#F4F1EA` | primary text (≈17:1 on obsidian) |
| `--stone` | `#9A968E` | secondary text, axis labels (≈6.6:1) |
| `--champagne` | `#C8A96E` | the studio's own mark only: the "← ATW. STUDIO" pill (`.studio-mark`). Never product UI, never focus |

Shadow for planes: `0 40px 80px -40px rgba(0,0,0,.65)`. There is one shadow level and no coloured glows on surfaces.

### One accent per product: muted, mid-light, never neon

Each accent has the same lightness and saturation (≈ L 70, C low), so the four pages feel like one family.
Each one passes AA as text on obsidian: Harbour 7.9:1, Lagoon 8.0:1, Olive 8.6:1, Heather 7.7:1.

| Product | Accent | Soft (fills, 14%) | Reads as |
|---|---|---|---|
| ClearView (Application) | **Harbour** `#8EA6CF` | `rgba(142,166,207,.14)` | calm fintech blue: money, clarity |
| FleetRelay (Application) | **Lagoon** `#76B2A8` | `rgba(118,178,168,.14)` | telemetry teal: routes, movement |
| Careem Auto-Analyst (Growth) | **Olive** `#A3B386` | `rgba(163,179,134,.14)` | growth sage: produce, steady rise |
| VerifyDesk (System) | **Heather** `#A99CCB` | `rgba(169,156,203,.14)` | quiet violet: trust, seals |

Rules:
- An accent appears in only four places: the active data series, the checkpoint indicator, one word in the
  page title, and the focus or active state. Everything else stays pearl, stone or hairline.
- Champagne is never used inside product UI, focus rings included; it belongs to the studio. The accent is never used for studio chrome.
- Semantic colours are shared and desaturated so they never fight an accent: up `#8FBF9A`, down `#D48E7E`,
  caution `#D8B677`. They are only used on data, never on surfaces.
- No gradients on text. No two accents on one page.

## 2. Typography

| Role | Face | Setting |
|---|---|---|
| Display (page titles, plane titles) | **Plus Jakarta Sans** 600/700 (already loaded by the house CSS, so no new font request) | `clamp(44px,6vw,88px)/1.02`, tracking `-0.025em` |
| UI and body | **Inter** 400/500 | 16/1.6 body, 14/1.5 UI, 12.5/1.45 captions |
| Data figures | **JetBrains Mono** 500 | `font-variant-numeric: tabular-nums`; KPI 32–44px, table 13px, axis 11px uppercase `+0.08em` |
| Studio mark only | Cormorant Garamond / Cinzel (existing) | wordmark and the back pill, nowhere else on these pages |

Scale: 88 / 56 / 36 / 22 / 16 / 14 / 12.5 / 11. Eyebrows use Inter 11px uppercase `+0.14em` in `--stone`.
Fonts load the same way as the rest of the site (a Google Fonts `@import` with `display=swap`).

## 3. "Inside the System": a Z-axis depth tunnel

There are no blobs, no abstract shapes and no rendered devices. The scene is a corridor of frosted-glass UI planes,
each a real screen from the product. The visitor's scroll moves the camera through them toward the next layer.

### Shared rig (all four pages)

- **Engine:** CSS 3D (`perspective: 1400px; perspective-origin: 50% 42%`) on a sticky full-height stage.
  The page section is `600vh`. The world is moved with `translate3d(0,0,camZ)`; planes have fixed Z.
  This needs no WebGL, keeps text crisp, and stays readable to screen readers.
- **Planes:** 4–5 per page, spaced every **900px** in Z, with small X/Y offsets (±80–160px) so the corridor curves
  slightly. Width ≤ 1080px, radius 20px, glass recipe above.
- **Hardware frame:** the first plane sits inside a 1px pearl-at-12% outline with 28px corner radii and a 6px
  inner bezel. It suggests a screen without a modelled object.
- **Depth cues:**
  - Opacity: 1 for the panel being read (400px behind the picture plane, or the frame at 0). Panels further back
    drop to a 16% hint by 700px and fade to 0 by 1800px; panels in front fade out over 260px.
  - Blur: panels more than 700px back get `filter: blur(3px)`, never more.
  - Frosted `backdrop-filter` and the large shadow are kept only on the panel being read, and only while the
    tunnel is at rest. Moving or further back, panels use a denser glass (`rgba(17,22,19,.8)`). This keeps
    scrolling at 60fps.
  - The plane being passed through scales 1.00 → 1.06 and fades out over the last 260px.
- **Motion:** scroll is smoothed with a lerp of 0.12 per frame. Checkpoints snap softly with `--maison-ease`
  `cubic-bezier(.16,1,.3,1)` over 700ms when scrolling stops within 8% of a checkpoint.
- **Checkpoint rail:** 4–5 dots on the right edge in `--stone`, with the active dot in the product accent.
  Each dot is clickable and keyboard reachable and jumps to that depth.
- **Reduced motion and small phones (< 720px):** the same planes stack as flat sections in normal flow, with no
  Z and no blur.
- **Performance:** animate transforms and opacity only. Use `will-change` only on the 2 planes nearest the camera.
  Stop the rAF loop when the stage is off-screen.

In the tables below, progress is the share of the section scrolled, and `camZ` is how far the world is moved toward
the viewer in px. A plane at Z = −900 is read square-on at `camZ` ≈ 500 (400px in front of the camera).

### ClearView — "the money, layer by layer" (accent Harbour)

| # | Progress | camZ | Plane (Z) | What the visitor sees |
|---|---|---|---|---|
| 1 | 0% | 0 | Hardware frame (0) with the Executive Verdict inside | the whole desk framed like a screen; title "Know your *cash* before Friday" |
| 2 | 22% | 520 | Verdict (−900) | profit and cash-timing cells count up; frame passes behind the viewer |
| 3 | 46% | 1420 | Monthly cash strip (−1800) | "Cash out each month" / "Covered by later payments", with the alert cell in caution |
| 4 | 70% | 2320 | "Your tables, as written" (−2700) | department bars grow from 0; the ✓ total chips appear one by one |
| 5 | 92% | 3220 | Source trace (−3600) | file › sheet › rows lines draw in as hairlines: every number traced to its source; CTA "Open the live desk" |

### FleetRelay — "descend onto the network" (accent Lagoon)

The corridor tilts: the world has `rotateX(8°)` that eases to 0 by checkpoint 3, as if lowering onto a map.

| # | Progress | camZ | Plane (Z) | Content |
|---|---|---|---|---|
| 1 | 0% | 0 | Frame (0) with the network map | dark basemap, routes as 1.5px lines |
| 2 | 24% | 520 | Live map, close (−900) | vehicles as 6px dots with a 2s pulse ring; one route highlights |
| 3 | 50% | 1420 | Vehicle telemetry cards (−1800, three staggered at X −160 / 0 / +160) | speed, ETA and load in mono |
| 4 | 74% | 2320 | Dispatch timeline (−2700) | shifts as hairline bars on a 24h axis |
| 5 | 94% | 3220 | Pilot check-in (−3600) | check-in badges settle into place; CTA |

### Careem Auto-Analyst — "the growth stack" (accent Olive)

| # | Progress | camZ | Plane (Z) | Content |
|---|---|---|---|---|
| 1 | 0% | 0 | Frame (0) with the overview | orders this week, LTV : CAC, 30-day repeat |
| 2 | 25% | 520 | Order growth (−900) | weekly orders as an area line that draws left to right |
| 3 | 50% | 1420 | Cohort retention (−1800) | cohort rows as separate thin glass strips 40px apart in Z, so the triangle has real depth |
| 4 | 75% | 2320 | Channel economics (−2700) | contribution by acquisition channel as ranked bars |
| 5 | 94% | 3220 | Decision check (−3600) | "Can we trust this decision?" checks resolve one by one; CTA |

Footnote under the page's closing section, 12px `--stone`: "Independent merchant growth system built for Careem Food."

### VerifyDesk — "the evidence stack" (accent Heather)

| # | Progress | camZ | Plane (Z) | Content |
|---|---|---|---|---|
| 1 | 0% | 0 | Frame (0) with the request queue | supplier bank-change requests with status badges |
| 2 | 24% | 520 | The request (−900) | saved vs proposed account, sender domain, callback source, in hairline field boxes |
| 3 | 48% | 1420 | Checks (−1800) | each check resolves pending → verified, one by one |
| 4 | 72% | 2320 | Audit chain (−2700) | entries linked by a 1px vertical line; the hash prefix in mono |
| 5 | 92% | 3220 | Verified seal (−3600) | the badge ring closes (stroke-dashoffset), then CTA |

## 4. Data visualisation: a luxury fintech / telemetry look

General:
- Grid: 1px `--hair`, horizontal lines only, 4–5 of them. No vertical grid, no chart border, no background fill.
- Axes: JetBrains Mono 11px uppercase `--stone`, thousands separators, units on the axis title, never on every tick.
- At most 2 series per chart. The highlighted one uses the accent; the other is pearl at 35%.
- Lines are 1.5px with round joins and no markers, except the last point: a 4px dot with an 8px ring at 24% alpha.
- Area fill: a linear gradient under the accent line from 24% opacity at the line to 0% at the baseline.
- Bars: 8–10px thick, radius 5px, track `rgba(244,241,234,.05)`, value in mono on the right, share in `--stone`.
- No pie or donut charts, no 3D extrusion, no drop shadows on data, no legends where a direct label fits.
- Tooltips: glass plane with 10px radius, mono figures, one line per series, no arrow.

Numbers:
- KPI figures count up once, on first entry: 900ms `cubic-bezier(.16,1,.3,1)`, tabular figures so the width never
  jumps, final value exact. They never re-count on scroll back.
- Deltas use ▲ / ▼ with the shared up/down colours, followed by the comparison period in `--stone`.
- Unknown values are written "Unknown" in `--stone`, never 0. This is ClearView's own rule, used on every page.

By product:
- **ClearView (charts):** cash balance is an area line with the buffer floor as a dashed 1px caution line. Below
  the floor, the fill switches to the down colour at 18%.
- **FleetRelay (live map):**
  - Basemap: a drawn SVG street schematic (no external map tiles), roads in hairline.
  - Routes: 1.5px accent with a 6px translucent under-stroke at 25%.
  - Vehicles: 6px dots with a pulse ring every 2s, staggered.
  - No extruded buildings and no tilted 3D map beyond the corridor tilt.
- **Careem Auto-Analyst (order growth):** weekly orders as an area line; a cohort heat grid in accent at 8 alpha steps
  (8% → 72%), with figures inside cells in mono 11px.
- **VerifyDesk (verification badges):** 20px ring with a 1.5px stroke.
  - Verified: accent ring plus check.
  - Pending: `--stone` dashed ring.
  - Failed: down-colour ring plus ×.
  - The ring draws closed over 600ms when the state changes. Text label always beside it, never colour alone.

## 5. Build checklist (for the code step)

1. Add the four accent tokens and `--glass*` to `maison.css`; set `data-product` on each page `<body>`.
2. One shared `tunnel.js` (rig, lerp, checkpoints, rail, reduced-motion fallback); per-page plane HTML only.
3. Planes are real HTML using product screenshots or live-rendered SVG charts, with no WebGL.
4. Verify at 1440×900, 390×844 and reduced-motion. Check AA contrast. Aim for ≥ 55 fps while scrolling on a
   mid-range laptop.
