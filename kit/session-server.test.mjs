import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';

function client() {
  const p = spawn(process.execPath, ['kit/session-server.mjs'], { stdio: ['pipe', 'pipe', 'inherit'] });
  const rl = createInterface({ input: p.stdout });
  const waiters = new Map();
  rl.on('line', (line) => {
    const msg = JSON.parse(line);
    const w = waiters.get(msg.id);
    if (w) { waiters.delete(msg.id); w(msg); }
  });
  let seq = 0;
  const send = (req) => new Promise((res) => { const id = ++seq; waiters.set(id, res); p.stdin.write(JSON.stringify({ ...req, id }) + '\n'); });
  send.close = () => { p.stdin.end(); p.kill(); };
  return send;
}

test('session-server: full match over stdio, then replay is identical', async () => {
  const rpc = client();
  const opened = await rpc({ cmd: 'new', rules: 'ember-duel', seed: 'kaiju-handshake' });
  assert.ok(opened.ok && opened.state.hands[0].length === 4);

  const played = [];
  for (let i = 0; i < 8 && !opened.over; i++) {
    const r = await rpc({ cmd: 'bot' });
    if (!r.ok) throw new Error(r.error);
    played.push(r);
    if (r.over) break;
  }
  const done = played[played.length - 1];
  assert.ok(done.over, 'match finished over stdio');
  const winner = done.winner;

  const rec = (await rpc({ cmd: 'record' })).record;
  const rep = await rpc({ cmd: 'replay', record: rec });
  assert.deepEqual(rep.state, done.state);
  assert.equal(rep.winner, winner);
  rpc.close();
});

test('session-server: illegal action is a clean error, state intact', async () => {
  const rpc = client();
  await rpc({ cmd: 'new', rules: 'ember-duel', seed: 'errs' });
  const bad = await rpc({ cmd: 'act', action: { type: 'play', card: 99 } });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /not in hand/);
  const after = await rpc({ cmd: 'state' });
  assert.equal(after.journal, 0, 'nothing journaled from the rejected act');
  rpc.close();
});

test('session-server: unknown rules/cmd reported safely', async () => {
  const rpc = client();
  const a = await rpc({ cmd: 'new', rules: 'poker-nights' });
  assert.equal(a.ok, false);
  await rpc({ cmd: 'new', rules: 'ember-duel', seed: 'x' });
  const b = await rpc({ cmd: 'explode' });
  assert.equal(b.ok, false);
  rpc.close();
});
