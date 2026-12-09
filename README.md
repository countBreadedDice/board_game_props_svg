# Board Game Props — SVG Library

Highly customizable, easy-editable SVG props for board games: **cards, dice, pawns, tokens, boards, print sheets**.
Digital-first (web apps, Tabletop Simulator, streams) while staying print-capable by construction.

```
npm install        # optional: pulls in svgo for output optimization
npm run build      # generate dist/svg + gallery
npm run impose     # generate dist/print A4 sheets + refresh gallery
npm run sheets     # both in one go
npm test           # logic-layer unit tests
npm run check:svg  # validate every emitted SVG (after a build)
npm run check:a11y # every emitted SVG has role="img" + <title>
```

Open `dist/gallery/index.html` — the **documentation-style showcase site**: hero with live-animated
props, sidebar docs (Theming, Registry), every asset in themed tiles with *Copy SVG / download /
install* actions, a **live re-theme switcher** (one attribute swap restyles all 108 inline previews —
the architecture demonstrating itself), motion toggle, dark mode, and search. No server needed.

## Use as a package

`package.json` exposes the built artifacts to bundlers and asset pipelines:

```js
import { registerAll, Game } from 'board-game-props'   // → dist/kit/bgp.mjs (ESM)
```

- `board-game-props/bgp.js` — the classic IIFE build (`window.BGP`, works from `file://`)
- `board-game-props/svg/<category>/<asset>.svg` — any generated prop, e.g. `svg/tokens/chip--minimal.svg`
- `board-game-props/registry.json`, `board-game-props/manifest.json` — catalog + shadcn registry

## Install with shadcn

`npm run build` also emits a **shadcn-compatible component registry** (`dist/registry.json` +
`dist/r/*.json` — one JSX component per prop, 17 total). Serve `dist/` (GitHub Pages works) and:

```bash
npx shadcn@latest add https://<your-site>/registry.json          # browse & pick
npx shadcn@latest add https://<your-site>/r/chip-bob.json        # one component
```

Each component ships the mm-unit SVG as JSX plus the default theme as a CSS-variable map:

```jsx
import { BgpChipBob } from "@/components/bgp/chip-bob"

<BgpChipBob className="w-10" themeVars={{ "--gold": "#c9a227" }} />
```

> The registry base URL is generated from `BGP_SITE_BASE` (env var, defaults to
> `https://countBreadedDice.github.io/board_game_props_svg`). Enable GitHub Pages on `main`
> with `/dist` as source… or keep `dist/gallery` reachable at that path, then components,
> previews and `npx shadcn add` all work off the same static folder with zero build infra.

## Tabletop engine — zones, contracts, time-travel

The engine core is now a genuine board/card-game specialization:

- **Zones** (`kit/zones.js`): named piles with declarative visibility —
  `public / owner / secret / revealed`. `viewForSeat(zones, seat)` masks invisible
  contents to `null` **while preserving counts** — hidden information is a data
  transform on the authority side, not renderer etiquette. The duel page and the
  `view` command in the JSONL protocol both use exactly this function.
- **The game contract** (`kit/package.js` + `games/<id>/game.json`): a validated
  manifest — schemaVersion, players range, zone topology, action vocabulary.
  Unknown schema versions are refused, not half-understood. Ember Duel is now a
  proper package (`games/ember-duel/`, v2 on zones).
- **Time travel** (`Session.stateAt(n)`): any journal prefix rebuilt from seed is
  the full truth — try it at **`dist/scrub/index.html`**: build a match, drag the
  timeline, flip between seat views and watch hidden information reshape the zones;
  "Verify replay" runs the determinism proof interactively.

## Interactive kit — logic attached to the props

The library is three layers; behavior never lives inside the SVG files:

```
Layer 3  engine         kit/engine.js — Game: turns, seeded RNG, action log, dispatch/subscribe
Layer 2  behavior       kit/*.js — Web Components: <bg-die> <bg-board> <bg-pawn> <bg-deck>
Layer 1  presentation   everything above — themed SVG art (static, printable, editable)
```

- **Dice randomness**: `die.roll({ game })` — the value is decided synchronously from the
  (seeded!) engine, the tumble animation is cosmetic → replays/AI/network can trust numbers.
- **Pawn movement**: `movement="step1|range2|rangeN|walkN|any"` or a plain
  `(from, to, ctx) => bool` policy. `walkN` is **terrain-aware pathfinding** (Dijkstra over
  hexes: hazards cost 2, enemy pawns block, budget = N). Dragging highlights legal cells,
  illegal drops spring back; `pawn.setMovement(fn)` swaps policy at runtime;
  `color="red|blue|green|amber|violet|teal|#hex"` tints the meeple via a variable override.
- **Board**: runtime hex grid in axial coords (odd-q offset), occupancy tracking, terrain
  costs (`costOf`), `bg-move` events.
- **Deck**: seeded shuffle/draw over the card art, `bg-draw` / `bg-shuffle` events.

Playground: **`dist/play/index.html`** — opens straight from disk. Dice table, draggable
pawns, draw cards, type a seed and watch identical replay in the event log, switch all six
themes live (the same variable-swap trick, applied to components instead of files) — and a
full mini-game proving every layer together: **Race to the Edge** (two colored pawns spend
rolled movement points along hazard-costed paths; first to the right column wins; same seed
replays the same race).

## Session kernel — the specialization layer for board & card games

`kit/session.js` is what a generic game engine never gives you: **rules as data, an
action journal, and deterministic replay** — the exact properties real board/card games
need for AI opponents, "watch the replay", dispute resolution, and eventual netplay
(same seed + same journal ⇒ provably identical final state; enforced by tests, and
refused for unseeded games — you cannot cheat a fair die into a save file).

```js
const session = new BGP.Session({ rules: EmberDuel, seed: 'ember-42', players: ['Red','Blue'] });
session.act({ type: 'play', card: 8 });   // validated; illegal actions throw BEFORE journaling
session.botTick();                         // rules.bot(state, seat, ctx) -> action
const record = session.serialize();        // { seed, journal } — a complete match
BGP.Session.replay(record, EmberDuel);     // identical final state, provably
```

A shipped example game lives beside the kernel: **`kit/ember-duel.js`** (~60 lines of pure
data — `initial` / `apply` / `bot` / `winner`, zero DOM knowledge). Play it at
**`dist/duel/index.html`** — human vs bot or bot vs bot autoplay, hidden hands on the
tabletop, live action journal, animated replay, export/load of match records.

This is also the honest answer to "use engine X": general-purpose engines (Kaiju, Phaser,
Unity, godot) provide scenes/physics/rendering — none provide zones, hidden information,
seeded journals, or replay semantics, because *that* is the board-game specialization.
We own it in ~100 lines, and it stays portable: the same rules object could drive a native
renderer someday while the journal remains the source of truth.

```
npm test        # 15 unit tests for rng/hex/engine (node --test, zero deps)
npm run kit     # regenerate dist/kit/bgp.js (classic) + bgp.mjs (ESM) + playroom
```

```html
<script src="kit/bgp.js"></script>            <!-- auto-registers; exposes window.BGP -->
<bg-board cols="7" rows="6"><bg-pawn movement="range2"></bg-pawn></bg-board>
<bg-die faces="20"></bg-die>
<script>
  const game = new BGP.Game({ seed: 'rematch-42' });
  document.querySelector('bg-die').roll({ game });
</script>
```

## Tabletop engine — build games, not just props

`kit/table.js` adds the layer that makes this an engine in the Tabletop-Simulator sense
(2D, object-model-first): `<bg-table>` is a felt surface where **everything is a scriptable
object** — drag anything anywhere, click to *use* it (flip, roll, draw), wheel-zoom + pan,
fanned hand bar with **hidden information** (cards show face-up only to the seated owner),
and the entire table **serializes to one JSON** alongside the seeded engine (rng position
included — `Game.toJSON`/`fromJSON` resumes a game at the exact random position).

The table contains zero rules. A game is host code: object definitions + hooks.
The worked example is **`dist/table/index.html` — "Push to 20"** (pure push-your-luck:
draw → play prop cards (same card twice = bust), die/bag add directly, PASS banks; first
to 20 wins) in roughly 100 lines of definition, plus a `?auto` scripted replay hook and
Save/Load snapshot buttons.

```js
const t = document.querySelector('bg-table');
t.spawn({ type: 'deck', x: 90, y: 80, state: { count: deck.size } });
t.spawn({ type: 'die', x: 90, y: 250, state: { faces: 20 } });
t.hooks = { use(obj) { /* your rules: this is the "Lua" layer */ } };
t.setView('Red');                       // sit a player: reveals only Red's hand
localStorage.table = JSON.stringify({ table: t.serialize(), game: game.toJSON() });
```

Pure-logic modules (all headless-testable): `kit/deck.js` (draw/discard/reshuffle),
`kit/bag.js` (weighted, with/without replacement), `kit/engine.js` (+snapshot/resume).

**Honesty about scope:** TTS also has 3D rigid-body physics, live multiplayer and a workshop.
The architecture here is deliberately compatible with all three later — the serializable
snapshot + event log model is what netcode would sync, the registry is a workshop-shaped
content pipeline, and physics could be an alternate renderer — but none of that is built.
What exists is a complete, scriptable, stateful tabletop *engine core* in ~600 lines of
dependency-free JS.

## What's in the library

**~500 SVG assets · 6 themes · 83 registry components · 4 print-sheet families.**

| Category | Props |
|---|---|
| Cards (portrait) | resource, action, character, equipment, event, objective, monster, building, reference, rules + card back — each in **poker 63×88, bridge 57×80, jumbo 88×122** (auto-scaled family; back also fits mini/tarot) |
| Cards (landscape) | scene, duel (Top-Trumps style stat card), mission banner + landscape back — **landscape 88×63 and bridge-landscape 80×57** |
| Cards (native) | mystic (**tarot 70×120**, arch composition) and mini resource card (**44×67**, drawn for its size, not squished) |
| Dice | full set: **d2 spindle, d3 rounded prism (Regele-style) + net, d4/d6/d8 iso views, flat faces 1–6, paper nets d4–d20 incl. percentile d100** (trapezohedron kite geometry, hinge-unfolded + overlap-proven), baked 3D renders of d4/d8/d10/d12/d20/d100 |
| Materials | six dice surface treatments — bone, pearl, obsidian, brass, jade, ruby — composed over any theme as CSS-variable packs |
| Pawns | meeple, knight, rabbit, wizard, standee (cardboard miniature with base) |
| Tokens | currency chip, gold coin, resource cube, victory star, turn-marker arrow |
| Animated | chip bob, d6 tumble spinner, gem pulse, coin spin, card flip, marker ping |
| Boards | hex grid 8×6, square checker grid, race track ring (28 cells), dice tray |
| Print | A4 sheets per size family: 9-up poker, 8-up landscape, 16-up mini, 4-up tarot — trim + crop marks |

Themes: Minimal Light, Dark Fantasy, B/W Print & Play, Kids Bright, Sci-Fi Neon, Noir Crimson.

### How the size system works

Templates declare `data-sizes="poker bridge jumbo"`. The build generates the base size
normally, and every additional size through a **scale-group wrapper** (`rescaleSvg`) — valid
only for near-uniform aspects (poker→bridge→jumbo differ by <1%), which is why mini and
tarot got native templates instead of squished copies. Landscape cards are a separate
native family (width is composition, not a rotated crop). A new card type only needs
`data-sizes` on its root to exist across the whole portrait family.

### Materials — the same trick on a second axis

A material is **five variables, not a re-draw**: `--mat-face`, `--mat-pip`, `--mat-edge`,
`--mat-shade` (+`-2/-3/-4` for multifacet dice). Every die template and 3D renderer paints
through `var(--mat-face, var(--paper))` chains, so with no material set the art falls back
to the current theme exactly; with one set, it's bone/obsidian/brass/jade/ruby/pearl in any
theme. `tokens/materials/*.json` defines the packs; the build bakes a material × prop matrix
into `dist/svg/materials/`; `<bg-die material="bone">` applies them live at runtime; and the
docs site toolbar switcher rewrites the variables of every dice tile on the page — proof
again that surfaces, like themes, are data here.

Geometry note: **d10/d100 are not Platonic** — they're pentagonal trapezohedra (10 kite
faces). The generator gained explicit-face solids (`SOLIDS.d10`), and the kite coordinates
are exactly coplanar (poles at ±1, rings at z ≈ ±0.1056) — verified numerically, and the
same hinge-unfold + SAT machinery from the nets reuses them unchanged.

## How customization works

Three ideas carry the whole system:

1. **1 user unit = 1 mm.** Every template declares `width="63mm" height="88mm" viewBox="0 0 63 88"`.
   The same file is pixel-perfect on screen *and* true-size on paper. No conversion math.
2. **CSS custom properties carry the theme.** Colors and fonts are `var(--primary)`, `var(--ink)` …
   defined in the root `<svg style="…">` attribute. Because they live on the element, each file is
   self-contained — inlining 100 of them in one page leaks nothing between them.
3. **Templates × Themes = Library.** `src/` holds one template per prop.
   `scripts/build.mjs` injects every theme from `tokens/themes/` into every template and writes
   `dist/svg/<category>/<prop>--<theme>.svg`. Add 1 theme file = all props re-themed.

## Structure

```
tokens/
  base.json             # mm presets: card sizes (poker/bridge/tarot/mini), print spec
  themes/*.json         # 6 palettes + fonts → CSS custom properties
src/                    # EDITABLE TEMPLATES (one per prop)
  cards/                #   resource, action, character, equipment, card-back (poker 63×88)
  dice/                 #   d6 isometric + d6 flat net
  pawns/                #   meeple (primitive-composed — head/arms/base all editable)
  tokens/               #   currency chip
  animated/             #   chip-bob, d6-tumble, gem-pulse (see the svg-art-production skill)
scripts/
  build.mjs             # pipeline: templates → themed assets → nets → boards → registry → manifest → site
  registry.mjs          # shadcn registry: dist/registry.json + dist/r/*.json (JSX, themeVars prop)
  impose.mjs            # A4 9-up print sheets (style-scoped nested svg instances)
  lib/theme.mjs         # theme loading → CSS var strings
  lib/svg.mjs           # placeholder injection, id namespacing, svgo (optional)
  lib/boards.mjs        # hex board generator
  lib/polyhedra.mjs     # Platonic solids + hinge unfolding + SAT overlap-checked net search
  lib/gallery.mjs       # self-contained gallery page
  dev/                  # net debugging tools (debug-net, check-d12, zoom-test)
dist/                   # COMMITTED — the published library
  svg/...  print/...  manifest.json  gallery/index.html
.opencode/skills/
  svg-art-production/   # the reusable skill encoding this pipeline (validator + screenshot scripts)
```

## Editing recipes

**Recolor without code** — open any file in `dist/svg/`, edit the variables in the root `style`
attribute. Every layer references them. Inkscape (Edit XML), any text editor, or the browser DevTools.

**Add a theme** — copy `tokens/themes/minimal.json`, tweak values, `npm run sheets`. Done — cards,
dice, nets, meeple, chip, boards, print sheets all re-theme automatically.

**Add a card type** — duplicate `src/cards/resource.svg`, keep the `<style>` variable usage,
reshape groups. The build picks it up automatically (name → file, `data-type`, `data-title`).

**Swap artwork** — card content lives in named groups: `card-face`, `title-band`, `cost`,
`art-slot` (`data-slot="art"` / `"portrait"` / `"icon"`), `type-strip`, `text-box`, `footer`.
Drop your art inside the slot group and clip it to the slot rect — the chrome stays editable.

**Debug print guides** — set `data-debug="on"` on any card root: safe-zone outlines appear.

**Query dice nets programmatically** — every net face has `id="face-<value>"`; the d20 net exposes
all 20 faces by value for scripting (e.g. highlighting results in a webapp).

**Use a prop in your app** — `<img src>`/CSS background for fixed props; inline the markup when
you want to re-theme at runtime (set the CSS vars from your own JS — one attribute).

## Dice nets — how they're made

`scripts/lib/polyhedra.mjs` defines the four Platonic solids by exact vertex coordinates
(tetrahedron, octahedron, icosahedron, dodecahedron in dual-consistent chirality), derives
faces from plane normals, then **unfolds a spanning tree across real hinge edges**. Tree search
(roots × BFS/DFS orderings) keeps going until the separating-axis test proves no two faces
overlap, so every emitted net is guaranteed assembleable. Face numbering honors the convention
"opposite faces sum to N+1" (d8: 9, d12: 13, d20: 21). Printed at 100%, edges: d4 20 mm,
d8 18 mm, d12 12 mm, d20 16 mm. Glue-free fold tabs are left to the assembler (they're a
personal preference; nets include fold-dashes for every hinge).

## Print notes

- Digital output is the exact trim size. Sheets in `dist/print/` impose 9 cards on A4 with
  crop marks — print at **100%** (never "fit to page"), cut on the dashed trim.
- Standalone files: add 3 mm bleed when imposing your own sheets (see `tokens/base.json` → `print`),
  keep text 3 mm inside trim (`data-debug="on"` shows the guide), 300 DPI.
- PDF/PNG export: `inkscape file.svg --export-pdf=out.pdf` or `resvg --dpi 300 file.svg out.png`.
- The `bw-pnp` theme + d6/d8/d12/d20/d4 nets + A4 sheets form a complete print-and-play starter kit.

## Conventions (please keep them)

> This repo ships its own working set: `.opencode/skills/svg-art-production/` (an OpenCode skill
> documenting the whole doctrine + geometry, with `scripts/check-svg.mjs` for mechanical validation
> and `scripts/screenshot.mjs` for visual review). Before considering any asset change done:
> `node .opencode/skills/svg-art-production/scripts/check-svg.mjs dist` → 0 errors.

- `data-category` / `data-type` / `data-title` on the root — the build + gallery read them.
- `{{THEME_VARS}}` appears **once**, in the root `style` attribute. Never write it inside comments
  (the substituted `--var:` pairs would create illegal `--` sequences in XML comments).
- Layers get semantic ids (`text-box`), slots get `data-slot="…"`. Build-generated files get ids
  namespaced (`id="gem--resource-minimal"`) purely to allow collision-free inlining; the semantic
  part stays readable.
- Colors: always via `var(...)`; no hard-coded fills outside structural helpers (`#e91e63` guides).
- Every emitted SVG carries `role="img"` plus a leading `<title>` for its accessible name. The build
  stamps it from the catalog (`scripts/lib/a11y.mjs`), so `data-title` stays the single source of
  truth; `npm run check:a11y` enforces it over `dist/`.

## Roadmap ideas

- More card sizes (bridge, tarot, mini) — needs one layout pass per template, then it themes free
- d10/d10% (trapezohedron) nets; more pawn silhouettes (knight, token standees)
- Board generators: square grid, race track, modular tile edges with connector system
- A tiny `makeCard({theme, type, data})` JS API + React components generated via SVGR
- Package exports (`main`/`exports`/`files`) and a tagged release for the kit
