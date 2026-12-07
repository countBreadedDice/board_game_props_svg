/**
 * package.js — the game contract: manifests are validated at load, not
 * trusted at use. A game package = game.json (identity, players, zones,
 * actions) + a rules module implementing {initial, apply, winner?, bot?}.
 */

const VISIBILITIES = ['public', 'owner', 'secret', 'revealed'];

export function loadManifest(m) {
  if (m.schemaVersion !== 1) throw new Error('manifest: unsupported schemaVersion ' + m.schemaVersion);
  for (const f of ['name', 'title', 'version', 'players', 'zones', 'actions']) {
    if (m[f] == null) throw new Error('manifest: missing field "' + f + '"');
  }
  if (m.players.min < 1 || m.players.max < m.players.min) throw new Error('manifest: bad players range');
  const ids = new Set();
  for (const z of m.zones) {
    if (!z.id) throw new Error('manifest: zone without id');
    if (ids.has(z.id)) throw new Error('manifest: duplicate zone ' + z.id);
    ids.add(z.id);
    if (!VISIBILITIES.includes(z.visibility)) throw new Error('manifest: zone ' + z.id + ' bad visibility');
    if (z.visibility === 'owner' && z.owner == null) throw new Error('manifest: owner zone without owner seat');
  }
  return m;
}

/** Validate + index manifests by name. */
export function manifestRegistry(manifests) {
  const out = {};
  for (const m of manifests) {
    const v = loadManifest(m);
    out[v.name] = v;
  }
  return out;
}
