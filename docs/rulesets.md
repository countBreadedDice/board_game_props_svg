# Rulesets — authoring and testing

A **ruleset** is the plain object the [session kernel](./engine.md) runs:

```js
{
  name: 'my-game',                 // must match game.json when packaged
  initial(ctx) -> state,           // set up the world (zones, counters…)
  apply(action, state, ctx) -> state, // validate + advance; illegal actions THROW
  bot?(state, seat, ctx) -> action, // drives simulations and AI opponents
  winner?(state) -> seat | null,    // ends the match when non-null
  seats?, actions?, …              // optional metadata
}
```

`ctx` is `{ game, session, random }`. Rules are pure functions of `(action, state, ctx)`:
they never touch the DOM, and all randomness goes through `ctx.random()` (the seeded
engine) so a match is reproducible from `{ seed, journal }`.

## Scaffold a package

```
npm run new:game -- my-game --title "My Game"
node --test games/my-game/rules.test.mjs
```

This creates `games/my-game/`:

| File | Purpose |
|---|---|
| `game.json` | manifest: identity, players range, zones, action vocabulary |
| `rules.js` | working starter rules (zone model, tricks, winner) |
| `rules.test.mjs` | contract + seeded determinism/replay checks |

The starter is a complete two-player trick game, not a stub: edit it in place.

## Authoring API (`kit/ruleset.js`)

```js
import { defineRules, defineGame, rulesChecklist, actionTable } from './ruleset.js';

export const rules = defineRules({
  name: 'my-game',
  seats: 2,
  initial: (ctx) => ({ score: [0, 0], winner: null }),
  apply: actionTable({
    roll(action, state, ctx) {
      const s = structuredClone(state);
      s.score[action.seat] += 1 + Math.floor(ctx.random() * 6);
      if (s.score[action.seat] >= 12) s.winner = action.seat;
      else ctx.game.endTurn();
      return s;
    },
  }),
  bot: () => ({ type: 'roll' }),
  winner: (state) => state.winner,
});
```

- **`defineRules(spec)`** validates the contract and returns the same object:
  `name` non-empty, `initial`/`apply` functions, `bot`/`winner` functions when present,
  `seats` a positive integer, `actions` an array of strings.
- **`defineGame({ manifest, rules })`** validates `game.json` (via `kit/package.js`),
  requires matching names, checks seats against the players range, and checks the
  manifest action vocabulary is covered by `rules.actions` when declared.
- **`rulesChecklist({ manifest?, rules })`** returns `{ id, ok, detail }[]` instead of
  throwing. With a manifest it also runs `initial()` once and verifies the state's zone
  topology matches `game.json`.
- **`actionTable(handlers)`** builds an `apply` that dispatches on `action.type` and
  rejects unknown types before they can reach the journal.

## Test harness (`kit/rules-test.js`)

```js
import { assertRuleset } from './rules-test.js';

assertRuleset(rules, { seeds: ['a', 'b'], maxSteps: 300 });
```

In Node, the same harness ships in the DOM-free bundle:
`import { assertRuleset } from 'board-game-props/headless'`.

For each seed the harness plays a bot match and checks:

- the match **terminates** within `maxSteps`
- the journal is well-formed (`seq`, `seat`, `action.type`)
- **determinism**: the same seed run twice gives an identical state and journal
- **replay**: `serialize()` → `Session.replay()` reproduces the final state
- **unknown actions** are rejected without journaling

`runRulesetTests(rules, opts)` returns `{ ok, rules, results, stats }` and works in the
browser too (no `node:assert`); `stats` summarizes winners and average match length.
Add custom assertions with `extraChecks: [{ id, fn({ rules, matches }) { … } }]`.
`formatRulesetReport(report)` renders a plain-text summary.

## Rules Lab (in the app)

`dist/rules/index.html` is an interactive workbench:

- pick a built-in ruleset (`Ember Duel`) or **create** one from the race template
  (name, target score, die faces)
- inspect its contract checks
- run the harness with a seed prefix, number of seeds and a step bound, and read the
  per-check results
- copy a starter rules module

## Conventions

- Randomness only through `ctx.random()` / `ctx.game`; never `Math.random()` in rules.
- Validate first, mutate second: throw on illegal actions *before* returning state, so
  nothing reaches the journal.
- `apply` returns a new state (clone before mutating with `structuredClone`).
- Hidden information is declarative: put cards in zones with a visibility, never hide
  them in the renderer.
- Keep `bot` deterministic for a given `(state, seat, ctx)`.
