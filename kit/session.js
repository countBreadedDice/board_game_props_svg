/**
 * session.js — the board/card game session kernel: rules as data, action
 * journal, deterministic replay, bot interface. Pure logic, no DOM.
 *
 * Rules contract (an object):
 *   initial(ctx) -> state                      (may consume ctx.game randomness)
 *   apply(action, state, ctx) -> state | throws Error (validates + advances)
 *   bot?(state, seat, ctx) -> action | null    (deterministic given ctx)
 *   winner?(state) -> seatIndex | null
 *
 * ctx = { game, session } — `game` is the seeded engine (random/turns/log).
 * A session's serialize() is a complete, replayable match record:
 * Session.replay({ ...record, rules }) must reach an identical final state.
 * That property is what makes netplay, AI evaluation and "watch the replay"
 * possible — the same reason chess uses move notation.
 */
import { Game } from './engine.js';

/** Journal length between state checkpoints. Scrubbing to n replays at most
 *  this many actions instead of the whole journal. */
const CHECKPOINT_EVERY = 25;

export class Session {
  constructor({ name, rules, players, seed, game }) {
    if (!rules || typeof rules.apply !== 'function') {
      throw new Error('Session: rules.apply is required');
    }
    this.name = name || 'session';
    this.rules = rules;
    this.game = game || new Game({ seed, players: players || ['Red', 'Blue'] });
    this.players = this.game.players;
    this.journal = [];
    this.over = false;
    this.listeners = new Set();
    // ctx.random is BOUND — rules must never receive unbound method references
    this.state = rules.initial({
      game: this.game,
      session: this,
      random: () => this.game.random(),
    });
    // Derived cache only: the seed + journal remain the source of truth, so
    // checkpoints never appear in serialize(). Unseeded sessions cannot resume.
    this._checkpoints = new Map();
    this._record = true;
    if (this.game.seed) this._checkpoint(0);
  }

  /** Current seat (the game engine's turn pointer) acts. */
  act(rawAction) {
    if (this.over) throw new Error('session is over');
    const seat = this.game.state.current;
    const action = Object.freeze({ ...rawAction });
    const ctx = { game: this.game, session: this, random: () => this.game.random() };
    // validate BEFORE journaling: illegal actions leave no trace
    const next = this.rules.apply({ ...action, seat }, this.state, ctx);
    this.state = next;
    this.journal.push({ seq: this.journal.length, seat, action });
    if (this.rules.winner && this.rules.winner(this.state) != null) this.over = true;
    if (this._record && this.game.seed && this.journal.length % CHECKPOINT_EVERY === 0) {
      this._checkpoint();
    }
    for (const f of this.listeners) { try { f(this.state, action); } catch { /* isolated */ } }
    return this.state;
  }

  botTick() {
    if (this.over || !this.rules.bot) return false;
    const ctx = { game: this.game, session: this };
    const action = this.rules.bot(this.state, this.game.state.current, ctx);
    if (!action) return false;
    this.act(action);
    return true;
  }

  runBots(maxSteps = 200) {
    let steps = maxSteps;
    while (!this.over && steps-- > 0 && this.botTick()) { /* drive */ }
    return this;
  }

  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  /** Store a resumable point at `index` (default: the journal head).
   *  Derived cache only; if the state cannot be cloned, checkpointing turns
   *  itself off and stateAt falls back to a full replay. */
  _checkpoint(index = this.journal.length) {
    try {
      this._checkpoints.set(index, {
        state: this.snapshot(),
        game: structuredClone(this.game.toJSON()),
        over: this.over,
      });
    } catch {
      this._checkpoints.clear();
      this._record = false;
    }
  }

  /** Rebuild the session state as of journal entry n (0 = initial).
   *  The scrubber's primitive: any prefix of the journal is the whole truth.
   *  Resumes from the nearest checkpoint, so at most CHECKPOINT_EVERY actions
   *  are replayed regardless of journal length. */
  stateAt(n) {
    if (!this.game.seed) throw new Error('stateAt requires a seeded session');
    const target = Math.max(0, Math.min(n, this.journal.length));
    let base = 0;
    for (const idx of this._checkpoints.keys()) if (idx <= target && idx > base) base = idx;
    const cp = this._checkpoints.get(base);
    if (!cp) { // no checkpoint available: replay the prefix from scratch
      const s = new Session({ name: this.name, rules: this.rules, seed: this.game.seed, players: this.players });
      for (let i = 0; i < target; i++) s.act(this.journal[i].action);
      return s;
    }
    const s = Object.create(Session.prototype);
    s.name = this.name;
    s.rules = this.rules;
    s.game = Game.fromJSON(cp.game);
    s.players = s.game.players;
    s.state = structuredClone(cp.state);
    s.journal = this.journal.slice(0, base).map((e) => ({ ...e, action: { ...e.action } }));
    s.over = cp.over;
    s.listeners = new Set();
    s._checkpoints = new Map([...this._checkpoints].filter(([i]) => i <= target));
    s._record = false; // replay must not grow the cache
    for (let i = base; i < target; i++) s.act(this.journal[i].action);
    s._record = true;
    return s;
  }

  serialize() {
    return {
      schemaVersion: 1,
      name: this.name,
      rules: this.rules.name || this.name,
      players: this.players,
      seed: this.game.seed,
      journal: structuredClone(this.journal),
    };
  }

  /** Determinism contract: same rules + seed + journal ⇒ identical final state. */
  static replay(record, rules) {
    const s = new Session({
      name: record.name, rules, seed: record.seed, players: record.players,
    });
    for (const entry of record.journal) s.act(entry.action);
    return s;
  }

  snapshot() { return structuredClone(this.state); }
}
