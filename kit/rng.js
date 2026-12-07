/**
 * rng.js — reproducible randomness for the kit (engine-safe by default).
 * Seeded = deterministic (sfc32 + cyrb128 hash); unseeded = platform crypto.
 */

export function hashSeed(str) {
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

export function sfc32(a, b, c, d) {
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
export function makeRng(seed) {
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

export function randInt(rng, n) {
  return Math.floor(rng() * n);
}

/** Fisher–Yates on a copy. */
export function shuffle(rng, arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
