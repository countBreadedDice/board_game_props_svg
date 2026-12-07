/**
 * project3d.mjs — build-time baked perspective rendering of the dice solids.
 *
 * Reuses the exact Platonic geometry from polyhedra.mjs: rotate to a camera
 * pose, perspective-project, cull back faces (n·v > 0), sort survivors back-
 * to-front (painter), shade each face from a light vector (structural-black
 * overlay so it works in every theme), stamp face values from the real
 * numbering convention. Output is a static, themed, mm-unit SVG — what the
 * runtime wireframe tools (e.g. svg-3d) can't give us.
 */
import { SOLIDS, getFaces, faceNormals } from './polyhedra.mjs'

const PHI = (1 + Math.sqrt(5)) / 2;

/* ---------- tiny vector/matrix helpers (3×3) ---------- */
const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return (v) => [c * v[0] + s * v[2], v[1], -s * v[0] + c * v[2]]; };
const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return (v) => [v[0], c * v[1] - s * v[2], s * v[1] + c * v[2]]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/* Light direction: upper-left, toward the camera. */
const LIGHT = unit([-0.35, 0.85, 0.55]);

/**
 * Render a solid to camera-space polygons.
 * @returns {{ polys: Array<{pts:[number,number][], shade:number, z:number, centroid:[number,number], scale:number}>, values:number[] }}
 */
export function projectSolid(key, { yaw = 35, pitch = -18, cam = 5, box = 30, labels = null } = {}) {
  const solid = SOLIDS[key];
  const verts = solid.verts();
  const faces = getFaces(solid);
  const R = rotX((pitch * Math.PI) / 180);
  const Y = rotY((yaw * Math.PI) / 180);
  const rot = (v) => R(Y(v));

  const rv = verts.map(rot);
  const values = labels || faceValuesLocal(solid, faces);

  const polys = [];
  faces.forEach((f, fi) => {
    const pts3 = f.map((i) => rv[i]);
    const cen = pts3.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]).map((x) => x / pts3.length);
    const n = unit(cross3(sub3(pts3[1], pts3[0]), sub3(pts3[2], pts3[0]))); // CCW winding → outward
    // backface cull against camera position (0, 0, cam)
    if (dot(n, sub3(cen, [0, 0, cam])) >= 0) return;
    const persp = pts3.map((p) => cam / (cam - p[2]));
    const pts2 = pts3.map((p, i) => [p[0] * persp[i], p[1] * persp[i]]);
    const cPersp = cam / (cam - cen[2]);
    const centroid = [cen[0] * cPersp, cen[1] * cPersp];
    const shade = clamp(0.46 * (1 - Math.max(0, dot(n, LIGHT))) + 0.03, 0, 0.6); // darker = unlit
    polys.push({ pts: pts2, centroid, shade, z: cen[2], scale: cPersp, value: values[fi] });
  });

  // painter: far (small z) first
  polys.sort((a, b) => a.z - b.z);

  // normalize projected extents into the mm box (margin 2 for stroke+shadow)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of polys) for (const [x, y] of p.pts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const span = Math.max(maxX - minX, maxY - minY);
  const s = (box - 4) / span;
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const map = ([x, y]) => [((x - cx) * s + box / 2).toFixed(2), ((y - cy) * s + box / 2).toFixed(2)];
  // projected polygon area (shoelace) so near-edge-on faces don't stamp crushed values
  const area = (pts) => {
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; }
    return Math.abs(a / 2);
  };
  const maxArea = Math.max(...polys.map((p) => area(p.pts)));
  for (const p of polys) {
    p.pts2d = p.pts.map(map);
    p.c2d = map(p.centroid);
    p.small = area(p.pts) < 0.22 * maxArea;
  }
  return { polys, box };
}

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Same convention as polyhedra.faceValues; works for slicing- and explicit-face solids. */
function faceValuesLocal(solid, faces) {
  const normals = faceNormals(solid);
  const F = faces.length;
  const val = new Array(F).fill(0);
  let k = 1;
  for (let i = 0; i < F; i++) for (let j = i + 1; j < F; j++) {
    if (dot(normals[i], normals[j]) < -0.999 && !val[i] && !val[j]) { val[i] = k; val[j] = solid.oppositeSum - k; k++; }
  }
  const used = new Set(val.filter(Boolean));
  for (let i = 0; i < F; i++) if (!val[i]) { while (used.has(k)) k++; val[i] = k; used.add(k); }
  return val;
}

/** Full SVG markup for a 3D render of a solid in a theme. opts.labels overrides face numbering (e.g. d100 percentile). */
export function solidRenderSvg(key, vars, pose = {}, opts = {}) {
  const box = pose.box ?? 30;
  const { polys } = projectSolid(key, { ...pose, box, labels: opts.labels });
  if (!polys.length) throw new Error(`nothing visible for ${key} at this pose`);

  const faces = polys.map((p) => `      <polygon class="face" points="${p.pts2d.join(' ')}"/>
      <polygon class="shade" points="${p.pts2d.join(' ')}" opacity="${p.shade.toFixed(3)}"/>`).join('\n');
  const values = polys.filter((p) => !p.small).map((p) =>
    `      <text class="val" x="${p.c2d[0]}" y="${p.c2d[1]}" font-size="${(2.9 * p.scale * (box / 30)).toFixed(2)}">${p.value}</text>`).join('\n');
  const w = box + 4, h = box + 9; // + ground shadow room

  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- bgg · GENERATED · ${key.toUpperCase()} perspective render — baked at build time by
     scripts/lib/project3d.mjs (rotated Platonic verts, backface culling, painter sort,
     light-dot flat shading via structural-black overlays). Theme-flips automatically:
     faces read the paper variable, values the ink variable. -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}mm" height="${h}mm"
     class="bgg-die bgg-die--${key}-solid" data-category="dice" data-type="${key}-solid"
     data-title="${key.toUpperCase()} (3D render)" data-debug="off" style="${vars}">
  <style>
    .face  { fill: var(--mat-face, var(--paper)); stroke: var(--mat-edge, var(--ink)); stroke-width: .55; stroke-linejoin: round; }
    .shade { fill: var(--mat-shade, #000000); } /* material shade or structural black: darkens in any theme */
    .val   { font-family: var(--font-display); font-weight: 700; fill: var(--mat-pip, var(--ink)); text-anchor: middle; dominant-baseline: central; }
  </style>
  <defs>
    <radialGradient id="die-shadow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="var(--ink)" stop-opacity=".26"/>
      <stop offset="70%" stop-color="var(--ink)" stop-opacity=".08"/>
      <stop offset="100%" stop-color="var(--ink)" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <ellipse cx="${(w / 2).toFixed(2)}" cy="${(h - 3.4).toFixed(2)}" rx="${(box * 0.52).toFixed(2)}" ry="2.6" fill="url(#die-shadow)"/>
  <g id="solid" transform="translate(2 2)">
${faces}
${values}
  </g>
</svg>
`;
}

/** Curated camera poses per solid (tuned visually). */
export const RENDER_POSES = {
  d4: { yaw: 20, pitch: -25, cam: 4.5 },
  d8: { yaw: 38, pitch: -20, cam: 5 },
  d10: { yaw: 24, pitch: -17, cam: 4.2 },
  d12: { yaw: 32, pitch: -14, cam: 5.5 },
  d20: { yaw: 28, pitch: -18, cam: 5 },
};
