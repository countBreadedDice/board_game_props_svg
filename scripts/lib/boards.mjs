/** Checkerboard-style square grid sheet (chess-like), themed. */
export function squareBoardSvg(vars, { cols = 8, rows = 8, cell = 7, m = 3 } = {}) {
  const w = m * 2 + cell * cols
  const h = m * 2 + cell * rows
  const rects = []
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const dark = (c + r) % 2 === 1
    rects.push(`    <rect class="${dark ? 'dark' : 'light'}" x="${(m + c * cell).toFixed(2)}" y="${(m + r * cell).toFixed(2)}" width="${cell}" height="${cell}"/>`)
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- bgg · GENERATED · square grid ${cols}x${rows}, ${cell}mm cells, 1 unit = 1 mm -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}mm" height="${h}mm"
     class="bgg-board" data-category="boards" data-type="square-grid"
     data-title="Square Grid ${cols}x${rows}" data-debug="off" style="${vars}">
  <style>
    .light { fill: var(--paper); }
    .dark  { fill: var(--secondary); }
    .edge  { fill: none; stroke: var(--ink); stroke-width: .8; }
  </style>
  <g id="square-grid">
${rects.join('\n')}
    <rect class="edge" x="${m}" y="${m}" width="${cell * cols}" height="${cell * rows}"/>
  </g>
</svg>
`
}

/** Closed race track: ring of n cells on an ellipse (Parcheesi/monkey-island style). */
export function raceTrackSvg(vars, { cells = 28, rx = 52, ry = 34, cell = 7, m = 4 } = {}) {
  const w = (rx + cell / 2 + m) * 2
  const h = (ry + cell / 2 + m) * 2
  const cx = w / 2, cy = h / 2
  const items = []
  for (let i = 0; i < cells; i++) {
    const a = (i / cells) * Math.PI * 2 - Math.PI / 2
    const x = cx + rx * Math.cos(a)
    const y = cy + ry * Math.sin(a)
    const deg = ((a + Math.PI / 2) * 180) / Math.PI
    let cls = i === 0 ? 'start' : i % 7 === 0 ? 'bonus' : i % 2 ? 'alt' : 'plain'
    items.push(`    <g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${deg.toFixed(1)})">
      <rect class="tcell ${cls}" x="${-cell / 2}" y="${-cell / 2}" width="${cell}" height="${cell}" rx="1.6"/>
      ${i === 0 ? `<text class="cellnum" x="0" y="1.3">S</text>` : (i % 7 === 0 ? `<text class="cellnum" x="0" y="1.3">+</text>` : '')}
    </g>`)
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- bgg · GENERATED · race track ring of ${cells} cells on an ellipse, ${cell}mm steps -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}" width="${w.toFixed(1)}mm" height="${h.toFixed(1)}mm"
     class="bgg-board" data-category="boards" data-type="race-track"
     data-title="Race Track ${cells}" data-debug="off" style="${vars}">
  <style>
    .tcell { stroke: var(--ink); stroke-width: .5; }
    .plain { fill: var(--paper); }
    .alt   { fill: var(--secondary); }
    .bonus { fill: var(--gold); }
    .start { fill: var(--primary); stroke-width: .8; }
    .cellnum { font-family: var(--font-display); font-size: 2.6px; font-weight: 700; fill: var(--on-primary); text-anchor: middle; }
    .lane { fill: none; stroke: var(--ink); stroke-width: .3; stroke-dasharray: 1.5 1.5; opacity: .35; }
  </style>
  <g id="race-track">
    <ellipse class="lane" cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" rx="${rx.toFixed(2)}" ry="${ry.toFixed(2)}"/>
${items.join('\n')}
  </g>
</svg>
`
}

/** Deterministic pseudo-random terrain assignment for sample boards. */
function terrainFor(col, row) {
  const v = (col * 5 + row * 3 + col * row) % 11
  if (v === 0) return 'gold'
  if (v < 4) return 'forest'
  return 'plain'
}

/** Generate a flat-top hex-grid modular board tile sheet as SVG markup.
 *  1 unit = 1 mm, hex corner radius R mm, margins M mm. */
export function hexBoardSvg(vars, { cols = 8, rows = 6, r = 5, m = 4 } = {}) {
  const h = Math.sqrt(3) * r
  const width = m * 2 + 2 * r + 1.5 * r * (cols - 1)
  const height = m * 2 + h * (rows + 0.5)
  const hex = [
    [r, 0], [r / 2, h / 2], [-r / 2, h / 2],
    [-r, 0], [-r / 2, -h / 2], [r / 2, -h / 2],
  ].map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')

  const tiles = []
  for (let c = 0; c < cols; c++) {
    for (let row = 0; row < rows; row++) {
      const x = m + r + 1.5 * r * c
      const y = m + h / 2 + h * row + (c % 2 ? h / 2 : 0)
      tiles.push(
        `    <use href="#hex" class="tile t-${terrainFor(c, row)}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"/>`,
      )
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- bgg · GENERATED · hex board grid ${cols}x${rows}, hex R=${r}mm, 1 unit = 1 mm -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(2)} ${height.toFixed(2)}" width="${width.toFixed(1)}mm" height="${height.toFixed(1)}mm"
     class="bgg-board" data-category="boards" data-type="hex-grid"
     data-title="Hex Board ${cols}x${rows}" data-debug="off" style="${vars}">
  <style>
    .tile   { stroke: var(--ink); stroke-width: .45; }
    .t-plain  { fill: var(--paper); }
    .t-forest { fill: var(--secondary); }
    .t-gold   { fill: var(--gold); }
  </style>
  <defs>
    <polygon id="hex" points="${hex}"/>
  </defs>
  <g id="hex-grid">
${tiles.join('\n')}
  </g>
</svg>
`
}
