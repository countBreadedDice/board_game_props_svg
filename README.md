# Board Game Props — SVG Library

Highly customizable, easy-editable SVG props for board games: **cards, dice, pawns, tokens, boards, print sheets**.
Digital-first (web apps, Tabletop Simulator, streams) while staying print-capable by construction.

```
npm install        # optional: pulls in svgo for output optimization
npm run build      # generate dist/svg + gallery
npm run impose     # generate dist/print A4 sheets + refresh gallery
npm run sheets     # both in one go
npm test           # logic + DOM-layer unit tests
npm run new:game -- my-game  # scaffold a ruleset + manifest + tests
npm run check:svg  # validate every emitted SVG (after a build)
npm run check:a11y # every emitted SVG has role="img" + <title>
npm run check:html # static a11y audit of the demo pages
npm run check:kit  # smoke-test the generated headless bundle
npm run verify     # all tests + checks in one go
```

Open `dist/gallery/index.html` — the **documentation-style showcase site**: hero with live-animated
props, sidebar docs (Theming, Registry, Play), every asset in themed tiles with *Copy SVG / download /
install* actions, a **live re-theme switcher** (one attribute swap restyles every inline preview —
the architecture demonstrating itself), motion toggle, dark mode, and search. No server needed.

## Use as a package

`package.json` exposes the built artifacts to bundlers and asset pipelines:

```js
import { registerAll, Game } from 'board-game-props'   // → dist/kit/bgp.mjs (ESM)
```

- `board-game-props/bgp.js` — the classic IIFE build (`window.BGP`, works from `file://`)
- `board-game-props/headless` — pure engine/rules layer (Node-importable, no DOM)
- `board-game-props/svg/<category>/<asset>.svg` — any generated prop, e.g. `svg/tokens/chip--minimal.svg`
- `board-game-props/registry.json`, `board-game-props/manifest.json` — catalog + shadcn registry

## Install with shadcn

`npm run build` also emits a **shadcn-compatible component registry** (`dist/registry.json` +
`dist/r/*.json` — one JSX component per prop, 97 total). Serve `dist/` (GitHub Pages works) and:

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
> `https://countBreadedDice.github.io/board_game_props_svg`). GitHub Pages deploys `dist/`
> via `.github/workflows/pages.yml` (set Settings → Pages → Source to GitHub Actions once),
> so components, previews and `npx shadcn add` all work off one static folder with zero
> build infra.

## Engine & interactive kit

The SVG files stay static; behavior lives in a separate layer on top: Web Components
(`<bg-die>`, `<bg-board>`, `<bg-pawn>`, `<bg-deck>`, `<bg-table>`), a seeded game engine, a
session kernel with rules-as-data + deterministic replay, and a scriptable tabletop with
hidden information.

- **Play with it** (open from disk, no server): `dist/play/index.html`,
  `dist/dice/index.html` (physics dice tray, notation like `2d6+5`, per-die stats + fairness check),
  `dist/duel/index.html`, `dist/table/index.html`, `dist/scrub/index.html`,
  `dist/rules/index.html` (create + test rulesets)
- **Read the architecture**: [docs/engine.md](./docs/engine.md)
- **Author a ruleset**: [docs/rulesets.md](./docs/rulesets.md)
- **Kaiju/Go bridge**: [docs/kaiju-integration.md](./docs/kaiju-integration.md)

```html
<script src="kit/bgp.js"></script>            <!-- auto-registers; exposes window.BGP -->
<bg-board cols="7" rows="6"><bg-pawn movement="range2"></bg-pawn></bg-board>
<bg-die faces="20"></bg-die>
<script>
  const game = new BGP.Game({ seed: 'rematch-42' });
  document.querySelector('bg-die').roll({ game });
</script>
```

## What's in the library

**824 SVG props · 8 themes · 97 registry components · 4 print-sheet families** (32 A4 sheets).

| Category | Props |
|---|---|
| Cards (portrait) | resource, action, character, equipment, event, objective, monster, building, reference, rules, spell + card back — each in **poker 63×88, bridge 57×80, jumbo 88×122** (auto-scaled family; back also fits mini/tarot) |
| Cards (landscape) | scene, duel (Top-Trumps style stat card), mission banner, encounter + landscape back — **landscape 88×63 and bridge-landscape 80×57** |
| Cards (native) | mystic (**tarot 70×120**, arch composition) and mini resource card (**44×67**, drawn for its size, not squished) |
| Dice | full set: **d2 spindle, d3 rounded prism (Regele-style) + net, d4/d6/d8 iso views, flat faces 1–6, paper nets d4–d20 incl. percentile d100** (trapezohedron kite geometry, hinge-unfolded + overlap-proven), baked 3D renders of d4/d8/d10/d12/d20/d100 |
| Materials | six dice surface treatments — bone, pearl, obsidian, brass, jade, ruby — composed over any theme as CSS-variable packs |
| Pawns | meeple, knight, rabbit, wizard, standee (cardboard miniature with base) |
| Tokens | currency chip, gold coin, resource cube, victory star, turn-marker arrow |
| Animated | chip bob, d6 tumble spinner, gem pulse, coin spin, card flip, marker ping |
| Boards | hex grid 8×6, hex hive (radius 4), square checker grid, circular polar board (3 rings × 12 sectors), race track ring (28 cells), dice tray |
| Print | A4 sheets per size family: 9-up poker, 8-up landscape, 16-up mini, 4-up tarot — trim + crop marks |

Themes: Minimal Light, Dark Fantasy, B/W Print & Play, Kids Bright, Sci-Fi Neon, Neon Glow, Noir Crimson, Wireframe.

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
  themes/*.json         # 8 palettes + fonts → CSS custom properties
src/                    # EDITABLE TEMPLATES (one per prop)
  cards/ dice/ pawns/ tokens/ animated/ boards/
kit/                    # interactive layer: engine, session kernel, tabletop, dice roller, Web Components + tests
games/                  # game packages (game.json manifests beside their rules)
docs/                   # engine.md (engine narrative) · kaiju-integration.md (Go bridge)
scripts/
  build.mjs             # pipeline: templates → themed assets → nets → boards → registry → manifest → site
  registry.mjs          # shadcn registry: dist/registry.json + dist/r/*.json (JSX, themeVars prop)
  impose.mjs            # A4 9-up print sheets (style-scoped nested svg instances)
  lib/theme.mjs         # theme loading → CSS var strings
  lib/svg.mjs           # placeholder injection, id namespacing, svgo (optional)
  lib/a11y.mjs          # role="img" + <title> stamp for every emitted SVG
  lib/boards.mjs        # hex grid, hex hive, square, circular polar and race-track board generators
  lib/polyhedra.mjs     # Platonic solids + hinge unfolding + SAT overlap-checked net search
  lib/gallery.mjs       # self-contained gallery page
  dev/                  # net debugging tools (debug-net, check-d12, zoom-test)
dist/                   # BUILT (git-ignored) — library, manifest, gallery; deployed by CI
.github/workflows/      # ci.yml (tests/build/validate) · pages.yml (deploy dist)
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

- Digital output is the exact trim size. Sheets in `dist/print/` impose the card families on A4
  (9-up poker, 8-up landscape, 16-up mini, 4-up tarot) with crop marks — print at **100%**
  (never "fit to page"), cut on the dashed trim.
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

- More pawn silhouettes and native card layouts as the library grows
- Board generators: modular tile edges with a connector system
- A tiny `makeCard({theme, type, data})` JS API + React components generated via SVGR
- Publish the tagged package (`v0.2.0`) to npm
