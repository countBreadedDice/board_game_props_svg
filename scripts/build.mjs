#!/usr/bin/env node
/**
 * build.mjs — generates the themeable prop library.
 *
 *   src/<category>/<template>.svg   (templates, {{THEME_VARS}} placeholder)
 *      × tokens/themes/*.json
 *   → dist/svg/<category>/<template>--<theme>.svg   (finalized, ids namespaced)
 *   → dist/svg/boards/*.svg                          (generated hex boards)
 *   → dist/manifest.json + dist/gallery/index.html
 *
 * Usage: npm run build
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync } from 'node:fs'
import { join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadThemes, loadMaterials, themeVars } from './lib/theme.mjs'
import { injectVars, namespaceIds, readMeta, optimize, svgoActive, scopeStyles, rescaleSvg } from './lib/svg.mjs'
import { hexBoardSvg, hexHiveSvg, circularBoardSvg, squareBoardSvg, raceTrackSvg } from './lib/boards.mjs'
import { generateRegistry } from './registry.mjs'
import { generateKit } from './kit.mjs'
import { polyNetSvg } from './lib/polyhedra.mjs'
import { solidRenderSvg, RENDER_POSES } from './lib/project3d.mjs'
import { buildGallery } from './lib/gallery.mjs'
import { withA11y } from './lib/a11y.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'dist')
const TEMPLATE_DIRS = ['cards', 'dice', 'pawns', 'tokens', 'animated', 'boards']

rmSync(DIST, { recursive: true, force: true })
mkdirSync(DIST, { recursive: true })

const cfg = JSON.parse(readFileSync(join(ROOT, 'tokens', 'base.json'), 'utf8'))
const themes = loadThemes(ROOT)
const manifest = []

for (const cat of TEMPLATE_DIRS) {
  const dir = join(ROOT, 'src', cat)
  mkdirSync(join(DIST, 'svg', cat), { recursive: true })
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.svg'))) {
    const tpl = readFileSync(join(dir, file), 'utf8')
    // fail fast on the classic illegal-comment trap (SVGO's error is a stack dump)
    for (const c of tpl.matchAll(/<!--[\s\S]*?-->/g))
      if (c[0].slice(4, -3).includes('--'))
        throw new Error(`${file}: illegal "--" sequence inside XML comment`)
    const name = basename(file, '.svg')
    const meta = readMeta(tpl)
    for (const theme of themes) {
      for (const sz of meta.sizes) {
        const preset = cfg.cardSizes[sz]
        const isBase = !preset || (preset.w === meta.baseW && preset.h === meta.baseH)
        const id = isBase ? `${name}--${theme.id}` : `${name}--${sz}--${theme.id}`
        let out = injectVars(tpl, themeVars(theme))
        if (!isBase) out = rescaleSvg(out, preset, meta.baseW, meta.baseH, sz)
        out = scopeStyles(out, id)
        out = namespaceIds(out, id)
        const before = out.length
        out = await optimize(out)
        const rel = `svg/${cat}/${id}.svg`
        writeFileSync(join(DIST, rel), out)
        const tw = isBase ? meta.baseW : preset.w
        const th = isBase ? meta.baseH : preset.h
        manifest.push({
          id,
          category: cat,
          type: meta.type,
          title: isBase ? meta.title || name : `${meta.title || name} · ${sz}`,
          theme: { id: theme.id, name: theme.name },
          size: isBase ? meta.size : sz,
          dims: `${tw} x ${th} mm`,
          file: rel,
          bytes: out.length,
          optimized: before !== out.length,
        })
      }
    }
  }
}

// Polyhedral dice nets: d4 / d8 / d10 / d12 / d20 unfolded + overlap-checked,
// plus the d100 percentile variant (same trapezohedron, 00-90 labels)
const PCT_LABELS = ['00', '10', '20', '30', '40', '50', '60', '70', '80', '90'];
for (const key of ['d4', 'd8', 'd10', 'd12', 'd20']) {
  for (const theme of themes) {
    const id = `${key}-net--${theme.id}`
    const { markup, dims } = polyNetSvg(key, themeVars(theme))
    const rel = `svg/dice/${id}.svg`
    writeFileSync(join(DIST, rel), namespaceIds(scopeStyles(markup, id), id))
    manifest.push({
      id,
      category: 'dice',
      type: `${key}-net`,
      title: `${key.toUpperCase()} Net (print)`,
      theme: { id: theme.id, name: theme.name },
      size: '',
      dims,
      file: rel,
      bytes: markup.length,
      optimized: false,
    })
  }
}
for (const theme of themes) {
  const id = `d100-net--${theme.id}`
  const { markup, dims } = polyNetSvg('d10', themeVars(theme), { labels: PCT_LABELS })
  const rel = `svg/dice/${id}.svg`
  writeFileSync(join(DIST, rel), namespaceIds(scopeStyles(markup, id), id))
  manifest.push({
    id, category: 'dice', type: 'd100-net',
    title: 'D100 Net (percentile)', theme: { id: theme.id, name: theme.name },
    size: '', dims, file: rel, bytes: markup.length, optimized: false,
  })
}

// 3D perspective renders (baked): Platonic + trapezohedron solids, d100 labeled
for (const key of Object.keys(RENDER_POSES)) {
  for (const theme of themes) {
    const id = `${key}-solid--${theme.id}`
    const markup = solidRenderSvg(key, themeVars(theme), RENDER_POSES[key])
    const rel = `svg/dice/${id}.svg`
    writeFileSync(join(DIST, rel), namespaceIds(scopeStyles(markup, id), id))
    manifest.push({
      id,
      category: 'dice',
      type: `${key}-solid`,
      title: `${key.toUpperCase()} (3D render)`,
      theme: { id: theme.id, name: theme.name },
      size: '',
      dims: '34 x 39 mm',
      file: rel,
      bytes: markup.length,
      optimized: false,
    })
  }
}
for (const theme of themes) {
  const id = `d100-solid--${theme.id}`
  const markup = solidRenderSvg('d10', themeVars(theme), RENDER_POSES.d10, { labels: PCT_LABELS })
  const rel = `svg/dice/${id}.svg`
  writeFileSync(join(DIST, rel), namespaceIds(scopeStyles(markup, id), id))
  manifest.push({
    id, category: 'dice', type: 'd100-solid',
    title: 'D100 (3D render, percentile)', theme: { id: theme.id, name: theme.name },
    size: '', dims: '34 x 39 mm', file: rel, bytes: markup.length, optimized: false,
  })
}

// Materials — surface treatment × dice props (rendered on the minimal theme base;
// material vars override the --mat-* chains that every die template reads)
const materials = loadMaterials(ROOT)
const minimal = themes.find((t) => t.id === 'minimal')
const matVars = (m) =>
  Object.entries({ ...minimal.style, ...m.style }).map(([k, v]) => `${k}:${v}`).join(';')
mkdirSync(join(DIST, 'svg', 'materials'), { recursive: true })

const MATERIAL_TEMPLATES = ['d6-iso', 'd4-iso', 'd8-iso', 'd2-iso', 'd3-iso']
for (const name of MATERIAL_TEMPLATES) {
  const tpl = readFileSync(join(ROOT, 'src', 'dice', `${name}.svg`), 'utf8')
  const meta = readMeta(tpl)
  for (const m of materials) {
    const id = `${name}--${m.id}`
    let out = injectVars(tpl, matVars(m))
    out = scopeStyles(out, id)
    out = namespaceIds(out, id)
    out = await optimize(out)
    const rel = `svg/materials/${id}.svg`
    writeFileSync(join(DIST, rel), out)
    manifest.push({
      id, category: 'materials', type: name, title: `${name.toUpperCase()} · ${m.name}`,
      theme: { id: 'minimal', name: 'minimal' }, size: meta.size, dims: meta.dims,
      file: rel, bytes: out.length, optimized: true, material: m.id,
    })
  }
}
for (const key of ['d10', 'd20', 'd12']) {
  for (const m of materials) {
    const id = `${key}-solid--${m.id}`
    const markup = solidRenderSvg(key, matVars(m), RENDER_POSES[key])
    const rel = `svg/materials/${id}.svg`
    writeFileSync(join(DIST, rel), namespaceIds(scopeStyles(markup, id), id))
    manifest.push({
      id, category: 'materials', type: `${key}-solid`, title: `${key.toUpperCase()} · ${m.name}`,
      theme: { id: 'minimal', name: 'minimal' }, size: '', dims: '34 x 39 mm',
      file: rel, bytes: markup.length, optimized: false, material: m.id,
    })
  }
}

mkdirSync(join(DIST, 'svg', 'boards'), { recursive: true })
const boardGenerators = [
  ['hex-grid-8x6', 'Hex Board 8x6', (tv) => hexBoardSvg(tv, { cols: 8, rows: 6, r: 5 })],
  ['hex-hive-4', 'Hex Hive Board 4', (tv) => hexHiveSvg(tv, { n: 4, r: 5 })],
  ['square-grid-8x8', 'Square Grid 8x8', (tv) => squareBoardSvg(tv, { cols: 8, rows: 8, cell: 7 })],
  ['circular-board-3x12', 'Circular Board 3x12', (tv) => circularBoardSvg(tv, { rings: 3, sectors: 12 })],
  ['race-track-28', 'Race Track 28', (tv) => raceTrackSvg(tv, { cells: 28, rx: 52, ry: 34, cell: 7 })],
]
for (const [slug, title, gen] of boardGenerators) {
  for (const theme of themes) {
    const id = `${slug}--${theme.id}`
    const svg = gen(themeVars(theme))
    const rel = `svg/boards/${id}.svg`
    writeFileSync(join(DIST, rel), namespaceIds(scopeStyles(svg, id), id))
    const dm = svg.match(/width="([\d.]+)mm" height="([\d.]+)mm"/) || [, '?', '?']
    manifest.push({
      id,
      category: 'boards',
      type: slug.replace(/-[\dx]+$/, ''),
      title,
      theme: { id: theme.id, name: theme.name },
      size: '',
      dims: `${dm[1]} x ${dm[2]} mm`,
      file: rel,
      bytes: svg.length,
      optimized: false,
    })
  }
}

// Accessibility stamp, applied uniformly to every emitted asset (templates,
// nets, 3D renders, materials, boards): role="img" + <title> from the catalog.
const assetById = new Map(manifest.map((a) => [a.id, a]))
const stampA11y = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name)
    if (entry.isDirectory()) { stampA11y(p); continue }
    if (!entry.name.endsWith('.svg')) continue
    const asset = assetById.get(basename(entry.name, '.svg'))
    const out = withA11y(readFileSync(p, 'utf8'), asset ? asset.title : basename(entry.name, '.svg'))
    writeFileSync(p, out)
    if (asset) asset.bytes = out.length
  }
}
stampA11y(join(DIST, 'svg'))

writeFileSync(
  join(DIST, 'manifest.json'),
  JSON.stringify({ generated: new Date().toISOString(), count: manifest.length, assets: manifest }, null, 2),
)
generateRegistry(DIST, manifest)
buildGallery(DIST, manifest, themes)

// GitHub Pages serves dist/ at the site root; send visitors to the gallery.
writeFileSync(join(DIST, 'index.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>Board Game Props</title>
<meta http-equiv="refresh" content="0; url=gallery/index.html"/>
<link rel="canonical" href="gallery/index.html"/>
<style>body { font: 15px/1.5 system-ui, sans-serif; margin: 40px; text-align: center; }</style>
</head>
<body>
<main>
<h1>Board Game Props</h1>
<p>Taking you to the <a href="gallery/index.html">gallery</a>…</p>
</main>
</body>
</html>
`)
generateKit()

console.log(`\n  Board Game Props build`)
console.log(`  themes      : ${themes.map((t) => t.id).join(', ')}`)
console.log(`  assets      : ${manifest.length} SVGs → dist/svg/`)
console.log(`  svgo        : ${svgoActive() ? 'enabled' : 'not installed (npm i svgo to enable)'}\n`)
console.log(`  open dist/gallery/index.html to browse.\n`)
