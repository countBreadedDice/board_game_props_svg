#!/usr/bin/env node
/**
 * impose.mjs — A4 N-up imposition sheets from built card assets, per size family.
 *
 * Reads dist/manifest.json, groups card fronts by finished size (poker,
 * landscape, mini, tarot) and lays each family on A4 with dashed trim
 * outlines and solid crop marks → dist/print/a4-<family>--<theme>.svg.
 * Each card is embedded as a nested <svg> with its own theme variables and
 * scoped styles, so one sheet is a single standalone, print-ready file.
 *
 * Usage: npm run build && npm run impose      (or: npm run sheets)
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { namespaceIds } from './lib/svg.mjs'
import { withA11y } from './lib/a11y.mjs'
import { loadThemes } from './lib/theme.mjs'
import { buildGallery } from './lib/gallery.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'dist')
const MANIFEST_PATH = join(DIST, 'manifest.json')

if (!existsSync(MANIFEST_PATH)) {
  console.error('impose: dist/manifest.json missing — run `npm run build` first.')
  process.exit(1)
}

const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'))
const SHEETS = [
  { family: 'poker', w: 63, h: 88, rx: 3, cols: 3, rows: 3 },
  { family: 'landscape', w: 88, h: 63, rx: 3, cols: 2, rows: 4 },
  { family: 'mini', w: 44, h: 67, rx: 2.5, cols: 4, rows: 4 },
  { family: 'tarot', w: 70, h: 120, rx: 4, cols: 2, rows: 2 },
]
const PAGE = { w: 210, h: 297, gap: 4, markLen: 2.5, markOff: 1.2 }

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Prepare a built card SVG for embedding at (x, y) on the sheet.
 *  Note: NO style re-scoping here anymore — the build already scopes every
 *  asset's CSS to its own class; prefixing `.icN ` again would break
 *  root-class selectors (compound vs descendant trap) and restyle nothing.
 *  Only ids must stay unique per instance. */
function embed(asset, idx, x, y) {
  let s = readFileSync(join(DIST, asset.file), 'utf8').replace(/^<\?xml[^>]*\?>\s*/, '')
  s = namespaceIds(s, `inst${idx}`)
  s = s.replace(
    /width="([\d.]+)mm" height="([\d.]+)mm"/,
    `x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="$1" height="$2"`,
  )
  return s
}

function cellCornerMarks(x, y, cw, ch) {
  const { markLen: L, markOff: O } = PAGE
  const seg = (x1, y1, x2, y2) =>
    `    <line class="mark" x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}"/>`
  return [
    seg(x - O - L, y - O, x - O, y - O), seg(x - O, y - O - L, x - O, y - O),
    seg(x + cw + O, y - O, x + cw + O + L, y - O), seg(x + cw + O, y - O - L, x + cw + O, y - O),
    seg(x - O - L, y + ch + O, x - O, y + ch + O), seg(x - O, y + ch + O, x - O, y + ch + O + L),
    seg(x + cw + O, y + ch + O, x + cw + O + L, y + ch + O), seg(x + cw + O, y + ch + O, x + cw + O, y + ch + O + L),
  ].join('\n')
}

mkdirSync(join(DIST, 'print'), { recursive: true })
const themes = loadThemes(ROOT)
const printAssets = []

for (const theme of themes) {
  for (const sheetDef of SHEETS) {
    const dims = `${sheetDef.w} x ${sheetDef.h} mm`
    const fronts = manifest.assets.filter(
      (a) => a.category === 'cards' && a.theme.id === theme.id &&
        !/back/.test(a.type) && a.dims === dims,
    )
    if (!fronts.length) continue

    const { cols, rows } = sheetDef
    const marginX = (PAGE.w - (cols * sheetDef.w + (cols - 1) * PAGE.gap)) / 2
    const top = (PAGE.h - (rows * sheetDef.h + (rows - 1) * PAGE.gap)) / 2

    const cells = [], cards = [], trims = [], marks = []
    for (let i = 0; i < cols * rows; i++) {
      const col = i % cols
      const row = Math.floor(i / cols)
      const x = marginX + col * (sheetDef.w + PAGE.gap)
      const y = top + row * (sheetDef.h + PAGE.gap)
      const asset = fronts[i % fronts.length]
      cards.push(`  <g id="cell-${i}" data-asset="${asset.id}">\n${embed(asset, i, x, y)}\n  </g>`)
      trims.push(`    <rect class="trim" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${sheetDef.w}" height="${sheetDef.h}" rx="${sheetDef.rx}"/>`)
      marks.push(cellCornerMarks(x, y, sheetDef.w, sheetDef.h))
      cells.push({ x, y, asset: asset.id })
    }

    const id = `a4-${sheetDef.family}--${theme.id}`
    const rel = `print/${id}.svg`
    const n = cols * rows
    const sheet = `<?xml version="1.0" encoding="UTF-8"?>
<!-- bgg · GENERATED · A4 ${n}-up ${sheetDef.family} sheet · theme: ${esc(theme.name)} · 1 unit = 1 mm.
     Print at 100% (no "fit to page"), then cut along dashed trim outlines. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PAGE.w} ${PAGE.h}" width="${PAGE.w}mm" height="${PAGE.h}mm"
     class="bgg-sheet" data-category="print" data-type="a4-cards"
     data-title="A4 Card Sheet" data-debug="off">
  <style>
    .page { fill:#ffffff; stroke:#cccccc; stroke-width:.4 }
    .trim { fill:none; stroke:#e0504a; stroke-width:.3; stroke-dasharray:2 1.2 }
    .mark { stroke:#333333; stroke-width:.3 }
    .lbl  { font-family:'Segoe UI', Arial, sans-serif; font-size:3.4px; fill:#777777 }
  </style>
  <rect class="page" x="0" y="0" width="${PAGE.w}" height="${PAGE.h}"/>
  <g id="cards">
${cards.join('\n')}
  </g>
  <g id="trim-lines">
${trims.join('\n')}
  </g>
  <g id="crop-marks">
${marks.join('\n')}
  </g>
  <text class="lbl" x="${marginX.toFixed(1)}" y="291.5">board-game-props · ${esc(theme.name)} · ${n}-up ${sheetDef.w}x${sheetDef.h} mm · print at 100% · cut along dashed trim</text>
</svg>
`
    const sheetWithTitle = withA11y(sheet, `A4 ${n}-up ${sheetDef.family} card sheet · ${theme.name}`)
    writeFileSync(join(DIST, rel), sheetWithTitle)
    printAssets.push({
      id,
      category: 'print',
      type: 'a4-cards',
      title: `A4 ${n}-up ${sheetDef.family} · ${theme.name}`,
      theme: { id: theme.id, name: theme.name },
      size: 'A4',
      dims: `${PAGE.w} x ${PAGE.h} mm`,
      file: rel,
      bytes: sheetWithTitle.length,
      optimized: false,
      cells,
    })
    console.log(`  sheet → dist/${rel}`)
  }
}

const allAssets = [...manifest.assets, ...printAssets]
writeFileSync(
  MANIFEST_PATH,
  JSON.stringify({ generated: new Date().toISOString(), count: allAssets.length, assets: allAssets }, null, 2),
)
buildGallery(DIST, allAssets, themes)
console.log(`  gallery refreshed with ${printAssets.length} print sheets.`)
