import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Store, validateBackup } from '../js/core/store.js';
import { resetStore, set, workout } from './helpers.mjs';

beforeEach(() => resetStore());

test('frischer Start: Katalog geladen, keine Pläne, keine Trainings', () => {
  assert.ok(Store.getExercises().length > 100);
  assert.deepEqual(Store.getRoutines(), []);
  assert.deepEqual(Store.getWorkouts(), []);
  assert.equal(Store.getSettings().unit, 'kg');
});

test('validateBackup lehnt Fremdes und Beschädigtes ab', () => {
  assert.match(validateBackup(null), /keine Gym-Sicherung/);
  assert.match(validateBackup([]), /keine Gym-Sicherung/);
  assert.match(validateBackup({ foo: 1 }), /keine Gym-Sicherung/);
  assert.match(validateBackup({ workouts: {} }), /beschädigt/);
  assert.match(validateBackup({ workouts: [{ startedAt: 'x', entries: [{ sets: [] }] }] }), /Trainings/);
  assert.equal(validateBackup(Store.exportAll()), null);
});

test('Sicherung: Export → Wipe → Import ergibt dieselben Daten', () => {
  Store.saveRoutine({ id: 'r1', name: 'Push', exerciseIds: ['x'], setCounts: { x: 3 } });
  Store.saveSplit({ id: 's1', name: 'Mein Split', routineIds: ['r1'] });
  Store.importAll({ ...Store.exportAll(), workouts: [workout(1, { x: [set(50, 10)] })] });
  Store.setBodyWeight('2026-12-15', 80.04);
  const backup = JSON.parse(JSON.stringify(Store.exportAll()));
  Store.wipeAll();
  assert.deepEqual(Store.getRoutines(), []);
  Store.importAll(backup);
  const again = Store.exportAll();
  ['exercises', 'routines', 'workouts', 'splits', 'bodyLog'].forEach((k) => assert.deepEqual(again[k], backup[k], k));
  assert.deepEqual(Store.getBodyLog(), [{ day: '2026-12-15', weight: 80 }]);
});

test('Import einer alten Sicherung ohne Splits legt „Mein Split“ an', () => {
  Store.importAll({ routines: [{ id: 'r1', name: 'A', exerciseIds: [] }, { id: 'r2', name: 'B', exerciseIds: [], archived: true }] });
  const split = Store.getActiveSplit();
  assert.equal(split.name, 'Mein Split');
  assert.deepEqual(split.routineIds, ['r1']);
});

test('getWorkouts: nur abgeschlossene, neueste zuerst', () => {
  const open = { ...workout(0, {}), finishedAt: null };
  Store.importAll({ workouts: [workout(5, {}, { id: 'old' }), open, workout(1, {}, { id: 'new' })] });
  assert.deepEqual(Store.getWorkouts().map((w) => w.id), ['new', 'old']);
});

test('kg → lb rechnet alle Gewichte um und setzt eigene Sprünge zurück', () => {
  Store.importAll({ workouts: [workout(1, { x: [set(100, 5)] })] });
  Store.updateExercise(Store.getExercises()[0].id, { increment: 2.5 });
  Store.convertWeights(2.20462);
  assert.equal(Store.getWorkouts()[0].entries[0].sets[0].weight, 220.5);
  assert.ok(Store.getExercises().every((e) => !e.increment));
});

test('Speicher voll: Fehler wird gemeldet und nichts Falsches zwischengespeichert', () => {
  const original = localStorage.setItem;
  let event = null;
  const onFail = (e) => { event = e; };
  window.addEventListener('storage-failed', onFail);
  localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
  try {
    assert.throws(() => Store.saveRoutine({ id: 'r', name: 'X', exerciseIds: [] }));
  } finally {
    localStorage.setItem = original;
    window.removeEventListener('storage-failed', onFail);
  }
  assert.ok(event);
  assert.deepEqual(Store.getRoutines(), []);
});
