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

/** Circular board: concentric rings cut into radial sectors (a polar grid),
 *  with a start hub and numbered outer cells. 1 unit = 1 mm. */
export function circularBoardSvg(vars, { rings = 3, sectors = 12, hub = 10, ring = 11, gap = 1, m = 5 } = {}) {
  const R = hub + ring * rings
  const size = (R + m) * 2
  const cx = size / 2, cy = size / 2
  const step = (Math.PI * 2) / sectors
  const a0 = -Math.PI / 2
  const pt = (r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)]
  const f = (v) => v.toFixed(2)
  const wedge = (r0, r1, start, end) => {
    const [x0, y0] = pt(r1, start), [x1, y1] = pt(r1, end)
    const [x2, y2] = pt(r0, end), [x3, y3] = pt(r0, start)
    const large = end - start > Math.PI ? 1 : 0
    return `M ${f(x0)} ${f(y0)} A ${f(r1)} ${f(r1)} 0 ${large} 1 ${f(x1)} ${f(y1)} ` +
      `L ${f(x2)} ${f(y2)} A ${f(r0)} ${f(r0)} 0 ${large} 0 ${f(x3)} ${f(y3)} Z`
  }

  const cells = []
  for (let i = 0; i < rings; i++) {
    const r0 = hub + i * ring
    const r1 = r0 + ring - gap
    for (let j = 0; j < sectors; j++) {
      const start = a0 + j * step
      const end = start + step
      const alt = (i + j) % 2 === 1
      const special = i === rings - 1 && j === 0
      const cls = special ? 'gold' : alt ? 'alt' : 'plain'
      cells.push(`    <path class="cell ${cls}" d="${wedge(r0, r1, start, end)}"/>`)
    }
  }

  // numbers around the outer ring, rotated to face outward
  const labels = []
  for (let j = 0; j < sectors; j++) {
    const a = a0 + (j + 0.5) * step
    const r = hub + (rings - 1) * ring + (ring - gap) / 2
    const [x, y] = pt(r, a)
    const deg = ((a + Math.PI / 2) * 180) / Math.PI
    labels.push(`    <g transform="translate(${f(x)} ${f(y)}) rotate(${f(deg)})"><text class="num">${j + 1}</text></g>`)
  }

  const star = []
  for (let k = 0; k < 10; k++) {
    const rr = k % 2 ? hub * 0.28 : hub * 0.62
    const a = a0 + (k * Math.PI) / 5
    star.push(`${f(cx + rr * Math.cos(a))},${f(cy + rr * Math.sin(a))}`)
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- bgg · GENERATED · circular polar board, ${rings} rings x ${sectors} sectors, 1 unit = 1 mm -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(size)} ${f(size)}" width="${f(size)}mm" height="${f(size)}mm"
     class="bgg-board" data-category="boards" data-type="circular-board"
     data-title="Circular Board ${rings}x${sectors}" data-debug="off" style="${vars}">
  <style>
    .cell    { stroke: var(--ink); stroke-width: .45; }
    .plain   { fill: var(--paper); }
    .alt     { fill: var(--secondary); }
    .gold    { fill: var(--gold); }
    .hub     { fill: var(--primary); stroke: var(--gold); stroke-width: .8; }
    .hub-star { fill: var(--gold); }
    .hub-label { font-family: var(--font-display); font-size: 2.6px; font-weight: 700; letter-spacing: .7px; fill: var(--on-primary); text-anchor: middle; }
    .num     { font-family: var(--font-display); font-size: 2.4px; font-weight: 700; fill: var(--ink-soft); text-anchor: middle; dominant-baseline: middle; }
    .rim     { fill: none; stroke: var(--ink); stroke-width: .8; }
  </style>
  <g id="circular-board">
${cells.join('\n')}
    <circle class="rim" cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}"/>
    <circle class="hub" cx="${f(cx)}" cy="${f(cy)}" r="${f(hub)}"/>
    <polygon class="hub-star" points="${star.join(' ')}"/>
    <text class="hub-label" x="${f(cx)}" y="${f(cy + hub - 2.2)}">START</text>
${labels.join('\n')}
  </g>
</svg>
`
}

/** Hexagonal hive board: a big hexagon made of small hex tiles (radius n rings),
 *  terrain assigned deterministically, throne at the center. 1 unit = 1 mm. */
export function hexHiveSvg(vars, { n = 4, r = 5, m = 4 } = {}) {
  const h = Math.sqrt(3) * r
  const hex = [
    [r, 0], [r / 2, h / 2], [-r / 2, h / 2],
    [-r, 0], [-r / 2, -h / 2], [r / 2, -h / 2],
  ].map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')

  const cells = []
  for (let q = -n; q <= n; q++) {
    const rMin = Math.max(-n, -q - n)
    const rMax = Math.min(n, -q + n)
    for (let rr = rMin; rr <= rMax; rr++) {
      const dist = (Math.abs(q) + Math.abs(rr) + Math.abs(q + rr)) / 2
      const x = 1.5 * r * q
      const y = h * (rr + q / 2)
      const v = (q * 7 + rr * 5 + q * rr * 3) % 9
      const t = dist === 0 ? 'gold' : v === 0 ? 'gold' : v < 3 ? 'forest' : 'plain'
      cells.push({ x, y, t, dist })
    }
  }
  const xs = cells.map((c) => c.x), ys = cells.map((c) => c.y)
  const minX = Math.min(...xs) - r, maxX = Math.max(...xs) + r
  const minY = Math.min(...ys) - h / 2, maxY = Math.max(...ys) + h / 2
  const width = maxX - minX + m * 2
  const height = maxY - minY + m * 2
  const dx = m - minX, dy = m - minY

  const tiles = cells.map((c) =>
    `    <use href="#hex" class="tile t-${c.t}" transform="translate(${(c.x + dx).toFixed(2)} ${(c.y + dy).toFixed(2)})"/>`)

  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- bgg · GENERATED · hexagonal hive board, radius ${n} rings, hex R=${r}mm, 1 unit = 1 mm -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width.toFixed(2)} ${height.toFixed(2)}" width="${width.toFixed(1)}mm" height="${height.toFixed(1)}mm"
     class="bgg-board" data-category="boards" data-type="hex-hive"
     data-title="Hex Hive Board ${n}" data-debug="off" style="${vars}">
  <style>
    .tile     { stroke: var(--ink); stroke-width: .45; }
    .t-plain  { fill: var(--paper); }
    .t-forest { fill: var(--secondary); }
    .t-gold   { fill: var(--gold); }
    .crown    { fill: var(--on-primary); }
  </style>
  <defs>
    <polygon id="hex" points="${hex}"/>
  </defs>
  <g id="hex-hive">
${tiles.join('\n')}
    <path class="crown" transform="translate(${(dx).toFixed(2)} ${(dy).toFixed(2)})"
          d="M -3 1.5 -2.2 -2.2 -0.7 -0.6 0 -3 0.7 -0.6 2.2 -2.2 3 1.5 Z"/>
  </g>
</svg>
`
}
