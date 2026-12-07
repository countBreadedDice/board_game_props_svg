import { SOLIDS, getFaces, faceNormals } from '../lib/polyhedra.mjs';
import { polyNetSvg } from '../lib/polyhedra.mjs';
import { solidRenderSvg, RENDER_POSES } from '../lib/project3d.mjs';

const s = SOLIDS.d10;
const V = s.verts();
const F = getFaces(s);
console.log('verts:', V.length, 'faces:', F.length);

// planarity + winding of each kite
let bad = 0;
for (const f of F) {
  const pts = f.map((i) => V[i]);
  const n = [0, 1, 2].map((k) => pts[k]);
  const cr = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
  const d = dot(cr, sub(pts[3], pts[0]));
  if (Math.abs(d) > 1e-6) { console.log('NON-COPLANAR', f, d.toExponential(2)); bad++; }
}
console.log('coplanar kites:', bad === 0 ? 'ALL ✓' : `${bad} BAD`);

// opposite pairing check
const N = faceNormals(s);
let pairs = 0;
for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
  if (dot(N[i], N[j]) < -0.999) pairs++;
}
console.log('antipodal pairs (expect 5):', pairs);

// edge lengths consistency per kite
const edgeLen = (f) => f.map((i, k) => Math.hypot(...sub(V[f[(k + 1) % f.length]], V[i])));
console.log('kite 0 edges:', edgeLen(F[0]).map((x) => x.toFixed(3)).join(' '));

// nets + renders
const net = polyNetSvg('d10', '--paper:#fff;--ink:#000');
console.log('d10 net OK, dims:', net.dims);
const net100 = polyNetSvg('d10', '--paper:#fff;--ink:#000', { labels: ['00', '10', '20', '30', '40', '50', '60', '70', '80', '90'] });
console.log('d100 net OK, labels sample:', net100.markup.includes('>00<'));
const sol = solidRenderSvg('d10', '--paper:#fff;--ink:#000', RENDER_POSES.d10);
console.log('d10 solid OK, visible faces:', (sol.match(/class="face"/g) || []).length);
const sol100 = solidRenderSvg('d10', '--paper:#fff;--ink:#000', RENDER_POSES.d10, { labels: ['00', '10', '20', '30', '40', '50', '60', '70', '80', '90'] });
console.log('d100 solid OK:', /class="val"/.test(sol100));

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
