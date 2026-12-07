/**
 * hex.js — axial coordinate math for flat-top hex boards.
 * Same geometry family as the generated art (scripts/lib/boards.mjs):
 * flat-top hexes, corner radius R, column pitch 1.5R, rows offset by half.
 */

export const HEX_DIRECTIONS = [
  { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 },
  { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 },
];

export const hexKey = (h) => `${h.q},${h.r}`;
export const hexEq = (a, b) => a.q === b.q && a.r === b.r;
export const hexAdd = (a, b) => ({ q: a.q + b.q, r: a.r + b.r });

export function hexDistance(a, b) {
  const dq = a.q - b.q, dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export const hexNeighbor = (h, dir) => hexAdd(h, HEX_DIRECTIONS[dir]);
export const hexNeighbors = (h) => HEX_DIRECTIONS.map((d) => hexAdd(h, d));

/** All hexes within radius n (inclusive). */
export function hexRange(center, n) {
  const out = [];
  for (let dq = -n; dq <= n; dq++) {
    for (let dr = Math.max(-n, -dq - n); dr <= Math.min(n, -dq + n); dr++) {
      out.push(hexAdd(center, { q: dq, r: dr }));
    }
  }
  return out;
}

/** axial → pixel (flat-top). r = circumradius. */
export function hexToPixel(h, r) {
  return { x: r * 1.5 * h.q, y: r * Math.sqrt(3) * (h.r + h.q / 2) };
}

export function pixelToHex(x, y, r) {
  const q = (2 / 3) * x / r;
  const rs = (-1 / 3) * x / r + (Math.sqrt(3) / 3) * y / r;
  return hexRound({ q, r: rs });
}

export function hexRound(h) {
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
export function hexPath(from, to, ctx) {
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
export const MOVEMENTS = {
  step1: (from, to) => hexDistance(from, to) === 1,
  range2: (from, to) => hexDistance(from, to) <= 2 && !hexEq(from, to),
  any: () => true,
};

export function resolveMovement(spec) {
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
