/**
 * rules-test.js — behavioral test harness for any ruleset, in Node or the
 * browser (no node:assert, no DOM). Runs seeded bot matches and checks the
 * properties the Session kernel promises:
 *
 *   runRulesetTests(rules, opts)  → { ok, rules, results, stats }
 *   assertRuleset(rules, opts)    → throws with the failed checks (node:test)
 *   formatRulesetReport(report)   → plain-text summary for a console or UI
 *
 * A ruleset needs rules.bot to be simulated; maxSteps proves termination.
 */
import { Session } from './session.js';
import { defineRules } from './ruleset.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Play one seeded match to completion; enforces termination + journal shape. */
function playMatch(rules, seed, players, maxSteps) {
  if (!rules.bot) throw new Error('rules.bot is required to simulate matches');
  const s = new Session({ rules, seed, players });
  let steps = 0;
  while (!s.over && steps < maxSteps) {
    if (!s.botTick()) break;
    steps++;
  }
  if (!s.over) {
    throw new Error(s.journal.length < maxSteps
      ? 'bot returned no action before the match ended'
      : `match did not end within ${maxSteps} steps`);
  }
  s.journal.forEach((e, i) => {
    if (e.seq !== i) throw new Error(`journal entry ${i} has seq ${e.seq}`);
    if (!Number.isInteger(e.seat) || e.seat < 0 || e.seat >= s.players.length) throw new Error(`journal entry ${i} has bad seat ${e.seat}`);
    if (!e.action || typeof e.action.type !== 'string') throw new Error(`journal entry ${i} has no action.type`);
  });
  return { session: s, steps, winner: rules.winner ? rules.winner(s.state) : null };
}

/**
 * @param {object} rules  a defineRules() object
 * @param {object} [opts]
 * @param {string[]} [opts.seeds]       one match per seed (default 3)
 * @param {string[]} [opts.players]     seat names (default Red, Blue)
 * @param {number} [opts.maxSteps]      termination bound per match (default 200)
 * @param {boolean} [opts.unknownAction] test unknown actions are rejected (default true)
 * @param {Array<{id: string, fn: Function}>} [opts.extraChecks]  custom assertions;
 *        fn({ rules, matches, opts }) throws on failure
 */
export function runRulesetTests(rules, opts = {}) {
  const {
    seeds = ['rules-1', 'rules-2', 'rules-3'],
    players = ['Red', 'Blue'],
    maxSteps = 200,
    unknownAction = true,
    extraChecks = [],
  } = opts;

  const results = [];
  const check = (id, fn) => {
    try { results.push({ id, ok: true, detail: String(fn() ?? '') }); }
    catch (e) { results.push({ id, ok: false, detail: e.message }); }
  };
  const matches = [];

  check('rules shape', () => { defineRules(rules); return 'name, initial, apply present'; });

  for (const seed of seeds) {
    check(`match: ${seed}`, () => {
      const m = playMatch(rules, seed, players, maxSteps);
      matches.push({ seed, ...m });
      return `${m.steps} actions · winner ${m.winner ?? 'none'}`;
    });
    check(`determinism: ${seed}`, () => {
      const a = playMatch(rules, seed, players, maxSteps);
      const b = playMatch(rules, seed, players, maxSteps);
      if (!same(a.session.state, b.session.state) || !same(a.session.journal, b.session.journal)) {
        throw new Error('same seed produced a different state or journal');
      }
      return 'two runs identical';
    });
    check(`replay: ${seed}`, () => {
      const m = matches.find((x) => x.seed === seed);
      if (!m) throw new Error('match did not run');
      const replayed = Session.replay(m.session.serialize(), rules);
      if (!same(replayed.snapshot(), m.session.snapshot())) throw new Error('replayed state differs');
      if (!same(replayed.journal, m.session.journal)) throw new Error('replayed journal differs');
      return `${m.session.journal.length} actions reproduced`;
    });
  }

  if (unknownAction) {
    check('rejects unknown actions before journaling', () => {
      const s = new Session({ rules, seed: 'unknown-action', players });
      const before = s.journal.length;
      let threw = false;
      try { s.act({ type: '__rules_test_unknown__' }); } catch { threw = true; }
      if (!threw) throw new Error('unknown action was accepted');
      if (s.journal.length !== before) throw new Error('illegal action reached the journal');
      return 'threw with an intact journal';
    });
  }

  for (const extra of extraChecks) {
    check(extra.id, () => extra.fn({ rules, matches, opts }));
  }

  const winners = {};
  let totalSteps = 0;
  for (const m of matches) {
    const key = m.winner == null ? 'none' : (players[m.winner] ?? String(m.winner));
    winners[key] = (winners[key] || 0) + 1;
    totalSteps += m.steps;
  }
  const stats = {
    matches: matches.length,
    winners,
    avgSteps: matches.length ? Math.round((totalSteps / matches.length) * 10) / 10 : 0,
  };
  return { ok: results.every((r) => r.ok), rules: rules && rules.name, results, stats };
}

/** node:test-friendly: throws a readable error when any check fails. */
export function assertRuleset(rules, opts) {
  const report = runRulesetTests(rules, opts);
  if (!report.ok) {
    const failed = report.results.filter((r) => !r.ok);
    throw new Error(
      `ruleset "${report.rules}": ${failed.length} check(s) failed\n` +
      failed.map((f) => `  ✗ ${f.id}: ${f.detail}`).join('\n'),
    );
  }
  return report;
}

/** Plain-text summary (no colors, works in a terminal or a <pre>). */
export function formatRulesetReport(report) {
  const passed = report.results.filter((r) => r.ok).length;
  const lines = [
    `ruleset "${report.rules}" — ${report.ok ? 'PASS' : 'FAIL'} (${passed}/${report.results.length})`,
  ];
  for (const r of report.results) lines.push(`${r.ok ? '✓' : '✗'} ${r.id}${r.detail ? ': ' + r.detail : ''}`);
  if (report.stats) {
    const wins = Object.entries(report.stats.winners).map(([k, v]) => `${k} ${v}`).join(', ') || 'none';
    lines.push(`matches: ${report.stats.matches} · avg ${report.stats.avgSteps} actions · winners: ${wins}`);
  }
  return lines.join('\n');
}
