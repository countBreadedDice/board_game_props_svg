/**
 * ember-duel.js — a shipped example game, written purely as rules data for
 * Session. Eight ember cards (1–8); two players each hold four; each trick
 * both secretly choose one, higher wins the trick (equal: burn), first to
 * win two tricks takes the match.
 *
 * The engine knows nothing about ember; the game knows nothing about DOM.
 * That seam is the point: this exact object could drive a browser table,
 * a console app, or a native renderer (even, someday, a Kaiju front-end).
 */

const CARDS = [1, 2, 3, 4, 5, 6, 7, 8];

function shuffleInPlace(rng, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const EmberDuel = {
  seats: 2,
  bestOf: 2, // first to 2 tricks

  initial(ctx) {
    const deck = shuffleInPlace(() => ctx.game.random(), CARDS.slice());
    return {
      hands: [deck.slice(0, 4), deck.slice(4, 8)],
      table: [null, null],          // played cards for the current trick
      tricks: [0, 0],
      lastTrickWinner: null,
      matchWinner: null,
      taunts: 0,
    };
  },

  apply(action, state, ctx) {
    const s = structuredClone(state);
    if (s.matchWinner != null) throw new Error('match already won');

    if (action.type === 'taunt') { s.taunts++; return s; }
    if (action.type !== 'play') throw new Error('unknown action: ' + action.type);

    const seat = action.seat;
    if (s.table[seat] != null) throw new Error('seat already played this trick');
    const hand = s.hands[seat];
    if (!hand.includes(action.card)) throw new Error('card not in hand');

    hand.splice(hand.indexOf(action.card), 1);
    s.table[seat] = action.card;

    if (s.table[0] != null && s.table[1] != null) {
      const [a, b] = s.table;
      const w = a === b ? -1 : (a > b ? 0 : 1);
      s.lastTrickWinner = w;
      if (w >= 0) {
        s.tricks[w]++;
        if (s.tricks[w] >= EmberDuel.bestOf) s.matchWinner = w;
      }
      s.table = [null, null];
    }
    if (s.matchWinner == null) ctx.game.endTurn();
    return s;
  },

  winner(state) { return state.matchWinner; },

  /** Play the highest card (deterministic). */
  bot(state, seat) {
    const hand = state.hands[seat];
    if (!hand.length) return null;
    return { type: 'play', card: Math.max(...hand) };
  },
};
