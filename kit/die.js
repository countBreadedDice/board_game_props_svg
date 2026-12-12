/**
 * die.js — <bg-die faces="6|8|12|20" theme="minimal">: rolled from the outside.
 * roll() computes the value synchronously (optionally from a seeded Game),
 * then paints the tumble animation — cosmetic only, never load-bearing, so
 * replays/AI/netplay can trust the number the instant it is asked for.
 */
import { ART, MATERIALS, applyTheme } from './art.js';

const PROP_FOR = {
  2: 'd2-iso', 4: 'd4-solid', 6: 'd6-iso', 8: 'd8-solid', 10: 'd10-solid',
  12: 'd12-solid', 20: 'd20-solid', 100: 'd100-solid', 3: 'd3-iso',
};

export class BgDie extends HTMLElement {
  static get observedAttributes() { return ['faces', 'theme', 'material']; }

  connectedCallback() {
    if (!this._faces) this._faces = Number(this.getAttribute('faces')) || 6;
    this.render();
  }

  attributeChangedCallback(name, oldV, newV) {
    if (oldV === null || newV === oldV) return;
    if (name === 'faces') this._faces = Number(newV) || this._faces;
    this.render();
  }

  get faces() { return this._faces; }

  render() {
    const key = PROP_FOR[this._faces] || 'd6-iso';
    this.innerHTML = (ART[key] || ART['d6-iso']) + '<span class="bgp-readout" hidden></span>';
    const mat = this.getAttribute('material');
    applyTheme(this, mat && MATERIALS[mat] ? MATERIALS[mat].style : null);
  }

  /** roll({ game, value, ms }) → Promise<value>. value/game fix the outcome. */
  roll(opts) {
    const { game, value, ms = 900 } = opts || {};
    if (this._pending) return this._pending;
    const v = value ?? Math.floor((game ? game.random() : Math.random()) * this._faces) + 1;
    const readout = this.querySelector('.bgp-readout');
    const width = this.offsetWidth || 110;
    if (readout) {
      readout.hidden = false;
      readout.classList.add('flicker');
      readout.classList.toggle('long', String(v).length > 2);
      readout.style.fontSize = `${Math.max(12, Math.min(28, Math.round(width * 0.24)))}px`;
    }
    this.classList.remove('rolling', 'landed');
    void this.offsetWidth; // force style flush so the animation restarts
    this.classList.add('rolling');
    // cosmetic face flicker while tumbling; the final value is authoritative
    const flick = readout && setInterval(() => {
      readout.textContent = String(1 + Math.floor(Math.random() * this._faces));
    }, 70);
    this._pending = new Promise((resolve) => {
      setTimeout(() => {
        if (flick) clearInterval(flick);
        this.classList.remove('rolling');
        this.classList.add('landed');
        const r2 = this.querySelector('.bgp-readout');
        if (r2) {
          r2.classList.remove('flicker');
          r2.textContent = String(v);
          r2.hidden = false;
          r2.style.animation = 'none';
          void r2.offsetWidth;
          r2.style.animation = '';
        }
        this.dispatchEvent(new CustomEvent('bg-roll', {
          bubbles: true, composed: true, detail: { faces: this._faces, value: v },
        }));
        this._pending = null;
        resolve(v);
      }, ms);
    });
    return this._pending;
  }
}

export function registerDie() {
  if (!customElements.get('bg-die')) customElements.define('bg-die', BgDie);
}
