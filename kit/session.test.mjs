import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Session } from './session.js';
import { EmberDuel } from './ember-duel.js';
import { viewForSeat, zoneMove } from './zones.js';

/** Tiny rules fixture: every action advances a counter and consumes one RNG
 *  draw, so replay correctness covers both state and the rng position. */
const Counter = {
  name: 'counter',
  initial: ({ game }) => ({ n: 0, noise: game.random() }),
  apply: (action, state, { game }) => ({ n: state.n + 1, noise: game.random(), last: action.v }),
};

test('bot vs bot reaches a winner', () => {
  const s = new Session({ name: 'ember', rules: EmberDuel, seed: 'duel-42' });
  s.runBots();
  assert.ok(s.over, 'session marked over');
  assert.ok(s.state.matchWinner === 0 || s.state.matchWinner === 1);
  const d = s.state.zones.discard.items.length;
  assert.ok(d >= 4 && d <= 8 && d % 2 === 0, 'discards are whole tricks'); // burns extend the match
  assert.deepEqual(s.state.zones.table.items, [null, null]);
});

test('hidden information: viewForSeat masks the other hand and the deck', () => {
  const s = new Session({ rules: EmberDuel, seed: 'hidden' });
  const v = viewForSeat(s.state.zones, 0);
  assert.equal(v['hand-0'].items.length, 4);
  assert.ok(v['hand-0'].items.every((c) => c != null));
  assert.ok(v['hand-1'].items.every((c) => c === null)); // counts survive, contents don't
  assert.ok(v.deck.items.every((c) => c === null));
  assert.equal(v.discard.items.length, 0);
});

test('zoneMove enforces membership', () => {
  const s = new Session({ rules: EmberDuel, seed: 'cheat2' });
  assert.throws(() => zoneMove(s.state.zones, 'hand-0', 'table', 42), /not in/);
});

test('determinism: same seed ⇒ same match, twice', () => {
  const a = new Session({ rules: EmberDuel, seed: 'mirror' }).runBots();
  const b = new Session({ rules: EmberDuel, seed: 'mirror' }).runBots();
  assert.deepEqual(a.state, b.state);
  assert.equal(a.journal.length, b.journal.length);
});

test('replay: journal + seed reproduces the final state exactly', () => {
  const original = new Session({ rules: EmberDuel, seed: 'watch-me' }).runBots();
  const record = original.serialize();
  const replayed = Session.replay(record, EmberDuel);
  assert.deepEqual(replayed.state, original.state);
  assert.equal(replayed.over, true);
  assert.equal(replayed.journal.length, original.journal.length);
});

test('different seeds diverge', () => {
  const a = new Session({ rules: EmberDuel, seed: 'one' }).runBots().journal.map((j) => j.action.card).join();
  const b = new Session({ rules: EmberDuel, seed: 'two' }).runBots().journal.map((j) => j.action.card).join();
  assert.notEqual(a, b);
});

test('illegal actions throw and leave no journal trace', () => {
  const s = new Session({ rules: EmberDuel, seat: 0, seed: 'cheat' });
  const before = s.journal.length;
  assert.throws(() => s.act({ type: 'play', card: 99 }), /not in hand/);
  assert.equal(s.journal.length, before);
  assert.throws(() => s.act({ type: 'launch-missiles' }), /unknown action/);
  assert.equal(s.journal.length, before);
});

test('serialize round-trips through JSON', () => {
  const s = new Session({ rules: EmberDuel, seed: 'json' }).runBots();
  const wire = JSON.parse(JSON.stringify(s.serialize()));
  const r = Session.replay(wire, EmberDuel);
  assert.deepEqual(r.state, s.state);
});

test('stateAt: checkpointed scrubbing matches a full replay (state and rng)', () => {
  const s = new Session({ name: 'counter', rules: Counter, seed: 'scrub' });
  for (let i = 0; i < 60; i++) s.act({ v: i });
  assert.ok(s._checkpoints.has(0) && s._checkpoints.has(25) && s._checkpoints.has(50), 'checkpoints every 25 actions');

  for (const n of [0, 1, 24, 25, 26, 49, 50, 60, 999]) {
    const at = s.stateAt(n);
    const full = Session.replay(
      { name: 'counter', seed: 'scrub', players: s.players, journal: s.journal.slice(0, Math.min(n, 60)) },
      Counter,
    );
    assert.deepEqual(at.state, full.state, `state at ${n}`);
    assert.deepEqual(at.game.toJSON(), full.game.toJSON(), `rng position at ${n}`);
  }
});

test('stateAt: a resumed session continues identically to the original', () => {
  const s = new Session({ name: 'counter', rules: Counter, seed: 'continue' });
  for (let i = 0; i < 40; i++) s.act({ v: i });
  const resumed = s.stateAt(30); // resumes from the checkpoint at 25, replays 5
  const full = Session.replay({ name: 'counter', seed: 'continue', players: s.players, journal: s.journal.slice(0, 30) }, Counter);

  resumed.act({ v: 'x' });
  full.act({ v: 'x' });
  assert.deepEqual(resumed.state, full.state);
  assert.equal(resumed.game.randomCalls, full.game.randomCalls);
});

test('stateAt: unseeded sessions cannot time-travel', () => {
  assert.throws(() => new Session({ rules: Counter }).stateAt(0), /seeded/);
});

test('checkpoints are a cache, never part of the match record', () => {
  const s = new Session({ name: 'counter', rules: Counter, seed: 'record' });
  for (let i = 0; i < 30; i++) s.act({ v: i });
  assert.deepEqual(Object.keys(s.serialize()).sort(), ['journal', 'name', 'players', 'rules', 'schemaVersion', 'seed']);
});
