// validate registry outputs structurally (no JSX transpiler needed)
import { readFileSync } from 'node:fs';

const idx = JSON.parse(readFileSync('dist/registry.json', 'utf8'));
let n = 0;
for (const it of idx.items) {
  const item = JSON.parse(readFileSync(`dist/r/${it.name}.json`, 'utf8'));
  const c = item.files[0].content;
  const checks = [
    [c.includes(`export function Bgp`), 'export fn'],
    [c.includes('const THEME = {'), 'theme map'],
    [c.includes('themeVars = {}'), 'themeVars prop'],
    [/className=\{/.test(c), 'className merge'],
    [/style=\{\{ \.\.\.THEME, \.\.\.themeVars \}\}/.test(c), 'style merge'],
    [!c.includes('class='), 'no bare class attr'],
    [!c.includes('stroke-width='), 'no kebab attrs'],
    [!c.includes('{{THEME_VARS}}'), 'no placeholder leak'],
    [!c.includes('<!--'), 'no xml comments'],
    [!c.includes('<?xml'), 'no xml decl'],
    [(c.match(/\{/g) || []).length === (c.match(/\}/g) || []).length, 'brace balance'],
  ];
  for (const [ok, label] of checks) {
    if (!ok) console.error(`FAIL ${it.name}: ${label}`), process.exitCode = 1;
  }
  n++;
}
console.log(`registry: index + ${n} items structurally clean`);
