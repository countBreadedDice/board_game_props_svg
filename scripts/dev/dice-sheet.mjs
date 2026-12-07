import { readFileSync, writeFileSync } from 'node:fs';

const themes = ['minimal', 'bw-pnp', 'dark-fantasy', 'kids', 'scifi', 'noir'];
const cells = themes.map((t) => {
  const svg = readFileSync(`dist/svg/dice/d6-iso--${t}.svg`, 'utf8').replace(/<\?xml[^?]*\?>\s*/, '');
  const dark = t !== 'minimal' && t !== 'kids' && t !== 'bw-pnp';
  return `<div class="cell ${dark ? 'd' : 'l'}"><div class="l">${t}</div>${svg}</div>`;
}).join('\n');

writeFileSync('C:\\Users\\Maxim\\AppData\\Local\\Temp\\opencode\\dice-sheet.html',
  `<!doctype html><html><head><style>
  body { margin:0; font:600 13px/1.4 system-ui; background:#101014; color:#eee; }
  .grid { display:grid; grid-template-columns:repeat(3, 260px); gap:18px; padding:22px; }
  .cell { border-radius:14px; padding:14px; display:flex; flex-direction:column; gap:8px; align-items:center; }
  .cell.l { background:#e9eaee; } .cell.d { background:#1d2027; }
  .l { opacity:.6; font-weight:500; }
  svg { width: 150px; height: auto; }
</style></head><body><div class="grid">${cells}</div></body></html>`);
console.log('dice contact sheet written');
