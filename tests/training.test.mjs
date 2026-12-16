import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/core/store.js';
import {
  nextPlan, activePlans, otherPlans, refreshPrFlags, workoutVolume, planDiff, routineFromWorkout, startOfWeek,
} from '../js/core/training.js';
import { resetStore, set, workout } from './helpers.mjs';

beforeEach(() => resetStore());

const plan = (id) => ({ id, name: id.toUpperCase(), exerciseIds: [], setCounts: {} });

test('nextPlan: der Plan nach dem zuletzt trainierten, am Ende wieder der erste', () => {
  const routines = [plan('a'), plan('b'), plan('c')];
  assert.equal(nextPlan(routines, []).id, 'a');
  const ws = (id) => [workout(1, {}, { routineId: id })];
  assert.equal(nextPlan(routines, ws('a')).id, 'b');
  assert.equal(nextPlan(routines, ws('c')).id, 'a');
  // Training eines Plans außerhalb des Splits zählt nicht
  assert.equal(nextPlan(routines, ws('x')).id, 'a');
  assert.equal(nextPlan([], []), null);
});

test('Splits: nur der aktuelle Split zählt, archivierte Pläne fallen raus', () => {
  ['a', 'b', 'c'].forEach((id) => Store.saveRoutine(plan(id)));
  Store.saveSplit({ id: 's1', name: 'Mein Split', routineIds: ['b', 'a'] });
  Store.setActiveSplit('s1');
  assert.deepEqual(activePlans().map((r) => r.id), ['b', 'a']);
  assert.deepEqual(otherPlans().map((r) => r.id), ['c']);
  Store.archiveRoutine('a');
  assert.deepEqual(activePlans().map((r) => r.id), ['b']);
  assert.deepEqual(otherPlans().map((r) => r.id), ['c']);
});

test('deleteRoutine entfernt den Plan auch aus allen Splits', () => {
  Store.saveRoutine(plan('a'));
  Store.saveSplit({ id: 's1', name: 'S', routineIds: ['a'] });
  Store.deleteRoutine('a');
  assert.deepEqual(Store.getSplit('s1').routineIds, []);
});

test('refreshPrFlags: Rekord nur gegen den Verlauf, nicht beim ersten Mal', () => {
  const first = workout(0, { bench: [set(80, 8)] });
  assert.equal(refreshPrFlags(first, 0), -1);

  Store.importAll({ workouts: [workout(7, { bench: [set(80, 8)] })] });
  const today = workout(0, { bench: [set(80, 8), set(82.5, 8), set(85, 3)] });
  assert.equal(refreshPrFlags(today, 0), 1);
  assert.deepEqual(today.entries[0].sets.map((s) => s.pr), [false, true, false]);
});

test('refreshPrFlags: 0 kg ist kein Wdh-Rekord, wenn bisher mit Gewicht trainiert wurde', () => {
  Store.importAll({ workouts: [workout(7, { bench: [set(80, 8)] })] });
  const today = workout(0, { bench: [set(0, 20)] });
  assert.equal(refreshPrFlags(today, 0), -1);
});

test('workoutVolume: „je Seite“ zählt doppelt, offene Sätze nicht', () => {
  Store.saveExercise({ id: 'smith', name: 'Kniebeuge (Smith-Maschine)', muscleGroup: 'Beine' });
  const w = workout(0, { bench: [set(100, 5), { weight: 100, reps: 5, done: false }], smith: [set(20, 10)] });
  assert.equal(workoutVolume(w), 500 + 400);
});

test('planDiff erkennt hinzugefügte, entfernte und umsortierte Übungen', () => {
  const routine = { id: 'r', exerciseIds: ['a', 'b', 'c'], setCounts: { a: 3, b: 3, c: 3 } };
  const w = { plan: routine, entries: [{ exerciseId: 'b', sets: [{}, {}, {}] }, { exerciseId: 'a', sets: [{}, {}, {}] }, { exerciseId: 'd', sets: [{}] }] };
  assert.deepEqual(planDiff(w, routine), { added: 1, removed: 1, order: true, sets: 0 });
  const same = { plan: routine, entries: ['a', 'b', 'c'].map((id) => ({ exerciseId: id, sets: [{}, {}, {}] })) };
  assert.equal(planDiff(same, routine), null);
});

test('routineFromWorkout übernimmt Reihenfolge und Satzzahl (1–12)', () => {
  const w = { routineName: 'Frei', entries: [{ exerciseId: 'a', sets: Array(15).fill({}) }, { exerciseId: 'b', sets: [] }] };
  const r = routineFromWorkout(w);
  assert.deepEqual(r.exerciseIds, ['a', 'b']);
  assert.deepEqual(r.setCounts, { a: 12, b: 3 });
});

test('startOfWeek ist Montag 0 Uhr', () => {
  const m = startOfWeek(new Date(2026, 11, 20, 15)); // Sonntag
  assert.equal(m.getDay(), 1);
  assert.equal(m.getDate(), 14);
  assert.equal(m.getHours(), 0);
});
