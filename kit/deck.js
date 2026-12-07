/**
 * deck.js — <bg-deck copies="3">: drawable stack of the card art.
 * shuffle accepts a Game for seeded, replayable shuffles; draw() pops the top
 * card with a deal animation and emits bg-draw. Pure order/state logic — the
 * cards themselves are the themed library art.
 */
import { ART, applyTheme } from './art.js';

const CARD_PROPS = ['resource', 'action', 'character', 'equipment'];

export class BgDeck extends HTMLElement {
  connectedCallback() {
    this.classList.add('bgp-deck');
    this.reset();
  }

  reset() {
    const copies = Number(this.getAttribute('copies')) || 3;
    this.stack = [];
    let id = 0;
    for (let c = 0; c < copies; c++) for (const prop of CARD_PROPS) this.stack.push({ id: id++, prop });
    this.discards = [];
    this.render();
  }

  render() {
    const card = (item, i) =>
      `<div class="bgp-card" data-id="${item.id}" style="transform:translateY(${(-i * 1.2).toFixed(1)}px) rotate(${((i % 3) - 1) * 0.8}deg)">${ART[item.prop] || ''}</div>`;
    const visible = this.stack.slice(-6).reverse(); // top card first
    this.innerHTML =
      `<div class="bgp-stack">${visible.map((it, i) => card(it, this.stack.length - 1 - this.stack.length + i)).join('')}</div>
       <div class="bgp-discard">${this.discards.slice(-3).map((it) => `<div class="bgp-card">${ART[it.prop] || ''}</div>`).join('')}</div>`;
    applyTheme(this);
  }

  /** Fisher–Yates via game.random() (seeded) when a Game is provided. */
  shuffle(opts) {
    const { game } = opts || {};
    const rnd = game ? () => game.random() : Math.random;
    const arr = this.stack;
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    this.render();
    this.dispatchEvent(new CustomEvent('bg-shuffle', { bubbles: true, composed: true, detail: { size: arr.length } }));
  }

  draw() {
    if (!this.stack.length) return null;
    const card = this.stack.pop();
    this.discards.push(card);
    this.render();
    this.dispatchEvent(new CustomEvent('bg-draw', { bubbles: true, composed: true, detail: { card } }));
    return card;
  }

  get size() { return this.stack.length; }
}

export function registerDeck() {
  if (!customElements.get('bg-deck')) customElements.define('bg-deck', BgDeck);
}
