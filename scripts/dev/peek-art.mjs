import { readFileSync } from 'node:fs';

const a = readFileSync('kit/art.js', 'utf8');
const i = a.indexOf('"d6-iso"');
const j = a.indexOf('",\n', i + 10); // entry end
const seg = a.slice(i, i + 3000);
console.log('--- d6-iso entry checks ---');
console.log('has <style>:', seg.includes('<style>'));
console.log('has .body rule:', seg.includes('.body'));
console.log('has shade-left:', seg.includes('shade-left'));
console.log('has url(#die-shadow):', seg.includes('url(#die-shadow'));
console.log('style attr vars start:', (seg.match(/style="([^"]{0,80})/) || [])[1]);
console.log('--- first 900 chars after root tag ---');
console.log(seg.slice(480, 1400));
