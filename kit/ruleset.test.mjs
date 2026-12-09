import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defineRules, defineGame, rulesChecklist, actionTable } from './ruleset.js';
import { runRulesetTests, assertRuleset, formatRulesetReport } from './rules-test.js';
import { EmberDuel } from './ember-duel.js';

const manifest = JSON.parse(readFileSync(new URL('../games/ember-duel/game.json', import.meta.url), 'utf8'));

test('defineRules validates the rules contract', () => {
  const rules = { name: 'x', initial: () => ({}), apply: () => ({}) };
  assert.equal(defineRules(rules), rules, 'returns the same object');
  assert.throws(() => defineRules(), /rules object required/);
  assert.throws(() => defineRules({ initial: () => ({}), apply: () => ({}) }), /"name"/);
  assert.throws(() => defineRules({ name: 'x', apply: () => ({}) }), /"initial"/);
  assert.throws(() => defineRules({ name: 'x', initial: () => ({}) }), /"apply"/);
  assert.throws(() => defineRules({ ...rules, bot: 'nope' }), /"bot"/);
  assert.throws(() => defineRules({ ...rules, seats: 0 }), /seats/);
});

test('defineGame pairs rules with their manifest and cross-validates', () => {
  const pkg = defineGame({ manifest, rules: EmberDuel });
  assert.equal(pkg.manifest.name, 'ember-duel');
  assert.equal(pkg.rules, EmberDuel);
  assert.throws(() => defineGame({ manifest, rules: { ...EmberDuel, name: 'other' } }), /does not match/);
  assert.throws(() => defineGame({ manifest, rules: { ...EmberDuel, seats: 3 } }), /outside manifest range/);
});

test('rulesChecklist passes the shipped Ember Duel package', () => {
  const list = rulesChecklist({ manifest, rules: EmberDuel });
  assert.deepEqual(list.filter((c) => !c.ok), [], 'all contract checks pass');
  assert.ok(list.some((c) => c.id.includes('zone topology')));
});

test('rulesChecklist catches a zone topology mismatch', () => {
  const rules = { ...EmberDuel, initial: () => ({ zones: { only: { items: [] } } }) };
  const list = rulesChecklist({ manifest, rules });
  const zones = list.find((c) => c.id.includes('zone topology'));
  assert.equal(zones.ok, false);
  assert.match(zones.detail, /≠ manifest/);
});

test('actionTable dispatches by type and rejects unknown actions', () => {
  const apply = actionTable({ add: (a, s) => ({ n: s.n + a.v }) });
  assert.deepEqual(apply({ type: 'add', v: 2 }, { n: 1 }), { n: 3 });
  assert.throws(() => apply({ type: 'nope' }, { n: 0 }), /unknown action/);
  assert.throws(() => actionTable({ bad: 1 }), /not a function/);
});

test('the harness passes the shipped Ember Duel ruleset', () => {
  const report = runRulesetTests(EmberDuel, { seeds: ['harness-a', 'harness-b'], maxSteps: 100 });
  assert.equal(report.ok, true, formatRulesetReport(report));
  assert.equal(report.stats.matches, 2);
  assert.match(formatRulesetReport(report), /PASS/);
});

test('the harness fails a non-deterministic ruleset', () => {
  const Nondet = defineRules({
    name: 'nondet',
    initial: () => ({ x: Math.random(), n: 0 }),
    apply: (a, s) => ({ ...s, n: s.n + 1 }),
    bot: () => ({ type: 'go' }),
    winner: (s) => (s.n >= 3 ? 0 : null),
  });
  const report = runRulesetTests(Nondet, { seeds: ['x'], maxSteps: 10 });
  assert.equal(report.ok, false);
  assert.ok(report.results.some((r) => r.id.startsWith('determinism') && !r.ok), 'determinism check fails');
  assert.ok(report.results.some((r) => r.id.startsWith('replay') && !r.ok), 'replay check fails too');
});

test('the harness enforces termination via maxSteps', () => {
  const Loop = defineRules({
    name: 'loop',
    initial: () => ({ n: 0 }),
    apply: (a, s) => ({ n: s.n + 1 }),
    bot: () => ({ type: 'go' }),
  });
  const report = runRulesetTests(Loop, { seeds: ['x'], maxSteps: 5 });
  assert.equal(report.ok, false);
  const match = report.results.find((r) => r.id === 'match: x');
  assert.match(match.detail, /did not end within 5 steps/);
  assert.throws(() => assertRuleset(Loop, { seeds: ['x'], maxSteps: 3 }), /check\(s\) failed/);
});
