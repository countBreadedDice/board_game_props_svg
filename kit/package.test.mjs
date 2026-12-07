import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadManifest, manifestRegistry } from './package.js';

const real = JSON.parse(readFileSync(new URL('../games/ember-duel/game.json', import.meta.url), 'utf8'));

test('the shipped ember-duel manifest satisfies the contract', () => {
  const m = loadManifest(real);
  assert.equal(m.name, 'ember-duel');
  assert.equal(m.players.min, 2);
  assert.ok(m.zones.some((z) => z.visibility === 'secret'));
});

test('rejects: missing fields, bad players, bad visibility, duplicate zones', () => {
  assert.throws(() => loadManifest({ ...real, title: undefined }), /missing field/);
  assert.throws(() => loadManifest({ ...real, schemaVersion: 2 }), /unsupported/);
  assert.throws(() => loadManifest({ ...real, players: { min: 3, max: 2 } }), /players range/);
  assert.throws(() => loadManifest({ ...real, zones: [{ id: 'x', visibility: 'vibes' }] }), /bad visibility/);
  assert.throws(() => loadManifest({ ...real, zones: [{ id: 'x', visibility: 'owner' }] }), /owner seat/);
  assert.throws(() => loadManifest({ ...real, zones: [{ id: 'a', visibility: 'public' }, { id: 'a', visibility: 'public' }] }), /duplicate/);
});

test('manifestRegistry indexes by name', () => {
  const reg = manifestRegistry([real]);
  assert.equal(reg['ember-duel'].title, 'Ember Duel');
});
