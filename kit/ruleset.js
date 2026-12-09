/**
 * ruleset.js — the authoring contract for game rulesets.
 *
 * A ruleset is the {initial, apply, bot?, winner?} object the Session kernel
 * runs. This module makes that contract explicit and checkable:
 *
 *   defineRules(spec)      validate one rules object (throws on contract bugs)
 *   defineGame({manifest, rules})  pair it with a game.json contract
 *   rulesChecklist(...)    non-throwing report: shape, seats, zone topology…
 *   actionTable(handlers)  build apply() from { actionType: handler }
 *
 * Rules stay pure data + functions: no DOM, randomness only through
 * ctx.random / ctx.game, and illegal actions throw BEFORE journaling.
 */
import { loadManifest } from './package.js';
import { Game } from './engine.js';

const REQUIRED = { name: 'string', initial: 'function', apply: 'function' };
const OPTIONAL = { bot: 'function', winner: 'function' };

/**
 * Validate a rules object and return it unchanged (identity is useful for
 * `export const Rules = defineRules({...})`).
 */
export function defineRules(spec) {
  if (!spec || typeof spec !== 'object') throw new Error('defineRules: rules object required');
  for (const [field, kind] of Object.entries(REQUIRED)) {
    const v = spec[field];
    if (kind === 'string' ? typeof v !== 'string' || !v : typeof v !== kind) {
      throw new Error(`defineRules: "${field}" must be a non-empty ${kind}`);
    }
  }
  for (const [field, kind] of Object.entries(OPTIONAL)) {
    if (spec[field] != null && typeof spec[field] !== kind) {
      throw new Error(`defineRules: "${field}" must be a ${kind} when present`);
    }
  }
  if (spec.seats != null && (!Number.isInteger(spec.seats) || spec.seats < 1)) {
    throw new Error('defineRules: "seats" must be a positive integer');
  }
  if (spec.actions != null && (!Array.isArray(spec.actions) || spec.actions.some((a) => typeof a !== 'string'))) {
    throw new Error('defineRules: "actions" must be an array of action type strings');
  }
  return spec;
}

/** Pair a rules object with its game.json manifest, cross-validating both. */
export function defineGame({ manifest, rules } = {}) {
  const m = loadManifest(manifest);
  defineRules(rules);
  if (rules.name !== m.name) {
    throw new Error(`defineGame: rules.name "${rules.name}" does not match manifest.name "${m.name}"`);
  }
  const seats = rules.seats || m.players.max;
  if (seats < m.players.min || seats > m.players.max) {
    throw new Error(`defineGame: ${seats} seats outside manifest range ${m.players.min}–${m.players.max}`);
  }
  if (rules.actions) {
    const missing = m.actions.filter((a) => !rules.actions.includes(a));
    if (missing.length) throw new Error(`defineGame: rules.actions missing manifest actions: ${missing.join(', ')}`);
  }
  return { manifest: m, rules };
}

/**
 * Non-throwing contract report: every check is { id, ok, detail }.
 * The zone-topology check runs initial() once with a seeded engine, so rules
 * must not depend on a live session there.
 */
export function rulesChecklist({ manifest, rules } = {}) {
  const out = [];
  const check = (id, fn) => {
    try { out.push({ id, ok: true, detail: String(fn() ?? '') }); }
    catch (e) { out.push({ id, ok: false, detail: e.message }); }
  };

  check('rules shape', () => { defineRules(rules); return 'name, initial, apply present'; });

  let m = null;
  if (manifest) {
    check('manifest', () => { m = loadManifest(manifest); return `${m.name} v${m.version}`; });
    if (m) {
      check('name matches manifest', () => {
        if (rules.name !== m.name) throw new Error(`rules.name "${rules.name}" ≠ manifest "${m.name}"`);
        return rules.name;
      });
      check('seats within manifest range', () => {
        const seats = rules.seats || m.players.max;
        if (seats < m.players.min || seats > m.players.max) throw new Error(`${seats} outside ${m.players.min}–${m.players.max}`);
        return `${seats} seats`;
      });
      check('action vocabulary', () => {
        if (!rules.actions) return 'not declared on rules (manifest is authoritative)';
        const missing = m.actions.filter((a) => !rules.actions.includes(a));
        if (missing.length) throw new Error('missing: ' + missing.join(', '));
        return rules.actions.join(', ');
      });
      check('initial zone topology matches manifest', () => {
        const players = Array.from({ length: m.players.max }, (_, i) => 'P' + i);
        const game = new Game({ seed: 'contract-check', players });
        const state = rules.initial({ game, session: null, random: () => game.random() });
        const have = state && state.zones ? Object.keys(state.zones).sort() : [];
        const want = m.zones.map((z) => z.id).sort();
        if (have.join() !== want.join()) {
          throw new Error(`state.zones [${have.join(', ')}] ≠ manifest [${want.join(', ')}]`);
        }
        return `${have.length} zones`;
      });
    }
  }
  check('bot available for simulation', () => {
    if (!rules.bot) throw new Error('rules.bot is required to simulate matches');
    return 'bot present';
  });
  return out;
}

/**
 * Build an apply() that dispatches on action.type:
 *   apply: actionTable({
 *     play(action, state, ctx) { ... },
 *     pass(action, state, ctx) { ... },
 *   })
 * Unknown types throw, so they never reach the journal.
 */
export function actionTable(handlers) {
  if (!handlers || typeof handlers !== 'object') throw new Error('actionTable: handlers object required');
  for (const [type, fn] of Object.entries(handlers)) {
    if (typeof fn !== 'function') throw new Error(`actionTable: handler "${type}" is not a function`);
  }
  return function dispatch(action, state, ctx) {
    const type = action && action.type;
    if (!Object.prototype.hasOwnProperty.call(handlers, type)) throw new Error('unknown action: ' + type);
    return handlers[type](action, state, ctx);
  };
}
