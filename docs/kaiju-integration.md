# Kaiju Engine Integration — the idea, and the bridge we built

**Kaiju (Go + Vulkan native engine) is not our foundation — it's the muscle our browser
stack can't grow: rigid-body physics, GPU-rendered 3D, spatial audio, offline desktop apps.**
The integration principle:

> **The Session kernel stays the authority. Kaiju becomes a renderer.**
> Go never decides what a die rolled or whether a play is legal — it asks, animates the
> answer, and streams back intents. This is exactly how Hearthstone-class games separate
> simulation from presentation; our action journal is already the wire format.

```
┌──────────────────────────────┐      JSONL over stdio / WebSocket      ┌─────────────────────┐
│ Kaiju app (Go, native)       │ ────────────────────────────────────▶  │ Session kernel       │
│ • physics d20 tumbles        │   {"cmd":"act","action":{…}}             │ (Node — this repo)   │
│ • particle dice tray splashes│ ◀──────────────────────────────────────  │ • rules-as-data      │
│ • spatial audio (clacks)     │   {"state":…,"seat":…,"over":…}          │ • seeded RNG         │
│ • textures: dist/kaiju/*     │                                          │ • action journal     │
└──────────────────────────────┘                                          │ • deterministic replay│
                                                                            └─────────────────────┘
```

Why this seam is honest: a browser tab, a Kaiju desktop build, and a future mobile client
are then *the same game* — same seed, same journal, same results. And netplay, if we ever
want it, is "forward journal actions between clients" — already the protocol.

## Phase 0 — the assets (built, in this repo now)

Run: `npm run kaiju:mesh && npm run kaiju:export`

| Output | What Kaiju gets |
|---|---|
| `dist/kaiju/meshes/{d4,d6,d8,d10,d12,d20}.obj` | **Real 3D dice meshes from the exact vertex tables the paper nets use** — unit radius, one `g face_<value>` group per face with planar UVs. The printed net and the rendered d10 are literally the same solid. |
| `dist/kaiju/meshes/dice.json` | Per-face value/normal metadata so Go code can rotate a die to "show value N" — the alignment target for physics rolls. |
| `dist/kaiju/sprites/*.png` + `sprite.json` | 4× transparent rasters of 32 curated props (card fronts/back, dice in materials: bone/obsidian/brass/jade…) + size metadata, ready for texture atlases / sprite sheets. `--all` rasters the full library. |
| `kit/session-server.mjs` | **The protocol, running**: JSONL-over-stdio server exposing `new/act/bot/run/record/replay/state` (covered by stdio tests). Kaiju spawns it as a child process — or any WebSocket shim in front for network play. |

## Phase 1 — Go prototype ✅ (shipped in this repo: `kaiju/`)

**The Go side is now real, tested, and runs today** — everything except opening a Vulkan window:

```
kaiju/
├── session/client.go      — JSONL-over-stdio client: New/Act/Bot/Run/Record/Replay/State
│                             (spawns node kit/session-server.mjs; errors surface as Go errors)
├── render/plan.go         — journal → keyframe render plan, RULES-AGNOSTIC: replays the match
│                             through the live server and JSON-diffs each state transition
│                             (add/remove/replace bag diffs for hands/tables)
├── cmd/headless/          — end-to-end: go run ./cmd/headless -seed dusk-vale → plan JSON
│                             (verified byte-identical across runs)
└── tests                  — client e2e against the Node server, diff unit tests
```

Verified in CI-equivalent runs: Go client → Node Session (authority) → deterministic replay →
render plan of 6 keyframes with winner attribution, byte-stable across processes.

What a Kaiju scene now has to do: load `plan.json` and interpret keyframes as animations.
Every `changes[].path` is a presentation instruction — `table[0]` replace → "card arrives at
slot 0", `lastTrickWinner` replace → "flash trick winner", `hands[0][]` remove → "a card
left Red's hand (keep the count, not the content!)".

## Phase 2 — Kaiju scene (Go, needs the engine + SDK)

One Kaiju scene: table plane, dice tray, one d20 entity. Go code (~150 lines) wiring the
already-built packages:
1. `scene.Load()`: `d20.obj` mesh, `sprite.json` textures (`g face_<value>` groups align with
   `dice.json` normals for settle-to-result).
2. At `StartMatch`: spawn `node kit/session-server.mjs`, send `{"cmd":"new","rules":"ember-duel","seed":…}`.
3. On player input: send `{"cmd":"act"}`. For dice actions, read the response's state and
   **drive physics to land showing the authoritative value** — impulse, tumble, then a
   short constrained settle targeting the quaternion from `dice.json` for that face. Physics
   sells it; the server decides it. Add clack audio/particles on contact — pure presentation.
4. Render state deltas: Ember Duel cards as sprites at table coords from state.
5. Full-game pass: zones become table layouts; hidden information becomes "opponent hand
   renders face-down toward *you*" (the journal already tracks ownership — the server never
   sends hidden state to the wrong seat when you gate `state` per client); replay =
   `{"cmd":"replay"}` fed through `render.Build` for fast re-animation of the journal.

## Phase 3 — where this goes next

- **Netplay**: the record format is a complete match — host authoritative session, relay
  `act` messages between clients (browser and Kaiju clients at one table, honestly possible).
- **More meshes**: d100 is `d10.obj` + percentile UV atlas; coin (d2) is a cylinder preset;
  meeple/knight silhouettes → extruded meshes from the same SVG paths (any CLI
  SVG→extrusion tool, e.g. a vis-svg/inkscape-extrude pass).
- **Editor workflow**: import `dist/kaiju/*` once as a Kaiju content package and the
  "board game kit" exists natively — the registry model repeated for a native store.

## Why not deeper (honest)

Kaiju's asset pipeline, editor tooling, UI and shaders all assume the engine owns the game.
We deliberately keep Kaiju *stateless about rules* — otherwise we re-derive the simulation
in two languages and lose the determinism guarantee that makes replays/AI/netplay work.
The journal seam is the whole trick: **presentation is disposable, the log is the game.**

## Verify the bridge right now (no Go or Vulkan needed for P0/P1)

```powershell
# scripted handshake by hand:
echo '{"id":1,"cmd":"new","rules":"ember-duel","seed":"demo"}' | node kit/session-server.mjs

# full Go pipeline — server spawn, bot match, replay, render plan (needs Go 1.26):
cd kaiju; go test ./...; go run ./cmd/headless -seed dusk-vale   # → kaiju/out/plan-*.json

# npm side:
npm run test            # includes the stdio handshake tests (35 tests)
```
