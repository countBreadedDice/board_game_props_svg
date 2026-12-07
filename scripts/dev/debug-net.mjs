import { SOLIDS, getFaces, __debug } from '../lib/polyhedra.mjs';

const key = process.argv[2] || 'd4';
const s = SOLIDS[key];
const V = s.verts();
const F = getFaces(s);
const frames = __debug.faceFrames(V, F);
const adj = __debug.adjacency(F);

console.log('faces:', F.length);
console.log('local f0:', JSON.stringify(frames[0].local.map(p => p.map(x => +x.toFixed(3)))));

for (let root = 0; root < Math.min(1, F.length); root++) {
  const net = __debug.unfoldWithStack(frames, adj, root, false);
  console.log(`\nroot ${root} plane polys:`);
  net.plane.forEach((p, i) => console.log(`  f${i}:`, JSON.stringify(p?.map(q => q.map(x => +x.toFixed(2))))));
  // pairwise SAT details
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
    if (__debug.overlaps(net.plane[i], net.plane[j])) console.log(`  OVERLAP f${i} f${j}`);
  }
  console.log('hasOverlap =', __debug.hasOverlap(net.plane));
}
