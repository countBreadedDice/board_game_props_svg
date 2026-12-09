#!/usr/bin/env node
/**
 * check-kit.mjs — smoke-test the generated headless bundle after `npm run kit`.
 * Proves the pure logic/rules layer imports in Node without a DOM and that the
 * rules harness passes on the shipped ruleset.
 */
import { assertRuleset, EmberDuel, defineRules } from '../dist/kit/bgp-headless.mjs'

const custom = defineRules({
  name: 'smoke',
  initial: () => ({ n: 0 }),
  apply: (action, state, ctx) => {
    if (action.type !== 'step') throw new Error('unknown action: ' + action.type)
    const s = { n: state.n + 1 }
    if (s.n >= 2) return { ...s, winner: 0 }
    ctx.game.endTurn()
    return s
  },
  bot: () => ({ type: 'step' }),
  winner: (state) => state.winner ?? null,
})

const a = assertRuleset(EmberDuel, { seeds: ['ci-headless'], maxSteps: 100 })
const b = assertRuleset(custom, { seeds: ['ci-smoke'], maxSteps: 10 })
console.log(`headless kit: ${a.rules} ${a.results.length} checks · ${b.rules} ${b.results.length} checks`)
