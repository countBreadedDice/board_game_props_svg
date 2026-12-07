import { readFileSync } from 'node:fs';

const s = readFileSync('dist/print/a4-landscape--dark-fantasy.svg', 'utf8');
const i = s.indexOf('id="cell-0"');
console.log(s.slice(i, i + 700));
