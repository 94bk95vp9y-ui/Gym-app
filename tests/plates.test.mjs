import { test } from 'node:test';
import assert from 'node:assert/strict';
import { platesFor, loadout, groupPlates, warmupSets, DEFAULT_PLATES } from '../js/core/plates.js';

test('platesFor: gierig von schwer nach leicht', () => {
  assert.deepEqual(platesFor(32.5, DEFAULT_PLATES.kg), { plates: [25, 5, 2.5], rest: 0 });
  assert.deepEqual(platesFor(1, DEFAULT_PLATES.kg), { plates: [], rest: 1 });
});

test('loadout: Gesamtgewicht abzüglich Stange, halbiert', () => {
  assert.deepEqual(loadout(100, { bar: 20 }), { perSide: 40, plates: [25, 15], rest: 0, bar: 20, below: false });
  assert.equal(loadout(15, { bar: 20 }).below, true);
  assert.equal(loadout(0), null);
  assert.deepEqual(loadout(30, { mode: 'side' }).plates, [25, 5]);
});

test('groupPlates fasst gleiche Scheiben zusammen', () => {
  assert.deepEqual(groupPlates([20, 20, 5]), [[20, 2], [5, 1]]);
});

test('warmupSets: leere Stange, dann aufsteigend unter dem Arbeitsgewicht', () => {
  const setup = { mode: 'total', bar: 20, unit: 'kg' };
  const sets = warmupSets(100, { setup });
  assert.deepEqual(sets.map((s) => s.weight), [20, 40, 60, 80]);
  assert.ok(sets.every((s, i) => i === 0 || s.weight > sets[i - 1].weight));
  assert.deepEqual(warmupSets(0), []);
});
