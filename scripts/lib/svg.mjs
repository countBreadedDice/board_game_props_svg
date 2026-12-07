/** Replace the {{THEME_VARS}} placeholder with a CSS declaration string. */
export function injectVars(markup, vars) {
  if (!markup.includes('{{THEME_VARS}}')) {
    throw new Error('template is missing the {{THEME_VARS}} placeholder')
  }
  return markup.replaceAll('{{THEME_VARS}}', vars)
}

/** Namespace all ids in a file (id="gem" -> "gem--resource-minimal") and
 *  rewrite every reference (#gem in href/url()), so multiple generated
 *  SVGs can be inlined into one HTML document without collisions. */
export function namespaceIds(markup, ns) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const rename = (seg) => {
    let out = seg
    const ids = [...new Set([...seg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]))]
    for (const id of ids) {
      const fresh = `${id}--${ns}`
      out = out.replace(new RegExp(`\\bid="${esc(id)}"`, 'g'), `id="${fresh}"`)
      out = out.replace(new RegExp(`#${esc(id)}(?![-\\w])`, 'g'), `#${fresh}`)
    }
    return out
  }
  // Rename inside markup segments only; leave <!-- comments --> untouched so
  // documentation stays readable (and no illegal "--" can appear in them).
  return markup
    .split(/(<!--[\s\S]*?-->)/)
    .map((seg) => (seg.startsWith('<!--') ? seg : rename(seg)))
    .join('')
}

/** Extract template metadata from root element data-* attributes. */
export function readMeta(markup) {
  const attr = (name) => (markup.match(new RegExp(`data-${name}="([^"]*)"`)) || [])[1] || ''
  const w = (markup.match(/width="([\d.]+)mm"/) || [])[1]
  const h = (markup.match(/height="([\d.]+)mm"/) || [])[1]
  return {
    type: attr('type'),
    title: attr('title'),
    category: attr('category'),
    size: attr('size') || (w && h ? `${w}x${h}mm` : ''),
    dims: w && h ? `${w} x ${h} mm` : '',
  }
}

/** True when SVGO was found and actually ran during this build. */
export function svgoActive() {
  return Boolean(svgoModule) && svgoModule !== null
}

/** Minify/normalize with SVGO when the optional dependency is installed;
 *  otherwise pass the markup through untouched. cleanupIds and
 *  minifyStyles are disabled: readable ids/styles ARE the product here. */
let svgoModule
export async function optimize(markup) {
  if (svgoModule === null) return markup
  if (!svgoModule) {
    try {
      ;({ default: svgoModule } = await import('svgo'))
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
          removeViewBox: false,
          inlineStyles: false,
        },
      },
    },
  ],
}
