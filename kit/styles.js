/**
 * styles.js — one stylesheet for all kit components (injected once).
 * Kit chrome uses fixed neutral tokens; anything inside an SVG goes through
 * the theme variables like the rest of the library.
 * Tag selectors MUST be the custom element names: bg-die / bg-board / bg-pawn / bg-deck.
 */

export const KIT_CSS = `
bg-die { display:inline-block; position:relative; width:110px; }
bg-die > svg { width:100%; height:auto; display:block; }
bg-die.rolling > svg { animation: bgpTumble .82s cubic-bezier(.3,.9,.4,1.02); transform-origin: 50% 60%; }
@keyframes bgpTumble {
  0%   { transform: translateY(0)      rotate(0deg)   scale(1, 1); }
  14%  { transform: translateY(-16%)   rotate(-26deg) scale(1.06, .94); }
  30%  { transform: translateY(3%)     rotate(22deg)  scale(.95, 1.06); }
  48%  { transform: translateY(-20%)   rotate(158deg) scale(1.05, .95); }
  66%  { transform: translateY(2%)     rotate(308deg) scale(.96, 1.05); }
  82%  { transform: translateY(-7%)    rotate(350deg) scale(1.03, .97); }
  100% { transform: translateY(0)      rotate(360deg) scale(1, 1); }
}
bg-die.landed > svg { animation: bgpSettle .5s cubic-bezier(.42,1.57,.62,.86); transform-origin: 50% 70%; }
/* the settle animates the individual scale property so it composes with any
   rotation already applied by the physics tray or a die template */
@keyframes bgpSettle {
  0%   { scale: 1.06 .9; }
  45%  { scale: .93 1.09; }
  70%  { scale: 1.03 .97; }
  85%  { scale: .99 1.01; }
  100% { scale: 1 1; }
}
bg-die.landed::after {
  content: ''; position: absolute; inset: 10%; border-radius: 50%; pointer-events: none;
  border: 2px solid var(--gold, #8a8f9c); animation: bgpRing .55s ease-out forwards;
}
@keyframes bgpRing { from { transform: scale(.55); opacity: .9 } to { transform: scale(1.3); opacity: 0 } }

bg-die .bgp-readout {
  position:absolute; left:50%; top:50%; translate:-50% -50%; z-index:2;
  display:grid; place-items:center; min-width:40%; aspect-ratio:1; padding:0 8%;
  background: var(--paper, #fff); color: var(--ink, #15181f);
  border: 2px solid var(--gold, #8a8f9c); border-radius:999px;
  font-family: var(--font-display, ui-monospace, Consolas, monospace); font-weight:700; line-height:1;
  font-size: 20px;
  box-shadow: 0 4px 16px #0004, inset 0 0 0 3px #ffffff33;
  pointer-events:none;
  animation: bgpPop .42s cubic-bezier(.42,1.57,.62,.86);
}
bg-die .bgp-readout.flicker { animation: none; opacity: .92; }
bg-die .bgp-readout.long { font-size: .7em; }
bg-die .bgp-readout[hidden] { display:none; }
@keyframes bgpPop {
  from { transform: scale(.55) rotate(-8deg); opacity: 0 }
  60%  { transform: scale(1.08) rotate(2deg); opacity: 1 }
  to   { transform: scale(1) rotate(0); opacity: 1 }
}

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
