/**
 * dice-physics.test.mjs — the tray simulation behind the dice roller:
 * containment, separation, decay to sleep, determinism and bounds math.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PHYS_DEFAULTS, createBody, isSettled, launchBody, stepBodies, trayBounds,
} from './dice-physics.js';

const BOUNDS = trayBounds(300, 200, 10);
const DT = 1 / 120;

const run = (bodies, seconds) => {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) stepBodies(bodies, BOUNDS, DT);
  return bodies;
};

test('trayBounds: inner rectangle with padding, clamped to positive size', () => {
  assert.deepEqual(trayBounds(300, 200, 10), { x: 10, y: 10, w: 280, h: 180 });
  const tiny = trayBounds(8, 8, 10);
  assert.equal(tiny.w, 1);
  assert.equal(tiny.h, 1);
});

test('walls contain a fast body and it bounces inward', () => {
  const b = createBody({ x: 150, y: 100, r: 12, vx: -4000, vy: 3000 });
  for (let i = 0; i < 240; i++) stepBodies([b], BOUNDS, DT);
  assert.ok(b.x >= BOUNDS.x + b.r - 1e-6, `x ${b.x}`);
  assert.ok(b.x <= BOUNDS.x + BOUNDS.w - b.r + 1e-6, `x ${b.x}`);
  assert.ok(b.y >= BOUNDS.y + b.r - 1e-6, `y ${b.y}`);
  assert.ok(b.y <= BOUNDS.y + BOUNDS.h - b.r + 1e-6, `y ${b.y}`);
});

test('overlapping dice separate after one step', () => {
  const a = createBody({ x: 100, y: 100, r: 20 });
  const b = createBody({ x: 108, y: 100, r: 20 });
  stepBodies([a, b], BOUNDS, DT);
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  assert.ok(dist >= a.r + b.r - 1e-6, `distance ${dist}`);
});

test('heavier dice move less when shoved together', () => {
  const heavy = createBody({ x: 100, y: 100, r: 20, mass: 400 });
  const light = createBody({ x: 120, y: 100, r: 10, mass: 25 });
  stepBodies([heavy, light], BOUNDS, DT);
  const heavyMoved = Math.abs(heavy.x - 100);
  const lightMoved = Math.abs(light.x - 120);
  assert.ok(heavyMoved < lightMoved, `${heavyMoved} < ${lightMoved}`);
});

test('a thrown die loses energy and sleeps', () => {
  const b = launchBody(createBody({ x: 150, y: 100, r: 12 }), 900, -700, 14);
  run([b], 6);
  assert.equal(b.asleep, true);
  assert.equal(b.vx, 0);
  assert.equal(b.vy, 0);
  assert.equal(b.spin, 0);
  assert.equal(isSettled([b]), true);
  assert.equal(isSettled([createBody()]), false, 'an unthrown die is not settled');
});

test('a whole throw settles without NaN', () => {
  const bodies = [];
  for (let i = 0; i < 10; i++) {
    bodies.push(launchBody(createBody({ x: 60 + i * 18, y: 120, r: 12 + (i % 3) }),
      (i - 5) * 160, -500 - i * 40, (i - 5) * 3));
  }
  run(bodies, 8);
  assert.equal(isSettled(bodies), true);
  for (const b of bodies) {
    for (const k of ['x', 'y', 'angle', 'vx', 'vy', 'spin']) assert.ok(Number.isFinite(b[k]), `${k} is finite`);
  }
});

test('the simulation is deterministic for identical input', () => {
  const make = () => [0, 1, 2].map((i) => launchBody(createBody({ x: 80 + i * 30, y: 100, r: 15 }), 300 - i * 120, -450, i - 1));
  const a = run(make(), 1.5);
  const b = run(make(), 1.5);
  assert.deepEqual(a.map((x) => [x.x, x.y, x.angle]), b.map((x) => [x.x, x.y, x.angle]));
});

test('defaults are sane', () => {
  assert.ok(PHYS_DEFAULTS.restitution > 0 && PHYS_DEFAULTS.restitution < 1);
  assert.ok(PHYS_DEFAULTS.sleepTime > 0);
  assert.ok(PHYS_DEFAULTS.maxSpeed > 0);
});
