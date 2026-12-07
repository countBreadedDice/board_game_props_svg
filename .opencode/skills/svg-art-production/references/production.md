# Production Pipeline

## Architecture: templates × themes → dist

```
tokens/base.json        # sizes/units presets, print spec
tokens/themes/*.json    # { id, name, style: { "--ink": "#…", "--font-display": "…" } }
src/<category>/*.svg    # templates, one {{THEME_VARS}} in root style attr
scripts/build.mjs       # for template × for theme: inject → namespaceIds → svgo → dist
scripts/lib/gallery.mjs # self-contained HTML preview: inlines every dist file
dist/svg/<cat>/<name>--<theme>.svg   # final, standalone, ids namespaced
dist/manifest.json                   # catalog: id, category, type, title, theme, file, dims
```

Build steps per file (all pure string transforms, no DOM needed):

1. **inject**: replace `{{THEME_VARS}}` with `Object.entries(theme.style).map(([k,v])=>`${k}:${v}`).join(';')`.
2. **scope styles**: prefix every `<style>` rule with an asset-unique class added to the root
   (`d6-iso--minimal .body { … }`) — inline-collision immunity at the source. Guards: never
   prefix `@-rules` or keyframe steps (`0%`/`from`/`to`).
3. **namespace ids**: collect ids across all code segments (a definition and its references can
   live in different comment-split segments — collecting per segment caused 72 dangling refs),
   rename `id="X"` → `X--<slug>` and rewrite `#X` references. Comments stay untouched.
4. **optimize** (optional): SVGO with a *safe* config — the default config destroys this
   architecture (mangles ids, inlines styles).

```json
{ "multipass": true, "js2svg": { "pretty": true, "indent": 2 },
  "plugins": [ { "name": "preset-default", "params": { "overrides": {
      "cleanupIds": false, "minifyStyles": false, "mergePaths": false,
      "removeViewBox": false, "inlineStyles": false } } } ] }
```

4. **validate**: `node scripts/check-svg.mjs dist/` (see SKILL.md) then visual screenshot pass.

## Gallery / catalog page

- Inline every dist SVG into one HTML: works *because* ids are namespaced and vars live on
  each root `style` attribute (no `:root` leakage). Provide filters (category/theme/search) +
  a checkerboard/white backdrop toggle — dark themes need both backdrops to judge.
- Keep it self-contained (no assets, no fetch) so it opens from `file://` and works as
  GitHub Pages root (e.g. serve `dist/`).
- `manifest.json` is the machine catalog: consumers script against `type/theme/file/dims`.

## Runtime theming for digital use

- **Static**: `<img src="…--scifi.svg">` or CSS background — zero JS, file per theme.
- **Dynamic**: inline the markup and write the var map onto the root element's `style` —
  one attribute swap re-themes the subtree. Ship a `themeVars(theme)`-style helper so apps
  generate the same strings the build does.
- **React/Vue**: SVGR turns any file into a component; vars still work since they are inline
  on the root.

## Print production

- Trim = viewBox. **Bleed 3 mm** per side (art must extend past trim; add via imposition, not
  per-card viewBox). **Safe zone 3 mm** inside trim (guide layers show it; toggle `data-debug`).
- 300 DPI raster math: `px = mm × 300 / 25.4` (63 mm → 744 px).
- Colors: screens are sRGB; CMYK conversion happens at the printer — avoid colors outside
  printable gamut for print-critical work, and ship an ink-friendly B/W theme anyway.

### N-up imposition (A4 example)

Page 210×297 mm; cards 63×88, gap 4 → cols 3 (`3·63+2·4 = 197`, margin `(210−197)/2 = 6.5`),
rows 3 (`3·88+2·4 = 272`). Per cell emit:

- the card as a **nested `<svg x y width height>`** (inheriting mm user units);
- a **dashed trim rect** at the cell;
- **crop marks** just outside: 2 lines per corner, length 2.5, offset 1.2 (total reach 3.7 < gap ✓).

When embedding prebuilt themed SVGs into one page, *scope their styles* or identical class names
collide across instances:

1. add a scope class to the root (`class="ic3 bgg-card …"`),
2. prefix every selector in each embedded `<style>` block with `.ic3 `,
3. re-namespace ids again per instance (`…--inst3`),
4. rewrite root `width="63mm" height="88mm"` → `x="…" y="…" width="63" height="88"`.

### Export commands

```
inkscape asset.svg --export-pdf=asset.pdf            # vector PDF, true size
resvg --dpi 300 asset.svg asset.png                  # 300 dpi raster
magick -background none -density 300 asset.svg out.png
```

## Release checklist

- [ ] `check-svg.mjs`: 0 errors (validity, comments, entities, ids)
- [ ] screenshot pass READ as image: overflow / stacking / theme swap / print marks
- [ ] manifest regenerated; gallery opens from `file://` with no console errors
- [ ] print sheet verified: cell count, trim at exact size, crop marks inside margins
- [ ] dist committed *or* CI-built — pick one, say which in README
