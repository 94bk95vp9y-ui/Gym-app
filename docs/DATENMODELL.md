# Datenmodell

Alle Daten liegen als JSON in `localStorage`, jeder Bereich unter einem
eigenen Schlüssel mit Präfix `gym.`. Zugriff nur über `Store` in
`js/core/store.js`. Gelesene Werte werden zwischengespeichert; geschrieben
wird nur über `write()`, das den Zwischenspeicher aktuell hält und bei vollem
Speicher das Ereignis `storage-failed` auslöst (Hinweis in `main.js`).

Die Formen unten sind aus dem Code abgeleitet (keine formale Schema-Datei).
Felder mit `?` sind optional oder kommen erst mit späteren Versionen dazu.

## Schlüssel

| Schlüssel | Inhalt | In der Sicherung |
|---|---|---|
| `gym.exercises` | Übungen (Katalog + eigene) | ja |
| `gym.routines` | Pläne | ja |
| `gym.splits` | Splits (Reihenfolgen von Plänen) | ja |
| `gym.workouts` | abgeschlossene Trainings (Liste in Speicherreihenfolge) | ja |
| `gym.active` | laufendes Training oder fehlt | nein |
| `gym.rest` | laufende Satzpause `{ endsAt, duration }` oder fehlt | nein |
| `gym.settings` | Einstellungen und einmalige Merker | ja |
| `gym.catalogVersion` | Stand des nachgelieferten Katalogs (Zahl) | nein |
| `gym.supplements` | Supplements (auch abgesetzte) | ja |
| `gym.supplementLog` | `{ 'JJJJ-MM-TT': { <supplementId>: true } }` | ja |
| `gym.mobilityLog` | Mobility-Einheiten | ja |
| `gym.mobilityProfile` | Altlast der Vorversion, nur noch bei der Migration gelesen | nein |
| `gym.bodyLog` | Körpergewicht, ein Wert je Tag | ja |
| `gym.breaks` | Pausen (krank, Urlaub …) | ja |

Ältere Schlüssel aus entfernten Bereichen (laut Kommentar „Fight“,
„Challenges“) bleiben unangetastet liegen und werden weder gelesen noch
gesichert. `Store.wipeAll()` löscht alles mit Präfix `gym.`.

## Formen

### Übung (`gym.exercises[]`)

```js
{
  id: 'cat-bankdruecken-langhantel', // Katalog: 'cat-' + Name als Slug; eigene: uid()
  name: 'Bankdrücken (Langhantel)',
  muscleGroup: 'Brust',            // eine aus MUSCLE_GROUPS (catalog.js)
  notes: '',                       // Hinweis zur Ausführung
  repRange?: [6, 10] | null,       // eigener Wiederholungsbereich
  autoRange?: [6, 10] | null,      // gelernter Bereich (learnRanges nach dem Training)
  increment?: number | null,       // eigener Gewichtssprung (null = automatisch)
  load?: 'total' | 'side' | 'each',// wie das Gewicht eingetragen wird
  bar?: number | null,             // eigenes Stangengewicht (Scheibenrechner)
  restSeconds?: number | null,     // eigene Satzpause
}
```

Gerät, Standard-Sprung und -Bereich leitet `progression.js` (`profileOf`) aus
Name und Muskelgruppe ab; sie werden nicht gespeichert.

### Plan (`gym.routines[]`) und Split (`gym.splits[]`)

```js
{ id, name, exerciseIds: [id, …], setCounts: { [exerciseId]: 3 }, archived?: true }
{ id, name, routineIds: [id, …] }   // aktueller Split: settings.activeSplit
```

Ein Plan kann in mehreren Splits stehen. Ältere Pläne ohne `setCounts`
gelten mit 2 Sätzen je Übung (`plannedSets`).

### Training (`gym.workouts[]`, `gym.active`)

```js
{
  id, routineId: id | null, routineName: string | null,
  startedAt: ISO, finishedAt: ISO | null,     // in gym.workouts immer gesetzt
  plan?: { exerciseIds, setCounts },          // Stand des Plans beim Start
  entries: [{
    exerciseId, exerciseName,                 // Name zum Zeitpunkt des Trainings
    sets: [{
      weight: number, reps: number, done: boolean,
      pr?: boolean,                           // Rekord (refreshPrFlags / recomputePrs)
      suggested?: boolean, slot?: number,     // Vorschlagswert, noch nicht bestätigt
      doneAt?: …, skipped?: …,                // weitere Felder aus views/workout.js
    }],
  }],
}
```

Gewichte stehen in der eingestellten Einheit (kg oder lb) und so, wie
eingetragen (gesamt, je Seite oder je Hantel, siehe `load` der Übung). Beim
Wechsel der Einheit rechnet `Store.convertWeights` alles um.

### Supplement (`gym.supplements[]`)

```js
{ id, name, dose: '', slot: 'morning' | 'noon' | 'evening' | 'night',
  since: 'JJJJ-MM-TT', removedOn?: 'JJJJ-MM-TT',
  stock: number | null, packSize: number | null }
```

Entfernen ist nur ein Markieren (`removedOn`), damit vergangene Tage richtig
bewertet bleiben.

### Weitere

```js
// gym.bodyLog[]   – nach Tag sortiert, auf 0,1 gerundet
{ day: 'JJJJ-MM-TT', weight: 80.4 }
// gym.breaks[]    – nach Beginn sortiert; to: null = läuft noch
{ id, kind: 'sick' | 'vacation' | 'other', from, to, supplements?: boolean, note? }
// gym.mobilityLog[]
{ id, routineId, kind, name, startedAt, finishedAt, seconds, completed, items: [{ id, seconds }] }
```

### Einstellungen (`gym.settings`)

Standardwerte in `DEFAULT_SETTINGS` (`store.js`), aktuelle Version `v: 4`.
`Store.getSettings()` mischt gespeicherte Werte über die Standardwerte – neue
Einstellungen brauchen deshalb keine Migration, nur einen Standardwert.

Einmalige Merker (nicht in `DEFAULT_SETTINGS`): `machineRangeFix`,
`splitsInit`, `seedUpper1`.

## Migrationen

Laufen bei jedem Start beim Import von `store.js` (Reihenfolge wie unten) und
sind idempotent:

| Funktion | Merker | Was |
|---|---|---|
| `seedIfEmpty` | Schlüssel fehlt | Katalog, leere Listen, Standard-Einstellungen |
| `mergeCatalog` | `gym.catalogVersion` < `CATALOG_VERSION` | neue Katalog-Übungen nachliefern (nach Namen) |
| `migrateSettings` | `settings.v` < 4 | Einstellungen der Vorversionen übernehmen |
| `migrateMachineRanges` | `settings.machineRangeFix` | falsch gelernten Bereich bei Maschinen verwerfen |
| `migrateSplits` | `settings.splitsInit` | bestehende Pläne in „Mein Split“ |
| `seedUpperDay` (templates.js) | `settings.seedUpper1` | Plan „Oberkörper“ einmalig anlegen |

Neue Migration: eigene Funktion mit Merker in den Einstellungen, am Ende der
Liste aufrufen, in `importAll` und `wipeAll` bedenken (soll sie nach einem
Import oder Zurücksetzen laufen?), Test in `tests/store.test.mjs`.

## Sicherung

`Store.exportAll()` schreibt `{ app: 'gym', version: 2, exportedAt, …alle
Bereiche }` als JSON-Datei. `validateBackup()` prüft die Form, bevor
`importAll()` die vorhandenen Daten ersetzt. Die Sicherung ist maßgeblich:
nach dem Import werden weder Katalog-Übungen noch der Plan „Oberkörper“
nachgeliefert. Fehlen Splits (ältere Sicherung), entsteht „Mein Split“ neu.
