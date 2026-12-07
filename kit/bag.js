/**
 * bag.js — pure weighted-bag randomizer (no DOM), the TTS "bag of stuff".
 * draw() removes (true bag); draw({ putBack: true }) keeps contents constant.
 */
import { randInt } from './rng.js';

export class Bag {
  constructor(items = []) {
    // items: [{ label, weight? }]
    this._all = items.map((i) => ({ weight: 1, ...i }));
    this.contents = this._all.map((i) => ({ ...i }));
  }

  get size() { return this.contents.reduce((a, i) => a + i.weight, 0); }

  reset() { this.contents = this._all.map((i) => ({ ...i })); return this; }

  draw(rng, { putBack = false } = {}) {
    const total = this.size;
    if (!total) return null;
    let pick = randInt(rng, total);
    for (let i = 0; i < this.contents.length; i++) {
      pick -= this.contents[i].weight;
      if (pick < 0) {
        const label = this.contents[i].label;
        if (!putBack) {
          this.contents[i].weight -= 1;
          if (this.contents[i].weight <= 0) this.contents.splice(i, 1);
        }
        return { label };
      }
    }
    return null;
  }

  toJSON() { return { items: this._all, contents: this.contents }; }

  static fromJSON(o) {
    const b = new Bag(o.items);
    b.contents = o.contents.map((i) => ({ ...i }));
    return b;
  }
}
