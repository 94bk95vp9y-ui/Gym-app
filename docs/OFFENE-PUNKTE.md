# Offene Punkte

Ergebnis der Durchsicht im Dezember 2026 (Commit `bb9ea15`). Der App-Code
wurde dabei **nicht geändert**. Jeder Punkt ist gekennzeichnet:

- **Fakt** – im Code oder per Test/Rauchtest nachgeprüft
- **Vermutung** – Schluss aus dem Code, nicht am Gerät geprüft
- **Offen** – ob es gewollt ist, muss Dani entscheiden

## Gesamteindruck

Der Code ist für ein Projekt ohne Build und ohne Tests ungewöhnlich sauber:
klare Schichten (`core` ohne DOM), ausführliche Kommentare zum *Warum*,
robuste Datenhaltung (Zwischenspeicher, Fehlermeldung bei vollem Speicher,
geprüfte Sicherungen, idempotente Migrationen). ESLint (`recommended`) findet
eine einzige Warnung. Der Rauchtest (alle Tabs, Training starten, Mobility)
läuft ohne Konsolenfehler. Alle 63 neuen Logik-Tests liefen ohne Änderung am
App-Code durch – es wurde also kein Rechenfehler in `js/core/` gefunden.

Grenzen der Durchsicht: Views (`js/views/`, ≈ 6 000 Zeilen) und Mobility
(≈ 5 000 Zeilen) wurden überflogen, nicht Zeile für Zeile geprüft. Nichts
wurde auf einem echten iPhone getestet.

## Kleinigkeiten im Code

1. **Fakt:** Ungenutzter Import `ring` in `js/views/today.js:20`
   (ESLint-Warnung, harmlos).
2. **Fakt:** Kommentare in `js/mobility/library.js` und `js/mobility/data.js`
   verweisen auf alte Dateinamen (`mobility-data.js`, `mobility-figure.js`);
   die Dateien heißen heute `data.js` und `figure.js`.
3. **Erledigt:** README, Abschnitt „Struktur“, nannte `fatigue.js` und
   `sound.js` nicht – in diesem Zug ergänzt.

## Verhalten, das man prüfen sollte

4. **Fakt / Offen:** Bei einer **Neuinstallation** legt `templates.js` den
   persönlichen Plan „Oberkörper“ an, aber keinen Split. Die App zeigt dann
   „Kein Split – Alle Pläne reihum“ und schlägt „Oberkörper“ als nächstes
   Training vor. Der Kommentar in `templates.js` und die README sagen, der
   Plan stehe unter „Weitere Pläne“ – das stimmt nur bei bestehenden Daten
   mit Split. Für eine rein private App vermutlich egal.
5. **Fakt / Offen:** Das **Wochenziel zählt Trainings, nicht
   Trainingstage** (`weekInfo`, `weekStreak` in `training.js`). Zwei
   Trainings am selben Tag zählen doppelt. Die Wochenkreise zeigen dagegen
   Tage.
6. **Fakt / Offen:** Bei kleinem Wochenziel und einigen Pausentagen rundet
   `weekGoal` auf 0, die Woche gilt dann als ganz pausiert. Beispiel: Ziel 3,
   sechs Tage krank → `round(3 × 1/7) = 0`. Wer am siebten Tag trainiert,
   bekommt dafür keine Wochenserie gutgeschrieben, verliert sie aber auch
   nicht.
7. **Fakt:** Die **Kalender-Erinnerungen** (`reminders/*.ics`) liegen nicht
   im Offline-Cache. Ohne Netz lässt sich eine Erinnerung nicht hinzufügen.
   Bewusst so in `scripts/sw-assets.mjs` übernommen (38 Dateien, selten
   gebraucht).

## Risiken

8. **Datenverlust (Vermutung, hohes Gewicht):** Alles liegt nur in
   `localStorage` eines Geräts. Laut WebKit (2020) löscht Safari Daten von
   Websites nach 7 Tagen ohne Nutzung – **zum Home-Bildschirm hinzugefügte
   Web-Apps sind davon ausgenommen**. Beim Entfernen der App vom
   Home-Bildschirm sind die Daten weg (steht so auch in der README). Die App
   erinnert nach 14 Tagen an eine Sicherung und bittet per
   `navigator.storage.persist()` um dauerhaften Speicher. Mehr Schutz gäbe
   nur eine Sicherung außerhalb des Geräts (siehe Ideen).
9. **Speichergröße (Vermutung):** `localStorage` ist in Safari auf etwa 5 MB
   je Website begrenzt. Ein Training belegt grob 1–3 KB JSON; das reicht für
   einige tausend Trainings. Bei voller Grenze meldet die App den Fehler
   (Fakt, getestet in `tests/store.test.mjs`). Messen statt schätzen:
   `JSON.stringify(localStorage).length` in der Konsole.
10. **Vergessenes Cache-Hochzählen (Fakt, jetzt abgesichert):** Ohne neuen
    CACHE-Namen kommt ein Update nie auf dem iPhone an; eine gelöschte Datei
    in `ASSETS` blockiert jedes Update. Beides prüft jetzt
    `npm run check:sw` und die CI.
11. **Große Dateien:** `js/views/workout.js` (≈ 1 800 Zeilen),
    `js/mobility/library.js` (≈ 2 100), `js/views/training.js` (≈ 1 100).
    Funktioniert, erschwert aber Änderungen. Aufteilen nur, wenn ohnehin
    größere Arbeit daran ansteht.
12. **Offen:** Zwei alte Branches (`claude/relaxed-volta-pnz3lg`,
    `claude/serene-wozniak-zobybj`) sind vollständig im Standard-Branch
    enthalten und könnten gelöscht werden. Nicht gelöscht, weil das nicht
    rückgängig zu machen ist.
13. **Offen:** Das Repository ist öffentlich (laut GitHub-API). Der Code
    enthält keine persönlichen Daten (die liegen nur auf dem Gerät), aber
    Pläne wie „Oberkörper“ oder die Kick-Routine sind öffentlich einsehbar.

## Ideen für später (nicht beauftragt, nach Nutzen sortiert)

- **Sicherung bequemer:** „Sicherung erstellen“ öffnet das Teilen-Menü
  (Fallback: Download, `exportBackup` in `views/settings.js`), die Erinnerung
  kommt nach 14 Tagen. Ein Hinweis direkt in der Zusammenfassung nach dem
  Training, wenn die letzte Sicherung alt ist, wäre ein kleiner Schritt mit
  großer Wirkung gegen Datenverlust.
- **Tests für Views:** Der Rauchtest prüft nur, ob Seiten ohne Fehler
  laden. Für wichtige Abläufe (Satz abhaken, Training beenden,
  Zusammenfassung) ließen sich Playwright-Tests ergänzen.
- **Testdaten:** Eine erfundene Sicherung mit einigen Monaten Training in
  `tests/fixtures/` würde Statistik, Rekorde und Steigerung im Browser
  sichtbar machen, ohne echte Daten zu brauchen.
