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


/* ── kit/art.js ── */
/**
 * art.js — GENERATED by scripts/kit.mjs — do not edit by hand.
 * Minimal-theme SVG markup per prop type (single source: dist/svg), the theme
 * registry from tokens/themes, and applyTheme (CSS-variable rewrite).
 */
const THEMES = {"bw-pnp":{"name":"B/W Print & Play","style":{"--paper":"#ffffff","--primary":"#000000","--primary-2":"#1a1a1a","--secondary":"#f0f0f0","--ink":"#000000","--ink-soft":"#4d4d4d","--on-primary":"#ffffff","--gold":"#000000","--font-display":"Georgia, serif","--font-body":"Verdana, Arial, sans-serif"}},"dark-fantasy":{"name":"Dark Fantasy","style":{"--paper":"#241b12","--primary":"#6b4a1f","--primary-2":"#8a5f26","--secondary":"#3a2c18","--ink":"#e8dcc0","--ink-soft":"#a89873","--on-primary":"#f3e3b8","--gold":"#c9a227","--font-display":"Georgia, 'Palatino Linotype', serif","--font-body":"Georgia, serif"}},"kids":{"name":"Kids Bright","style":{"--paper":"#fffdf2","--primary":"#ff5d8f","--primary-2":"#7b5ce6","--secondary":"#ffe066","--ink":"#2d2a32","--ink-soft":"#8a8393","--on-primary":"#ffffff","--gold":"#ff9f1c","--font-display":"'Trebuchet MS', 'Comic Sans MS', sans-serif","--font-body":"Verdana, 'Segoe UI', sans-serif"}},"minimal":{"name":"Minimal Light","style":{"--paper":"#fbfaf7","--primary":"#1f2430","--primary-2":"#39415a","--secondary":"#dde7f2","--ink":"#20242c","--ink-soft":"#6b7280","--on-primary":"#f7f8fa","--gold":"#8a8f9c","--font-display":"'Trebuchet MS', 'Segoe UI', sans-serif","--font-body":"'Segoe UI', Arial, sans-serif"}},"noir":{"name":"Noir Crimson","style":{"--paper":"#18181d","--primary":"#2a2b33","--primary-2":"#3c3d49","--secondary":"#232329","--ink":"#d8d8de","--ink-soft":"#7d7e89","--on-primary":"#eaeaf0","--gold":"#b3162b","--font-display":"Georgia, 'Times New Roman', serif","--font-body":"'Courier New', monospace"}},"scifi":{"name":"Sci-Fi Neon","style":{"--paper":"#0d1526","--primary":"#152447","--primary-2":"#20335f","--secondary":"#12203c","--ink":"#a8dcff","--ink-soft":"#5f7fa6","--on-primary":"#d9f4ff","--gold":"#00e5ff","--font-display":"Bahnschrift, 'Segoe UI', sans-serif","--font-body":"'Segoe UI', sans-serif"}}};

const ART = {
  "action": `<svg xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="action--minimal bgg-card bgg-card--action" data-category="cards" data-debug="off" data-size="poker" data-title="Action Card" data-type="action" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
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
    .action--minimal .bgg-card[data-debug=&quot;on&quot;] .debug { opacity: 1; }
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
  "card-back": `<svg xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="card-back--minimal bgg-card bgg-card--back" data-category="cards" data-debug="off" data-size="poker" data-title="Card Back" data-type="card-back" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
  <style>
    .card-back--minimal .card-face { fill: var(--paper); stroke: var(--ink); stroke-width: 1.1; }
    .card-back--minimal .frame { fill: none; stroke: var(--gold); stroke-width: .5; }
    .card-back--minimal .field { fill: url(#lattice--card-back--minimal); stroke: var(--gold); stroke-width: .6; }
    .card-back--minimal .medallion { fill: var(--primary); stroke: var(--gold); stroke-width: 1; }
    .card-back--minimal .ring { fill: none; stroke: var(--on-primary); stroke-width: .5; stroke-dasharray: 1.6 1.1; opacity: .85; }
    .card-back--minimal .star { fill: var(--gold); stroke: var(--on-primary); stroke-width: .4; }
    .card-back--minimal .corner { fill: var(--primary-2); stroke: var(--gold); stroke-width: .35; }
    .card-back--minimal .debug { fill: none; stroke: #e91e63; stroke-width: .25; stroke-dasharray: 1.2 .9; opacity: 0; }
    .card-back--minimal .bgg-card[data-debug=&quot;on&quot;] .debug { opacity: 1; }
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
  "character": `<svg xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="character--minimal bgg-card bgg-card--character" data-category="cards" data-debug="off" data-size="poker" data-title="Character Card" data-type="character" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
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
    .character--minimal .bgg-card[data-debug=&quot;on&quot;] .debug { opacity: 1; }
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
  "equipment": `<svg xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="equipment--minimal bgg-card bgg-card--equipment" data-category="cards" data-debug="off" data-size="poker" data-title="Equipment Card" data-type="equipment" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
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
    .equipment--minimal .bgg-card[data-debug=&quot;on&quot;] .debug { opacity: 1; }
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
  "resource": `<svg xmlns="http://www.w3.org/2000/svg" width="63mm" height="88mm" class="resource--minimal bgg-card bgg-card--resource" data-category="cards" data-debug="off" data-size="poker" data-title="Resource Card" data-type="resource" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 63 88">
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
    .resource--minimal .bgg-card[data-debug=&quot;on&quot;] .debug { opacity: 1; }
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
  "d6-iso": `<svg xmlns="http://www.w3.org/2000/svg" width="25mm" height="25mm" class="d6-iso--minimal bgg-die bgg-die--d6-iso" data-category="dice" data-debug="off" data-title="d6 (Isometric)" data-type="d6-iso" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <style>
    .d6-iso--minimal .body { fill: var(--paper); stroke: var(--paper); stroke-width: 5; stroke-linejoin: round; }
    /* shading overlays: structural black (theme-independent darkening, like debug guides).
       Using the ink variable here would LIGHTEN side faces on dark themes — inverted lighting. */
    .d6-iso--minimal .shade-left { fill: #000000; opacity: .10; }
    .d6-iso--minimal .shade-right { fill: #000000; opacity: .20; }
    .d6-iso--minimal .edge { fill: none; stroke: var(--ink); stroke-opacity: .30; stroke-width: .7; stroke-linecap: round; }
    .d6-iso--minimal .rim { fill: none; stroke: var(--ink); stroke-opacity: .45; stroke-width: .8; stroke-linejoin: round; }
    .d6-iso--minimal .pip { fill: var(--ink); }
    .d6-iso--minimal .pip-lip { fill: var(--paper); }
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
  "d6-net": `<svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="80mm" class="d6-net--minimal bgg-die bgg-die--d6-net" data-category="dice" data-debug="off" data-title="d6 Net (print)" data-type="d6-net" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 60 80">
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
  "meeple": `<svg xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="meeple--minimal bgg-pawn bgg-pawn--meeple" data-category="pawns" data-debug="off" data-size="20mm" data-title="Meeple" data-type="meeple" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 100 100">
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
  "chip": `<svg xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="chip--minimal bgg-token bgg-token--chip" data-category="tokens" data-debug="off" data-size="20mm" data-title="Currency Chip" data-type="chip" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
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
  "chip-bob": `<svg xmlns="http://www.w3.org/2000/svg" width="20mm" height="20mm" class="chip-bob--minimal bgg-anim bgg-anim--chip-bob" data-category="animated" data-size="20mm" data-title="Currency Chip (bobbing)" data-type="chip-bob" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 20 20">
  <style>
    .chip-bob--minimal .bgg-anim--chip-bob .rim { fill: var(--primary); stroke: var(--ink); stroke-width: .7; }
    .chip-bob--minimal .bgg-anim--chip-bob .face { fill: var(--paper); stroke: var(--gold); stroke-width: .5; stroke-dasharray: 1.5 1; }
    .chip-bob--minimal .bgg-anim--chip-bob .denom { font-family: var(--font-display); font-weight: 700; font-size: 6px; fill: var(--ink); text-anchor: middle; }
    .chip-bob--minimal .bgg-anim--chip-bob .shadow { fill: var(--ink); opacity: .15; }
    .chip-bob--minimal .bgg-anim--chip-bob .bob {
      transform-box: fill-box;
      transform-origin: 50% 100%;
      animation: bobChip 1.8s cubic-bezier(0.28, 0.84, 0.42, 1) infinite alternate;
    }
    .chip-bob--minimal .bgg-anim--chip-bob .shadow-pulse {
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
      .chip-bob--minimal .bgg-anim--chip-bob .bob, .chip-bob--minimal .bgg-anim--chip-bob .shadow-pulse { animation: none; }
    }
    @media print {
      .chip-bob--minimal .bgg-anim--chip-bob .bob, .chip-bob--minimal .bgg-anim--chip-bob .shadow-pulse { animation: none; }
    }
  </style>
  <ellipse id="shadow--chip-bob--minimal" class="shadow shadow-pulse" rx="6.8" ry="1.3" transform="translate(10 17.4)"/>
  <g id="placement--chip-bob--minimal" class="bob" transform="translate(10 10)">
    <circle r="7.6" class="rim"/>
    <circle r="5.4" class="face"/>
    <text y="2.2" class="denom">5</text>
  </g>
</svg>`,
  "d6-tumble": `<svg xmlns="http://www.w3.org/2000/svg" width="25mm" height="25mm" class="d6-tumble--minimal bgg-anim bgg-anim--d6-tumble" data-category="animated" data-size="25mm" data-title="d6 (tumble spinner)" data-type="d6-tumble" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 50 50">
  <style>
    .d6-tumble--minimal .bgg-anim--d6-tumble .body { fill: var(--paper); stroke: var(--paper); stroke-width: 5; stroke-linejoin: round; }
    /* structural-black overlays: shading must darken in every theme (ink would lighten dark themes) */
    .d6-tumble--minimal .bgg-anim--d6-tumble .shade-left { fill: #000000; opacity: .10; }
    .d6-tumble--minimal .bgg-anim--d6-tumble .shade-right { fill: #000000; opacity: .20; }
    .d6-tumble--minimal .bgg-anim--d6-tumble .edge { fill: none; stroke: var(--ink); stroke-opacity: .30; stroke-width: .7; stroke-linecap: round; }
    .d6-tumble--minimal .bgg-anim--d6-tumble .rim { fill: none; stroke: var(--ink); stroke-opacity: .45; stroke-width: .8; stroke-linejoin: round; }
    .d6-tumble--minimal .bgg-anim--d6-tumble .pip { fill: var(--ink); }
    .d6-tumble--minimal .bgg-anim--d6-tumble .pip-lip { fill: var(--paper); }
    .d6-tumble--minimal .bgg-anim--d6-tumble .tumble {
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
    .d6-tumble--minimal .bgg-anim--d6-tumble .shadow-flatten {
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
      .d6-tumble--minimal .bgg-anim--d6-tumble .tumble, .d6-tumble--minimal .bgg-anim--d6-tumble .shadow-flatten { animation: none; }
    }
    @media print {
      .d6-tumble--minimal .bgg-anim--d6-tumble .tumble, .d6-tumble--minimal .bgg-anim--d6-tumble .shadow-flatten { animation: none; }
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
  "gem-pulse": `<svg xmlns="http://www.w3.org/2000/svg" width="14mm" height="14mm" class="gem-pulse--minimal bgg-anim bgg-anim--gem-pulse" data-category="animated" data-size="14mm" data-title="Cost Gem (pulse)" data-type="gem-pulse" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif" viewBox="0 0 14 14">
  <style>
    .gem-pulse--minimal .bgg-anim--gem-pulse .gem { fill: var(--primary); stroke: var(--gold); stroke-width: .5; }
    .gem-pulse--minimal .bgg-anim--gem-pulse .val { font-family: var(--font-display); font-weight: 700; font-size: 5.2px; fill: var(--on-primary); text-anchor: middle; }
    .gem-pulse--minimal .bgg-anim--gem-pulse .ring { fill: none; stroke: var(--gold); stroke-width: .45; stroke-dasharray: 1.2 .9; }
    .gem-pulse--minimal .bgg-anim--gem-pulse .pulse {
      transform-box: fill-box;
      transform-origin: 50% 50%;
      animation: pulseGem 1.4s ease-in-out infinite alternate;
    }
    .gem-pulse--minimal .bgg-anim--gem-pulse .ring-wave {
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
      .gem-pulse--minimal .bgg-anim--gem-pulse .pulse, .gem-pulse--minimal .bgg-anim--gem-pulse .ring-wave { animation: none; }
      .gem-pulse--minimal .bgg-anim--gem-pulse .ring-wave { opacity: .45; }
    }
    @media print {
      .gem-pulse--minimal .bgg-anim--gem-pulse .pulse, .gem-pulse--minimal .bgg-anim--gem-pulse .ring-wave { animation: none; }
      .gem-pulse--minimal .bgg-anim--gem-pulse .ring-wave { opacity: .45; }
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
  "d4-net": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 118.9 54.0" width="118.9mm" height="54.0mm"
     class="d4-net--minimal bgg-die bgg-die--d4-net" data-category="dice" data-type="d4-net"
     data-title="D4 Net (print)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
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
  "d8-net": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 118.9 68.0" width="118.9mm" height="68.0mm"
     class="d8-net--minimal bgg-die bgg-die--d8-net" data-category="dice" data-type="d8-net"
     data-title="D8 Net (print)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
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
  "d12-net": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120.8 90.2" width="120.8mm" height="90.2mm"
     class="d12-net--minimal bgg-die bgg-die--d12-net" data-category="dice" data-type="d12-net"
     data-title="D12 Net (print)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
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
  "d20-net": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120.8 94.0" width="120.8mm" height="94.0mm"
     class="d20-net--minimal bgg-die bgg-die--d20-net" data-category="dice" data-type="d20-net"
     data-title="D20 Net (print)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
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
  "d4-solid": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 39" width="34mm" height="39mm"
     class="d4-solid--minimal bgg-die bgg-die--d4-solid" data-category="dice" data-type="d4-solid"
     data-title="D4 (3D render)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <style>
    .d4-solid--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: .55; stroke-linejoin: round; }
    .d4-solid--minimal .shade { fill: #000000; } /* structural overlay: darkens regardless of theme */
    .d4-solid--minimal .val { font-family: var(--font-display); font-weight: 700; fill: var(--ink); text-anchor: middle; dominant-baseline: central; }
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
  "d8-solid": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 39" width="34mm" height="39mm"
     class="d8-solid--minimal bgg-die bgg-die--d8-solid" data-category="dice" data-type="d8-solid"
     data-title="D8 (3D render)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <style>
    .d8-solid--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: .55; stroke-linejoin: round; }
    .d8-solid--minimal .shade { fill: #000000; } /* structural overlay: darkens regardless of theme */
    .d8-solid--minimal .val { font-family: var(--font-display); font-weight: 700; fill: var(--ink); text-anchor: middle; dominant-baseline: central; }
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
  "d12-solid": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 39" width="34mm" height="39mm"
     class="d12-solid--minimal bgg-die bgg-die--d12-solid" data-category="dice" data-type="d12-solid"
     data-title="D12 (3D render)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <style>
    .d12-solid--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: .55; stroke-linejoin: round; }
    .d12-solid--minimal .shade { fill: #000000; } /* structural overlay: darkens regardless of theme */
    .d12-solid--minimal .val { font-family: var(--font-display); font-weight: 700; fill: var(--ink); text-anchor: middle; dominant-baseline: central; }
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
  "d20-solid": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 34 39" width="34mm" height="39mm"
     class="d20-solid--minimal bgg-die bgg-die--d20-solid" data-category="dice" data-type="d20-solid"
     data-title="D20 (3D render)" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
  <style>
    .d20-solid--minimal .face { fill: var(--paper); stroke: var(--ink); stroke-width: .55; stroke-linejoin: round; }
    .d20-solid--minimal .shade { fill: #000000; } /* structural overlay: darkens regardless of theme */
    .d20-solid--minimal .val { font-family: var(--font-display); font-weight: 700; fill: var(--ink); text-anchor: middle; dominant-baseline: central; }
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
  "hex-grid": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 70.50 64.29" width="70.5mm" height="64.3mm"
     class="hex-grid-8x6--minimal bgg-board" data-category="boards" data-type="hex-grid"
     data-title="Hex Board 8x6" data-debug="off" style="--paper:#fbfaf7;--primary:#1f2430;--primary-2:#39415a;--secondary:#dde7f2;--ink:#20242c;--ink-soft:#6b7280;--on-primary:#f7f8fa;--gold:#8a8f9c;--font-display:'Trebuchet MS', 'Segoe UI', sans-serif;--font-body:'Segoe UI', Arial, sans-serif">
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
  4: 'd4-solid', 6: 'd6-iso', 8: 'd8-solid', 12: 'd12-solid', 20: 'd20-solid',
};

class BgDie extends HTMLElement {
  static get observedAttributes() { return ['faces', 'theme']; }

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
    applyTheme(this);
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
    el.addEventListener('pointerdown', (e) => this._pieceDrag(e, obj, el));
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
    if (obj.type === 'deck' && st.count != null) return String(st.count);
    if (obj.type === 'bag' && st.count != null) return String(st.count);
    if (obj.type === 'token' && st.label) return String(st.label);
    return null;
  }

  _paint(obj) {
    const el = this._els.get(obj.id);
    if (!el) return;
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

    if (secret) return; // never paint face-up content of hidden cards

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


window.BGP = { Game, makeRng, randInt, shuffle, sfc32, hashSeed, HEX_DIRECTIONS, hexKey, hexEq, hexAdd, hexDistance, hexNeighbor, hexNeighbors, hexRange, hexToPixel, pixelToHex, hexRound, hexPath, MOVEMENTS, resolveMovement, ART, THEMES, varsOf, applyTheme, KIT_CSS, injectKitStyles, Deck, Bag, BgDie, BgBoard, BgPawn, BgDeck, BgTable, registerDie, registerBoard, registerPawn, registerDeck, registerTable, registerAll, setThemeAll, version };
})();
