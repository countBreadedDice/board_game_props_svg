#!/usr/bin/env node
/**
 * kaiju-export.mjs — rasterize a representative slice of the library into
 * Kaiju-consumbable assets: PNG sprites (transparent, 4x for texture use)
 * + sprite.json manifest. (The meshes come from scripts/kaiju-mesh.mjs.)
 *
 * Uses headless Chromium (Edge/Chrome via screenshot.mjs) — deterministic,
 * no dependencies. Full 612-asset export is expensive; the default is a
 * curated "starter pack" (~30 sprites). `--all` does everything.
 *
 * Output: dist/kaiju/sprites/<category>__<name>.png + dist/kaiju/sprite.json
 */
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const OUT = join(DIST, 'kaiju');
const all = process.argv.includes('--all');

const manifest = JSON.parse(readFileSync(join(DIST, 'manifest.json'), 'utf8')).assets;

const pick = (id) => manifest.find((a) => a.id === id);
const CURATED = [
  'd6-iso--minimal', 'd4-iso--minimal', 'd8-iso--minimal', 'd2-iso--minimal', 'd3-iso--minimal',
  'd10-solid--minimal', 'd12-solid--minimal', 'd20-solid--minimal', 'd100-solid--minimal',
  'face-1--minimal', 'face-6--minimal',
  'd6-iso--bone', 'd6-iso--obsidian', 'd6-iso--brass', 'd20-solid--jade', 'd10-solid--ruby',
  'resource--minimal', 'action--minimal', 'character--minimal', 'equipment--minimal', 'card-back--minimal',
  'scene--minimal', 'duel--minimal', 'mystic--minimal', 'mini-card--minimal',
  'meeple--minimal', 'knight--minimal', 'standee--minimal',
  'coin--minimal', 'cube--minimal', 'chip-bob--minimal', 'gem-pulse--minimal',
];

const list = all ? manifest : CURATED.map(pick).filter(Boolean);
mkdirSync(join(OUT, 'sprites'), { recursive: true });

const entryOf = (a) => {
  const [w, h] = (a.dims || '').split(' x ').map((s) => parseFloat(s));
  const mmW = Number.isFinite(w) ? w : 25, mmH = Number.isFinite(h) ? h : 25;
  const scale = 4; // 4x raster for texture quality
  return { ...a, mmW, mmH, pxW: Math.min(1024, Math.round(mmW * 4 * scale)), pxH: Math.min(1024, Math.round(mmH * 4 * scale)) };
};

const shots = [];
for (const a of list.map(entryOf)) {
  const src = join(DIST, a.file);
  if (!existsSync(src)) { console.warn('skip missing', a.file); continue; }
  const key = a.id.replace(/--/g, '__');
  const png = join(OUT, 'sprites', `${key}.png`);
  // rasterize at exactly the pixel size (window = svg intrinsic mm * 4px/mm * scale)
  const r = spawnSync(process.execPath, [
    join(ROOT, '.opencode/skills/svg-art-production/scripts/screenshot.mjs'), src,
    '--out', png, '--window', `${Math.min(1024, Math.round(a.pxW / 4 * 4))},${Math.min(1024, Math.round(a.pxH / 4 * 4))}`,
    '--scale', '4', '--transparent', '--timeout', '30000',
  ], { encoding: 'utf8' });
  if (r.status !== 0) { console.warn('failed', a.id, (r.stderr || r.stdout || '').trim().slice(0, 160)); continue; }
  shots.push({ key: a.id, png: `sprites/${key}.png`, px: [Math.min(1024, a.pxW), Math.min(1024, a.pxH)], mm: [a.mmW, a.mmH], category: a.category, theme: a.theme.id, material: a.material || null });
}

const spriteIndex = {
  generator: 'scripts/kaiju-export.mjs',
  note: 'PNG sprites (4x, transparent) + OBJ meshes in dist/kaiju/meshes. Pair sprite textures with dice.json face groups (face_<value>) in the Kaiju editor. Rasterization requires a local Edge/Chrome.',
  count: shots.length,
  sprites: shots,
};
writeFileSync(join(OUT, 'sprite.json'), JSON.stringify(spriteIndex, null, 2));
console.log(`  kaiju export : ${shots.length} sprites → dist/kaiju/sprites/ + sprite.json`);
