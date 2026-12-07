import { readFileSync, writeFileSync } from 'node:fs';

const want = [
  ['new cards', ['event', 'objective', 'monster', 'building', 'reference', 'rules'], 'dark-fantasy'],
  ['landscape', ['scene', 'duel', 'banner'], 'minimal'],
  ['native sizes', ['mini-card', 'mystic'], 'kids'],
  ['pawns', ['knight', 'rabbit', 'wizard', 'standee'], 'minimal'],
  ['tokens', ['star', 'arrow', 'coin', 'cube'], 'dark-fantasy'],
  ['dice new', ['face-1', 'face-6', 'd4-iso', 'd8-iso'], 'minimal'],
];
const cell = (cat, name, theme) => {
  const p = `dist/svg/${cat}/${name}--${theme}.svg`;
  try {
    const svg = readFileSync(p, 'utf8').replace(/<\?xml[^?]*\?>\s*/, '');
    return `<div class="c"><div class="art">${svg}</div><span>${name}</span></div>`;
  } catch { return `<div class="c err">${name} MISSING</div>`; }
};
const groups = want.map(([title, names, theme]) => {
  const cat = title === 'pawns' ? 'pawns' : title === 'tokens' ? 'tokens'
    : title === 'dice new' ? 'dice' : 'cards';
  return `<section><h3>${title} <small>${theme}</small></h3><div class="g">${
    names.map((n) => cell(cat, n, theme)).join('')}</div></section>`;
}).join('');
writeFileSync('C:\\Users\\Maxim\\AppData\\Local\\Temp\\opencode\\expand-sheet.html',
  `<!doctype html><html><head><style>
  body{margin:0;background:#101014;color:#ddd;font:600 12px system-ui;padding:16px}
  h3{margin:18px 6px 8px;font-size:12px;text-transform:uppercase;letter-spacing:.12em;color:#9aa}
  h3 small{color:#667;font-weight:400}
  .g{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end}
  .c{display:flex;flex-direction:column;gap:4px;align-items:center;max-width:150px}
  .art{background:#fff;border-radius:8px;padding:6px}
  .art svg{width:130px;height:auto;display:block}
  .c span{opacity:.5;font-weight:400;text-align:center}
  .err{color:#f66}
</style></head><body>${groups}</body></html>`);
console.log('expansion sheet written');
