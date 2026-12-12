/** Replace the {{THEME_VARS}} placeholder with a CSS declaration string.
 *  Hard guard: an unresolved placeholder means the template was consumed
 *  without injection — fail loudly rather than ship a broken file. */
export function injectVars(markup, vars) {
  if (!markup.includes('{{THEME_VARS}}')) {
    throw new Error('template is missing the {{THEME_VARS}} placeholder')
  }
  const out = markup.replaceAll('{{THEME_VARS}}', vars)
  if (/\{\{[A-Z_]+\}\}/.test(out)) throw new Error('unresolved placeholder after injection')
  return out
}

/** Namespace all ids in a file (id="gem" -> "gem--resource-minimal") and
 *  rewrite every reference (#gem in href/url()), so multiple generated
 *  SVGs can be inlined into one HTML document without collisions. */
export function namespaceIds(markup, ns) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // Collect ids across ALL code segments (a definition and its references can
  // sit in different segments once comments split the file), then rename in
  // each segment; comments themselves stay untouched.
  const isComment = (seg) => seg.startsWith('<!--')
  const parts = markup.split(/(<!--[\s\S]*?-->)/)
  const ids = [...new Set(
    parts.filter((p) => !isComment(p))
      .flatMap((p) => [...p.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1])),
  )]
  return parts.map((seg) => {
    if (isComment(seg)) return seg
    let out = seg
    for (const id of ids) {
      const fresh = `${id}--${ns}`
      out = out.replace(new RegExp(`\\bid="${esc(id)}"`, 'g'), `id="${fresh}"`)
      out = out.replace(new RegExp(`#${esc(id)}(?![-\\w])`, 'g'), `#${fresh}`)
    }
    return out
  }).join('')
}

/** Extract template metadata from root element data-* attributes. */
export function readMeta(markup) {
  const attr = (name) => (markup.match(new RegExp(`data-${name}="([^"]*)"`)) || [])[1] || ''
  const w = (markup.match(/width="([\d.]+)mm"/) || [])[1]
  const h = (markup.match(/height="([\d.]+)mm"/) || [])[1]
  const sizes = attr('sizes').split(/\s+/).filter(Boolean)
  return {
    type: attr('type'),
    title: attr('title'),
    category: attr('category'),
    size: attr('size') || (w && h ? `${w}x${h}mm` : ''),
    dims: w && h ? `${w} x ${h} mm` : '',
    baseW: Number(w), baseH: Number(h),
    sizes: sizes.length ? sizes : [attr('size') || 'single'],
  }
}

/**
 * Re-render a themed base-size asset at another card size via a scale-group
 * wrapper. Intended ONLY for near-uniform aspects (poker→bridge→jumbo differ
 * <1%; squishier formats deserve native templates). viewBox/width/height/
 * data-size are rewritten; content is wrapped, not reflowed.
 */
export function rescaleSvg(markup, preset, baseW, baseH, sizeName) {
  const { w, h } = preset
  const sx = (w / baseW).toFixed(5), sy = (h / baseH).toFixed(5)
  let out = markup
    .replace(/viewBox="0 0 [\d.]+ [\d.]+"/, `viewBox="0 0 ${w} ${h}"`)
    .replace(/width="[\d.]+mm"/, `width="${w}mm"`)
    .replace(/height="[\d.]+mm"/, `height="${h}mm"`)
    .replace(/data-size="[^"]*"/, `data-size="${sizeName}"`)
  const svgStart = out.indexOf('<svg')
  const openEnd = out.indexOf('>', svgStart) + 1
  return out.slice(0, openEnd)
    + `\n  <g class="bgp-scale" transform="scale(${sx} ${sy})">`
    + out.slice(openEnd).replace(/<\/svg>\s*$/, '</g>\n</svg>\n')
}

/** True when SVGO was found and actually ran during this build. */
export function svgoActive() {
  return Boolean(svgoModule) && svgoModule !== null
}

/** Prefix every CSS rule in the file's <style> block(s) with an asset-unique
 *  class (also injected on the root svg), so inlined assets never collide:
 *  meeple's `.body` vs dice's `.body` is the canonical victim.
 *  Selector intelligence:
 *   - rules already starting at the ROOT element (first class is one of the
 *     root's own classes) get a COMPOUND prefix `.scope.rootclass …` — a
 *     descendant prefix there could never match (no element is its own ancestor)
 *   - everything else gets `.scope …` descendant prefix
 *   - at-rules and keyframe steps (%, from, to) are never prefixed. */
export function scopeStyles(markup, scopeClass) {
  const KEYFRAME_STEP = /^(?:\d+%(?:\s*,\s*\d+%)*|from|to)(?:\s*,\s*(?:from|to|\d+%))*$/;
  const rootClsM = markup.match(/<svg\b[^>]*?\sclass="([^"]*)"/);
  const rootClasses = new Set((rootClsM ? rootClsM[1] : '').split(/\s+/));
  const scoped = (rawSel) => rawSel.split(',').map((piece) => {
    const s = piece.trim();
    const first = (s.match(/^\.[\w-]+/) || [''])[0];
    if (first && rootClasses.has(first.slice(1))) return `.${scopeClass}${s}`;   // compound: same element
    return `.${scopeClass} ${s}`;                                                  // descendant
  }).join(', ');
  const out = markup.replace(/<style>([\s\S]*?)<\/style>/g, (blk, css) =>
    '<style>' + css.replace(/(^|\n|;|\})([ \t]*)([^\r\n{}@;][^{}\r\n]*?)\{/g, (mm, lead, indent, rawSel) => {
      const sel = rawSel.trim();
      if (!sel || sel.startsWith('@') || KEYFRAME_STEP.test(sel)) return mm;
      return `${lead}${indent}${scoped(sel)} {`;
    }) + '</style>');
  // put the scope class on the root svg
  if (rootClsM) return out.replace(rootClsM[0], rootClsM[0].replace(`class="`, `class="${scopeClass} `));
  return out.replace('<svg ', `<svg class="${scopeClass}" `);
}

/** Minify/normalize with SVGO when the optional dependency is installed;
 *  otherwise pass the markup through untouched. cleanupIds and
 *  minifyStyles are disabled: readable ids/styles ARE the product here. */
let svgoModule
export async function optimize(markup) {
  if (svgoModule === null) return markup
  if (!svgoModule) {
    try {
      const mod = await import('svgo')
      // svgo 3 exposed a default export; svgo 4 exposes named exports only.
      svgoModule = mod.default && mod.default.optimize ? mod.default : mod
    } catch {
      svgoModule = null
      return markup
    }
  }
  return svgoModule.optimizeSync
    ? svgoModule.optimizeSync(markup, SVGO_CONFIG).data
    : (await svgoModule.optimize(markup, SVGO_CONFIG)).data
}

const SVGO_CONFIG = {
  multipass: true,
  js2svg: { pretty: true, indent: 2 },
  plugins: [
    {
      name: 'preset-default',
      params: {
        overrides: {
          cleanupIds: false,
          minifyStyles: false,
          mergePaths: false,
          inlineStyles: false,
        },
      },
    },
  ],
}
