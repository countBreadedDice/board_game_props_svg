import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Deck } from './deck.js';
import { Bag } from './bag.js';
import { makeRng } from './rng.js';
import { Game } from './engine.js';

test('deck: draw order follows a seeded shuffle and empties', () => {
  const d = new Deck(Array.from({ length: 10 }, (_, i) => ({ id: i })));
  d.shuffleRng(makeRng('cut'));
  const drawn = Array.from({ length: 10 }, () => d.draw().id);
  assert.deepEqual([...drawn].sort((a, b) => a - b), Array.from({ length: 10 }, (_, i) => i));
  assert.equal(d.draw(makeRng('x')), null);
});

test('deck: burning reshuffles discards when stack runs out', () => {
  const d = new Deck([{ id: 'a' }, { id: 'b' }]);
  const first = d.draw(makeRng(1));
  d.burn(first);
  assert.equal(d.size, 1);
  d.draw(makeRng(1));
  const afterReshuffle = d.draw(makeRng('second'));
  assert.equal(afterReshuffle.id, first.id); // only the discard remained
});

test('deck: round-trips through JSON', () => {
  const d = new Deck([{ id: 1 }, { id: 2 }, { id: 3 }]);
  d.shuffleRng(makeRng('x')); d.draw(makeRng(2));
  const r = Deck.fromJSON(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(r.stack, d.stack);
  assert.deepEqual(r.discard, d.discard);
});

test('bag: weighted counts drain without putBack', () => {
  const bag = new Bag([{ label: 'gold', weight: 3 }, { label: 'stone', weight: 1 }]);
  const rng = makeRng('shake');
  const got = [];
  for (let i = 0; i < 4; i++) got.push(bag.draw(rng).label);
  assert.equal(got.filter((g) => g === 'gold').length, 3);
  assert.equal(bag.size, 0);
  assert.equal(bag.draw(rng), null);
  bag.reset();
  assert.equal(bag.size, 4);
});

test('bag: putBack keeps the population; deterministic under seed', () => {
  const seq = (seed) => {
    const b = new Bag([{ label: 'a', weight: 2 }, { label: 'b' }]);
    const r = makeRng(seed);
    return Array.from({ length: 12 }, () => b.draw(r, { putBack: true }).label).join('');
  };
  assert.equal(seq('same'), seq('same'));
  assert.ok(seq('same').includes('a') && seq('same').includes('b'));
});

test('game snapshot: a restored seeded game continues identically', () => {
  const g = new Game({ seed: 'resume-7' });
  for (let i = 0; i < 4; i++) g.roll(6);
  const snap = JSON.parse(JSON.stringify(g));
  const next1 = g.roll(6);            // original continues…
  const next2 = g.roll(20);
  const restored = Game.fromJSON(snap); // …and so does the restored twin, from rng position
  assert.equal(restored.randomCalls, snap.calls);
  assert.equal(restored.roll(6), next1);
  assert.equal(restored.roll(20), next2);
  assert.deepEqual(restored.players, g.players);
});

test('game snapshot: unseeded games refuse serialization (no fair-die cheating)', () => {
  const g = new Game();
  const snap = g.toJSON();
  assert.throws(() => Game.fromJSON(snap), /seeded/);
});
