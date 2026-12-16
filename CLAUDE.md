# CLAUDE.md – Arbeitsanleitung für die Gym-App

Private Trainings-App fürs iPhone (Pläne, Training, Supplements, Mobility).
Eine PWA aus reinem HTML, CSS und JavaScript: **kein Build, kein Framework,
kein Server, keine Laufzeit-Abhängigkeiten**. Alle Daten liegen in
`localStorage` auf dem Gerät. Ausgeliefert wird das Repository so, wie es ist,
über GitHub Pages.

Mehr dazu:
- [README.md](README.md) – Funktionen aus Nutzersicht, Gestaltung, Installation
- [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md) – Module, Start, Navigation, Service Worker
- [docs/DATENMODELL.md](docs/DATENMODELL.md) – localStorage-Schlüssel, Formen, Migrationen, Sicherung
- [docs/OFFENE-PUNKTE.md](docs/OFFENE-PUNKTE.md) – gefundene Schwächen, Risiken, Ideen

## Befehle

```bash
npm install          # nur Entwicklungswerkzeuge (ESLint); die App selbst braucht nichts
npm start            # lokaler Server auf http://localhost:8080
npm run check        # alles: Lint + Service-Worker-Prüfung + Tests
npm test             # Logik-Tests (node:test) für js/core/
npm run lint         # ESLint
npm run check:sw     # ASSETS-Liste im Service Worker = vorhandene Dateien?
npm run bump         # CACHE-Version hochzählen und ASSETS abgleichen
npm run smoke        # Rauchtest im Browser (braucht Playwright, siehe Skript)
```

Node 22 oder neuer.

## Pflicht bei jeder Änderung an der App

1. **`npm run bump`**, sobald sich irgendeine Datei unter `css/`, `js/`,
   `models/`, `icons/` oder `index.html` / `manifest.webmanifest` ändert.
   Ohne neuen CACHE-Namen in `service-worker.js` bleibt auf dem iPhone die
   alte Version im Cache. Das Skript nimmt neue Dateien auch in `ASSETS` auf
   und streicht gelöschte – eine gelöschte Datei in `ASSETS` lässt die
   Installation des Updates komplett scheitern.
2. **`npm run check`** muss grün sein. Die CI (`.github/workflows/check.yml`)
   prüft dasselbe und bei Pull Requests zusätzlich, ob der CACHE-Name
   hochgezählt wurde.
3. **README.md** nachziehen, wenn sich eine Funktion für den Nutzer ändert
   (Abschnitt „Funktionen“), und `docs/` bei Änderungen an Aufbau oder Daten.
4. **Neue gespeicherte Daten** nur über `js/core/store.js`: Schlüssel in
   `KEYS`, Getter/Setter in `Store`, Aufnahme in `exportAll`, `importAll`
   und `validateBackup`. Bestehende Daten nie stillschweigend umdeuten –
   dafür gibt es einmalige Migrationen mit Merker in den Einstellungen
   (Muster: `migrateSplits`, `splitsInit`). Siehe docs/DATENMODELL.md.
5. Im Zweifel `npm run smoke` und die Bilder in `.smoke/` ansehen.

## Konventionen

- **Sprache:** Oberfläche, Kommentare, Commit-Nachrichten und Doku auf
  Deutsch. Ansprache in der App per „du“. Code-Bezeichner auf Englisch.
- **Kommentare** erklären das *Warum* (iOS-Eigenheiten, fachliche Regeln),
  in ganzen Sätzen. Diesen Stil beibehalten.
- **Zahlen und Einheiten:** deutsch formatiert über `js/core/format.js`
  (`formatNumber`, `formatWeight`, `plural` …). Zwischen Zahl und Einheit
  ein geschütztes Leerzeichen (`\u00a0`).
- **Schichten:** `js/core/` ist Logik ohne DOM (testbar), `js/ui/` sind
  wiederverwendbare Bausteine, `js/views/` die Seiten und Blätter,
  `js/mobility/` der Mobility-Bereich samt 3D-Figur. Neue Logik gehört nach
  `core/` und bekommt einen Test in `tests/`.
- **Ereignisse:** Elemente tragen `data-action="name"`; Handler meldet die
  Ansicht mit `registerActions({...})` an (ein globaler Klick-Listener in
  `main.js`). Ebenso `data-input` / `data-change` mit `registerInputs`.
- **Seiten:** `registerPage(id, { title, render, mount, right, footer … })`
  in `js/ui/router.js`; Seiten liefern HTML-Strings. Nutzertext immer mit
  `esc()` maskieren.
- **Keine neuen Abhängigkeiten** zur Laufzeit. Fremdcode nur in
  `js/vendor/` (three.js, MIT) und dann in `ASSETS` aufnehmen.
- **Bewegung reduzieren** respektieren (`prefersReducedMotion()`), Haptik
  über `js/ui/haptics.js`, Töne über `js/core/sound.js`.
- **Commits:** deutsche Titelzeile („Bereich: was sich ändert“), darunter
  Stichpunkte nach Gruppen (z. B. „Fehler“, „Flüssiger“), wie im bisherigen
  Verlauf.

## Veröffentlichen

- Standard-Branch ist `claude/gym-app-iphone-fbw6jm`. **Annahme:** GitHub
  Pages veröffentlicht diesen Branch (Ordner `/`). Die Pages-Einstellungen
  ließen sich aus dieser Umgebung nicht abfragen – in *Settings → Pages*
  prüfen.
- Arbeit auf einem eigenen Branch, dann Pull Request in den Standard-Branch.
  Mit dem Merge ist die neue Version live; das iPhone holt sie beim nächsten
  Öffnen im Hintergrund und lädt einmal neu (nie mitten in einer Eingabe,
  siehe `main.js`).

## Lokal testen

- `npm start` und `http://localhost:8080` im Browser, am besten mit
  iPhone-Ansicht in den Entwicklertools.
- Der Service Worker cacht auch lokal. Nach Änderungen in den
  Entwicklertools „Update on reload“ aktivieren oder den Service Worker
  abmelden, sonst sieht man die alte Version.
- Auf dem iPhone selbst nur über HTTPS (GitHub Pages): Service Worker
  laufen nur auf `localhost` oder mit HTTPS.
- Daten zurücksetzen: in den Einstellungen der App oder
  `localStorage.clear()` in der Konsole. Testdaten lassen sich über
  „Sicherung wiederherstellen“ mit einer JSON-Datei einspielen.

## Fallstricke

- `js/core/store.js` liest beim Import sofort `localStorage` und führt
  Migrationen aus; `js/core/templates.js` legt beim Import einmalig den Plan
  „Oberkörper“ an. Tests stellen dafür in `tests/setup.mjs` eine
  Attrappe bereit.
- Der „logische“ Tag beginnt um 4 Uhr (`js/core/days.js`) – für Supplements
  und Pausen. Trainings rechnen nach Kalendertag.
- iOS-Eigenheiten sind im Code ausführlich kommentiert (Safe Area,
  Statusleiste, Tableiste, Haptik über einen unsichtbaren Schalter). Vor
  Änderungen daran die Kommentare und die Commits dazu lesen
  (`git log -S` / `git log -- <datei>`); mehrere Anläufe wurden schon
  zurückgenommen.
- Die 3D-Figur (`js/mobility/figure.js`, three.js, `models/figure.glb`) wird
  erst bei Bedarf per `import()` geladen. Nicht statisch importieren – das
  wären rund 700 KB beim Start.
