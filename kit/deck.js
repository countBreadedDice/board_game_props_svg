/**
 * deck.js — pure playing-card deck logic (no DOM). Testable, serializable.
 * Cards are plain objects {id, prop?, ...anything}; the renderer decides art.
 */
import { makeRng, shuffle } from './rng.js';

export class Deck {
  constructor(cards = []) {
    this.reset(cards);
  }

  reset(cards) {
    this._all = cards.slice();
    this.stack = this._all.slice();
    this.discard = [];
    return this;
  }

  get size() { return this.stack.length; }
  peek() { return this.stack[this.stack.length - 1] || null; }

  shuffleRng(rng) { this.stack = shuffle(rng, this.stack); return this; }

  /** draw removes from stack (falls back to reshuffling discard when empty) */
  draw(rng) {
    if (!this.stack.length) {
      if (!this.discard.length) return null;
      this.stack = shuffle(rng, this.discard);
      this.discard = [];
    }
    return this.stack.pop();
  }

  burn(card) { this.discard.push(card); return this; }

  toJSON() { return { cards: this._all, stack: this.stack, discard: this.discard }; }

  static fromJSON(o) {
    const d = new Deck(o.cards);
    d.stack = o.stack.slice();
    d.discard = o.discard.slice();
    return d;
  }
}
