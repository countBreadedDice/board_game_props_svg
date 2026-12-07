# SVG Authoring Conventions

The contract that keeps files editable by humans *and* processable by scripts.

## Root element

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 63 88" width="63mm" height="88mm"
     class="bgg-card bgg-card--resource"
     data-category="cards" data-type="resource" data-title="Resource Card"
     data-debug="off" style="{{THEME_VARS}}">
```

- `xmlns` always. `viewBox` always. Physical props also carry `width/height` in `mm`.
- `class` = one family class (`bgg-card`) + one variant class (`bgg-card--resource`) — CSS hooks.
- `data-category` / `data-type` / `data-title` = catalog metadata; build + gallery read them.
- `style` = the only place theme variables are declared. In templates it holds exactly one
  `{{THEME_VARS}}` placeholder; the build replaces it with `--ink:#...;--paper:#...;...`.
- Optional `data-debug` toggles guide layers: `.bgg-card[data-debug="on"] .debug { opacity: 1 }`.

## Colors & fonts

- Every paintable attribute goes through a variable: `fill="var(--ink)"`, or a class rule in the
  embedded `<style>` block using vars. Structural constants (crop marks `#333`, debug guides
  `#e91e63`, page white) are the only literals allowed — comment them.
- Fonts: `font-family: var(--font-display), Georgia, serif` — always a fallback after the var.
- Gradients/patterns/`stop-color` accept `var(...)` too; theme swaps propagate into defs correctly.

## Typography fit (mm units)

Approximate cap widths: Latin caps ≈ `0.60 em`, mixed-case ≈ `0.52 em`, `letter-spacing .Xpx` adds
`0.1 × X em` per char. Rule of thumb: **container width ÷ 0.55 ÷ char count = max font-size in mm.**

| text | size | chars that fit a 63 mm card banner (with 12 mm reserved for a corner gem) |
|---|---|---|
| card title | 3.9–4.1 mm | ≈ 18 caps |
| body line | 3.6–3.9 mm | ≈ 30 chars |
| fine print / footer | 2.4 mm + ls .3 | ≈ 34 chars |
| stat labels | 2.4 mm | ≈ 8 |

Text does not wrap — break lines manually as separate `<text>` elements or `<tspan>`s. Verify
overflow by screenshot, not by math alone (font families disagree wildly).

## Layers, ids, slots

```xml
<g id="card-face">…</g>
<g id="art-slot" data-slot="art">
  <rect id="art-clip" .../>   <!-- drop user art HERE, clip to this rect -->
</g>
```

- Semantic ids in source templates: `card-face`, `title-band`, `cost`, `art-slot`, `text-box`,
  `footer`, `debug`. Stable names are API.
- Reusable shapes: `<symbol id="gem" viewBox="0 0 24 24">…</symbol>` + `<use href="#gem" width height>`.
  `<use>` positions content by the `use` element's x/y + width/height mapping the symbol viewBox.
- Generated outputs namespace every id: `id="gem--resource-minimal"` (rewrite `#gem` refs in
  `href`, `url()`, `clip-path`, `mask`, styles — and *only outside comments*, see below).
- Duplicate ids within a file are invalid; across inlined files they silently shadow each other.
  Namespacing is what makes a 100-tile gallery page render correctly.

## XML validity traps (these WILL break strict parsers like SVGO/resvg)

1. **No `--` inside `<!-- comments -->`** — ever. Template substitution that inserts CSS vars
   (`--ink:…`) into a comment makes the file illegal. Keep placeholders in attributes only;
   write comments like "the placeholder in the root style attribute", never the literal token.
2. **Escape `&` and `<` in text and attributes**: `&amp;` `&lt;`. Theme names ("Print & Play")
   are the classic offender in generated labels/captions.
3. **Attribute quotes**: double quotes, entities for `"` inside them (`&quot;`).
4. One root `<svg>`; `<?xml version="1.0" encoding="UTF-8"?>` optional but recommended for files.
5. `href` (SVG2) works everywhere modern; add `xlink:href` only for legacy Inkscape ≤1.0 targets.

## Patterns & tiles

```xml
<pattern id="lattice" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
  <rect width="7" height="7" fill="var(--paper)"/>
  <path d="M3.5.8 6.2 3.5 3.5 6.2.8 3.5Z" fill="none" stroke="var(--primary-2)" stroke-width=".55"/>
</pattern>
```
- Tile sizes in user units (mm) — `7×7` reads as 7 mm on print, looks fine at 96 dpi screen.
- Keep every pattern/gradient id namespaced like symbols; a gallery page with two files sharing
  `url(#art-bg)` resolves both against whichever appears first.

## Debug/guide layer pattern

Ship guides inside every physical prop, hidden by default:

```xml
<style>.debug{fill:none;stroke:#e91e63;stroke-width:.25;stroke-dasharray:1.2 .9;opacity:0}
.bgg-card[data-debug="on"] .debug{opacity:1}</style>
<g id="debug"><rect class="debug" x="3" y="3" width="57" height="82"/></g>
```

Same mechanism drives print-only layers elsewhere (`display: var(--print-only, none)`).
