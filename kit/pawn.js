/**
 * pawn.js — <bg-pawn movement="step1|range2|rangeN|walkN|any" color="red|#3f87f6">
 * draggable piece bound to the enclosing <bg-board>. During a drag the board
 * highlights legal targets (policy evaluated with ctx = terrain cost × occupancy);
 * illegal drops animate back. setMovement(fn) swaps the policy at runtime
 * (race games: "walk exactly the rolled budget"); lock() freezes the piece.
 */
import { ART, applyTheme } from './art.js';
import { resolveMovement, hexEq } from './hex.js';

const PALETTE = {
  red: '#d64550', blue: '#3f87f6', green: '#34b364',
  amber: '#e5a02c', violet: '#8f5ce8', teal: '#22b8a6',
};

export class BgPawn extends HTMLElement {
  static get observedAttributes() { return ['theme', 'movement', 'color']; }

  connectedCallback() {
    if (!this.innerHTML.trim()) this.innerHTML = ART['meeple'] || '';
    this.classList.add('bgp-pawn');
    if (!this.cell) this.cell = { q: 0, r: 0 };
    this.paint();
    this._bindDrag();
    requestAnimationFrame(() => this.place());
  }

  attributeChangedCallback(name, oldV, newV) {
    if (oldV === null || oldV === newV) return;
    if (name === 'color' || name === 'theme') this.paint();
  }

  paint() {
    const c = (this.getAttribute('color') || '').trim();
    const hue = PALETTE[c.toLowerCase()] || (/^#[0-9a-fA-F]{3,8}$/.test(c) ? c : null);
    applyTheme(this, hue ? { '--primary': hue } : null);
  }

  get movement() { return this.getAttribute('movement') || 'step1'; }
  get board() { return this.closest('bg-board'); }

  place() {
    const b = this.board;
    if (!b || !this.cell) return;
    const p = b.cssFor(this.cell);
    this.style.left = `${p.x}px`;
    this.style.top = `${p.y}px`;
  }

  setCell(q, r) {
    const b = this.board;
    if (!b) { this.cell = { q, r }; return; }
    if (this._key) b.release(this._key);
    this.cell = { q, r };
    this._key = `${q},${r}`;
    b.occupy(this.cell, this);
    this.place();
  }

  dispose() {
    const b = this.board;
    if (b && this._key) b.release(this._key);
    this.remove();
  }

  /** runtime policy swap (fn(from,to,ctx) => bool); null restores the attribute */
  setMovement(fn) { this._mvFn = fn || null; }

  lock() { this._locked = true; this.classList.add('locked'); }
  unlock() { this._locked = false; this.classList.remove('locked'); }

  _ctx() {
    const b = this.board;
    return {
      pawn: this,
      board: b,
      costOf: (c) => (b.costOf ? b.costOf(c) : 1),
      isBlocked: (c) => !!b.ownerAt(c),
    };
  }

  legalTargets() {
    const b = this.board;
    if (!b) return [];
    const mv = this._mvFn || resolveMovement(this.movement);
    const ctx = this._ctx();
    return b.cellList().filter((c) => !hexEq(c, this.cell) && mv(this.cell, c, ctx) && !b.ownerAt(c));
  }

  _bindDrag() {
    if (this._bound) return;
    this._bound = true;
    this.addEventListener('pointerdown', (e) => {
      const b = this.board;
      if (!b || this._locked) return;
      e.preventDefault();
      this.setPointerCapture(e.pointerId);
      this.classList.add('dragging');
      b.highlight(this.legalTargets(), 'legal');

      const move = (ev) => {
        const rect = b.getBoundingClientRect();
        this.style.left = `${ev.clientX - rect.left}px`;
        this.style.top = `${ev.clientY - rect.top}px`;
      };
      const up = (ev) => {
        this.removeEventListener('pointermove', move);
        this.classList.remove('dragging');
        b.clearHighlights();
        const target = b.cellAt(ev.clientX, ev.clientY);
        const legal = target && this.legalTargets().some((c) => hexEq(c, target));
        const from = { ...this.cell };
        if (legal) {
          this.setCell(target.q, target.r); // releases the previous cell itself
          this.dispatchEvent(new CustomEvent('bg-move', {
            bubbles: true, composed: true, detail: { from, to: target },
          }));
        } else {
          this.classList.add('illegal-return');
          this.place();
          setTimeout(() => this.classList.remove('illegal-return'), 280);
          this.dispatchEvent(new CustomEvent('bg-move-rejected', {
            bubbles: true, composed: true, detail: { from, to: target },
          }));
        }
      };
      this.addEventListener('pointermove', move);
      this.addEventListener('pointerup', up, { once: true });
      this.addEventListener('pointercancel', () => {
        this.removeEventListener('pointermove', move);
        this.classList.remove('dragging');
        b.clearHighlights();
        this.place();
      }, { once: true });
    });
  }
}

export function registerPawn() {
  if (!customElements.get('bg-pawn')) customElements.define('bg-pawn', BgPawn);
}
