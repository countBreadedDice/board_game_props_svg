import { readFileSync, writeFileSync } from 'node:fs';

const out = 'C:\\Users\\Maxim\\AppData\\Local\\Temp\\opencode';
const src = readFileSync('dist/svg/animated/coin-spin--minimal.svg', 'utf8');

// variant A: no animations at all
writeFileSync(`${out}\\coin-a.svg`, src.replace(/animation:[^;}]+[;}]/g, ''));
// variant B: animations stripped from the spin <g> only via display:none on style? -> instead: remove transform-box/origin lines
writeFileSync(`${out}\\coin-b.svg`, src.replace(/transform-box: fill-box;\s*/g, ''));
// control: chip-bob solo
writeFileSync(`${out}\\chip-ctrl.svg`, readFileSync('dist/svg/animated/chip-bob--minimal.svg', 'utf8'));
console.log('variants written');
