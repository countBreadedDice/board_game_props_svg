/**
 * styles.js — one stylesheet for all kit components (injected once).
 * Kit chrome uses fixed neutral tokens; anything inside an SVG goes through
 * the theme variables like the rest of the library.
 * Tag selectors MUST be the custom element names: bg-die / bg-board / bg-pawn / bg-deck.
 */

export const KIT_CSS = `
bg-die { display:inline-block; position:relative; width:110px; }
bg-die > svg { width:100%; height:auto; display:block; }
bg-die.rolling > svg { animation: bgpTumble 0.9s cubic-bezier(0.28, 0.84, 0.42, 1); transform-origin: 50% 50%; }
@keyframes bgpTumble {
  0%   { transform: rotate(0deg)    translateY(0)      scale(1); }
  20%  { transform: rotate(80deg)   translateY(-14px)  scale(1.08); }
  55%  { transform: rotate(240deg)  translateY(0)      scale(1); }
  75%  { transform: rotate(340deg)  translateY(-6px)   scale(1.04); }
  100% { transform: rotate(360deg)  translateY(0)      scale(1); }
}
bg-die .bgp-readout {
  position:absolute; left:50%; bottom:-8px; translate:-50% 0; z-index:2;
  background:#15181f; color:#f4f4f5; border:1px solid #ffffff26; border-radius:999px;
  font:600 12px/1 ui-monospace,Consolas,monospace; padding:5px 11px; pointer-events:none;
  animation: bgpPop 0.25s cubic-bezier(0.28, 0.84, 0.42, 1);
}
bg-die .bgp-readout[hidden] { display:none; }
@keyframes bgpPop { from { transform:scale(.6); opacity:0 } to { transform:scale(1); opacity:1 } }

bg-board { display:inline-block; position:relative; touch-action:none; }
bg-board > svg { display:block; width:100%; height:auto; }
bg-board .cell { fill: var(--paper); stroke: var(--ink); stroke-opacity:.32; stroke-width:.5; }
bg-board .cell.hazard { fill: var(--secondary); }
bg-board .cell.legal { fill: var(--gold); fill-opacity:.55; stroke-opacity:.75; cursor:pointer; }
bg-board .cell.invalid { fill: var(--ink); fill-opacity:.10; }

bg-pawn { position:absolute; width:44px; height:44px; z-index:3; cursor:grab;
  transform:translate(-50%,-50%); transition: left .18s ease, top .18s ease; }
bg-pawn > svg { width:100%; height:auto; display:block; filter:drop-shadow(0 3px 4px rgba(0,0,0,.35)); }
bg-pawn.dragging { transition:none; cursor:grabbing; z-index:9; }
bg-pawn.illegal-return { transition: left .25s cubic-bezier(0.5, -0.3, 0.6, 1.3), top .25s cubic-bezier(0.5, -0.3, 0.6, 1.3); }
bg-pawn.locked { cursor:default; opacity:.92; }
bg-pawn.locked > svg { filter:none; opacity:.7; }

bg-deck { display:inline-flex; gap:12px; align-items:flex-start; }
bg-deck .bgp-stack { position:relative; width:96px; height:134px; flex:none; }
bg-deck .bgp-card { position:absolute; inset:0; transition: transform .35s cubic-bezier(0.28,0.84,0.42,1), opacity .35s; }
bg-deck .bgp-card svg { width:100%; height:auto; display:block;
  filter:drop-shadow(0 2px 5px rgba(0,0,0,.30)); }
bg-deck .bgp-discard { display:flex; flex-direction:column; gap:8px; }
bg-deck .bgp-discard .bgp-card { position:static; width:64px; }

bg-table { display:block; position:relative; font-family: ui-sans-serif, system-ui, sans-serif; }
bg-table .bgp-viewport { position:relative; overflow:hidden; border-radius:14px; cursor:grab; touch-action:none;
  background: radial-gradient(130% 130% at 50% 0%, #2f5d46 0%, #1d3b2c 72%);
  box-shadow: inset 0 0 70px rgba(0,0,0,.4); }
bg-table .bgp-viewport:active { cursor:grabbing; }
bg-table .bgp-world { position:absolute; left:0; top:0; width:1600px; height:1000px; transform-origin:0 0; }
bg-table .bgp-piece { position:absolute; left:0; top:0; cursor:grab; touch-action:none; }
bg-table .bgp-piece svg { width:100%; height:auto; display:block; filter:drop-shadow(0 6px 12px rgba(0,0,0,.4)); }
bg-table .bgp-piece.dragging { cursor:grabbing; }
bg-table .bgp-piece[data-type=board] svg { border-radius:10px; background:rgba(255,255,255,.92); padding:4px; }
bg-table .bgp-badge { position:absolute; right:-8px; top:-8px; background:#15181f; color:#f4f4f5;
  border:1px solid #ffffff2e; border-radius:999px; font:700 11px/1 ui-monospace,Consolas,monospace;
  padding:5px 9px; pointer-events:none; max-width:140px; overflow:hidden; text-overflow:ellipsis; }
bg-table .bgp-handbar { display:flex; justify-content:center; align-items:flex-end; padding:8px 12px 4px; min-height:6px; }
bg-table .bgp-handbar:empty { display:none; }
bg-table .bgp-piece.in-hand { cursor:pointer; }
bg-table .bgp-piece.in-hand svg { filter:drop-shadow(0 4px 9px rgba(0,0,0,.45)); }

/* Keyboard focus is always visible, on any background. */
bg-die:focus-visible, bg-pawn:focus-visible, bg-deck:focus-visible,
bg-table .bgp-piece:focus-visible, bg-table .bgp-viewport:focus-visible {
  outline: 3px solid #7c3aed; outline-offset: 3px; border-radius: 6px;
}

@media (prefers-reduced-motion: reduce) {
  bg-die.rolling > svg, bg-die .bgp-readout { animation: none; }
  bg-pawn, bg-deck .bgp-card { transition: none; }
}
`;

export function injectKitStyles(doc) {
  const d = doc || document;
  if (d.getElementById('bgp-kit-css')) return;
  const s = d.createElement('style');
  s.id = 'bgp-kit-css';
  s.textContent = KIT_CSS;
  d.head.appendChild(s);
}
