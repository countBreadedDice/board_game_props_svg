#!/usr/bin/env node
/**
 * kaiju-mesh.mjs — export the dice solids as Wavefront OBJ meshes for Kaiju.
 *
 * The vertices are the SAME exact tables the nets and 3D renders use, so a
 * printed paper d10 and a Vulkan-rendered d10 are literally the same solid.
 * Each face becomes a named OBJ group (g face_<value>) with planar UVs, so a
 * number/pip texture atlas can map 1:1 per face in the Kaiju editor, and the
 * JSON sidecar tells the Go side which face group reads as which value —
 * physics tumbles, Session decides, renderer aligns.
 *
 * Output: dist/kaiju/meshes/<key>.obj + dist/kaiju/meshes/dice.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOLIDS, getFaces, faceNormals } from './lib/polyhedra.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'dist', 'kaiju', 'meshes');

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (v) => Math.hypot(...v);
const unit = (v) => v.map((x) => x / len(v));

/** Cube isn't a SOLIDS entry (d6 art is template-based) — define it here. */
SOLIDS.d6 = {
  verts: () => [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
  faces: () => [[0, 1, 2, 3], [7, 6, 5, 4], [4, 5, 1, 0], [3, 2, 6, 7], [1, 5, 6, 2], [0, 4, 7, 3]],
  oppositeSum: 7,
};

function faceValues(solid, faces, normals) {
  const F = faces.length;
  const val = new Array(F).fill(0);
  const used = new Set();
  let k = 1;
  for (let i = 0; i < F; i++) for (let j = i + 1; j < F; j++) {
    if (dot(normals[i], normals[j]) < -0.999 && !val[i] && !val[j]) {
      val[i] = k; val[j] = solid.oppositeSum - k; used.add(k); used.add(solid.oppositeSum - k); k++;
    }
  }
  for (let i = 0; i < F; i++) if (!val[i]) { while (used.has(k)) k++; val[i] = k; used.add(k); }
  return val;
}

/** Rebuild OBJ: per-face groups, planar UVs; normals omitted (flat shading
 *  recomputed by importers; per-face groups keep values addressable). */
function objFull(key) {
  const solid = SOLIDS[key];
  const V = solid.verts();
  const faces = getFaces(solid);
  const normals = faceNormals(solid);
  const values = faceValues(solid, faces, normals);
  const maxR = Math.max(...V.map(len));
  const W = V.map((v) => v.map((x) => x / maxR));

  const parts = [`# ${key} — unit-radius exact solid from scripts/kaiju-mesh.mjs`];
  W.forEach((v) => parts.push(`v ${v.map((x) => x.toFixed(5)).join(' ')}`));

  const meta = [];
  let vt = 0;
  faces.forEach((f, fi) => {
    const cen = f.map((i) => W[i]).reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]).map((x) => x / f.length);
    const n = normals[fi];
    const e1 = unit(sub(W[f[0]], cen));
    const e2 = cross(n, e1);
    const uv = f.map((i) => [dot(sub(W[i], cen), e1), dot(sub(W[i], cen), e2)]);
    const span = Math.max(...uv.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1]))), 1e-6);
    uv.forEach((pair) => parts.push('vt '
      + (0.5 + (pair[0] / (2 * span)) * 0.96).toFixed(4) + ' '
      + (0.5 + (pair[1] / (2 * span)) * 0.96).toFixed(4)));
    parts.push(`g face_${values[fi]}`);
    parts.push(`f ${f.map((vi, k) => `${vi + 1}/${vt + k + 1}`).join(' ')}`);
    vt += f.length;
    meta.push({ value: values[fi], group: `face_${values[fi]}`, normal: n.map((x) => +x.toFixed(4)) });
  });
  return { obj: parts.join('\n') + '\n', faces: meta };
}

mkdirSync(OUT, { recursive: true });
const index = {};
for (const key of ['d4', 'd6', 'd8', 'd10', 'd12', 'd20']) {
  const { obj, faces } = objFull(key);
  writeFileSync(join(OUT, `${key}.obj`), obj);
  index[key] = { obj: `meshes/${key}.obj`, faces, oppositeSum: SOLIDS[key].oppositeSum };
}
writeFileSync(join(OUT, 'dice.json'), JSON.stringify(index, null, 2));
console.log('  kaiju meshes : dist/kaiju/meshes/{d4,d6,d8,d10,d12,d20}.obj + dice.json');
