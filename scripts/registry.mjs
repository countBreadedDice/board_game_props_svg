#!/usr/bin/env node
/**
 * registry.mjs — generates a shadcn-compatible component registry.
 *
 *   dist/registry.json        index (shadcn registry schema)
 *   dist/r/<name>.json        item: { files: [{ path, content: <JSX> }] }
 *
 * Each registry item is one prop (default theme) exported as a JSX component
 * whose theme flows through a `themeVars` prop — partial overrides of the CSS
 * custom properties, exactly the library's own theming mechanism.
 *
 * Install:  npx shadcn@latest add <base-url>/r/<name>.json
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const DEFAULT_THEME = process.env.BGP_REGISTRY_THEME || 'minimal'
const BASE_URL = process.env.BGP_SITE_BASE || 'https://countBreadedDice.github.io/board_game_props_svg'

/** kebab-case SVG attributes → camelCase (React rule); data-/aria-/xmlns exempt. */
function camelAttrs(s) {
  return s.replace(/(\s)((?!data-|aria-|xml)[a-z]+(?:-[a-z]+)+)=/g,
    (m, sp, name) => sp + name.replace(/-(\w)/g, (_, c) => c.toUpperCase()) + '=')
}

/** Convert one built SVG asset into a JSX component source file. */
function svgToJsx(svg, { componentName, title }) {
  let s = svg
  s = s.replace(/^<\?xml[^?]*\?>\s*/m, '')
  s = s.replace(/<!--[\s\S]*?-->/g, '')

  // <style> content becomes a JSX template-literal child
  s = s.replace(/<style>([\s\S]*?)<\/style>/, (m, css) =>
    '<style>{`' + css.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`}</style>')

  s = camelAttrs(s)

  const rootM = s.match(/<svg\b[^>]*>/)
  if (!rootM) throw new Error('no svg root in asset')
  let root = rootM[0]

  const vars = {}
  const styleM = root.match(/style="([^"]*)"/)
  if (styleM) {
    for (const pair of styleM[1].split(';')) {
      const i = pair.indexOf(':')
      if (i > 0) vars[pair.slice(0, i).trim()] = pair.slice(i + 1).trim()
    }
    root = root.replace(/\s*style="[^"]*"/, '')
  }
  const classM = root.match(/class="([^"]*)"/)
  if (classM) {
    root = root.replace(/class="[^"]*"/,
      `className={${JSON.stringify(classM[1] + ' ')} + (props.className ?? '')}`)
  }
  // spread first, explicit merges after: consumers add classes/props, never lose base hooks
  root = root.replace(/>$/, ' {...props} style={{ ...THEME, ...themeVars }}>')
  s = s.replace(rootM[0], root)
  // inner elements: class= must become className= too, or React drops the hook
  // and the scoped <style> rules stop matching
  s = s.replace(/\bclass="/g, 'className="')

  const themeLines = Object.entries(vars)
    .map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`)
    .join('\n')

  return `// Board Game Props · ${title}
// 1 user unit = 1 mm · themed via CSS custom properties. Override per instance:
//   <${componentName} themeVars={{ "--gold": "#ff0000" }} className="size-10" />
const THEME = {
${themeLines}
}

export function ${componentName}({ themeVars = {}, ...props }) {
  return (
${s.split('\n').map((l) => '    ' + l).join('\n')}
  )
}
`
}

const pascal = (kebab) => kebab
  .split(/[^a-zA-Z0-9]+/).filter(Boolean)
  .map((w) => w[0].toUpperCase() + w.slice(1)).join('')

/**
 * @param {string} DIST       dist dir
 * @param {Array}  manifest   asset entries
 * @returns {{items: Array, file: string, baseUrl: string, theme: string}}
 */
export function generateRegistry(DIST, manifest) {
  mkdirSync(join(DIST, 'r'), { recursive: true })
  const suffix = `--${DEFAULT_THEME}`

  const props = manifest.filter((a) => a.category !== 'print' && a.id.endsWith(suffix))
  const items = []
  for (const asset of props) {
    const name = asset.id.slice(0, -suffix.length)
    const svg = readFileSync(join(DIST, asset.file), 'utf8')
    const componentName = 'Bgp' + pascal(name)
    const path = `components/bgp/${name}.jsx`
    const item = {
      name,
      type: 'registry:component',
      title: asset.title,
      description: `Board-game prop “${asset.title}” (${asset.category}${asset.dims ? ', ' + asset.dims : ''}). `
        + 'SVG with mm-unit viewBox; theme via CSS custom properties, override with the themeVars prop.',
      homepage: BASE_URL,
      files: [{ type: 'registry:file', path, content: svgToJsx(svg, { componentName, title: asset.title }) }],
    }
    writeFileSync(join(DIST, 'r', `${name}.json`), JSON.stringify(item, null, 2))
    items.push({
      name,
      type: 'registry:component',
      title: asset.title,
      description: item.description,
      files: [{ type: 'registry:file', path }],
    })
  }

  const index = {
    $schema: 'https://ui.shadcn.com/schema/registry.json',
    name: 'board-game-props',
    homepage: BASE_URL,
    description: 'Production SVG board-game props — cards, dice, pawns, tokens, animated chips — as installable React components.',
    items,
  }
  writeFileSync(join(DIST, 'registry.json'), JSON.stringify(index, null, 2))

  console.log(`  registry      : ${items.length} components → dist/registry.json + dist/r/*.json (default theme: ${DEFAULT_THEME})`)
  return { items, theme: DEFAULT_THEME, baseUrl: BASE_URL }
}
