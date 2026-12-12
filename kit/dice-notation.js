/**
 * dice-notation.js — tabletop dice notation, parsed and formatted.
 * Pure logic: no DOM, no RNG. "2d6 + 1d20 - 1" → two d6, one d20, −1.
 */

/**
 * parseDiceNotation("2d6+d20-1") →
 *   { groups: [{ faces, count }], constant, dice, error }
 * Terms may be separated by + or −; whitespace and case are ignored.
 */
export function parseDiceNotation(input) {
  const src = String(input == null ? '' : input).replace(/\s+/g, '').toLowerCase();
  const out = { groups: [], constant: 0, dice: 0, error: false };
  if (!src) { out.error = true; return out; }

  const term = /([+-]?)(?:(\d*)d(\d+)|(\d+))/g;
  let last = 0;
  let m;
  while ((m = term.exec(src))) {
    if (m.index !== last) { out.error = true; break; }
    if (last > 0 && !m[1]) { out.error = true; break; } // terms must be joined by + or −
    last = term.lastIndex;
    const sign = m[1] === '-' ? -1 : 1;
    if (m[4] !== undefined) {
      out.constant += sign * Number(m[4]);
      continue;
    }
    if (m[1] === '-') { out.error = true; continue; } // no negative dice counts
    const count = m[2] === '' ? 1 : Number(m[2]);
    const faces = Number(m[3]);
    if (!(count > 0) || !(faces >= 2)) { out.error = true; continue; }
    const same = out.groups.find((g) => g.faces === faces);
    if (same) same.count += count;
    else out.groups.push({ faces, count });
    out.dice += count;
  }
  if (last !== src.length) out.error = true;
  if (!out.groups.length && !out.constant) out.error = true;
  return out;
}

/** formatDiceNotation(groups, constant) → canonical "2d6 + d20 - 1". */
export function formatDiceNotation(groups, constant = 0) {
  let s = '';
  for (const g of groups || []) {
    if (s) s += ' + ';
    s += (g.count > 1 ? g.count : '') + 'd' + g.faces;
  }
  if (constant) s += (constant > 0 ? ' + ' : ' - ') + Math.abs(constant);
  return s;
}
