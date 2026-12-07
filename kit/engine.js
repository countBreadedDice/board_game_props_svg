/**
 * engine.js — minimal internal game engine: state, turns, seeded randomness,
 * action log, subscriptions. Deliberately tiny: no phases/win-conditions DSL —
 * rules live in your code; this provides the trustworthy substrate.
 */
import { makeRng } from './rng.js';

export class Game {
  constructor({ seed, players, state } = {}) {
    this.players = (players && players.length) ? players : ['P1', 'P2'];
    this.seed = seed === undefined || seed === null ? null : String(seed);
    this.rng = makeRng(seed);
    this._calls = 0;
    this.state = { turn: 0, current: 0, ...(state || {}) };
    this.log = [];
    this.subs = new Set();
    this.push('init', { seed: this.seed });
  }

  random() { this._calls += 1; return this.rng(); }
  get randomCalls() { return this._calls; }

  /** Record-and-return a die value. Deterministic when seeded. */
  roll(faces) {
    const value = 1 + Math.floor(this.random() * faces);
    this.push('roll', { faces, value, player: this.players[this.state.current] });
    return value;
  }

  /** Object patch or (state)=>state mutator; clones, applies, notifies. */
  dispatch(mutator) {
    const prev = this.state;
    const draft = structuredClone(prev);
    this.state = typeof mutator === 'function' ? (mutator(draft) ?? draft) : Object.assign(draft, mutator);
    for (const f of this.subs) { try { f(this.state, prev); } catch { /* subscriber error isolated */ } }
    return this.state;
  }

  push(type, payload) {
    this.log.push({ seq: this.log.length, type, ...payload });
    return this.log[this.log.length - 1];
  }

  endTurn() {
    return this.dispatch((s) => { s.current = (s.current + 1) % this.players.length; s.turn += 1; });
  }

  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  get currentPlayer() { return this.players[this.state.current]; }

  /**
   * Snapshot: seed + rng position + state + log. With a seed set, fromJSON()
   * reconstructs an identical rng position → next rolls match. (Unseeded
   * games are intentionally NOT resumable — that would be cheating a fair die.)
   */
  toJSON() {
    return { seed: this.seed, calls: this._calls, players: this.players, state: this.state, log: this.log };
  }

  static fromJSON(o) {
    if (!o.seed) throw new Error('Game.fromJSON requires a seeded game');
    const g = new Game({ seed: o.seed, players: o.players, state: o.state });
    g.log = o.log.slice();
    for (let i = g._calls; i < o.calls; i++) g.random(); // burn to position
    return g;
  }
}
