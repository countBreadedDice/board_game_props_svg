import { readFileSync, writeFileSync } from 'node:fs';

const keys = ['d4', 'd8', 'd12', 'd20'];
const themes = ['minimal', 'dark-fantasy', 'scifi'];
const cell = (k, t) => {
  const p = `dist/svg/dice/${k}-solid--${t}.svg`;
  try {
    const svg = readFileSync(p, 'utf8').replace(/<\?xml[^?]*\?>\s*/, '');
    return `<div class="c">${svg}<span>${k} · ${t}</span></div>`;
  } catch { return `<div class="c err">${k}--${t} MISSING</div>`; }
};
const cells = keys.map((k) => themes.map((t) => cell(k, t)).join('')).join('\n');
writeFileSync('C:\\Users\\Maxim\\AppData\\Local\\Temp\\opencode\\solid-sheet.html',
  `<!doctype html><html><head><style>
  body{margin:0;background:#101014;color:#ddd;font:500 12px system-ui}
  .g{display:grid;grid-template-columns:repeat(3,220px);gap:12px;padding:18px}
  .c{background:#1d2027;border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:4px;align-items:center}
  .c svg{width:180px;height:auto}
  .c span{opacity:.5}
  .err{color:#f66}
</style></head><body><div class="g">${cells}</div></body></html>`);
console.log('solid sheet written');
