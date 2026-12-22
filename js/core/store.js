// Datenlayer: alles liegt in localStorage, die App läuft rein clientseitig.
//
// Die Schlüssel sind dieselben wie in der vorigen Version der App – Pläne,
// Übungen, Trainings und Supplements sind nach dem Update also einfach noch
// da. Daten aus entfernten Bereichen (Fight, Challenges) bleiben unangetastet
// liegen, werden aber weder gelesen noch gesichert.
import { EXERCISE_CATALOG, MUSCLE_GROUPS } from './catalog.js';

export { MUSCLE_GROUPS };

const PREFIX = 'gym.';
const KEYS = {
  exercises: 'gym.exercises',
  routines: 'gym.routines',
  workouts: 'gym.workouts',
  active: 'gym.active',
  settings: 'gym.settings',
  catalogVersion: 'gym.catalogVersion',
  rest: 'gym.rest',
  supplements: 'gym.supplements',
  supplementLog: 'gym.supplementLog',
  mobilityLog: 'gym.mobilityLog',
  mobilityProfile: 'gym.mobilityProfile',
  bodyLog: 'gym.bodyLog',
  breaks: 'gym.breaks',
  splits: 'gym.splits',
  runs: 'gym.runs',
};

// Geparste Werte zwischenspeichern: ein Neuaufbau der Ansicht liest dieselben
// Schlüssel oft, und bei einem Jahr Trainingsdaten kostet schon das Holen und
// Vergleichen des Rohtexts spürbar Zeit. Geschrieben wird nur über write() –
// der Zwischenspeicher ist also aktuell. Ändert ein anderes Fenster die Daten
// (zweiter Tab), meldet das der storage-Event, und der Schlüssel wird neu
// gelesen.
const cache = new Map();

function read(key, fallback) {
  const hit = cache.get(key);
  if (hit) return hit.value ?? fallback;
  try {
    const raw = localStorage.getItem(key);
    const value = raw ? JSON.parse(raw) : null;
    cache.set(key, { value });
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

window.addEventListener('storage', (e) => {
  if (e.key === null) cache.clear(); else cache.delete(e.key);
});

// Schlägt das Speichern fehl (Speicher voll), wird der Zwischenspeicher
// verworfen – sonst gälte im Speicher etwas anderes als auf dem Gerät – und
// die App meldet sich (siehe main.js).
function write(key, value) {
  const raw = JSON.stringify(value);
  try {
    localStorage.setItem(key, raw);
  } catch (err) {
    cache.delete(key);
    window.dispatchEvent(new CustomEvent('storage-failed', { detail: { key, err } }));
    throw err;
  }
  cache.set(key, { value });
}

function remove(key) {
  localStorage.removeItem(key);
  cache.delete(key);
}

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Wird hochgezählt, wenn neue Übungen in den Katalog kommen: bestehende
// Bibliotheken bekommen sie dann einmalig nachgeliefert.
const CATALOG_VERSION = 1;

export const ACCENTS = [
  // light/dark: Füllfarbe je Stimmung; to/toDark: Partner im Verlauf;
  // ink: Schrift in dieser Farbe auf hellem Grund. Alle tragen weiße Schrift.
  { id: 'blue', label: 'Blau', light: '#3B7BFF', dark: '#5B93FF', to: '#8B6BFF', toDark: '#9A82FF', ink: '#2563EB' },
  { id: 'indigo', label: 'Violett', light: '#7A5CFF', dark: '#9A82FF', to: '#FF6BB5', toDark: '#FF86C2', ink: '#5B3FE0' },
  { id: 'green', label: 'Mint', light: '#12B886', dark: '#34D6A0', to: '#3B9BFF', toDark: '#5BB0FF', ink: '#0B7F5C' },
  { id: 'orange', label: 'Koralle', light: '#FF7A59', dark: '#FF8C6E', to: '#FF5FA2', toDark: '#FF7DB5', ink: '#D9482A' },
  { id: 'rose', label: 'Pink', light: '#F0509A', dark: '#FF70B0', to: '#8B6BFF', toDark: '#A58BFF', ink: '#CC2A78' },
  { id: 'volt', label: 'Limette', light: '#43A047', dark: '#5BC060', to: '#14B8A6', toDark: '#2DD4BF', ink: '#2E7D32' },
  { id: 'graphite', label: 'Graphit', light: '#2B2F3A', dark: '#E9EBF2', to: '#4A5062', toDark: '#C9CDDA', ink: '#2B2F3A' },
];

// Wählbare Designs. Alle sind hell; nur „Luft“ kennt auch Dunkel und eine
// eigene Akzentfarbe. Farben und Formen stehen in css/designs.css.
export const DESIGNS = [
  { id: 'seide', name: 'Seide', text: 'Fließendes Licht, wechselt mit der Tageszeit' },
  { id: 'linie', name: 'Linie', text: 'Reduziert, Schwarz auf Weiß' },
  { id: 'sorbet', name: 'Sorbet', text: 'Kräftige Farbflächen, verspielt' },
  { id: 'garten', name: 'Garten', text: 'Ruhiges Grün mit Blattschatten' },
  { id: 'luft', name: 'Luft', text: 'Bisheriges Design, Farbe wählbar' },
];

export const REST_OPTIONS = [0, 45, 60, 90, 120, 150, 180, 240];
export const DEFAULT_PLAN_SETS = 3;

const SETTINGS_VERSION = 4;
const DEFAULT_SETTINGS = {
  v: SETTINGS_VERSION,
  unit: 'kg',
  weeklyGoal: 3,
  restSeconds: 90,
  progressiveOverload: true,
  keepAwake: true,
  theme: 'system', // 'light' | 'dark' | 'system'
  // Design der App, siehe DESIGNS
  design: 'seide',
  // Einmaliger Wechsel auf die hellen Designs erledigt (migrateDesign)
  lightDesigns: true,
  accent: 'blue',
  sound: true,
  soundVolume: 0.6,
  haptics: true,
  // Glasflächen undurchsichtig (Safari kann „Transparenz reduzieren“ nicht abfragen)
  solidBars: false,
  // Eigenes Zahlenfeld im Training statt der iPhone-Tastatur
  appKeypad: true,
  // Töne auch bei eingeschaltetem Stumm-Schalter (kann Musik pausieren)
  soundIgnoreMute: false,
  mobilityBudget: 10,
  mobilityVoice: true,
  mobilityPrep: 10,
  // Optionale Teile von Mobility-Plänen, z. B. { 'lower-body:kicks': true }
  mobilityOptional: {},
  backupReminder: true,
  lastBackupAt: null,
  backupSnoozedUntil: null,
  // Scheibenrechner: Gewicht der Langhantel und vorhandene Scheiben
  // (null = übliche Werte der Einheit, siehe core/plates.js)
  barWeight: null,
  plates: null,
  // Zuletzt gewählte Erinnerungszeit je Tageszeit (HHMM)
  supplementReminders: {},
  // Aktueller Split (id aus gym.splits); null = noch keiner gewählt
  activeSplit: null,
};

function seedIfEmpty() {
  if (read(KEYS.exercises, null) === null) {
    write(KEYS.exercises, EXERCISE_CATALOG.map((e) => ({ ...e })));
    write(KEYS.catalogVersion, CATALOG_VERSION);
  }
  if (read(KEYS.routines, null) === null) write(KEYS.routines, []);
  if (read(KEYS.workouts, null) === null) write(KEYS.workouts, []);
  if (read(KEYS.settings, null) === null) write(KEYS.settings, DEFAULT_SETTINGS);
}

function normalizeName(name) {
  return String(name).toLowerCase().replace(/\s+/g, ' ').trim();
}

// Bestehende Bibliotheken bekommen neue Katalog-Übungen nachgeliefert, ohne
// dass eigene Übungen, IDs oder deren Historie angefasst werden.
function mergeCatalog() {
  if (read(KEYS.catalogVersion, 0) >= CATALOG_VERSION) return;
  const existing = read(KEYS.exercises, []);
  const known = new Set(existing.map((e) => normalizeName(e.name)));
  const additions = EXERCISE_CATALOG
    .filter((e) => !known.has(normalizeName(e.name)))
    .map((e) => ({ ...e }));
  if (additions.length) write(KEYS.exercises, [...existing, ...additions]);
  write(KEYS.catalogVersion, CATALOG_VERSION);
}

// Einstellungen der vorigen Version übernehmen, soweit sie noch passen. Die
// Optik ist neu – Akzentfarbe und Hell/Dunkel starten deshalb frisch.
function migrateSettings() {
  const old = read(KEYS.settings, null);
  if (!old || old.v >= SETTINGS_VERSION) return;
  // Version 2 → 3: nur die Optik ist neu. Alle Einstellungen bleiben, die
  // Akzentfarbe startet mit dem neuen Standard; wer „Hell“ hatte (der alte
  // Standard), folgt jetzt dem iPhone – „Dunkel“ bleibt dunkel.
  if (old.v === 2) {
    write(KEYS.settings, { ...old, v: SETTINGS_VERSION, accent: 'blue', theme: old.theme === 'dark' ? 'dark' : 'system' });
    return;
  }
  // Version 3 → 4: neue Optik „Luft“ – alles bleibt, die Akzentfarbe startet
  // mit dem neuen Standard Blau.
  if (old.v === 3) {
    write(KEYS.settings, { ...old, v: SETTINGS_VERSION, accent: 'blue' });
    return;
  }
  const profile = read(KEYS.mobilityProfile, null);
  const next = { ...DEFAULT_SETTINGS };
  ['unit', 'weeklyGoal', 'restSeconds', 'keepAwake', 'sound', 'soundVolume', 'mobilityVoice',
    'mobilityPrep', 'lastBackupAt', 'supplementReminders'].forEach((k) => {
    if (old[k] !== undefined && old[k] !== null) next[k] = old[k];
  });
  if (profile && [5, 10, 15, 20].includes(profile.budget)) next.mobilityBudget = profile.budget;
  if (!REST_OPTIONS.includes(next.restSeconds)) next.restSeconds = 90;
  write(KEYS.settings, next);
}

// Bis Oktober 2026 passte die Klimmzug-Regel („chin“) versehentlich auf
// „Maschine“ – der dabei gelernte Wiederholungsbereich wird einmal verworfen
// und mit dem nächsten Training neu bestimmt.
function migrateMachineRanges() {
  const settings = read(KEYS.settings, null);
  if (!settings || settings.machineRangeFix) return;
  const list = read(KEYS.exercises, []);
  if (list.some((e) => e.autoRange && /maschine/i.test(e.name || ''))) {
    write(KEYS.exercises, list.map((e) => (e.autoRange && /maschine/i.test(e.name || '') ? { ...e, autoRange: null } : e)));
  }
  write(KEYS.settings, { ...settings, machineRangeFix: true });
}

// Splits (Reihenfolge von Plänen, einer davon aktuell) gibt es erst seit
// Dezember 2026: bestehende Pläne wandern einmal in einen Split „Mein Split“,
// damit Nutzer danach dasselbe sehen wie vorher.
function migrateSplits() {
  const settings = read(KEYS.settings, null);
  if (!settings || settings.splitsInit) return;
  let next = { ...settings, splitsInit: true };
  const routines = read(KEYS.routines, []);
  if (read(KEYS.splits, null) === null && routines.length) {
    const split = { id: uid(), name: 'Mein Split', routineIds: routines.filter((r) => !r.archived).map((r) => r.id) };
    write(KEYS.splits, [split]);
    next = { ...next, activeSplit: split.id };
  }
  write(KEYS.settings, next);
}

// „Glut“ gibt es nicht mehr. Mit den neuen hellen Designs startet einmal
// „Seide“, und auch „Luft“ steht dann auf Hell; danach gilt, was in den
// Einstellungen gewählt ist.
function migrateDesign() {
  const settings = read(KEYS.settings, null);
  if (!settings) return;
  const known = DESIGNS.some((d) => d.id === settings.design);
  if (settings.lightDesigns && known) return;
  write(KEYS.settings, { ...settings, design: 'seide', theme: 'light', lightDesigns: true });
}

seedIfEmpty();
mergeCatalog();
migrateSettings();
migrateDesign();
migrateMachineRanges();
migrateSplits();

let sortedWorkouts = { source: null, sorted: [] };

// Prüft, ob eine Datei wirklich eine Sicherung dieser App ist, bevor sie
// alles überschreibt. Gibt eine Fehlermeldung zurück oder null.
export function validateBackup(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return 'Die Datei enthält keine Gym-Sicherung.';
  const known = ['exercises', 'routines', 'workouts', 'settings', 'supplements', 'supplementLog', 'mobilityLog', 'bodyLog', 'breaks', 'splits', 'runs'];
  if (!known.some((k) => k in data)) return 'Die Datei enthält keine Gym-Sicherung.';
  const lists = ['exercises', 'routines', 'workouts', 'supplements', 'mobilityLog', 'bodyLog', 'breaks', 'splits', 'runs'];
  if (lists.some((k) => k in data && !Array.isArray(data[k]))) return 'Die Sicherung ist beschädigt.';
  if ((data.exercises || []).some((e) => !e || !e.id || typeof e.name !== 'string')) return 'Die Übungen in der Sicherung sind beschädigt.';
  if ((data.routines || []).some((r) => !r || !r.id || !Array.isArray(r.exerciseIds))) return 'Die Pläne in der Sicherung sind beschädigt.';
  if ((data.splits || []).some((x) => !x || !x.id || typeof x.name !== 'string' || !Array.isArray(x.routineIds))) return 'Die Splits in der Sicherung sind beschädigt.';
  if ((data.workouts || []).some((w) => !w || typeof w.startedAt !== 'string' || !Array.isArray(w.entries)
    || w.entries.some((e) => !e || !Array.isArray(e.sets)))) {
    return 'Die Trainings in der Sicherung sind beschädigt.';
  }
  if ((data.workouts || []).some((w) => w.entries.some((e) => !e.exerciseId || e.sets.some((x) => !x || typeof x !== 'object')))) {
    return 'Die Trainings in der Sicherung sind beschädigt.';
  }
  if ((data.supplements || []).some((x) => !x || !x.id || typeof x.name !== 'string' || typeof x.since !== 'string')) return 'Die Supplements in der Sicherung sind beschädigt.';
  if ('supplementLog' in data && data.supplementLog && Object.values(data.supplementLog).some((d) => !d || typeof d !== 'object')) return 'Die Supplement-Daten in der Sicherung sind beschädigt.';
  if ((data.bodyLog || []).some((x) => !x || typeof x.day !== 'string' || !(x.weight > 0))) return 'Das Körpergewicht in der Sicherung ist beschädigt.';
  if ((data.breaks || []).some((b) => !b || !b.id || typeof b.from !== 'string' || typeof b.kind !== 'string' || !(b.to === null || b.to === undefined || typeof b.to === 'string'))) return 'Die Pausen in der Sicherung sind beschädigt.';
  if ((data.runs || []).some((r) => !r || !r.id || typeof r.date !== 'string')) return 'Die Läufe in der Sicherung sind beschädigt.';
  if ('settings' in data && (typeof data.settings !== 'object' || Array.isArray(data.settings))) return 'Die Einstellungen in der Sicherung sind beschädigt.';
  if ('supplementLog' in data && (typeof data.supplementLog !== 'object' || Array.isArray(data.supplementLog))) return 'Die Supplement-Daten in der Sicherung sind beschädigt.';
  return null;
}

export const Store = {
  // ---------- Übungen ----------
  getExercises() {
    return read(KEYS.exercises, []);
  },
  getExercise(id) {
    return Store.getExercises().find((e) => e.id === id) || null;
  },
  saveExercise(exercise) {
    const list = [...Store.getExercises()];
    const i = list.findIndex((e) => e.id === exercise.id);
    if (i >= 0) list[i] = exercise;
    else list.push(exercise);
    write(KEYS.exercises, list);
  },
  updateExercise(id, patch) {
    const ex = Store.getExercise(id);
    if (ex) Store.saveExercise({ ...ex, ...patch });
  },
  deleteExercise(id) {
    write(KEYS.exercises, Store.getExercises().filter((e) => e.id !== id));
    write(KEYS.routines, Store.getRoutines().map((r) => ({
      ...r,
      exerciseIds: r.exerciseIds.filter((eid) => eid !== id),
    })));
  },

  // ---------- Pläne ----------
  getRoutines() {
    return read(KEYS.routines, []);
  },
  getRoutine(id) {
    return Store.getRoutines().find((r) => r.id === id) || null;
  },
  saveRoutine(routine) {
    const list = [...Store.getRoutines()];
    const i = list.findIndex((r) => r.id === routine.id);
    if (i >= 0) list[i] = routine;
    else list.push(routine);
    write(KEYS.routines, list);
  },
  deleteRoutine(id) {
    write(KEYS.routines, Store.getRoutines().filter((r) => r.id !== id));
    // Auch aus allen Splits nehmen – sonst bliebe eine tote Id stehen
    const splits = Store.getSplits();
    if (splits.some((s) => s.routineIds.includes(id))) {
      write(KEYS.splits, splits.map((s) => ({ ...s, routineIds: s.routineIds.filter((rid) => rid !== id) })));
    }
  },
  // Archivierte Pläne sind in Listen und Auswahl versteckt, im Verlauf aber
  // weiter da – und lassen sich wiederherstellen.
  archiveRoutine(id, on = true) {
    const r = Store.getRoutine(id);
    if (!r) return;
    const next = { ...r };
    if (on) next.archived = true; else delete next.archived;
    Store.saveRoutine(next);
  },

  // ---------- Splits ----------
  // { id, name, routineIds } – eine benannte Reihenfolge von Plänen; genau
  // einer ist aktuell (settings.activeSplit). Pläne gehören ihm nicht: sie
  // können in mehreren Splits stehen und überleben das Löschen eines Splits.
  getSplits() {
    return read(KEYS.splits, []);
  },
  getSplit(id) {
    return Store.getSplits().find((s) => s.id === id) || null;
  },
  saveSplit(split) {
    const list = [...Store.getSplits()];
    const i = list.findIndex((s) => s.id === split.id);
    if (i >= 0) list[i] = split;
    else list.push(split);
    write(KEYS.splits, list);
  },
  deleteSplit(id) {
    const list = Store.getSplits().filter((s) => s.id !== id);
    write(KEYS.splits, list);
    if (Store.getSettings().activeSplit === id) Store.updateSettings({ activeSplit: list[0]?.id ?? null });
  },
  // Fehlt die gemerkte Id (oder war noch keiner gewählt), gilt der erste Split
  getActiveSplit() {
    const list = Store.getSplits();
    if (!list.length) return null;
    const id = Store.getSettings().activeSplit;
    return list.find((s) => s.id === id) || list[0];
  },
  setActiveSplit(id) {
    Store.updateSettings({ activeSplit: id });
  },
  // Neuer Plan: hinten an den aktuellen Split; gibt es keinen, entsteht „Mein Split“
  addToActiveSplit(routineId) {
    const split = Store.getActiveSplit();
    if (split) {
      if (!split.routineIds.includes(routineId)) Store.saveSplit({ ...split, routineIds: [...split.routineIds, routineId] });
      return;
    }
    const created = { id: uid(), name: 'Mein Split', routineIds: [routineId] };
    Store.saveSplit(created);
    Store.setActiveSplit(created.id);
  },

  // ---------- Trainings (Verlauf) ----------
  // Neueste zuerst. Sortiert wird eine Kopie; bei unveränderten Daten gar nicht.
  getWorkouts() {
    const list = read(KEYS.workouts, []);
    const entry = cache.get(KEYS.workouts) || null;
    if (!entry || sortedWorkouts.source !== entry) {
      sortedWorkouts = {
        source: entry,
        sorted: list.filter((w) => w && w.finishedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
      };
    }
    return sortedWorkouts.sorted;
  },
  getWorkout(id) {
    return Store.getWorkouts().find((w) => w.id === id) || null;
  },
  // Ein abgeschlossenes Training ändern (z. B. das Datum nachträglich)
  updateWorkout(id, patch) {
    write(KEYS.workouts, read(KEYS.workouts, []).map((w) => (w.id === id ? { ...w, ...patch } : w)));
  },
  // Rekord-Markierungen über den ganzen Verlauf neu bestimmen – nötig, wenn
  // sich die Reihenfolge der Trainings ändert (Datum verschoben). Gleiche
  // Regel wie beim Abhaken (siehe training.js, refreshPrFlags): bewertet wird
  // gegen alles davor, getrennt nach Zusatzgewicht und Körpergewicht.
  recomputePrs(scoreOf) {
    const list = read(KEYS.workouts, []).map((w) => ({ ...w, entries: w.entries.map((e) => ({ ...e, sets: e.sets.map((x) => ({ ...x })) })) }));
    const order = list.filter((w) => w && w.finishedAt).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
    const best = new Map();
    order.forEach((w) => {
      const seen = [];
      w.entries.forEach((entry) => {
        const hist = best.get(entry.exerciseId) || { load: 0, reps: 0, anyLoad: false, anyReps: false };
        const cur = { load: hist.load, reps: hist.reps };
        const winner = { load: -1, reps: -1 };
        entry.sets.forEach((set, i) => {
          delete set.pr;
          const score = scoreOf(set);
          if (!score) return;
          seen.push([entry.exerciseId, score]);
          if (!hist[score.kind === 'load' ? 'anyLoad' : 'anyReps'] || score.value <= cur[score.kind]) return;
          cur[score.kind] = score.value;
          winner[score.kind] = i;
        });
        const index = winner.load >= 0 ? winner.load : winner.reps;
        if (index >= 0) entry.sets[index].pr = true;
      });
      // Erst nach dem ganzen Training in den Bestand: Sätze desselben Trainings
      // zählen nicht gegeneinander
      seen.forEach(([id, score]) => {
        const b = best.get(id) || { load: 0, reps: 0, anyLoad: false, anyReps: false };
        b[score.kind] = Math.max(b[score.kind], score.value);
        if (score.kind === 'load') b.anyLoad = true; else b.anyReps = true;
        best.set(id, b);
      });
    });
    write(KEYS.workouts, list);
  },
  deleteWorkout(id) {
    write(KEYS.workouts, read(KEYS.workouts, []).filter((w) => w.id !== id));
  },
  finishActiveWorkout(workout) {
    write(KEYS.workouts, [...read(KEYS.workouts, []), workout]);
    Store.clearActive();
  },

  // ---------- Laufendes Training ----------
  getActive() {
    return read(KEYS.active, null);
  },
  setActive(workout) {
    write(KEYS.active, workout);
  },
  clearActive() {
    remove(KEYS.active);
    remove(KEYS.rest);
  },

  // Laufende Satzpause – überlebt bewusst ein Neuladen der App.
  getRest() {
    const rest = read(KEYS.rest, null);
    if (!rest || rest.endsAt <= Date.now()) return null;
    return rest;
  },
  setRest(rest) {
    if (rest) write(KEYS.rest, rest);
    else remove(KEYS.rest);
  },

  // ---------- Supplements ----------
  // Entfernen ist nur ein Markieren: die Historie muss wissen, was an einem
  // vergangenen Tag dran war, sonst verschiebt ein abgesetztes Präparat
  // rückwirkend die Bilanz.
  getSupplements() {
    return read(KEYS.supplements, []);
  },
  getActiveSupplements() {
    return Store.getSupplements().filter((s) => !s.removedOn);
  },
  saveSupplement(supplement) {
    const list = [...Store.getSupplements()];
    const i = list.findIndex((s) => s.id === supplement.id);
    if (i >= 0) list[i] = supplement;
    else list.push(supplement);
    write(KEYS.supplements, list);
  },
  removeSupplement(id, onDay) {
    const list = Store.getSupplements().map((s) => ({ ...s }));
    const target = list.find((s) => s.id === id);
    if (!target) return;
    // Heute erst angelegt und gleich wieder weg: dann hat es nie gezählt.
    if (target.since >= onDay) {
      write(KEYS.supplements, list.filter((s) => s.id !== id));
      return;
    }
    target.removedOn = onDay;
    write(KEYS.supplements, list);
  },
  // Neustart: alle aktiven Supplements zählen erst ab `day`. Was davor war,
  // bleibt gespeichert, taucht aber weder im Kalender als vergessen noch in
  // Serie und Quote auf. Pläne, Übungen und Trainings bleiben unberührt.
  restartSupplements(day) {
    write(KEYS.supplements, Store.getSupplements().map((s) => (s.removedOn ? s : { ...s, since: day })));
  },
  getSupplementLog() {
    return read(KEYS.supplementLog, {});
  },
  // Abhaken zieht eine Portion vom Vorrat ab, Zurücknehmen legt sie zurück –
  // aber nur, wenn sich der Zustand wirklich ändert.
  setSupplementsTaken(day, ids, taken) {
    const log = { ...Store.getSupplementLog() };
    const entry = { ...(log[day] || {}) };
    const changed = ids.filter((id) => !!entry[id] !== taken);
    changed.forEach((id) => {
      if (taken) entry[id] = true;
      else delete entry[id];
    });
    if (Object.keys(entry).length) log[day] = entry;
    else delete log[day];
    write(KEYS.supplementLog, log);
    if (!changed.length) return;
    const list = Store.getSupplements().map((s) => {
      if (!changed.includes(s.id) || typeof s.stock !== 'number') return s;
      return { ...s, stock: Math.max(0, s.stock + (taken ? -1 : 1)) };
    });
    write(KEYS.supplements, list);
  },

  // ---------- Mobility ----------
  getMobilityLog() {
    return read(KEYS.mobilityLog, []);
  },
  addMobilitySession(session) {
    write(KEYS.mobilityLog, [...Store.getMobilityLog(), session]);
  },

  // ---------- Körpergewicht ----------
  // Ein Wert je Tag ({ day: 'JJJJ-MM-TT', weight }), nach Tag sortiert.
  getBodyLog() {
    return read(KEYS.bodyLog, []);
  },
  setBodyWeight(day, weight) {
    const list = Store.getBodyLog().filter((x) => x.day !== day);
    if (weight > 0) list.push({ day, weight: Math.round(weight * 10) / 10 });
    list.sort((a, b) => a.day.localeCompare(b.day));
    write(KEYS.bodyLog, list);
  },

  // ---------- Pausen (krank, Urlaub …) ----------
  // { id, kind, from, to (null = läuft noch), supplements, note? }, nach
  // Beginn sortiert.
  getBreaks() {
    return read(KEYS.breaks, []);
  },
  saveBreak(entry) {
    const list = [...Store.getBreaks()];
    const i = list.findIndex((b) => b.id === entry.id);
    if (i >= 0) list[i] = entry;
    else list.push(entry);
    list.sort((a, b) => a.from.localeCompare(b.from));
    write(KEYS.breaks, list);
  },
  deleteBreak(id) {
    write(KEYS.breaks, Store.getBreaks().filter((b) => b.id !== id));
  },

  // ---------- Läufe ----------
  // { id, date: 'JJJJ-MM-TT', time: 'HH:MM'|null, km, seconds, place, feel, note },
  // neueste zuerst (Datum, dann Uhrzeit). Das Datum ist ein schlichter
  // Kalendertag – kein Tageswechsel um 4 Uhr wie bei den Supplements.
  getRuns() {
    return read(KEYS.runs, []);
  },
  saveRun(run) {
    const list = [...Store.getRuns()];
    const i = list.findIndex((r) => r.id === run.id);
    if (i >= 0) list[i] = run;
    else list.push(run);
    list.sort((a, b) => b.date.localeCompare(a.date) || (b.time || '').localeCompare(a.time || ''));
    write(KEYS.runs, list);
  },
  deleteRun(id) {
    write(KEYS.runs, Store.getRuns().filter((r) => r.id !== id));
  },

  // ---------- Einstellungen ----------
  getSettings() {
    return { ...DEFAULT_SETTINGS, ...read(KEYS.settings, DEFAULT_SETTINGS) };
  },
  saveSettings(settings) {
    write(KEYS.settings, settings);
  },
  updateSettings(patch) {
    const next = { ...Store.getSettings(), ...patch };
    write(KEYS.settings, next);
    return next;
  },

  // kg ↔ lb: alle gespeicherten Gewichte umrechnen (auf 0,1 gerundet – so
  // kommt man beim Zurückstellen wieder beim alten Wert an)
  convertWeights(factor) {
    const conv = (w) => (w > 0 ? Math.round(w * factor * 10) / 10 : w);
    const fix = (workout) => ({
      ...workout,
      entries: workout.entries.map((e) => ({ ...e, sets: e.sets.map((x) => ({ ...x, weight: conv(x.weight) })) })),
    });
    write(KEYS.workouts, read(KEYS.workouts, []).map(fix));
    const active = Store.getActive();
    if (active) write(KEYS.active, fix(active));
    if (Store.getBodyLog().length) write(KEYS.bodyLog, Store.getBodyLog().map((x) => ({ ...x, weight: conv(x.weight) })));
    Store.resetIncrements();
  },
  // Eigene Gewichtssprünge passen nach dem Wechsel der Einheit nicht mehr
  // (2,5 kg ≠ 5,5 lb) – zurück auf „Automatisch“
  resetIncrements() {
    if (Store.getExercises().some((e) => e.increment || typeof e.bar === 'number')) {
      write(KEYS.exercises, Store.getExercises().map((e) => (e.increment || typeof e.bar === 'number' ? { ...e, increment: null, bar: null } : e)));
    }
    // Stange und Scheiben gibt es in der anderen Einheit in anderen Größen
    const s = Store.getSettings();
    if (s.barWeight !== null || s.plates !== null) write(KEYS.settings, { ...s, barWeight: null, plates: null });
  },

  // ---------- Sicherung ----------
  exportAll() {
    return {
      app: 'gym',
      version: 2,
      exportedAt: new Date().toISOString(),
      exercises: Store.getExercises(),
      routines: Store.getRoutines(),
      workouts: read(KEYS.workouts, []),
      settings: Store.getSettings(),
      supplements: Store.getSupplements(),
      supplementLog: Store.getSupplementLog(),
      mobilityLog: Store.getMobilityLog(),
      bodyLog: Store.getBodyLog(),
      breaks: Store.getBreaks(),
      splits: Store.getSplits(),
      runs: Store.getRuns(),
    };
  },
  importAll(data) {
    if (data.exercises) write(KEYS.exercises, data.exercises);
    if (data.routines) write(KEYS.routines, data.routines);
    if (data.workouts) write(KEYS.workouts, data.workouts);
    if (data.settings) write(KEYS.settings, data.settings);
    if (data.supplements) write(KEYS.supplements, data.supplements);
    if (data.supplementLog) write(KEYS.supplementLog, data.supplementLog);
    if (Array.isArray(data.mobilityLog)) write(KEYS.mobilityLog, data.mobilityLog);
    if (Array.isArray(data.bodyLog)) write(KEYS.bodyLog, data.bodyLog);
    if (Array.isArray(data.breaks)) write(KEYS.breaks, data.breaks);
    if (Array.isArray(data.runs)) write(KEYS.runs, data.runs);
    else remove(KEYS.runs);
    // Splits gehören zum Backup; fehlen sie (ältere Sicherung), bleiben keine
    // Splits der alten Daten stehen und die Migration baut einen neuen
    if (Array.isArray(data.splits)) write(KEYS.splits, data.splits);
    else remove(KEYS.splits);
    // Das Backup ist maßgeblich: gelöschte Katalog-Übungen sollen durch den
    // Import nicht wieder auftauchen.
    write(KEYS.catalogVersion, CATALOG_VERSION);
    migrateSettings();
    migrateDesign();
    // Das Backup ist maßgeblich: der Oberkörper-Plan wird nicht nachgeliefert
    write(KEYS.settings, { ...Store.getSettings(), seedUpper1: true, splitsInit: Array.isArray(data.splits) });
    migrateSplits();
  },
  // Setzt die App komplett zurück – auch Reste der vorigen Version.
  wipeAll() {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach(remove);
    cache.clear();
    seedIfEmpty();
    // Nach dem Zurücksetzen startet die App leer: nichts nachliefern
    write(KEYS.settings, { ...Store.getSettings(), splitsInit: true, seedUpper1: true });
  },
};
