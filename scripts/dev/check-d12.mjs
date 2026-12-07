import { readFileSync } from 'node:fs';

const s = readFileSync('dist/svg/dice/d12-net--bw-pnp.svg', 'utf8');
const texts = [...s.matchAll(/<text class="num" x="([\d.-]+)" y="([\d.-]+)">(\d+)<\/text>/g)];
console.log('num texts:', texts.length);
for (const [, x, y, v] of texts) {
  // face polygon centroids vs text positions: report any text that overlaps a fold line bbox
  const foldHit = [...s.matchAll(/class="fold" x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)"/g)]
    .map(([, fx1, fy1, fx2, fy2]) => [Number(fx1), Number(fy1), Number(fx2), Number(fy2)])
    .some(([fx1, fy1, fx2, fy2]) =>
      Math.hypot(fx2 - fx1, fy2 - fy1) > 10.5 // flag folds longer than edge 12 (=invalid)?
      && Math.abs(Number(x) - (fx1 + fx2) / 2) < 7);
  if (foldHit) console.log(`  text ${v} at ${x},${y} near a suspicious fold`);
}
const foldLens = [...s.matchAll(/class="fold" x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)"/g)]
  .map(([, a, b, c, d]) => Math.hypot(c - a, d - b));
console.log('fold lengths: min', Math.min(...foldLens).toFixed(2), 'max', Math.max(...foldLens).toFixed(2), 'count', foldLens.length, '(expect 11 folds of length 12)');
