# Engine & interactive kit

The SVG library is presentation only. This document covers the layers built on top of it:
interactive Web Components, the session kernel for board/card games, and the scriptable
tabletop. For the Go/Kaiju bridge see [kaiju-integration.md](./kaiju-integration.md).

```
Layer 3  engine         kit/engine.js — Game: turns, seeded RNG, action log, dispatch/subscribe
Layer 2  behavior       kit/*.js — Web Components: <bg-die> <bg-board> <bg-pawn> <bg-deck> <bg-table>
Layer 1  presentation   the SVG library — themed art (static, printable, editable)
```

Behavior never lives inside the SVG files: a prop is art, a component is behavior, and the
engine is headless. That split is what keeps every layer independently testable.

## Interactive kit

- **Dice randomness**: `die.roll({ game })` — the value is decided synchronously from the
  (seeded!) engine, the tumble animation is cosmetic → replays/AI/network can trust numbers.
- **Pawn movement**: `movement="step1|range2|rangeN|walkN|any"` or a plain
  `(from, to, ctx) => bool` policy. `walkN` is **terrain-aware pathfinding** (Dijkstra over
  hexes: hazards cost 2, enemy pawns block, budget = N). Dragging highlights legal cells,
  illegal drops spring back; `pawn.setMovement(fn)` swaps policy at runtime;
  `color="red|blue|green|amber|violet|teal|#hex"` tints the meeple via a variable override.
  Pawns are focusable: arrow keys move to the nearest legal cell in that direction,
  Enter/Space takes the first legal target.
- **Board**: runtime hex grid in axial coords (odd-q offset), occupancy tracking, terrain
  costs (`costOf`), `bg-move` events.
- **Deck**: seeded shuffle/draw over the card art, `bg-draw` / `bg-shuffle` events.

Playground: **`dist/play/index.html`** — opens straight from disk. Dice table, draggable
pawns, draw cards, type a seed and watch identical replay in the event log, switch all six
themes live (the same variable-swap trick, applied to components instead of files) — and a
full mini-game proving every layer together: **Race to the Edge** (two colored pawns spend
rolled movement points along hazard-costed paths; first to the right column wins; same seed
replays the same race).

## Session kernel

`kit/session.js` is what a generic game engine never gives you: **rules as data, an
action journal, and deterministic replay** — the exact properties real board/card games
need for AI opponents, "watch the replay", dispute resolution, and eventual netplay
(same seed + same journal ⇒ provably identical final state; enforced by tests, and
refused for unseeded games — you cannot cheat a fair die into a save file).

```js
const session = new BGP.Session({ rules: EmberDuel, seed: 'ember-42', players: ['Red','Blue'] });
session.act({ type: 'play', card: 8 });   // validated; illegal actions throw BEFORE journaling
session.botTick();                         // rules.bot(state, seat, ctx) -> action
const record = session.serialize();        // { seed, journal } — a complete match
BGP.Session.replay(record, EmberDuel);     // identical final state, provably
```

A shipped example game lives beside the kernel: **`kit/ember-duel.js`** (~60 lines of pure
data — `initial` / `apply` / `bot` / `winner`, zero DOM knowledge). Play it at
**`dist/duel/index.html`** — human vs bot or bot vs bot autoplay, hidden hands on the
tabletop, live action journal, animated replay, export/load of match records.

Rulesets are authored and tested with a dedicated contract: `defineRules` / `defineGame`
validate the shape, `rulesChecklist` cross-checks the manifest and zone topology,
`actionTable` builds a validating dispatcher, and `runRulesetTests` / `assertRuleset`
prove termination, determinism and replay for any rules object. See
[rulesets.md](./rulesets.md), try **`dist/rules/index.html`**, or scaffold a package with
`npm run new:game -- my-game`.

### Zones, contracts, time travel

- **Zones** (`kit/zones.js`): named piles with declarative visibility —
  `public / owner / secret / revealed`. `viewForSeat(zones, seat)` masks invisible
  contents to `null` **while preserving counts** — hidden information is a data
  transform on the authority side, not renderer etiquette. The duel page and the
  `view` command in the JSONL protocol both use exactly this function.
- **The game contract** (`kit/package.js` + `games/<id>/game.json`): a validated
  manifest — schemaVersion, players range, zone topology, action vocabulary.
  Unknown schema versions are refused, not half-understood. Ember Duel is a
  proper package (`games/ember-duel/`, v2 on zones).
- **Time travel** (`Session.stateAt(n)`): any journal prefix rebuilt from seed is the
  full truth. Seeded sessions keep a checkpoint every 25 actions (state + engine RNG
  position), so scrubbing to n replays at most a bounded prefix instead of the whole
  journal; a resumed session continues with the exact same randomness. Try it at
  **`dist/scrub/index.html`**: build a match, drag the timeline, flip between seat views
  and watch hidden information reshape the zones; "Verify replay" runs the determinism
  proof interactively.

This is also the honest answer to "use engine X": general-purpose engines (Kaiju, Phaser,
Unity, godot) provide scenes/physics/rendering — none provide zones, hidden information,
seeded journals, or replay semantics, because *that* is the board-game specialization.
We own it in ~100 lines, and it stays portable: the same rules object could drive a native
renderer someday while the journal remains the source of truth.

## Tabletop engine

`kit/table.js` adds the layer that makes this an engine in the Tabletop-Simulator sense
(2D, object-model-first): `<bg-table>` is a felt surface where **everything is a scriptable
object** — drag anything anywhere, click to *use* it (flip, roll, draw), wheel-zoom + pan,
fanned hand bar with **hidden information** (cards show face-up only to the seated owner),
and the entire table **serializes to one JSON** alongside the seeded engine (rng position
included — `Game.toJSON`/`fromJSON` resumes a game at the exact random position).
Pieces are keyboard-operable: Tab to a piece, Enter/Space triggers the same `use` hook.

The table contains zero rules. A game is host code: object definitions + hooks.
The worked example is **`dist/table/index.html` — "Push to 20"** (pure push-your-luck:
draw → play prop cards (same card twice = bust), die/bag add directly, PASS banks; first
to 20 wins) in roughly 100 lines of definition, plus a `?auto` scripted replay hook and
Save/Load snapshot buttons.

```js
const t = document.querySelector('bg-table');
t.spawn({ type: 'deck', x: 90, y: 80, state: { count: deck.size } });
t.spawn({ type: 'die', x: 90, y: 250, state: { faces: 20 } });
t.hooks = { use(obj) { /* your rules: this is the "Lua" layer */ } };
t.setView('Red');                       // sit a player: reveals only Red's hand
localStorage.table = JSON.stringify({ table: t.serialize(), game: game.toJSON() });
```

Pure-logic modules (all headless-testable): `kit/deck.js` (draw/discard/reshuffle),
`kit/bag.js` (weighted, with/without replacement), `kit/engine.js` (+snapshot/resume).
The DOM layer is tested headlessly through `kit/dom-shim.mjs`, a zero-dependency
minimal DOM: `<bg-table>` serialization, hidden hands, deck shuffles and pawn
movement all run under `node --test`.

**Honesty about scope:** TTS also has 3D rigid-body physics, live multiplayer and a workshop.
The architecture here is deliberately compatible with all three later — the serializable
snapshot + event log model is what netcode would sync, the registry is a workshop-shaped
content pipeline, and physics could be an alternate renderer — but none of that is built.
What exists is a complete, scriptable, stateful tabletop *engine core* in ~600 lines of
dependency-free JS.

## Embedding the kit

```html
<script src="kit/bgp.js"></script>            <!-- auto-registers; exposes window.BGP -->
<bg-board cols="7" rows="6"><bg-pawn movement="range2"></bg-pawn></bg-board>
<bg-die faces="20"></bg-die>
<script>
  const game = new BGP.Game({ seed: 'rematch-42' });
  document.querySelector('bg-die').roll({ game });
</script>
```

## Working on the engine

```
npm test        # logic + DOM-layer suite (node --test, zero deps)
npm run new:game -- my-game  # scaffold a ruleset + manifest + tests
npm run kit     # regenerate dist/kit/bgp.js (classic) + bgp.mjs (ESM) + playroom
```
