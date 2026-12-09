#!/usr/bin/env node
/**
 * check-html-a11y.mjs — static accessibility audit for the demo pages.
 *
 * Not a replacement for axe/Lighthouse in a real browser, but it encodes the
 * structural rules those tools would flag first and that are cheap to keep:
 * language/title, one h1, a main landmark, sane heading order, labeled form
 * controls, named buttons and named non-native button roles.
 *
 * Usage: node check-html-a11y.mjs [file.html ...]   (default: the four kit demos)
 * Exit: 0 clean · 1 issues · 2 usage
 */
import { readFileSync } from 'node:fs'

const files = process.argv.length > 2
  ? process.argv.slice(2)
  : ['kit/play.html', 'kit/table.html', 'kit/duel.html', 'kit/scrub.html']

let bad = 0
for (const f of files) {
  let html
  try { html = readFileSync(f, 'utf8') } catch {
    console.log(`${f}: cannot read file`)
    bad++
    continue
  }
  const issues = []
  const add = (m) => issues.push(m)

  if (!/<html\b[^>]*\blang="[^"]+"/.test(html)) add('root <html> has no lang')
  if (!/<title>\s*\S[\s\S]*?<\/title>/.test(html)) add('missing non-empty <title>')
  if (!/<main\b/.test(html)) add('no <main> landmark')

  const h1 = (html.match(/<h1\b/g) || []).length
  if (h1 !== 1) add(`expected exactly one <h1>, found ${h1}`)
  const levels = [...html.matchAll(/<h([1-6])\b/g)].map((m) => Number(m[1]))
  for (let i = 1; i < levels.length; i++) {
    if (levels[i] > levels[i - 1] + 1) add(`heading jump h${levels[i - 1]} → h${levels[i]}`)
  }

  // form controls need a name: aria-label(ledby), a wrapping <label>, or label[for]
  for (const m of html.matchAll(/<(input|select|textarea)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
    const [tag, kind, attrs] = [m[1], m[2].match(/\btype="([^"]+)"/)?.[1], m[2]]
    if (kind === 'hidden') continue
    if (/\baria-label(?:ledby)?=/.test(attrs)) continue
    const id = attrs.match(/\bid="([^"]+)"/)?.[1]
    if (id && new RegExp(`<label\\b[^>]*\\bfor="${id}"`).test(html)) continue
    const before = html.slice(0, m.index)
    if (before.lastIndexOf('<label') > before.lastIndexOf('</label>')) continue
    add(`<${tag}${kind ? ` type="${kind}"` : ''}> has no label or aria-label`)
  }

  for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
    const text = m[2].replace(/<[^>]+>/g, '').replace(/&[a-z]+;|\s/gi, '')
    if (!text && !/\baria-label=/.test(m[1])) add(`<button> without an accessible name: ${m[2].trim().slice(0, 40)}`)
  }

  // non-native interactive elements must be named (and keyboard-operable by convention)
  for (const m of html.matchAll(/<([a-zA-Z][\w-]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*\brole="(button|link|checkbox|switch)"(?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
    if (m[1].toLowerCase() === 'button' || m[1].toLowerCase() === 'a') continue
    if (!/\baria-label=/.test(m[2])) add(`<${m[1]} role="${m[3]}"> has no aria-label`)
  }

  for (const m of html.matchAll(/<img\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/g)) {
    if (!/\balt=/.test(m[1])) add('<img> without alt')
  }

  if (issues.length) {
    bad += issues.length
    console.log(f)
    for (const i of issues) console.log(`  ${i}`)
  }
}

console.log(`\ncheck-html-a11y: ${files.length} pages — ${bad} issue${bad === 1 ? '' : 's'}`)
process.exit(bad ? 1 : 0)
