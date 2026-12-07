#!/usr/bin/env node
/**
 * impose.mjs — A4 N-up imposition sheets from built card assets.
 *
 * Reads dist/manifest.json, takes the four card fronts per theme, cycles
 * them 9-up (3x3) on 210x297mm pages with dashed trim outlines and solid
 * crop marks, and writes self-contained SVG sheets to dist/print/.
 * Each card is embedded as a nested <svg> with its own theme variables
 * and scoped styles, so the sheet is one standalone, print-ready file.
 *
 * Usage: npm run build && npm run impose      (or: npm run sheets)
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { namespaceIds } from './lib/svg.mjs'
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
const SHEET = {
  w: 210, h: 297, cols: 3, rows: 3, gap: 4, top: 12,
  card: { w: 63, h: 88 },
  markLen: 2.5, markOff: 1.2,
}
const marginX = (SHEET.w - (SHEET.cols * SHEET.card.w + (SHEET.cols - 1) * SHEET.gap)) / 2

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Prepare a built card SVG for embedding at (x, y) on the sheet. */
function embed(asset, idx, x, y) {
  let s = readFileSync(join(DIST, asset.file), 'utf8').replace(/^<\?xml[^>]*\?>\s*/, '')
  s = namespaceIds(s, `inst${idx}`)                       // ids unique per instance
  s = s.replace('class="', `class="ic${idx} `)            // scope tag on the card root
  s = s.replace(
    /width="([\d.]+)mm" height="([\d.]+)mm"/,
    `x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="$1" height="$2"`,
  )
  // Scope every CSS rule to this instance (styles would otherwise collide across cards)
  s = s.replace(/<style>([\s\S]*?)<\/style>/, (m, css) =>
    `<style>${css.replace(/([^\r\n{}]+)\{/g, (mm, sel) =>
      `${sel.split(',').map((p) => `.ic${idx} ${p.trim()}`.trim()).join(', ')} {`,
    )}</style>`)
  return s
}

function cellCornerMarks(x, y) {
  const { card: c, markLen: L, markOff: O } = SHEET
  const seg = (x1, y1, x2, y2) =>
    `    <line class="mark" x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}"/>`
  return [
    seg(x - O - L, y - O, x - O, y - O), seg(x - O, y - O - L, x - O, y - O),
    seg(x + c.w + O, y - O, x + c.w + O + L, y - O), seg(x + c.w + O, y - O - L, x + c.w + O, y - O),
    seg(x - O - L, y + c.h + O, x - O, y + c.h + O), seg(x - O, y + c.h + O, x - O, y + c.h + O + L),
    seg(x + c.w + O, y + c.h + O, x + c.w + O + L, y + c.h + O), seg(x + c.w + O, y + c.h + O, x + c.w + O, y + c.h + O + L),
  ].join('\n')
}

mkdirSync(join(DIST, 'print'), { recursive: true })
const themes = loadThemes(ROOT)
const printAssets = []

for (const theme of themes) {
  const fronts = manifest.assets.filter(
    (a) => a.category === 'cards' && a.theme.id === theme.id && a.type !== 'card-back',
  )
  if (!fronts.length) continue

  const cells = [], cards = [], trims = [], marks = []
  for (let i = 0; i < SHEET.cols * SHEET.rows; i++) {
    const col = i % SHEET.cols
    const row = Math.floor(i / SHEET.cols)
    const x = marginX + col * (SHEET.card.w + SHEET.gap)
    const y = SHEET.top + row * (SHEET.card.h + SHEET.gap)
    const asset = fronts[i % fronts.length]
    cards.push(`  <g id="cell-${i}" data-asset="${asset.id}">\n${embed(asset, i, x, y)}\n  </g>`)
    trims.push(`    <rect class="trim" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${SHEET.card.w}" height="${SHEET.card.h}" rx="3"/>`)
    marks.push(cellCornerMarks(x, y))
    cells.push({ x, y, asset: asset.id })
  }

  const id = `a4-cards--${theme.id}`
  const rel = `print/${id}.svg`
  const sheet = `<?xml version="1.0" encoding="UTF-8"?>
<!-- bgg · GENERATED · A4 9-up imposition sheet · theme: ${esc(theme.name)} · 1 unit = 1 mm.
     Print at 100% (no "fit to page"), then cut along dashed trim outlines. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SHEET.w} ${SHEET.h}" width="${SHEET.w}mm" height="${SHEET.h}mm"
     class="bgg-sheet" data-category="print" data-type="a4-cards"
     data-title="A4 Card Sheet" data-debug="off">
  <style>
    .page { fill:#ffffff; stroke:#cccccc; stroke-width:.4 }
    .trim { fill:none; stroke:#e0504a; stroke-width:.3; stroke-dasharray:2 1.2 }
    .mark { stroke:#333333; stroke-width:.3 }
    .lbl  { font-family:'Segoe UI', Arial, sans-serif; font-size:3.4px; fill:#777777 }
  </style>
  <rect class="page" x="0" y="0" width="${SHEET.w}" height="${SHEET.h}"/>
  <g id="cards">
${cards.join('\n')}
  </g>
  <g id="trim-lines">
${trims.join('\n')}
  </g>
  <g id="crop-marks">
${marks.join('\n')}
  </g>
  <text class="lbl" x="${marginX.toFixed(1)}" y="291.5">board-game-props · ${esc(theme.name)} · 9-up 63x88 mm · print at 100% · cut along dashed trim</text>
</svg>
`
  writeFileSync(join(DIST, rel), sheet)
  printAssets.push({
    id,
    category: 'print',
    type: 'a4-cards',
    title: `A4 Card Sheet · ${theme.name}`,
    theme: { id: theme.id, name: theme.name },
    size: 'A4',
    dims: `${SHEET.w} x ${SHEET.h} mm`,
    file: rel,
    bytes: sheet.length,
    optimized: false,
    cells,
  })
  console.log(`  sheet → dist/${rel}`)
}

// refresh manifest + gallery so the sheets appear alongside everything else
const allAssets = [...manifest.assets, ...printAssets]
writeFileSync(
  MANIFEST_PATH,
  JSON.stringify({ generated: new Date().toISOString(), count: allAssets.length, assets: allAssets }, null, 2),
)
buildGallery(DIST, allAssets, themes)
console.log(`  gallery refreshed with ${printAssets.length} print sheets.`)
