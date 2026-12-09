/**
 * a11y.mjs — accessible SVG stamping.
 *
 * Every emitted asset is CONTENT (a prop), not chrome, so its root gets
 * role="img" plus a <title> as the first element child: that pair is what
 * gives an SVG a stable accessible name in browsers and screen readers.
 *
 * Titles come from the manifest catalog (data-title → manifest.title), so the
 * template metadata stays the single source of truth and generated assets
 * (nets, 3D renders, boards, print sheets) are covered by the same rule.
 */

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * Return the SVG markup with role="img" + a leading <title>.
 * Idempotent: markup that already has a root-level title is returned unchanged.
 */
export function withA11y(markup, title) {
  if (!title) return markup
  const rootM = markup.match(/<svg\b[^>]*>/)
  if (!rootM) return markup
  const after = markup.slice(rootM.index + rootM[0].length)
  // only a title that is the first element child counts (nested <svg>s have their own)
  if (/^\s*(?:<!--[\s\S]*?-->\s*)*<title\b[^>]*>/.test(after)) return markup
  const open = /\brole=/.test(rootM[0])
    ? rootM[0]
    : rootM[0].replace(/^<svg\b/, '<svg role="img"')
  return markup.replace(rootM[0], () => `${open}\n  <title>${esc(title)}</title>`)
}
