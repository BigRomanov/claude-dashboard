# Handoff: Pagani Claude Dash

## Overview
A single-screen telemetry dashboard for Claude Code, styled as a **Pagani Huayra instrument cluster**. It surfaces live session and context state through four analog gauges, a central nameplate, a telemetry strip, and a clickable "recent sessions" ticker. Selecting a session drives every gauge and readout to that session's values.

## About the Design Files
The file in this bundle (`Pagani Claude Dash.dc.html`) is a **design reference created in HTML** — a working prototype showing the intended look and behavior. It is **not production code to copy directly**. The `.dc.html` format is our internal component format; do not try to run it in your app.

Your task is to **recreate this design in the target codebase's existing environment** (React, Vue, SwiftUI, native, etc.), using its established patterns, component library, and state layer. If no frontend environment exists yet, pick the most appropriate framework for the project and implement it there. All layout, color, and type values needed are documented below so you can build without the prototype.

## Fidelity
**High-fidelity (hifi).** Colors, typography, spacing, gauge geometry, and interactions are final. Recreate the UI as close to pixel-perfect as your framework and design system allow. The one thing that is mocked is the **data** — see State Management and Data.

---

## Layout

Full-bleed dark page, content centered in a **1180px max-width** column, vertically stacked:

1. **Top bar** (full width of column) — product wordmark left, LIVE status right.
2. **Instrument cluster** — a fixed `1180 × 660px` relative container holding 4 absolutely-positioned gauges + center nameplate.
3. **Telemetry strip** — 4 equal columns, divider borders between.
4. **Session ticker** — horizontal scroll row of session cards.

Page padding: `22px 18px 30px`. Column gaps are handled by margins on each block (see below).

### Page background
Layered:
- `radial-gradient(125% 95% at 50% 12%, #1a1a1f 0%, #0b0b0d 55%, #050506 100%)`
- two faint crosshatch `repeating-linear-gradient`s at ±45° (`rgba(255,255,255,0.016)` 2px lines every 5px) — subtle carbon-fiber texture
- `box-shadow: inset 0 0 260px 60px rgba(0,0,0,0.9)` vignette

---

## Instrument cluster geometry

Container: `position:relative; width:1180px; height:660px`.

| Element | Position (within container) | Size |
|---|---|---|
| Left big gauge (Sessions) | `left:34px; top:64px` | `360 × 360` |
| Right big gauge (Context) | `right:34px; top:64px` | `360 × 360` |
| Center nameplate | `left:50%; top:78px; translateX(-50%)` | `250 × 296` |
| Small left gauge (Turns) | `left:236px; top:378px` | `194 × 194` |
| Small right gauge (Output) | `right:236px; top:378px` | `194 × 194` |

A large faint radial ellipse sits behind/below the cluster (`820 × 520`, centered, `bottom:-260px`) suggesting a steering-wheel hub — decorative only.

### Gauge anatomy (all four share this construction)
From outer to inner:
1. **Bezel ring** — `conic-gradient` of grays (`from 205deg, #33333a,#0b0b0d,#43434a,#111114,#2b2b31,#0b0b0d,#33333a`) simulating brushed aluminum. Drop shadow `0 22px 44px -14px rgba(0,0,0,.85)` + inset highlights.
2. **Inner bezel** (`inset:11px` big / `inset:16px` small) — second conic-gradient ring.
3. **Torx screws** — evenly spaced dots around the bezel: **12 screws** at radius `168px` (big), **9 screws** at radius `88px` (small). Each `9px`/`7px` radial-gradient dot (`#e6e6e6→#7a7a80→#1d1d21`).
4. **Dial face** (`inset:26px` big / `inset:16px` small) — red radial glow: `radial-gradient(circle at 50% 34%, oklch(0.56 0.22 26/.98), oklch(0.34 0.19 24/.98) 54%, oklch(0.11 0.07 20) 100%)`, inset red + black shadows, subtle top highlight sheen. Big dials have a faint perforated-leather dot texture patch. A slow `flick` keyframe (opacity flicker, 6–7.5s) gives it life.
5. **Value arc** — a `conic-gradient` ring masked to a thin annulus (see Gauge Arc below).
6. **Tick marks + numeric labels** — see Ticks below.
7. **Dial text** — script name (Parisienne), unit caption (Cinzel), digital value window (Rajdhani).
8. **Needle** — chrome gradient bar, `transform-origin:50% 100%`, rotates. Animated with `transition: transform 1.3s cubic-bezier(.2,1,.32,1)` (big) / `1.2s` (small).
9. **Hub cap** — layered radial-gradient discs (`40px` big / `26px` small) + tiny center dot.

### Gauge sweep math (critical — replicate exactly)
- Sweep spans **270°**, from **−135° to +135°** (i.e. bottom-left, up through top, to bottom-right).
- For a value `v` in `[min,max]`: `frac = clamp((v-min)/(max-min), 0, 1)`, `angle = -135 + frac*270`.
- **Needle** transform: `translate(-50%,-100%) rotate(<angle>deg)`.
- **Arc** is a conic gradient starting `from 225deg`, filled for `frac*0.75` turns (270° = 0.75turn):
  ```
  conic-gradient(from 225deg,
    <color> 0turn, <color> <fill>turn,
    rgba(255,255,255,0.05) <fill>turn, rgba(255,255,255,0.05) 0.75turn,
    transparent 0.75turn)
  ```
  where `fill = frac*0.75`. Masked to an annulus with `radial-gradient` mask: big `transparent 0 127px, #000 128px 137px, transparent 138px`; small `transparent 0 68px, #000 69px 76px, transparent 77px`.

### Ticks
Generated per gauge from a config `{min, max, minor, label, redline}`:
- Step through `min..max` by `minor`. A tick is **major** when `(v-min) % label === 0`.
- Major ticks: length `geo.major`, width `3px`; minor: length `geo.minor`, width `1.6px`.
- Tick color is `--mark` (`rgba(255,236,228,0.9)`) normally, `--hot` (`oklch(0.74 0.21 42)`) at/above `redline`.
- Tick transform: `translate(-50%,-50%) rotate(<angle>deg) translateY(-<geo.outer - len/2>px)` where `angle` uses the same sweep math.
- Numeric label at each major tick: `translate(-50%,-50%) rotate(<angle>deg) translateY(-<geo.labelR>px) rotate(<-angle>deg)` (the counter-rotate keeps text upright).

Geometry constants:
- **Big** gauge geo: `{ outer:150, major:16, minor:9, labelR:118 }`
- **Small** gauge geo: `{ outer:78, major:12, minor:7, labelR:58 }`

Per-gauge configs:
| Gauge | min | max | minor | label | redline | value source |
|---|---|---|---|---|---|---|
| Sessions (L big) | 0 | 12 | 1 | 2 | 10 | total active session count |
| Context (R big) | 0 | 200 | 10 | 20 | 160 | selected session `ctx/1000` (K tokens) |
| Turns (L small) | 0 | 250 | 25 | 50 | 200 | selected session `turns` |
| Output (R small) | 0 | 300 | 25 | 100 | 250 | selected session `out/1000` (K tokens) |

Needle arc colors: Sessions `oklch(0.7 0.2 40)`; Context = **status color** (see below); Turns & Output `oklch(0.63 0.2 30)`.

---

## Components & copy

### Top bar
- Left: `CLAUDE CODE` (Cinzel, 15px, letter-spacing 5px, `#cfc7bf`) · vertical divider · `DINAMICA · CLI` (JetBrains Mono, 10px, `rgba(255,120,80,.75)`).
- Right: `SESSION MONITOR` + pulsing red dot (`livepulse` keyframe, 1.8s) + `LIVE`. Mono 10px, `#8a8480`.

### Left big gauge — Sessions
- Script label "Sessions" (Parisienne 26px) at 25% height; caption `ACTIVE · COUNT` (Cinzel 9px, letter-spacing 4px) at 58%.
- Digital window at 75% height: big number = session count (Rajdhani 700, 40px, white, red glow) over label `SESSIONS` (mono 9px).

### Right big gauge — Context
- Script label "Context"; caption `TOKENS × 1000`.
- Digital window: `ctxUsedLabel` (formatted tokens, e.g. `97.3K`) at Rajdhani 700 34px; sub-line `<pct>% · 200K` in mono 11px tinted with **status color**.

### Center nameplate
- `250×296`, radius `26px`, `linear-gradient(160deg,#1c1c20,#0a0a0c 55%,#161619)`, 1px light border, layered inset shadows + faint inner red glow. Inner `6px` inset border ring.
- Top: thin gradient accent bar (`70×5`, red center fade).
- "Claude" (Parisienne 44px, `#f3ede8`) + model name below (Parisienne 22px, e.g. `opus-4-6`).
- Middle block: session **title** (Rajdhani 600 15px, `#efe9e3`, wraps), **path** (mono 9px `#8a8480`, ellipsis), **time** (mono 9px, `rgba(255,120,80,.7)`).
- Bottom pill: `ANTHROPIC` (Cinzel 12px, letter-spacing 4px) on a raised dark gradient chip.

### Telemetry strip
4 equal columns, `12px` vertical padding, top+bottom hairline borders, faint top gradient fill. Each: Cinzel 9px label (letter-spacing 3px, `#8a8480`) over Rajdhani 700 26px value.
- `INPUT TOKENS` → `inputLabel` (`#efe9e3`)
- `CACHE READ` → `cacheReadLabel` (green `--g` = `oklch(0.75 0.16 150)`, glow)
- `CACHE WRITTEN` → `cacheWrittenLabel` (amber `--a` = `oklch(0.8 0.15 85)`, glow)
- `CONTEXT LIMIT` → static `200.0K` (`#efe9e3`)

### Session ticker
- Header row: `RECENT SESSIONS` (Cinzel 10px, letter-spacing 4px) + `(<count>)` in red mono + fading hairline rule.
- Horizontal scroll row (`overflow-x:auto`, custom thin red scrollbar), `12px` gap, `4px 2px 12px` padding.
- **Card**: `flex:0 0 232px`, radius `12px`, padding `13px 15px`, cursor pointer, `transition:all .2s`.
  - **Default**: bg `linear-gradient(160deg,#161619,#0d0d0f)`, border `rgba(255,255,255,.07)`, shadow `0 6px 14px -8px rgba(0,0,0,.7)`.
  - **Selected/active**: bg `linear-gradient(160deg,#241416,#120b0c)`, border `oklch(0.6 0.22 30/.9)`, shadow `0 0 22px -4px oklch(0.6 0.22 30/.55), inset 0 1px 1px rgba(255,255,255,.06)`.
  - Content: title (Rajdhani 600 14px, ellipsis) + time (mono 9px) on one row; path (mono 9px `#77716c`, ellipsis); a `5px` progress track (`rgba(255,255,255,.08)`) with fill width = `pct%`, fill color = **status color** with matching glow; footer row `<ctxK> · <pct>%` left, `<turns>t · <outK>` right (mono 9px `#8a8480`).

---

## Interactions & Behavior
- **On mount**: gauges start at zero, then a `ready` flag flips `true` after **~160ms**, so all needles + arcs sweep from 0 to their target with the cubic-bezier ease. Preserve this power-on sweep.
- **Click a session card**: sets `selectedId`. This re-drives the **Context, Turns, Output** gauges, the center nameplate (title/path/time/model), and the whole telemetry strip to that session's values. The selected card gets the active red styling. (The Sessions gauge always reflects the total count, not the selection.)
- **Ambient**: `livepulse` (status dot), `flick` (dial glow flicker) run continuously.
- No hover state is defined beyond the card transition; add a subtle lift on hover if your system expects it.

## State Management
- `selectedId` — id of the active session (default `1`).
- `ready` — boolean gating the power-on sweep (set true shortly after mount).
- Derived per render: selected session object, `pct = round(ctx/200000*100)`, status color, formatted labels, and the four gauge descriptors (ticks/labels/needle angle/arc gradient).

### Status color (context %)
```
pct < 50  → green  oklch(0.75 0.16 150)
pct < 80  → amber  oklch(0.80 0.15 85)
else      → red    oklch(0.63 0.24 27)
```
Used for the Context gauge arc/needle, the `%·200K` sub-line, and each session card's progress bar.

### Number formatting
```
n ≥ 1e6 → (n/1e6).toFixed(1)+'M'
n ≥ 1e3 → (n/1e3).toFixed(1)+'K'
else    → n
```

### Data
This dashboard should be fed by **live Claude Code session data**. The prototype ships 8 mock sessions; replace with the real source. Each session needs:
`{ id, title, time, path, model, turns, out (output tokens), ctx (context tokens used, /200000 limit), input (input tokens), cacheRead, cacheWritten }`.

---

## Design Tokens

**Colors**
| Token | Value | Use |
|---|---|---|
| page black | `#050506` / `#0b0b0d` | background |
| panel | `#161619` / `#1c1c20` | nameplate, cards |
| ink | `#e9e4df` / `#efe9e3` / `#f3ede8` | primary text |
| muted | `#8a8480` / `#77716c` | captions, paths |
| mark | `rgba(255,236,228,0.9)` | tick marks, dial numerals |
| hot | `oklch(0.74 0.21 42)` | redline ticks |
| ember | `oklch(0.63 0.2 30)` | accents, small-gauge needle |
| red status | `oklch(0.63 0.24 27)` | high context, live dot |
| amber status | `oklch(0.80 0.15 85)` | mid context, cache written |
| green status | `oklch(0.75 0.16 150)` | low context, cache read |
| orange accent | `rgba(255,120,80,*)` | CLI tag, glows, scrollbar |

**Typography** (Google Fonts)
- `Cinzel` 500/600 — serif label caps (wordmark, unit captions, ANTHROPIC).
- `Parisienne` — script (gauge names, "Claude", model).
- `Rajdhani` 400/500/600/700 — UI + numeric readouts (primary).
- `JetBrains Mono` 400/500/700 — mono meta (paths, times, tags).

**Radii**: nameplate `26px`, cards `12px`, pills `20px`, gauges `50%`.

**Shadows**: bezel `0 22px 44px -14px rgba(0,0,0,.85)`; active card glow `0 0 22px -4px oklch(0.6 0.22 30/.55)`; page vignette `inset 0 0 260px 60px rgba(0,0,0,.9)`.

**Keyframes**: `livepulse` (1.8s pulse+glow), `flick` (6–7.5s opacity flicker), needle `transition` cubic-bezier(.2,1,.32,1) 1.2–1.3s.

---

## Assets
No image assets — everything is CSS (gradients, shadows, masks). Fonts load from Google Fonts. No icons used. If your codebase already vends Anthropic brand type/color, prefer those equivalents; the script/serif treatment here is a stylistic Pagani homage, not the Anthropic brand.

## Files
- `Pagani Claude Dash.dc.html` — the full design reference (template + logic in our component format). Read it for exact values; do not ship it.
