import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hexDistance, hexAdd, hexNeighbors, hexRange, hexToPixel, pixelToHex,
  hexEq, resolveMovement, MOVEMENTS,
} from './hex.js';

test('distance: neighbors are 1, self is 0, ring n is n', () => {
  const o = { q: 0, r: 0 };
  assert.equal(hexDistance(o, o), 0);
  for (const n of hexNeighbors(o)) assert.equal(hexDistance(o, n), 1);
  assert.equal(hexDistance(o, hexAdd(o, { q: 3, r: -1 })), 3);
});

test('hexRange(0) is self; range(1) is 7 cells; range(2) is 19', () => {
  assert.equal(hexRange({ q: 0, r: 0 }, 0).length, 1);
  assert.equal(hexRange({ q: 0, r: 0 }, 1).length, 7);
  assert.equal(hexRange({ q: 0, r: 0 }, 2).length, 19);
});

test('pixel round-trip for cell centers (flat-top layout)', () => {
  const R = 5;
  for (const h of hexRange({ q: 2, r: -1 }, 3)) {
    const p = hexToPixel(h, R);
    const back = pixelToHex(p.x, p.y, R);
    assert.ok(hexEq(back, h), `roundtrip failed for ${JSON.stringify(h)}`);
  }
});

test('movement policies', () => {
  const a = { q: 0, r: 0 }, adj = { q: 1, r: 0 }, far = { q: 4, r: 0 };
  assert.ok(resolveMovement('step1')(a, adj));
  assert.ok(!resolveMovement('step1')(a, far));
  assert.ok(resolveMovement('range2')(a, adj));
  assert.ok(!resolveMovement('range2')(a, far));
  assert.ok(resolveMovement('range3')(a, { q: 3, r: 0 }));
  assert.ok(!resolveMovement('range2')(a, a)); // no zero-move
  assert.ok(resolveMovement((f, t) => t.q === 9)(a, { q: 9, r: 0 }));
  assert.equal(resolveMovement(undefined), MOVEMENTS.step1);
});
