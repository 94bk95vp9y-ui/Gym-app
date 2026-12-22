// Trainingslogik ohne DOM: Vorschläge, Rekorde, Statistik, Plan-Rotation.
import { Store, uid } from './store.js';
import { isTrainingPaused, weekGoal } from './breaks.js';
import { estimate1RM, bestSet, setScore } from './format.js';
import {
  analyze, progressDelta, progressionOf, targetSets, loadOf,
} from './progression.js';

const DAY = 86400000;

// Letzte abgeschlossene Einheit, in der diese Übung wirklich trainiert wurde –
// samt Trainingskontext, um die Vorbelastung bestimmen zu können.
export function lastSessionFor(exerciseId, excludeWorkoutId) {
  for (const w of Store.getWorkouts()) {
    if (w.id === excludeWorkoutId) continue;
    const entryIndex = w.entries.findIndex((e) => e.exerciseId === exerciseId && e.sets.some((s) => s.done));
    if (entryIndex >= 0) return { workout: w, entryIndex, entry: w.entries[entryIndex] };
  }
  return null;
}

// Die Einheit dieser Übung vor einem bestimmten Training (für Vergleiche im
// Verlauf – dort ist „das letzte Mal“ nicht unbedingt das neueste Training).
export function previousSessionFor(exerciseId, workout) {
  for (const w of Store.getWorkouts()) {
    if (w.id === workout.id || w.startedAt >= workout.startedAt) continue;
    const entry = w.entries.find((e) => e.exerciseId === exerciseId && e.sets.some((s) => s.done && s.reps > 0));
    if (entry) return { workout: w, entry };
  }
  return null;
}

// Heute gegen die vorige Einheit: zuerst das Gewicht (82,5 × 6 nach 80 × 8
// ist ein Plus von 2,5 kg), bei gleichem Gewicht die Wdh Satz für Satz –
// 10, 10, 9 nach 10, 9, 8 sind 2 Wdh mehr, auch wenn der beste Satz gleich
// blieb.
export function compareToPrevious(entry, workout) {
  const today = analyze(entry, workout);
  if (!today) return null;
  const prev = previousSessionFor(entry.exerciseId, workout);
  return progressDelta(today, prev ? analyze(prev.entry, prev.workout) : null);
}

// ---------- Sätze vorbereiten ----------
// Satzzahl laut Plan. Ältere Pläne speichern nicht für jede Übung eine Zahl –
// dort galten 2 Sätze.
export function plannedSets(routine, exerciseId) {
  return routine?.setCounts?.[exerciseId] ?? 2;
}

// Vorschlagswerte: die Sätze vom letzten Mal, angepasst an das Ziel der
// Steigerung (1 Wdh mehr, mehr Gewicht, leichter nach einer Pause …).
// Grau, bis sie bestätigt sind.
export function defaultSets(exercise, excludeWorkoutId, count) {
  const { target, last } = progressionOf(exercise, { excludeId: excludeWorkoutId });
  return targetSets(target, last, count);
}

export function newEntry(exercise, workoutId, count) {
  return { exerciseId: exercise.id, exerciseName: exercise.name, sets: defaultSets(exercise, workoutId, count) };
}

export function workoutFromRoutine(routine) {
  const id = uid();
  const entries = routine.exerciseIds.map((eid) => {
    const ex = Store.getExercise(eid);
    return ex ? newEntry(ex, id, plannedSets(routine, eid)) : null;
  }).filter(Boolean);
  // Stand des Plans beim Start – „Plan anpassen?“ vergleicht damit, nicht mit
  // einem Plan, der während des Trainings bearbeitet wurde
  const plan = { exerciseIds: [...routine.exerciseIds], setCounts: { ...(routine.setCounts || {}) } };
  return { id, routineId: routine.id, routineName: routine.name, startedAt: new Date().toISOString(), finishedAt: null, plan, entries };
}

export function blankWorkout() {
  return { id: uid(), routineId: null, routineName: null, startedAt: new Date().toISOString(), finishedAt: null, entries: [] };
}

// ---------- Rekorde ----------
// Ausgezeichnet wird der beste abgeschlossene Satz dieser Einheit – aber nur,
// wenn er alles übertrifft, was für die Übung schon im Verlauf steht. Ohne
// Verlauf gibt es nichts zu schlagen, sonst wäre beim ersten Training jede
// Übung ein Rekord. Zusatzgewicht zählt über das geschätzte 1RM, reines
// Körpergewicht über die Wiederholungen.
const bestCache = new Map();
let bestCacheSource = null;
function historyBest(exerciseId, excludeWorkoutId) {
  // Die Liste wird bei jeder Änderung neu erzeugt – ihre Identität zeigt,
  // ob der Zwischenspeicher noch stimmt.
  if (Store.getWorkouts() !== bestCacheSource) {
    bestCache.clear();
    bestCacheSource = Store.getWorkouts();
  }
  const key = `${exerciseId}|${excludeWorkoutId}`;
  if (bestCache.has(key)) return bestCache.get(key);
  const best = { load: 0, reps: 0, any: false, anyLoad: false, anyReps: false };
  Store.getWorkouts().forEach((w) => {
    if (w.id === excludeWorkoutId) return;
    w.entries.forEach((e) => {
      if (e.exerciseId !== exerciseId) return;
      e.sets.forEach((s) => {
        const score = setScore(s);
        if (!score) return;
        best.any = true;
        if (score.kind === 'load') best.anyLoad = true; else best.anyReps = true;
        best[score.kind] = Math.max(best[score.kind], score.value);
      });
    });
  });
  bestCache.set(key, best);
  return best;
}

// Gibt den Index des Rekordsatzes zurück (oder -1).
export function refreshPrFlags(workout, ei) {
  const entry = workout.entries[ei];
  const hist = historyBest(entry.exerciseId, workout.id);
  const best = { load: hist.load, reps: hist.reps };
  const winner = { load: -1, reps: -1 };
  entry.sets.forEach((set, i) => {
    set.pr = false;
    // Verglichen wird nur mit derselben Art: ein Satz mit vergessenem Gewicht
    // (0 kg) ist kein Wiederholungsrekord, wenn bisher immer mit Gewicht
    // trainiert wurde – und der erste Satz mit Gewicht keiner nach reinem
    // Körpergewicht.
    const score = setScore(set);
    if (!score || !hist[score.kind === 'load' ? 'anyLoad' : 'anyReps']) return;
    if (score.value <= best[score.kind]) return;
    best[score.kind] = score.value;
    winner[score.kind] = i;
  });
  const index = winner.load >= 0 ? winner.load : winner.reps;
  if (index >= 0) entry.sets[index].pr = true;
  return index;
}

// ---------- Kennzahlen eines Trainings ----------
export function isEntryComplete(entry) {
  return entry.sets.length > 0 && entry.sets.every((s) => s.done);
}

export function workoutProgress(workout) {
  const total = workout.entries.reduce((n, e) => n + e.sets.length, 0);
  const done = workout.entries.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
  return { done, total, ratio: total ? done / total : 0 };
}

export function workoutDoneSets(workout) {
  return workout.entries.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0);
}

// Volumen: Gewicht × Wdh. Bei „je Seite“ zählt das Gewicht doppelt (beide
// Seiten); Stange bzw. Schlitten kennt die App nicht. „Je Hantel“ zählt
// einfach – auch einarmige Übungen werden so eingetragen.
// Übungen mit „je Seite“ – einmal je Stand der Übungsliste bestimmt, die
// Verlaufsliste fragt das für jedes Training ab
let sideCache = { source: null, ids: new Set() };
function sideIds() {
  const list = Store.getExercises();
  if (sideCache.source !== list) sideCache = { source: list, ids: new Set(list.filter((e) => loadOf(e) === 'side').map((e) => e.id)) };
  return sideCache.ids;
}

export function workoutVolume(workout) {
  const side = sideIds();
  return workout.entries.reduce((sum, e) => {
    const factor = side.has(e.exerciseId) ? 2 : 1;
    return sum + factor * e.sets.filter((s) => s.done).reduce((n, s) => n + (s.weight || 0) * (s.reps || 0), 0);
  }, 0);
}

export function workoutDuration(workout) {
  return Math.max(0, new Date(workout.finishedAt || Date.now()) - new Date(workout.startedAt));
}

export function workoutPrs(workout) {
  return workout.entries.reduce((n, e) => n + e.sets.filter((s) => s.done && s.pr).length, 0);
}

// Aktuelle Übungsnamen: im Verlauf steht der Name, der beim Speichern galt.
// Wurde eine Übung später umbenannt, soll überall der neue Name erscheinen.
export function exerciseNames() {
  return new Map(Store.getExercises().map((e) => [e.id, e.name]));
}

export function entryName(entry, names = exerciseNames()) {
  return names.get(entry.exerciseId) || entry.exerciseName || 'Übung';
}

// ---------- Pläne ----------
// Aktiver Split: seine Pläne in Split-Reihenfolge (vorhanden und nicht
// archiviert). Gibt es gar keinen Split, gelten alle nicht archivierten Pläne.
export function activePlans() {
  const routines = Store.getRoutines();
  const split = Store.getActiveSplit();
  if (!split) return routines.filter((r) => !r.archived);
  const byId = new Map(routines.map((r) => [r.id, r]));
  return split.routineIds.map((id) => byId.get(id)).filter((r) => r && !r.archived);
}

// Nicht archivierte Pläne, die nicht im aktiven Split stehen („Weitere Pläne“)
export function otherPlans() {
  const inSplit = new Set(activePlans().map((r) => r.id));
  return Store.getRoutines().filter((r) => !r.archived && !inSplit.has(r.id));
}

export function archivedPlans() {
  return Store.getRoutines().filter((r) => r.archived);
}

export function lastDoneMap(workouts = Store.getWorkouts()) {
  const lastDone = new Map();
  workouts.forEach((w) => {
    if (w.routineId && !lastDone.has(w.routineId)) lastDone.set(w.routineId, w.startedAt);
  });
  return lastDone;
}

// Welcher Plan ist als Nächstes dran? Es geht der Reihe nach durch den Split:
// Dran ist der Plan nach dem zuletzt trainierten (am Ende wieder der erste).
// Wurde noch keiner davon trainiert, ist es der erste.
// Motiv eines Plans (1–5) nach seinem Platz im Split – im Design „Seide“
// trägt jeder Plan damit überall dasselbe Bild
export function planArt(id) {
  let i = activePlans().findIndex((r) => r.id === id);
  if (i < 0) i = Math.max(0, Store.getRoutines().findIndex((r) => r.id === id));
  return `art-${(i % 5) + 1}`;
}

export function nextPlan(routines = activePlans(), workouts = Store.getWorkouts()) {
  if (!routines.length) return null;
  const index = new Map(routines.map((r, i) => [r.id, i]));
  // Neueste zuerst: der erste Treffer ist das letzte Training eines dieser Pläne
  const last = workouts.find((w) => w.routineId && index.has(w.routineId));
  if (!last) return routines[0];
  return routines[(index.get(last.routineId) + 1) % routines.length];
}

// Die Muskelgruppen eines Plans, häufigste zuerst – für die Chips
export function planMuscles(routine, limit = 3) {
  const count = new Map();
  routine.exerciseIds.forEach((id) => {
    const g = Store.getExercise(id)?.muscleGroup;
    if (g && g !== 'Sonstiges') count.set(g, (count.get(g) || 0) + 1);
  });
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([g]) => g);
}

// Dauer eines Plans: wie lange er zuletzt gedauert hat
export function planMinutes(routine) {
  const w = Store.getWorkouts().find((x) => x.routineId === routine.id);
  return w ? Math.round(workoutDuration(w) / 60000) : null;
}

// Weicht das Training vom Plan ab (andere Übungen, Reihenfolge oder Satzzahl)?
export function planDiff(workout, current) {
  if (!current) return null;
  const routine = workout.plan || current;
  const ids = workout.entries.map((e) => e.exerciseId);
  const added = ids.filter((id) => !routine.exerciseIds.includes(id)).length;
  const removed = routine.exerciseIds.filter((id) => !ids.includes(id)).length;
  const kept = ids.filter((id) => routine.exerciseIds.includes(id));
  const order = kept.join('|') !== routine.exerciseIds.filter((id) => ids.includes(id)).join('|');
  const sets = workout.entries.filter((e) => routine.exerciseIds.includes(e.exerciseId)
    && e.sets.length !== plannedSets(routine, e.exerciseId)).length;
  const changed = added || removed || order || sets;
  return changed ? { added, removed, order, sets } : null;
}

export function routineFromWorkout(workout, base = null) {
  const ids = [];
  const setCounts = {};
  workout.entries.forEach((e) => {
    if (ids.includes(e.exerciseId)) return;
    ids.push(e.exerciseId);
    setCounts[e.exerciseId] = Math.max(1, Math.min(12, e.sets.length || 3));
  });
  return {
    ...(base || {}),
    id: base?.id || uid(),
    name: base?.name || workout.routineName || 'Neuer Plan',
    exerciseIds: ids,
    setCounts,
  };
}

// ---------- Übungs-Statistik ----------
// Verlauf einer Übung für Chart und Kennzahlen. Mit Zusatzgewicht zählt das
// geschätzte 1RM des besten Satzes je Einheit; bei reinen Körpergewichts-
// übungen die meisten Wiederholungen.
export function exerciseHistory(exerciseId) {
  const sessions = [];
  Store.getWorkouts().forEach((w) => {
    const sets = w.entries.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets);
    const top = bestSet(sets);
    if (top) sessions.push({ workout: w, date: w.startedAt, sets, top });
  });
  const loaded = sessions.some((s) => s.top.weight > 0);
  const relevant = sessions.filter((s) => (loaded ? s.top.weight > 0 : true));
  const value = (s) => (loaded ? estimate1RM(s.top.weight, s.top.reps) : s.top.reps);
  const points = [...relevant].reverse().map((s) => ({ value: value(s), date: s.date }));
  const best = relevant.length ? relevant.reduce((a, b) => (value(b) > value(a) ? b : a)) : null;
  return { sessions, loaded, points, best, bestValue: best ? value(best) : 0 };
}

export function lastPerformanceMap() {
  const map = new Map();
  Store.getWorkouts().forEach((w) => {
    w.entries.forEach((e) => {
      if (map.has(e.exerciseId)) return;
      const best = bestSet(e.sets);
      if (best) map.set(e.exerciseId, { best, date: w.startedAt });
    });
  });
  return map;
}

export function recentRecords(days = 30, limit = 6) {
  const from = Date.now() - days * DAY;
  const names = exerciseNames();
  const seen = new Set();
  const out = [];
  for (const w of Store.getWorkouts()) {
    if (new Date(w.startedAt).getTime() < from) break;
    for (const e of w.entries) {
      if (seen.has(e.exerciseId)) continue;
      const prs = e.sets.filter((s) => s.done && s.pr);
      if (!prs.length) continue;
      seen.add(e.exerciseId);
      out.push({ id: e.exerciseId, name: entryName(e, names), set: bestSet(prs) || prs[0], date: w.startedAt });
    }
  }
  return out.slice(0, limit);
}

// Die meisttrainierten Übungen der letzten Monate mit ihrer Entwicklung.
export function keyLifts(limit = 6) {
  const from = Date.now() - 120 * DAY;
  const count = new Map();
  Store.getWorkouts().forEach((w) => {
    if (new Date(w.startedAt).getTime() < from) return;
    w.entries.forEach((e) => {
      if (e.sets.some((s) => s.done && s.reps > 0)) count.set(e.exerciseId, (count.get(e.exerciseId) || 0) + 1);
    });
  });
  return [...count.entries()]
    .filter(([id, n]) => n >= 2 && Store.getExercise(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => {
      const ex = Store.getExercise(id);
      const { loaded, points } = exerciseHistory(id);
      const last = points[points.length - 1];
      const since = Date.now() - 56 * DAY;
      const base = points.find((p) => new Date(p.date).getTime() >= since) || points[0];
      return { ex, loaded, points: points.slice(-12), value: last?.value || 0, delta: last && base ? last.value - base.value : 0 };
    });
}

// ---------- Woche ----------
export function startOfWeek(d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

export function weekInfo(now = new Date()) {
  const monday = startOfWeek(now);
  const goal = weekGoal(monday, Store.getSettings().weeklyGoal);
  const pausedDays = Array.from({ length: 7 }, (_, i) => isTrainingPaused(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)));
  const week = Store.getWorkouts().filter((w) => new Date(w.startedAt) >= monday);
  const days = Array(7).fill(false);
  week.forEach((w) => { days[(new Date(w.startedAt).getDay() + 6) % 7] = true; });
  return {
    workouts: week,
    count: week.length,
    days,
    // Wochenziel nach Abzug der Pausentage; 0 = ganze Woche pausiert
    goal,
    paused: goal === 0,
    pausedDays,
    todayIndex: (now.getDay() + 6) % 7,
    sets: week.reduce((n, w) => n + workoutDoneSets(w), 0),
    volume: week.reduce((n, w) => n + workoutVolume(w), 0),
    minutes: Math.round(week.reduce((n, w) => n + workoutDuration(w), 0) / 60000),
  };
}

// Wochen in Folge mit erreichtem Ziel. Die laufende Woche zählt erst mit,
// wenn das Ziel dort schon steht. Pausenwochen (Wochenziel 0) zählen nicht
// und reißen die Serie nicht; Wochen mit Pausentagen haben ein kleineres Ziel.
export function weekStreak(goal = Store.getSettings().weeklyGoal) {
  const counts = new Map();
  Store.getWorkouts().forEach((w) => {
    const key = startOfWeek(new Date(w.startedAt)).getTime();
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  let cursor = startOfWeek();
  const nowGoal = weekGoal(cursor, goal);
  let streak = nowGoal > 0 && (counts.get(cursor.getTime()) || 0) >= nowGoal ? 1 : 0;
  for (let guard = 0; guard < 520; guard += 1) {
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 7);
    const g = weekGoal(cursor, goal);
    if (g === 0) continue;
    if ((counts.get(cursor.getTime()) || 0) < g) break;
    streak += 1;
  }
  return streak;
}

// Harte Sätze pro Muskel und Woche (gezählt in core/muscles.js): etwa 10–20
// bringen den meisten Muskelaufbau (Dosis-Wirkungs-Metaanalysen, z. B.
// Schoenfeld et al. 2017).
export const SET_TARGET_MIN = 10;
export const SET_TARGET_MAX = 20;

export function isSameDay(iso, ref = new Date()) {
  const d = new Date(iso);
  return d.getFullYear() === ref.getFullYear() && d.getMonth() === ref.getMonth() && d.getDate() === ref.getDate();
}
