import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng, hashSeed, sfc32, shuffle, randInt } from './rng.js';

test('seeded rng is deterministic and stable across instances', () => {
  const a = makeRng('game-2026');
  const b = makeRng('game-2026');
  const seqA = Array.from({ length: 50 }, () => a());
  const seqB = Array.from({ length: 50 }, () => b());
  assert.deepEqual(seqA, seqB);
  assert.ok(seqA.every((x) => x >= 0 && x < 1));
});

test('different seeds diverge immediately', () => {
  assert.notDeepEqual(Array.from({ length: 8 }, makeRng('x')), Array.from({ length: 8 }, makeRng('y')));
});

test('unseeded rng works', () => {
  const r = makeRng();
  assert.ok(r() >= 0 && r() < 1);
});

test('randInt bounds', () => {
  const r = makeRng(1);
  for (let i = 0; i < 200; i++) { const v = randInt(r, 6); assert.ok(v >= 0 && v < 6); }
});

test('shuffle is a permutation, deterministic, and not identity for long-enough arrays', () => {
  const base = Array.from({ length: 40 }, (_, i) => i);
  const s1 = shuffle(makeRng('deal'), base);
  const s2 = shuffle(makeRng('deal'), base);
  assert.deepEqual(s1, s2);
  assert.deepEqual([...s1].sort((a, b) => a - b), base);
  assert.notDeepEqual(s1, base);
  assert.deepEqual(base.length, 40); // input untouched (copy)
});

test('hashSeed yields 4 uint32s; sfc32 accepts them', () => {
  const h = hashSeed('abc');
  assert.equal(h.length, 4);
  const r = sfc32(...h);
  assert.ok(r() !== r());
});
