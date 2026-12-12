/**
 * dice-stats.test.mjs — the roller's pure logic: roll values, per-die
 * statistics, bounded history, the χ² fairness verdict and persistence.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DICE_FACES, DiceStats, chiSquareCritical, loadStats, rollValues, saveStats,
} from './dice-stats.js';

/** A deterministic rng that walks a fixed list of [0,1) values. */
const seq = (values) => {
  let i = 0;
  return () => values[i++ % values.length];
};

test('rollValues: respects faces/count and is deterministic for a given rng', () => {
  assert.deepEqual(rollValues(6, 3, seq([0, 0.5, 0.999])), [1, 4, 6]);
  assert.deepEqual(rollValues(20, 2, seq([0.05, 0.95])), [2, 20]);
  assert.equal(rollValues(6, 4, seq([0.1])).length, 4, 'count is honored');
  for (const v of rollValues(100, 200)) assert.ok(v >= 1 && v <= 100);
  assert.equal(rollValues(1, 1, seq([0.999]))[0], 2, 'faces are clamped to ≥ 2');
  assert.deepEqual(DICE_FACES, [2, 3, 4, 6, 8, 10, 12, 20, 100]);
});

test('record: counts, totals, average and extremes are per die size', () => {
  const s = new DiceStats({ faces: 6 });
  s.record([3, 4]);
  s.record(6);
  const st = s.stats(6);
  assert.equal(st.rolls, 2);
  assert.equal(st.dice, 3);
  assert.equal(st.total, 13);
  assert.equal(st.average, 13 / 3);
  assert.equal(st.expected, 3.5);
  assert.equal(st.highest, 7);
  assert.equal(st.lowest, 6);
  assert.deepEqual(st.perFace.map((p) => p.count), [0, 0, 1, 1, 0, 1]);
  assert.ok(Math.abs(st.perFace[3].pct - 100 / 3) < 1e-9);

  s.record(20, 20);
  assert.equal(s.stats(20).dice, 1, 'd20 gets its own bucket');
  assert.equal(s.stats(6).dice, 3, 'd6 is untouched by a d20 roll');
});

test('record: clamps out-of-range values and ignores empty rolls', () => {
  const s = new DiceStats({ faces: 6 });
  s.record([0, 7, 2.7]);
  assert.deepEqual(s.stats(6).counts, [1, 1, 0, 0, 0, 1]);
  assert.equal(s.record([]), null);
  assert.equal(s.stats(6).dice, 3);
});

test('history: newest first and bounded by maxHistory', () => {
  const s = new DiceStats({ maxHistory: 3 });
  s.record([1]);
  s.record([2, 2]);
  s.record([3]);
  s.record([4]);
  assert.equal(s.history.length, 3);
  assert.deepEqual(s.history.map((e) => e.total), [4, 3, 4]);
  assert.deepEqual(s.history[1], { faces: 6, values: [3], modifier: 0, total: 3 });
});

test('fairness: insufficient data, then fair, then suspect', () => {
  const s = new DiceStats({ faces: 6 });
  assert.equal(s.fairness().verdict, 'insufficient');

  // exactly uniform d6 rolls: every face the same number of times
  for (let i = 1; i <= 6; i++) s.record(new Array(5).fill(i));
  const fair = s.fairness(6);
  assert.equal(fair.verdict, 'fair');
  assert.equal(fair.chi2, 0);
  assert.equal(fair.n, 30);

  // a loaded die: always 1
  const loaded = new DiceStats({ faces: 6 });
  for (let i = 0; i < 30; i++) loaded.record(1);
  const bad = loaded.fairness(6);
  assert.equal(bad.verdict, 'suspect');
  assert.ok(bad.chi2 > bad.critical);
});

test('modifier: shifts the total and extremes, never the face counts', () => {
  const s = new DiceStats({ faces: 20 });
  s.record(10, 20, 5);
  s.record(10, 20, -3);
  s.record(10, 20);
  const st = s.stats(20);
  assert.equal(st.highest, 15);
  assert.equal(st.lowest, 7);
  assert.equal(st.counts[9], 3, 'the face count is untouched by modifiers');
  assert.equal(st.average, 10, 'average stays per die, not per modified total');
  assert.deepEqual(s.history.map((e) => e.total), [10, 7, 15]);
  assert.deepEqual(s.history.map((e) => e.modifier), [0, -3, 5]);
  assert.equal(s.fairness(20).n, 3, 'fairness counts dice, not modified totals');
  assert.equal(s.record([2], 6, 5000).modifier, 999, 'modifiers clamp to ±999');
  assert.equal(s.record([2], 6, 'x').modifier, 0, 'non-numeric modifiers are ignored');
});

test('persistence: history keeps modifiers and tolerates old entries', () => {
  const legacy = DiceStats.fromJSON({
    history: [{ faces: 6, values: [4], total: 4 }, { faces: 6, values: [2], modifier: -1, total: 1 }],
  });
  assert.equal(legacy.history[0].modifier, 0);
  assert.equal(legacy.history[0].total, 4);
  assert.equal(legacy.history[1].modifier, -1);
  assert.equal(legacy.history[1].total, 1);
});

test('chiSquareCritical: matches the published 95% table at common df', () => {
  const table = { 1: 3.841, 2: 5.991, 5: 11.070, 9: 16.919, 19: 30.144 };
  for (const [df, want] of Object.entries(table)) {
    const got = chiSquareCritical(Number(df));
    assert.ok(Math.abs(got - want) / want < 0.05, `df ${df}: ${got.toFixed(2)} vs ${want}`);
  }
  assert.equal(chiSquareCritical(0), 0);
});

test('persistence: JSON round-trips and corrupt data degrades to empty', () => {
  const s = new DiceStats({ faces: 8 });
  s.record([8, 1]);
  const copy = DiceStats.fromJSON(JSON.parse(JSON.stringify(s.toJSON())));
  assert.deepEqual(copy.stats(8), s.stats(8));
  assert.deepEqual(copy.history, s.history);

  const empty = DiceStats.fromJSON(null);
  assert.equal(empty.stats(6).dice, 0);
  const junk = DiceStats.fromJSON({ byFaces: { 6: { counts: 'nope' } }, history: 'nope' });
  assert.equal(junk.stats(6).dice, 0);

  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  assert.equal(saveStats(storage, s), true);
  assert.deepEqual(loadStats(storage).stats(8), s.stats(8));
  store.set('bgp-dice-stats-v1', '{not json');
  assert.equal(loadStats(storage).stats(6).dice, 0);
  assert.equal(saveStats(null, s), false);
});
