/**
 * board.js — <bg-board cols="8" rows="6">: interactive hex board.
 * Runtime grid in odd-q offset layout matching the generated art family
 * (flat-top hexes; axial coords via kit/hex.js). Owns cell geometry,
 * occupancy and legal-target highlighting for pawns.
 */
import { applyTheme } from './art.js';

export class BgBoard extends HTMLElement {
  static get observedAttributes() { return ['cols', 'rows', 'radius', 'theme']; }

  connectedCallback() {
    this._cells = new Map();   // "q,r" -> {q,r,x,y}
    this._occ = new Map();     // "q,r" -> pawn
    this.classList.add('bgp-board');
    this.render();
  }

  attributeChangedCallback(name, oldV, newV) {
    if (oldV !== null && oldV !== newV) this.render();
  }

  get cfg() {
    const R = Number(this.getAttribute('radius')) || 26;
    return { cols: Number(this.getAttribute('cols')) || 8, rows: Number(this.getAttribute('rows')) || 6, R };
  }

  render() {
    const { cols, rows, R } = this.cfg;
    const s3 = Math.sqrt(3);
    const m = 4;
    const w = m * 2 + 1.5 * R * (cols - 1) + 2 * R;
    const h = m * 2 + s3 * R * (rows + 0.5);
    this._cells.clear();

    // flat-top hex corners: (R cos(60k), R sin(60k))
    const poly = (cx, cy) => Array.from({ length: 6 }, (_, k) => {
      const a = (Math.PI / 3) * k;
      return `${(cx + R * Math.cos(a)).toFixed(2)},${(cy + R * Math.sin(a)).toFixed(2)}`;
    }).join(' ');

    const cells = [];
    for (let q = 0; q < cols; q++) {
      for (let row = 0; row < rows; row++) {
        const x = m + R + 1.5 * R * q;
        const y = m + (s3 * R) / 2 + s3 * R * row + (q % 2 ? (s3 * R) / 2 : 0);
        const r = row - ((q - (q & 1)) >> 1); // odd-q offset → axial
        const hazard = (q * 5 + row * 3 + q * row) % 13 === 0;
        this._cells.set(`${q},${r}`, { q, r, x, y, hazard });
        cells.push(`<polygon class="cell${hazard ? ' hazard' : ''}" data-q="${q}" data-r="${r}" points="${poly(x, y)}"/>`);
      }
    }

    this.innerHTML =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed(2)} ${h.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}">
        <g id="cells">${cells.join('')}</g>
      </svg>`;
    applyTheme(this);
    this._svg = this.querySelector('svg');
    // re-place existing pawns after rebuild
    for (const pawn of this.querySelectorAll('bg-pawn')) setTimeout(() => pawn.place(), 0);
  }

  /** css px position for a cell (accounts for responsive scaling) */
  cssFor(cell) {
    const c = this._cells.get(`${cell.q},${cell.r}`) || cell;
    if (!this._svg) return { x: 0, y: 0 };
    const vb = this._svg.viewBox.baseVal;
    const rect = this._svg.getBoundingClientRect();
    const scale = rect.width / (vb.width || 1);
    return { x: c.x * scale, y: c.y * scale };
  }

  cellAt(clientX, clientY) {
    if (!this._svg) return null;
    const rect = this._svg.getBoundingClientRect();
    const vb = this._svg.viewBox.baseVal;
    const scale = rect.width / (vb.width || 1);
    const x = (clientX - rect.left) / scale;
    const y = (clientY - rect.top) / scale;
    let best = null, bestD = Infinity;
    for (const c of this._cells.values()) {
      const d = Math.hypot(x - c.x, y - c.y);
      if (d < bestD) { bestD = d; best = c; }
    }
    return bestD <= (this.cfg.R * 0.92) ? { q: best.q, r: best.r } : null;
  }

  has(cell) { return this._cells.has(`${cell.q},${cell.r}`); }
  ownerAt(cell) { return this._occ.get(`${cell.q},${cell.r}`); }
  costOf(cell) {
    const c = this._cells.get(`${cell.q},${cell.r}`);
    return c && c.hazard ? 2 : 1;
  }
  occupy(cell, pawn) { this._occ.set(`${cell.q},${cell.r}`, pawn); }
  release(cell) { this._occ.delete(`${cell.q},${cell.r}`); }

  highlight(list, cls = 'legal') {
    this.clearHighlights();
    for (const c of list) {
      const el = this.querySelector(`.cell[data-q="${c.q}"][data-r="${c.r}"]`);
      if (el) el.classList.add(cls);
    }
  }

  clearHighlights() {
    for (const el of this.querySelectorAll('.cell.legal, .cell.invalid')) el.classList.remove('legal', 'invalid');
  }

  cellList() { return [...this._cells.values()]; }
}

export function registerBoard() {
  if (!customElements.get('bg-board')) customElements.define('bg-board', BgBoard);
}
