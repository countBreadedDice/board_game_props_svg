import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  hexDistance, hexAdd, hexNeighbors, hexRange, hexToPixel, pixelToHex,
  hexEq, hexPath, resolveMovement, MOVEMENTS,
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

test('hexPath: open terrain cost equals distance', () => {
  const r = hexPath({ q: 0, r: 0 }, { q: 3, r: -1 }, {});
  assert.ok(r);
  assert.equal(r.cost, hexDistance({ q: 0, r: 0 }, { q: 3, r: -1 })); // 3
  assert.equal(r.path.length, 4);
});

test('hexPath: hazards cost extra, detour beats them', () => {
  // (1,0) is on the direct 2-step route but priced at 9; the 3-step detour costs 3
  const ctx = { costOf: (c) => (c.q === 1 && c.r === 0 ? 9 : 1) };
  const r = hexPath({ q: 0, r: 0 }, { q: 2, r: 0 }, ctx);
  assert.equal(r.cost, 3);
  assert.ok(!r.path.some((c) => c.q === 1 && c.r === 0));
});

test('hexPath: maxCost prunes, isBlocked walls off', () => {
  assert.equal(hexPath({ q: 0, r: 0 }, { q: 4, r: 0 }, { maxCost: 3 }), null);
  const ring = (c) => Math.abs(c.q) + Math.abs(c.r) + Math.abs(c.q + c.r) === 2; // ring of distance 2 blocks entry
  assert.equal(hexPath({ q: 0, r: 0 }, { q: 3, r: 0 }, { isBlocked: ring, maxCost: 20 }), null);
});

test('walk policy uses ctx cost/blocked', () => {
  const mv = resolveMovement('walk3');
  const ctx = { costOf: () => 1, isBlocked: () => false };
  assert.ok(mv({ q: 0, r: 0 }, { q: 3, r: 0 }, ctx));
  assert.ok(!mv({ q: 0, r: 0 }, { q: 4, r: 0 }, ctx));
  const heavy = { costOf: () => 2 };
  assert.ok(!mv({ q: 0, r: 0 }, { q: 2, r: 0 }, heavy)); // 2 cells × cost2 = 4 > 3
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
