import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePlanText, normalizeExerciseName } from '../js/core/plan-import.js';

test('normalizeExerciseName ignoriert Umlaute, Klammern, Groß/Klein', () => {
  assert.equal(normalizeExerciseName('Bankdrücken (Langhantel)'), normalizeExerciseName('bankdrucken langhantel'));
});

test('parsePlanText liest Pläne im KI-Format', () => {
  const text = `Hier ist dein Plan:

PLAN: Push
- Bankdrücken (Langhantel) | 4 | Brust
- Schulterdrücken (Kurzhantel) | 3
- **Dips** x 3

## Plan: Pull
- Klimmzüge 4 Sätze
- Klimmzüge | 2`;
  const { plans, warnings } = parsePlanText(text);
  assert.equal(plans.length, 2);
  assert.deepEqual(plans[0].items[0], { name: 'Bankdrücken (Langhantel)', sets: 4, muscleGroup: 'Brust' });
  assert.equal(plans[0].items[2].name, 'Dips');
  assert.equal(plans[0].items[2].sets, 3);
  // Doppelte Übung im selben Plan wird übersprungen
  assert.equal(plans[1].items.length, 1);
  assert.deepEqual(warnings, []);
});

test('parsePlanText warnt bei Übungen vor dem ersten PLAN und leeren Plänen', () => {
  const { plans, warnings } = parsePlanText('- Kniebeuge | 3\nPLAN: Leer');
  assert.equal(plans.length, 0);
  assert.equal(warnings.length, 2);
});
