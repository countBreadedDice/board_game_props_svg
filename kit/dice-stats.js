/**
 * dice-stats.js — the pure logic behind the dice roller page: unbiased roll
 * values, per-die statistics, a bounded history and a chi-square fairness
 * check. No DOM, no storage access of its own, so node:test can drive it.
 */

/** Die sizes the roller offers (the ones the SVG library has art for). */
export const DICE_FACES = [2, 3, 4, 6, 8, 10, 12, 20, 100];

/** localStorage key used by the dice page. */
export const STATS_STORAGE_KEY = 'bgp-dice-stats-v1';

/**
 * rollValues(faces, count, rng) → [1..faces, ...] of length count.
 * Uniform by construction when rng() is uniform in [0, 1).
 */
export function rollValues(faces, count = 1, rng = Math.random) {
  const f = Math.max(2, Math.floor(faces) || 6);
  const n = Math.max(1, Math.floor(count) || 1);
  const out = [];
  for (let i = 0; i < n; i++) out.push(Math.floor(rng() * f) + 1);
  return out;
}

/**
 * chiSquareCritical(df) → the 95% critical value of χ² for df degrees of
 * freedom (Wilson–Hilferty approximation, z = 1.6449). Good to a few percent
 * for df ≥ 1, which is plenty for a "looks fair / unusual" verdict.
 */
export function chiSquareCritical(df) {
  if (df <= 0) return 0;
  const z = 1.6448536269514722;
  const t = 2 / (9 * df);
  return df * Math.pow(1 - t + z * Math.sqrt(t), 3);
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.floor(v)));

/**
 * DiceStats — counts per face value, kept per die size so switching d6 ↔ d20
 * never mixes distributions. History is newest-first and bounded.
 */
export class DiceStats {
  constructor(opts = {}) {
    this.faces = opts.faces || 6;
    this.maxHistory = opts.maxHistory || 100;
    this.reset();
  }

  reset() {
    /** faces → { counts, rolls, dice, sum, high, low } */
    this.byFaces = {};
    /** newest-first: { faces, values, total } */
    this.history = [];
  }

  _bucket(faces = this.faces) {
    const f = Math.max(2, Math.floor(faces) || 6);
    if (!this.byFaces[f]) {
      this.byFaces[f] = {
        counts: new Array(f).fill(0), rolls: 0, dice: 0, sum: 0, high: null, low: null,
      };
    }
    return this.byFaces[f];
  }

  /**
   * record(values, faces, modifier) → the history entry.
   * `values` is a number or array; `modifier` shifts the roll total (attack
   * bonus, penalty …) but never the per-face counts used for fairness.
   */
  record(values, faces = this.faces, modifier = 0) {
    const f = Math.max(2, Math.floor(faces) || 6);
    const b = this._bucket(f);
    const vals = (Array.isArray(values) ? values : [values]).map((v) => clamp(Number(v), 1, f));
    if (!vals.length) return null;
    const mod = Number.isFinite(Number(modifier))
      ? Math.max(-999, Math.min(999, Math.trunc(Number(modifier))))
      : 0;
    const total = vals.reduce((a, v) => a + v, 0) + mod;
    for (const v of vals) b.counts[v - 1]++;
    b.rolls++;
    b.dice += vals.length;
    b.sum += vals.reduce((a, v) => a + v, 0);
    b.high = b.high === null ? total : Math.max(b.high, total);
    b.low = b.low === null ? total : Math.min(b.low, total);
    const entry = { faces: f, values: vals, modifier: mod, total };
    this.history.unshift(entry);
    if (this.history.length > this.maxHistory) this.history.length = this.maxHistory;
    return entry;
  }

  /** stats(faces) → everything the page prints for one die size. */
  stats(faces = this.faces) {
    const f = Math.max(2, Math.floor(faces) || 6);
    const b = this._bucket(f);
    return {
      faces: f,
      counts: b.counts.slice(),
      perFace: b.counts.map((count, i) => ({
        value: i + 1,
        count,
        pct: b.dice ? (count / b.dice) * 100 : 0,
      })),
      rolls: b.rolls,
      dice: b.dice,
      total: b.sum,
      average: b.dice ? b.sum / b.dice : null,
      expected: (f + 1) / 2,
      highest: b.high,
      lowest: b.low,
    };
  }

  /** fairness(faces) → χ² against the uniform distribution + a verdict. */
  fairness(faces = this.faces) {
    const f = Math.max(2, Math.floor(faces) || 6);
    const b = this._bucket(f);
    const n = b.dice;
    const df = f - 1;
    const critical = chiSquareCritical(df);
    const minN = f * 5;
    let chi2 = 0;
    if (n > 0) {
      const expected = n / f;
      chi2 = b.counts.reduce((acc, c) => acc + ((c - expected) ** 2) / expected, 0);
    }
    let verdict = 'insufficient';
    if (n >= minN) verdict = chi2 <= critical ? 'fair' : 'suspect';
    return { n, chi2, df, critical, minN, verdict };
  }

  toJSON() {
    return { faces: this.faces, maxHistory: this.maxHistory, byFaces: this.byFaces, history: this.history };
  }

  /** Defensive load: bad stored data degrades to an empty stats object. */
  static fromJSON(data) {
    if (!data || typeof data !== 'object') return new DiceStats();
    const s = new DiceStats({
      faces: Number(data.faces) || 6,
      maxHistory: Number(data.maxHistory) || 100,
    });
    if (data.byFaces && typeof data.byFaces === 'object') {
      for (const [key, raw] of Object.entries(data.byFaces)) {
        const f = Math.floor(Number(key));
        if (!(f >= 2 && f <= 1000) || !raw || !Array.isArray(raw.counts)) continue;
        if (raw.counts.length !== f) continue;
        const counts = raw.counts.map((c) => Math.max(0, Math.floor(Number(c) || 0)));
        const dice = counts.reduce((a, c) => a + c, 0);
        const rolls = Math.max(0, Math.floor(Number(raw.rolls) || 0));
        s.byFaces[f] = {
          counts,
          rolls,
          dice,
          sum: counts.reduce((a, c, i) => a + c * (i + 1), 0),
          high: raw.high === null || raw.high === undefined ? null : Number(raw.high) || null,
          low: raw.low === null || raw.low === undefined ? null : Number(raw.low) || null,
        };
      }
    }
    if (Array.isArray(data.history)) {
      s.history = data.history
        .filter((e) => e && Array.isArray(e.values) && e.values.length)
        .slice(0, s.maxHistory)
        .map((e) => {
          const values = e.values.map((v) => Number(v) || 1);
          const modifier = Number.isFinite(Number(e.modifier)) ? Math.trunc(Number(e.modifier)) : 0;
          const stored = Number(e.total);
          return {
            faces: Number(e.faces) || 6,
            values,
            modifier,
            total: Number.isFinite(stored) ? stored : values.reduce((a, v) => a + v, 0) + modifier,
          };
        });
    }
    return s;
  }
}

/** loadStats(storage) → DiceStats, empty when storage is missing or corrupt. */
export function loadStats(storage, key = STATS_STORAGE_KEY) {
  try {
    const raw = storage && storage.getItem(key);
    return raw ? DiceStats.fromJSON(JSON.parse(raw)) : new DiceStats();
  } catch {
    return new DiceStats();
  }
}

/** saveStats(storage, stats) → true when persisted (never throws). */
export function saveStats(storage, stats, key = STATS_STORAGE_KEY) {
  try {
    if (!storage) return false;
    storage.setItem(key, JSON.stringify(stats.toJSON()));
    return true;
  } catch {
    return false;
  }
}
