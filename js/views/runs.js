// Läufe eintragen: keine Aufzeichnung, kein Timer – das Laufen selbst läuft in
// anderen Apps (GPS, Puls). Hier hält man nur fest, DASS und optional wie man
// gelaufen ist, und sieht die Lauftage im Verlauf. Eintragen soll Sekunden
// dauern: öffnen, „Heute“ ist vorgewählt, vielleicht Strecke und Zeit, sichern.
import { Store, uid } from '../core/store.js';
import { keyOf, shiftDay } from '../core/days.js';
import {
  pace, formatPace, formatRunTime, weekRuns, runStats, runDate,
} from '../core/runs.js';
import {
  formatNumber, parseNumber, relativeDay, plural,
} from '../core/format.js';
import { esc, qs, registerActions } from '../ui/dom.js';
import { Icon } from '../ui/icons.js';
import { haptic } from '../ui/haptics.js';
import { render } from '../ui/router.js';
import { openSheet, confirmAction } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { dateBadge } from '../ui/components.js';

const NBSP = ' ';
const FEEL = { easy: 'Locker', ok: 'Normal', hard: 'Hart' };
const PLACE = { outdoor: 'Draußen', treadmill: 'Laufband' };
const LONG_DATE = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

const todayKey = () => keyOf(new Date());
// Ein Kalendertag als ISO-Zeitpunkt (Mitternacht, lokal) für die Datums-Helfer
export const runIso = (key) => runDate(key).toISOString();
const kmText = (km) => `${formatNumber(Math.round(km * 100) / 100)}${NBSP}km`;
const nowTime = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// „5,2 km · 28:30 · 5:29 /km“ – nur, was da ist
export function runSummary(run) {
  const parts = [];
  if (run.km > 0) parts.push(kmText(run.km));
  if (run.seconds > 0) parts.push(formatRunTime(run.seconds));
  const p = pace(run);
  if (p) parts.push(formatPace(p));
  return parts.length ? parts.join(' · ') : 'ohne Details';
}

// Zeile für Listen (Verlauf, Blatt „Läufe“)
export function runRowHtml(run) {
  return `
    <button class="row hist-row run-row" data-action="run-open" data-id="${esc(run.id)}">
      ${dateBadge(runIso(run.date))}
      <div class="row-main">
        <span class="row-title strong">Lauf${run.place === 'treadmill' ? ' · Laufband' : ''}</span>
        <span class="row-sub">${esc(runSummary(run))}</span>
      </div>
      <span class="tag run-tag" aria-hidden="true">${Icon.run}</span>
      <span class="row-chev">${Icon.chevronRight}</span>
    </button>`;
}

// ---------- Karte auf „Heute“ ----------
export function runCardHtml() {
  const runs = Store.getRuns();
  const week = weekRuns();
  const km1 = (km) => formatNumber(Math.round(km * 10) / 10);
  let line1;
  let line2 = '';
  if (!runs.length) {
    line1 = 'Läufe in Sekunden festhalten';
  } else {
    line1 = week.count
      ? `${plural(week.count, 'Lauf', 'Läufe')}${week.km > 0 ? ` · ${km1(week.km)}${NBSP}km` : ''}`
      : 'Diese Woche noch kein Lauf';
    const last = runs[0];
    line2 = `zuletzt ${relativeDay(runIso(last.date))}${last.km > 0 ? ` · ${kmText(last.km)}` : ''}`;
  }
  return `
    <div class="card run-card" role="button" tabindex="0" data-action="runs-open" aria-label="Läufe">
      <span class="icon-tile lg run-ico">${Icon.run}</span>
      <span class="run-main">
        <span class="card-title">Laufen</span>
        <span class="run-sub">${esc(line1)}</span>
        ${line2 ? `<span class="run-sub dim">${esc(line2)}</span>` : ''}
      </span>
      <button class="run-add" data-action="run-add" aria-label="Lauf eintragen">${Icon.plus}</button>
    </div>`;
}

// Nach jeder Änderung: Seite neu aufbauen, ein offenes Blatt „Läufe“ nachziehen
let runsSheet = null;
function afterChange() {
  render();
  if (runsSheet && !runsSheet.closed) runsSheet.setBody(runsSheetBody());
}

// ---------- Eintragen / Bearbeiten ----------
export function openRunEditor(id = null, { date } = {}) {
  const existing = id ? Store.getRuns().find((r) => r.id === id) : null;
  if (id && !existing) return null;
  const today = todayKey();
  const yesterday = shiftDay(today, -1);
  const startDate = existing?.date || date || today;
  const state = {
    mode: startDate === today ? 'today' : startDate === yesterday ? 'yesterday' : 'other',
    feel: existing?.feel || null,
    place: existing?.place || 'outdoor',
    time: !!existing?.time,
  };
  const sec = existing?.seconds > 0 ? existing.seconds : 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const choice = (attr, value, label, on) => `<button type="button" class="choice ${on ? 'active' : ''}" data-r="${attr}" data-v="${value}">${label}</button>`;

  const body = `
    <div class="field run-when">
      <span class="field-label">Wann</span>
      <div class="choices">
        ${choice('when', 'today', 'Heute', state.mode === 'today')}
        ${choice('when', 'yesterday', 'Gestern', state.mode === 'yesterday')}
        ${choice('when', 'other', 'Anderer Tag', state.mode === 'other')}
      </div>
      <input class="input run-date" type="date" data-f="date" max="${today}" value="${startDate}" ${state.mode === 'other' ? '' : 'hidden'} />
      <button type="button" class="run-link" data-r="time-show" ${state.time ? 'hidden' : ''}>Uhrzeit hinzufügen</button>
      <div class="run-time" data-f="time-box" ${state.time ? '' : 'hidden'}>
        <span class="field-label">Uhrzeit (optional)</span>
        <div class="run-time-row">
          <input class="input" type="time" data-f="time" value="${existing?.time || nowTime()}" />
          <button type="button" class="run-link" data-r="time-hide">Entfernen</button>
        </div>
      </div>
    </div>
    <div class="card run-fields">
      <div class="run-col">
        <span class="field-label">Strecke</span>
        <span class="run-in"><input class="run-num" data-f="km" type="text" inputmode="decimal" autocomplete="off" placeholder="5,0" value="${existing?.km > 0 ? formatNumber(existing.km) : ''}" aria-label="Strecke in Kilometern" /><em>km</em></span>
      </div>
      <div class="run-col run-col-time">
        <span class="field-label">Zeit</span>
        <span class="run-hms">
          <span class="run-in"><input class="run-num" data-f="h" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" placeholder="0" value="${h || ''}" aria-label="Stunden" /><em>Std</em></span>
          <span class="run-in"><input class="run-num" data-f="m" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" autocomplete="off" placeholder="28" value="${sec ? m : ''}" aria-label="Minuten" /><em>Min</em></span>
          <span class="run-in"><input class="run-num" data-f="s" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" autocomplete="off" placeholder="30" value="${sec ? String(s).padStart(2, '0') : ''}" aria-label="Sekunden" /><em>Sek</em></span>
        </span>
      </div>
      <p class="run-pace" data-f="pace"></p>
    </div>
    <div class="field">
      <span class="field-label">Gefühl (optional)</span>
      <div class="choices">
        ${Object.entries(FEEL).map(([k, label]) => choice('feel', k, label, state.feel === k)).join('')}
      </div>
    </div>
    <div class="field">
      <span class="field-label">Wo</span>
      <div class="choices">
        ${Object.entries(PLACE).map(([k, label]) => choice('place', k, label, state.place === k)).join('')}
      </div>
    </div>
    <div class="field">
      <label class="field-label" for="run-note">Notiz (optional)</label>
      <textarea class="input" id="run-note" data-f="note" rows="2" placeholder="z. B. Intervalle, Strecke am Fluss">${esc(existing?.note || '')}</textarea>
    </div>
    ${existing ? `
    <div class="section"><div class="list">
      <button type="button" class="row destructive center" data-r="delete"><div class="row-main"><span class="row-title">Lauf löschen</span></div></button>
    </div></div>` : ''}`;

  return openSheet({
    title: existing ? 'Lauf bearbeiten' : 'Lauf eintragen',
    left: { label: 'Abbrechen' },
    right: { label: 'Sichern', style: 'primary', action: (sheet) => save(sheet) },
    full: true,
    body,
    onMount: (sheet) => {
      const box = sheet.body;
      const f = (name) => qs(`[data-f="${name}"]`, box);
      const setActive = (attr, value) => {
        box.querySelectorAll(`[data-r="${attr}"]`).forEach((b) => b.classList.toggle('active', b.dataset.v === value));
      };
      const dateInput = f('date');
      dateInput.hidden = state.mode !== 'other';

      // Live: Pace aus Strecke und Zeit
      const readTime = () => {
        const n = (name) => { const t = f(name).value.trim(); return t === '' ? 0 : /^\d+$/.test(t) ? parseInt(t, 10) : NaN; };
        return n('h') * 3600 + n('m') * 60 + n('s');
      };
      const updatePace = () => {
        const km = parseNumber(f('km').value);
        const seconds = readTime();
        const el = f('pace');
        const p = km > 0 && seconds > 0 ? pace({ km, seconds }) : null;
        el.classList.toggle('on', !!p);
        el.innerHTML = p ? `Pace <b>${esc(formatPace(p))}</b>` : 'Pace erscheint, sobald Strecke und Zeit da sind';
      };
      updatePace();
      box.addEventListener('input', (e) => {
        if (e.target.matches('[data-f="km"], [data-f="h"], [data-f="m"], [data-f="s"]')) updatePace();
      });

      box.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-r]');
        if (!b) return;
        const kind = b.dataset.r;
        if (kind === 'when') {
          state.mode = b.dataset.v;
          setActive('when', state.mode);
          dateInput.hidden = state.mode !== 'other';
          if (state.mode === 'other' && !dateInput.value) dateInput.value = today;
          haptic();
        } else if (kind === 'feel') {
          // Nochmal antippen nimmt die Wahl zurück
          state.feel = state.feel === b.dataset.v ? null : b.dataset.v;
          setActive('feel', state.feel);
          haptic();
        } else if (kind === 'place') {
          state.place = b.dataset.v;
          setActive('place', state.place);
          haptic();
        } else if (kind === 'time-show' || kind === 'time-hide') {
          state.time = kind === 'time-show';
          f('time-box').hidden = !state.time;
          qs('[data-r="time-show"]', box).hidden = state.time;
          haptic();
        } else if (kind === 'delete' && existing) {
          const ok = await confirmAction({ title: 'Lauf löschen?', message: 'Das lässt sich nicht rückgängig machen.', confirmLabel: 'Lauf löschen' });
          if (!ok) return;
          Store.deleteRun(existing.id);
          sheet.close();
          afterChange();
          toast('Lauf gelöscht');
        }
      });
    },
  });

  function save(sheet) {
    const box = sheet.body;
    const f = (name) => qs(`[data-f="${name}"]`, box);
    // Datum
    const date = state.mode === 'today' ? today : state.mode === 'yesterday' ? yesterday : f('date').value;
    if (!date) { toast('Bitte einen Tag wählen'); return; }
    if (date > today) { toast('Das Datum liegt in der Zukunft'); return; }
    // Strecke
    const kmRaw = f('km').value.trim();
    let km = null;
    if (kmRaw) {
      km = parseNumber(kmRaw);
      if (!(km > 0) || km > 300) { toast('Bitte eine Strecke zwischen 0 und 300 km eingeben'); return; }
      km = Math.round(km * 100) / 100;
    }
    // Zeit
    const parts = ['h', 'm', 's'].map((n) => f(n).value.trim());
    if (parts.some((t) => t && !/^\d+$/.test(t))) { toast('Die Zeit bitte als ganze Zahlen eingeben'); return; }
    const [hh, mm, ss] = parts.map((t) => (t ? parseInt(t, 10) : 0));
    const seconds = hh * 3600 + mm * 60 + ss;
    if (seconds > 86400) { toast('Die Zeit darf höchstens 24 Stunden betragen'); return; }
    const time = state.time && f('time').value ? f('time').value : null;
    Store.saveRun({
      id: existing?.id || uid(),
      date,
      time,
      km,
      seconds: seconds > 0 ? seconds : null,
      place: state.place,
      feel: state.feel,
      note: f('note').value.trim(),
    });
    sheet.close();
    afterChange();
    haptic();
    toast(existing ? 'Lauf gespeichert' : 'Lauf eingetragen');
  }
}

// ---------- Ein Lauf ----------
export function openRunDetail(id) {
  const run = Store.getRuns().find((r) => r.id === id);
  if (!run) return null;
  const p = pace(run);
  const facts = [];
  if (run.seconds > 0) facts.push(['Zeit', formatRunTime(run.seconds)]);
  if (p) facts.push(['Pace', formatPace(p)]);
  const row = (title, value) => `<div class="row"><div class="row-main"><span class="row-title">${title}</span></div><span class="row-value" style="color:var(--text)">${esc(value)}</span></div>`;
  const rows = [
    row('Tag', LONG_DATE.format(runDate(run.date))),
    run.time ? row('Uhrzeit', `${run.time} Uhr`) : '',
    run.feel ? row('Gefühl', FEEL[run.feel] || '') : '',
    row('Wo', PLACE[run.place] || PLACE.outdoor),
    run.note ? `<div class="row"><div class="row-main"><span class="row-title">Notiz</span><span class="row-sub run-note">${esc(run.note)}</span></div></div>` : '',
  ].join('');
  const sheet = openSheet({
    title: 'Lauf',
    body: `
      <div class="run-hero">
        ${run.km > 0
    ? `<b class="run-big">${formatNumber(run.km)}<small>km</small></b>`
    : `<span class="icon-tile lg run-ico">${Icon.run}</span>`}
        <span class="run-hero-sub">${run.km > 0 ? '' : 'Lauf ohne Strecke · '}${esc(relativeDay(runIso(run.date)))}</span>
      </div>
      ${facts.length ? `<div class="card"><div class="stats divided" style="--cols:${facts.length}">
        ${facts.map(([label, value]) => `<div class="stat"><b class="num">${esc(value)}</b><span>${label}</span></div>`).join('')}
      </div></div>` : ''}
      <div class="section"><div class="list">${rows}</div></div>
      <div class="section"><div class="list">
        <button type="button" class="row accent center" data-r="edit"><div class="row-main"><span class="row-title">Bearbeiten</span></div></button>
        <button type="button" class="row destructive center" data-r="delete"><div class="row-main"><span class="row-title">Lauf löschen</span></div></button>
      </div></div>`,
    onMount: (s) => {
      s.body.addEventListener('click', async (e) => {
        const b = e.target.closest('[data-r]');
        if (!b) return;
        if (b.dataset.r === 'edit') {
          s.close();
          openRunEditor(run.id);
        } else if (b.dataset.r === 'delete') {
          const ok = await confirmAction({ title: 'Lauf löschen?', message: 'Das lässt sich nicht rückgängig machen.', confirmLabel: 'Lauf löschen' });
          if (!ok) return;
          Store.deleteRun(run.id);
          s.close();
          afterChange();
          toast('Lauf gelöscht');
        }
      });
    },
  });
  return sheet;
}

// ---------- Blatt „Läufe“ (Karte auf „Heute“) ----------
function runsSheetBody() {
  const runs = Store.getRuns();
  if (!runs.length) {
    return `
      <div class="empty-state">
        <span class="empty-icon">${Icon.run}</span>
        <strong>Noch kein Lauf</strong>
        <p>Trag kurz ein, wann du gelaufen bist – Strecke und Zeit sind optional. Aufgezeichnet wird in deiner Lauf-App.</p>
        <button class="btn btn-primary" data-action="run-add">${Icon.plus} Lauf eintragen</button>
      </div>`;
  }
  const st = runStats();
  const week = weekRuns();
  const km1 = (km) => formatNumber(Math.round(km * 10) / 10);
  return `
    <div class="card"><div class="stats divided" style="--cols:3">
      <div class="stat"><b class="num">${km1(week.km)}<small>km</small></b><span>Diese Woche</span></div>
      <div class="stat"><b class="num">${km1(st.thisMonth.km)}<small>km</small></b><span>Dieser Monat</span></div>
      <div class="stat"><b class="num">${km1(st.km)}<small>km</small></b><span>Gesamt</span></div>
    </div></div>
    <div class="section"><button class="btn btn-primary btn-block" data-action="run-add">${Icon.plus} Lauf eintragen</button></div>
    <div class="section">
      <div class="section-head"><h2>Letzte Läufe</h2><span class="meta">${runs.length}</span></div>
      <div class="list">${runs.slice(0, 40).map(runRowHtml).join('')}</div>
    </div>`;
}

export function openRunsSheet() {
  runsSheet = openSheet({
    title: 'Läufe',
    full: Store.getRuns().length > 2,
    body: runsSheetBody(),
    onClose: () => { runsSheet = null; },
  });
  return runsSheet;
}

registerActions({
  'run-add': () => openRunEditor(),
  'runs-open': () => openRunsSheet(),
  'run-open': (el) => openRunDetail(el.dataset.id),
});
