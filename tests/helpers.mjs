// Bausteine für erfundene Trainingsverläufe.
import { Store } from '../js/core/store.js';

const DAY = 86400000;

export function set(weight, reps, extra = {}) {
  return { weight, reps, done: true, ...extra };
}

// Ein abgeschlossenes Training vor `daysAgo` Tagen
export function workout(daysAgo, entries, { now = Date.now(), routineId = null, id } = {}) {
  const start = new Date(now - daysAgo * DAY);
  return {
    id: id ?? `w${daysAgo}-${Math.random().toString(36).slice(2, 6)}`,
    routineId,
    routineName: null,
    startedAt: start.toISOString(),
    finishedAt: new Date(start.getTime() + 3600000).toISOString(),
    entries: Object.entries(entries).map(([exerciseId, sets]) => ({ exerciseId, exerciseName: exerciseId, sets })),
  };
}

// Alles zurück auf Anfang, dann die angegebenen Daten einspielen
export function resetStore(data = {}) {
  Store.wipeAll();
  if (Object.keys(data).length) Store.importAll(data);
}
