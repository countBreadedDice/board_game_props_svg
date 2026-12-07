/**
 * ember-duel.js — example game v2: rules as data ON THE ZONE MODEL.
 * Eight ember cards (1–8); each player holds four; per trick both play one
 * card to their public table slot; higher wins the trick (equal: burn);
 * first to two tricks wins the match.
 *
 * State is zones + counters; hidden information is declarative (zone
 * visibility), not a rendering convention. See games/ember-duel/game.json
 * for the package manifest.
 */
import { zonesInit, zoneMove, zoneShuffle } from './zones.js';

const CARDS = [1, 2, 3, 4, 5, 6, 7, 8];

export const EmberDuel = {
  name: 'ember-duel',
  schemaVersion: 2,
  seats: 2,
  bestOf: 2,

  initial(ctx) {
    const zones = zonesInit([
      { id: 'deck', visibility: 'secret' },
      { id: 'hand-0', visibility: 'owner', owner: 0 },
      { id: 'hand-1', visibility: 'owner', owner: 1 },
      { id: 'table', visibility: 'public' },
      { id: 'discard', visibility: 'public' },
    ]);
    zones.deck.items = CARDS.slice();
    zoneShuffle(ctx.random, zones, 'deck');
    zones['hand-0'].items = zones.deck.items.splice(0, 4);
    zones['hand-1'].items = zones.deck.items.splice(0, 4);
    zones.table.items = [null, null]; // slot index === seat
    return { zones, tricks: [0, 0], lastTrickWinner: null, matchWinner: null, taunts: 0 };
  },

  apply(action, state, ctx) {
    const s = structuredClone(state);
    if (s.matchWinner != null) throw new Error('match already won');

    if (action.type === 'taunt') { s.taunts++; return s; }
    if (action.type !== 'play') throw new Error('unknown action: ' + action.type);

    const seat = action.seat;
    const z = s.zones;
    if (z.table.items[seat] != null) throw new Error('seat already played this trick');
    const hand = z['hand-' + seat].items;
    if (!hand.includes(action.card)) throw new Error('card not in hand');

    zoneMove(z, 'hand-' + seat, 'table', action.card, seat);

    if (z.table.items[0] != null && z.table.items[1] != null) {
      const [a, b] = z.table.items;
      const w = a === b ? -1 : (a > b ? 0 : 1);
      s.lastTrickWinner = w;
      z.discard.items.push(a, b);
      z.table.items = [null, null];
      if (w >= 0) {
        s.tricks[w]++;
        if (s.tricks[w] >= EmberDuel.bestOf) s.matchWinner = w;
      }
    }
    if (s.matchWinner == null) ctx.game.endTurn();
    return s;
  },

  winner(state) { return state.matchWinner; },

  /** Bot: highest remaining card in its hand zone. */
  bot(state, seat, ctx) {
    const hand = state.zones['hand-' + seat].items;
    if (!hand.length) return null;
    return { type: 'play', card: Math.max(...hand) };
  },
};
