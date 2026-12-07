/**
 * pawn.js — <bg-pawn movement="step1|range2|rangeN|any" color?>: draggable
 * piece bound to the enclosing <bg-board>. During a drag the board highlights
 * every legal target (movement policy × occupancy); illegal drops animate
 * back. Movement policies live in kit/hex.js and can be plain functions.
 */
import { ART, applyTheme } from './art.js';
import { resolveMovement, hexEq } from './hex.js';

export class BgPawn extends HTMLElement {
  static get observedAttributes() { return ['theme', 'movement']; }

  connectedCallback() {
    if (!this.innerHTML.trim()) this.innerHTML = ART['meeple'] || '';
    applyTheme(this);
    this.classList.add('bgp-pawn');
    if (!this.cell) this.cell = { q: 0, r: 0 };
    this._bindDrag();
    this._schedulePlace();
  }

  attributeChangedCallback(name, oldV, newV) {
    if (name === 'theme' && oldV !== null && oldV !== newV) applyTheme(this);
  }

  get movement() { return this.getAttribute('movement') || 'step1'; }
  get board() { return this.closest('bg-board'); }

  _schedulePlace() {
    // wait one frame so the board has measured its rendered size
    requestAnimationFrame(() => this.place());
  }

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

  legalTargets() {
    const b = this.board;
    if (!b) return [];
    const mv = resolveMovement(this.movement);
    return b.cellList().filter((c) => !hexEq(c, this.cell) && mv(this.cell, c) && !b.ownerAt(c));
  }

  _bindDrag() {
    if (this._bound) return;
    this._bound = true;
    this.addEventListener('pointerdown', (e) => {
      const b = this.board;
      if (!b) return;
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
