import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Game } from './engine.js';

test('seeded game replays identical roll sequences', () => {
  const g1 = new Game({ seed: 'rematch-42' });
  const g2 = new Game({ seed: 'rematch-42' });
  const rolls1 = Array.from({ length: 30 }, () => g1.roll(20));
  const rolls2 = Array.from({ length: 30 }, () => g2.roll(20));
  assert.deepEqual(rolls1, rolls2);
  assert.ok(rolls1.every((v) => v >= 1 && v <= 20));
});

test('rolls are recorded in the log with player attribution', () => {
  const g = new Game({ seed: 1, players: ['Alice', 'Bob'] });
  g.roll(6);
  assert.deepEqual(g.log.map((e) => e.type), ['init', 'roll']);
  assert.equal(g.log[1].player, 'Alice');
  assert.equal(g.log[1].faces, 6);
});

test('turns cycle through players and state advances', () => {
  const g = new Game({ players: ['A', 'B', 'C'] });
  assert.equal(g.currentPlayer, 'A');
  g.endTurn(); g.endTurn();
  assert.equal(g.currentPlayer, 'C');
  assert.equal(g.state.turn, 2);
  g.endTurn();
  assert.equal(g.currentPlayer, 'A');
});

test('dispatch patches, notifies, and does not mutate prior state', () => {
  const g = new Game({ state: { gold: 10 } });
  const seen = [];
  const un = g.subscribe((s, prev) => seen.push([prev.gold, s.gold]));
  const before = g.state;
  g.dispatch({ gold: 12 });
  g.dispatch((s) => { s.gold += 1; });
  assert.equal(before.gold, 10); // snapshot untouched
  assert.equal(g.state.gold, 13);
  assert.deepEqual(seen, [[10, 12], [12, 13]]);
  un();
  g.dispatch({ gold: 99 });
  assert.equal(seen.length, 2);
});

test('subscriber errors do not break the game', () => {
  const g = new Game();
  g.subscribe(() => { throw new Error('boom'); });
  let ok = false;
  g.subscribe(() => { ok = true; });
  g.dispatch({ x: 1 });
  assert.ok(ok);
  assert.equal(g.state.x, 1);
});
