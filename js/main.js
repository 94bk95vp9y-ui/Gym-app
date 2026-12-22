// Einstiegspunkt: Thema anwenden, Ansichten laden, globale Ereignisse.
import { applySettings, syncPhase } from './ui/theme.js';
import { dayKey } from './core/supplements.js';
import { registerActions, runAction, runInput } from './ui/dom.js';
import { render, pop, switchTab } from './ui/router.js';
import { topSheet } from './ui/sheet.js';
import { enableChartScrub } from './ui/chart.js';
import { toast } from './ui/toast.js';
import './views/today.js';
import './views/training.js';
import './views/supplements.js';
import './views/history.js';
import './views/settings.js';
import { restoreWorkout, onVisible as workoutVisible } from './views/workout.js';

// ---------- Safe Area und fehlender Streifen unten ----------
// Die installierte Web-App auf dem iPhone meldet ihre Höhe je nach
// iOS-Version unterschiedlich. Ist der Bildschirm messbar höher als die
// Seite, fehlt irgendwo ein Streifen von der Höhe der Statusleiste:
// - Beginnt die Seite unter der Statusleiste (älteres Verhalten), hat das
//   System den Platz oben abgezogen; die Seite reicht bis zur Unterkante,
//   meldet unten aber trotzdem eine Safe Area – die darf dann nicht noch
//   einmal dazugerechnet werden.
// - Beginnt die Seite ganz oben unter der Statusleiste (iOS 26), endet sie
//   um genau diesen Streifen zu früh. Dann wird alles, was unten sitzt, um
//   den Streifen nach unten verlängert (--vb, siehe base.css), und die Safe
//   Area unten (Home-Balken) gilt wie gemeldet.
function insetTop() {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  const h = probe.getBoundingClientRect().height;
  probe.remove();
  return h;
}

function calibrateSafeArea() {
  const root = document.documentElement;
  const missing = Math.round(window.screen.height - window.innerHeight);
  const portrait = window.innerWidth < window.innerHeight;
  const short = navigator.standalone === true && portrait && missing > 8 && missing < 140;
  const fromTop = short && insetTop() >= missing - 8;
  root.classList.toggle('vb-fix', fromTop);
  root.style.setProperty('--vb', fromTop ? `${missing}px` : '0px');
  root.style.setProperty('--safe-bottom', short && !fromTop ? '0px' : 'env(safe-area-inset-bottom, 0px)');
}

// ---------- Globale Ereignisse ----------
registerActions({
  tab: (el) => switchTab(el.dataset.tab),
  'nav-back': () => pop(),
});

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  runAction(el.dataset.action, el, e);
});
// Karten mit role="button" (sie enthalten selbst Knöpfe) per Tastatur bedienbar
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = e.target;
  if (!(el instanceof HTMLElement) || el.getAttribute('role') !== 'button' || !el.dataset.action) return;
  e.preventDefault();
  el.click();
});
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-input]');
  if (el) runInput(el.dataset.input, el, e);
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (el) runInput(`change:${el.dataset.change}`, el, e);
});

// Die App bleibt auf dem iPhone oft tagelang im Speicher. Kommt sie zurück,
// muss zumindest der Tag stimmen – sonst stünden noch die abgehakten
// Supplements von gestern da. Auch wer über Mitternacht offen bleibt, sieht
// den neuen Tag spätestens nach einer Minute. Offene Blätter werden nicht
// weggerissen; der Wechsel folgt, sobald sie zu sind.
let renderedDay = dayKey();
function checkDay() {
  if (dayKey() === renderedDay || topSheet()) return;
  renderedDay = dayKey();
  window.dispatchEvent(new CustomEvent('daychange'));
  render();
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  workoutVisible();
  syncPhase();
  checkDay();
});
window.addEventListener('sheets-closed', checkDay);
setInterval(() => { if (document.visibilityState === 'visible') checkDay(); }, 60000);

// Voller Speicher: Safari wirft beim Schreiben. Die Änderung ist dann nicht
// gespeichert – lieber laut sagen als still verlieren.
let storageWarned = 0;
window.addEventListener('storage-failed', () => {
  if (Date.now() - storageWarned < 10000) return;
  storageWarned = Date.now();
  toast('Speichern fehlgeschlagen – Speicher voll? Bitte Sicherung erstellen.', { duration: 6000 });
  // Anzeige auf den tatsächlich gespeicherten Stand zurückholen
  if (!topSheet()) setTimeout(render, 0);
});

applySettings();
enableChartScrub();
calibrateSafeArea();
window.addEventListener('resize', calibrateSafeArea);
window.addEventListener('orientationchange', () => setTimeout(calibrateSafeArea, 150));
render();
restoreWorkout();
// Der Auftakt beim Start (css/designs.css, .boot) läuft genau einmal
setTimeout(() => document.documentElement.classList.remove('boot'), 1800);

// Den Browser bitten, die Daten nicht von selbst zu löschen, wenn der
// Speicher knapp wird. Ob und wann Safari das gewährt, entscheidet der
// Browser selbst – es gibt keine Rückfrage und keinen Nachteil.
const storage = navigator.storage;
if (storage?.persist) {
  Promise.resolve(storage.persisted ? storage.persisted() : false)
    .then((done) => done || storage.persist())
    .catch(() => {});
}

// Offline-Cache. Die App startet aus dem Cache; ist eine neue Version
// veröffentlicht, installiert sie sich im Hintergrund und übernimmt. Dann
// einmal neu laden, damit nicht alte und neue Dateien gemischt laufen – aber
// nie mitten in einer Eingabe: bei offenem Blatt oder laufendem Training erst
// beim nächsten Zurückkehren in die App (alle Daten sind ohnehin gespeichert).
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  let pendingReload = false;
  const busy = () => document.documentElement.classList.contains('sheet-open')
    || document.documentElement.classList.contains('kp-open')
    || !!document.querySelector('.focus-timer, .player');
  const reloadNow = () => { pendingReload = false; window.location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return; // erste Installation: nichts zu tauschen
    if (busy()) pendingReload = true; else reloadNow();
  });
  document.addEventListener('visibilitychange', () => {
    if (pendingReload && document.visibilityState === 'visible' && !busy()) reloadNow();
  });
  window.addEventListener('sheets-closed', () => { if (pendingReload && !busy()) reloadNow(); });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js', { updateViaCache: 'none' })
      .then((reg) => {
        // Beim Zurückkehren in die App nach einer neuen Version schauen
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => {});
        });
      })
      .catch(() => {});
  });
}
