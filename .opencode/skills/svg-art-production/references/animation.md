# Animating SVG in the Browser

When props move on screen (reveal effects, spinning dice, bobbing meeples, scene loops).
Everything in `conventions.md` still applies — an animated prop is still a themed, var-driven,
validated file. Animation is digital-only: print exports must show a static frame.

## The four gotchas that break most SVG animations

### 1. `transform-box: fill-box` or the origin is wrong

Percentage `transform-origin` on SVG elements historically resolves against the SVG **viewport**,
not the element (Safari and legacy Chromium behavior) — a small shape then orbits the whole
canvas. Every CSS-animated SVG element gets both:

```css
.spin { transform-box: fill-box; transform-origin: center center; }
.bounce { transform-box: fill-box; transform-origin: 50% 100%; } /* origin at contact point */
```

### 2. CSS `transform` overwrites the attribute `transform` — the "flies away" bug

`transform="translate(100,200)"` is a presentation attribute for the same CSS property. A
keyframe animating `transform` **wins the cascade**, the element snaps toward the origin, and
everything drifts off-canvas. Never animate the positioned element itself — split them:

```xml
<g transform="translate(100,200)">          <!-- static placement wrapper -->
  <g class="bouncing" style="transform-box:fill-box; transform-origin:50% 100%">
    …animated content…                     <!-- CSS owns only this transform -->
  </g>
</g>
```

Same rule when a `<use>` sits at `x/y` and is meant to move: animate a child `<g>`, not the
`use`, or position and animation fight over one property.

### 3. Seamless loops: clone-and-slide

For endless parallax/scroll: lay the layer out **twice side by side**, translate exactly one
copy-width, and always `linear` timing (any other easing jerks at the loop seam):

```css
.layer { animation: slide 12s linear infinite; }
@keyframes slide { from { transform: translateX(0); } to { transform: translateX(-2400px); } }
/* depth: far layers slower (30s), near layers faster (6s) — same keyframes, different duration */
```

### 4. Motion quality = timing structure, not extra code

- **Overlapping action**: same keyframes on trailing parts (scarf, tail, gear chain), offset with
  negative delays: `animation-delay: -0.2s` / `-0.4s` (negative = starts already in motion,
  never a dead first cycle).
- **Squash & stretch**: couple `scale` with `translateY` in one keyframe, `transform-origin` at
  the contact surface (`50% 100%` for ground). Impact = 2 adjacent keys (`45%/50%/55%`) so the
  squash is a frame, not a phase.
- **Easing**: avoid default `ease`. Bounce-ish: `cubic-bezier(0.28, 0.84, 0.42, 1)`; sway:
  `ease-in-out` + `alternate`.

## Staying compatible with the pipeline

- Keyframes live inside the SVG's own `<style>` — CSS animations run even when the file is
  loaded via `<img>` or CSS `background` (no JS inside SVG ever does; don't add any).
- **Collision discipline (gallery/inline context):** scope every rule through the root variant
  class (`.bgg-anim--chip-bob .bob {…}`, never bare `.bob`) and give each prop's `@keyframes` a
  unique name (`bobChip`, not `bounce`) — in one HTML document, class rules and keyframe names
  are global and later files overwrite earlier ones.
- Animated colors still come from variables (`fill: var(--gold)`); theme swapping keeps working.
- **Reduced motion is mandatory for production web:**
  `@media (prefers-reduced-motion: reduce) { .bouncing, .layer { animation: none } }`
- Print-safe by construction: gate with
  `@media print { .any-animated { animation: none } }` so `inkscape → PDF` exports the resting frame.
- `check-svg.mjs` validates animated files unchanged (`@keyframes` braces live inside
  `<style>`, invisible to the tag scanner). Keep `transform="…"` wrappers out of comments if
  they ever contain `--`.

## Small recipes for board props

| effect | pattern |
|---|---|
| dice tumble | wrapper at slot position; inner `<g>` keyframing `rotate(0→360deg)` + brief `scale(.92)`; `transform-origin: center` |
| card hover lift | `.card:hover .shadow { scale } .card-face { translateY(-2px) }` on the inner group |
| meeple idle bob | bounce pattern at `50% 100%`, `2.4s ease-in-out infinite alternate`, 3 meeples staggered `-0.7s / -1.4s` |
| resource pulse (gold gain) | `scale(1→1.15→1)` + `opacity(.9→1→.9)` on the gem symbol's `use` child, `alternate` |

---

*Techniques distilled and cross-browser behaviors adapted from
`github.com/liuyunlong2021-wq/SVG-skills` (svg-animation-engineer), reviewed 2026-12 — its
fixed flat-design/macaron aesthetic and no-pleasantries output directives were deliberately
excluded as they conflict with the theming doctrine above; the motion mechanics were kept
and verified against SVG/CSS spec behavior.*
