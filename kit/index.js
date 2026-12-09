/**
 * index.js — kit entry: registration + global theme switching.
 *
 * Usage (classic script):  window.BGP.registerAll() auto-runs on load.
 * Usage (ESM):             import { registerAll } from './bgp.mjs'
 *
 * Elements: <bg-die faces> <bg-board cols rows> <bg-pawn movement> <bg-deck copies>
 * Events:   bg-roll {faces,value} · bg-move {from,to} · bg-move-rejected · bg-draw · bg-shuffle
 */
import { THEMES } from './art.js';
import { injectKitStyles } from './styles.js';
import { registerDie } from './die.js';
import { registerBoard } from './board.js';
import { registerPawn } from './pawn.js';
import { registerDeck } from './deck-ui.js';
import { registerTable } from './table.js';

export const version = '0.2.0';

export function registerAll() {
  injectKitStyles();
  registerDie();
  registerBoard();
  registerPawn();
  registerDeck();
  registerTable();
}

/** Swap every kit element to a theme id, live (variable rewrite, no rebuild). */
export function setThemeAll(themeId, root) {
  (root || document).querySelectorAll('bg-die, bg-board, bg-pawn, bg-deck')
    .forEach((el) => el.setAttribute('theme', themeId));
}

export { THEMES };
export { defineRules, defineGame, rulesChecklist, actionTable } from './ruleset.js';
export { runRulesetTests, assertRuleset, formatRulesetReport } from './rules-test.js';

if (typeof customElements !== 'undefined' && typeof window !== 'undefined') {
  registerAll();
}
