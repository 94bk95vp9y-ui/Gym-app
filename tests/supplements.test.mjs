import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { Store } from '../js/core/store.js';
import {
  dayStatus, streak, adherence, currentSlot, activeOn, lowStock,
} from '../js/core/supplements.js';
import { resetStore } from './helpers.mjs';

const kreatin = { id: 'k', name: 'Kreatin', slot: 'morning', since: '2026-12-01' };
const magnesium = { id: 'm', name: 'Magnesium', slot: 'night', since: '2026-12-10' };
const both = [kreatin, magnesium];

beforeEach(() => resetStore());

test('currentSlot: Nacht reicht über Mitternacht bis 4 Uhr', () => {
  assert.equal(currentSlot(new Date(2026, 11, 16, 7)), 'morning');
  assert.equal(currentSlot(new Date(2026, 11, 16, 12)), 'noon');
  assert.equal(currentSlot(new Date(2026, 11, 16, 18)), 'evening');
  assert.equal(currentSlot(new Date(2026, 11, 16, 23)), 'night');
  assert.equal(currentSlot(new Date(2026, 11, 16, 2)), 'night');
});

test('activeOn: zählt ab Anlegen und bis vor dem Entfernen', () => {
  const removed = { ...kreatin, removedOn: '2026-12-12' };
  assert.deepEqual(activeOn([removed, magnesium], '2026-12-09').map((s) => s.id), ['k']);
  assert.deepEqual(activeOn([removed, magnesium], '2026-12-11').map((s) => s.id), ['k', 'm']);
  assert.deepEqual(activeOn([removed, magnesium], '2026-12-12').map((s) => s.id), ['m']);
});

test('dayStatus: komplett erst, wenn alles Fällige genommen ist', () => {
  const log = { '2026-12-11': { k: true }, '2026-12-12': { k: true, m: true } };
  assert.deepEqual(dayStatus(both, log, '2026-12-11'), { expected: 2, done: 1, complete: false });
  assert.deepEqual(dayStatus(both, log, '2026-12-12'), { expected: 2, done: 2, complete: true });
});

test('streak: der laufende Tag reißt die Serie nicht', () => {
  const log = { '2026-12-13': { k: true }, '2026-12-14': { k: true }, '2026-12-15': { k: true } };
  assert.equal(streak([kreatin], log, '2026-12-16'), 3);
  assert.equal(streak([kreatin], { ...log, '2026-12-16': { k: true } }, '2026-12-16'), 4);
  // Lücke am 14.
  const gap = { '2026-12-13': { k: true }, '2026-12-15': { k: true } };
  assert.equal(streak([kreatin], gap, '2026-12-16'), 1);
});

test('streak: Pausentage mit Supplements überspringen, statt zu reißen', () => {
  Store.saveBreak({ id: 'b1', kind: 'sick', from: '2026-12-14', to: '2026-12-14', supplements: true });
  const log = { '2026-12-13': { k: true }, '2026-12-15': { k: true } };
  assert.equal(streak([kreatin], log, '2026-12-16'), 2);
});

test('adherence: ohne heute, nur Tage mit fälligen Supplements', () => {
  const log = { '2026-12-14': { k: true }, '2026-12-15': { k: true } };
  // Fällig seit dem 1.: 15 Tage gezählt, 2 davon komplett
  assert.deepEqual(adherence([kreatin], log, '2026-12-16'), { percent: 13, days: 15 });
  assert.equal(adherence([], {}, '2026-12-16'), null);
});

test('lowStock: Vorrat bis 7 Portionen meldet sich', () => {
  const list = [{ ...kreatin, stock: 7 }, { ...magnesium, stock: 8 }, { id: 'x', name: 'X', since: '2026-12-01' }];
  assert.deepEqual(lowStock(list).map((s) => s.id), ['k']);
});

test('Abhaken zieht vom Vorrat ab, Zurücknehmen legt zurück', () => {
  Store.saveSupplement({ ...kreatin, stock: 10 });
  Store.setSupplementsTaken('2026-12-16', ['k'], true);
  Store.setSupplementsTaken('2026-12-16', ['k'], true); // doppelt: keine Änderung
  assert.equal(Store.getSupplements()[0].stock, 9);
  Store.setSupplementsTaken('2026-12-16', ['k'], false);
  assert.equal(Store.getSupplements()[0].stock, 10);
  assert.deepEqual(Store.getSupplementLog(), {});
});
