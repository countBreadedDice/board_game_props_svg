/**
 * zones.js — the zone model: named piles with visibility semantics.
 *
 * A zone is plain data ({items, visibility, owner}) so it flows through the
 * journal, structuredClone, replay and the render-plan differ for free.
 * Visibility kinds:
 *   'public'   — everyone sees contents
 *   'owner'    — only the owning seat (hands)
 *   'secret'   — nobody sees contents until revealed (deck)
 *   'revealed' — was private, now shown (revealed card, open table)
 *
 * viewForSeat(zones, seat) is THE operation hidden information reduces to:
 * replace invisible contents with null placeholders that PRESERVE COUNTS —
 * so renderers and opponents can show "4 cards" without ever touching values.
 * Server-side, use this before sending any state to a seat: masking is an
 * authority responsibility, not renderer etiquette.
 */

export function zonesInit(defs) {
  const z = {};
  for (const d of defs) {
    z[d.id] = { items: [], visibility: d.visibility || 'public', owner: d.owner ?? null };
  }
  return z;
}

export function zoneItems(zones, id) {
  if (!zones[id]) throw new Error('no such zone: ' + id);
  return zones[id].items;
}

export function zoneCount(zones, id) { return zoneItems(zones, id).length; }

export function zoneGet(zones, id, index) { return zoneItems(zones, id)[index]; }

export function zoneSet(zones, id, index, item) {
  if (index === 'items') { zones[id].items = item; return; }
  zoneItems(zones, id)[index] = item;
}

export function zoneVisibleTo(zones, id, seat) {
  const z = zones[id];
  if (!z) return false;
  if (z.visibility === 'secret') return false;
  if (z.visibility === 'owner') return seat != null && z.owner === seat;
  return true; // public | revealed
}

/** Move one item between zones (or within, by slot index). Returns the item. */
export function zoneMove(zones, from, to, item, toIndex = -1) {
  const src = zoneItems(zones, from);
  const i = src.indexOf(item);
  if (i < 0) throw new Error(`zoneMove: ${item} not in ${from}`);
  src.splice(i, 1);
  const dst = zoneItems(zones, to);
  if (toIndex >= 0) dst[toIndex] = item; else dst.push(item);
  return item;
}

/** Fisher–Yates inside one zone. */
export function zoneShuffle(rng, zones, id) {
  const arr = zoneItems(zones, id);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return zones;
}

/** Deal n from one zone into several (round-robin). */
export function zoneDeal(zones, from, toIds, n = 1) {
  const src = zoneItems(zones, from);
  for (let k = 0; k < n; k++) {
    for (const to of toIds) {
      if (!src.length) return;
      zoneItems(zones, to).push(src.pop());
    }
  }
}

/** The hidden-information primitive. Returns a same-shaped zones object with
 *  invisible contents replaced by nulls. Counts survive; contents don't. */
export function viewForSeat(zones, seat) {
  const out = {};
  for (const id in zones) {
    const z = zones[id];
    const visible = z.visibility === 'public' || z.visibility === 'revealed'
      || (z.visibility === 'owner' && seat != null && z.owner === seat);
    out[id] = {
      visibility: z.visibility,
      owner: z.owner,
      items: visible ? z.items.slice() : z.items.map(() => null),
    };
  }
  return out;
}
