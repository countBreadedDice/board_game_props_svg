import { readFileSync, writeFileSync } from 'node:fs';

const items = [
  ['tokens/star--minimal', 'star'],
  ['tokens/arrow--minimal', 'arrow'],
  ['boards/dice-tray--dark-fantasy', 'dice tray'],
  ['boards/square-grid-8x8--minimal', 'square 8x8'],
  ['boards/race-track-28--scifi', 'race track'],
  ['animated/coin-spin--minimal', 'coin spin'],
  ['animated/card-flip--noir', 'card flip'],
  ['animated/marker-ping--dark-fantasy', 'marker ping'],
];
const cells = items.map(([p, label]) => {
  try {
    const svg = readFileSync(`dist/svg/${p}.svg`, 'utf8').replace(/<\?xml[^?]*\?>\s*/, '');
    return `<div class="c"><div class="art">${svg}</div><span>${label}</span></div>`;
  } catch (e) { return `<div class="c err">${label} MISSING</div>`; }
}).join('');
writeFileSync('C:\\Users\\Maxim\\AppData\\Local\\Temp\\opencode\\boards-sheet.html',
  `<!doctype html><html><head><style>
  body{margin:0;background:#101014;color:#ddd;font:600 11px system-ui;padding:14px}
  .g{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-end}
  .c{display:flex;flex-direction:column;gap:4px;align-items:center}
  .art{background:#fff;border-radius:8px;padding:6px;display:grid;place-items:center}
  .art svg{width:210px;height:auto}
  .c span{opacity:.5;font-weight:400}
  .err{color:#f66}
</style></head><body><div class="g">${cells}</div></body></html>`);
console.log('boards sheet written');
