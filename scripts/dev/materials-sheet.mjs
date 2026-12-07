import { readFileSync, writeFileSync } from 'node:fs';

const mats = ['bone', 'pearl', 'obsidian', 'brass', 'jade', 'ruby'];
const props = [
  ['d6-iso', 'dice/d6-iso--minimal', 210],
  ['d10-solid', 'dice/d10-solid--minimal', 210],
  ['d20-solid', 'dice/d20-solid--minimal', 210],
];
// material row: swap theme file for materials category ones
const cells = props.map(([label, base, w]) => {
  const file = base.replace('dice/', 'materials/').replace('--minimal', '');
  const rows = mats.map((m) => {
    const svg = readFileSync(`dist/svg/${file}--${m}.svg`, 'utf8').replace(/<\?xml[^?]*\?>\s*/, '');
    return `<div class="c"><div class="art">${svg}</div><span>${m}</span></div>`;
  }).join('');
  return `<section><h3>${label}</h3><div class="g">${rows}</div></section>`;
}).join('');
writeFileSync('C:\\Users\\Maxim\\AppData\\Local\\Temp\\opencode\\materials-sheet.html',
  `<!doctype html><html><head><style>
  body{margin:0;background:#15161b;color:#ddd;font:600 11px system-ui;padding:16px}
  h3{margin:16px 6px 8px;font-size:12px;text-transform:uppercase;letter-spacing:.12em;color:#9aa}
  .g{display:flex;flex-wrap:wrap;gap:10px}
  .c{display:flex;flex-direction:column;gap:4px;align-items:center}
  .art{background:#f4f2ec;border-radius:8px;padding:8px}
  .art svg{width:120px;height:auto;display:block}
  .c span{opacity:.55;font-weight:400}
</style></head><body>${cells}</body></html>`);
console.log('materials sheet written');
