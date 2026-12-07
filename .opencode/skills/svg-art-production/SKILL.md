---
name: svg-art-production
description: Author, theme, validate, and ship production-grade SVG graphics and asset libraries — icons, cards, dice, boards, diagrams, print-ready sheets — plus SVG/CSS animation for web use. Use when generating SVG programmatically, setting up a template×theme pipeline, extending a props/asset library, validating SVG correctness, animating SVG in the browser, or producing print/imposition output.
---

# SVG Art & Production

Doctrine: SVG assets at production quality are **generated from templates × themes, validated mechanically, and reviewed visually** — never hand-finished as one-off files.

## The five production rules

1. **Real-world units.** Physical objects: `1 user unit = 1 mm`, and declare both: `width="63mm" height="88mm" viewBox="0 0 63 88"`. One file becomes screen-correct *and* print-true. Icon/UI art: `viewBox="0 0 24 24"`, no width/height on symbols.
2. **Theme = CSS custom properties on the root element's `style` attribute.** `style="--ink:#20242c;--paper:#fbfaf7;..."` with `fill="var(--ink)"` everywhere inside. Never `:root` blocks (they leak between inlined SVGs and win over page CSS). Never hard-coded colors except deliberate structural constants (crop marks, debug guides).
3. **Reuse via `<symbol>` + `<use>`, but stay self-contained per file.** No cross-file `<use href="other.svg#id">` — it breaks under `<img>` and CSP. Every generated asset must open standalone.
4. **Semantic, machine-traversable structure.** Named layers (`<g id="text-box">`), slot markers (`data-slot="art"`), catalog metadata on root (`data-category`, `data-type`, `data-title`). Humans find things by id; scripts find them by attribute.
5. **Everything generated gets verified before "done":** mechanical checks (`scripts/check-svg.mjs`) + a visual pass (headless browser screenshot, `scripts/screenshot.mjs`). Read your own output as an image — text overflow, stacking, and geometry errors are invisible in markup.

## Workflow

If the target repo already has a props pipeline (e.g. `scripts/build.mjs` + `tokens/themes/`), extend it — do not reinvent. Otherwise:

1. **Scaffold**: `tokens/` (base presets + one JSON per theme), `src/` templates, `scripts/` build, `dist/` output, gallery. See `references/production.md`.
2. **Author templates**: placeholder `{{THEME_VARS}}` once, in the root `style` attribute only. Follow `references/conventions.md` strictly — it lists the XML traps that break parsers (comments, entities, ids).
3. **Generate**: build script injects each theme into each template, namespaces ids (`gem--card-minimal`), optionally runs SVGO with the safe config in `references/production.md` (`cleanupIds:false`, `minifyStyles:false` — readable ids/styles ARE the product).
4. **Validate**: `node <skill-dir>/scripts/check-svg.mjs dist/` — XML well-formedness, comments, `&` escaping, duplicate/dangling ids, root conventions. Fix until zero errors.
5. **Review visually**: `node <skill-dir>/scripts/screenshot.mjs dist/gallery/index.html --window 1280,2000`, then READ the PNG. Check: text fits its containers (use the mm font-fit table in conventions), shapes overlap, themes swap correctly, geometry looks plausible. Iterate 3–5.
6. **Ship**: manifest.json + self-contained gallery + (if physical) print sheets per `references/production.md` §print.

## Hard-won pitfalls (verify each after changes)

- XML comments must never contain a `--` sequence — not the `{{THEME_VARS}}` token (substitution would inject illegal `--var:` pairs), and not hand-written CSS variable syntax like `var(--paper)` either (illegal before any substitution). Paraphrase in comments: "the paper variable". This rule bites even the person who wrote it.
- Escape `&` (and `<`) in all *generated* text/attributes: `&amp;` — theme/user names contain them constantly.
- CSS variables belong on the root `style` **attribute**, not a `:root` rule — scoping vs leakage depends on exactly this.
- `url(#id)` and `href="#id"` must match namespaced ids; a stray reference silently renders as unstyled/missing.
- SVG `<text>` never wraps. Budget widths: a capital letter ≈ `0.5–0.6 em` wide → at font-size `F` mm, a `C`-char title needs ≈ `C × 0.55 × F` mm to fit its banner — check against the container, or screenshot to confirm.
- Polyhedron hinges: map shared vertices **by vertex id**, never by position in each face's list — the two faces traverse a shared edge in opposite directions; index-matching stacks faces on top of each other.
- Overlap tests (SAT): bare point/edge contact between hinged faces is NOT overlap; use a small positive tolerance, else every valid net is rejected.
- Platonic duals must share chirality: icosa `(0,±1,±φ)` pairs with dodeca rings `(0,±φ,±1/φ)` — the mirror set silently produces degenerate faces.
- `<use>` inherits custom properties from its **original tree** in some renderers — inline content or re-declare vars at the use site for runtime theming.
- **CSS `transform` animations overwrite an element's `transform="translate(…)"` attribute** (same property — the animation wins, the object flies away). Animate a child `<g>` inside a static wrapper `<g transform>`, never the positioned element itself.
- **`transform-origin` percentages resolve against the SVG viewport unless `transform-box: fill-box`** is set — rotation/scaling pivots land in the wrong place (worse in Safari). Set both on every animated element. Details + loop/stagger recipes: `references/animation.md`.
- **Class selectors and `@keyframes` names are document-global when SVGs are inlined together** — two files defining `.body` or `@keyframes bounce` collide last-one-wins, silently restyling each other (this exact bug painted the d6 meeple-black in the playroom while every standalone file looked perfect). In this pipeline the build enforces the fix: every generated asset gets a unique scope class (`d6-iso--minimal`) on its root and all `<style>` rules auto-prefixed with it (`scopeStyles()` in `scripts/lib/svg.mjs`). Hand-written/embedded art must follow the same discipline: unique keyframe names, scoped selectors. **Subtlety that bit this project:** prefixing must be COMPOUND (`.scope.rootclass .x`) when a selector already starts with a class living on the root element — a descendant prefix (`.scope .rootclass .x`) can never match, because no element is its own ancestor; templates that style the root itself silently lose ALL their paint and fall back to default black.

## References

- `references/conventions.md` — authoring contract: root attributes, ids, comments, entities, typography sizing table, patterns/gradients with vars.
- `references/production.md` — pipeline architecture, safe SVGO config, manifest/gallery, print math (bleed, safe, imposition, crop marks), export commands (Inkscape/resvg).
- `references/geometry.md` — mm coordinate math: grids, hex layout, polyhedral-net unfolding algorithm + numbering conventions.
- `references/animation.md` — browser-side SVG/CSS motion: transform-box & wrapper gotchas, seamless loops, stagger/squash recipes, reduced-motion + print gating.
- `scripts/check-svg.mjs` — mechanical validator (zero dependencies).
- `scripts/screenshot.mjs` — headless visual capture helper (Edge/Chrome/Chromium autodetect).
