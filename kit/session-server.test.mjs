import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

/**
 * Spawns the server and returns { rpc, dispose }. ALL tests must run through
 * withServer() — a child left alive keeps node --test's event loop open
 * forever (lesson learned the hard way: failing assertions hanging the suite).
 */
function withServer(t) {
  const p = spawn(process.execPath, ['kit/session-server.mjs'], { stdio: ['pipe', 'pipe', 'inherit'] });
  const rl = createInterface({ input: p.stdout });
  const waiters = new Map();
  rl.on('line', (line) => {
    try {
      const msg = JSON.parse(line);
      const w = waiters.get(msg.id);
      if (w) { waiters.delete(msg.id); w(msg); }
    } catch { /* ignore non-JSON lines */ }
  });
  let seq = 0;
  const rpc = (req) => new Promise((res) => { const id = ++seq; waiters.set(id, res); p.stdin.write(JSON.stringify({ ...req, id }) + '\n'); });
  // belt AND suspenders: always terminate the child, even on assertion failure
  t.after(() => { try { p.stdin.end(); p.kill(); } catch { /* already gone */ } });
  return rpc;
}

test('session-server: full match over stdio, then replay is identical', async (t) => {
  const rpc = withServer(t);
  const opened = await rpc({ cmd: 'new', rules: 'ember-duel', seed: 'kaiju-handshake' });
  assert.ok(opened.ok && opened.state.zones['hand-0'].items.length === 4);

  let last = opened;
  for (let i = 0; i < 8 && !last.over; i++) {
    const r = await rpc({ cmd: 'bot' });
    if (!r.ok) throw new Error(r.error);
    last = r;
  }
  assert.ok(last.over, 'match finished over stdio');
  const winner = last.winner;

  const rec = (await rpc({ cmd: 'record' })).record;
  const rep = await rpc({ cmd: 'replay', record: rec });
  assert.deepEqual(rep.state, last.state);
  assert.equal(rep.winner, winner);
});

test('session-server: view command masks hidden zones per seat', async (t) => {
  const rpc = withServer(t);
  await rpc({ cmd: 'new', rules: 'ember-duel', seed: 'masked' });
  const v0 = await rpc({ cmd: 'view', seat: 0 });
  assert.equal(v0.ok, true);
  assert.ok(v0.view['hand-0'].items.every((c) => c != null));
  assert.ok(v0.view['hand-1'].items.every((c) => c === null));
  assert.ok(v0.view.deck.items.every((c) => c === null));
});

test('session-server: illegal action is a clean error, state intact', async (t) => {
  const rpc = withServer(t);
  await rpc({ cmd: 'new', rules: 'ember-duel', seed: 'errs' });
  const bad = await rpc({ cmd: 'act', action: { type: 'play', card: 99 } });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /not in hand/);
  const after = await rpc({ cmd: 'state' });
  assert.equal(after.journal, 0, 'nothing journaled from the rejected act');
});

test('session-server: unknown rules/cmd reported safely', async (t) => {
  const rpc = withServer(t);
  const a = await rpc({ cmd: 'new', rules: 'poker-nights' });
  assert.equal(a.ok, false);
  await rpc({ cmd: 'new', rules: 'ember-duel', seed: 'x' });
  const b = await rpc({ cmd: 'explode' });
  assert.equal(b.ok, false);
});
