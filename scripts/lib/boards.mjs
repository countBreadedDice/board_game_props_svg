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
