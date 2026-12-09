(function () {
"use strict";
/* ── kit/rng.js ── */
/**
 * rng.js — reproducible randomness for the kit (engine-safe by default).
 * Seeded = deterministic (sfc32 + cyrb128 hash); unseeded = platform crypto.
 */

function hashSeed(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  const out = [];
  for (let c = 0; c < 4; c++) {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    out.push((h ^= h >>> 16) >>> 0);
  }
  return out;
}

function sfc32(a, b, c, d) {
  return function () {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    let t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 1)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    t = (t + d) | 0;
    c = (c + t) | 0;
    return (t >>> 0) / 4294967296;
  };
}

/** makeRng() → unseeded (crypto when available); makeRng('seed') → deterministic. */
function makeRng(seed) {
  if (seed === undefined || seed === null) {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(4);
      crypto.getRandomValues(buf);
      return sfc32(buf[0], buf[1], buf[2], buf[3]);
    }
    return Math.random;
  }
  return sfc32(...hashSeed(String(seed)));
}

function randInt(rng, n) {
  return Math.floor(rng() * n);
}

/** Fisher–Yates on a copy. */
function shuffle(rng, arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}


/* ── kit/hex.js ── */
/**
 * hex.js — axial coordinate math for flat-top hex boards.
 * Same geometry family as the generated art (scripts/lib/boards.mjs):
 * flat-top hexes, corner radius R, column pitch 1.5R, rows offset by half.
 */

const HEX_DIRECTIONS = [
  { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
  { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 },
];

const hexKey = (h) => `${h.q},${h.r}`;
const hexEq = (a, b) => a.q === b.q && a.r === b.r;
const hexAdd = (a, b) => ({ q: a.q + b.q, r: a.r + b.r });

function hexDistance(a, b) {
  const dq = a.q - b.q, dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

const hexNeighbor = (h, dir) => hexAdd(h, HEX_DIRECTIONS[dir]);
const hexNeighbors = (h) => HEX_DIRECTIONS.map((d) => hexAdd(h, d));

/** All hexes within radius n (inclusive). */
function hexRange(center, n) {
  const out = [];
  for (let dq = -n; dq <= n; dq++) {
    for (let dr = Math.max(-n, -dq - n); dr <= Math.min(n, -dq + n); dr++) {
      out.push(hexAdd(center, { q: dq, r: dr }));
    }
  }
  return out;
}

/** axial → pixel (flat-top). r = circumradius. */
function hexToPixel(h, r) {
  return { x: r * 1.5 * h.q, y: r * Math.sqrt(3) * (h.r + h.q / 2) };
}

function pixelToHex(x, y, r) {
  const q = (2 / 3) * x / r;
  const rs = (-1 / 3) * x / r + (Math.sqrt(3) / 3) * y / r;
  return hexRound({ q, r: rs });
}

function hexRound(h) {
  const s = -h.q - h.r;
  let rq = Math.round(h.q), rr = Math.round(h.r), rs = Math.round(s);
  const dq = Math.abs(rq - h.q), dr = Math.abs(rr - h.r), ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return { q: rq, r: rr };
}

/**
 * Dijkstra over hex neighbors with terrain costs and occupancy.
 * ctx: { isBlocked(cell), costOf(cell) → >=1, maxCost } — goal cell is exempt
 * from isBlocked (caller decides destination legality separately).
 * Returns { cost, steps, path } or null.
 */
function hexPath(from, to, ctx) {
  const { isBlocked = () => false, costOf = () => 1, maxCost = Infinity } = ctx || {};
  if (hexEq(from, to)) return { cost: 0, steps: 0, path: [from] };
  const goal = hexKey(to);
  const best = new Map([[hexKey(from), 0]]);
  const prev = new Map();
  const visited = new Set();
  const frontier = [{ cell: from, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const ck = hexKey(cur.cell);
    if (visited.has(ck)) continue;
    visited.add(ck);
    if (ck === goal) {
      const path = [cur.cell];
      let k = ck;
      while (prev.has(k)) { const pc = prev.get(k); path.unshift(pc); k = hexKey(pc); }
      return { cost: cur.cost, steps: path.length - 1, path };
    }
    for (const d of HEX_DIRECTIONS) {
      const n = hexAdd(cur.cell, d);
      const nk = hexKey(n);
      if (visited.has(nk)) continue;
      if (nk !== goal && isBlocked(n)) continue;
      const nc = cur.cost + Math.max(1, Math.round(costOf(n)));
      if (nc > maxCost) continue;
      if (!best.has(nk) || nc < best.get(nk)) {
        best.set(nk, nc); prev.set(nk, cur.cell);
        frontier.push({ cell: n, cost: nc });
      }
    }
  }
  return null;
}

/** Movement policies by name; custom policies are plain functions (from,to,ctx)=>bool. */
const MOVEMENTS = {
  step1: (from, to) => hexDistance(from, to) === 1,
  range2: (from, to) => hexDistance(from, to) <= 2 && !hexEq(from, to),
  any: () => true,
};

function resolveMovement(spec) {
  if (typeof spec === 'function') return spec;
  const known = MOVEMENTS[spec];
  if (known) return known;
  let m = /^range(\d+)$/.exec(spec || '');
  if (m) { const n = Number(m[1]); return (from, to) => hexDistance(from, to) <= n && !hexEq(from, to); }
  m = /^walk(\d+)$/.exec(spec || '');
  if (m) {
    const n = Number(m[1]);
    return (from, to, ctx) => {
      if (hexEq(from, to)) return false;
      const r = hexPath(from, to, { ...(ctx || {}), maxCost: n });
      return !!r && r.cost <= n;
    };
  }
  return MOVEMENTS.step1;
}


/* ── kit/engine.js ── */
/**
 * engine.js — minimal internal game engine: state, turns, seeded randomness,
 * action log, subscriptions. Deliberately tiny: no phases/win-conditions DSL —
 * rules live in your code; this provides the trustworthy substrate.
 */


class Game {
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


/* ── kit/zones.js ── */
/**
 * zones.js — the zone model: named piles with visibility semantics.
 *
 * A zone is plain data ({items, visibility, owner}) so it flows through the
 * journal, structuredClone, replay and the render-plan differ for free.
 * Visibility kinds:
 *   'public'   — everyone sees contents
 *   'owner'    — only the owning seat (hands)
 *   'secret'   — nobody sees contents until revealed (deck)
 *   'revealed' — was private, now shown (revealed card, open table)
 *
 * viewForSeat(zones, seat) is THE operation hidden information reduces to:
 * replace invisible contents with null placeholders that PRESERVE COUNTS —
 * so renderers and opponents can show "4 cards" without ever touching values.
 * Server-side, use this before sending any state to a seat: masking is an
 * authority responsibility, not renderer etiquette.
 */

function zonesInit(defs) {
  const z = {};
  for (const d of defs) {
    z[d.id] = { items: [], visibility: d.visibility || 'public', owner: d.owner ?? null };
  }
  return z;
}

function zoneItems(zones, id) {
  if (!zones[id]) throw new Error('no such zone: ' + id);
  return zones[id].items;
}

function zoneCount(zones, id) { return zoneItems(zones, id).length; }

function zoneGet(zones, id, index) { return zoneItems(zones, id)[index]; }

function zoneSet(zones, id, index, item) {
  if (index === 'items') { zones[id].items = item; return; }
  zoneItems(zones, id)[index] = item;
}

function zoneVisibleTo(zones, id, seat) {
  const z = zones[id];
  if (!z) return false;
  if (z.visibility === 'secret') return false;
  if (z.visibility === 'owner') return seat != null && z.owner === seat;
  return true; // public | revealed
}

/** Move one item between zones (or within, by slot index). Returns the item. */
function zoneMove(zones, from, to, item, toIndex = -1) {
  const src = zoneItems(zones, from);
  const i = src.indexOf(item);
  if (i < 0) throw new Error(`zoneMove: ${item} not in ${from}`);
  src.splice(i, 1);
  const dst = zoneItems(zones, to);
  if (toIndex >= 0) dst[toIndex] = item; else dst.push(item);
  return item;
}

/** Fisher–Yates inside one zone. */
function zoneShuffle(rng, zones, id) {
  const arr = zoneItems(zones, id);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return zones;
}

/** Deal n from one zone into several (round-robin). */
function zoneDeal(zones, from, toIds, n = 1) {
  const src = zoneItems(zones, from);
  for (let k = 0; k < n; k++) {
    for (const to of toIds) {
      if (!src.length) return;
      zoneItems(zones, to).push(src.pop());
    }
  }
}

/** The hidden-information primitive. Returns a same-shaped zones object with
 *  invisible contents replaced by nulls. Counts survive; contents don't. */
function viewForSeat(zones, seat) {
  const out = {};
  for (const id in zones) {
    const z = zones[id];
    const visible = z.visibility === 'public' || z.visibility === 'revealed'
      || (z.visibility === 'owner' && seat != null && z.owner === seat);
    out[id] = {
      visibility: z.visibility,
      owner: z.owner,
      items: visible ? z.items.slice() : z.items.map(() => null),
    };
  }
  return out;
}


/* ── kit/deck.js ── */
/**
 * deck.js — pure playing-card deck logic (no DOM). Testable, serializable.
 * Cards are plain objects {id, prop?, ...anything}; the renderer decides art.
 */


class Deck {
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


/* ── kit/bag.js ── */
/**
 * bag.js — pure weighted-bag randomizer (no DOM), the TTS "bag of stuff".
 * draw() removes (true bag); draw({ putBack: true }) keeps contents constant.
 */


class Bag {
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


/* ── kit/session.js ── */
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


/** Journal length between state checkpoints. Scrubbing to n replays at most
 *  this many actions instead of the whole journal. */
const CHECKPOINT_EVERY = 25;

class Session {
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


/* ── kit/ember-duel.js ── */
/**
 * ember-duel.js — example game v2: rules as data ON THE ZONE MODEL.
 * Eight ember cards (1–8); each player holds four; per trick both play one
 * card to their public table slot; higher wins the trick (equal: burn);
 * first to two tricks wins the match.
 *
 * State is zones + counters; hidden information is declarative (zone
 * visibility), not a rendering convention. See games/ember-duel/game.json
 * for the package manifest.
 */


const CARDS = [1, 2, 3, 4, 5, 6, 7, 8];

const EmberDuel = {
  name: 'ember-duel',
  schemaVersion: 2,
  seats: 2,
  bestOf: 2,

  initial(ctx) {
    const zones = zonesInit([
      { id: 'deck', visibility: 'secret' },
      { id: 'hand-0', visibility: 'owner', owner: 0 },
      { id: 'hand-1', visibility: 'owner', owner: 1 },
      { id: 'table', visibility: 'public' },
      { id: 'discard', visibility: 'public' },
    ]);
    zones.deck.items = CARDS.slice();
    zoneShuffle(ctx.random, zones, 'deck');
    zones['hand-0'].items = zones.deck.items.splice(0, 4);
    zones['hand-1'].items = zones.deck.items.splice(0, 4);
    zones.table.items = [null, null]; // slot index === seat
    return { zones, tricks: [0, 0], lastTrickWinner: null, matchWinner: null, taunts: 0 };
  },

  apply(action, state, ctx) {
    const s = structuredClone(state);
    if (s.matchWinner != null) throw new Error('match already won');

    if (action.type === 'taunt') { s.taunts++; return s; }
    if (action.type !== 'play') throw new Error('unknown action: ' + action.type);

    const seat = action.seat;
    const z = s.zones;
    if (z.table.items[seat] != null) throw new Error('seat already played this trick');
    const hand = z['hand-' + seat].items;
    if (!hand.includes(action.card)) throw new Error('card not in hand');

    zoneMove(z, 'hand-' + seat, 'table', action.card, seat);

    if (z.table.items[0] != null && z.table.items[1] != null) {
      const [a, b] = z.table.items;
      const w = a === b ? -1 : (a > b ? 0 : 1);
      s.lastTrickWinner = w;
      z.discard.items.push(a, b);
      z.table.items = [null, null];
      if (w >= 0) {
        s.tricks[w]++;
        if (s.tricks[w] >= EmberDuel.bestOf) s.matchWinner = w;
      }
    }
    if (s.matchWinner == null) ctx.game.endTurn();
    return s;
  },

  winner(state) { return state.matchWinner; },

  /** Bot: highest remaining card in its hand zone. */
  bot(state, seat, ctx) {
    const hand = state.zones['hand-' + seat].items;
    if (!hand.length) return null;
    return { type: 'play', card: Math.max(...hand) };
  },
};


/* ── kit/package.js ── */
/**
 * package.js — the game contract: manifests are validated at load, not
 * trusted at use. A game package = game.json (identity, players, zones,
 * actions) + a rules module implementing {initial, apply, winner?, bot?}.
 */

const VISIBILITIES = ['public', 'owner', 'secret', 'revealed'];

function loadManifest(m) {
  if (m.schemaVersion !== 1) throw new Error('manifest: unsupported schemaVersion ' + m.schemaVersion);
  for (const f of ['name', 'title', 'version', 'players', 'zones', 'actions']) {
    if (m[f] == null) throw new Error('manifest: missing field "' + f + '"');
  }
  if (m.players.min < 1 || m.players.max < m.players.min) throw new Error('manifest: bad players range');
  const ids = new Set();
  for (const z of m.zones) {
    if (!z.id) throw new Error('manifest: zone without id');
    if (ids.has(z.id)) throw new Error('manifest: duplicate zone ' + z.id);
    ids.add(z.id);
    if (!VISIBILITIES.includes(z.visibility)) throw new Error('manifest: zone ' + z.id + ' bad visibility');
    if (z.visibility === 'owner' && z.owner == null) throw new Error('manifest: owner zone without owner seat');
  }
  return m;
}

/** Validate + index manifests by name. */
function manifestRegistry(manifests) {
  const out = {};
  for (const m of manifests) {
    const v = loadManifest(m);
    out[v.name] = v;
  }
  return out;
}


/* ── kit/art.js ── */
/**
 * art.js — GENERATED by scripts/kit.mjs — do not edit by hand.
 * Minimal-theme SVG markup per prop type (single source: dist/svg), the theme
 * registry from tokens/themes, and applyTheme (CSS-variable rewrite).
 */
const THEMES = {"bw-pnp":{"name":"B/W Print & Play","style":{"--paper":"#ffffff","--primary":"#000000","--primary-2":"#1a1a1a","--secondary":"#f0f0f0","--ink":"#000000","--ink-soft":"#4d4d4d","--on-primary":"#ffffff","--gold":"#000000","--font-display":"Georgia, serif","--font-body":"Verdana, Arial, sans-serif"}},"dark-fantasy":{"name":"Dark Fantasy","style":{"--paper":"#241b12","--primary":"#6b4a1f","--primary-2":"#8a5f26","--secondary":"#3a2c18","--ink":"#e8dcc0","--ink-soft":"#a89873","--on-primary":"#f3e3b8","--gold":"#c9a227","--font-display":"Georgia, 'Palatino Linotype', serif","--font-body":"Georgia, serif"}},"kids":{"name":"Kids Bright","style":{"--paper":"#fffdf2","--primary":"#ff5d8f","--primary-2":"#7b5ce6","--secondary":"#ffe066","--ink":"#2d2a32","--ink-soft":"#8a8393","--on-primary":"#ffffff","--gold":"#ff9f1c","--font-display":"'Trebuchet MS', 'Comic Sans MS', sans-serif","--font-body":"Verdana, 'Segoe UI', sans-serif"}},"minimal":{"name":"Minimal Light","style":{"--paper":"#fbfaf7","--primary":"#1f2430","--primary-2":"#39415a","--secondary":"#dde7f2","--ink":"#20242c","--ink-soft":"#6b7280","--on-primary":"#f7f8fa","--gold":"#8a8f9c","--font-display":"'Trebuchet MS', 'Segoe UI', sans-serif","--font-body":"'Segoe UI', Arial, sans-serif"}},"noir":{"name":"Noir Crimson","style":{"--paper":"#18181d","--primary":"#2a2b33","--primary-2":"#3c3d49","--secondary":"#232329","--ink":"#d8d8de","--ink-soft":"#7d7e89","--on-primary":"#eaeaf0","--gold":"#b3162b","--font-display":"Georgia, 'Times New Roman', serif","--font-body":"'Courier New', monospace"}},"scifi":{"name":"Sci-Fi Neon","style":{"--paper":"#0d1526","--primary":"#152447","--primary-2":"#20335f","--secondary":"#12203c","--ink":"#a8dcff","--ink-soft":"#5f7fa6","--on-primary":"#d9f4ff","--gold":"#00e5ff","--font-display":"Bahnschrift, 'Segoe UI', sans-serif","--font-body":"'Segoe UI', sans-serif"}}};

const MATERIALS = {"bone":{"name":"Bone","style":{"--mat-face":"#efe8d4","--mat-face2":"#e3dac2","--mat-face3":"#d8cdb0","--mat-face4":"#cfc2a3","--mat-pip":"#3c3324","--mat-pip-inv":"#efe8d4","--mat-edge":"#5a4d38","--mat-shade":"#3c3324"}},"brass":{"name":"Brass Metal","style":{"--mat-face":"#d8b34c","--mat-face2":"#c39a33","--mat-face3":"#b08a2a","--mat-face4":"#977420","--mat-pip":"#40300b","--mat-pip-inv":"#f6e9bc","--mat-edge":"#6b5312","--mat-shade":"#40300b"}},"jade":{"name":"Jade Resin","style":{"--mat-face":"#2f9e6e","--mat-face2":"#278a5e","--mat-face3":"#1f7550","--mat-face4":"#186041","--mat-pip":"#062616","--mat-pip-inv":"#eafff4","--mat-edge":"#0c3f28","--mat-shade":"#062616"}},"obsidian":{"name":"Obsidian","style":{"--mat-face":"#23262e","--mat-face2":"#1b1e25","--mat-face3":"#2c303a","--mat-face4":"#15171c","--mat-pip":"#f2f4f8","--mat-pip-inv":"#f2f4f8","--mat-edge":"#000000","--mat-shade":"#000000"}},"pearl":{"name":"Pearl Ivory","style":{"--mat-face":"#f6f3ec","--mat-face2":"#ece7dc","--mat-face3":"#e1dbcd","--mat-face4":"#d6cebc","--mat-pip":"#2b2b33","--mat-pip-inv":"#2b2b33","--mat-edge":"#9a9482","--mat-shade":"#2b2b33"}},"ruby":{"name":"Ruby Resin","style":{"--mat-face":"#b3263f","--mat-face2":"#9c1e35","--mat-face3":"#84182b","--mat-face4":"#6d1222","--mat-pip":"#2e060f","--mat-pip-inv":"#ffe9ee","--mat-edge":"#4a0d1b","--mat-shade":"#2e060f"}}};

const GAME_MANIFESTS = {"ember-duel":{"schemaVersion":1,"name":"ember-duel","title":"Ember Duel","version":"2.0.0","players":{"min":2,"max":2},"zones":[{"id":"deck","visibility":"secret"},{"id":"hand-0","visibility":"owner","owner":0},{"id":"hand-1","visibility":"owner","owner":1},{"id":"table","visibility":"public"},{"id":"discard","visibility":"public"}],"actions":["play","taunt"],"deterministic":true,"entry":"rules.js"}};

const ART = {
  "action": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="action--minimal bgg-card bgg-card--action" data-category="cards" data-debug="off" data-size="poker" data-sizes="poker bridge jumbo" data-title="Action Card" data-type="action" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
  <title>Action Card</title>
  <style>
    .action--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .action--minimal .title { font-family: var(--font-display); font-weight: 700; font-size: 3.9px; fill: var(--on-primary); letter-spacing: .1px; text-anchor: middle; }
    .action--minimal .cost { font-family: var(--font-display); font-weight: 700; font-size: 4.4px; fill: var(--on-primary); text-anchor: middle; }
    .action--minimal .type-label { font-size: 3.1px; letter-spacing: 1.6px; fill: var(--on-primary); text-anchor: middle; }
    .action--minimal .body { font-size: 3.6px; }
    .action--minimal .flavor { font-size: 3.3px; font-style: italic; fill: var(--ink-soft); }
    .action--minimal .footer { font-size: 2.4px; letter-spacing: .3px; fill: var(--ink-soft); text-anchor: middle; }
    .action--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .action--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .5; }
    .action--minimal .banner { fill: var(--primary); stroke: var(--gold); stroke-width: .45; }
    .action--minimal .strip { fill: var(--primary-2); stroke: var(--gold); stroke-width: .35; }
    .action--minimal .panel { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .4; }
    .action--minimal .medallion { fill: var(--primary-2); stroke: var(--gold); stroke-width: .7; }
    .action--minimal .debug { fill: none; stroke: #e91e63; stroke-width: .25; stroke-dasharray: 1.2 .9; opacity: 0; }
    .action--minimal.bgg-card[data-debug=&quot;on&quot;] .debug { opacity: 1; }
  </style>
  <defs>
    <symbol id="icon-bolt--action--minimal" viewBox="0 0 24 24">
      <path fill="var(--gold)" d="M13.5 2 5 13.5h5L9 22l8.5-11.5H12Z"/>
    </symbol>
    <symbol id="cost-gem--action--minimal" viewBox="0 0 24 24">
      <path fill="var(--primary)" stroke="var(--gold)" stroke-width="1.4" d="M12 1.5 21.5 7v10L12 22.5 2.5 17V7Z"/>
    </symbol>
  </defs>
  <g id="card-face--action--minimal">
    <rect width="61" height="86" x="1" y="1" class="card-face" rx="3"/>
    <rect width="57.4" height="82.4" x="2.8" y="2.8" class="frame" rx="2"/>
  </g>
  <g id="title-band--action--minimal">
    <rect width="54" height="9.5" x="4.5" y="4" class="banner" rx="1.8"/>
    <text x="36.5" y="10.2" class="title">LIGHTNING STRIKE</text>
  </g>
  <g id="cost--action--minimal">
    <use width="11.5" height="11.5" x="3.2" y="2.8" href="#cost-gem--action--minimal"/>
    <text x="9" y="10.3" class="cost">2</text>
  </g>
  <g id="icon-slot--action--minimal" data-slot="icon">
    <circle cx="31.5" cy="30" r="11.5" class="medallion"/>
    <use width="14" height="14" x="24.5" y="23" href="#icon-bolt--action--minimal"/>
  </g>
  <g id="type-strip--action--minimal">
    <rect width="29" height="5.4" x="17" y="41" class="strip" rx="2.7"/>
    <text x="31.5" y="44.6" class="type-label">ACTION</text>
  </g>
  <g id="text-box--action--minimal">
    <rect width="53" height="29" x="5" y="48.5" class="panel" rx="1.4"/>
    <text x="7.5" y="54" class="body">Deal 3 damage to any target.</text>
    <text x="7.5" y="58.8" class="body">If it is a unit, it cannot</text>
    <text x="7.5" y="63.6" class="body">counterattack this turn.</text>
    <text x="7.5" y="72.6" class="flavor">&quot;Before they hear you coming.&quot;</text>
  </g>
  <text id="footer--action--minimal" x="31.5" y="81.6" class="footer">MATTERS OF THE REALM · 047</text>
</svg>`,
  "banner": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="88mm" height="63mm" class="banner--minimal bgg-card bgg-card--banner" data-category="cards" data-debug="off" data-size="landscape" data-sizes="landscape bridge-landscape" data-title="Mission Banner (Landscape)" data-type="banner" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 88 63">
  <title>Mission Banner (Landscape)</title>
  <style>
    .banner--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .banner--minimal .title { font-family: var(--font-display); font-weight: 700; font-size: 4.4px; fill: var(--on-primary); letter-spacing: .15px; text-anchor: middle; }
    .banner--minimal .type-label { font-size: 2.6px; letter-spacing: 2px; fill: var(--on-primary); text-anchor: middle; }
    .banner--minimal .col-hd { font-family: var(--font-display); font-weight: 700; font-size: 3px; letter-spacing: 1px; fill: var(--primary); }
    .banner--minimal .body { font-size: 2.9px; }
    .banner--minimal .footer { font-size: 2.2px; letter-spacing: .4px; fill: var(--ink-soft); text-anchor: middle; }
    .banner--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .banner--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .5; }
    .banner--minimal .banner { fill: var(--primary); stroke: var(--gold); stroke-width: .45; }
    .banner--minimal .strip { fill: var(--primary-2); }
    .banner--minimal .panel { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .4; }
    .banner--minimal .emblem { fill: var(--secondary); stroke: var(--gold); stroke-width: .6; }
    .banner--minimal .divline { stroke: var(--ink-soft); stroke-width: .3; stroke-dasharray: 1 .8; }
  </style>
  <defs>
    <symbol id="icon-flag--banner--minimal" viewBox="0 0 24 24">
      <path stroke="var(--primary)" stroke-width="2.4" d="M5 2v20"/>
      <path fill="var(--gold)" d="M6.5 3 19 6l-4.5 3.5L19 13 6.5 16Z"/>
    </symbol>
  </defs>
  <g id="card-face--banner--minimal">
    <rect width="86" height="61" x="1" y="1" class="card-face" rx="3"/>
    <rect width="82.4" height="57.4" x="2.8" y="2.8" class="frame" rx="2"/>
  </g>
  <g id="title-band--banner--minimal">
    <rect width="79" height="9" x="4.5" y="4.5" class="banner" rx="1.8"/>
    <text x="44" y="10.4" class="title">THE LONG MARCH — MISSION BRIEF</text>
  </g>
  <g id="emblem--banner--minimal" data-slot="icon">
    <circle cx="13" cy="28" r="7.5" class="emblem"/>
    <use width="11" height="11" x="8" y="21.5" href="#icon-flag--banner--minimal"/>
    <rect width="13" height="4.6" x="6.5" y="38" class="strip" rx="2.3"/>
    <text x="13" y="41.2" class="type-label">MISSION</text>
  </g>
  <g id="column-1--banner--minimal">
    <rect width="31" height="32" x="23.5" y="16.5" class="panel" rx="1.4"/>
    <text x="25.5" y="21" class="col-hd">MOVE</text>
    <text x="25.5" y="25.4" class="body">Cross the mountain pass</text>
    <text x="25.5" y="29.4" class="body">before round 8.</text>
    <text x="25.5" y="35.4" class="col-hd">SUPPLY</text>
    <text x="25.5" y="39.8" class="body">Keep 2+ goods per unit</text>
    <text x="25.5" y="43.8" class="body">or lose one at upkeep.</text>
  </g>
  <g id="column-2--banner--minimal">
    <rect width="27" height="32" x="56.5" y="16.5" class="panel" rx="1.4"/>
    <text x="58.5" y="21" class="col-hd">REWARD</text>
    <text x="58.5" y="25.4" class="body">+8 score and the pass</text>
    <text x="58.5" y="29.4" class="body">stays open for you.</text>
    <text x="58.5" y="35.4" class="col-hd">FAIL</text>
    <text x="58.5" y="39.8" class="body">Rivals gain a free</text>
    <text x="58.5" y="43.8" class="body">fort in the foothills.</text>
  </g>
  <path d="M55.7 18.5v28" class="divline"/>
  <g id="footer--banner--minimal">
    <text x="44" y="54.5" class="footer">SOLO VARIANT: REDUCE SUPPLY TO 1 GOOD PER UNIT</text>
    <text x="44" y="59" class="footer">MATTERS OF THE REALM · 118</text>
  </g>
</svg>`,
  "building": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="building--minimal bgg-card bgg-card--building" data-category="cards" data-debug="off" data-size="poker" data-sizes="poker bridge jumbo" data-title="Building Card" data-type="building" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
  <title>Building Card</title>
  <style>
    .building--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .building--minimal .title { font-family: var(--font-display); font-weight: 700; font-size: 3.9px; fill: var(--on-primary); letter-spacing: .1px; text-anchor: middle; }
    .building--minimal .type-label { font-size: 3.1px; letter-spacing: 1.6px; fill: var(--on-primary); text-anchor: middle; }
    .building--minimal .body { font-size: 3.6px; }
    .building--minimal .income { font-family: var(--font-display); font-weight: 700; font-size: 3.8px; fill: var(--on-primary); text-anchor: middle; }
    .building--minimal .cap { font-size: 2.4px; letter-spacing: .8px; fill: var(--ink-soft); text-anchor: end; }
    .building--minimal .footer { font-size: 2.4px; letter-spacing: .3px; fill: var(--ink-soft); text-anchor: middle; }
    .building--minimal .hint { font-size: 3.4px; letter-spacing: 2.5px; text-anchor: middle; fill: var(--ink-soft); opacity: .55; }
    .building--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .building--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .5; }
    .building--minimal .banner { fill: var(--primary); stroke: var(--gold); stroke-width: .45; }
    .building--minimal .strip { fill: var(--primary-2); stroke: var(--gold); stroke-width: .35; }
    .building--minimal .panel { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .4; }
    .building--minimal .art { fill: url(#art-bg--building--minimal); stroke: var(--ink); stroke-width: .55; }
    .building--minimal .pip { fill: var(--gold); stroke: var(--ink); stroke-width: .35; }
    .building--minimal .pip-off { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .35; stroke-dasharray: .8 .5; }
  </style>
  <defs>
    <linearGradient id="art-bg--building--minimal" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stop-color="var(--secondary)"/>
      <stop offset="100%" stop-color="var(--paper)"/>
    </linearGradient>
    <symbol id="icon-hall--building--minimal" viewBox="0 0 24 24">
      <path fill="var(--primary)" d="m12 2 9 6H3Z"/>
      <path fill="var(--primary-2)" d="M5 9h14v10H5Z"/>
      <path fill="var(--secondary)" d="M10 12h4v7h-4Z"/>
    </symbol>
  </defs>
  <g id="card-face--building--minimal">
    <rect width="61" height="86" x="1" y="1" class="card-face" rx="3"/>
    <rect width="57.4" height="82.4" x="2.8" y="2.8" class="frame" rx="2"/>
  </g>
  <g id="title-band--building--minimal">
    <rect width="54" height="9.5" x="4.5" y="4" class="banner" rx="1.8"/>
    <text x="31.5" y="10.2" class="title">MERCHANT HALL</text>
  </g>
  <g id="art-slot--building--minimal" data-slot="art">
    <rect width="53" height="24" x="5" y="16.5" class="art" rx="1.4"/>
    <use width="19" height="19" x="22" y="19" href="#icon-hall--building--minimal"/>
  </g>
  <g id="capacity--building--minimal" data-slot="capacity">
    <text x="58" y="44.6" class="cap">CAPACITY</text>
    <circle cx="43" cy="47.5" r="1.7" class="pip"/>
    <circle cx="47.6" cy="47.5" r="1.7" class="pip"/>
    <circle cx="52.2" cy="47.5" r="1.7" class="pip"/>
    <circle cx="56.8" cy="47.5" r="1.7" class="pip-off"/>
  </g>
  <g id="type-strip--building--minimal">
    <rect width="33" height="5.4" x="15" y="50.5" class="strip" rx="2.7"/>
    <text x="31.5" y="54.1" class="type-label">BUILDING</text>
  </g>
  <g id="text-box--building--minimal">
    <rect width="53" height="19.5" x="5" y="58" class="panel" rx="1.4"/>
    <text x="7.5" y="63" class="body">Place a worker to trade:</text>
    <text x="7.5" y="67.6" class="body">each unused capacity is</text>
    <text x="7.5" y="72.2" class="body">one extra good at round end.</text>
  </g>
  <text id="footer--building--minimal" x="31.5" y="81.4" class="footer">MATTERS OF THE REALM · 052</text>
</svg>`,
  "card-back-landscape": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="88mm" height="63mm" class="card-back-landscape--minimal bgg-card bgg-card--back-landscape" data-category="cards" data-debug="off" data-size="landscape" data-sizes="landscape bridge-landscape" data-title="Card Back (Landscape)" data-type="card-back-landscape" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 88 63">
  <title>Card Back (Landscape)</title>
  <style>
    .card-back-landscape--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .card-back-landscape--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .5; }
    .card-back-landscape--minimal .field { fill: url(#lattice--card-back-landscape--minimal); stroke: var(--gold); stroke-width: .6; }
    .card-back-landscape--minimal .medallion { fill: var(--primary); stroke: var(--gold); stroke-width: 1; }
    .card-back-landscape--minimal .ring { fill: none; stroke: var(--on-primary); stroke-width: .5; stroke-dasharray: 1.6 1.1; opacity: .85; }
    .card-back-landscape--minimal .star { fill: var(--gold); stroke: var(--on-primary); stroke-width: .4; }
    .card-back-landscape--minimal .corner { fill: var(--primary-2); stroke: var(--gold); stroke-width: .35; }
  </style>
  <defs>
    <pattern id="lattice--card-back-landscape--minimal" width="7" height="7" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
      <path fill="var(--paper)" d="M0 0h7v7H0z"/>
      <path fill="none" stroke="var(--primary-2)" stroke-width=".55" d="m3.5.8 2.7 2.7-2.7 2.7L.8 3.5Z"/>
      <circle cx="3.5" cy="3.5" r=".7" fill="var(--gold)" opacity=".65"/>
    </pattern>
  </defs>
  <g id="card-face--card-back-landscape--minimal">
    <rect width="86" height="61" x="1" y="1" class="card-face" rx="3"/>
    <rect width="82.4" height="57.4" x="2.8" y="2.8" class="frame" rx="2"/>
  </g>
  <rect id="field--card-back-landscape--minimal" width="75" height="50" x="6.5" y="6.5" class="field" rx="1.8"/>
  <g id="corner-ornaments--card-back-landscape--minimal">
    <path d="M10 7.454 12.546 10 10 12.546 7.454 10z" class="corner"/>
    <path d="M78 7.454 80.546 10 78 12.546 75.454 10z" class="corner"/>
    <path d="M10 50.454 12.546 53 10 55.546 7.454 53z" class="corner"/>
    <path d="M78 50.454 80.546 53 78 55.546 75.454 53z" class="corner"/>
  </g>
  <g id="medallion--card-back-landscape--minimal">
    <circle cx="44" cy="31.5" r="12.5" class="medallion"/>
    <circle cx="44" cy="31.5" r="9.4" class="ring"/>
    <path d="m44 23.7 7.6 7.8-7.6 7.8-7.6-7.8Z" class="star"/>
    <circle cx="44" cy="31.5" r="1.5" fill="var(--on-primary)"/>
  </g>
</svg>`,
  "card-back": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="card-back--minimal bgg-card bgg-card--back" data-category="cards" data-debug="off" data-size="poker" data-sizes="poker bridge jumbo mini tarot" data-title="Card Back" data-type="card-back" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
  <title>Card Back</title>
  <style>
    .card-back--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .card-back--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .5; }
    .card-back--minimal .field { fill: url(#lattice--card-back--minimal); stroke: var(--gold); stroke-width: .6; }
    .card-back--minimal .medallion { fill: var(--primary); stroke: var(--gold); stroke-width: 1; }
    .card-back--minimal .ring { fill: none; stroke: var(--on-primary); stroke-width: .5; stroke-dasharray: 1.6 1.1; opacity: .85; }
    .card-back--minimal .star { fill: var(--gold); stroke: var(--on-primary); stroke-width: .4; }
    .card-back--minimal .corner { fill: var(--primary-2); stroke: var(--gold); stroke-width: .35; }
    .card-back--minimal .debug { fill: none; stroke: #e91e63; stroke-width: .25; stroke-dasharray: 1.2 .9; opacity: 0; }
    .card-back--minimal.bgg-card[data-debug=&quot;on&quot;] .debug { opacity: 1; }
  </style>
  <defs>
    <pattern id="lattice--card-back--minimal" width="7" height="7" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
      <path fill="var(--paper)" d="M0 0h7v7H0z"/>
      <path fill="none" stroke="var(--primary-2)" stroke-width=".55" d="m3.5.8 2.7 2.7-2.7 2.7L.8 3.5Z"/>
      <circle cx="3.5" cy="3.5" r=".7" fill="var(--gold)" opacity=".65"/>
    </pattern>
  </defs>
  <g id="card-face--card-back--minimal">
    <rect width="61" height="86" x="1" y="1" class="card-face" rx="3"/>
    <rect width="57.4" height="82.4" x="2.8" y="2.8" class="frame" rx="2"/>
  </g>
  <rect id="field--card-back--minimal" width="50" height="75" x="6.5" y="6.5" class="field" rx="1.8"/>
  <g id="corner-ornaments--card-back--minimal">
    <path d="M10 7.454 12.546 10 10 12.546 7.454 10z" class="corner"/>
    <path d="M53 7.454 55.546 10 53 12.546 50.454 10z" class="corner"/>
    <path d="M10 75.454 12.546 78 10 80.546 7.454 78z" class="corner"/>
    <path d="M53 75.454 55.546 78 53 80.546 50.454 78z" class="corner"/>
  </g>
  <g id="medallion--card-back--minimal">
    <circle cx="31.5" cy="44" r="14.5" class="medallion"/>
    <circle cx="31.5" cy="44" r="11" class="ring"/>
    <path d="m31.5 35 7 9-7 9-7-9Z" class="star"/>
    <circle cx="31.5" cy="44" r="1.7" fill="var(--on-primary)"/>
  </g>
</svg>`,
  "character": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="character--minimal bgg-card bgg-card--character" data-category="cards" data-debug="off" data-size="poker" data-sizes="poker bridge jumbo" data-title="Character Card" data-type="character" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
  <title>Character Card</title>
  <style>
    .character--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .character--minimal .title { font-family: var(--font-display); font-weight: 700; font-size: 5.4px; fill: var(--on-primary); letter-spacing: .2px; text-anchor: middle; }
    .character--minimal .type-label { font-size: 3px; letter-spacing: 1.4px; fill: var(--ink-soft); text-anchor: middle; }
    .character--minimal .stat-label { font-size: 2.4px; letter-spacing: 1px; fill: var(--ink-soft); text-anchor: middle; }
    .character--minimal .stat-value { font-family: var(--font-display); font-weight: 700; font-size: 5px; text-anchor: middle; }
    .character--minimal .faction { font-family: var(--font-display); font-weight: 700; font-size: 4px; fill: var(--ink); text-anchor: middle; }
    .character--minimal .body { font-size: 3.6px; }
    .character--minimal .flavor { font-size: 3.2px; font-style: italic; fill: var(--ink-soft); }
    .character--minimal .footer { font-size: 2.4px; letter-spacing: .3px; fill: var(--ink-soft); text-anchor: middle; }
    .character--minimal .hint { font-size: 3.4px; letter-spacing: 2.5px; text-anchor: middle; fill: var(--ink-soft); opacity: .55; }
    .character--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .character--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .5; }
    .character--minimal .banner { fill: var(--primary); stroke: var(--gold); stroke-width: .45; }
    .character--minimal .panel { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .4; }
    .character--minimal .stat-box { fill: var(--paper); stroke: var(--gold); stroke-width: .5; }
    .character--minimal .art { fill: url(#art-bg--character--minimal); stroke: var(--ink); stroke-width: .55; }
    .character--minimal .debug { fill: none; stroke: #e91e63; stroke-width: .25; stroke-dasharray: 1.2 .9; opacity: 0; }
    .character--minimal.bgg-card[data-debug=&quot;on&quot;] .debug { opacity: 1; }
  </style>
  <defs>
    <linearGradient id="art-bg--character--minimal" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stop-color="var(--secondary)"/>
      <stop offset="100%" stop-color="var(--paper)"/>
    </linearGradient>
  </defs>
  <rect id="card-face--character--minimal" width="61" height="86" x="1" y="1" class="card-face" rx="3"/>
  <g id="art-slot--character--minimal" data-slot="portrait">
    <rect width="56" height="34" x="3.5" y="3.5" class="art" rx="1.4"/>
    <text x="31.5" y="21.5" class="hint">PORTRAIT</text>
  </g>
  <g id="title-band--character--minimal">
    <rect width="54" height="9" x="4.5" y="33" class="banner" rx="1.8"/>
    <text x="29" y="38.9" class="title">SIR ALDRIC</text>
  </g>
  <g id="faction--character--minimal">
    <circle cx="53.5" cy="37.5" r="4.2" fill="var(--secondary)" stroke="var(--gold)" stroke-width=".5"/>
    <text x="53.5" y="39" class="faction">A</text>
  </g>
  <g id="stats--character--minimal">
    <g class="stat">
      <rect width="16" height="9.5" x="5" y="44" class="stat-box" rx="1.2"/>
      <text x="13" y="47.4" class="stat-label">ATTACK</text>
      <text x="13" y="52.2" class="stat-value">4</text>
    </g>
    <g class="stat">
      <rect width="16" height="9.5" x="23.5" y="44" class="stat-box" rx="1.2"/>
      <text x="31.5" y="47.4" class="stat-label">DEFENSE</text>
      <text x="31.5" y="52.2" class="stat-value">6</text>
    </g>
    <g class="stat">
      <rect width="16" height="9.5" x="42" y="44" class="stat-box" rx="1.2"/>
      <text x="50" y="47.4" class="stat-label">HEALTH</text>
      <text x="50" y="52.2" class="stat-value">8</text>
    </g>
  </g>
  <text id="type-strip--character--minimal" x="31.5" y="57" class="type-label">— KNIGHT UNIT —</text>
  <g id="text-box--character--minimal">
    <rect width="53" height="20.5" x="5" y="58.5" class="panel" rx="1.4"/>
    <text x="7.5" y="63.4" class="body">Rally: give an adjacent unit</text>
    <text x="7.5" y="68" class="body">+2 defense until end of turn.</text>
    <text x="7.5" y="76" class="flavor">&quot;Steel and patience.&quot;</text>
  </g>
  <text id="footer--character--minimal" x="31.5" y="82.4" class="footer">MATTERS OF THE REALM · 003</text>
</svg>`,
  "duel": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="88mm" height="63mm" class="duel--minimal bgg-card bgg-card--duel" data-category="cards" data-debug="off" data-size="landscape" data-sizes="landscape bridge-landscape" data-title="Duel Stat Card (Landscape)" data-type="duel" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 88 63">
  <title>Duel Stat Card (Landscape)</title>
  <style>
    .duel--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .duel--minimal .name { font-family: var(--font-display); font-weight: 700; font-size: 4.2px; fill: var(--on-primary); }
    .duel--minimal .epithet { font-size: 2.8px; font-style: italic; fill: var(--on-primary); opacity: .85; }
    .duel--minimal .headline-val { font-family: var(--font-display); font-weight: 700; font-size: 9px; fill: var(--ink); text-anchor: middle; }
    .duel--minimal .headline-lbl { font-size: 2.4px; letter-spacing: 1.1px; fill: var(--ink-soft); text-anchor: middle; }
    .duel--minimal .stat-lbl { font-size: 3.1px; }
    .duel--minimal .stat-val { font-family: var(--font-display); font-weight: 700; font-size: 3.8px; text-anchor: end; }
    .duel--minimal .footer { font-size: 2.2px; letter-spacing: .4px; fill: var(--ink-soft); text-anchor: middle; }
    .duel--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .duel--minimal .idcard { fill: var(--primary); stroke: var(--gold); stroke-width: .5; }
    .duel--minimal .portrait { fill: var(--secondary); stroke: var(--gold); stroke-width: .5; }
    .duel--minimal .icon { fill: var(--primary); }
    .duel--minimal .headbox { fill: var(--secondary); stroke: var(--gold); stroke-width: .5; }
    .duel--minimal .row-alt { fill: var(--secondary); opacity: .4; }
    .duel--minimal .rowline { stroke: var(--ink-soft); stroke-width: .25; }
    .duel--minimal .panel { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .45; }
  </style>
  <defs>
    <symbol id="icon-shield--duel--minimal" viewBox="0 0 24 24">
      <path fill="var(--primary)" stroke="var(--gold)" stroke-width=".8" d="m12 2 8 3v7c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V5Z"/>
      <path fill="var(--secondary)" d="M12 6 8 7.5V12c0 2.8 1.6 4.9 4 5.9 2.4-1 4-3.1 4-5.9V7.5Z"/>
    </symbol>
  </defs>
  <rect id="card-face--duel--minimal" width="86" height="61" x="1" y="1" class="card-face" rx="3"/>
  <g id="identity--duel--minimal">
    <rect width="34" height="14" x="4.5" y="4.5" class="idcard" rx="1.8"/>
    <text x="7" y="10.6" class="name">IRONSENTINEL</text>
    <text x="7" y="15.2" class="epithet">guardian of the low gate</text>
  </g>
  <g id="portrait--duel--minimal" data-slot="icon">
    <rect width="34" height="34" x="4.5" y="21" class="portrait" rx="1.6"/>
    <use width="20" height="20" x="11.5" y="26" class="icon" href="#icon-shield--duel--minimal"/>
    <text x="21.5" y="53" class="footer">SERIES II · 019</text>
  </g>
  <g id="stats--duel--minimal">
    <rect width="41.5" height="50.5" x="42" y="4.5" class="panel" rx="1.6"/>
    <path d="M42.8 16h39.9v8.2H42.8z" class="row-alt"/>
    <path d="M42.8 36.8h39.9V45H42.8z" class="row-alt"/>
    <g class="row">
      <text x="45" y="12" class="stat-lbl">ATTACK</text>
      <text x="79" y="12" class="stat-val">14</text>
      <path d="M44 16h37.5" class="rowline"/>
    </g>
    <g class="row">
      <text x="45" y="24" class="stat-lbl">DEFENSE</text>
      <text x="79" y="24" class="stat-val">21</text>
      <path d="M44 28h37.5" class="rowline"/>
    </g>
    <g class="row">
      <text x="45" y="32" class="stat-lbl">SPEED</text>
      <text x="79" y="32" class="stat-val">6</text>
      <path d="M44 36h37.5" class="rowline"/>
    </g>
    <g class="row">
      <text x="45" y="40" class="stat-lbl">WEALTH</text>
      <text x="79" y="40" class="stat-val">11</text>
      <path d="M44 44h37.5" class="rowline"/>
    </g>
    <g class="row">
      <text x="45" y="48" class="stat-lbl">LUCK</text>
      <text x="79" y="48" class="stat-val">9</text>
    </g>
  </g>
  <text id="footer--duel--minimal" x="62.7" y="59.8" class="footer">HIGHEST STAT WINS THE DUEL</text>
</svg>`,
  "equipment": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="equipment--minimal bgg-card bgg-card--equipment" data-category="cards" data-debug="off" data-size="poker" data-sizes="poker bridge jumbo" data-title="Equipment Card" data-type="equipment" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
  <title>Equipment Card</title>
  <style>
    .equipment--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .equipment--minimal .title { font-family: var(--font-display); font-weight: 700; font-size: 3.9px; fill: var(--on-primary); letter-spacing: .1px; text-anchor: middle; }
    .equipment--minimal .cost { font-family: var(--font-display); font-weight: 700; font-size: 4.4px; fill: var(--on-primary); text-anchor: middle; }
    .equipment--minimal .type-label { font-size: 3.1px; letter-spacing: 1.6px; fill: var(--on-primary); text-anchor: middle; }
    .equipment--minimal .body { font-size: 3.6px; }
    .equipment--minimal .flavor { font-size: 3.3px; font-style: italic; fill: var(--ink-soft); }
    .equipment--minimal .footer { font-size: 2.4px; letter-spacing: .3px; fill: var(--ink-soft); text-anchor: middle; }
    .equipment--minimal .hint { font-size: 3.4px; letter-spacing: 2.5px; text-anchor: middle; fill: var(--ink-soft); opacity: .55; }
    .equipment--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .equipment--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .5; }
    .equipment--minimal .banner { fill: var(--primary); stroke: var(--gold); stroke-width: .45; }
    .equipment--minimal .strip { fill: var(--primary-2); stroke: var(--gold); stroke-width: .35; }
    .equipment--minimal .panel { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .4; }
    .equipment--minimal .art { fill: url(#art-bg--equipment--minimal); stroke: var(--ink); stroke-width: .55; }
    .equipment--minimal .slot-icon { fill: var(--secondary); stroke: var(--gold); stroke-width: .5; }
    .equipment--minimal .slot-letter { font-family: var(--font-display); font-weight: 700; font-size: 3.4px; fill: var(--ink); text-anchor: middle; }
    .equipment--minimal .pip-full { fill: var(--gold); stroke: var(--ink); stroke-width: .35; }
    .equipment--minimal .pip-lost { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .35; stroke-dasharray: .8 .5; }
    .equipment--minimal .debug { fill: none; stroke: #e91e63; stroke-width: .25; stroke-dasharray: 1.2 .9; opacity: 0; }
    .equipment--minimal.bgg-card[data-debug=&quot;on&quot;] .debug { opacity: 1; }
  </style>
  <defs>
    <linearGradient id="art-bg--equipment--minimal" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stop-color="var(--secondary)"/>
      <stop offset="100%" stop-color="var(--paper)"/>
    </linearGradient>
    <symbol id="cost-gem--equipment--minimal" viewBox="0 0 24 24">
      <path fill="var(--primary)" stroke="var(--gold)" stroke-width="1.4" d="M12 1.5 21.5 7v10L12 22.5 2.5 17V7Z"/>
    </symbol>
  </defs>
  <g id="card-face--equipment--minimal">
    <rect width="61" height="86" x="1" y="1" class="card-face" rx="3"/>
    <rect width="57.4" height="82.4" x="2.8" y="2.8" class="frame" rx="2"/>
  </g>
  <g id="title-band--equipment--minimal">
    <rect width="54" height="9.5" x="4.5" y="4" class="banner" rx="1.8"/>
    <text x="36.5" y="10.2" class="title">OAKEN BUCKLER</text>
  </g>
  <g id="cost--equipment--minimal">
    <use width="11.5" height="11.5" x="3.2" y="2.8" href="#cost-gem--equipment--minimal"/>
    <text x="9" y="10.3" class="cost">3</text>
  </g>
  <g id="art-slot--equipment--minimal" data-slot="art">
    <rect width="53" height="24" x="5" y="16.5" class="art" rx="1.4"/>
    <text x="31.5" y="29.6" class="hint">ARTWORK</text>
  </g>
  <g id="slot-row--equipment--minimal" data-slot="equip-slots">
    <rect width="6.5" height="6.5" x="5" y="43" class="slot-icon" rx="1.2"/>
    <text x="8.25" y="47.6" class="slot-letter">H</text>
    <rect width="6.5" height="6.5" x="13" y="43" class="slot-icon" rx="1.2"/>
    <text x="16.25" y="47.6" class="slot-letter">O</text>
    <rect width="6.5" height="6.5" x="21" y="43" class="slot-icon" rx="1.2"/>
    <text x="24.25" y="47.6" class="slot-letter">F</text>
  </g>
  <g id="durability--equipment--minimal">
    <circle cx="44" cy="46.2" r="1.9" class="pip-full"/>
    <circle cx="49" cy="46.2" r="1.9" class="pip-full"/>
    <circle cx="54" cy="46.2" r="1.9" class="pip-full"/>
    <circle cx="59" cy="46.2" r="1.9" class="pip-lost"/>
  </g>
  <g id="type-strip--equipment--minimal">
    <rect width="34" height="5.4" x="14.5" y="51.5" class="strip" rx="2.7"/>
    <text x="31.5" y="55.1" class="type-label">EQUIPMENT</text>
  </g>
  <g id="text-box--equipment--minimal">
    <rect width="53" height="19.5" x="5" y="58.5" class="panel" rx="1.4"/>
    <text x="7.5" y="63.4" class="body">Equip: +2 defense while this</text>
    <text x="7.5" y="68" class="body">item has at least 1 durability.</text>
    <text x="7.5" y="75.6" class="flavor">&quot;Not pretty. Effective.&quot;</text>
  </g>
  <text id="footer--equipment--minimal" x="31.5" y="82" class="footer">MATTERS OF THE REALM · 021</text>
</svg>`,
  "event": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="event--minimal bgg-card bgg-card--event" data-category="cards" data-debug="off" data-size="poker" data-sizes="poker bridge jumbo" data-title="Event Card" data-type="event" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
  <title>Event Card</title>
  <style>
    .event--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .event--minimal .title { font-family: var(--font-display); font-weight: 700; font-size: 3.9px; fill: var(--on-primary); letter-spacing: .1px; text-anchor: middle; }
    .event--minimal .type-label { font-size: 3.1px; letter-spacing: 1.6px; fill: var(--on-primary); text-anchor: middle; }
    .event--minimal .body { font-size: 3.6px; }
    .event--minimal .flavor { font-size: 3.3px; font-style: italic; fill: var(--ink-soft); }
    .event--minimal .footer { font-size: 2.4px; letter-spacing: .3px; fill: var(--ink-soft); text-anchor: middle; }
    .event--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .event--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .5; }
    .event--minimal .banner { fill: var(--primary); stroke: var(--gold); stroke-width: .45; }
    .event--minimal .strip { fill: var(--primary-2); stroke: var(--gold); stroke-width: .35; }
    .event--minimal .panel { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .4; }
    .event--minimal .medallion { fill: var(--secondary); stroke: var(--gold); stroke-width: .8; }
    .event--minimal .icon { fill: var(--primary); }
  </style>
  <defs>
    <symbol id="icon-hourglass--event--minimal" viewBox="0 0 24 24">
      <path fill="var(--icon, var(--primary))" stroke="var(--gold)" stroke-width=".8" d="M6 2h12v4l-5 6 5 6v4H6v-4l5-6-5-6Z"/>
    </symbol>
  </defs>
  <g id="card-face--event--minimal">
    <rect width="61" height="86" x="1" y="1" class="card-face" rx="3"/>
    <rect width="57.4" height="82.4" x="2.8" y="2.8" class="frame" rx="2"/>
  </g>
  <g id="title-band--event--minimal">
    <rect width="54" height="9.5" x="4.5" y="4" class="banner" rx="1.8"/>
    <text x="31.5" y="10.2" class="title">CARAVAN ARRIVES</text>
  </g>
  <g id="icon-slot--event--minimal" data-slot="icon">
    <circle cx="31.5" cy="28.5" r="12" class="medallion"/>
    <use width="14" height="14" x="24.5" y="21.5" href="#icon-hourglass--event--minimal"/>
  </g>
  <g id="type-strip--event--minimal">
    <rect width="23" height="5.4" x="20" y="42.5" class="strip" rx="2.7"/>
    <text x="31.5" y="46.1" class="type-label">EVENT</text>
  </g>
  <g id="text-box--event--minimal">
    <rect width="53" height="27.5" x="5" y="50" class="panel" rx="1.4"/>
    <text x="7.5" y="55.4" class="body">All players gain 1 trade good.</text>
    <text x="7.5" y="60.2" class="body">Then, the active player draws</text>
    <text x="7.5" y="65" class="body">and discards one card.</text>
    <text x="7.5" y="73" class="flavor">&quot;Dust, spices, and rumors.&quot;</text>
  </g>
  <text id="footer--event--minimal" x="31.5" y="81.4" class="footer">MATTERS OF THE REALM · 061</text>
</svg>`,
  "mini-card": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="44mm" height="67mm" class="mini-card--minimal bgg-card bgg-card--mini" data-category="cards" data-debug="off" data-size="mini" data-title="Mini Resource Card" data-type="mini-card" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 44 67">
  <title>Mini Resource Card</title>
  <style>
    .mini-card--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .mini-card--minimal .title { font-family: var(--font-display); font-weight: 700; font-size: 3.2px; fill: var(--on-primary); text-anchor: middle; letter-spacing: .2px; }
    .mini-card--minimal .qty { font-family: var(--font-display); font-weight: 700; font-size: 5.6px; fill: var(--ink); text-anchor: middle; }
    .mini-card--minimal .note { font-size: 2.6px; fill: var(--ink-soft); text-anchor: middle; }
    .mini-card--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1; }
    .mini-card--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .4; }
    .mini-card--minimal .banner { fill: var(--primary); stroke: var(--gold); stroke-width: .4; }
    .mini-card--minimal .iconwell { fill: var(--secondary); stroke: var(--gold); stroke-width: .45; }
  </style>
  <defs>
    <symbol id="icon-wheat--mini-card--minimal" viewBox="0 0 24 24">
      <path stroke="var(--primary)" stroke-width="1.8" d="M12 22V9"/>
      <path fill="var(--gold)" d="M12 9C8 9 6 6.5 6 3c4 0 6 2.5 6 6m0 0c4 0 6-2.5 6-6-4 0-6 2.5-6 6m0 6c-3.6 0-5.4-2.2-5.4-5.4 3.6 0 5.4 2.2 5.4 5.4m0 0c3.6 0 5.4-2.2 5.4-5.4-3.6 0-5.4 2.2-5.4 5.4"/>
    </symbol>
  </defs>
  <g id="card-face--mini-card--minimal">
    <rect width="42" height="65" x="1" y="1" class="card-face" rx="2.5"/>
    <rect width="38.8" height="61.8" x="2.6" y="2.6" class="frame" rx="1.6"/>
  </g>
  <g id="title-band--mini-card--minimal">
    <rect width="37" height="7.5" x="3.5" y="3.5" class="banner" rx="1.5"/>
    <text x="22" y="8.6" class="title">GRAIN</text>
  </g>
  <g id="icon-slot--mini-card--minimal" data-slot="icon">
    <rect width="34" height="26" x="5" y="13.5" class="iconwell" rx="1.4"/>
    <use width="21" height="21" x="11.5" y="16.5" href="#icon-wheat--mini-card--minimal"/>
  </g>
  <g id="quantity--mini-card--minimal">
    <text x="22" y="49.5" class="qty">+2</text>
    <text x="22" y="55.5" class="note">per harvest</text>
    <text x="22" y="60.5" class="note">trade at 1:1</text>
  </g>
</svg>`,
  "monster": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="monster--minimal bgg-card bgg-card--monster" data-category="cards" data-debug="off" data-size="poker" data-sizes="poker bridge jumbo" data-title="Monster Card" data-type="monster" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
  <title>Monster Card</title>
  <style>
    .monster--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .monster--minimal .title { font-family: var(--font-display); font-weight: 700; font-size: 3.9px; fill: var(--on-primary); letter-spacing: .1px; text-anchor: middle; }
    .monster--minimal .body { font-size: 3.6px; }
    .monster--minimal .flavor { font-size: 3.3px; font-style: italic; fill: var(--ink-soft); }
    .monster--minimal .stat-lbl { font-size: 2.2px; letter-spacing: .8px; fill: var(--ink-soft); text-anchor: middle; }
    .monster--minimal .stat-val { font-family: var(--font-display); font-weight: 700; font-size: 5px; text-anchor: middle; }
    .monster--minimal .danger-lbl { font-size: 2.2px; letter-spacing: 1px; fill: var(--ink-soft); text-anchor: middle; }
    .monster--minimal .footer { font-size: 2.4px; letter-spacing: .3px; fill: var(--ink-soft); text-anchor: middle; }
    .monster--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .monster--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .5; }
    .monster--minimal .banner { fill: var(--primary); stroke: var(--gold); stroke-width: .45; }
    .monster--minimal .arena { fill: var(--secondary); stroke: var(--gold); stroke-width: .55; }
    .monster--minimal .panel { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .4; }
    .monster--minimal .stat-tab { fill: var(--secondary); stroke: var(--gold); stroke-width: .5; }
    .monster--minimal .dot-on { fill: var(--gold); stroke: var(--ink); stroke-width: .3; }
    .monster--minimal .dot-off { fill: none; stroke: var(--ink-soft); stroke-width: .4; stroke-dasharray: .8 .5; }
  </style>
  <defs>
    <symbol id="icon-skull--monster--minimal" viewBox="0 0 24 24">
      <path fill="var(--primary)" d="M12 2c-5 0-8 3.4-8 8 0 2.6 1.2 4.4 3 5.6V19a1 1 0 0 0 1 1h2v-2.5h2V20h2a1 1 0 0 0 1-1v-3.4c1.8-1.2 3-3 3-5.6 0-4.6-3-8-8-8Z"/>
      <circle cx="9" cy="10.5" r="1.8" fill="var(--secondary)"/>
      <circle cx="15" cy="10.5" r="1.8" fill="var(--secondary)"/>
    </symbol>
  </defs>
  <g id="card-face--monster--minimal">
    <rect width="61" height="86" x="1" y="1" class="card-face" rx="3"/>
    <rect width="57.4" height="82.4" x="2.8" y="2.8" class="frame" rx="2"/>
  </g>
  <g id="title-band--monster--minimal">
    <rect width="54" height="9.5" x="4.5" y="4" class="banner" rx="1.8"/>
    <text x="31.5" y="10.2" class="title">CRYPT HOLLOWER</text>
  </g>
  <g id="icon-slot--monster--minimal" data-slot="icon">
    <rect width="53" height="26" x="5" y="16.5" class="arena" rx="1.4"/>
    <use width="15" height="15" x="24" y="19.5" href="#icon-skull--monster--minimal"/>
    <g id="danger--monster--minimal">
      <text x="31.5" y="39.6" class="danger-lbl">DANGER</text>
      <circle cx="25" cy="41" r="1.2" class="dot-on"/>
      <circle cx="28.5" cy="41" r="1.2" class="dot-on"/>
      <circle cx="32" cy="41" r="1.2" class="dot-on"/>
      <circle cx="35.5" cy="41" r="1.2" class="dot-on"/>
      <circle cx="39" cy="41" r="1.2" class="dot-off"/>
    </g>
  </g>
  <g id="stats--monster--minimal">
    <g class="stat">
      <rect width="20" height="9" x="8" y="44" class="stat-tab" rx="1.2"/>
      <text x="18" y="47.6" class="stat-lbl">ATTACK</text>
      <text x="18" y="51.9" class="stat-val">7</text>
    </g>
    <g class="stat">
      <rect width="20" height="9" x="35" y="44" class="stat-tab" rx="1.2"/>
      <text x="45" y="47.6" class="stat-lbl">HEALTH</text>
      <text x="45" y="51.9" class="stat-val">12</text>
    </g>
  </g>
  <g id="text-box--monster--minimal">
    <rect width="53" height="22" x="5" y="55.5" class="panel" rx="1.4"/>
    <text x="7.5" y="60.6" class="body">Ambush: when revealed, steal</text>
    <text x="7.5" y="65.2" class="body">2 goods from the richest trader.</text>
    <text x="7.5" y="73.8" class="flavor">&quot;It digs where the coin sleeps.&quot;</text>
  </g>
  <text id="footer--monster--minimal" x="31.5" y="81.4" class="footer">MATTERS OF THE REALM · 074</text>
</svg>`,
  "mystic": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="70mm" height="120mm" class="mystic--minimal bgg-card bgg-card--mystic" data-category="cards" data-debug="off" data-size="tarot" data-title="Mystic Card (Tarot)" data-type="mystic" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 70 120">
  <title>Mystic Card (Tarot)</title>
  <style>
    .mystic--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .mystic--minimal .numeral { font-family: var(--font-display); font-weight: 700; font-size: 6.5px; fill: var(--on-primary); letter-spacing: 1.5px; text-anchor: middle; }
    .mystic--minimal .name { font-family: var(--font-display); font-weight: 700; font-size: 5.6px; fill: var(--on-primary); letter-spacing: 2.2px; text-anchor: middle; }
    .mystic--minimal .meaning { font-size: 3.4px; font-style: italic; fill: var(--ink-soft); text-anchor: middle; }
    .mystic--minimal .footer { font-size: 2.4px; letter-spacing: .6px; fill: var(--ink-soft); text-anchor: middle; }
    .mystic--minimal .hint { font-size: 3.6px; letter-spacing: 3px; text-anchor: middle; fill: var(--ink-soft); opacity: .5; }
    .mystic--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.2; }
    .mystic--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .6; }
    .mystic--minimal .crown { fill: var(--primary); stroke: var(--gold); stroke-width: .5; }
    .mystic--minimal .well { fill: url(#well-bg--mystic--minimal); stroke: var(--gold); stroke-width: .6; }
    .mystic--minimal .nameplate { fill: var(--primary); stroke: var(--gold); stroke-width: .5; }
    .mystic--minimal .arch { fill: none; stroke: var(--gold); stroke-width: .55; opacity: .8; }
  </style>
  <defs>
    <linearGradient id="well-bg--mystic--minimal" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stop-color="var(--secondary)"/>
      <stop offset="100%" stop-color="var(--paper)"/>
    </linearGradient>
  </defs>
  <g id="card-face--mystic--minimal">
    <rect width="68" height="118" x="1" y="1" class="card-face" rx="4"/>
    <rect width="63.2" height="113.2" x="3.4" y="3.4" class="frame" rx="2.6"/>
  </g>
  <g id="crown--mystic--minimal">
    <rect width="26" height="11" x="22" y="6.5" class="crown" rx="2"/>
    <text x="35" y="14.4" class="numeral">XVIII</text>
  </g>
  <g id="art-slot--mystic--minimal" data-slot="art">
    <rect width="58" height="66" x="6" y="22" class="well" rx="1.8"/>
    <path d="M12 82V38a23 23 0 0 1 46 0v44" class="arch"/>
    <text x="35" y="56" class="hint">ARTWORK</text>
  </g>
  <g id="nameplate--mystic--minimal">
    <rect width="58" height="10.5" x="6" y="91" class="nameplate" rx="1.8"/>
    <text x="35" y="97.9" class="name">THE LANTERN</text>
  </g>
  <g id="meaning--mystic--minimal">
    <text x="35" y="107.4" class="meaning">hope kept in a dark year</text>
    <text x="35" y="112.8" class="footer">UPRIGHT REVERSED: PATIENCE</text>
  </g>
</svg>`,
  "objective": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="objective--minimal bgg-card bgg-card--objective" data-category="cards" data-debug="off" data-size="poker" data-sizes="poker bridge jumbo" data-title="Objective Card" data-type="objective" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
  <title>Objective Card</title>
  <style>
    .objective--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .objective--minimal .title { font-family: var(--font-display); font-weight: 700; font-size: 3.9px; fill: var(--on-primary); letter-spacing: .1px; text-anchor: middle; }
    .objective--minimal .type-label { font-size: 3.1px; letter-spacing: 1.6px; fill: var(--on-primary); text-anchor: middle; }
    .objective--minimal .body { font-size: 3.6px; }
    .objective--minimal .value { font-family: var(--font-display); font-weight: 700; font-size: 6px; fill: var(--ink); text-anchor: middle; }
    .objective--minimal .value-lbl { font-size: 2.2px; letter-spacing: .8px; fill: var(--ink-soft); text-anchor: middle; }
    .objective--minimal .footer { font-size: 2.4px; letter-spacing: .3px; fill: var(--ink-soft); text-anchor: middle; }
    .objective--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .objective--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .5; }
    .objective--minimal .banner { fill: var(--primary); stroke: var(--gold); stroke-width: .45; }
    .objective--minimal .strip { fill: var(--primary-2); stroke: var(--gold); stroke-width: .35; }
    .objective--minimal .panel { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .4; }
    .objective--minimal .check { fill: var(--paper); stroke: var(--ink); stroke-width: .5; }
    .objective--minimal .reward { fill: var(--secondary); stroke: var(--gold); stroke-width: .5; }
  </style>
  <g id="card-face--objective--minimal">
    <rect width="61" height="86" x="1" y="1" class="card-face" rx="3"/>
    <rect width="57.4" height="82.4" x="2.8" y="2.8" class="frame" rx="2"/>
  </g>
  <g id="title-band--objective--minimal">
    <rect width="54" height="9.5" x="4.5" y="4" class="banner" rx="1.8"/>
    <text x="31.5" y="10.2" class="title">UNITE THE GUILDS</text>
  </g>
  <g id="reward--objective--minimal">
    <rect width="18" height="16" x="40" y="16.5" class="reward" rx="1.6"/>
    <text x="49" y="26.4" class="value">10</text>
    <text x="49" y="30.4" class="value-lbl">POINTS</text>
  </g>
  <g id="checklist--objective--minimal" data-slot="progress">
    <rect width="32" height="40.5" x="5" y="16.5" class="panel" rx="1.4"/>
    <circle cx="9.5" cy="22" r="2" class="check"/>
    <text x="13.5" y="23.2" class="body">Trade 3 times</text>
    <circle cx="9.5" cy="31.5" r="2" class="check"/>
    <text x="13.5" y="32.7" class="body">Build 2 halls</text>
    <circle cx="9.5" cy="41" r="2" class="check"/>
    <text x="13.5" y="42.2" class="body">Ally 2 guilds</text>
    <circle cx="9.5" cy="50.5" r="2" class="check"/>
    <text x="13.5" y="51.7" class="body">End of round 6</text>
  </g>
  <g id="text-box--objective--minimal">
    <rect width="53" height="18" x="5" y="59.5" class="panel" rx="1.4"/>
    <text x="7.5" y="64.6" class="body">Score when all four conditions</text>
    <text x="7.5" y="69.2" class="body">are met; partial progress scores 0.</text>
  </g>
  <text id="footer--objective--minimal" x="31.5" y="81.4" class="footer">MATTERS OF THE REALM · 088</text>
</svg>`,
  "reference": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="reference--minimal bgg-card bgg-card--reference" data-category="cards" data-debug="off" data-size="poker" data-sizes="poker bridge jumbo" data-title="Reference Card" data-type="reference" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
  <title>Reference Card</title>
  <style>
    .reference--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .reference--minimal .title { font-family: var(--font-display); font-weight: 700; font-size: 3.9px; fill: var(--on-primary); letter-spacing: .1px; text-anchor: middle; }
    .reference--minimal .sec { font-family: var(--font-display); font-weight: 700; font-size: 3px; letter-spacing: .55px; fill: var(--on-primary); text-anchor: middle; }
    .reference--minimal .row { font-size: 3.1px; }
    .reference--minimal .row-hd { font-size: 3.1px; font-weight: 700; }
    .reference--minimal .val { font-size: 3.1px; text-anchor: end; }
    .reference--minimal .footer { font-size: 2.4px; letter-spacing: .3px; fill: var(--ink-soft); text-anchor: middle; }
    .reference--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .reference--minimal .banner { fill: var(--primary); stroke: var(--gold); stroke-width: .45; }
    .reference--minimal .sechead { fill: var(--primary-2); }
    .reference--minimal .panel { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .4; }
    .reference--minimal .zebra { fill: var(--secondary); opacity: .35; }
    .reference--minimal .rule { stroke: var(--ink-soft); stroke-width: .25; stroke-dasharray: 1 .6; }
  </style>
  <rect id="card-face--reference--minimal" width="61" height="86" x="1" y="1" class="card-face" rx="3"/>
  <g id="title-band--reference--minimal">
    <rect width="54" height="9.5" x="4.5" y="4" class="banner" rx="1.8"/>
    <text x="31.5" y="10.2" class="title">TURN PHASES</text>
  </g>
  <g id="section-1--reference--minimal">
    <rect width="53" height="5" x="5" y="16.5" class="sechead" rx="1.2"/>
    <text x="31.5" y="20" class="sec">DRAW · TRADE · BUILD</text>
    <rect width="53" height="24" x="5" y="22.6" class="panel" rx="1.2"/>
    <path d="M5.6 27h51.8v4.4H5.6z" class="zebra"/>
    <path d="M5.6 36.2h51.8v4.4H5.6z" class="zebra"/>
    <text x="7.5" y="25.8" class="row-hd">1. Draw</text>
    <text x="20" y="25.8" class="row">hand to 5; reveal event</text>
    <text x="7.5" y="30.4" class="row-hd">2. Trade</text>
    <text x="20" y="30.4" class="row">1 good per hall built</text>
    <text x="7.5" y="35" class="row-hd">3. Build</text>
    <text x="20" y="35" class="row">pay costs left to right</text>
    <text x="7.5" y="39.6" class="row-hd">4. Workers</text>
    <text x="20" y="39.6" class="row">place or advance one</text>
    <text x="7.5" y="44.2" class="row-hd">5. Upkeep</text>
    <text x="20" y="44.2" class="row">discard above limit 7</text>
  </g>
  <g id="section-2--reference--minimal">
    <rect width="53" height="5" x="5" y="49" class="sechead" rx="1.2"/>
    <text x="31.5" y="52.5" class="sec">COST SHORTHAND</text>
    <rect width="53" height="19.5" x="5" y="55.1" class="panel" rx="1.2"/>
    <text x="7.5" y="59.3" class="row-hd">W wood</text>
    <text x="56" y="59.3" class="val">brown cube</text>
    <text x="7.5" y="63.7" class="row-hd">S stone</text>
    <text x="56" y="63.7" class="val">grey cube</text>
    <text x="7.5" y="68.1" class="row-hd">G gold</text>
    <text x="56" y="68.1" class="val">coin token</text>
    <path d="M6 70.8h51" class="rule"/>
    <text x="7.5" y="73.6" class="row">X = any good   /2 = twice</text>
  </g>
  <text id="footer--reference--minimal" x="31.5" y="79.4" class="footer">KEEP FACE-UP · ALL PLAYERS</text>
</svg>`,
  "resource": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="resource--minimal bgg-card bgg-card--resource" data-category="cards" data-debug="off" data-size="poker" data-sizes="poker bridge jumbo" data-title="Resource Card" data-type="resource" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
  <title>Resource Card</title>
  <style>
    .resource--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .resource--minimal .title { font-family: var(--font-display); font-weight: 700; font-size: 3.9px; fill: var(--on-primary); letter-spacing: .1px; text-anchor: middle; }
    .resource--minimal .cost { font-family: var(--font-display); font-weight: 700; font-size: 4.4px; fill: var(--on-primary); text-anchor: middle; }
    .resource--minimal .type-label { font-size: 3.1px; letter-spacing: 1.6px; fill: var(--on-primary); text-anchor: middle; }
    .resource--minimal .body { font-size: 3.6px; }
    .resource--minimal .flavor { font-size: 3.3px; font-style: italic; fill: var(--ink-soft); }
    .resource--minimal .footer { font-size: 2.4px; letter-spacing: .3px; fill: var(--ink-soft); text-anchor: middle; }
    .resource--minimal .hint { font-size: 3.4px; letter-spacing: 2.5px; text-anchor: middle; fill: var(--ink-soft); opacity: .55; }
    .resource--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .resource--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .5; }
    .resource--minimal .banner { fill: var(--primary); stroke: var(--gold); stroke-width: .45; }
    .resource--minimal .strip { fill: var(--primary-2); stroke: var(--gold); stroke-width: .35; }
    .resource--minimal .panel { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .4; }
    .resource--minimal .art { fill: url(#art-bg--resource--minimal); stroke: var(--ink); stroke-width: .55; }
    .resource--minimal .debug { fill: none; stroke: #e91e63; stroke-width: .25; stroke-dasharray: 1.2 .9; opacity: 0; }
    .resource--minimal.bgg-card[data-debug=&quot;on&quot;] .debug { opacity: 1; }
  </style>
  <defs>
    <linearGradient id="art-bg--resource--minimal" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stop-color="var(--secondary)"/>
      <stop offset="100%" stop-color="var(--paper)"/>
    </linearGradient>
    <symbol id="cost-gem--resource--minimal" viewBox="0 0 24 24">
      <path fill="var(--primary)" stroke="var(--gold)" stroke-width="1.4" d="M12 1.5 21.5 7v10L12 22.5 2.5 17V7Z"/>
    </symbol>
  </defs>
  <g id="card-face--resource--minimal">
    <rect width="61" height="86" x="1" y="1" class="card-face" rx="3"/>
    <rect width="57.4" height="82.4" x="2.8" y="2.8" class="frame" rx="2"/>
  </g>
  <g id="title-band--resource--minimal">
    <rect width="54" height="9.5" x="4.5" y="4" class="banner" rx="1.8"/>
    <text x="36.5" y="10.2" class="title">GOLD MINE</text>
  </g>
  <g id="cost--resource--minimal">
    <use width="11.5" height="11.5" x="3.2" y="2.8" href="#cost-gem--resource--minimal"/>
    <text x="9" y="10.3" class="cost">4</text>
  </g>
  <g id="art-slot--resource--minimal" data-slot="art">
    <rect width="53" height="30" x="5" y="16.5" class="art" rx="1.4"/>
    <text x="31.5" y="32.8" class="hint">ARTWORK</text>
  </g>
  <g id="type-strip--resource--minimal">
    <rect width="31" height="5.4" x="16" y="45.6" class="strip" rx="2.7"/>
    <text x="31.5" y="49.2" class="type-label">RESOURCE</text>
  </g>
  <g id="text-box--resource--minimal">
    <rect width="53" height="24" x="5" y="53" class="panel" rx="1.4"/>
    <text x="7.5" y="58.8" class="body">When revealed, gain 2 gold</text>
    <text x="7.5" y="63.6" class="body">tokens and draw one card.</text>
    <text x="7.5" y="73" class="flavor">&quot;Riches have a price.&quot;</text>
  </g>
  <text id="footer--resource--minimal" x="31.5" y="81.6" class="footer">MATTERS OF THE REALM · 012</text>
</svg>`,
  "rules": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="rules--minimal bgg-card bgg-card--rules" data-category="cards" data-debug="off" data-size="poker" data-sizes="poker bridge jumbo" data-title="Rules Card" data-type="rules" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
  <title>Rules Card</title>
  <style>
    .rules--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .rules--minimal .title { font-family: var(--font-display); font-weight: 700; font-size: 3.9px; fill: var(--on-primary); letter-spacing: .1px; text-anchor: middle; }
    .rules--minimal .num { font-family: var(--font-display); font-weight: 700; font-size: 4.2px; fill: var(--on-primary); text-anchor: middle; }
    .rules--minimal .body { font-size: 3.4px; }
    .rules--minimal .example-lbl { font-size: 2.4px; letter-spacing: 1.2px; fill: var(--ink-soft); text-anchor: middle; }
    .rules--minimal .example { font-size: 3.1px; font-style: italic; }
    .rules--minimal .footer { font-size: 2.4px; letter-spacing: .3px; fill: var(--ink-soft); text-anchor: middle; }
    .rules--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .rules--minimal .banner { fill: var(--primary); stroke: var(--gold); stroke-width: .45; }
    .rules--minimal .numdisc { fill: var(--primary-2); stroke: var(--gold); stroke-width: .35; }
    .rules--minimal .ruleline { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .35; }
    .rules--minimal .panel { fill: var(--secondary); stroke: var(--gold); stroke-width: .5; opacity: .95; }
  </style>
  <rect id="card-face--rules--minimal" width="61" height="86" x="1" y="1" class="card-face" rx="3"/>
  <g id="title-band--rules--minimal">
    <rect width="54" height="9.5" x="4.5" y="4" class="banner" rx="1.8"/>
    <text x="31.5" y="10.2" class="title">RIVERS &amp; BLOCKING</text>
  </g>
  <g id="rules--rules--minimal">
    <g class="clause">
      <circle cx="8" cy="19.5" r="3.1" class="numdisc"/>
      <text x="8" y="20.7" class="num">1</text>
      <rect width="45" height="8.2" x="13" y="15.5" class="ruleline" rx="1.2"/>
      <text x="14.8" y="18.9" class="body">Rivers cost 2 moves to</text>
      <text x="14.8" y="22.6" class="body">cross, or build a bridge.</text>
    </g>
    <g class="clause">
      <circle cx="8" cy="31.5" r="3.1" class="numdisc"/>
      <text x="8" y="32.7" class="num">2</text>
      <rect width="45" height="8.2" x="13" y="27.5" class="ruleline" rx="1.2"/>
      <text x="14.8" y="30.9" class="body">A blocked route cannot be</text>
      <text x="14.8" y="34.6" class="body">entered, only bypassed.</text>
    </g>
    <g class="clause">
      <circle cx="8" cy="43.5" r="3.1" class="numdisc"/>
      <text x="8" y="44.7" class="num">3</text>
      <rect width="45" height="8.2" x="13" y="39.5" class="ruleline" rx="1.2"/>
      <text x="14.8" y="42.9" class="body">Bridges count as routes</text>
      <text x="14.8" y="46.6" class="body">for longest-road score.</text>
    </g>
    <g class="clause">
      <circle cx="8" cy="55.5" r="3.1" class="numdisc"/>
      <text x="8" y="56.7" class="num">4</text>
      <rect width="45" height="8.2" x="13" y="51.5" class="ruleline" rx="1.2"/>
      <text x="14.8" y="54.9" class="body">Ties for longest road</text>
      <text x="14.8" y="58.6" class="body">score nothing for either.</text>
    </g>
  </g>
  <g id="example--rules--minimal">
    <rect width="53" height="14" x="5" y="62.5" class="panel" rx="1.4"/>
    <text x="31.5" y="66.4" class="example-lbl">EXAMPLE</text>
    <text x="7.5" y="70.4" class="example">Red crosses, paying 2 moves;</text>
    <text x="7.5" y="74.2" class="example">Blue builds first: 1 + 2 wood.</text>
  </g>
  <text id="footer--rules--minimal" x="31.5" y="81.6" class="footer">RULEBOOK §4.2 · P.37</text>
</svg>`,
  "scene": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="88mm" height="63mm" class="scene--minimal bgg-card bgg-card--scene" data-category="cards" data-debug="off" data-size="landscape" data-sizes="landscape bridge-landscape" data-title="Scene Card (Landscape)" data-type="scene" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 88 63">
  <title>Scene Card (Landscape)</title>
  <style>
    .scene--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .scene--minimal .title { font-family: var(--font-display); font-weight: 700; font-size: 3.9px; fill: var(--on-primary); letter-spacing: .1px; }
    .scene--minimal .type-label { font-size: 2.8px; letter-spacing: 1.5px; fill: var(--on-primary); text-anchor: middle; }
    .scene--minimal .body { font-size: 3.4px; }
    .scene--minimal .flavor { font-size: 3px; font-style: italic; fill: var(--ink-soft); }
    .scene--minimal .footer { font-size: 2.3px; letter-spacing: .4px; fill: var(--ink-soft); }
    .scene--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .scene--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .5; }
    .scene--minimal .banner { fill: var(--primary); stroke: var(--gold); stroke-width: .45; }
    .scene--minimal .strip { fill: var(--primary-2); stroke: var(--gold); stroke-width: .35; }
    .scene--minimal .panel { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .4; }
    .scene--minimal .art { fill: url(#art-bg--scene--minimal); stroke: var(--ink); stroke-width: .55; }
    .scene--minimal .icon-cell { fill: var(--secondary); stroke: var(--gold); stroke-width: .5; }
    .scene--minimal .hint { font-size: 3.2px; letter-spacing: 2.4px; text-anchor: middle; fill: var(--ink-soft); opacity: .55; }
  </style>
  <defs>
    <linearGradient id="art-bg--scene--minimal" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0%" stop-color="var(--secondary)"/>
      <stop offset="100%" stop-color="var(--paper)"/>
    </linearGradient>
    <symbol id="icon-sun--scene--minimal" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="5" fill="var(--gold)"/>
      <g stroke="var(--gold)" stroke-width="1.6">
        <path d="M12 1.5v3"/>
        <path d="M12 19.5v3"/>
        <path d="M1.5 12h3"/>
        <path d="M19.5 12h3"/>
        <path d="m4.6 4.6 2.1 2.1"/>
        <path d="m17.3 17.3 2.1 2.1"/>
        <path d="m4.6 19.4 2.1-2.1"/>
        <path d="m17.3 6.7 2.1-2.1"/>
      </g>
    </symbol>
  </defs>
  <g id="card-face--scene--minimal">
    <rect width="86" height="61" x="1" y="1" class="card-face" rx="3"/>
    <rect width="82.4" height="57.4" x="2.8" y="2.8" class="frame" rx="2"/>
  </g>
  <g id="title-band--scene--minimal">
    <rect width="56" height="9" x="4.5" y="4.5" class="banner" rx="1.8"/>
    <text x="7.5" y="10.4" class="title">MARKET SQUARE AT DAWN</text>
  </g>
  <g id="icon-column--scene--minimal" data-slot="icon">
    <rect width="14" height="14" x="4.5" y="16" class="icon-cell" rx="1.6"/>
    <use width="10" height="10" x="6.5" y="18" href="#icon-sun--scene--minimal"/>
    <rect width="14" height="5.2" x="4.5" y="32.5" class="strip" rx="2.6"/>
    <text x="11.5" y="36" class="type-label">SCENE</text>
  </g>
  <g id="art-slot--scene--minimal" data-slot="art">
    <rect width="62.5" height="27" x="21" y="16" class="art" rx="1.4"/>
    <text x="52.2" y="30" class="hint">WIDE ARTWORK</text>
  </g>
  <g id="text-box--scene--minimal">
    <rect width="62.5" height="11" x="21" y="45.5" class="panel" rx="1.4"/>
    <text x="23.5" y="50" class="body">First player places one extra worker here.</text>
    <text x="23.5" y="54" class="flavor">&quot;Every deal starts before the stalls open.&quot;</text>
  </g>
  <text id="footer--scene--minimal" x="68" y="60.2" class="footer">· 103 ·</text>
</svg>`,
  "d2-iso": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="25mm" height="25mm" class="d2-iso--minimal bgg-die bgg-die--d2-iso" data-category="dice" data-size="25mm" data-title="d2 (Spindle)" data-type="d2-iso" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <title>d2 (Spindle)</title>
  <style>
    .d2-iso--minimal .lens-a { fill: var(--mat-face, var(--paper)); stroke: var(--mat-edge, var(--ink)); stroke-width: 1; }
    .d2-iso--minimal .lens-b { fill: var(--mat-face, var(--secondary)); stroke: var(--mat-edge, var(--ink)); stroke-width: 1; }
    .d2-iso--minimal .seam { stroke: var(--mat-edge, var(--ink)); stroke-width: .8; fill: none; }
    .d2-iso--minimal .num { font-family: var(--font-display); font-weight: 700; font-size: 7px; text-anchor: middle; dominant-baseline: central;
      fill: var(--mat-pip, var(--ink)); }
    .d2-iso--minimal .shadow { fill: var(--ink); opacity: .15; }
  </style>
  <ellipse cx="25" cy="44" class="shadow" rx="17" ry="2.6"/>
  <g id="spindle--d2-iso--minimal">
    <path d="M7 25q18-21 18 0T7 25Z" class="lens-a"/>
    <path d="M43 25Q25 4 25 25t18 0Z" class="lens-b"/>
    <path d="M25 9v32" class="seam"/>
    <text x="17" y="25" class="num">1</text>
    <text x="33" y="25" class="num">2</text>
  </g>
</svg>`,
  "d3-iso": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="25mm" height="25mm" class="d3-iso--minimal bgg-die bgg-die--d3-iso" data-category="dice" data-size="25mm" data-title="d3 (Rounded Prism)" data-type="d3-iso" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <title>d3 (Rounded Prism)</title>
  <style>
    .d3-iso--minimal .cap { fill: var(--mat-face, var(--paper)); stroke: var(--mat-edge, var(--ink)); stroke-width: 1; }
    .d3-iso--minimal .band-a { fill: var(--mat-face, var(--secondary)); stroke: var(--mat-edge, var(--ink)); stroke-width: 1; }
    .d3-iso--minimal .band-b { fill: var(--mat-face4, var(--primary-2)); stroke: var(--mat-edge, var(--ink)); stroke-width: 1; }
    .d3-iso--minimal .num { font-family: var(--font-display); font-weight: 700; font-size: 6px; text-anchor: middle; dominant-baseline: central;
      fill: var(--mat-pip, var(--ink)); }
    .d3-iso--minimal .num-inv { fill: var(--mat-face, var(--paper)); }
    .d3-iso--minimal .shadow { fill: var(--ink); opacity: .15; }
  </style>
  <ellipse cx="25" cy="45" class="shadow" rx="15" ry="2.4"/>
  <g id="d3--d3-iso--minimal">
    <path d="m25 30 16-8v14q0 6-7 8l-9 1Z" class="band-b"/>
    <path d="m9 22 16 8v15l-9-1q-7-2-7-8Z" class="band-a"/>
    <path d="M25 6q8 1 16 16l-16 8-16-8Q17 7 25 6Z" class="cap"/>
    <text x="25" y="17" class="num">3</text>
    <text x="17" y="35" class="num">1</text>
    <text x="33" y="34" class="num num-inv">2</text>
  </g>
</svg>`,
  "d3-net": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="60mm" height="68mm" class="d3-net--minimal bgg-die bgg-die--d3-net" data-category="dice" data-debug="off" data-title="d3 Net (print)" data-type="d3-net" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 60 68">
  <title>d3 Net (print)</title>
  <style>
    .d3-net--minimal .cell { fill: var(--paper); stroke: var(--ink); stroke-width: .7; }
    .d3-net--minimal .cap { fill: var(--secondary); stroke: var(--ink); stroke-width: .7; }
    .d3-net--minimal .fold { stroke: var(--ink-soft); stroke-width: .35; stroke-dasharray: 1.2 .9; }
    .d3-net--minimal .num { font-family: var(--font-display); font-weight: 700; font-size: 7px; fill: var(--ink); text-anchor: middle; dominant-baseline: central; }
    .d3-net--minimal .note { font-family: var(--font-body); font-size: 2.6px; fill: var(--ink-soft); }
  </style>
  <g id="faces--d3-net--minimal">
    <rect width="20" height="20" x="20" y="20" class="cell" rx="2.5"/>
    <rect width="20" height="20" y="20" class="cell" rx="2.5"/>
    <rect width="20" height="20" x="40" y="20" class="cell" rx="2.5"/>
    <path d="M22 18h16L30 4Z" class="cap"/>
    <path d="M22 42h16l-8 14Z" class="cap"/>
  </g>
  <g id="folds--d3-net--minimal">
    <path d="M20 20v20" class="fold"/>
    <path d="M40 20v20" class="fold"/>
  </g>
  <g id="numbers--d3-net--minimal">
    <text x="10" y="30" class="num">1</text>
    <text x="30" y="30" class="num">2</text>
    <text x="50" y="30" class="num">3</text>
  </g>
  <text x="1.5" y="64" class="note">D3 net · print at 100% · fold around band, glue caps</text>
</svg>`,
  "d4-iso": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="25mm" height="25mm" class="d4-iso--minimal bgg-die bgg-die--d4-iso" data-category="dice" data-size="25mm" data-title="d4 (Isometric)" data-type="d4-iso" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <title>d4 (Isometric)</title>
  <style>
    .d4-iso--minimal .f-left { fill: var(--mat-face, var(--paper)); stroke: var(--mat-edge, var(--ink)); stroke-width: .9; stroke-linejoin: round; }
    .d4-iso--minimal .f-right { fill: var(--mat-face2, var(--secondary)); stroke: var(--mat-edge, var(--ink)); stroke-width: .9; stroke-linejoin: round; }
    .d4-iso--minimal .f-front { fill: var(--mat-face3, var(--primary)); stroke: var(--mat-edge, var(--ink)); stroke-width: .9; stroke-linejoin: round; }
    .d4-iso--minimal .num-dark { font-family: var(--font-display); font-weight: 700; font-size: 5px; fill: var(--mat-pip, var(--ink)); text-anchor: middle; }
    .d4-iso--minimal .num-light { font-family: var(--font-display); font-weight: 700; font-size: 5px; fill: var(--mat-pip-inv, var(--on-primary)); text-anchor: middle; }
    .d4-iso--minimal .shadow { fill: var(--ink); opacity: .15; }
  </style>
  <ellipse id="shadow--d4-iso--minimal" cx="25" cy="43" class="shadow" rx="16" ry="2.6"/>
  <g id="faces--d4-iso--minimal">
    <path d="M25 7 7 38l18-6Z" class="f-left"/>
    <path d="m25 7 18 31-18-6Z" class="f-right"/>
    <path d="M7 38h36l-18-6Z" class="f-front"/>
    <text x="25" y="37.6" class="num-light">4</text>
    <text x="18" y="27" class="num-dark">4</text>
    <text x="32" y="27" class="num-dark">4</text>
  </g>
</svg>`,
  "d6-iso": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="25mm" height="25mm" class="d6-iso--minimal bgg-die bgg-die--d6-iso" data-category="dice" data-debug="off" data-title="d6 (Isometric)" data-type="d6-iso" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <title>d6 (Isometric)</title>
  <style>
    .d6-iso--minimal .body { fill: var(--mat-face, var(--paper)); stroke: var(--mat-face, var(--paper)); stroke-width: 5; stroke-linejoin: round; }
    /* shading overlays: material shade, default structural black (theme-independent darkening) */
    .d6-iso--minimal .shade-left { fill: var(--mat-shade, #000000); opacity: .10; }
    .d6-iso--minimal .shade-right { fill: var(--mat-shade, #000000); opacity: .20; }
    .d6-iso--minimal .edge { fill: none; stroke: var(--mat-edge, var(--ink)); stroke-opacity: .30; stroke-width: .7; stroke-linecap: round; }
    .d6-iso--minimal .rim { fill: none; stroke: var(--mat-edge, var(--ink)); stroke-opacity: .45; stroke-width: .8; stroke-linejoin: round; }
    .d6-iso--minimal .pip { fill: var(--mat-pip, var(--ink)); }
    .d6-iso--minimal .pip-lip { fill: var(--mat-face, var(--paper)); }
  </style>
  <defs>
    <radialGradient id="die-shadow--d6-iso--minimal" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="var(--ink)" stop-opacity=".28"/>
      <stop offset="70%" stop-color="var(--ink)" stop-opacity=".09"/>
      <stop offset="100%" stop-color="var(--ink)" stop-opacity="0"/>
    </radialGradient>
    <circle id="pip--d6-iso--minimal" r="2.05"/>
  </defs>
  <ellipse id="shadow--d6-iso--minimal" cx="25" cy="46.6" fill="url(#die-shadow--d6-iso--minimal)" rx="18.5" ry="3.4"/>
  <g id="die--d6-iso--minimal">
    <path d="m25 6 18 10v18L25 44 7 34V16Z" class="body"/>
    <path d="m7 16 18 10v18L7 34Z" class="shade-left"/>
    <path d="m25 26 18-10v18L25 44Z" class="shade-right"/>
    <path d="m7 16 18 10 18-10M25 26v18" class="edge"/>
    <g id="pips-face1--d6-iso--minimal">
      <use x="25" y="16.6" class="pip-lip" href="#pip--d6-iso--minimal"/>
      <use x="25" y="16" class="pip" href="#pip--d6-iso--minimal"/>
    </g>
    <g id="pips-face2--d6-iso--minimal">
      <use x="11.5" y="23.6" class="pip-lip" href="#pip--d6-iso--minimal"/>
      <use x="20.5" y="37.6" class="pip-lip" href="#pip--d6-iso--minimal"/>
      <use x="11.5" y="23" class="pip" href="#pip--d6-iso--minimal"/>
      <use x="20.5" y="37" class="pip" href="#pip--d6-iso--minimal"/>
    </g>
    <g id="pips-face3--d6-iso--minimal">
      <use x="29.5" y="27.6" class="pip-lip" href="#pip--d6-iso--minimal"/>
      <use x="34" y="25.6" class="pip-lip" href="#pip--d6-iso--minimal"/>
      <use x="38.5" y="23.6" class="pip-lip" href="#pip--d6-iso--minimal"/>
      <use x="29.5" y="27" class="pip" href="#pip--d6-iso--minimal"/>
      <use x="34" y="25" class="pip" href="#pip--d6-iso--minimal"/>
      <use x="38.5" y="23" class="pip" href="#pip--d6-iso--minimal"/>
    </g>
    <path d="m25 6 18 10v18L25 44 7 34V16Z" class="rim"/>
  </g>
</svg>`,
  "d6-net": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="60mm" height="80mm" class="d6-net--minimal bgg-die bgg-die--d6-net" data-category="dice" data-debug="off" data-title="d6 Net (print)" data-type="d6-net" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 60 80">
  <title>d6 Net (print)</title>
  <style>
    .d6-net--minimal .cell { fill: var(--paper); stroke: var(--ink); stroke-width: .7; }
    .d6-net--minimal .fold { stroke: var(--ink-soft); stroke-width: .35; stroke-dasharray: 1.2 .9; }
    .d6-net--minimal .pip { fill: var(--ink); }
    .d6-net--minimal .face-num { font-family: var(--font-display); font-size: 2.6px; fill: var(--ink-soft); opacity: .6; }
  </style>
  <defs>
    <circle id="pip-def--d6-net--minimal" r="2.1"/>
  </defs>
  <g id="cells--d6-net--minimal">
    <rect width="20" height="20" x="20" class="cell" rx="1"/>
    <rect width="20" height="20" y="20" class="cell" rx="1"/>
    <rect width="20" height="20" x="20" y="20" class="cell" rx="1"/>
    <rect width="20" height="20" x="40" y="20" class="cell" rx="1"/>
    <rect width="20" height="20" x="20" y="40" class="cell" rx="1"/>
    <rect width="20" height="20" x="20" y="60" class="cell" rx="1"/>
  </g>
  <g id="fold-lines--d6-net--minimal">
    <path d="M20 20h20" class="fold"/>
    <path d="M20 40h20" class="fold"/>
    <path d="M20 60h20" class="fold"/>
    <path d="M20 20v20" class="fold"/>
    <path d="M40 20v20" class="fold"/>
  </g>
  <use id="pips-face1--d6-net--minimal" x="30" y="10" class="pip" href="#pip-def--d6-net--minimal"/>
  <g id="pips-face3--d6-net--minimal" class="pip">
    <use x="5" y="25" href="#pip-def--d6-net--minimal"/>
    <use x="10" y="30" href="#pip-def--d6-net--minimal"/>
    <use x="15" y="35" href="#pip-def--d6-net--minimal"/>
  </g>
  <g id="pips-face2--d6-net--minimal" class="pip">
    <use x="25" y="25" href="#pip-def--d6-net--minimal"/>
    <use x="35" y="35" href="#pip-def--d6-net--minimal"/>
  </g>
  <g id="pips-face4--d6-net--minimal" class="pip">
    <use x="45" y="25" href="#pip-def--d6-net--minimal"/>
    <use x="55" y="25" href="#pip-def--d6-net--minimal"/>
    <use x="45" y="35" href="#pip-def--d6-net--minimal"/>
    <use x="55" y="35" href="#pip-def--d6-net--minimal"/>
  </g>
  <g id="pips-face6--d6-net--minimal" class="pip">
    <use x="25" y="45" href="#pip-def--d6-net--minimal"/>
    <use x="25" y="50" href="#pip-def--d6-net--minimal"/>
    <use x="25" y="55" href="#pip-def--d6-net--minimal"/>
    <use x="35" y="45" href="#pip-def--d6-net--minimal"/>
    <use x="35" y="50" href="#pip-def--d6-net--minimal"/>
    <use x="35" y="55" href="#pip-def--d6-net--minimal"/>
  </g>
  <g id="pips-face5--d6-net--minimal" class="pip">
    <use x="25" y="65" href="#pip-def--d6-net--minimal"/>
    <use x="35" y="65" href="#pip-def--d6-net--minimal"/>
    <use x="30" y="70" href="#pip-def--d6-net--minimal"/>
    <use x="25" y="75" href="#pip-def--d6-net--minimal"/>
    <use x="35" y="75" href="#pip-def--d6-net--minimal"/>
  </g>
  <g id="face-numbers--d6-net--minimal">
    <text x="21.4" y="3.4" class="face-num">1</text>
    <text x="1.4" y="23.4" class="face-num">3</text>
    <text x="21.4" y="23.4" class="face-num">2</text>
    <text x="41.4" y="23.4" class="face-num">4</text>
    <text x="21.4" y="43.4" class="face-num">6</text>
    <text x="21.4" y="63.4" class="face-num">5</text>
  </g>
</svg>`,
  "d8-iso": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="25mm" height="25mm" class="d8-iso--minimal bgg-die bgg-die--d8-iso" data-category="dice" data-size="25mm" data-title="d8 (Isometric)" data-type="d8-iso" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <title>d8 (Isometric)</title>
  <style>
    .d8-iso--minimal .f-nw { fill: var(--mat-face, var(--paper)); stroke: var(--mat-edge, var(--ink)); stroke-width: .9; stroke-linejoin: round; }
    .d8-iso--minimal .f-ne { fill: var(--mat-face2, var(--secondary)); stroke: var(--mat-edge, var(--ink)); stroke-width: .9; stroke-linejoin: round; }
    .d8-iso--minimal .f-sw { fill: var(--mat-face3, var(--primary)); stroke: var(--mat-edge, var(--ink)); stroke-width: .9; stroke-linejoin: round; }
    .d8-iso--minimal .f-se { fill: var(--mat-face4, var(--primary-2)); stroke: var(--mat-edge, var(--ink)); stroke-width: .9; stroke-linejoin: round; }
    .d8-iso--minimal .num-dark { font-family: var(--font-display); font-weight: 700; font-size: 4.6px; fill: var(--mat-pip, var(--ink)); text-anchor: middle; }
    .d8-iso--minimal .num-light { font-family: var(--font-display); font-weight: 700; font-size: 4.6px; fill: var(--mat-pip-inv, var(--on-primary)); text-anchor: middle; }
    .d8-iso--minimal .shadow { fill: var(--ink); opacity: .15; }
  </style>
  <ellipse id="shadow--d8-iso--minimal" cx="25" cy="46" class="shadow" rx="15" ry="2.4"/>
  <g id="faces--d8-iso--minimal">
    <path d="M25 5 7 25l17 2Z" class="f-nw"/>
    <path d="m25 5 18 20-19 2Z" class="f-ne"/>
    <path d="m7 25 18 20-1-18Z" class="f-sw"/>
    <path d="M43 25 25 45l-1-18Z" class="f-se"/>
    <text x="18.5" y="21" class="num-dark">3</text>
    <text x="31" y="21" class="num-dark">6</text>
    <text x="18" y="33" class="num-light">1</text>
    <text x="31" y="33" class="num-light">8</text>
  </g>
</svg>`,
  "die-face-1": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="face-1--minimal bgg-die bgg-die--face-1" data-category="dice" data-size="20mm" data-title="Die Face 1" data-type="die-face-1" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 40 40">
  <title>Die Face 1</title>
  <style>
    .face-1--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.2; }
    .face-1--minimal .pip { fill: var(--ink); }
  </style>
  <defs>
    <circle id="pip--face-1--minimal" r="3"/>
  </defs>
  <g id="die-face--face-1--minimal">
    <rect width="36" height="36" x="2" y="2" class="face" rx="6"/>
    <use x="20" y="20" class="pip" href="#pip--face-1--minimal"/>
  </g>
</svg>`,
  "die-face-2": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="face-2--minimal bgg-die bgg-die--face-2" data-category="dice" data-size="20mm" data-title="Die Face 2" data-type="die-face-2" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 40 40">
  <title>Die Face 2</title>
  <style>
    .face-2--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.2; }
    .face-2--minimal .pip { fill: var(--ink); }
  </style>
  <defs>
    <circle id="pip--face-2--minimal" r="3"/>
  </defs>
  <g id="die-face--face-2--minimal">
    <rect width="36" height="36" x="2" y="2" class="face" rx="6"/>
    <use x="11" y="11" class="pip" href="#pip--face-2--minimal"/>
    <use x="29" y="29" class="pip" href="#pip--face-2--minimal"/>
  </g>
</svg>`,
  "die-face-3": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="face-3--minimal bgg-die bgg-die--face-3" data-category="dice" data-size="20mm" data-title="Die Face 3" data-type="die-face-3" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 40 40">
  <title>Die Face 3</title>
  <style>
    .face-3--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.2; }
    .face-3--minimal .pip { fill: var(--ink); }
  </style>
  <defs>
    <circle id="pip--face-3--minimal" r="3"/>
  </defs>
  <g id="die-face--face-3--minimal">
    <rect width="36" height="36" x="2" y="2" class="face" rx="6"/>
    <use x="11" y="11" class="pip" href="#pip--face-3--minimal"/>
    <use x="20" y="20" class="pip" href="#pip--face-3--minimal"/>
    <use x="29" y="29" class="pip" href="#pip--face-3--minimal"/>
  </g>
</svg>`,
  "die-face-4": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="face-4--minimal bgg-die bgg-die--face-4" data-category="dice" data-size="20mm" data-title="Die Face 4" data-type="die-face-4" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 40 40">
  <title>Die Face 4</title>
  <style>
    .face-4--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.2; }
    .face-4--minimal .pip { fill: var(--ink); }
  </style>
  <defs>
    <circle id="pip--face-4--minimal" r="3"/>
  </defs>
  <g id="die-face--face-4--minimal">
    <rect width="36" height="36" x="2" y="2" class="face" rx="6"/>
    <use x="11" y="11" class="pip" href="#pip--face-4--minimal"/>
    <use x="29" y="11" class="pip" href="#pip--face-4--minimal"/>
    <use x="11" y="29" class="pip" href="#pip--face-4--minimal"/>
    <use x="29" y="29" class="pip" href="#pip--face-4--minimal"/>
  </g>
</svg>`,
  "die-face-5": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="face-5--minimal bgg-die bgg-die--face-5" data-category="dice" data-size="20mm" data-title="Die Face 5" data-type="die-face-5" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 40 40">
  <title>Die Face 5</title>
  <style>
    .face-5--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.2; }
    .face-5--minimal .pip { fill: var(--ink); }
  </style>
  <defs>
    <circle id="pip--face-5--minimal" r="3"/>
  </defs>
  <g id="die-face--face-5--minimal">
    <rect width="36" height="36" x="2" y="2" class="face" rx="6"/>
    <use x="11" y="11" class="pip" href="#pip--face-5--minimal"/>
    <use x="29" y="11" class="pip" href="#pip--face-5--minimal"/>
    <use x="20" y="20" class="pip" href="#pip--face-5--minimal"/>
    <use x="11" y="29" class="pip" href="#pip--face-5--minimal"/>
    <use x="29" y="29" class="pip" href="#pip--face-5--minimal"/>
  </g>
</svg>`,
  "die-face-6": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="face-6--minimal bgg-die bgg-die--face-6" data-category="dice" data-size="20mm" data-title="Die Face 6" data-type="die-face-6" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 40 40">
  <title>Die Face 6</title>
  <style>
    .face-6--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.2; }
    .face-6--minimal .pip { fill: var(--ink); }
  </style>
  <defs>
    <circle id="pip--face-6--minimal" r="3"/>
  </defs>
  <g id="die-face--face-6--minimal">
    <rect width="36" height="36" x="2" y="2" class="face" rx="6"/>
    <use x="11" y="10" class="pip" href="#pip--face-6--minimal"/>
    <use x="11" y="20" class="pip" href="#pip--face-6--minimal"/>
    <use x="11" y="30" class="pip" href="#pip--face-6--minimal"/>
    <use x="29" y="10" class="pip" href="#pip--face-6--minimal"/>
    <use x="29" y="20" class="pip" href="#pip--face-6--minimal"/>
    <use x="29" y="30" class="pip" href="#pip--face-6--minimal"/>
  </g>
</svg>`,
  "knight": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="knight--minimal bgg-pawn bgg-pawn--knight" data-category="pawns" data-debug="off" data-size="20mm" data-title="Knight Pawn" data-type="knight" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 100 100">
  <title>Knight Pawn</title>
  <style>
    .knight--minimal .body { fill: var(--primary); }
    .knight--minimal .eye { fill: var(--paper); }
    .knight--minimal .shade { fill: var(--ink); opacity: .15; }
    .knight--minimal .base { fill: var(--primary); stroke: var(--ink); stroke-opacity: .35; stroke-width: 2; }
  </style>
  <ellipse cx="50" cy="95" class="shade" rx="26" ry="4"/>
  <g id="knight--knight--minimal">
    <path d="M38 84c-2-14 2-24 10-30-8 2-15-1-17-9-1-5 1-9 5-12-1-6 2-14 10-19 6-4 14-5 20-2l8-6c1 5-1 9-5 12 5 4 7 11 5 20-2 14-10 24-16 32-3 5-4 10-4 14Z" class="body"/>
    <path d="M33 84h27q4 0 4 4 0 3-4 3H33q-4 0-4-3 0-4 4-4Z" class="base"/>
    <circle cx="58" cy="22" r="3.2" class="eye"/>
  </g>
</svg>`,
  "meeple": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="meeple--minimal bgg-pawn bgg-pawn--meeple" data-category="pawns" data-debug="off" data-size="20mm" data-title="Meeple" data-type="meeple" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 100 100">
  <title>Meeple</title>
  <style>
    .meeple--minimal .body { fill: var(--primary); }
    .meeple--minimal .shade { fill: var(--ink); opacity: .15; }
  </style>
  <g id="meeple--meeple--minimal">
    <ellipse cx="50" cy="94" class="shade" rx="26" ry="4"/>
    <g class="body">
      <circle id="head--meeple--minimal" cx="50" cy="20.5" r="13"/>
      <rect id="torso--meeple--minimal" width="18" height="17" x="41" y="32" rx="4"/>
      <rect id="arm-left--meeple--minimal" width="32" height="10" x="17" y="34" rx="5" transform="rotate(15 46 39)"/>
      <rect id="arm-right--meeple--minimal" width="32" height="10" x="51" y="34" rx="5" transform="rotate(-15 54 39)"/>
      <path id="base--meeple--minimal" d="M39 44h22l7 35q1.5 7-5.5 7H57q-5.5 0-6.2-5l-.8-9-.8 9q-.7 5-6.2 5h-5.5q-7 0-5.5-7Z"/>
    </g>
  </g>
</svg>`,
  "rabbit": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="rabbit--minimal bgg-pawn bgg-pawn--rabbit" data-category="pawns" data-debug="off" data-size="20mm" data-title="Rabbit Pawn" data-type="rabbit" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 100 100">
  <title>Rabbit Pawn</title>
  <style>
    .rabbit--minimal .body { fill: var(--primary); }
    .rabbit--minimal .shade { fill: var(--ink); opacity: .15; }
  </style>
  <g id="rabbit--rabbit--minimal">
    <ellipse cx="50" cy="94" class="shade" rx="24" ry="4"/>
    <g class="body">
      <ellipse id="ear-left--rabbit--minimal" cx="41" cy="16" rx="6.5" ry="16" transform="rotate(-8 41 16)"/>
      <ellipse id="ear-right--rabbit--minimal" cx="57" cy="15" rx="6.5" ry="17" transform="rotate(6 57 15)"/>
      <circle id="head--rabbit--minimal" cx="50" cy="38" r="12"/>
      <ellipse id="haunch--rabbit--minimal" cx="55" cy="68" rx="20" ry="16"/>
      <ellipse id="chest--rabbit--minimal" cx="42" cy="58" rx="11" ry="13"/>
      <circle id="tail--rabbit--minimal" cx="73" cy="72" r="6"/>
      <rect id="foot--rabbit--minimal" width="26" height="9" x="30" y="76" rx="4.5"/>
    </g>
  </g>
</svg>`,
  "standee": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="28mm" class="standee--minimal bgg-pawn bgg-pawn--standee" data-category="pawns" data-debug="off" data-size="20mm" data-title="Standee (cardboard miniature)" data-type="standee" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 40 56">
  <title>Standee (cardboard miniature)</title>
  <style>
    .standee--minimal .silhouette { fill: var(--primary); }
    .standee--minimal .post { fill: var(--primary-2); }
    .standee--minimal .base { fill: var(--secondary); stroke: var(--ink); stroke-width: 1.2; }
    .standee--minimal .tab { fill: var(--primary-2); stroke: var(--ink); stroke-width: .8; }
    .standee--minimal .shade { fill: var(--ink); opacity: .15; }
  </style>
  <g id="standee--standee--minimal">
    <ellipse cx="20" cy="53" class="shade" rx="16" ry="2.6"/>
    <path d="M20 3a5.5 5.5 0 0 1 5.5 5.5A5.5 5.5 0 0 1 20 14a5.5 5.5 0 0 1-5.5-5.5A5.5 5.5 0 0 1 20 3m-7 14q7-3 14 0l3 17q-10 4-20 0Z" class="silhouette"/>
    <path d="M18 34h4v8h-4z" class="post"/>
    <rect width="8" height="5" x="16" y="39" class="tab" rx="1"/>
    <ellipse cx="20" cy="47.5" class="base" rx="14" ry="5"/>
  </g>
</svg>`,
  "wizard": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="wizard--minimal bgg-pawn bgg-pawn--wizard" data-category="pawns" data-debug="off" data-size="20mm" data-title="Wizard Pawn" data-type="wizard" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 100 100">
  <title>Wizard Pawn</title>
  <style>
    .wizard--minimal .body { fill: var(--primary); }
    .wizard--minimal .hat { fill: var(--primary-2); }
    .wizard--minimal .accent { fill: var(--gold); }
    .wizard--minimal .shade { fill: var(--ink); opacity: .15; }
  </style>
  <ellipse cx="50" cy="94" class="shade" rx="26" ry="4"/>
  <g id="wizard--wizard--minimal">
    <g class="body">
      <path id="hat--wizard--minimal" d="M50 4c8 16 12 26 14 36H36c2-10 6-20 14-36" class="hat"/>
      <path id="brim--wizard--minimal" d="M30 40q20-6 40 0-4 6-20 6t-20-6"/>
      <circle id="head--wizard--minimal" cx="50" cy="52" r="10"/>
      <path id="robe--wizard--minimal" d="M40 60h20l7 24q1.5 6-5 6H38q-6.5 0-5-6Z"/>
    </g>
    <g id="staff--wizard--minimal">
      <rect width="4" height="48" x="73" y="42" class="hat" rx="2"/>
      <circle cx="75" cy="38" r="6" class="accent"/>
    </g>
    <path d="M44 70h12l2 8H42Z" class="accent" opacity=".9"/>
  </g>
</svg>`,
  "marker-arrow": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="arrow--minimal bgg-token bgg-token--arrow" data-category="tokens" data-debug="off" data-size="20mm" data-title="Turn Marker Arrow" data-type="marker-arrow" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <title>Turn Marker Arrow</title>
  <style>
    .arrow--minimal .arrow { fill: var(--primary); stroke: var(--ink); stroke-width: 1.2; stroke-linejoin: round; }
    .arrow--minimal .sheen { fill: var(--on-primary); opacity: .25; }
    .arrow--minimal .shadow { fill: var(--ink); opacity: .12; }
  </style>
  <g id="marker--arrow--minimal">
    <ellipse cx="25" cy="47" class="shadow" rx="15" ry="2.2"/>
    <path d="m25 4 19 22-12-2 2 22H16l2-22-12 2Z" class="arrow"/>
    <path d="m25 8 13 16.5-6.5-.9L25 13Z" class="sheen"/>
  </g>
</svg>`,
  "chip": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="chip--minimal bgg-token bgg-token--chip" data-category="tokens" data-debug="off" data-size="20mm" data-title="Currency Chip" data-type="chip" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <title>Currency Chip</title>
  <style>
    .chip--minimal .rim { fill: var(--primary); stroke: var(--ink); stroke-width: 1; }
    .chip--minimal .face { fill: var(--paper); }
    .chip--minimal .ring { fill: none; stroke: var(--gold); stroke-width: 1; stroke-dasharray: 2.4 1.4; }
    .chip--minimal .denom { font-family: var(--font-display); font-weight: 700; font-size: 15px; fill: var(--ink); text-anchor: middle; }
    .chip--minimal .shadow { fill: var(--ink); opacity: .12; }
  </style>
  <g id="chip--chip--minimal">
    <ellipse cx="25" cy="47.5" class="shadow" rx="20" ry="2.4"/>
    <circle cx="25" cy="25" r="23.6" class="rim"/>
    <circle cx="25" cy="25" r="19" class="face"/>
    <circle cx="25" cy="25" r="15.5" class="ring"/>
    <text x="25" y="31" class="denom">5</text>
  </g>
</svg>`,
  "coin": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="coin--minimal bgg-token bgg-token--coin" data-category="tokens" data-debug="off" data-size="20mm" data-title="Gold Coin" data-type="coin" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <title>Gold Coin</title>
  <style>
    .coin--minimal .rim { fill: var(--gold); stroke: var(--ink); stroke-width: 1.2; }
    .coin--minimal .inner { fill: none; stroke: var(--ink); stroke-width: .6; stroke-dasharray: 1.1 .8; opacity: .55; }
    .coin--minimal .mark { font-family: var(--font-display); font-weight: 700; font-size: 15px; fill: var(--ink); text-anchor: middle; opacity: .8; }
    .coin--minimal .shadow { fill: var(--ink); opacity: .12; }
  </style>
  <g id="coin--coin--minimal">
    <ellipse cx="25" cy="47.5" class="shadow" rx="19" ry="2.3"/>
    <circle cx="25" cy="25" r="23" class="rim"/>
    <circle cx="25" cy="25" r="17.5" class="inner"/>
    <text x="25" y="31" class="mark">G</text>
  </g>
</svg>`,
  "cube": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="cube--minimal bgg-token bgg-token--cube" data-category="tokens" data-debug="off" data-size="20mm" data-title="Resource Cube" data-type="cube" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <title>Resource Cube</title>
  <style>
    .cube--minimal .cube-top { fill: var(--paper); stroke: var(--ink); stroke-width: .8; stroke-linejoin: round; }
    .cube--minimal .cube-left { fill: var(--secondary); stroke: var(--ink); stroke-width: .8; stroke-linejoin: round; }
    .cube--minimal .cube-right { fill: var(--primary-2); stroke: var(--ink); stroke-width: .8; stroke-linejoin: round; }
    .cube--minimal .shadow { fill: var(--ink); opacity: .15; }
  </style>
  <g id="cube--cube--minimal">
    <ellipse cx="25" cy="45.5" class="shadow" rx="15" ry="2.6"/>
    <path d="m25 8 16 9-16 9-16-9Z" class="cube-top"/>
    <path d="m9 17 16 9v16L9 33Z" class="cube-left"/>
    <path d="m25 26 16-9v16l-16 9Z" class="cube-right"/>
  </g>
</svg>`,
  "star-marker": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="star--minimal bgg-token bgg-token--star" data-category="tokens" data-debug="off" data-size="20mm" data-title="Victory Star" data-type="star-marker" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <title>Victory Star</title>
  <style>
    .star--minimal .star { fill: var(--gold); stroke: var(--ink); stroke-width: 1.1; stroke-linejoin: round; }
    .star--minimal .glow { fill: var(--gold); opacity: .25; }
    .star--minimal .shadow { fill: var(--ink); opacity: .12; }
  </style>
  <g id="star--star--minimal">
    <ellipse cx="25" cy="46" class="shadow" rx="16" ry="2.4"/>
    <circle cx="25" cy="25" r="21" class="glow"/>
    <path d="m25 3 5.6 14.4 15.2.7-11.9 9.8L38.8 43 25 34.2 11.2 43l4.9-15.1-11.9-9.8 15.2-.7Z" class="star"/>
  </g>
</svg>`,
  "card-flip": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="31.5mm" height="44mm" class="card-flip--minimal bgg-anim bgg-anim--card-flip" data-category="animated" data-size="poker-half" data-title="Card Flip" data-type="card-flip" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
  <title>Card Flip</title>
  <style>
    .card-flip--minimal text { font-family: var(--font-body); fill: var(--ink); }
    .card-flip--minimal .title { font-family: var(--font-display); font-weight: 700; font-size: 3.4px; fill: var(--on-primary); text-anchor: middle; }
    .card-flip--minimal .body { font-size: 3px; }
    .card-flip--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .card-flip--minimal .banner { fill: var(--primary); stroke: var(--gold); stroke-width: .45; }
    .card-flip--minimal .panel { fill: var(--paper); stroke: var(--ink-soft); stroke-width: .4; }
    .card-flip--minimal .strip { fill: var(--primary-2); }
    .card-flip--minimal .medallion { fill: var(--primary-2); stroke: var(--gold); stroke-width: .7; }
    .card-flip--minimal .field { fill: url(#field-bg--card-flip--minimal); stroke: var(--gold); stroke-width: .6; }
    .card-flip--minimal .ring { fill: none; stroke: var(--on-primary); stroke-width: .5; stroke-dasharray: 1.6 1.1; opacity: .85; }
    .card-flip--minimal.bgg-anim--card-flip .half-back { transform-box: fill-box; transform-origin: 50% 50%;
      animation: flipBack 2.6s cubic-bezier(0.45, 0, 0.55, 1) infinite; }
    .card-flip--minimal.bgg-anim--card-flip .half-front { transform-box: fill-box; transform-origin: 50% 50%;
      animation: flipFront 2.6s cubic-bezier(0.45, 0, 0.55, 1) infinite; }
    @keyframes flipBack {
      0%, 42%, 100% { transform: scaleX(1); opacity: 1; }
      46%, 96% { transform: scaleX(0); opacity: 0; }
    }
    @keyframes flipFront {
      0%, 46%, 100% { transform: scaleX(0); opacity: 0; }
      50%, 92% { transform: scaleX(1); opacity: 1; }
    }
    @media (prefers-reduced-motion: reduce) {
      .card-flip--minimal.bgg-anim--card-flip .half-back { animation: none; }
      .card-flip--minimal.bgg-anim--card-flip .half-front { animation: none; opacity: 0; }
    }
    @media print {
      .card-flip--minimal.bgg-anim--card-flip .half-back { animation: none; }
      .card-flip--minimal.bgg-anim--card-flip .half-front { animation: none; opacity: 0; }
    }
  </style>
  <defs>
    <linearGradient id="field-bg--card-flip--minimal" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stop-color="var(--secondary)"/>
      <stop offset="100%" stop-color="var(--paper)"/>
    </linearGradient>
    <pattern id="lattice--card-flip--minimal" width="7" height="7" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
      <path fill="var(--paper)" d="M0 0h7v7H0z"/>
      <path fill="none" stroke="var(--primary-2)" stroke-width=".55" d="m3.5.8 2.7 2.7-2.7 2.7L.8 3.5Z"/>
    </pattern>
  </defs>
  <g id="face-back--card-flip--minimal" class="half-back">
    <rect width="61" height="86" x="1" y="1" class="card-face" rx="3"/>
    <rect width="50" height="75" x="6.5" y="6.5" fill="url(#lattice--card-flip--minimal)" class="field" rx="1.8"/>
    <circle cx="31.5" cy="44" r="11" class="ring"/>
    <path fill="var(--gold)" stroke="var(--on-primary)" stroke-width=".4" d="m31.5 36 7 8-7 8-7-8Z"/>
  </g>
  <g id="face-front--card-flip--minimal" class="half-front">
    <rect width="61" height="86" x="1" y="1" class="card-face" rx="3"/>
    <rect width="54" height="9.5" x="4.5" y="4" class="banner" rx="1.8"/>
    <text x="31.5" y="10.2" class="title">MOMENT OF TRUTH</text>
    <circle cx="31.5" cy="34" r="12" class="medallion"/>
    <rect width="53" height="25" x="5" y="52" class="panel" rx="1.4"/>
    <text x="7.5" y="57.4" class="body">Flip a card: on an event, all</text>
    <text x="7.5" y="62" class="body">players discard one good;</text>
    <text x="7.5" y="66.6" class="body">otherwise gain two.</text>
    <rect width="23" height="4.6" x="20" y="79" class="strip" rx="2.3"/>
  </g>
</svg>`,
  "chip-bob": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="chip-bob--minimal bgg-anim bgg-anim--chip-bob" data-category="animated" data-size="20mm" data-title="Currency Chip (bobbing)" data-type="chip-bob" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 20 20">
  <title>Currency Chip (bobbing)</title>
  <style>
    .chip-bob--minimal.bgg-anim--chip-bob .rim { fill: var(--primary); stroke: var(--ink); stroke-width: .7; }
    .chip-bob--minimal.bgg-anim--chip-bob .face { fill: var(--paper); stroke: var(--gold); stroke-width: .5; stroke-dasharray: 1.5 1; }
    .chip-bob--minimal.bgg-anim--chip-bob .denom { font-family: var(--font-display); font-weight: 700; font-size: 6px; fill: var(--ink); text-anchor: middle; }
    .chip-bob--minimal.bgg-anim--chip-bob .shadow { fill: var(--ink); opacity: .15; }
    .chip-bob--minimal.bgg-anim--chip-bob .bob {
      transform-box: fill-box;
      transform-origin: 50% 100%;
      animation: bobChip 1.8s cubic-bezier(0.28, 0.84, 0.42, 1) infinite alternate;
    }
    .chip-bob--minimal.bgg-anim--chip-bob .shadow-pulse {
      transform-box: fill-box;
      transform-origin: 50% 50%;
      animation: bobChipShadow 1.8s cubic-bezier(0.28, 0.84, 0.42, 1) infinite alternate;
    }
    @keyframes bobChip {
      0%   { transform: translateY(0) scale(1, 1); }
      50%  { transform: translateY(-0.8px) scale(0.985, 1.03); }
      100% { transform: translateY(-1.6px) scale(1, 1); }
    }
    @keyframes bobChipShadow {
      0%   { transform: scale(1); }
      100% { transform: scale(0.78); }
    }
    @media (prefers-reduced-motion: reduce) {
      .chip-bob--minimal.bgg-anim--chip-bob .bob, .chip-bob--minimal.bgg-anim--chip-bob .shadow-pulse { animation: none; }
    }
    @media print {
      .chip-bob--minimal.bgg-anim--chip-bob .bob, .chip-bob--minimal.bgg-anim--chip-bob .shadow-pulse { animation: none; }
    }
  </style>
  <ellipse id="shadow--chip-bob--minimal" class="shadow shadow-pulse" rx="6.8" ry="1.3" transform="translate(10 17.4)"/>
  <g id="placement--chip-bob--minimal" class="bob" transform="translate(10 10)">
    <circle r="7.6" class="rim"/>
    <circle r="5.4" class="face"/>
    <text y="2.2" class="denom">5</text>
  </g>
</svg>`,
  "coin-spin": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="coin-spin--minimal bgg-anim bgg-anim--coin-spin" data-category="animated" data-size="20mm" data-title="Gold Coin (spin)" data-type="coin-spin" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <title>Gold Coin (spin)</title>
  <style>
    .coin-spin--minimal.bgg-anim--coin-spin .rim { fill: var(--gold); stroke: var(--ink); stroke-width: 1.2; }
    .coin-spin--minimal.bgg-anim--coin-spin .inner { fill: none; stroke: var(--ink); stroke-width: .6; stroke-dasharray: 1.1 .8; opacity: .55; }
    .coin-spin--minimal.bgg-anim--coin-spin .mark { font-family: var(--font-display); font-weight: 700; font-size: 15px; fill: var(--ink); text-anchor: middle; }
    .coin-spin--minimal.bgg-anim--coin-spin .shadow { fill: var(--ink); opacity: .12; }
    .coin-spin--minimal.bgg-anim--coin-spin .spin {
      transform-box: fill-box; transform-origin: 50% 50%;
      animation: coinSpin 1.6s linear infinite;
    }
    .coin-spin--minimal.bgg-anim--coin-spin .spin-shadow {
      transform-box: fill-box; transform-origin: 50% 50%;
      animation: coinSpinShadow 1.6s linear infinite;
    }
    @keyframes coinSpin {
      0%   { transform: scaleX(1); }
      20%  { transform: scaleX(.28); }
      40%  { transform: scaleX(1); }
      60%  { transform: scaleX(1); }
      80%  { transform: scaleX(.28); }
      100% { transform: scaleX(1); }
    }
    @keyframes coinSpinShadow {
      0%, 40%, 60%, 100% { transform: scaleX(1); }
      20%, 80% { transform: scaleX(.35); }
    }
    @media (prefers-reduced-motion: reduce) {
      .coin-spin--minimal.bgg-anim--coin-spin .spin, .coin-spin--minimal.bgg-anim--coin-spin .spin-shadow { animation: none; }
    }
    @media print {
      .coin-spin--minimal.bgg-anim--coin-spin .spin, .coin-spin--minimal.bgg-anim--coin-spin .spin-shadow { animation: none; }
    }
  </style>
  <g id="placement--coin-spin--minimal">
    <ellipse cx="25" cy="47" class="shadow spin-shadow" rx="19" ry="2.3"/>
    <g class="spin">
      <circle cx="25" cy="25" r="22.5" class="rim"/>
      <circle cx="25" cy="25" r="17" class="inner"/>
      <text x="25" y="31" class="mark">G</text>
    </g>
  </g>
</svg>`,
  "d6-tumble": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="25mm" height="25mm" class="d6-tumble--minimal bgg-anim bgg-anim--d6-tumble" data-category="animated" data-size="25mm" data-title="d6 (tumble spinner)" data-type="d6-tumble" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <title>d6 (tumble spinner)</title>
  <style>
    .d6-tumble--minimal.bgg-anim--d6-tumble .body { fill: var(--paper); stroke: var(--paper); stroke-width: 5; stroke-linejoin: round; }
    /* structural-black overlays: shading must darken in every theme (ink would lighten dark themes) */
    .d6-tumble--minimal.bgg-anim--d6-tumble .shade-left { fill: #000000; opacity: .10; }
    .d6-tumble--minimal.bgg-anim--d6-tumble .shade-right { fill: #000000; opacity: .20; }
    .d6-tumble--minimal.bgg-anim--d6-tumble .edge { fill: none; stroke: var(--ink); stroke-opacity: .30; stroke-width: .7; stroke-linecap: round; }
    .d6-tumble--minimal.bgg-anim--d6-tumble .rim { fill: none; stroke: var(--ink); stroke-opacity: .45; stroke-width: .8; stroke-linejoin: round; }
    .d6-tumble--minimal.bgg-anim--d6-tumble .pip { fill: var(--ink); }
    .d6-tumble--minimal.bgg-anim--d6-tumble .pip-lip { fill: var(--paper); }
    .d6-tumble--minimal.bgg-anim--d6-tumble .tumble {
      transform-box: fill-box;
      transform-origin: 50% 50%;
      animation: tumbleDie 3.2s ease-in-out infinite;
    }
    @keyframes tumbleDie {
      0%   { transform: rotate(0deg)   translateY(0); }
      18%  { transform: rotate(30deg)  translateY(-3px) scale(1.05); }
      45%  { transform: rotate(250deg) translateY(0); }
      52%  { transform: rotate(280deg) translateY(-1.5px); }
      75%  { transform: rotate(360deg) translateY(0); }
      100% { transform: rotate(360deg) translateY(0); }
    }
    .d6-tumble--minimal.bgg-anim--d6-tumble .shadow-flatten {
      transform-box: fill-box;
      transform-origin: 50% 50%;
      animation: tumbleShadow 3.2s ease-in-out infinite;
    }
    @keyframes tumbleShadow {
      0%, 100% { transform: scale(1); }
      18%      { transform: scale(1.12); }
      45%      { transform: scale(0.9); }
      75%      { transform: scale(1); }
    }
    @media (prefers-reduced-motion: reduce) {
      .d6-tumble--minimal.bgg-anim--d6-tumble .tumble, .d6-tumble--minimal.bgg-anim--d6-tumble .shadow-flatten { animation: none; }
    }
    @media print {
      .d6-tumble--minimal.bgg-anim--d6-tumble .tumble, .d6-tumble--minimal.bgg-anim--d6-tumble .shadow-flatten { animation: none; }
    }
  </style>
  <defs>
    <radialGradient id="die-shadow--d6-tumble--minimal" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="var(--ink)" stop-opacity=".28"/>
      <stop offset="70%" stop-color="var(--ink)" stop-opacity=".09"/>
      <stop offset="100%" stop-color="var(--ink)" stop-opacity="0"/>
    </radialGradient>
    <circle id="pip--d6-tumble--minimal" r="2.05"/>
  </defs>
  <ellipse id="shadow--d6-tumble--minimal" fill="url(#die-shadow--d6-tumble--minimal)" class="shadow-flatten" rx="18.5" ry="3.4" transform="translate(25 46.6)"/>
  <g id="die--d6-tumble--minimal" class="tumble">
    <path d="m25 6 18 10v18L25 44 7 34V16Z" class="body"/>
    <path d="m7 16 18 10v18L7 34Z" class="shade-left"/>
    <path d="m25 26 18-10v18L25 44Z" class="shade-right"/>
    <path d="m7 16 18 10 18-10M25 26v18" class="edge"/>
    <g id="pips-face1--d6-tumble--minimal">
      <use x="25" y="16.6" class="pip-lip" href="#pip--d6-tumble--minimal"/>
      <use x="25" y="16" class="pip" href="#pip--d6-tumble--minimal"/>
    </g>
    <g id="pips-face2--d6-tumble--minimal">
      <use x="11.5" y="23.6" class="pip-lip" href="#pip--d6-tumble--minimal"/>
      <use x="20.5" y="37.6" class="pip-lip" href="#pip--d6-tumble--minimal"/>
      <use x="11.5" y="23" class="pip" href="#pip--d6-tumble--minimal"/>
      <use x="20.5" y="37" class="pip" href="#pip--d6-tumble--minimal"/>
    </g>
    <g id="pips-face3--d6-tumble--minimal">
      <use x="29.5" y="27.6" class="pip-lip" href="#pip--d6-tumble--minimal"/>
      <use x="34" y="25.6" class="pip-lip" href="#pip--d6-tumble--minimal"/>
      <use x="38.5" y="23.6" class="pip-lip" href="#pip--d6-tumble--minimal"/>
      <use x="29.5" y="27" class="pip" href="#pip--d6-tumble--minimal"/>
      <use x="34" y="25" class="pip" href="#pip--d6-tumble--minimal"/>
      <use x="38.5" y="23" class="pip" href="#pip--d6-tumble--minimal"/>
    </g>
    <path d="m25 6 18 10v18L25 44 7 34V16Z" class="rim"/>
  </g>
</svg>`,
  "gem-pulse": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="14mm" height="14mm" class="gem-pulse--minimal bgg-anim bgg-anim--gem-pulse" data-category="animated" data-size="14mm" data-title="Cost Gem (pulse)" data-type="gem-pulse" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 14 14">
  <title>Cost Gem (pulse)</title>
  <style>
    .gem-pulse--minimal.bgg-anim--gem-pulse .gem { fill: var(--primary); stroke: var(--gold); stroke-width: .5; }
    .gem-pulse--minimal.bgg-anim--gem-pulse .val { font-family: var(--font-display); font-weight: 700; font-size: 5.2px; fill: var(--on-primary); text-anchor: middle; }
    .gem-pulse--minimal.bgg-anim--gem-pulse .ring { fill: none; stroke: var(--gold); stroke-width: .45; stroke-dasharray: 1.2 .9; }
    .gem-pulse--minimal.bgg-anim--gem-pulse .pulse {
      transform-box: fill-box;
      transform-origin: 50% 50%;
      animation: pulseGem 1.4s ease-in-out infinite alternate;
    }
    .gem-pulse--minimal.bgg-anim--gem-pulse .ring-wave {
      transform-box: fill-box;
      transform-origin: 50% 50%;
      animation: pulseGemRing 1.4s ease-out infinite;
    }
    @keyframes pulseGem {
      from { transform: scale(1); }
      to   { transform: scale(1.1); }
    }
    @keyframes pulseGemRing {
      from { transform: scale(0.92); opacity: 0.9; }
      to   { transform: scale(1.22); opacity: 0; }
    }
    @media (prefers-reduced-motion: reduce) {
      .gem-pulse--minimal.bgg-anim--gem-pulse .pulse, .gem-pulse--minimal.bgg-anim--gem-pulse .ring-wave { animation: none; }
      .gem-pulse--minimal.bgg-anim--gem-pulse .ring-wave { opacity: .45; }
    }
    @media print {
      .gem-pulse--minimal.bgg-anim--gem-pulse .pulse, .gem-pulse--minimal.bgg-anim--gem-pulse .ring-wave { animation: none; }
      .gem-pulse--minimal.bgg-anim--gem-pulse .ring-wave { opacity: .45; }
    }
  </style>
  <g id="placement--gem-pulse--minimal" transform="translate(7 7)">
    <circle r="6" class="ring ring-wave"/>
    <g class="pulse">
      <path d="m0-5.3 4.6 2.7v5.2L0 5.3l-4.6-2.7v-5.2Z" class="gem"/>
      <text y="1.9" class="val">4</text>
    </g>
  </g>
</svg>`,
  "marker-ping": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="marker-ping--minimal bgg-anim bgg-anim--marker-ping" data-category="animated" data-size="20mm" data-title="Turn Marker (ping)" data-type="marker-ping" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <title>Turn Marker (ping)</title>
  <style>
    .marker-ping--minimal.bgg-anim--marker-ping .arrow { fill: var(--primary); stroke: var(--ink); stroke-width: 1.2; stroke-linejoin: round; }
    .marker-ping--minimal.bgg-anim--marker-ping .sheen { fill: var(--on-primary); opacity: .25; }
    .marker-ping--minimal.bgg-anim--marker-ping .ping { fill: none; stroke: var(--gold); stroke-width: 1.2; }
    .marker-ping--minimal.bgg-anim--marker-ping .shadow { fill: var(--ink); opacity: .12; }
    .marker-ping--minimal.bgg-anim--marker-ping .ping {
      transform-box: fill-box; transform-origin: 50% 50%;
      animation: markerPingRing 1.6s ease-out infinite;
    }
    .marker-ping--minimal.bgg-anim--marker-ping .hop {
      transform-box: fill-box; transform-origin: 50% 100%;
      animation: markerPingHop 1.6s ease-in-out infinite;
    }
    @keyframes markerPingRing {
      from { transform: scale(.55); opacity: .9; }
      to   { transform: scale(1.15); opacity: 0; }
    }
    @keyframes markerPingHop {
      0%, 100% { transform: translateY(0); }
      45% { transform: translateY(-2px) scale(1.02); }
      50% { transform: translateY(-2.4px); }
    }
    @media (prefers-reduced-motion: reduce) {
      .marker-ping--minimal.bgg-anim--marker-ping .ping, .marker-ping--minimal.bgg-anim--marker-ping .hop { animation: none; }
      .marker-ping--minimal.bgg-anim--marker-ping .ping { opacity: .5; }
    }
    @media print {
      .marker-ping--minimal.bgg-anim--marker-ping .ping, .marker-ping--minimal.bgg-anim--marker-ping .hop { animation: none; }
      .marker-ping--minimal.bgg-anim--marker-ping .ping { opacity: .5; }
    }
  </style>
  <g id="placement--marker-ping--minimal">
    <circle cx="25" cy="25" r="21" class="ping"/>
    <g class="hop">
      <ellipse cx="25" cy="47" class="shadow" rx="13" ry="2"/>
      <path d="m25 4 19 22-12-2 2 22H16l2-22-12 2Z" class="arrow"/>
      <path d="m25 8 13 16.5-6.5-.9L25 13Z" class="sheen"/>
    </g>
  </g>
</svg>`,
  "dice-tray": `<svg role="img" xmlns="http://www.w3.org/2000/svg" width="100mm" height="80mm" class="dice-tray--minimal bgg-board bgg-board--tray" data-category="boards" data-size="100x80mm" data-title="Dice Tray" data-type="dice-tray" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 100 80">
  <title>Dice Tray</title>
  <style>
    .dice-tray--minimal .rim { fill: var(--primary-2); stroke: var(--ink); stroke-width: 1.4; }
    .dice-tray--minimal .rimgrain { fill: none; stroke: var(--gold); stroke-width: .4; opacity: .35; }
    .dice-tray--minimal .well { fill: url(#felt--dice-tray--minimal); stroke: var(--ink); stroke-width: .6; }
    .dice-tray--minimal .cove { fill: none; stroke: var(--ink); stroke-width: .5; opacity: .35; }
    .dice-tray--minimal .hint { font-family: var(--font-body); font-size: 3px; letter-spacing: 2.5px; fill: var(--on-primary); opacity: .35; text-anchor: middle; }
  </style>
  <defs>
    <linearGradient id="felt--dice-tray--minimal" x1="0" x2="0" y1="0" y2="1">
      <stop offset="0%" stop-color="var(--secondary)"/>
      <stop offset="100%" stop-color="var(--paper)"/>
    </linearGradient>
  </defs>
  <g id="tray--dice-tray--minimal">
    <rect width="96" height="76" x="2" y="2" class="rim" rx="9"/>
    <rect width="91.6" height="71.6" x="4.2" y="4.2" class="rimgrain" rx="7.5"/>
    <rect width="83" height="63" x="8.5" y="8.5" class="well" rx="6"/>
    <path d="M8.5 14.5q6-6 0-6m83 6q-6-6 0-6m-83 57q6 6 0 6m83-6q-6 6 0 6" class="cove"/>
    <text x="50" y="42" class="hint">DICE TRAY</text>
  </g>
</svg>`,
  "d4-net": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 118.9 54.0" width="118.9mm" height="54.0mm"
     class="d4-net--minimal bgg-die bgg-die--d4-net" data-category="dice" data-type="d4-net"
     data-title="D4 Net (print)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>D4 Net (print)</title>
  <style>
    .d4-net--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: .7; stroke-linejoin: round; }
    .d4-net--minimal .fold { stroke: var(--ink-soft); stroke-width: .35; stroke-dasharray: 1.3 1; }
    .d4-net--minimal .num { font-family: var(--font-display); font-weight: 700; font-size: 6.4px; fill: var(--ink); text-anchor: middle; dominant-baseline: central; }
    .d4-net--minimal .note { font-family: var(--font-body); font-size: 3px; fill: var(--ink-soft); }
  </style>
  <g id="faces--d4-net--minimal">
    <polygon class="face" id="face-1--d4-net--minimal" points="38.64,24.00 21.32,34.00 21.32,14.00"/>
    <polygon class="face" id="face-2--d4-net--minimal" points="21.32,14.00 38.64,4.00 38.64,24.00"/>
    <polygon class="face" id="face-3--d4-net--minimal" points="21.32,34.00 4.00,24.00 21.32,14.00"/>
    <polygon class="face" id="face-4--d4-net--minimal" points="38.64,24.00 38.64,44.00 21.32,34.00"/>
  </g>
  <g id="fold-lines--d4-net--minimal">
    <line class="fold" x1="21.32" y1="34.00" x2="38.64" y2="24.00"/>
    <line class="fold" x1="21.32" y1="14.00" x2="21.32" y2="34.00"/>
    <line class="fold" x1="38.64" y1="24.00" x2="21.32" y2="14.00"/>
  </g>
  <g id="numbers--d4-net--minimal">
    <text class="num" x="27.09" y="24.00">1</text>
    <text class="num" x="32.87" y="14.00">2</text>
    <text class="num" x="15.55" y="24.00">3</text>
    <text class="num" x="32.87" y="34.00">4</text>
  </g>
  <text class="note" x="1.5" y="52.5">D4 net · print at 100% · edge 20 mm · fold along dashed lines</text>
</svg>`,
  "d8-net": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 118.9 68.0" width="118.9mm" height="68.0mm"
     class="d8-net--minimal bgg-die bgg-die--d8-net" data-category="dice" data-type="d8-net"
     data-title="D8 Net (print)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>D8 Net (print)</title>
  <style>
    .d8-net--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: .7; stroke-linejoin: round; }
    .d8-net--minimal .fold { stroke: var(--ink-soft); stroke-width: .35; stroke-dasharray: 1.3 1; }
    .d8-net--minimal .num { font-family: var(--font-display); font-weight: 700; font-size: 5.8px; fill: var(--ink); text-anchor: middle; dominant-baseline: central; }
    .d8-net--minimal .note { font-family: var(--font-body); font-size: 3px; fill: var(--ink-soft); }
  </style>
  <g id="faces--d8-net--minimal">
    <polygon class="face" id="face-1--d8-net--minimal" points="35.18,22.00 19.59,31.00 19.59,13.00"/>
    <polygon class="face" id="face-2--d8-net--minimal" points="19.59,13.00 19.59,31.00 4.00,22.00"/>
    <polygon class="face" id="face-3--d8-net--minimal" points="35.18,40.00 19.59,31.00 35.18,22.00"/>
    <polygon class="face" id="face-4--d8-net--minimal" points="19.59,49.00 19.59,31.00 35.18,40.00"/>
    <polygon class="face" id="face-5--d8-net--minimal" points="19.59,13.00 35.18,4.00 35.18,22.00"/>
    <polygon class="face" id="face-6--d8-net--minimal" points="4.00,22.00 4.00,4.00 19.59,13.00"/>
    <polygon class="face" id="face-7--d8-net--minimal" points="35.18,22.00 50.77,31.00 35.18,40.00"/>
    <polygon class="face" id="face-8--d8-net--minimal" points="35.18,40.00 35.18,58.00 19.59,49.00"/>
  </g>
  <g id="fold-lines--d8-net--minimal">
    <line class="fold" x1="19.59" y1="31.00" x2="35.18" y2="22.00"/>
    <line class="fold" x1="19.59" y1="13.00" x2="19.59" y2="31.00"/>
    <line class="fold" x1="35.18" y1="22.00" x2="19.59" y2="13.00"/>
    <line class="fold" x1="19.59" y1="31.00" x2="35.18" y2="40.00"/>
    <line class="fold" x1="35.18" y1="40.00" x2="35.18" y2="22.00"/>
    <line class="fold" x1="19.59" y1="13.00" x2="4.00" y2="22.00"/>
    <line class="fold" x1="19.59" y1="49.00" x2="35.18" y2="40.00"/>
  </g>
  <g id="numbers--d8-net--minimal">
    <text class="num" x="24.78" y="22.00">1</text>
    <text class="num" x="14.39" y="22.00">2</text>
    <text class="num" x="29.98" y="31.00">3</text>
    <text class="num" x="24.78" y="40.00">4</text>
    <text class="num" x="29.98" y="13.00">5</text>
    <text class="num" x="9.20" y="13.00">6</text>
    <text class="num" x="40.37" y="31.00">7</text>
    <text class="num" x="29.98" y="49.00">8</text>
  </g>
  <text class="note" x="1.5" y="66.5">D8 net · print at 100% · edge 18 mm · fold along dashed lines</text>
</svg>`,
  "d10-net": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120.8 66.3" width="120.8mm" height="66.3mm"
     class="d10-net--minimal bgg-die bgg-die--d10-net" data-category="dice" data-type="d10-net"
     data-title="D10 Net (print)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>D10 Net (print)</title>
  <style>
    .d10-net--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: .7; stroke-linejoin: round; }
    .d10-net--minimal .fold { stroke: var(--ink-soft); stroke-width: .35; stroke-dasharray: 1.3 1; }
    .d10-net--minimal .num { font-family: var(--font-display); font-weight: 700; font-size: 5.1px; fill: var(--ink); text-anchor: middle; dominant-baseline: central; }
    .d10-net--minimal .note { font-family: var(--font-body); font-size: 3px; fill: var(--ink-soft); }
  </style>
  <g id="faces--d10-net--minimal">
    <polygon class="face" id="face-1--d10-net--minimal" points="36.16,26.66 21.78,33.67 18.38,26.66 21.78,19.65"/>
    <polygon class="face" id="face-2--d10-net--minimal" points="36.16,26.66 21.78,19.65 25.21,12.65 32.82,11.01"/>
    <polygon class="face" id="face-3--d10-net--minimal" points="36.16,26.66 32.82,11.01 40.44,9.40 46.43,14.39"/>
    <polygon class="face" id="face-4--d10-net--minimal" points="36.16,26.66 46.43,38.93 40.44,43.91 32.82,42.30"/>
    <polygon class="face" id="face-5--d10-net--minimal" points="36.16,26.66 32.82,42.30 25.21,40.66 21.78,33.67"/>
    <polygon class="face" id="face-7--d10-net--minimal" points="18.38,12.64 21.78,19.65 18.38,26.66 4.00,19.65"/>
    <polygon class="face" id="face-6--d10-net--minimal" points="7.34,4.00 14.95,5.64 18.38,12.64 4.00,19.65"/>
    <polygon class="face" id="face-10--d10-net--minimal" points="40.44,43.91 46.43,38.93 54.05,40.54 50.71,56.18"/>
    <polygon class="face" id="face-9--d10-net--minimal" points="25.21,40.66 32.82,42.30 36.25,49.30 21.87,56.31"/>
    <polygon class="face" id="face-8--d10-net--minimal" points="18.38,26.66 21.78,33.67 18.38,40.68 4.00,33.67"/>
  </g>
  <g id="fold-lines--d10-net--minimal">
    <line class="fold" x1="21.78" y1="33.67" x2="36.16" y2="26.66"/>
    <line class="fold" x1="18.38" y1="26.66" x2="21.78" y2="33.67"/>
    <line class="fold" x1="21.78" y1="19.65" x2="18.38" y2="26.66"/>
    <line class="fold" x1="36.16" y1="26.66" x2="21.78" y2="19.65"/>
    <line class="fold" x1="32.82" y1="42.30" x2="36.16" y2="26.66"/>
    <line class="fold" x1="25.21" y1="40.66" x2="32.82" y2="42.30"/>
    <line class="fold" x1="18.38" y1="12.64" x2="4.00" y2="19.65"/>
    <line class="fold" x1="36.16" y1="26.66" x2="32.82" y2="11.01"/>
    <line class="fold" x1="40.44" y1="43.91" x2="46.43" y2="38.93"/>
  </g>
  <g id="numbers--d10-net--minimal">
    <text class="num" x="24.52" y="26.66">1</text>
    <text class="num" x="28.99" y="17.49">2</text>
    <text class="num" x="38.96" y="15.36">3</text>
    <text class="num" x="38.96" y="37.95">4</text>
    <text class="num" x="28.99" y="35.82">5</text>
    <text class="num" x="15.64" y="19.65">7</text>
    <text class="num" x="11.17" y="10.48">6</text>
    <text class="num" x="47.91" y="44.89">10</text>
    <text class="num" x="29.04" y="47.14">9</text>
    <text class="num" x="15.64" y="33.67">8</text>
  </g>
  <text class="note" x="1.5" y="64.8">D10 net · print at 100% · edge 16 mm · fold along dashed lines</text>
</svg>`,
  "d12-net": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120.8 90.2" width="120.8mm" height="90.2mm"
     class="d12-net--minimal bgg-die bgg-die--d12-net" data-category="dice" data-type="d12-net"
     data-title="D12 Net (print)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>D12 Net (print)</title>
  <style>
    .d12-net--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: .7; stroke-linejoin: round; }
    .d12-net--minimal .fold { stroke: var(--ink-soft); stroke-width: .35; stroke-dasharray: 1.3 1; }
    .d12-net--minimal .num { font-family: var(--font-display); font-weight: 700; font-size: 3.8px; fill: var(--ink); text-anchor: middle; dominant-baseline: central; }
    .d12-net--minimal .note { font-family: var(--font-body); font-size: 3px; fill: var(--ink-soft); }
  </style>
  <g id="faces--d12-net--minimal">
    <polygon class="face" id="face-1--d12-net--minimal" points="52.34,45.12 45.29,54.83 33.88,51.12 33.88,39.12 45.29,35.42"/>
    <polygon class="face" id="face-2--d12-net--minimal" points="33.88,70.54 26.83,60.83 33.88,51.12 45.29,54.83 45.29,66.83"/>
    <polygon class="face" id="face-3--d12-net--minimal" points="22.47,35.42 33.88,39.12 33.88,51.12 22.47,54.83 15.41,45.12"/>
    <polygon class="face" id="face-4--d12-net--minimal" points="15.41,25.71 22.47,35.42 15.41,45.12 4.00,41.42 4.00,29.42"/>
    <polygon class="face" id="face-5--d12-net--minimal" points="26.83,80.25 15.41,76.54 15.41,64.54 26.83,60.83 33.88,70.54"/>
    <polygon class="face" id="face-6--d12-net--minimal" points="63.76,80.25 52.34,76.54 52.34,64.54 63.76,60.83 70.81,70.54"/>
    <polygon class="face" id="face-9--d12-net--minimal" points="63.76,48.83 63.76,60.83 52.34,64.54 45.29,54.83 52.34,45.12"/>
    <polygon class="face" id="face-8--d12-net--minimal" points="63.76,41.42 52.34,45.12 45.29,35.42 52.34,25.71 63.76,29.42"/>
    <polygon class="face" id="face-7--d12-net--minimal" points="33.88,19.71 45.29,23.42 45.29,35.42 33.88,39.12 26.83,29.42"/>
    <polygon class="face" id="face-12--d12-net--minimal" points="93.64,58.54 93.64,70.54 82.22,74.25 75.17,64.54 82.22,54.83"/>
    <polygon class="face" id="face-11--d12-net--minimal" points="52.34,13.71 45.29,23.42 33.88,19.71 33.88,7.71 45.29,4.00"/>
    <polygon class="face" id="face-10--d12-net--minimal" points="75.17,64.54 63.76,60.83 63.76,48.83 75.17,45.12 82.22,54.83"/>
  </g>
  <g id="fold-lines--d12-net--minimal">
    <line class="fold" x1="45.29" y1="54.83" x2="52.34" y2="45.12"/>
    <line class="fold" x1="33.88" y1="51.12" x2="45.29" y2="54.83"/>
    <line class="fold" x1="33.88" y1="39.12" x2="33.88" y2="51.12"/>
    <line class="fold" x1="45.29" y1="35.42" x2="33.88" y2="39.12"/>
    <line class="fold" x1="52.34" y1="45.12" x2="45.29" y2="35.42"/>
    <line class="fold" x1="63.76" y1="60.83" x2="63.76" y2="48.83"/>
    <line class="fold" x1="52.34" y1="64.54" x2="63.76" y2="60.83"/>
    <line class="fold" x1="26.83" y1="60.83" x2="33.88" y2="70.54"/>
    <line class="fold" x1="22.47" y1="35.42" x2="15.41" y2="45.12"/>
    <line class="fold" x1="45.29" y1="23.42" x2="33.88" y2="19.71"/>
    <line class="fold" x1="75.17" y1="64.54" x2="82.22" y2="54.83"/>
  </g>
  <g id="numbers--d12-net--minimal">
    <text class="num" x="42.14" y="45.12">1</text>
    <text class="num" x="37.03" y="60.83">2</text>
    <text class="num" x="25.62" y="45.12">3</text>
    <text class="num" x="12.26" y="35.42">4</text>
    <text class="num" x="23.67" y="70.54">5</text>
    <text class="num" x="60.60" y="70.54">6</text>
    <text class="num" x="55.50" y="54.83">9</text>
    <text class="num" x="55.50" y="35.42">8</text>
    <text class="num" x="37.03" y="29.42">7</text>
    <text class="num" x="85.38" y="64.54">12</text>
    <text class="num" x="42.14" y="13.71">11</text>
    <text class="num" x="72.02" y="54.83">10</text>
  </g>
  <text class="note" x="1.5" y="88.7">D12 net · print at 100% · edge 12 mm · fold along dashed lines</text>
</svg>`,
  "d20-net": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120.8 94.0" width="120.8mm" height="94.0mm"
     class="d20-net--minimal bgg-die bgg-die--d20-net" data-category="dice" data-type="d20-net"
     data-title="D20 Net (print)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>D20 Net (print)</title>
  <style>
    .d20-net--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: .7; stroke-linejoin: round; }
    .d20-net--minimal .fold { stroke: var(--ink-soft); stroke-width: .35; stroke-dasharray: 1.3 1; }
    .d20-net--minimal .num { font-family: var(--font-display); font-weight: 700; font-size: 5.1px; fill: var(--ink); text-anchor: middle; dominant-baseline: central; }
    .d20-net--minimal .note { font-family: var(--font-body); font-size: 3px; fill: var(--ink-soft); }
  </style>
  <g id="faces--d20-net--minimal">
    <polygon class="face" id="face-1--d20-net--minimal" points="45.57,36.00 31.71,44.00 31.71,28.00"/>
    <polygon class="face" id="face-2--d20-net--minimal" points="59.43,28.00 45.57,36.00 45.57,20.00"/>
    <polygon class="face" id="face-3--d20-net--minimal" points="17.86,20.00 31.71,28.00 17.86,36.00"/>
    <polygon class="face" id="face-4--d20-net--minimal" points="45.57,4.00 45.57,20.00 31.71,12.00"/>
    <polygon class="face" id="face-17--d20-net--minimal" points="31.71,60.00 31.71,44.00 45.57,52.00"/>
    <polygon class="face" id="face-18--d20-net--minimal" points="45.57,52.00 59.43,44.00 59.43,60.00"/>
    <polygon class="face" id="face-19--d20-net--minimal" points="4.00,44.00 17.86,36.00 17.86,52.00"/>
    <polygon class="face" id="face-20--d20-net--minimal" points="45.57,68.00 45.57,84.00 31.71,76.00"/>
    <polygon class="face" id="face-5--d20-net--minimal" points="45.57,52.00 31.71,44.00 45.57,36.00"/>
    <polygon class="face" id="face-6--d20-net--minimal" points="45.57,36.00 31.71,28.00 45.57,20.00"/>
    <polygon class="face" id="face-7--d20-net--minimal" points="31.71,28.00 31.71,44.00 17.86,36.00"/>
    <polygon class="face" id="face-8--d20-net--minimal" points="45.57,52.00 45.57,36.00 59.43,44.00"/>
    <polygon class="face" id="face-9--d20-net--minimal" points="45.57,20.00 31.71,28.00 31.71,12.00"/>
    <polygon class="face" id="face-10--d20-net--minimal" points="59.43,12.00 59.43,28.00 45.57,20.00"/>
    <polygon class="face" id="face-13--d20-net--minimal" points="4.00,28.00 17.86,20.00 17.86,36.00"/>
    <polygon class="face" id="face-12--d20-net--minimal" points="45.57,68.00 31.71,60.00 45.57,52.00"/>
    <polygon class="face" id="face-11--d20-net--minimal" points="17.86,36.00 31.71,44.00 17.86,52.00"/>
    <polygon class="face" id="face-16--d20-net--minimal" points="4.00,12.00 17.86,20.00 4.00,28.00"/>
    <polygon class="face" id="face-15--d20-net--minimal" points="31.71,76.00 31.71,60.00 45.57,68.00"/>
    <polygon class="face" id="face-14--d20-net--minimal" points="59.43,60.00 59.43,44.00 73.28,52.00"/>
  </g>
  <g id="fold-lines--d20-net--minimal">
    <line class="fold" x1="31.71" y1="44.00" x2="45.57" y2="36.00"/>
    <line class="fold" x1="31.71" y1="28.00" x2="31.71" y2="44.00"/>
    <line class="fold" x1="45.57" y1="36.00" x2="31.71" y2="28.00"/>
    <line class="fold" x1="31.71" y1="44.00" x2="45.57" y2="52.00"/>
    <line class="fold" x1="45.57" y1="52.00" x2="45.57" y2="36.00"/>
    <line class="fold" x1="17.86" y1="36.00" x2="31.71" y2="44.00"/>
    <line class="fold" x1="31.71" y1="28.00" x2="17.86" y2="36.00"/>
    <line class="fold" x1="45.57" y1="20.00" x2="31.71" y2="28.00"/>
    <line class="fold" x1="45.57" y1="36.00" x2="45.57" y2="20.00"/>
    <line class="fold" x1="31.71" y1="60.00" x2="45.57" y2="52.00"/>
    <line class="fold" x1="45.57" y1="52.00" x2="59.43" y2="44.00"/>
    <line class="fold" x1="17.86" y1="36.00" x2="17.86" y2="52.00"/>
    <line class="fold" x1="17.86" y1="20.00" x2="17.86" y2="36.00"/>
    <line class="fold" x1="45.57" y1="20.00" x2="31.71" y2="12.00"/>
    <line class="fold" x1="59.43" y1="28.00" x2="45.57" y2="20.00"/>
    <line class="fold" x1="31.71" y1="60.00" x2="45.57" y2="68.00"/>
    <line class="fold" x1="59.43" y1="60.00" x2="59.43" y2="44.00"/>
    <line class="fold" x1="17.86" y1="20.00" x2="4.00" y2="28.00"/>
    <line class="fold" x1="31.71" y1="76.00" x2="45.57" y2="68.00"/>
  </g>
  <g id="numbers--d20-net--minimal">
    <text class="num" x="36.33" y="36.00">1</text>
    <text class="num" x="50.19" y="28.00">2</text>
    <text class="num" x="22.48" y="28.00">3</text>
    <text class="num" x="40.95" y="12.00">4</text>
    <text class="num" x="36.33" y="52.00">17</text>
    <text class="num" x="54.81" y="52.00">18</text>
    <text class="num" x="13.24" y="44.00">19</text>
    <text class="num" x="40.95" y="76.00">20</text>
    <text class="num" x="40.95" y="44.00">5</text>
    <text class="num" x="40.95" y="28.00">6</text>
    <text class="num" x="27.09" y="36.00">7</text>
    <text class="num" x="50.19" y="44.00">8</text>
    <text class="num" x="36.33" y="20.00">9</text>
    <text class="num" x="54.81" y="20.00">10</text>
    <text class="num" x="13.24" y="28.00">13</text>
    <text class="num" x="40.95" y="60.00">12</text>
    <text class="num" x="22.48" y="44.00">11</text>
    <text class="num" x="8.62" y="20.00">16</text>
    <text class="num" x="36.33" y="68.00">15</text>
    <text class="num" x="64.04" y="52.00">14</text>
  </g>
  <text class="note" x="1.5" y="92.5">D20 net · print at 100% · edge 16 mm · fold along dashed lines</text>
</svg>`,
  "d100-net": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120.8 66.3" width="120.8mm" height="66.3mm"
     class="d100-net--minimal bgg-die bgg-die--d10-net" data-category="dice" data-type="d10-net"
     data-title="D10 Net (print)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>D100 Net (percentile)</title>
  <style>
    .d100-net--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: .7; stroke-linejoin: round; }
    .d100-net--minimal .fold { stroke: var(--ink-soft); stroke-width: .35; stroke-dasharray: 1.3 1; }
    .d100-net--minimal .num { font-family: var(--font-display); font-weight: 700; font-size: 5.1px; fill: var(--ink); text-anchor: middle; dominant-baseline: central; }
    .d100-net--minimal .note { font-family: var(--font-body); font-size: 3px; fill: var(--ink-soft); }
  </style>
  <g id="faces--d100-net--minimal">
    <polygon class="face" id="face-00--d100-net--minimal" points="36.16,26.66 21.78,33.67 18.38,26.66 21.78,19.65"/>
    <polygon class="face" id="face-10--d100-net--minimal" points="36.16,26.66 21.78,19.65 25.21,12.65 32.82,11.01"/>
    <polygon class="face" id="face-20--d100-net--minimal" points="36.16,26.66 32.82,11.01 40.44,9.40 46.43,14.39"/>
    <polygon class="face" id="face-30--d100-net--minimal" points="36.16,26.66 46.43,38.93 40.44,43.91 32.82,42.30"/>
    <polygon class="face" id="face-40--d100-net--minimal" points="36.16,26.66 32.82,42.30 25.21,40.66 21.78,33.67"/>
    <polygon class="face" id="face-50--d100-net--minimal" points="18.38,12.64 21.78,19.65 18.38,26.66 4.00,19.65"/>
    <polygon class="face" id="face-60--d100-net--minimal" points="7.34,4.00 14.95,5.64 18.38,12.64 4.00,19.65"/>
    <polygon class="face" id="face-70--d100-net--minimal" points="40.44,43.91 46.43,38.93 54.05,40.54 50.71,56.18"/>
    <polygon class="face" id="face-80--d100-net--minimal" points="25.21,40.66 32.82,42.30 36.25,49.30 21.87,56.31"/>
    <polygon class="face" id="face-90--d100-net--minimal" points="18.38,26.66 21.78,33.67 18.38,40.68 4.00,33.67"/>
  </g>
  <g id="fold-lines--d100-net--minimal">
    <line class="fold" x1="21.78" y1="33.67" x2="36.16" y2="26.66"/>
    <line class="fold" x1="18.38" y1="26.66" x2="21.78" y2="33.67"/>
    <line class="fold" x1="21.78" y1="19.65" x2="18.38" y2="26.66"/>
    <line class="fold" x1="36.16" y1="26.66" x2="21.78" y2="19.65"/>
    <line class="fold" x1="32.82" y1="42.30" x2="36.16" y2="26.66"/>
    <line class="fold" x1="25.21" y1="40.66" x2="32.82" y2="42.30"/>
    <line class="fold" x1="18.38" y1="12.64" x2="4.00" y2="19.65"/>
    <line class="fold" x1="36.16" y1="26.66" x2="32.82" y2="11.01"/>
    <line class="fold" x1="40.44" y1="43.91" x2="46.43" y2="38.93"/>
  </g>
  <g id="numbers--d100-net--minimal">
    <text class="num" x="24.52" y="26.66">00</text>
    <text class="num" x="28.99" y="17.49">10</text>
    <text class="num" x="38.96" y="15.36">20</text>
    <text class="num" x="38.96" y="37.95">30</text>
    <text class="num" x="28.99" y="35.82">40</text>
    <text class="num" x="15.64" y="19.65">50</text>
    <text class="num" x="11.17" y="10.48">60</text>
    <text class="num" x="47.91" y="44.89">70</text>
    <text class="num" x="29.04" y="47.14">80</text>
    <text class="num" x="15.64" y="33.67">90</text>
  </g>
  <text class="note" x="1.5" y="64.8">D10 net · print at 100% · edge 16 mm · fold along dashed lines</text>
</svg>`,
  "d4-solid": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 39" width="34mm" height="39mm"
     class="d4-solid--minimal bgg-die bgg-die--d4-solid" data-category="dice" data-type="d4-solid"
     data-title="D4 (3D render)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>D4 (3D render)</title>
  <style>
    .d4-solid--minimal .face { fill: var(--mat-face, var(--paper)); stroke: var(--mat-edge, var(--ink)); stroke-width: .55; stroke-linejoin: round; }
    .d4-solid--minimal .shade { fill: var(--mat-shade, #000000); } /* material shade or structural black: darkens in any theme */
    .d4-solid--minimal .val { font-family: var(--font-display); font-weight: 700; fill: var(--mat-pip, var(--ink)); text-anchor: middle; dominant-baseline: central; }
  </style>
  <defs>
    <radialGradient id="die-shadow--d4-solid--minimal" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="var(--ink)" stop-opacity=".26"/>
      <stop offset="70%" stop-color="var(--ink)" stop-opacity=".08"/>
      <stop offset="100%" stop-color="var(--ink)" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <ellipse cx="17.00" cy="35.60" rx="15.60" ry="2.6" fill="url(#die-shadow--d4-solid--minimal)"/>
  <g id="solid--d4-solid--minimal" transform="translate(2 2)">
      <polygon class="face" points="3.75,9.27 27.67,28.00 2.33,21.04"/>
      <polygon class="shade" points="3.75,9.27 27.67,28.00 2.33,21.04" opacity="0.032"/>
      <polygon class="face" points="19.09,2.00 27.67,28.00 3.75,9.27"/>
      <polygon class="shade" points="19.09,2.00 27.67,28.00 3.75,9.27" opacity="0.490"/>
      <text class="val" x="11.35" y="20.74" font-size="3.07">2</text>
      <text class="val" x="18.52" y="12.78" font-size="3.12">3</text>
  </g>
</svg>`,
  "d8-solid": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 39" width="34mm" height="39mm"
     class="d8-solid--minimal bgg-die bgg-die--d8-solid" data-category="dice" data-type="d8-solid"
     data-title="D8 (3D render)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>D8 (3D render)</title>
  <style>
    .d8-solid--minimal .face { fill: var(--mat-face, var(--paper)); stroke: var(--mat-edge, var(--ink)); stroke-width: .55; stroke-linejoin: round; }
    .d8-solid--minimal .shade { fill: var(--mat-shade, #000000); } /* material shade or structural black: darkens in any theme */
    .d8-solid--minimal .val { font-family: var(--font-display); font-weight: 700; fill: var(--mat-pip, var(--ink)); text-anchor: middle; dominant-baseline: central; }
  </style>
  <defs>
    <radialGradient id="die-shadow--d8-solid--minimal" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="var(--ink)" stop-opacity=".26"/>
      <stop offset="70%" stop-color="var(--ink)" stop-opacity=".08"/>
      <stop offset="100%" stop-color="var(--ink)" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <ellipse cx="17.00" cy="35.60" rx="15.60" ry="2.6" fill="url(#die-shadow--d8-solid--minimal)"/>
  <g id="solid--d8-solid--minimal" transform="translate(2 2)">
      <polygon class="face" points="16.16,2.00 25.88,13.29 26.11,20.25"/>
      <polygon class="shade" points="16.16,2.00 25.88,13.29 26.11,20.25" opacity="0.490"/>
      <polygon class="face" points="16.16,28.00 3.89,19.17 26.11,20.25"/>
      <polygon class="shade" points="16.16,28.00 3.89,19.17 26.11,20.25" opacity="0.043"/>
      <polygon class="face" points="26.11,20.25 3.89,19.17 16.16,2.00"/>
      <polygon class="shade" points="26.11,20.25 3.89,19.17 16.16,2.00" opacity="0.345"/>
      <text class="val" x="15.31" y="22.86" font-size="3.10">5</text>
      <text class="val" x="15.27" y="13.52" font-size="3.26">7</text>
  </g>
</svg>`,
  "d10-solid": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 39" width="34mm" height="39mm"
     class="d10-solid--minimal bgg-die bgg-die--d10-solid" data-category="dice" data-type="d10-solid"
     data-title="D10 (3D render)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>D10 (3D render)</title>
  <style>
    .d10-solid--minimal .face { fill: var(--mat-face, var(--paper)); stroke: var(--mat-edge, var(--ink)); stroke-width: .55; stroke-linejoin: round; }
    .d10-solid--minimal .shade { fill: var(--mat-shade, #000000); } /* material shade or structural black: darkens in any theme */
    .d10-solid--minimal .val { font-family: var(--font-display); font-weight: 700; fill: var(--mat-pip, var(--ink)); text-anchor: middle; dominant-baseline: central; }
  </style>
  <defs>
    <radialGradient id="die-shadow--d10-solid--minimal" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="var(--ink)" stop-opacity=".26"/>
      <stop offset="70%" stop-color="var(--ink)" stop-opacity=".08"/>
      <stop offset="100%" stop-color="var(--ink)" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <ellipse cx="17.00" cy="35.60" rx="15.60" ry="2.6" fill="url(#die-shadow--d10-solid--minimal)"/>
  <g id="solid--d10-solid--minimal" transform="translate(2 2)">
      <polygon class="face" points="22.86,20.30 28.00,14.60 24.19,20.94 20.02,27.10"/>
      <polygon class="shade" points="22.86,20.30 28.00,14.60 24.19,20.94 20.02,27.10" opacity="0.369"/>
      <polygon class="face" points="22.86,20.30 20.02,27.10 11.77,27.46 5.95,25.58"/>
      <polygon class="shade" points="22.86,20.30 20.02,27.10 11.77,27.46 5.95,25.58" opacity="0.067"/>
      <polygon class="face" points="22.86,20.30 20.60,2.54 24.83,6.95 28.00,14.60"/>
      <polygon class="shade" points="22.86,20.30 20.60,2.54 24.83,6.95 28.00,14.60" opacity="0.490"/>
      <polygon class="face" points="22.86,20.30 5.95,25.58 2.00,17.06 5.00,8.88"/>
      <polygon class="shade" points="22.86,20.30 5.95,25.58 2.00,17.06 5.00,8.88" opacity="0.125"/>
      <polygon class="face" points="22.86,20.30 5.00,8.88 11.17,2.60 20.60,2.54"/>
      <polygon class="shade" points="22.86,20.30 5.00,8.88 11.17,2.60 20.60,2.54" opacity="0.462"/>
      <text class="val" x="14.91" y="25.43" font-size="3.00">2</text>
      <text class="val" x="24.27" y="10.74" font-size="3.01">5</text>
      <text class="val" x="8.47" y="18.07" font-size="3.29">3</text>
      <text class="val" x="14.81" y="8.10" font-size="3.29">4</text>
  </g>
</svg>`,
  "d12-solid": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 39" width="34mm" height="39mm"
     class="d12-solid--minimal bgg-die bgg-die--d12-solid" data-category="dice" data-type="d12-solid"
     data-title="D12 (3D render)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>D12 (3D render)</title>
  <style>
    .d12-solid--minimal .face { fill: var(--mat-face, var(--paper)); stroke: var(--mat-edge, var(--ink)); stroke-width: .55; stroke-linejoin: round; }
    .d12-solid--minimal .shade { fill: var(--mat-shade, #000000); } /* material shade or structural black: darkens in any theme */
    .d12-solid--minimal .val { font-family: var(--font-display); font-weight: 700; fill: var(--mat-pip, var(--ink)); text-anchor: middle; dominant-baseline: central; }
  </style>
  <defs>
    <radialGradient id="die-shadow--d12-solid--minimal" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="var(--ink)" stop-opacity=".26"/>
      <stop offset="70%" stop-color="var(--ink)" stop-opacity=".08"/>
      <stop offset="100%" stop-color="var(--ink)" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <ellipse cx="17.00" cy="35.60" rx="15.60" ry="2.6" fill="url(#die-shadow--d12-solid--minimal)"/>
  <g id="solid--d12-solid--minimal" transform="translate(2 2)">
      <polygon class="face" points="12.50,2.48 17.86,2.00 11.56,8.25 2.36,11.38 4.68,7.19"/>
      <polygon class="shade" points="12.50,2.48 17.86,2.00 11.56,8.25 2.36,11.38 4.68,7.19" opacity="0.490"/>
      <polygon class="face" points="18.49,19.38 27.64,17.30 25.40,22.94 17.43,28.00 11.93,27.20"/>
      <polygon class="shade" points="18.49,19.38 27.64,17.30 25.40,22.94 17.43,28.00 11.93,27.20" opacity="0.173"/>
      <polygon class="face" points="11.56,8.25 17.86,2.00 26.42,7.51 27.64,17.30 18.49,19.38"/>
      <polygon class="shade" points="11.56,8.25 17.86,2.00 26.42,7.51 27.64,17.30 18.49,19.38" opacity="0.485"/>
      <polygon class="face" points="11.56,8.25 18.49,19.38 11.93,27.20 3.14,21.90 2.36,11.38"/>
      <polygon class="shade" points="11.56,8.25 18.49,19.38 11.93,27.20 3.14,21.90 2.36,11.38" opacity="0.139"/>
      <text class="val" x="9.68" y="6.07" font-size="3.29">10</text>
      <text class="val" x="20.36" y="23.24" font-size="3.39">1</text>
      <text class="val" x="20.79" y="10.59" font-size="3.66">9</text>
      <text class="val" x="9.06" y="17.84" font-size="3.71">8</text>
  </g>
</svg>`,
  "d20-solid": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 39" width="34mm" height="39mm"
     class="d20-solid--minimal bgg-die bgg-die--d20-solid" data-category="dice" data-type="d20-solid"
     data-title="D20 (3D render)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>D20 (3D render)</title>
  <style>
    .d20-solid--minimal .face { fill: var(--mat-face, var(--paper)); stroke: var(--mat-edge, var(--ink)); stroke-width: .55; stroke-linejoin: round; }
    .d20-solid--minimal .shade { fill: var(--mat-shade, #000000); } /* material shade or structural black: darkens in any theme */
    .d20-solid--minimal .val { font-family: var(--font-display); font-weight: 700; fill: var(--mat-pip, var(--ink)); text-anchor: middle; dominant-baseline: central; }
  </style>
  <defs>
    <radialGradient id="die-shadow--d20-solid--minimal" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="var(--ink)" stop-opacity=".26"/>
      <stop offset="70%" stop-color="var(--ink)" stop-opacity=".08"/>
      <stop offset="100%" stop-color="var(--ink)" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <ellipse cx="17.00" cy="35.60" rx="15.60" ry="2.6" fill="url(#die-shadow--d20-solid--minimal)"/>
  <g id="solid--d20-solid--minimal" transform="translate(2 2)">
      <polygon class="face" points="2.00,14.60 5.15,19.90 8.72,26.26"/>
      <polygon class="shade" points="2.00,14.60 5.15,19.90 8.72,26.26" opacity="0.120"/>
      <polygon class="face" points="20.80,3.20 28.00,15.12 22.50,9.62"/>
      <polygon class="shade" points="20.80,3.20 28.00,15.12 22.50,9.62" opacity="0.490"/>
      <polygon class="face" points="7.24,3.08 5.15,19.90 2.00,14.60"/>
      <polygon class="shade" points="7.24,3.08 5.15,19.90 2.00,14.60" opacity="0.316"/>
      <polygon class="face" points="5.15,19.90 21.28,26.92 8.72,26.26"/>
      <polygon class="shade" points="5.15,19.90 21.28,26.92 8.72,26.26" opacity="0.032"/>
      <polygon class="face" points="7.24,3.08 20.80,3.20 22.50,9.62"/>
      <polygon class="shade" points="7.24,3.08 20.80,3.20 22.50,9.62" opacity="0.490"/>
      <polygon class="face" points="28.00,15.12 21.28,26.92 22.50,9.62"/>
      <polygon class="shade" points="28.00,15.12 21.28,26.92 22.50,9.62" opacity="0.381"/>
      <polygon class="face" points="7.24,3.08 22.50,9.62 5.15,19.90"/>
      <polygon class="shade" points="7.24,3.08 22.50,9.62 5.15,19.90" opacity="0.349"/>
      <polygon class="face" points="22.50,9.62 21.28,26.92 5.15,19.90"/>
      <polygon class="shade" points="22.50,9.62 21.28,26.92 5.15,19.90" opacity="0.174"/>
      <text class="val" x="4.54" y="12.34" font-size="3.45">15</text>
      <text class="val" x="11.72" y="24.71" font-size="3.50">17</text>
      <text class="val" x="16.80" y="4.90" font-size="3.53">13</text>
      <text class="val" x="24.31" y="17.44" font-size="3.58">7</text>
      <text class="val" x="11.27" y="10.44" font-size="4.02">19</text>
      <text class="val" x="16.48" y="19.29" font-size="4.06">11</text>
  </g>
</svg>`,
  "d100-solid": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 39" width="34mm" height="39mm"
     class="d100-solid--minimal bgg-die bgg-die--d10-solid" data-category="dice" data-type="d10-solid"
     data-title="D10 (3D render)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>D100 (3D render, percentile)</title>
  <style>
    .d100-solid--minimal .face { fill: var(--mat-face, var(--paper)); stroke: var(--mat-edge, var(--ink)); stroke-width: .55; stroke-linejoin: round; }
    .d100-solid--minimal .shade { fill: var(--mat-shade, #000000); } /* material shade or structural black: darkens in any theme */
    .d100-solid--minimal .val { font-family: var(--font-display); font-weight: 700; fill: var(--mat-pip, var(--ink)); text-anchor: middle; dominant-baseline: central; }
  </style>
  <defs>
    <radialGradient id="die-shadow--d100-solid--minimal" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="var(--ink)" stop-opacity=".26"/>
      <stop offset="70%" stop-color="var(--ink)" stop-opacity=".08"/>
      <stop offset="100%" stop-color="var(--ink)" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <ellipse cx="17.00" cy="35.60" rx="15.60" ry="2.6" fill="url(#die-shadow--d100-solid--minimal)"/>
  <g id="solid--d100-solid--minimal" transform="translate(2 2)">
      <polygon class="face" points="22.86,20.30 28.00,14.60 24.19,20.94 20.02,27.10"/>
      <polygon class="shade" points="22.86,20.30 28.00,14.60 24.19,20.94 20.02,27.10" opacity="0.369"/>
      <polygon class="face" points="22.86,20.30 20.02,27.10 11.77,27.46 5.95,25.58"/>
      <polygon class="shade" points="22.86,20.30 20.02,27.10 11.77,27.46 5.95,25.58" opacity="0.067"/>
      <polygon class="face" points="22.86,20.30 20.60,2.54 24.83,6.95 28.00,14.60"/>
      <polygon class="shade" points="22.86,20.30 20.60,2.54 24.83,6.95 28.00,14.60" opacity="0.490"/>
      <polygon class="face" points="22.86,20.30 5.95,25.58 2.00,17.06 5.00,8.88"/>
      <polygon class="shade" points="22.86,20.30 5.95,25.58 2.00,17.06 5.00,8.88" opacity="0.125"/>
      <polygon class="face" points="22.86,20.30 5.00,8.88 11.17,2.60 20.60,2.54"/>
      <polygon class="shade" points="22.86,20.30 5.00,8.88 11.17,2.60 20.60,2.54" opacity="0.462"/>
      <text class="val" x="14.91" y="25.43" font-size="3.00">10</text>
      <text class="val" x="24.27" y="10.74" font-size="3.01">40</text>
      <text class="val" x="8.47" y="18.07" font-size="3.29">20</text>
      <text class="val" x="14.81" y="8.10" font-size="3.29">30</text>
  </g>
</svg>`,
  "hex-grid": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70.50 64.29" width="70.5mm" height="64.3mm"
     class="hex-grid-8x6--minimal bgg-board" data-category="boards" data-type="hex-grid"
     data-title="Hex Board 8x6" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>Hex Board 8x6</title>
  <style>
    .hex-grid-8x6--minimal .tile { stroke: var(--ink); stroke-width: .45; }
    .hex-grid-8x6--minimal .t-plain { fill: var(--paper); }
    .hex-grid-8x6--minimal .t-forest { fill: var(--secondary); }
    .hex-grid-8x6--minimal .t-gold { fill: var(--gold); }
  </style>
  <defs>
    <polygon id="hex--hex-grid-8x6--minimal" points="5.00,0.00 2.50,4.33 -2.50,4.33 -5.00,0.00 -2.50,-4.33 2.50,-4.33"/>
  </defs>
  <g id="hex-grid--hex-grid-8x6--minimal">
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-gold" transform="translate(9.00 8.33)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-forest" transform="translate(9.00 16.99)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(9.00 25.65)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(9.00 34.31)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-forest" transform="translate(9.00 42.97)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(9.00 51.63)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(16.50 12.66)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(16.50 21.32)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-forest" transform="translate(16.50 29.98)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(16.50 38.64)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(16.50 47.30)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-forest" transform="translate(16.50 55.96)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(24.00 8.33)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(24.00 16.99)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(24.00 25.65)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-forest" transform="translate(24.00 34.31)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(24.00 42.97)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-forest" transform="translate(24.00 51.63)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(31.50 12.66)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(31.50 21.32)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(31.50 29.98)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-gold" transform="translate(31.50 38.64)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(31.50 47.30)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-forest" transform="translate(31.50 55.96)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(39.00 8.33)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(39.00 16.99)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-forest" transform="translate(39.00 25.65)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(39.00 34.31)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(39.00 42.97)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-gold" transform="translate(39.00 51.63)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-forest" transform="translate(46.50 12.66)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-gold" transform="translate(46.50 21.32)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(46.50 29.98)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(46.50 38.64)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-forest" transform="translate(46.50 47.30)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(46.50 55.96)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(54.00 8.33)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(54.00 16.99)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(54.00 25.65)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-forest" transform="translate(54.00 34.31)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-gold" transform="translate(54.00 42.97)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(54.00 51.63)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-forest" transform="translate(61.50 12.66)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-forest" transform="translate(61.50 21.32)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-gold" transform="translate(61.50 29.98)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(61.50 38.64)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(61.50 47.30)"/>
    <use href="#hex--hex-grid-8x6--minimal" class="tile t-plain" transform="translate(61.50 55.96)"/>
  </g>
</svg>`,
  "square-grid": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 62 62" width="62mm" height="62mm"
     class="square-grid-8x8--minimal bgg-board" data-category="boards" data-type="square-grid"
     data-title="Square Grid 8x8" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>Square Grid 8x8</title>
  <style>
    .square-grid-8x8--minimal .light { fill: var(--paper); }
    .square-grid-8x8--minimal .dark { fill: var(--secondary); }
    .square-grid-8x8--minimal .edge { fill: none; stroke: var(--ink); stroke-width: .8; }
  </style>
  <g id="square-grid--square-grid-8x8--minimal">
    <rect class="light" x="3.00" y="3.00" width="7" height="7"/>
    <rect class="dark" x="3.00" y="10.00" width="7" height="7"/>
    <rect class="light" x="3.00" y="17.00" width="7" height="7"/>
    <rect class="dark" x="3.00" y="24.00" width="7" height="7"/>
    <rect class="light" x="3.00" y="31.00" width="7" height="7"/>
    <rect class="dark" x="3.00" y="38.00" width="7" height="7"/>
    <rect class="light" x="3.00" y="45.00" width="7" height="7"/>
    <rect class="dark" x="3.00" y="52.00" width="7" height="7"/>
    <rect class="dark" x="10.00" y="3.00" width="7" height="7"/>
    <rect class="light" x="10.00" y="10.00" width="7" height="7"/>
    <rect class="dark" x="10.00" y="17.00" width="7" height="7"/>
    <rect class="light" x="10.00" y="24.00" width="7" height="7"/>
    <rect class="dark" x="10.00" y="31.00" width="7" height="7"/>
    <rect class="light" x="10.00" y="38.00" width="7" height="7"/>
    <rect class="dark" x="10.00" y="45.00" width="7" height="7"/>
    <rect class="light" x="10.00" y="52.00" width="7" height="7"/>
    <rect class="light" x="17.00" y="3.00" width="7" height="7"/>
    <rect class="dark" x="17.00" y="10.00" width="7" height="7"/>
    <rect class="light" x="17.00" y="17.00" width="7" height="7"/>
    <rect class="dark" x="17.00" y="24.00" width="7" height="7"/>
    <rect class="light" x="17.00" y="31.00" width="7" height="7"/>
    <rect class="dark" x="17.00" y="38.00" width="7" height="7"/>
    <rect class="light" x="17.00" y="45.00" width="7" height="7"/>
    <rect class="dark" x="17.00" y="52.00" width="7" height="7"/>
    <rect class="dark" x="24.00" y="3.00" width="7" height="7"/>
    <rect class="light" x="24.00" y="10.00" width="7" height="7"/>
    <rect class="dark" x="24.00" y="17.00" width="7" height="7"/>
    <rect class="light" x="24.00" y="24.00" width="7" height="7"/>
    <rect class="dark" x="24.00" y="31.00" width="7" height="7"/>
    <rect class="light" x="24.00" y="38.00" width="7" height="7"/>
    <rect class="dark" x="24.00" y="45.00" width="7" height="7"/>
    <rect class="light" x="24.00" y="52.00" width="7" height="7"/>
    <rect class="light" x="31.00" y="3.00" width="7" height="7"/>
    <rect class="dark" x="31.00" y="10.00" width="7" height="7"/>
    <rect class="light" x="31.00" y="17.00" width="7" height="7"/>
    <rect class="dark" x="31.00" y="24.00" width="7" height="7"/>
    <rect class="light" x="31.00" y="31.00" width="7" height="7"/>
    <rect class="dark" x="31.00" y="38.00" width="7" height="7"/>
    <rect class="light" x="31.00" y="45.00" width="7" height="7"/>
    <rect class="dark" x="31.00" y="52.00" width="7" height="7"/>
    <rect class="dark" x="38.00" y="3.00" width="7" height="7"/>
    <rect class="light" x="38.00" y="10.00" width="7" height="7"/>
    <rect class="dark" x="38.00" y="17.00" width="7" height="7"/>
    <rect class="light" x="38.00" y="24.00" width="7" height="7"/>
    <rect class="dark" x="38.00" y="31.00" width="7" height="7"/>
    <rect class="light" x="38.00" y="38.00" width="7" height="7"/>
    <rect class="dark" x="38.00" y="45.00" width="7" height="7"/>
    <rect class="light" x="38.00" y="52.00" width="7" height="7"/>
    <rect class="light" x="45.00" y="3.00" width="7" height="7"/>
    <rect class="dark" x="45.00" y="10.00" width="7" height="7"/>
    <rect class="light" x="45.00" y="17.00" width="7" height="7"/>
    <rect class="dark" x="45.00" y="24.00" width="7" height="7"/>
    <rect class="light" x="45.00" y="31.00" width="7" height="7"/>
    <rect class="dark" x="45.00" y="38.00" width="7" height="7"/>
    <rect class="light" x="45.00" y="45.00" width="7" height="7"/>
    <rect class="dark" x="45.00" y="52.00" width="7" height="7"/>
    <rect class="dark" x="52.00" y="3.00" width="7" height="7"/>
    <rect class="light" x="52.00" y="10.00" width="7" height="7"/>
    <rect class="dark" x="52.00" y="17.00" width="7" height="7"/>
    <rect class="light" x="52.00" y="24.00" width="7" height="7"/>
    <rect class="dark" x="52.00" y="31.00" width="7" height="7"/>
    <rect class="light" x="52.00" y="38.00" width="7" height="7"/>
    <rect class="dark" x="52.00" y="45.00" width="7" height="7"/>
    <rect class="light" x="52.00" y="52.00" width="7" height="7"/>
    <rect class="edge" x="3" y="3" width="56" height="56"/>
  </g>
</svg>`,
  "race-track": `<svg role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 119.00 83.00" width="119.0mm" height="83.0mm"
     class="race-track-28--minimal bgg-board" data-category="boards" data-type="race-track"
     data-title="Race Track 28" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <title>Race Track 28</title>
  <style>
    .race-track-28--minimal .tcell { stroke: var(--ink); stroke-width: .5; }
    .race-track-28--minimal .plain { fill: var(--paper); }
    .race-track-28--minimal .alt { fill: var(--secondary); }
    .race-track-28--minimal .bonus { fill: var(--gold); }
    .race-track-28--minimal .start { fill: var(--primary); stroke-width: .8; }
    .race-track-28--minimal .cellnum { font-family: var(--font-display); font-size: 2.6px; font-weight: 700; fill: var(--on-primary); text-anchor: middle; }
    .race-track-28--minimal .lane { fill: none; stroke: var(--ink); stroke-width: .3; stroke-dasharray: 1.5 1.5; opacity: .35; }
  </style>
  <g id="race-track--race-track-28--minimal">
    <ellipse class="lane" cx="59.50" cy="41.50" rx="52.00" ry="34.00"/>
    <g transform="translate(59.50 7.50) rotate(0.0)">
      <rect class="tcell start" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      <text class="cellnum" x="0" y="1.3">S</text>
    </g>
    <g transform="translate(71.07 8.35) rotate(12.9)">
      <rect class="tcell alt" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(82.06 10.87) rotate(25.7)">
      <rect class="tcell plain" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(91.92 14.92) rotate(38.6)">
      <rect class="tcell alt" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(100.16 20.30) rotate(51.4)">
      <rect class="tcell plain" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(106.35 26.75) rotate(64.3)">
      <rect class="tcell alt" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(110.20 33.93) rotate(77.1)">
      <rect class="tcell plain" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(111.50 41.50) rotate(90.0)">
      <rect class="tcell bonus" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      <text class="cellnum" x="0" y="1.3">+</text>
    </g>
    <g transform="translate(110.20 49.07) rotate(102.9)">
      <rect class="tcell plain" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(106.35 56.25) rotate(115.7)">
      <rect class="tcell alt" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(100.16 62.70) rotate(128.6)">
      <rect class="tcell plain" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(91.92 68.08) rotate(141.4)">
      <rect class="tcell alt" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(82.06 72.13) rotate(154.3)">
      <rect class="tcell plain" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(71.07 74.65) rotate(167.1)">
      <rect class="tcell alt" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(59.50 75.50) rotate(180.0)">
      <rect class="tcell bonus" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      <text class="cellnum" x="0" y="1.3">+</text>
    </g>
    <g transform="translate(47.93 74.65) rotate(192.9)">
      <rect class="tcell alt" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(36.94 72.13) rotate(205.7)">
      <rect class="tcell plain" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(27.08 68.08) rotate(218.6)">
      <rect class="tcell alt" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(18.84 62.70) rotate(231.4)">
      <rect class="tcell plain" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(12.65 56.25) rotate(244.3)">
      <rect class="tcell alt" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(8.80 49.07) rotate(257.1)">
      <rect class="tcell plain" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(7.50 41.50) rotate(270.0)">
      <rect class="tcell bonus" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      <text class="cellnum" x="0" y="1.3">+</text>
    </g>
    <g transform="translate(8.80 33.93) rotate(282.9)">
      <rect class="tcell plain" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(12.65 26.75) rotate(295.7)">
      <rect class="tcell alt" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(18.84 20.30) rotate(308.6)">
      <rect class="tcell plain" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(27.08 14.92) rotate(321.4)">
      <rect class="tcell alt" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(36.94 10.87) rotate(334.3)">
      <rect class="tcell plain" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
    <g transform="translate(47.93 8.35) rotate(347.1)">
      <rect class="tcell alt" x="-3.5" y="-3.5" width="7" height="7" rx="1.6"/>
      
    </g>
  </g>
</svg>`,
};

function varsOf(themeId, overrides) {
  const base = Object.assign({}, (THEMES[themeId] || THEMES.minimal).style, overrides || {});
  return Object.entries(base).map(([k, v]) => k + ':' + v).join(';');
}

/** Put the theme variables on the host element AND every svg inside it.
 *  overrides: partial var map (e.g. { "--primary": "#d64550" } for player colors). */
function applyTheme(host, overrides) {
  const id = (host.getAttribute && host.getAttribute('theme')) || 'minimal';
  const style = Object.assign({}, (THEMES[id] || THEMES.minimal).style, overrides || {});
  const v = varsOf(id, overrides);
  if (host.style) {
    for (const k in THEMES.minimal.style) host.style.removeProperty(k);
    for (const [k, val] of Object.entries(style)) host.style.setProperty(k, val);
  }
  for (const svg of host.querySelectorAll('svg')) svg.setAttribute('style', v);
}


/* ── kit/styles.js ── */
/**
 * styles.js — one stylesheet for all kit components (injected once).
 * Kit chrome uses fixed neutral tokens; anything inside an SVG goes through
 * the theme variables like the rest of the library.
 * Tag selectors MUST be the custom element names: bg-die / bg-board / bg-pawn / bg-deck.
 */

const KIT_CSS = `
bg-die { display:inline-block; position:relative; width:110px; }
bg-die > svg { width:100%; height:auto; display:block; }
bg-die.rolling > svg { animation: bgpTumble 0.9s cubic-bezier(0.28, 0.84, 0.42, 1); transform-origin: 50% 50%; }
@keyframes bgpTumble {
  0%   { transform: rotate(0deg)    translateY(0)      scale(1); }
  20%  { transform: rotate(80deg)   translateY(-14px)  scale(1.08); }
  55%  { transform: rotate(240deg)  translateY(0)      scale(1); }
  75%  { transform: rotate(340deg)  translateY(-6px)   scale(1.04); }
  100% { transform: rotate(360deg)  translateY(0)      scale(1); }
}
bg-die .bgp-readout {
  position:absolute; left:50%; bottom:-8px; translate:-50% 0; z-index:2;
  background:#15181f; color:#f4f4f5; border:1px solid #ffffff26; border-radius:999px;
  font:600 12px/1 ui-monospace,Consolas,monospace; padding:5px 11px; pointer-events:none;
  animation: bgpPop 0.25s cubic-bezier(0.28, 0.84, 0.42, 1);
}
bg-die .bgp-readout[hidden] { display:none; }
@keyframes bgpPop { from { transform:scale(.6); opacity:0 } to { transform:scale(1); opacity:1 } }

bg-board { display:inline-block; position:relative; touch-action:none; }
bg-board > svg { display:block; width:100%; height:auto; }
bg-board .cell { fill: var(--paper); stroke: var(--ink); stroke-opacity:.32; stroke-width:.5; }
bg-board .cell.hazard { fill: var(--secondary); }
bg-board .cell.legal { fill: var(--gold); fill-opacity:.55; stroke-opacity:.75; cursor:pointer; }
bg-board .cell.invalid { fill: var(--ink); fill-opacity:.10; }

bg-pawn { position:absolute; width:44px; height:44px; z-index:3; cursor:grab;
  transform:translate(-50%,-50%); transition: left .18s ease, top .18s ease; }
bg-pawn > svg { width:100%; height:auto; display:block; filter:drop-shadow(0 3px 4px rgba(0,0,0,.35)); }
bg-pawn.dragging { transition:none; cursor:grabbing; z-index:9; }
bg-pawn.illegal-return { transition: left .25s cubic-bezier(0.5, -0.3, 0.6, 1.3), top .25s cubic-bezier(0.5, -0.3, 0.6, 1.3); }
bg-pawn.locked { cursor:default; opacity:.92; }
bg-pawn.locked > svg { filter:none; opacity:.7; }

bg-deck { display:inline-flex; gap:12px; align-items:flex-start; }
bg-deck .bgp-stack { position:relative; width:96px; height:134px; flex:none; }
bg-deck .bgp-card { position:absolute; inset:0; transition: transform .35s cubic-bezier(0.28,0.84,0.42,1), opacity .35s; }
bg-deck .bgp-card svg { width:100%; height:auto; display:block;
  filter:drop-shadow(0 2px 5px rgba(0,0,0,.30)); }
bg-deck .bgp-discard { display:flex; flex-direction:column; gap:8px; }
bg-deck .bgp-discard .bgp-card { position:static; width:64px; }

bg-table { display:block; position:relative; font-family: ui-sans-serif, system-ui, sans-serif; }
bg-table .bgp-viewport { position:relative; overflow:hidden; border-radius:14px; cursor:grab; touch-action:none;
  background: radial-gradient(130% 130% at 50% 0%, #2f5d46 0%, #1d3b2c 72%);
  box-shadow: inset 0 0 70px rgba(0,0,0,.4); }
bg-table .bgp-viewport:active { cursor:grabbing; }
bg-table .bgp-world { position:absolute; left:0; top:0; width:1600px; height:1000px; transform-origin:0 0; }
bg-table .bgp-piece { position:absolute; left:0; top:0; cursor:grab; touch-action:none; }
bg-table .bgp-piece svg { width:100%; height:auto; display:block; filter:drop-shadow(0 6px 12px rgba(0,0,0,.4)); }
bg-table .bgp-piece.dragging { cursor:grabbing; }
bg-table .bgp-piece[data-type=board] svg { border-radius:10px; background:rgba(255,255,255,.92); padding:4px; }
bg-table .bgp-badge { position:absolute; right:-8px; top:-8px; background:#15181f; color:#f4f4f5;
  border:1px solid #ffffff2e; border-radius:999px; font:700 11px/1 ui-monospace,Consolas,monospace;
  padding:5px 9px; pointer-events:none; max-width:140px; overflow:hidden; text-overflow:ellipsis; }
bg-table .bgp-handbar { display:flex; justify-content:center; align-items:flex-end; padding:8px 12px 4px; min-height:6px; }
bg-table .bgp-handbar:empty { display:none; }
bg-table .bgp-piece.in-hand { cursor:pointer; }
bg-table .bgp-piece.in-hand svg { filter:drop-shadow(0 4px 9px rgba(0,0,0,.45)); }

/* Keyboard focus is always visible, on any background. */
bg-die:focus-visible, bg-pawn:focus-visible, bg-deck:focus-visible,
bg-table .bgp-piece:focus-visible, bg-table .bgp-viewport:focus-visible {
  outline: 3px solid #7c3aed; outline-offset: 3px; border-radius: 6px;
}

@media (prefers-reduced-motion: reduce) {
  bg-die.rolling > svg, bg-die .bgp-readout { animation: none; }
  bg-pawn, bg-deck .bgp-card { transition: none; }
}
`;

function injectKitStyles(doc) {
  const d = doc || document;
  if (d.getElementById('bgp-kit-css')) return;
  const s = d.createElement('style');
  s.id = 'bgp-kit-css';
  s.textContent = KIT_CSS;
  d.head.appendChild(s);
}


/* ── kit/die.js ── */
/**
 * die.js — <bg-die faces="6|8|12|20" theme="minimal">: rolled from the outside.
 * roll() computes the value synchronously (optionally from a seeded Game),
 * then paints the tumble animation — cosmetic only, never load-bearing, so
 * replays/AI/netplay can trust the number the instant it is asked for.
 */


const PROP_FOR = {
  2: 'd2-iso', 4: 'd4-solid', 6: 'd6-iso', 8: 'd8-solid', 10: 'd10-solid',
  12: 'd12-solid', 20: 'd20-solid', 100: 'd100-solid', 3: 'd3-iso',
};

class BgDie extends HTMLElement {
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
    if (readout) readout.hidden = true;
    this.classList.remove('rolling');
    void this.offsetWidth; // force style flush so the animation restarts
    this.classList.add('rolling');
    this._pending = new Promise((resolve) => {
      setTimeout(() => {
        this.classList.remove('rolling');
        const r2 = this.querySelector('.bgp-readout');
        if (r2) { r2.textContent = String(v); r2.hidden = false; }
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

function registerDie() {
  if (!customElements.get('bg-die')) customElements.define('bg-die', BgDie);
}


/* ── kit/board.js ── */
/**
 * board.js — <bg-board cols="8" rows="6">: interactive hex board.
 * Runtime grid in odd-q offset layout matching the generated art family
 * (flat-top hexes; axial coords via kit/hex.js). Owns cell geometry,
 * occupancy and legal-target highlighting for pawns.
 */


class BgBoard extends HTMLElement {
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

function registerBoard() {
  if (!customElements.get('bg-board')) customElements.define('bg-board', BgBoard);
}


/* ── kit/pawn.js ── */
/**
 * pawn.js — <bg-pawn movement="step1|range2|rangeN|walkN|any" color="red|#3f87f6">
 * draggable piece bound to the enclosing <bg-board>. During a drag the board
 * highlights legal targets (policy evaluated with ctx = terrain cost × occupancy);
 * illegal drops animate back. setMovement(fn) swaps the policy at runtime
 * (race games: "walk exactly the rolled budget"); lock() freezes the piece.
 */



const PALETTE = {
  red: '#d64550', blue: '#3f87f6', green: '#34b364',
  amber: '#e5a02c', violet: '#8f5ce8', teal: '#22b8a6',
};

class BgPawn extends HTMLElement {
  static get observedAttributes() { return ['theme', 'movement', 'color']; }

  connectedCallback() {
    if (!this.innerHTML.trim()) this.innerHTML = ART['meeple'] || '';
    this.classList.add('bgp-pawn');
    this.tabIndex = 0;
    this.setAttribute('role', 'button');
    if (!this.cell) this.cell = { q: 0, r: 0 };
    this.paint();
    this._bindDrag();
    this._bindKeys();
    this._updateAria();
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
    this._updateAria();
  }

  _updateAria() {
    if (this.cell) this.setAttribute('aria-label', `Pawn at ${this.cell.q},${this.cell.r}`);
  }

  /** Keyboard twin of dragging: arrows move to the best legal cell in that
   *  screen direction, Enter/Space takes the first legal target. */
  _bindKeys() {
    if (this._keysBound) return;
    this._keysBound = true;
    const DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    this.addEventListener('keydown', (e) => {
      if (this._locked || !this.board) return;
      if (DIRS[e.key]) {
        e.preventDefault();
        const target = this._targetIn(DIRS[e.key]);
        if (target) this._moveTo(target);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const targets = this.legalTargets();
        if (targets.length) this._moveTo(targets[0]);
      }
    });
  }

  _targetIn([dx, dy]) {
    const b = this.board;
    const from = b.cssFor ? b.cssFor(this.cell) : { x: 0, y: 0 };
    let best = null, bestDist = Infinity;
    for (const c of this.legalTargets()) {
      const p = b.cssFor ? b.cssFor(c) : { x: c.q, y: c.r };
      const vx = p.x - from.x, vy = p.y - from.y;
      const dist = Math.hypot(vx, vy);
      const aligned = dist ? (vx * dx + vy * dy) / dist : 0; // projection onto the pressed direction
      if (aligned > 0.3 && dist < bestDist) { bestDist = dist; best = c; }
    }
    return best;
  }

  _moveTo(target) {
    const from = { ...this.cell };
    this.setCell(target.q, target.r);
    this.dispatchEvent(new CustomEvent('bg-move', {
      bubbles: true, composed: true, detail: { from, to: target },
    }));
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

function registerPawn() {
  if (!customElements.get('bg-pawn')) customElements.define('bg-pawn', BgPawn);
}


/* ── kit/deck-ui.js ── */
﻿/**
 * deck-ui.js — <bg-deck copies="3">: the visual card stack component.
 * (The pure order/state logic class lives in deck.js as `Deck`.)
 * shuffle accepts a Game for seeded, replayable shuffles; draw() pops the
 * top card with a deal animation and emits bg-draw.
 */


const CARD_PROPS = ['resource', 'action', 'character', 'equipment'];

class BgDeck extends HTMLElement {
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
    const visible = this.stack.slice(-6).reverse();
    this.innerHTML =
      `<div class="bgp-stack">${visible.map((it, i) => card(it, i)).join('')}</div>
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

function registerDeck() {
  if (!customElements.get('bg-deck')) customElements.define('bg-deck', BgDeck);
}


/* ── kit/table.js ── */
/**
 * table.js — <bg-table>: the tabletop engine, TTS's object model in 2D DOM.
 *
 * Everything on the table is a scriptable object: {id, type, x, y, rot, z,
 * owner, state}. Objects drag anywhere, click = "use" (flip / roll / draw —
 * decided by the host's hooks, not here), hidden information via owner×view
 * (hands render face-up only for the seated player), the whole table plus
 * camera serializes to JSON and back.
 *
 * The table knows NOTHING about rules or games — that is what makes it an
 * engine: a game is a definition + hooks in host code (see dist/table).
 */


const SIZES = {
  card: [96, 134], deck: [96, 134], die: [88, 68],
  bag: [76, 76], token: [64, 64], board: [430, 396],
};
const DIE_ART = { 4: 'd4-solid', 6: 'd6-iso', 8: 'd8-solid', 12: 'd12-solid', 20: 'd20-solid' };

class BgTable extends HTMLElement {
  static get observedAttributes() { return ['view']; }

  connectedCallback() {
    if (this._built) return;
    this._built = true;
    this.objects = new Map();
    this._els = new Map();
    this._z = 1;
    this._seq = 1;
    this.camera = { x: 40, y: 20 };
    this.zoom = 1;
    this.hooks = {};
    this.data = {};
    this.game = null;

    const height = Number(this.getAttribute('height')) || 540;
    this.innerHTML =
      `<div class="bgp-viewport" style="height:${height}px"><div class="bgp-world"></div></div>
       <div class="bgp-handbar"></div>`;
    this._vp = this.querySelector('.bgp-viewport');
    this._world = this.querySelector('.bgp-world');
    this._hand = this.querySelector('.bgp-handbar');

    this._bindPanZoom();
    this.view = this.getAttribute('view') || null;
  }

  attributeChangedCallback(name, oldV, newV) {
    if (name === 'view' && oldV !== null) this.setView(newV || null);
  }

  /* ---------------- API ---------------- */

  setView(v) { this.view = v || null; for (const o of this.objects.values()) this._paint(o); }

  spawn(def) {
    const obj = {
      id: def.id || `obj${this._seq++}`,
      type: def.type,
      x: def.x || 0, y: def.y || 0, rot: def.rot || 0,
      z: this._z++,
      owner: def.owner || null,
      state: Object.assign({ faceUp: def.type !== 'card' && def.type !== 'deck' }, def.state || {}),
    };
    this.objects.set(obj.id, obj);
    this._mount(obj);
    return obj;
  }

  find(id) { return this.objects.get(id) || null; }

  setState(id, patch) {
    const o = this.objects.get(id);
    if (!o) return null;
    Object.assign(o.state, patch);
    this._paint(o);
    return o;
  }

  moveTo(id, x, y) {
    const o = this.objects.get(id);
    if (!o) return null;
    o.x = x; o.y = y; o.z = this._z++;
    this._paint(o);
    return o;
  }

  remove(id) {
    const o = this.objects.get(id);
    if (!o) return;
    const el = this._els.get(id);
    if (el) el.remove();
    this._els.delete(id);
    this.objects.delete(id);
  }

  clear() { for (const id of [...this.objects.keys()]) this.remove(id); }

  /* ---------------- persistence ---------------- */

  serialize() {
    return {
      camera: { ...this.camera }, zoom: this.zoom, view: this.view,
      objects: [...this.objects.values()].map((o) => ({
        id: o.id, type: o.type, x: o.x, y: o.y, rot: o.rot, z: o.z,
        owner: o.owner, state: { ...o.state },
      })),
    };
  }

  load(s) {
    this.clear();
    this.camera = { ...s.camera }; this.zoom = s.zoom;
    this._z = Math.max(1, ...s.objects.map((o) => o.z || 1));
    for (const o of s.objects) {
      this.objects.set(o.id, { ...o, state: { ...o.state } });
      this._mount(this.objects.get(o.id));
    }
    this._applyCamera();
    this.setView(s.view);
  }

  /* ---------------- interaction internals ---------------- */

  _bindPanZoom() {
    this._vp.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.bgp-piece')) return; // piece drag handled there
      const start = { x: e.clientX, y: e.clientY, cx: this.camera.x, cy: this.camera.y };
      this._vp.setPointerCapture(e.pointerId);
      const move = (ev) => {
        this.camera.x = start.cx + (ev.clientX - start.x);
        this.camera.y = start.cy + (ev.clientY - start.y);
        this._applyCamera();
      };
      const up = () => { this._vp.removeEventListener('pointermove', move); };
      this._vp.addEventListener('pointermove', move);
      this._vp.addEventListener('pointerup', up, { once: true });
    });
    this._vp.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = this._vp.getBoundingClientRect();
      const px = e.clientX - rect.left, py = e.clientY - rect.top;
      const wx = (px - this.camera.x) / this.zoom, wy = (py - this.camera.y) / this.zoom;
      this.zoom = Math.min(2, Math.max(0.4, this.zoom * (e.deltaY < 0 ? 1.12 : 0.9)));
      this.camera.x = px - wx * this.zoom;
      this.camera.y = py - wy * this.zoom;
      this._applyCamera();
    }, { passive: false });
  }

  _applyCamera() {
    this._world.style.transform = `translate(${this.camera.x}px, ${this.camera.y}px) scale(${this.zoom})`;
  }

  _mount(obj) {
    if (this._els.has(obj.id)) { this._paint(obj); return; }
    const el = document.createElement('div');
    el.className = 'bgp-piece';
    el.dataset.id = obj.id;
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.addEventListener('pointerdown', (e) => this._pieceDrag(e, obj, el));
    // keyboard twin of "click = use": Enter/Space perform the same hook
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (this.hooks.use) this.hooks.use(obj, this);
    });
    this._els.set(obj.id, el);
    this._paint(obj);
  }

  _pieceDrag(e, obj, el) {
    if (e.button !== 0) return;
    e.stopPropagation();
    el.setPointerCapture(e.pointerId);
    const startWorld = this._screenToWorld(e.clientX, e.clientY);
    const off = { x: obj.x - startWorld.x, y: obj.y - startWorld.y };
    let dragged = false;
    const move = (ev) => {
      const w = this._screenToWorld(ev.clientX, ev.clientY);
      const nx = w.x + off.x, ny = w.y + off.y;
      if (Math.hypot(nx - obj.x, ny - obj.y) > 3) dragged = true;
      if (!dragged) return;
      obj.x = nx; obj.y = ny;
      obj.z = this._z++;
      el.classList.add('dragging');
      this._transform(obj, el);
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.classList.remove('dragging');
      if (dragged) { this.hooks.drop && this.hooks.drop(obj, this); }
      else { this.hooks.use && this.hooks.use(obj, this); } // click = use
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up, { once: true });
  }

  _screenToWorld(cx, cy) {
    const rect = this._vp.getBoundingClientRect();
    return { x: (cx - rect.left - this.camera.x) / this.zoom, y: (cy - rect.top - this.camera.y) / this.zoom };
  }

  _transform(obj, el) {
    el.style.transform = `translate(${obj.x}px, ${obj.y}px) rotate(${obj.rot || 0}deg)`;
    el.style.zIndex = obj.z;
  }

  _artFor(obj) {
    const st = obj.state;
    switch (obj.type) {
      case 'card': return st.faceUp ? (ART[st.prop] || ART['card-back']) : ART['card-back'];
      case 'deck': return ART['card-back'];
      case 'die': return ART[DIE_ART[st.faces] || 'd6-iso'] || ART['d6-iso'];
      case 'bag': return ART['chip'];
      case 'board': return ART['hex-grid'] || '';
      case 'token': return ART[st.art || 'meeple'] || ART['meeple'];
      default: return '';
    }
  }

  _badgeFor(obj) {
    const st = obj.state;
    if (obj.type === 'die' && st.value != null) return String(st.value);
    if (obj.type === 'card' && st.faceUp && st.value != null) return String(st.value);
    if (obj.type === 'deck' && st.count != null) return String(st.count);
    if (obj.type === 'bag' && st.count != null) return String(st.count);
    if (obj.type === 'token' && st.label) return String(st.label);
    return null;
  }

  /** Accessible name for a piece; hidden cards never leak their contents. */
  _labelFor(obj) {
    const st = obj.state;
    if (obj.type === 'card' && st.inHand && obj.owner !== this.view) return 'Hidden card';
    switch (obj.type) {
      case 'card': {
        const what = `Card ${st.prop || ''}${st.faceUp ? (st.value != null ? ` ${st.value}` : '') : ' (face down)'}`.trim();
        return st.inHand && obj.owner ? `${what} in ${obj.owner}'s hand` : what;
      }
      case 'deck': return `Deck${st.count != null ? `, ${st.count} cards` : ''}`;
      case 'die': return `Die d${st.faces || 6}${st.value != null ? ` showing ${st.value}` : ''}`;
      case 'bag': return `Bag${st.count != null ? `, ${st.count}` : ''}`;
      case 'token': return `Token ${st.label || st.art || ''}`.trim();
      case 'board': return 'Game board';
      default: return obj.type;
    }
  }

  _paint(obj) {
    const el = this._els.get(obj.id);
    if (!el) return;
    el.setAttribute('aria-label', this._labelFor(obj));
    const [w, h] = SIZES[obj.type] || SIZES.token;
    el.style.width = `${w}px`;
    if (obj.type !== 'die') el.style.height = '';
    else el.style.height = `${h}px`;

    const inHand = obj.type === 'card' && obj.state.inHand;
    const secret = inHand && obj.owner !== this.view;

    if (inHand && !secret && this.view) {
      el.classList.add('in-hand');
      if (el.parentElement !== this._hand) this._hand.appendChild(el);
      el.style.transform = '';
      el.style.position = 'relative';
      el.style.left = el.style.top = '';
      const idx = [...this._hand.children].indexOf(el);
      const spread = this._hand.children.length;
      el.style.rotate = `${((idx - (spread - 1) / 2) * 4).toFixed(1)}deg`;
      el.style.marginLeft = idx === 0 ? '0' : '-34px';
      el.style.zIndex = 10 + idx;
    } else {
      el.classList.remove('in-hand');
      el.style.position = 'absolute';
      el.style.rotate = '';
      el.style.marginLeft = '';
      if (secret) { el.style.display = 'none'; }
      else {
        el.style.display = '';
        if (el.parentElement !== this._world) this._world.appendChild(el);
        this._transform(obj, el);
      }
    }

    if (secret) { el.innerHTML = ''; return; } // never keep face-up content in a hidden card's DOM

    const badge = this._badgeFor(obj);
    el.innerHTML = this._artFor(obj) + (badge ? `<span class="bgp-badge">${String(badge)}</span>` : '');
    const overrides = obj.type === 'token' && obj.state.color ? { '--primary': obj.state.color } : null;
    applyTheme(el, overrides);
    el.dataset.type = obj.type;
  }
}

function registerTable() {
  if (!customElements.get('bg-table')) customElements.define('bg-table', BgTable);
}


/* ── kit/index.js ── */
/**
 * index.js — kit entry: registration + global theme switching.
 *
 * Usage (classic script):  window.BGP.registerAll() auto-runs on load.
 * Usage (ESM):             import { registerAll } from './bgp.mjs'
 *
 * Elements: <bg-die faces> <bg-board cols rows> <bg-pawn movement> <bg-deck copies>
 * Events:   bg-roll {faces,value} · bg-move {from,to} · bg-move-rejected · bg-draw · bg-shuffle
 */








const version = '0.2.0';

function registerAll() {
  injectKitStyles();
  registerDie();
  registerBoard();
  registerPawn();
  registerDeck();
  registerTable();
}

/** Swap every kit element to a theme id, live (variable rewrite, no rebuild). */
function setThemeAll(themeId, root) {
  (root || document).querySelectorAll('bg-die, bg-board, bg-pawn, bg-deck')
    .forEach((el) => el.setAttribute('theme', themeId));
}

{ THEMES };

if (typeof customElements !== 'undefined' && typeof window !== 'undefined') {
  registerAll();
}


window.BGP = { Game, makeRng, randInt, shuffle, sfc32, hashSeed, HEX_DIRECTIONS, hexKey, hexEq, hexAdd, hexDistance, hexNeighbor, hexNeighbors, hexRange, hexToPixel, pixelToHex, hexRound, hexPath, MOVEMENTS, resolveMovement, ART, THEMES, MATERIALS, varsOf, applyTheme, KIT_CSS, injectKitStyles, Deck, Bag, Session, EmberDuel, zonesInit, zoneItems, zoneCount, zoneGet, zoneSet, zoneVisibleTo, zoneMove, zoneShuffle, zoneDeal, viewForSeat, loadManifest, manifestRegistry, GAME_MANIFESTS, BgDie, BgBoard, BgPawn, BgDeck, BgTable, registerDie, registerBoard, registerPawn, registerDeck, registerTable, registerAll, setThemeAll, version };
})();
