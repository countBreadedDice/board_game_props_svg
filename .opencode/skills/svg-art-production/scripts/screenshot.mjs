#!/usr/bin/env node
/**
 * screenshot.mjs — headless visual capture for SVG/HTML review. Zero dependencies.
 *
 * Usage:
 *   node screenshot.mjs <file-or-url> [--out shot.png] [--window 1280,800]
 *                                          [--scale 1] [--timeout 45000] [--transparent]
 *
 * Auto-detects Edge/Chrome/Chromium. Override with env SVG_BROWSER_BIN.
 * READ the resulting PNG — visual verification is part of the pipeline, not optional.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { platform } from 'node:os';

const argv = process.argv.slice(2);
const flag = (name, dflt) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : dflt; };
const positional = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
const target = positional[0];
if (!target) { console.error('usage: node screenshot.mjs <file-or-url> [--out f] [--window WxH] [--scale N] [--transparent]'); process.exit(2); }

const out = resolve(flag('out', 'screenshot.png'));
const [w, h] = String(flag('window', '1280,800')).split(',');
const scale = flag('scale', '1');
const timeout = Number(flag('timeout', '45000'));
const virtualTime = flag('virtual-time', null); // ms of virtual clock to fast-forward — captures animation frames at deterministic phases
const transparent = argv.includes('--transparent') || target.split(/[?#]/)[0].endsWith('.svg');

const env = process.env;
const candidatesByPlatform = {
  win32: [
    env['ProgramFiles(x86)'] && join(env['ProgramFiles(x86)'], 'Microsoft/Edge/Application/msedge.exe'),
    env['ProgramFiles'] && join(env['ProgramFiles'], 'Microsoft/Edge/Application/msedge.exe'),
    env['LOCALAPPDATA'] && join(env['LOCALAPPDATA'], 'Microsoft/Edge/Application/msedge.exe'),
    env['ProgramFiles'] && join(env['ProgramFiles'], 'Google/Chrome/Application/chrome.exe'),
  ],
  darwin: [
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ],
  linux: ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'microsoft-edge', 'microsoft-edge-stable'],
};

function findBrowser() {
  if (env.SVG_BROWSER_BIN) return env.SVG_BROWSER_BIN;
  for (const c of candidatesByPlatform[platform()] ?? []) {
    if (!c) continue;
    if (c.includes('/') || c.includes('\\')) { if (existsSync(c)) return c; continue; }
    const probe = spawnSync(c, ['--version'], { timeout: 8000 });
    if (!probe.error) return c;
  }
  return null;
}

const bin = findBrowser();
if (!bin) {
  console.error('screenshot: no Edge/Chrome/Chromium found (set SVG_BROWSER_BIN)');
  process.exit(1);
}

const base = target.replace(/[?#].*$/, '');
const query = target.slice(base.length);
const url = /^[a-z]+:\/\//i.test(target)
  ? target
  : 'file:///' + resolve(base).replace(/\\/g, '/') + query;

const args = [
  '--headless',
  '--disable-gpu',
  '--hide-scrollbars',
  `--force-device-scale-factor=${scale}`,
  `--window-size=${w},${h}`,
  `--screenshot=${out}`,
];
if (transparent) args.push('--default-background-color=00000000');
if (virtualTime !== null) args.push(`--virtual-time-budget=${virtualTime}`);
args.push(url);

const res = spawnSync(bin, args, { timeout });
if (res.error) { console.error(`screenshot failed: ${res.error.message}`); process.exit(1); }
if (!existsSync(out)) {
  console.error('screenshot failed: browser produced no file.');
  console.error(String(res.stderr || '').slice(0, 400));
  process.exit(1);
}
console.log(`screenshot → ${out}`);
