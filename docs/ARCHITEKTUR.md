# Architektur

Stand: Dezember 2026 (Commit `bb9ea15`, Service-Worker-Cache `gym-cache-v41`).
Rund 18 900 Zeilen eigener Code (JS ohne `js/vendor/` ≈ 16 400, CSS ≈ 2 500).

## Überblick

```
index.html ──► css/*.css (5 Dateien, Reihenfolge: tokens → base → components → views → workout)
           └─► js/main.js (ES-Modul)
                 ├─ js/ui/theme.js      Hell/Dunkel, Akzentfarbe, Haptik, Töne anwenden
                 ├─ js/ui/router.js     Tabs, Seitenstapel, Übergänge, Wisch-zurück
                 ├─ js/views/*.js       Seiten melden sich beim Import an (registerPage)
                 └─ js/views/workout.js laufendes Training (eigene Ebene #workout-root)
service-worker.js  Offline-Cache, Update im Hintergrund
```

Es gibt keinen Build-Schritt. Der Browser lädt die Module direkt; jede Datei
unter `css/`, `js/`, `models/` und die PNG-Icons stehen in `ASSETS` des
Service Workers.

## Schichten

| Ordner | Aufgabe | DOM? | Tests |
|---|---|---|---|
| `js/core/` | Daten (Store) und fachliche Logik | nein* | `tests/*.test.mjs` |
| `js/ui/` | Bausteine: Router, Blätter/Menüs, Zahlenfeld, Diagramme, Körperkarte, Icons | ja | – |
| `js/views/` | Seiten und Blätter der vier Tabs, laufendes Training | ja | Rauchtest |
| `js/mobility/` | Mobility: Übungsbibliothek, Pläne, Player, 3D-Figur | ja | – |
| `js/vendor/` | three.js, GLTFLoader, BufferGeometryUtils (MIT) | – | – |

\* Ausnahmen: `store.js` hängt sich an `window` (storage-Event, Fehlermeldung
bei vollem Speicher), `sound.js` nutzt Web Audio und `document`.

### js/core/

| Datei | Inhalt |
|---|---|
| `store.js` | einziger Zugriff auf `localStorage`: Lesen mit Zwischenspeicher, Schreiben, Migrationen beim Import, Sicherung (Export/Import/Prüfung) |
| `catalog.js` | Übungskatalog (138 Übungen, IDs aus dem Namen abgeleitet: `cat-bankdruecken-langhantel`) |
| `training.js` | Vorschlagswerte, Rekorde, Kennzahlen eines Trainings, Plan-Rotation und Splits, Woche und Wochenserie |
| `progression.js` | Steigerungs-Ziel je Übung: Doppelprogression, Gewichtssprung, Plateau, Wiedereinstieg nach Pause |
| `fatigue.js` | Vorbelastung: Vergleich nur mit Einheiten unter ähnlicher Vorermüdung |
| `muscles.js` | Muskel-Anteile je Übung, Sätze pro Muskel, Erholungs-Faustregel |
| `insights.js` | Wochenreihen, Aktivitätsraster, Gesamtzahlen, Bestwerte nach Wdh |
| `milestones.js` | Meilensteine (Abzeichen) |
| `plates.js` | Scheibenrechner, Aufwärmsätze |
| `templates.js` | Plan-Vorlagen; legt beim Import einmalig den Plan „Oberkörper“ an |
| `supplements.js` | Tageszeiten, Tagesstatus, Serie, Quote, Vorrat, Kalender-Erinnerungen |
| `breaks.js` | Pausen (krank, Urlaub): Wochenziel, pausierte Tage, Wiedereinstieg |
| `days.js` | Tagesschlüssel `JJJJ-MM-TT`, Tageswechsel um 4 Uhr |
| `plan-import.js` | Prompt für eine KI und Parser für deren Antwort |
| `format.js` | deutsche Zahlen/Daten, 1RM (Epley), bester Satz, HTML-Maskierung |
| `sound.js` | synthetisierte Töne (Web Audio) |

### js/ui/

`router.js` (Tabs, Seitenstapel je Tab, iOS-artige Übergänge, Wisch-zurück,
Scrollposition je Seite, Auffangnetz bei Fehlern in einer Seite),
`sheet.js` (Blätter, Menüs am Knopf, Kontextmenüs, Dialoge),
`dom.js` (zentrale Aktionen, Helfer), `keypad.js` (eigenes Zahlenfeld),
`swipe.js` (Wischen zum Löschen), `reorder.js` (Ziehen zum Sortieren),
`chart.js`, `bodymap.js`, `confetti.js`, `sharecard.js` (Teilen-Bild),
`components.js` (Karten, Ringe, Chips …), `icons.js`, `haptics.js`,
`motion.js`, `theme.js`, `toast.js`.

### js/views/

| Datei | Seiten / Blätter |
|---|---|
| `today.js` | Seite `today`: Woche, Hauptkarte, Supplements, Körpergewicht, Erholung, Mobility |
| `training.js` | Seiten `training`, `plan`, `exercise`; Plan-Editor, Vorlagen, Splits, KI-Import |
| `workout.js` | laufendes Training (Vollbild in `#workout-root`), Pausentimer, Fokus-Timer, Zusammenfassung |
| `goal.js` | Darstellung der Steigerungs-Ziele (Karte, Panel, Etiketten) |
| `supplements.js` | Seite `supplements`, Editor, Kalender |
| `history.js` | Seiten `history`, `workout` (Detail); Kalender, Liste, Statistik |
| `body.js`, `breaks.js` | Körpergewicht, Pausen (Blätter und Abschnitte) |
| `settings.js` | Seite `settings`, Sicherung |
| `mobility.js` | Mobility-Kachel und -Liste |
| `picker.js` | Übungsauswahl und -editor |

### js/mobility/

`data.js` und `library.js` (Übungen im Posenformat), `plans.js` (Kick-Routine,
Unterkörper-Plan, Beinplan, Regeln), `routines.js` (Auswahl und Statistik),
`player.js` (geführter Ablauf mit Atemführung und Sprachansage),
`figures.js` (lädt `figure.js` erst bei Bedarf per `import()`),
`figure.js` + `skin.js` (three.js-Szene, Modell `models/figure.glb`).

## Abläufe

### Start (`js/main.js`)

1. `index.html` setzt Hell/Dunkel per Inline-Skript vor dem ersten Bild.
2. Import der Module: `store.js` legt bei leerem Speicher Katalog und
   Einstellungen an und führt Migrationen aus; `templates.js` legt einmalig
   den Plan „Oberkörper“ an; jede Ansicht ruft `registerPage` und
   `registerActions` auf.
3. `applySettings()`, Safe Area kalibrieren, `render()`, ein laufendes
   Training wiederherstellen (`restoreWorkout`).
4. Service Worker registrieren; bei neuer Version einmal neu laden, aber nie
   bei offenem Blatt, Zahlenfeld, Fokus-Timer oder Mobility-Player.
5. Jede Minute und beim Zurückkehren in die App prüfen, ob der Tag gewechselt
   hat (Supplements).

### Rendern

Seiten liefern HTML-Strings (`render(params)`), optional `mount(el)` für
Ereignisse, die nicht über `data-action` laufen. Nach einer Datenänderung ruft
die Ansicht `render()` des Routers, der die aktuelle Seite neu aufbaut. Es gibt
kein virtuelles DOM; Teilaktualisierungen (z. B. im laufenden Training)
passieren gezielt per `qs()`.

### Ereignisse

Ein einziger Klick-Listener (`main.js`) sucht das nächste `[data-action]` und
ruft den Handler, den eine Ansicht mit `registerActions` angemeldet hat.
Handler-Namen sind global – neue Namen eindeutig wählen (Präfix je Ansicht,
z. B. `w-` im Training, `supp-` bei Supplements).

### Service Worker

Cache zuerst. Jede Veröffentlichung ändert den Namen `CACHE`; der Browser
installiert dann alle Dateien frisch (`cache: 'reload'`), übernimmt sofort
(`skipWaiting`, `clients.claim`) und die Seite lädt einmal neu. Fehlt eine
Datei aus `ASSETS` auf dem Server, scheitert die Installation – deshalb
`npm run check:sw`.

## Werkzeuge

| Datei | Zweck |
|---|---|
| `package.json` | nur Entwicklungswerkzeuge, keine Laufzeit-Abhängigkeiten |
| `eslint.config.js` | ESLint 9 mit `recommended`, ohne Stilregeln |
| `tests/` | `node:test`; `setup.mjs` stellt `localStorage` und `window` als Attrappe |
| `scripts/serve.mjs` | lokaler Server ohne Abhängigkeiten |
| `scripts/check-sw.mjs` | ASSETS-Liste und CACHE-Version prüfen |
| `scripts/bump-cache.mjs` | CACHE hochzählen, ASSETS abgleichen |
| `scripts/smoke.mjs` | Rauchtest im Browser mit Playwright |
| `.github/workflows/check.yml` | CI: Lint, Tests, Service-Worker-Prüfung |
