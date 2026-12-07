#!/usr/bin/env node
/**
 * check-svg.mjs — mechanical SVG validator for production libraries. Zero dependencies.
 *
 * Usage:
 *   node check-svg.mjs <dir|file.svg> [--templates] [--quiet]
 *
 *   --templates  allow {{PLACEHOLDER}} tokens (for src/ template directories)
 *   --quiet      print only the summary line
 *
 * Checks (errors break strict parsers or renderers; warnings break conventions):
 *   ERROR  illegal "--" inside comments | unresolved placeholders | unescaped "&"
 *   ERROR  tag mismatch / unclosed tags | duplicate ids | dangling #references
 *   ERROR  missing svg xmlns
 *   WARN   missing viewBox/width/height, no CSS vars on root, no data-* catalog attrs
 *
 * Exit: 0 clean · 1 errors · 2 usage
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const quiet = argv.includes('--quiet');
const allowPlaceholders = argv.includes('--templates');
const target = argv.find((a) => !a.startsWith('--'));
if (!target || !existsSync(target)) {
  console.error('usage: node check-svg.mjs <dir|file.svg> [--templates] [--quiet]');
  process.exit(2);
}

const files = [];
if (statSync(target).isFile()) files.push(target);
else (function walk(dir) {
  for (const e of readdirSync(dir)) {
    if (e === 'node_modules' || e.startsWith('.')) continue;
    const p = join(dir, e);
    statSync(p).isDirectory() ? walk(p) : e.endsWith('.svg') && files.push(p);
  }
})(target);

let errCount = 0;
let warnCount = 0;
const lines = [];

for (const f of files) {
  const src = readFileSync(f, 'utf8');
  const issues = [];
  const lineOf = (idx) => src.slice(0, idx).split('\n').length;
  const err = (idx, m) => issues.push([lineOf(idx), 'error', m]);
  const warn = (idx, m) => issues.push([lineOf(idx), 'warn ', m]);

  // comments (and everything else) evaluated on comment-free "code"
  const code = src.replace(/<!--[\s\S]*?-->/g, (m) => {
    if (m.slice(4, -3).includes('--')) err(m.index, 'comment contains "--" — illegal XML, breaks strict parsers (SVGO/resvg)');
    return ' '.repeat(m.length);
  });

  if (!allowPlaceholders && /\{\{[A-Z_]+\}\}/.test(code)) {
    err(code.search(/\{\{[A-Z_]+\}\}/), 'unresolved {{PLACEHOLDER}} in an output file (run the build)');
  }
  for (const m of code.matchAll(/&(?!(?:[a-zA-Z][a-zA-Z0-9]*|#\d+|#x[0-9a-fA-F]+);)/g)) {
    err(m.index, 'unescaped "&" — write &amp;');
  }

  // tag balance (tolerant: quoted attr values may contain >; unquoted chars exclude /
  // so the self-closing "/>" is never swallowed by the attribute group)
  const stack = [];
  let broken = false;
  for (const m of code.matchAll(/<(\/?)([A-Za-z][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'/])*)(\/?)>/g)) {
    const [, closing, name, , selfClose] = m;
    if (closing) {
      const top = stack.pop();
      if (top === undefined) { err(m.index, `stray closing tag </${name}> (nothing open)`); broken = true; break; }
      if (top !== name) { err(m.index, `tag mismatch: </${name}> while <${top}> was open`); broken = true; break; }
    } else if (!selfClose) stack.push(name);
  }
  if (!broken && stack.length) err(0, `unclosed tags: ${stack.join(', ')}`);

  // root element conventions
  const rootM = code.match(/<svg\b[^>]*>/);
  if (!rootM) err(0, 'no <svg> root element');
  else {
    const root = rootM[0];
    const at = rootM.index;
    if (!root.includes('xmlns="http://www.w3.org/2000/svg"')) err(at, 'root missing svg xmlns');
    if (!root.includes('viewBox=')) warn(at, 'root missing viewBox');
    if (!root.includes('width=')) warn(at, 'root missing width/height (no intrinsic size)');
    if (!/style="[^"]*({{[A-Z_]+}}|--[\w-]+:)/.test(root) && !/data-category="print"/.test(root)) {
      warn(at, 'root style carries no CSS custom properties or placeholder (unthemeable?)');
    }
    if (!/data-(category|type)=/.test(root)) warn(at, 'root lacks data-category/data-type catalog attributes');
  }

  // ids: uniqueness + reference integrity
  const ids = [...code.matchAll(/\bid="([^"]+)"/g)];
  const idset = new Set(ids.map((m) => m[1]));
  const seen = new Set();
  for (const m of ids) {
    if (seen.has(m[1])) err(m.index, `duplicate id "${m[1]}"`);
    seen.add(m[1]);
  }
  for (const m of code.matchAll(/href="#([^"]+)"/g)) {
    if (!idset.has(m[1])) err(m.index, `dangling href="#${m[1]}"`);
  }
  for (const m of code.matchAll(/url\(["']?#([^"')]+)["']?\)/g)) {
    if (!idset.has(m[1])) err(m.index, `dangling url(#${m[1]})`);
  }

  const fe = issues.filter((i) => i[1] === 'error').length;
  const fw = issues.length - fe;
  errCount += fe;
  warnCount += fw;
  if (issues.length && !quiet) {
    lines.push(`${f}`);
    for (const [ln, kind, msg] of issues) lines.push(`  ${kind} L${ln}: ${msg}`);
  }
}

for (const l of lines) console.log(l);
console.log(`\ncheck-svg: ${files.length} files — ${errCount} errors, ${warnCount} warnings`);
process.exit(errCount ? 1 : 0);
