/**
 * dice-notation.test.mjs — the "2d6+1d20-1" parser/formatter used by the roller.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDiceNotation, parseDiceNotation } from './dice-notation.js';

test('parse: single group, implicit count and constant', () => {
  assert.deepEqual(parseDiceNotation('2d6+5'), {
    groups: [{ faces: 6, count: 2 }], constant: 5, dice: 2, error: false,
  });
  const d20 = parseDiceNotation('d20');
  assert.deepEqual(d20.groups, [{ faces: 20, count: 1 }]);
  assert.equal(d20.constant, 0);
  assert.equal(d20.dice, 1);
});

test('parse: mixed groups, negatives, spaces and case', () => {
  const p = parseDiceNotation(' 1D20 + 2d6 - 1 ');
  assert.equal(p.error, false);
  assert.deepEqual(p.groups, [{ faces: 20, count: 1 }, { faces: 6, count: 2 }]);
  assert.equal(p.constant, -1);
  assert.equal(p.dice, 3);
});

test('parse: same faces merge into one group', () => {
  const p = parseDiceNotation('1d6+2d6');
  assert.deepEqual(p.groups, [{ faces: 6, count: 3 }]);
  assert.equal(p.dice, 3);
});

test('parse: a bare constant is valid (a pure modifier)', () => {
  const p = parseDiceNotation('+3');
  assert.equal(p.error, false);
  assert.deepEqual(p.groups, []);
  assert.equal(p.constant, 3);
});

test('parse: rejects malformed notation', () => {
  for (const bad of ['', 'abc', '2d6+', '2d6d8', '0d6', '2d1', 'd', '2x6', '-2d6', '1d6++2']) {
    assert.equal(parseDiceNotation(bad).error, true, bad);
  }
});

test('format: round-trips groups and constant', () => {
  assert.equal(formatDiceNotation([{ faces: 6, count: 2 }, { faces: 20, count: 1 }], 3), '2d6 + d20 + 3');
  assert.equal(formatDiceNotation([{ faces: 6, count: 1 }], -2), 'd6 - 2');
  assert.equal(formatDiceNotation([], 4), ' + 4');
  const p = parseDiceNotation(formatDiceNotation([{ faces: 8, count: 2 }], -1));
  assert.deepEqual(p.groups, [{ faces: 8, count: 2 }]);
  assert.equal(p.constant, -1);
});
