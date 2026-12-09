#!/usr/bin/env node
/**
 * check-a11y.mjs — every generated SVG must expose an accessible name.
 *
 * Rule: the root <svg> carries role="img" and a <title> as its first element
 * child (see scripts/lib/a11y.mjs). Nested <svg>s are ignored: only the root
 * is the asset.
 *
 * Usage: node check-a11y.mjs [dir|file.svg]   (default: dist)
 * Exit: 0 clean · 1 missing accessible names · 2 usage
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const target = process.argv[2] || 'dist'
if (!existsSync(target)) {
  console.error(`check-a11y: ${target} not found`)
  process.exit(2)
}

const files = []
if (statSync(target).isFile()) files.push(target)
else (function walk(dir) {
  for (const e of readdirSync(dir)) {
    if (e === 'node_modules' || e.startsWith('.')) continue
    const p = join(dir, e)
    statSync(p).isDirectory() ? walk(p) : e.endsWith('.svg') && files.push(p)
  }
})(target)

let bad = 0
for (const f of files) {
  const code = readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->/g, '')
  const root = code.match(/<svg\b[^>]*>/)
  const after = root ? code.slice(root.index + root[0].length) : ''
  const problem = !root
    ? 'no <svg> root'
    : !/\brole="img"/.test(root[0])
      ? 'root missing role="img"'
      : !/^\s*<title\b[^>]*>[\s\S]*?<\/title>/.test(after)
        ? 'root missing a leading <title>'
        : null
  if (problem) {
    bad++
    console.log(`${f}: ${problem}`)
  }
}

console.log(`check-a11y: ${files.length} SVGs — ${bad} missing an accessible name`)
process.exit(bad ? 1 : 0)
