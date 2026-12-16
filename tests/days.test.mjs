import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayKey, shiftDay, keyOf, dateOfKey } from '../js/core/days.js';

test('Tageswechsel ist um 4 Uhr, nicht um Mitternacht', () => {
  assert.equal(dayKey(new Date(2026, 11, 16, 3, 59)), '2026-12-15');
  assert.equal(dayKey(new Date(2026, 11, 16, 4, 0)), '2026-12-16');
  assert.equal(dayKey(new Date(2026, 11, 16, 0, 30)), '2026-12-15');
});

test('shiftDay rechnet über Monats- und Jahresgrenzen', () => {
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDay('2026-03-01', -1), '2026-02-28');
  assert.equal(shiftDay('2028-03-01', -1), '2028-02-29');
});

test('shiftDay übersteht die Zeitumstellung', () => {
  // Sommerzeit 2026 beginnt am 29. März, endet am 25. Oktober
  assert.equal(shiftDay('2026-03-28', 1), '2026-03-29');
  assert.equal(shiftDay('2026-03-29', 1), '2026-03-30');
  assert.equal(shiftDay('2026-10-25', 1), '2026-10-26');
});

test('keyOf und dateOfKey sind zueinander passend', () => {
  assert.equal(keyOf(dateOfKey('2026-07-04')), '2026-07-04');
});
