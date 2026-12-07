import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Session } from './session.js';
import { EmberDuel } from './ember-duel.js';

test('bot vs bot reaches a winner', () => {
  const s = new Session({ name: 'ember', rules: EmberDuel, seed: 'duel-42' });
  s.runBots();
  assert.ok(s.over, 'session marked over');
  assert.ok(s.state.matchWinner === 0 || s.state.matchWinner === 1);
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
