import { readFileSync, writeFileSync } from 'node:fs';

let svg = readFileSync('dist/svg/dice/d20-net--bw-pnp.svg', 'utf8');
svg = svg.replace(/viewBox="[^"]*" width="[^"]*" height="[^"]*"/, 'viewBox="24 24 26 20" width="260mm" height="200mm"');
writeFileSync('C:\\Users\\Maxim\\AppData\\Local\\Temp\\opencode\\zoomtest.svg', svg);
console.log('wrote zoom test');
