/**
 * dom-ui.test.mjs — headless integration tests for the Web Component layer.
 *
 * The pure logic (rng/hex/engine/deck/bag/session) is covered elsewhere; these
 * tests mount the actual custom elements on the minimal DOM shim and assert
 * the behavior that only exists in the DOM layer: table serialization,
 * hidden-hand painting, seeded deck shuffles and pawn movement/occupancy.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { installDom } from './dom-shim.mjs'

installDom() // must run before the components capture HTMLElement at load
const { BgTable } = await import('./table.js')
const { BgPawn } = await import('./pawn.js')
const { BgDeck } = await import('./deck-ui.js')
const { Game } = await import('./engine.js')

/** Create, optionally configure, insert and connect a component. */
const mount = (Ctor, setup) => {
  const el = new Ctor()
  if (setup) setup(el)
  document.body.appendChild(el)
  el.connectedCallback?.()
  return el
}

test('bg-table: serialize → load round-trips camera, view and objects', () => {
  const t = mount(BgTable)
  t.spawn({ id: 'die-1', type: 'die', x: 10, y: 20, state: { faces: 6, value: 4 } })
  t.spawn({ id: 'card-1', type: 'card', x: 30, y: 40, owner: 'Red', state: { prop: 'resource', faceUp: true, inHand: true } })
  t.camera = { x: 7, y: 9 }
  t.zoom = 1.5
  t.setView('Red')

  const snap = t.serialize()
  const t2 = mount(BgTable)
  t2.load(snap)

  assert.deepEqual(t2.serialize(), snap, 'a loaded table must serialize back to the same snapshot')
  assert.equal(t2.find('die-1').state.value, 4)
  assert.equal(t2.find('card-1').owner, 'Red')
})

test('bg-table: a hand is face-up only for its owner', () => {
  const t = mount(BgTable)
  t.spawn({ id: 'red-card', type: 'card', owner: 'Red', state: { inHand: true, prop: 'resource', faceUp: true } })
  const el = t._els.get('red-card')

  t.setView('Red')
  assert.equal(el.parentElement, t._hand, 'the seated owner sees the card in the hand bar')
  assert.match(el.innerHTML, /<svg/, 'the owner sees face-up art')

  t.setView('Blue')
  assert.equal(el.style.display, 'none', 'another seat must not see the card')
  assert.equal(el.innerHTML, '', 'hidden cards must not keep face-up markup in the DOM')
  assert.equal(el.getAttribute('aria-label'), 'Hidden card')

  t.setView(null)
  assert.equal(el.style.display, 'none', 'no seated player means no visible hands')
})

test('bg-table: non-hand objects stay on the table for every view', () => {
  const t = mount(BgTable)
  t.spawn({ id: 'board-card', type: 'card', state: { prop: 'action', faceUp: true } })
  const el = t._els.get('board-card')
  t.setView('Blue')
  assert.equal(el.style.display, '')
  assert.equal(el.parentElement, t._world)
  assert.match(el.innerHTML, /<svg/)
})

test('bg-deck: seeded shuffle is reproducible and draw emits bg-draw', () => {
  const a = mount(BgDeck, (el) => el.setAttribute('copies', '2'))
  const b = mount(BgDeck, (el) => el.setAttribute('copies', '2'))
  a.shuffle({ game: new Game({ seed: 'deck-seed' }) })
  b.shuffle({ game: new Game({ seed: 'deck-seed' }) })
  assert.deepEqual(a.stack.map((c) => c.id), b.stack.map((c) => c.id), 'same seed, same order')

  const events = []
  a.addEventListener('bg-draw', (e) => events.push(e.detail.card))
  const top = a.stack[a.stack.length - 1]
  const drawn = a.draw()

  assert.equal(drawn.id, top.id, 'draw pops the top card')
  assert.deepEqual(events, [top], 'bg-draw carries the drawn card')
  assert.equal(a.discards.at(-1).id, top.id)
  assert.equal(a.size, 7)
  assert.equal(a.draw.call({ stack: [], discards: [], render() {}, dispatchEvent() {} }), null, 'empty deck draws null')
})

test('bg-deck: render shows at most six stack cards', () => {
  const d = mount(BgDeck, (el) => el.setAttribute('copies', '2')) // 8 cards
  assert.equal(d.stack.length, 8)
  assert.equal(d.querySelectorAll('.bgp-card').length, 6)
})

test('bg-pawn: setCell occupies the board and movement policy filters targets', () => {
  const board = document.createElement('bg-board')
  const cells = [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 2, r: 0 }, { q: 0, r: 1 }]
  const occupied = new Map()
  Object.assign(board, {
    cellList: () => cells,
    ownerAt: (c) => occupied.get(`${c.q},${c.r}`) || null,
    costOf: () => 1,
    cssFor: () => ({ x: 0, y: 0 }),
    occupy: (c, who) => occupied.set(`${c.q},${c.r}`, who),
    release: (k) => occupied.delete(k),
  })
  document.body.appendChild(board)

  const pawn = new BgPawn()
  pawn.setAttribute('movement', 'range2')
  board.appendChild(pawn)
  pawn.connectedCallback()

  pawn.setCell(0, 0)
  assert.equal(occupied.get('0,0'), pawn, 'the pawn occupies its cell')
  assert.deepEqual(
    pawn.legalTargets().map((c) => `${c.q},${c.r}`).sort(),
    ['0,1', '1,-1', '1,0', '2,0'],
    'range2 reaches every cell within distance 2',
  )

  occupied.set('1,0', {})
  assert.ok(!pawn.legalTargets().some((c) => c.q === 1 && c.r === 0), 'occupied cells are not legal')

  pawn.setMovement((from, to) => to.q === 0 && to.r === 1)
  assert.deepEqual(pawn.legalTargets(), [{ q: 0, r: 1 }], 'setMovement swaps the policy at runtime')

  pawn.setCell(0, 1)
  assert.equal(occupied.has('0,0'), false, 'moving releases the previous cell')
  assert.equal(occupied.get('0,1'), pawn)
})

test('bg-table: Enter on a focused piece performs the use hook', () => {
  const t = mount(BgTable)
  const used = []
  t.hooks = { use: (o) => used.push(o.id) }
  t.spawn({ id: 'deck', type: 'deck', state: { count: 8 } })
  const el = t._els.get('deck')

  assert.equal(el.getAttribute('role'), 'button')
  assert.equal(el.tabIndex, 0)
  assert.match(el.getAttribute('aria-label'), /Deck, 8 cards/)

  el.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} })
  assert.deepEqual(used, ['deck'])
})

test('bg-pawn: arrow keys move to the nearest legal cell', () => {
  const board = document.createElement('bg-board')
  const cells = [{ q: 0, r: 0 }, { q: 1, r: 0 }, { q: 1, r: -1 }, { q: 2, r: 0 }]
  Object.assign(board, {
    cellList: () => cells,
    ownerAt: () => null,
    cssFor: (c) => ({ x: c.q * 10, y: c.r * 10 }),
    occupy: () => {},
    release: () => {},
  })
  document.body.appendChild(board)

  const pawn = new BgPawn()
  pawn.setAttribute('movement', 'range2')
  board.appendChild(pawn)
  pawn.connectedCallback()
  pawn.setCell(0, 0)

  const moves = []
  pawn.addEventListener('bg-move', (e) => moves.push(e.detail))
  pawn.dispatchEvent({ type: 'keydown', key: 'ArrowRight', preventDefault() {} })

  assert.deepEqual(pawn.cell, { q: 1, r: 0 })
  assert.deepEqual(moves[0].from, { q: 0, r: 0 })
})

test('bg-pawn: color attribute becomes a --primary override', () => {
  const pawn = mount(BgPawn)
  pawn.setAttribute('color', 'red')
  pawn.paint()
  assert.equal(pawn.style['--primary'], '#d64550')

  pawn.setAttribute('color', '#123456')
  pawn.paint()
  assert.equal(pawn.style['--primary'], '#123456')
})
