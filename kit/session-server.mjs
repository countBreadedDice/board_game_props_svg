#!/usr/bin/env node
/**
 * session-server.mjs — authoritative game service over JSONL stdio.
 *
 * This is the bridge a native front-end (Kaiju/Go, Unity, a mobile app, or a
 * plain browser) talks to: it spawns this process and speaks one JSON object
 * per line. The Session kernel owns all rules, randomness and journaling;
 * the client only renders and sends intents.
 *
 * Protocol (request → response, `id` echoed):
 *   {"id":1,"cmd":"new","rules":"ember-duel","seed":"abc","players":["A","B"]}
 *   {"id":2,"cmd":"act","action":{"type":"play","card":8}}
 *   {"id":3,"cmd":"bot"}                      // let the current seat's bot act
 *   {"id":4,"cmd":"run"}                      // drive bots to completion
 *   {"id":5,"cmd":"record"}                   // full replayable match record
 *   {"id":6,"cmd":"replay","record":{...}}    // rehydrate: identical state
 *   {"id":7,"cmd":"state"}
 * Responses: {"id":n,"ok":true,"state":...,"seat":...,"over":...,"winner":...}
 *            {"id":n,"ok":false,"error":"..."}   (illegal acts never corrupt state)
 */
import { createInterface } from 'node:readline';
import { Session } from './session.js';
import { EmberDuel } from './ember-duel.js';
import { viewForSeat } from './zones.js';

const RULES = { 'ember-duel': EmberDuel };
let session = null;

function snap() {
  return {
    ok: true,
    state: session.snapshot(),
    seat: session.game.state.current,
    over: session.over,
    winner: session.rules.winner ? session.rules.winner(session.state) : null,
    journal: session.journal.length,
  };
}

function handle(req) {
  switch (req.cmd) {
    case 'new': {
      const rules = RULES[req.rules];
      if (!rules) throw new Error('unknown rules: ' + req.rules);
      session = new Session({ rules, seed: req.seed, players: req.players });
      return snap();
    }
    case 'act': session.act(req.action); return snap();
    case 'bot': { const acted = session.botTick(); return { ok: true, acted, ...snap() }; }
    case 'run': session.runBots(); return snap();
    case 'record': return { ok: true, record: session.serialize() };
    case 'replay': {
      const rules = RULES[req.rules || req.record.name] || EmberDuel;
      session = Session.replay(req.record, rules);
      return snap();
    }
    case 'state': return snap();
    case 'view': {
      // zone-masked state for a seat: hidden info enforcement is server-side,
      // never renderer etiquette. seat must be a JSON number.
      if (!session.state.zones) throw new Error('game does not use zones');
      const seat = Number(req.seat);
      return { ok: true, view: viewForSeat(session.state.zones, seat), seat,
        over: session.over, winner: session.rules.winner ? session.rules.winner(session.state) : null };
    }
    default: throw new Error('unknown cmd: ' + req.cmd);
  }
}

/** Pure entry for embedding + tests; runs stdio loop only when executed directly. */
export function respond(req) {
  try {
    return { id: req.id, ...handle(req) };
  } catch (err) {
    return { id: req.id, ok: false, error: err.message };
  }
}

const main = process.argv[1] && process.argv[1].endsWith('session-server.mjs');
if (main) {
  const rl = createInterface({ input: process.stdin });
  rl.on('line', (line) => {
    let req;
    try { req = JSON.parse(line); } catch { process.stdout.write(JSON.stringify({ ok: false, error: 'bad json' }) + '\n'); return; }
    process.stdout.write(JSON.stringify(respond(req)) + '\n');
  });
}
