import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  estimate1RM, bestSet, setScore, parseNumber, formatNumber, formatSetList, formatDuration, daysAgo,
} from '../js/core/format.js';

const NBSP = ' ';

test('estimate1RM nach Epley', () => {
  assert.equal(estimate1RM(100, 10), 133.3);
  assert.equal(estimate1RM(100, 1), 103.3);
  assert.equal(estimate1RM(0, 10), 0);
  assert.equal(estimate1RM(100, 0), 0);
});

test('bestSet: mit Gewicht nach 1RM, ohne Gewicht nach Wdh', () => {
  const s = (weight, reps, done = true) => ({ weight, reps, done });
  assert.deepEqual(bestSet([s(80, 8), s(85, 5), s(70, 12)]), s(80, 8)); // 101,3 > 99,2 > 98
  assert.deepEqual(bestSet([s(0, 10), s(0, 12)]), s(0, 12));
  assert.equal(bestSet([s(80, 8, false)]), null);
  // Ein Satz mit Gewicht schlägt jeden Körpergewichtssatz
  assert.deepEqual(bestSet([s(0, 30), s(5, 3)]), s(5, 3));
});

test('setScore trennt Zusatzgewicht und Körpergewicht', () => {
  assert.deepEqual(setScore({ weight: 100, reps: 10, done: true }), { kind: 'load', value: 133.3 });
  assert.deepEqual(setScore({ weight: 0, reps: 12, done: true }), { kind: 'reps', value: 12 });
  assert.equal(setScore({ weight: 100, reps: 10, done: false }), null);
});

test('parseNumber akzeptiert Komma und Punkt, sonst 0', () => {
  assert.equal(parseNumber('82,5'), 82.5);
  assert.equal(parseNumber(' 82.5 '), 82.5);
  assert.equal(parseNumber(''), 0);
  assert.equal(parseNumber('-5'), 0);
  assert.equal(parseNumber('abc'), 0);
});

test('formatNumber schreibt deutsch und ohne überflüssige Nullen', () => {
  assert.equal(formatNumber(82.5), '82,5');
  assert.equal(formatNumber(80), '80');
  assert.equal(formatNumber(1.256), '1,26');
  assert.equal(formatNumber(12000), '12000');
});

test('formatSetList fasst gleiche Gewichte zusammen', () => {
  const sets = [{ weight: 80, reps: 8, done: true }, { weight: 80, reps: 7, done: true }, { weight: 0, reps: 10, done: true }];
  assert.equal(formatSetList(sets, 'kg'), `80${NBSP}kg × 8, 7 · 10${NBSP}Wdh`);
});

test('formatDuration', () => {
  assert.equal(formatDuration(45 * 60000), '45 Min');
  assert.equal(formatDuration(60 * 60000), '1 Std');
  assert.equal(formatDuration(75 * 60000), '1 Std 15 Min');
});

test('daysAgo zählt Kalendertage', () => {
  const now = new Date(2026, 11, 16, 9, 0).getTime();
  assert.equal(daysAgo(new Date(2026, 11, 15, 23, 0).toISOString(), now), 1);
  assert.equal(daysAgo(new Date(2026, 11, 16, 0, 1).toISOString(), now), 0);
});
