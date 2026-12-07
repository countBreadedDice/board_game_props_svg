import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** Load every theme JSON in tokens/themes/. */
export function loadThemes(root) {
  const dir = join(root, 'tokens', 'themes')
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const t = JSON.parse(readFileSync(join(dir, f), 'utf8'))
      t.id = t.id || f.replace(/\.json$/, '')
      return t
    })
}

/** Load material packs (surface treatments for dice/props) from tokens/materials/. */
export function loadMaterials(root) {
  const dir = join(root, 'tokens', 'materials')
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      const m = JSON.parse(readFileSync(join(dir, f), 'utf8'))
      m.id = m.id || f.replace(/\.json$/, '')
      return m
    })
}

/** Convert a theme's style map into an inline CSS declaration string.
 *  Injected into each SVG root's style attribute, which scopes the
 *  custom properties to that file (no leakage when inlined in HTML). */
export function themeVars(theme) {
  return Object.entries(theme.style)
    .map(([k, v]) => `${k}:${v}`)
    .join(';')
}
