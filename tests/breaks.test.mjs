import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/core/store.js';
import { weekGoal, pausedDaysInWeek, breakDays, breakOn } from '../js/core/breaks.js';
import { resetStore } from './helpers.mjs';

beforeEach(() => resetStore());

const monday = new Date(2026, 11, 7); // Mo, 7. Dezember 2026

test('ohne Pause bleibt das Wochenziel', () => {
  assert.equal(pausedDaysInWeek(monday), 0);
  assert.equal(weekGoal(monday, 3), 3);
});

test('Pausentage senken das Wochenziel anteilig, ganze Woche = 0', () => {
  Store.saveBreak({ id: 'a', kind: 'sick', from: '2026-12-07', to: '2026-12-09' });
  assert.equal(pausedDaysInWeek(monday), 3);
  assert.equal(weekGoal(monday, 3), 2); // round(3 × 4/7) = 2
  Store.saveBreak({ id: 'b', kind: 'vacation', from: '2026-12-10', to: '2026-12-13' });
  assert.equal(weekGoal(monday, 3), 0);
});

test('breakOn findet die Pause eines Tages, auch mit offenem Ende', () => {
  const list = [{ id: 'a', kind: 'sick', from: '2026-12-01', to: null }];
  assert.equal(breakOn('2026-11-30', list), null);
  assert.equal(breakOn('2026-12-02', list)?.id, 'a');
});

test('breakDays zählt beide Enden mit', () => {
  assert.equal(breakDays({ from: '2026-12-01', to: '2026-12-01' }), 1);
  assert.equal(breakDays({ from: '2026-03-28', to: '2026-03-30' }), 3); // über die Zeitumstellung
});
