// Läufe: Rechnen ohne Oberfläche. Die App zeichnet keine Läufe auf – hier wird
// nur eingetragen, wann man gelaufen ist (optional mit Strecke und Zeit).
// Läufe zählen weder zum Wochenziel noch zur Serie.
import { Store } from './store.js';
import { keyOf } from './days.js';

const NBSP = ' ';
const pad = (n) => String(n).padStart(2, '0');
const dateOf = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };

// Sekunden je Kilometer; ohne Strecke oder Zeit gibt es keine Pace
export function pace(run) {
  if (!run || !(run.km > 0) || !(run.seconds > 0)) return null;
  return run.seconds / run.km;
}

// „5:24 /km“
export function formatPace(sec) {
  if (!(sec > 0)) return '';
  let m = Math.floor(sec / 60);
  let s = Math.round(sec - m * 60);
  if (s === 60) { m += 1; s = 0; }
  return `${m}:${pad(s)}${NBSP}/km`;
}

// „28:30“ oder „1:02:15“
export function formatRunTime(sec) {
  const total = Math.round(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

// Sekunden aus „28:30“, „28“ (Minuten), „1:02:15“ oder „28 min“; sonst null
export function parseRunTime(text) {
  const t = String(text ?? '').trim().toLowerCase().replace(',', '.');
  if (!t) return null;
  const unit = t.match(/^(\d+(?:\.\d+)?)\s*(?:min|m|minuten)?$/);
  if (unit) {
    const sec = Math.round(parseFloat(unit[1]) * 60);
    return sec > 0 ? sec : null;
  }
  const parts = t.split(':');
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  const nums = parts.map(Number);
  const [h, m, s] = nums.length === 3 ? nums : [0, nums[0], nums[1]];
  if (m > 59 && nums.length === 3) return null;
  if (s > 59) return null;
  const sec = h * 3600 + m * 60 + s;
  return sec > 0 ? sec : null;
}

export function runsInRange(fromDate, toDate) {
  return Store.getRuns().filter((r) => r.date >= fromDate && r.date <= toDate);
}

function mondayOf(now) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
}

const sum = (list, field) => list.reduce((n, r) => n + (r[field] > 0 ? r[field] : 0), 0);

// Diese Woche (Montag bis Sonntag)
export function weekRuns(now = new Date()) {
  const monday = mondayOf(now);
  const list = runsInRange(keyOf(monday), keyOf(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)));
  return { count: list.length, km: sum(list, 'km'), seconds: sum(list, 'seconds') };
}

export function runStats(now = new Date()) {
  const runs = Store.getRuns();
  const withKm = runs.filter((r) => r.km > 0);
  const longest = withKm.reduce((best, r) => (!best || r.km > best.km ? r : best), null);
  const fastest = runs.filter((r) => r.km >= 3 && pace(r)).reduce((best, r) => (!best || pace(r) < pace(best) ? r : best), null);
  const month = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  const thisMonth = runs.filter((r) => r.date.startsWith(month));
  const monday = mondayOf(now);
  const weekly = [];
  for (let i = 11; i >= 0; i -= 1) {
    const from = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - i * 7);
    const list = runsInRange(keyOf(from), keyOf(new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6)));
    weekly.push({ from, count: list.length, km: sum(list, 'km') });
  }
  return {
    count: runs.length,
    km: sum(runs, 'km'),
    seconds: sum(runs, 'seconds'),
    longest,
    fastest,
    thisMonth: { count: thisMonth.length, km: sum(thisMonth, 'km') },
    weekly,
  };
}

// Tage mit Lauf – je Stand der Läufe einmal gebaut (die Liste bekommt bei
// jeder Änderung eine neue Identität)
let daysCache = { source: null, days: new Set() };
export function runDays() {
  const runs = Store.getRuns();
  if (daysCache.source !== runs) daysCache = { source: runs, days: new Set(runs.map((r) => r.date)) };
  return daysCache.days;
}

// Hilfen für die Anzeige
export { dateOf as runDate };
