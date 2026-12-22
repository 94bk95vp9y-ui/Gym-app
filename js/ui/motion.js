// Bewegung: eine Handvoll Kurven und Bausteine für die ganze App.
//
// Regeln, damit es auf dem iPhone flüssig bleibt:
// · Bewegt werden nur transform und opacity – das übernimmt die Grafikkarte.
// · Kurven sind immer cubic-bezier. Federn als linear(…) rechnet Safari im
//   selben Thread wie die App; sie stocken, sobald dort etwas zu tun ist.
// · Was über eine Strecke gleitet, schießt nicht übers Ziel hinaus. Einen
//   Hauch Federung haben nur kleine Dinge, die an Ort und Stelle wachsen.
// · Erst zeichnen, dann bewegen (afterPaint): sonst fehlt der Anfang.
import { qsa, prefersReducedMotion } from './dom.js';

export const EASE = {
  move: 'cubic-bezier(0.32, 0.72, 0, 1)', // Seiten, Blätter, Markierungen
  out: 'cubic-bezier(0.22, 1, 0.36, 1)', // Inhalte, die erscheinen
  pop: 'cubic-bezier(0.34, 1.3, 0.64, 1)', // Haken, Knöpfe
};
// Anfangstempo von EASE.move im Verhältnis zum Durchschnitt (0.72 / 0.32).
// Damit übernimmt eine Bewegung nach dem Loslassen genau das Fingertempo.
const MOVE_START = 2.25;
export function releaseMs(distance, velocity, min = 180, max = 420) {
  return Math.round(Math.max(min, Math.min(max, (MOVE_START * distance) / Math.max(0.35, Math.abs(velocity)))));
}

// Läuft, sobald das aktuelle Bild auf dem Schirm ist
export function afterPaint(fn) {
  requestAnimationFrame(() => setTimeout(fn, 0));
}

// Einmalige Animation, die nichts zurücklässt
export function play(el, frames, opts) {
  if (!el || !el.animate || prefersReducedMotion()) return null;
  return el.animate(frames, { easing: EASE.out, duration: 300, fill: 'backwards', ...opts });
}

// Inhalt wurde gewechselt (Tab, Segment, Monat): er kommt aus der Richtung,
// in die man geht. dir: 1 = von rechts, -1 = von links, 0 = nur einblenden
export function slideIn(el, dir = 0, { distance = 26, duration = 320 } = {}) {
  return play(el, [
    { opacity: 0, transform: `translateX(${dir * distance}px)` },
    { opacity: 1, transform: 'translateX(0)' },
  ], { duration });
}

// Daumen eines Segments nach einem Neuaufbau vom alten Platz weitergleiten
export function segIndexes(scope) {
  return scope ? qsa('.seg', scope).map((s) => +s.style.getPropertyValue('--i') || 0) : [];
}
export function glideSegs(scope, before) {
  const segs = scope ? qsa('.seg', scope) : [];
  if (!before.length || segs.length !== before.length) return;
  segs.forEach((s, i) => {
    const to = +s.style.getPropertyValue('--i') || 0;
    if (to === before[i]) return;
    play(s.querySelector('.seg-thumb'), [
      { transform: `translateX(${before[i] * 100}%)` }, { transform: `translateX(${to * 100}%)` },
    ], { duration: 380, easing: EASE.move });
  });
}

// ---------- Daten, die sich beim Öffnen aufbauen ----------
// Säulen wachsen; mit from (alte Höhen in %) gehen sie von dort aus weiter
export function barHeights(scope) {
  return scope ? qsa('.wchart-col i', scope).map((i) => parseFloat(i.style.height) || 0) : [];
}
export function growBars(scope, from = null, delay = 0) {
  if (!scope) return;
  const bars = qsa('.wchart-col i', scope);
  const same = from && from.length === bars.length;
  bars.forEach((b, i) => {
    const h = parseFloat(b.style.height) || 0;
    if (!h || (same && Math.abs(from[i] - h) < 0.5)) return;
    play(b, [
      { transform: `scaleY(${same ? (from[i] / h).toFixed(3) : 0})` }, { transform: 'scaleY(1)' },
    ], { duration: same ? 420 : 560, easing: EASE.move, delay: delay + (same ? 0 : i * 18) });
  });
}

// Alles, was Werte zeigt, baut sich einmal auf: Ringe laufen zu, Säulen und
// Balken wachsen, Linien ziehen sich von links nach rechts
export function enliven(scope, delay = 90) {
  if (!scope || prefersReducedMotion()) return;
  qsa('.ring-fill', scope).slice(0, 8).forEach((c) => {
    const len = c.getAttribute('stroke-dasharray');
    const to = c.getAttribute('stroke-dashoffset');
    if (len === to) return;
    play(c, [{ strokeDashoffset: len }, { strokeDashoffset: to }], { duration: 700, delay });
  });
  growBars(scope, null, delay);
  qsa('.bar-track i', scope).slice(0, 16).forEach((b, i) => {
    play(b, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 560, easing: EASE.move, delay: delay + i * 22 });
  });
  qsa('.chart-svg, .spark', scope).slice(0, 4).forEach((s) => {
    play(s, [{ clipPath: 'inset(-8px 100% -8px -8px)' }, { clipPath: 'inset(-8px -8px -8px -8px)' }], { duration: 760, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', delay });
  });
  qsa('.ch-dot', scope).slice(0, 4).forEach((d) => {
    play(d, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: delay + 620 });
  });
}

// ---------- Verschieben statt springen ----------
// Vor einer Änderung die Lage merken, danach jedes Element vom alten Platz an
// den neuen gleiten lassen. Gemessen wird nur zweimal, bewegt nur mit
// transform. collect() liefert [Schlüssel, Element, Schlüssel des Rahmens?];
// was in einem Rahmen liegt, der selbst gleitet, bewegt sich nur um den Rest.
export function shift(collect, mutate, { duration = 420 } = {}) {
  if (prefersReducedMotion()) { mutate(); return; }
  const before = new Map(collect().map(([key, el]) => [key, el.getBoundingClientRect().top]));
  mutate();
  // Läuft noch eine frühere Verschiebung, geht es von dort weiter
  const after = collect();
  after.forEach(([, el]) => el.getAnimations().forEach((a) => { if (!a.animationName && !a.transitionProperty) a.cancel(); }));
  const vh = window.innerHeight;
  const moves = [];
  const moved = new Map();
  after.forEach(([key, el, frame]) => {
    const r = el.getBoundingClientRect();
    const old = before.get(key);
    if (old === undefined) { if (r.top < vh && r.bottom > 0) moves.push([el, null]); return; }
    const dy = old - r.top - (moved.get(frame) || 0);
    moved.set(key, dy);
    // Nur, was vorher oder nachher zu sehen ist
    const seen = (top) => top < vh && top + r.height > 0;
    if (Math.abs(dy) > 0.5 && (frame || seen(old) || seen(r.top))) moves.push([el, dy]);
  });
  moves.forEach(([el, dy]) => {
    if (dy === null) play(el, [{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 300, delay: 60 });
    else play(el, [{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration, easing: EASE.move });
  });
}
