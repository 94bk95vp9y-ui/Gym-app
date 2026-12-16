import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseRange, profileOf, loadOf, repsAt, topFor, lighter, analyze, sessionsFor, suggest, targetSets, progressDelta, withChoice, plateauOf,
} from '../js/core/progression.js';
import { set, workout } from './helpers.mjs';

const NOW = new Date(2026, 11, 16, 18, 0).getTime();
const bench = { id: 'bench', name: 'Bankdrücken (Langhantel)', muscleGroup: 'Brust' };
const curl = { id: 'curl', name: 'Bizepscurls (Kurzhantel)', muscleGroup: 'Bizeps' };
const pullup = { id: 'pullup', name: 'Klimmzüge', muscleGroup: 'Rücken' };

// Verlauf als Sitzungen, neueste zuerst
function history(exerciseId, list) {
  const ws = list.map(([daysAgo, sets]) => workout(daysAgo, { [exerciseId]: sets }, { now: NOW }));
  return sessionsFor(exerciseId, ws);
}

test('parseRange liest „6-8“, „6–8“ und „6 bis 8“', () => {
  assert.deepEqual(parseRange('6-8'), [6, 8]);
  assert.deepEqual(parseRange('6–8'), [6, 8]);
  assert.deepEqual(parseRange('6 bis 8'), [6, 8]);
  assert.equal(parseRange('8-6'), null);
  assert.equal(parseRange('acht'), null);
});

test('profileOf leitet Gerät, Sprung und Bereich aus dem Namen ab', () => {
  assert.deepEqual(profileOf(bench), { equipment: 'barbell', step: [2.5, 5], range: [6, 10] });
  assert.equal(profileOf({ name: 'Kniebeuge (Langhantel)', muscleGroup: 'Beine' }).step[0], 5);
  assert.equal(profileOf(curl).equipment, 'dumbbell');
  assert.deepEqual(profileOf(pullup).range, [5, 12]);
  // Zeitübungen und Cardio bekommen keine Vorschläge
  assert.equal(profileOf({ name: 'Unterarmstütz (Plank)', muscleGroup: 'Bauch' }), null);
  assert.equal(profileOf({ name: 'Laufband', muscleGroup: 'Cardio' }), null);
});

test('Regression: „Maschine“ gilt nicht als Klimmzug (\\bchin)', () => {
  const p = profileOf({ name: 'Brustpresse (Maschine)', muscleGroup: 'Brust' });
  assert.equal(p.equipment, 'machine');
  assert.notDeepEqual(p.range, [5, 12]);
});

test('loadOf: Kurzhantel je Hantel, Smith-Maschine je Seite, sonst gesamt', () => {
  assert.equal(loadOf(curl), 'each');
  assert.equal(loadOf({ name: 'Kniebeuge (Smith-Maschine)', muscleGroup: 'Beine' }), 'side');
  assert.equal(loadOf(bench), 'total');
  assert.equal(loadOf({ ...bench, load: 'side' }), 'side');
});

test('repsAt: schwerer heißt weniger Wdh, nie unter 1', () => {
  assert.ok(repsAt(80, 10, 85) < 10);
  assert.ok(repsAt(80, 10, 85) >= 7);
  assert.equal(repsAt(80, 10, 80), 10);
  assert.equal(repsAt(20, 3, 200), 1);
});

test('topFor: großer Sprung verlangt ein paar Wdh mehr (höchstens +3)', () => {
  assert.equal(topFor([8, 12], 100, 2.5), 12);
  const t = topFor([8, 12], 8, 2); // 8 → 10 kg Kurzhantel = +25 %
  assert.ok(t > 12 && t <= 15);
});

test('lighter: rund 10 % weniger, auf den Sprung gerundet', () => {
  assert.equal(lighter(100, 0.9, 2.5), 90);
  assert.equal(lighter(10, 0.9, 2.5), null); // eine Stufe wären 25 %
});

test('suggest: noch nie trainiert → first', () => {
  const t = suggest(bench, [], { now: NOW });
  assert.equal(t.kind, 'first');
  assert.deepEqual(t.range, [6, 10]);
});

test('suggest: nicht alle Sätze oben → build (+1 Wdh)', () => {
  const s = history('bench', [[3, [set(80, 9), set(80, 8), set(80, 8)]]]);
  const t = suggest(bench, s, { now: NOW });
  assert.equal(t.kind, 'build');
  assert.equal(t.weight, 80);
  const sets = targetSets(t, s[0], 3);
  assert.equal(sets.reduce((n, x) => n + x.reps, 0), 26); // genau eine Wdh mehr
});

test('suggest: alle Arbeitssätze am oberen Ende → increase', () => {
  const s = history('bench', [[3, [set(80, 10), set(80, 10), set(80, 10)]]]);
  const t = suggest(bench, s, { now: NOW });
  assert.equal(t.kind, 'increase');
  assert.equal(t.weight, 82.5);
  const sets = targetSets(t, s[0], 3);
  assert.ok(sets.every((x) => x.weight === 82.5 && x.reps < 10 && x.reps >= 6));
});

test('suggest: unvollständige Einheit zählt nicht als geschafft', () => {
  const s = history('bench', [
    [3, [set(80, 10)]],
    [6, [set(80, 9), set(80, 9), set(80, 9)]],
    [9, [set(80, 9), set(80, 9), set(80, 8)]],
  ]);
  assert.equal(suggest(bench, s, { now: NOW }).kind, 'build');
});

test('suggest: nach 3+ Wochen Pause → comeback, nach 60+ Tagen 20 % leichter', () => {
  const s = history('bench', [[25, [set(100, 8), set(100, 8)]]]);
  const t = suggest(bench, s, { now: NOW });
  assert.equal(t.kind, 'comeback');
  assert.equal(t.weight, 90);
  const long = suggest(bench, history('bench', [[70, [set(100, 8)]]]), { now: NOW });
  assert.equal(long.weight, 80);
});

test('suggest: Körpergewicht oben angekommen → addLoad', () => {
  const s = history('pullup', [[2, [set(0, 12), set(0, 12), set(0, 12)]]]);
  assert.equal(suggest(pullup, s, { now: NOW }).kind, 'addLoad');
});

test('plateauOf: sechs Einheiten ohne Fortschritt beim selben Gewicht', () => {
  const same = [set(80, 7), set(80, 7), set(80, 6)];
  const s = history('bench', [3, 6, 9, 12, 15, 18].map((d) => [d, same]));
  assert.deepEqual(plateauOf(s, 10), { falling: false });
  const t = suggest(bench, s, { now: NOW });
  assert.equal(t.kind, 'plateau');
  assert.equal(withChoice(t, 'reset').kind, 'reset');
  assert.equal(withChoice(t, 'reset').weight, 72.5);
});

test('progressDelta: erst Gewicht, dann Wdh Satz für Satz', () => {
  const a = analyze({ sets: [set(80, 10), set(80, 10), set(80, 9)] });
  const b = analyze({ sets: [set(80, 10), set(80, 9), set(80, 8)] });
  assert.deepEqual(progressDelta(a, b), { kind: 'reps', delta: 2 });
  const c = analyze({ sets: [set(82.5, 6)] });
  assert.deepEqual(progressDelta(c, b), { kind: 'weight', delta: 2.5 });
  assert.deepEqual(progressDelta(a, null), { kind: 'new', delta: 0 });
});

test('analyze: leichtere Sätze unter 90 % zählen als Aufwärmen', () => {
  const r = analyze({ sets: [set(40, 10), set(60, 5), set(80, 8), set(80, 8)] });
  assert.equal(r.top, 80);
  assert.equal(r.work.length, 2);
});
