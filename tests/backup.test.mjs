import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, readBackup, mergeBackup } from '../web/backup.js';

const recipe = { name: 'Friday', style: 'neapolitan', at: 10, data: 'abc' };
const starter = { id: 'st-1', name: 'Bubbles', hydration: 100, ratio: [1, 2, 2], flour: 'g-bread', notes: '', feedings: [{ at: 5, ratio: [1, 2, 2], temp: 22 }] };
const flour = { id: 'my-1', group: 'My flours', custom: true, name: 'Mine', protein: [13, 13], W: null, water: [60, 70] };

test('a backup restores everything on an empty device, and nothing twice', () => {
  const file = JSON.parse(JSON.stringify(makeBackup({ bakes: [{ id: 'b' }], recipes: [recipe], starters: [starter], flours: [flour] }, 1)));
  const add = readBackup(file);
  assert.deepEqual(add, { bakes: [{ id: 'b' }], recipes: [recipe], starters: [starter], flours: [flour] });
  const empty = { recipes: [], starters: [], flours: [] };
  const once = mergeBackup(empty, add);
  assert.deepEqual(once.added, { recipes: 1, starters: 1, flours: 1 });
  assert.deepEqual(mergeBackup(once, add).added, { recipes: 0, starters: 0, flours: 0 });
});

test('merging keeps local data and only takes a starter with a newer feeding', () => {
  const local = { recipes: [{ ...recipe, name: 'Local' }], starters: [{ ...starter, name: 'Now', feedings: [{ at: 9 }] }], flours: [{ ...flour, name: 'Edited' }] };
  const m = mergeBackup(local, { recipes: [recipe], starters: [starter], flours: [flour] });
  assert.equal(m.recipes.length, 2);
  assert.equal(m.starters[0].name, 'Now');
  assert.equal(m.flours[0].name, 'Edited');
  const newer = mergeBackup(local, { recipes: [], flours: [], starters: [{ ...starter, feedings: [{ at: 20 }] }] });
  assert.equal(newer.starters[0].name, 'Bubbles');
});

test('older bake-log exports still work and damaged entries are dropped', () => {
  assert.equal(readBackup({ app: 'prozimi', version: 1, bakes: [{ id: 'b' }] }).bakes.length, 1);
  assert.equal(readBackup([{ id: 'b' }]).bakes.length, 1);
  for (const junk of [null, 5, 'x', {}, { recipes: 3, starters: [null, {}], flours: [{ id: 'x', protein: ['<b>', 1] }], bakes: 'no' }]) {
    assert.deepEqual(readBackup(junk), { bakes: [], recipes: [], starters: [], flours: [] });
  }
  assert.equal(readBackup({ starters: [{ id: 's', hydration: '<img>' }] }).starters[0].hydration, 100);
});
