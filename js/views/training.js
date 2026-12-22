// Tab „Training“: Pläne und Übungen, Detailseiten, Plan-Editor, KI-Import.
import { Store, MUSCLE_GROUPS, REST_OPTIONS, DEFAULT_PLAN_SETS, uid } from '../core/store.js';
import {
  nextPlan, planArt, activePlans, otherPlans, archivedPlans, lastDoneMap, planMinutes, planMuscles, plannedSets, lastPerformanceMap, exerciseHistory,
} from '../core/training.js';
import {
  formatSet, formatSetList, formatNumber, formatRest, formatDate, relativeDay, plural, unitLabel, loadUnit,
} from '../core/format.js';
import { buildPlanPrompt, parsePlanText, normalizeExerciseName } from '../core/plan-import.js';
import { esc, qs, registerActions, registerInputs } from '../ui/dom.js';
import { enliven, glideSegs, segIndexes, slideIn } from '../ui/motion.js';
import { Icon } from '../ui/icons.js';
import { haptic, HAP } from '../ui/haptics.js';
import { registerPage, render, push, pop } from '../ui/router.js';
import {
  openSheet, actionSheet, confirmAction, alertDialog, openMenu, registerContextMenu,
} from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { lineChart } from '../ui/chart.js';
import { enableReorder } from '../ui/reorder.js';
import { chev, chips, iconTile, emptyState, TINT } from '../ui/components.js';
import { openExercisePicker, openExerciseEditor, filterExercises, groupedHtml } from './picker.js';
import { progressionOf, loadOf } from '../core/progression.js';
import { repRecords, exerciseSeries } from '../core/insights.js';
import { planReadiness } from '../core/muscles.js';
import {
  goalTagHtml, goalPanelHtml, goalSettingsHtml, animateGoal,
} from './goal.js';
import { startRoutine, startBlank } from './workout.js';
import { PLAN_TEMPLATES, resolveTemplate, applyTemplate } from '../core/templates.js';
import { mobilityListHtml, mountMobilityList } from './mobility.js';

const ui = { seg: 'plans', query: '', group: 'all', exMetric: 'e1rm' };

function unit() { return unitLabel(Store.getSettings().unit); }

// ---------- Wurzelseite ----------
const SEGMENTS = [{ id: 'plans', label: 'Pläne' }, { id: 'exercises', label: 'Übungen' }, { id: 'mobility', label: 'Mobility' }];

function bodyHtml() {
  if (ui.seg === 'exercises') return exercisesHtml();
  if (ui.seg === 'mobility') return mobilityListHtml();
  return plansHtml();
}
function segHtml() {
  const items = SEGMENTS;
  const i = items.findIndex((x) => x.id === ui.seg);
  return `
    <div class="seg-wrap">
      <div class="seg" id="training-seg" style="--n:${items.length};--i:${i}">
        ${items.map((x) => `<button class="${x.id === ui.seg ? 'active' : ''}" data-action="training-seg" data-seg="${x.id}">${HAP}${x.label}</button>`).join('')}
        <span class="seg-thumb"></span>
      </div>
    </div>`;
}

function lastLabel(lastDone, r) {
  return lastDone.has(r.id) ? `zuletzt ${relativeDay(lastDone.get(r.id))}` : 'noch nicht trainiert';
}

// Wie erholt sind die Zielmuskeln des Plans? Nur zeigen, wenn es etwas zu
// sagen gibt (der Plan wurde schon trainiert und ist nicht längst erholt).
function readinessHtml(r) {
  const pct = planReadiness(r);
  if (pct === null || pct > 0.85) return '';
  const p = Math.round(pct * 100);
  return `<span class="ready-pill ${p < 50 ? 'low' : ''}" title="Erholung der Zielmuskeln">${Icon.clock}${p} % erholt</span>`;
}

function quickTilesHtml() {
  return `
    <div class="section">
      <div class="tiles quick-tiles">
        <button class="tile" data-action="start-blank">
          ${iconTile(Icon.plus, TINT.green, 'lg')}
          <div><div class="tile-title">Frei</div><div class="tile-sub">Leeres Training</div></div>
        </button>
        <button class="tile" data-action="plan-templates">
          ${iconTile(Icon.grid, TINT.orange, 'lg')}
          <div><div class="tile-title">Vorlagen</div><div class="tile-sub">Bewährte Pläne</div></div>
        </button>
        <button class="tile" data-action="plan-import">
          ${iconTile(Icon.chat, TINT.purple, 'lg')}
          <div><div class="tile-title">Mit KI</div><div class="tile-sub">Plan diktieren</div></div>
        </button>
      </div>
    </div>`;
}

// Plan-Karte mit Play-Knopf; Lang drücken öffnet das Kontextmenü
function planCardHtml(r, lastDone, isNext, index = null) {
  return `
        <div class="plan-card ${planArt(r.id)} ${isNext ? 'next' : ''}" data-action="open-plan" data-menu="plan" data-id="${r.id}" role="button" tabindex="0">
          ${index !== null ? `<span class="num-badge">${index + 1}</span>` : ''}
          <div class="plan-card-main">
            <div class="plan-card-title"><span>${esc(r.name)}</span>${isNext ? '<span class="tag">Als Nächstes</span>' : ''}</div>
            <div class="plan-card-meta">${plural(r.exerciseIds.length, 'Übung', 'Übungen')} · ${lastLabel(lastDone, r)}</div>
            <div class="plan-card-foot">${chips(planMuscles(r))}${readinessHtml(r)}</div>
          </div>
          <button class="play-btn" data-action="start-routine" data-id="${r.id}" aria-label="${esc(r.name)} starten" ${r.exerciseIds.length ? '' : 'disabled'}>${Icon.play}</button>
        </div>`;
}

// Kopf der Plan-Liste: der aktuelle Split mit „Wechseln“
function splitHeadHtml(plans, next) {
  const split = Store.getActiveSplit();
  const meta = !split ? 'Alle Pläne reihum – lege einen Split an, um sie zu ordnen'
    : !plans.length ? 'Noch keine Pläne'
      : `${plural(plans.length, 'Plan', 'Pläne')}${next && plans.length > 1 ? ` · nächstes: ${esc(next.name)}` : ''}`;
  return `
    <div class="card split-head">
      <div class="split-head-main">
        <span class="split-label">Aktueller Split</span>
        <div class="split-name">${esc(split ? split.name : 'Kein Split')}</div>
        <div class="split-meta">${meta}</div>
      </div>
      <button class="split-switch" data-action="${split ? 'split-switch' : 'split-new'}">${split ? `Wechseln ${Icon.chevronDown}` : 'Neuer Split'}</button>
    </div>`;
}

function otherPlansHtml(others, lastDone) {
  if (!others.length) return '';
  return `
    <div class="section">
      <div class="section-head"><h2>Weitere Pläne</h2><span class="meta">nicht im Split</span></div>
      <div class="list">${others.map((r) => `
        <div class="row other-plan" data-action="open-plan" data-menu="plan" data-id="${r.id}" role="button" tabindex="0">
          <div class="row-main"><span class="row-title">${esc(r.name)}</span>
            <span class="row-sub">${plural(r.exerciseIds.length, 'Übung', 'Übungen')} · ${lastLabel(lastDone, r)}</span></div>
          <button class="icon-btn" data-action="split-add-plan" data-id="${r.id}" aria-label="Zum Split hinzufügen">${Icon.plus}</button>
          <button class="play-btn sm" data-action="start-routine" data-id="${r.id}" aria-label="${esc(r.name)} starten" ${r.exerciseIds.length ? '' : 'disabled'}>${Icon.play}</button>
        </div>`).join('')}
      </div>
    </div>`;
}

function archiveRowHtml() {
  const n = archivedPlans().length;
  if (!n) return '';
  return `
    <div class="section">
      <div class="list icons">
        <button class="row" data-action="open-archive">
          ${iconTile(Icon.archive, TINT.gray)}
          <div class="row-main"><span class="row-title">Archiv</span></div>
          <span class="row-value">${n}</span>${chev}
        </button>
      </div>
    </div>`;
}

function plansHtml() {
  if (!Store.getRoutines().length) {
    return `
      ${emptyState({
    icon: Icon.dumbbell,
    title: 'Noch keine Pläne',
    text: 'Starte mit einer bewährten Vorlage – oder stell deinen Plan selbst zusammen.',
    action: '<button class="btn btn-primary" data-action="plan-templates">Vorlage wählen</button><button class="btn btn-secondary" data-action="plan-new" style="margin-top:8px">Selbst erstellen</button>',
  })}
      ${quickTilesHtml()}`;
  }
  const plans = activePlans();
  const next = nextPlan(plans);
  const lastDone = lastDoneMap();
  return `
    ${splitHeadHtml(plans, next)}
    ${plans.length ? `<div class="plan-cards">${plans.map((r, i) => planCardHtml(r, lastDone, r === next && plans.length > 1, i)).join('')}</div>` : `
    <div class="card split-empty">
      <p>Dieser Split hat noch keine Pläne.</p>
      <button class="btn btn-tinted" data-action="split-edit">Split bearbeiten</button>
    </div>`}
    ${otherPlansHtml(otherPlans(), lastDone)}
    ${archiveRowHtml()}
    ${quickTilesHtml()}`;
}

function exerciseRow(last) {
  return (ex) => {
    const info = last.get(ex.id);
    return `
      <button class="row" data-action="open-exercise" data-menu="exercise" data-id="${ex.id}">
        <div class="row-main">
          <span class="row-title">${esc(ex.name)}</span>
          ${info ? `<span class="row-sub">${esc(formatSet(info.best, loadUnit(unit(), loadOf(ex), true)))} · ${relativeDay(info.date)}</span>` : ''}
        </div>${chev}
      </button>`;
  };
}

function exerciseListHtml() {
  const all = Store.getExercises();
  const list = ui.group === 'all' ? all : all.filter((e) => e.muscleGroup === ui.group);
  const found = filterExercises(list, ui.query);
  if (!found.length && ui.query.trim()) {
    return emptyState({
      icon: Icon.search,
      title: 'Keine Übung gefunden',
      text: ui.group === 'all' ? 'Leg sie einfach an – sie steht dann in Plänen und im Training zur Wahl.' : 'Vielleicht unter einer anderen Muskelgruppe – oder neu anlegen.',
      action: `<button class="btn btn-tinted" data-action="ex-create-from-search">${Icon.plus} „${esc(ui.query.trim())}“ anlegen</button>`,
    });
  }
  return groupedHtml(found, exerciseRow(lastPerformanceMap()));
}

function filterChipsHtml() {
  const used = new Set(Store.getExercises().map((e) => e.muscleGroup));
  const groups = ['all', ...MUSCLE_GROUPS.filter((g) => used.has(g))];
  return `<div class="filter-chips" id="ex-filters">${groups.map((g) => `
    <button class="filter-chip ${ui.group === g ? 'active' : ''}" data-action="ex-filter" data-group="${esc(g)}">${g === 'all' ? 'Alle' : esc(g)}</button>`).join('')}</div>`;
}

function exercisesHtml() {
  return `
    <label class="search">${Icon.search}<input class="input" type="search" placeholder="Übung suchen" value="${esc(ui.query)}" data-input="ex-search" autocomplete="off" /></label>
    ${filterChipsHtml()}
    <div id="ex-list">${exerciseListHtml()}</div>`;
}

registerPage('training', {
  title: 'Training',
  right: () => `<button class="nav-btn icon-only" data-action="training-add" aria-label="Hinzufügen">${Icon.plus}</button>`,
  render: () => `${segHtml()}<div id="training-body">${bodyHtml()}</div>`,
  mount: (content) => { if (ui.seg === 'mobility') mountMobilityList(content); },
});

// ---------- Plan ----------
registerPage('plan', {
  title: ({ id }) => Store.getRoutine(id)?.name || 'Plan',
  right: ({ id }) => `<button class="nav-btn" data-action="plan-edit" data-id="${id}">Bearbeiten</button>`,
  render: ({ id }) => {
    const r = Store.getRoutine(id);
    if (!r) return '<p class="empty">Dieser Plan existiert nicht mehr.</p>';
    const minutes = planMinutes(r);
    const lastDone = lastDoneMap();
    const last = lastPerformanceMap();
    const rows = r.exerciseIds.filter((eid) => Store.getExercise(eid)).map((eid, i) => {
      const ex = Store.getExercise(eid);
      const info = last.get(eid);
      const tag = goalTagHtml(progressionOf(ex).target, unit());
      return `
        <button class="row plan-ex" data-action="open-exercise" data-id="${eid}">
          <span class="num-badge">${i + 1}</span>
          <div class="row-main">
            <span class="row-title">${esc(ex.name)}</span>
            <span class="row-sub">${plural(plannedSets(r, eid), 'Satz', 'Sätze')} · ${info ? `zuletzt ${esc(formatSet(info.best, loadUnit(unit(), loadOf(ex), true)))}` : esc(ex.muscleGroup)}</span>
          </div>
          ${tag}${chev}
        </button>`;
    }).join('');
    const inSplits = Store.getSplits().filter((x) => x.routineIds.includes(r.id)).map((x) => x.name);
    return `
      <div class="detail-head">
        <h1 class="detail-title">${esc(r.name)}</h1>
        <p class="detail-meta">${plural(r.exerciseIds.length, 'Übung', 'Übungen')}${minutes ? ` · ca. ${minutes} Min` : ''} · ${lastLabel(lastDone, r)}</p>
        ${inSplits.length ? `<p class="detail-meta">Im Split: ${esc(inSplits.join(', '))}</p>` : ''}
        ${r.archived ? `<div class="list" style="margin:12px 0"><div class="row"><div class="row-main"><span class="row-title">Archiviert</span><span class="row-sub">Der Plan erscheint nicht in Listen und Auswahl.</span></div><button class="btn btn-tinted btn-sm" data-action="plan-restore" data-id="${r.id}">Wiederherstellen</button></div></div>` : ''}
        ${chips(planMuscles(r, 5))}
        <button class="btn btn-primary btn-block detail-cta" data-action="start-routine" data-id="${r.id}" ${r.exerciseIds.length ? '' : 'disabled'}>${Icon.play} Training starten</button>
      </div>
      ${rows ? `<div class="list">${rows}</div>` : emptyState({ icon: Icon.dumbbell, title: 'Noch keine Übungen', text: 'Tippe oben auf „Bearbeiten“, um Übungen hinzuzufügen.' })}`;
  },
});

// ---------- Übung ----------
function exerciseStatsHtml(ex, middle = '') {
  const h = exerciseHistory(ex.id);
  if (!h.sessions.length) {
    return emptyState({ icon: Icon.chart, title: 'Noch nicht trainiert', text: 'Nach dem ersten Training siehst du hier Bestleistung, Verlauf und Entwicklung.' }) + middle;
  }
  const u = loadUnit(unit(), loadOf(ex), true);
  const best = h.best;
  const tile = (label, value, sub) => `<div class="tile"><span class="tile-label">${label}</span><div class="tile-value">${value}</div><span class="tile-sub">${sub}</span></div>`;
  const stats = h.loaded
    ? tile('Bestleistung', `${formatNumber(best.top.weight)}<small>${u}</small>`, `× ${best.top.reps} Wdh · ${esc(formatDate(best.date))}`)
      // Das 1RM steht schon groß über dem Diagramm – hier lieber das letzte Mal
      + tile('Letztes Mal', `${formatNumber(h.sessions[0].top.weight)}<small>${u}</small>`, `× ${h.sessions[0].top.reps} Wdh · ${relativeDay(h.sessions[0].date)}`)
    : tile('Meiste Wdh', `${best.top.reps}`, esc(formatDate(best.date)))
      + tile('Einheiten', `${h.sessions.length}`, `zuletzt ${relativeDay(h.sessions[0].date)}`);
  const records = h.loaded ? repRecords(ex.id) : [];
  const recordsHtml = records.length >= 2 ? `
    <div class="section">
      <div class="section-head"><h2>Bestwerte</h2><span class="meta">nach Wiederholungen</span></div>
      <div class="rep-records">${records.map((r) => `
        <div class="rep-rec"><span>${r.mark === 1 ? 'Schwerster Satz' : `${r.mark}+ Wdh`}</span><b class="num">${formatNumber(r.weight)}<small>${u}</small></b><span class="num">× ${r.reps} · ${esc(formatDate(r.date))}</span></div>`).join('')}
      </div>
    </div>` : '';
  return `<div class="tiles">${stats}</div>${middle}${chartSectionHtml(ex, h, u)}${recordsHtml}${historyHtml(h, u)}`;
}

// Verlauf als Diagramm – bei Übungen mit Gewicht in drei Lesarten
const EX_METRICS = [
  { id: 'e1rm', label: '1RM', title: 'Geschätztes 1RM' },
  { id: 'top', label: 'Gewicht', title: 'Schwerster Satz' },
  { id: 'volume', label: 'Volumen', title: 'Volumen je Training' },
];

function chartSectionHtml(ex, h = exerciseHistory(ex.id), u = loadUnit(unit(), loadOf(ex), true)) {
  if (!h.loaded) {
    return h.points.length >= 2 ? `
    <div class="section" id="ex-chart">
      <div class="section-head"><h2>Wiederholungen</h2></div>
      <div class="card">${lineChart(h.points.slice(-20), { unit: 'Wdh' })}</div>
    </div>` : '';
  }
  const series = exerciseSeries(ex.id, loadOf(ex) === 'side' ? 2 : 1);
  const metric = EX_METRICS.find((m) => m.id === ui.exMetric) || EX_METRICS[0];
  const points = metric.id === 'e1rm' ? h.points : series[metric.id];
  if (h.points.length < 2) return '';
  return `
    <div class="section" id="ex-chart">
      <div class="section-head"><h2>${metric.title}</h2></div>
      <div class="card">
        <div class="seg seg-sm" style="--n:3;--i:${EX_METRICS.indexOf(metric)}">
          ${EX_METRICS.map((m) => `<button class="${m === metric ? 'active' : ''}" data-action="ex-metric" data-metric="${m.id}" data-id="${ex.id}">${HAP}${m.label}</button>`).join('')}
          <span class="seg-thumb"></span>
        </div>
        ${points.length >= 2 ? lineChart(points.slice(-20), { unit: metric.id === 'volume' ? unit() : u }) : '<p class="muted small">Noch zu wenige Einheiten.</p>'}
      </div>
    </div>`;
}

function historyHtml(h, u) {
  return `
    <div class="section">
      <div class="section-head"><h2>Verlauf</h2></div>
      <div class="list">${h.sessions.slice(0, 10).map((s) => `
        <div class="history-row"><span>${esc(formatDate(s.date))}</span><span>${esc(formatSetList(s.sets, u))}${s.sets.some((x) => x.pr) ? '<span class="pr-mark">PR</span>' : ''}</span></div>`).join('')}
      </div>
    </div>`;
}

// Steigerung: was beim nächsten Training ansteht, die Leiter vom letzten
// Mal und die Einstellungen der Übung
function progressionHtml(ex) {
  const { target, last } = progressionOf(ex);
  if (!target) return '';
  return `
    <div class="section">
      <div class="section-head"><h2>Steigerung</h2><span class="meta">nächstes Training</span></div>
      <div class="card goal-card">${goalPanelHtml(target, unit(), { sets: last ? last.done : [] })}</div>
    </div>
    <div class="section">${goalSettingsHtml(ex)}</div>`;
}

registerPage('exercise', {
  title: ({ id }) => Store.getExercise(id)?.name || 'Übung',
  mount: (content) => animateGoal(content),
  right: ({ id }) => `<button class="nav-btn" data-action="exercise-edit" data-id="${id}">Bearbeiten</button>`,
  render: ({ id }) => {
    const ex = Store.getExercise(id);
    if (!ex) return '<p class="empty">Diese Übung existiert nicht mehr.</p>';
    const s = Store.getSettings();
    const rest = ex.restSeconds ?? null;
    return `
      <div class="detail-head">
        <h1 class="detail-title">${esc(ex.name)}</h1>
        ${chips([ex.muscleGroup])}
      </div>
      ${exerciseStatsHtml(ex, progressionHtml(ex))}
      <div class="section">
        <div class="section-head"><h2>Notiz zur Ausführung</h2></div>
        <textarea class="input" rows="3" data-input="ex-note" data-id="${ex.id}" placeholder="z. B. Ellbogen nah am Körper, Rücken gerade">${esc(ex.notes || '')}</textarea>
        <p class="field-hint">Steht im Training klein unter der Übung.</p>
      </div>
      <div class="section">
        <div class="list icons">
          <button class="row" data-action="ex-rest" data-id="${ex.id}">
            ${iconTile(Icon.timer, TINT.orange)}
            <div class="row-main"><span class="row-title">Satzpause</span></div>
            <span class="row-value">${rest === null ? `Standard · ${formatRest(s.restSeconds)}` : formatRest(rest)}</span>${chev}
          </button>
        </div>
      </div>
      <div class="section">
        <div class="list"><button class="row destructive center" data-action="exercise-delete" data-id="${ex.id}"><div class="row-main"><span class="row-title">Übung löschen</span></div></button></div>
      </div>`;
  },
});

// ---------- Plan-Editor ----------
export function openPlanEditor(id = null, { onSaved = null } = {}) {
  const existing = id ? Store.getRoutine(id) : null;
  const draft = existing
    ? { ...existing, exerciseIds: [...existing.exerciseIds], setCounts: { ...(existing.setCounts || {}) } }
    : { id: uid(), name: '', exerciseIds: [], setCounts: {} };
  // Ältere Pläne kennen nicht für jede Übung eine Satzzahl: jetzt festschreiben
  draft.exerciseIds.forEach((eid) => { draft.setCounts[eid] = plannedSets(existing, eid); });
  let dirty = false;

  const rowsHtml = () => (draft.exerciseIds.length ? draft.exerciseIds.map((eid, i) => {
    const ex = Store.getExercise(eid);
    return `
      <div class="row edit-row" data-index="${i}">
        <span class="drag-handle" data-drag-handle aria-label="Verschieben">${Icon.reorder}</span>
        <div class="row-main"><span class="row-title">${esc(ex ? ex.name : 'Unbekannt')}</span></div>
        <span class="stepper">
          <button data-step="-1" data-i="${i}" aria-label="Weniger Sätze">${HAP}${Icon.minus}</button>
          <span class="num">${draft.setCounts[eid]}</span>
          <button data-step="1" data-i="${i}" aria-label="Mehr Sätze">${HAP}${Icon.plus}</button>
        </span>
        <button class="icon-btn remove-btn" data-remove="${i}" aria-label="Entfernen">${Icon.close}</button>
      </div>`;
  }).join('') : '<div class="row center"><div class="row-main"><span class="row-sub">Noch keine Übungen</span></div></div>');

  const body = () => `
    <div class="field">
      <label class="field-label">Name</label>
      <input class="input" data-f="name" value="${esc(draft.name)}" placeholder="z. B. Push, Oberkörper A" autocomplete="off" />
    </div>
    <label class="field-label">Übungen und Sätze</label>
    <div class="list" data-rows>${rowsHtml()}</div>
    <button class="btn btn-tinted btn-block" data-add style="margin-top:12px">${Icon.plus} Übungen hinzufügen</button>
    ${draft.exerciseIds.length > 1 ? '<p class="field-hint">Zum Sortieren die Zeile am Griff links ziehen.</p>' : ''}
    ${existing ? `<div class="section"><div class="list"><button class="row destructive center" data-delete><div class="row-main"><span class="row-title">Plan löschen</span></div></button></div></div>` : ''}`;

  const save = (s) => {
    const nameEl = qs('[data-f="name"]', s.body);
    const name = nameEl.value.trim();
    if (!name) { nameEl.focus(); toast('Bitte einen Namen eingeben'); return; }
    const setCounts = {};
    draft.exerciseIds.forEach((eid) => { setCounts[eid] = draft.setCounts[eid]; });
    Store.saveRoutine({ ...draft, name, setCounts });
    // Ein neuer Plan landet hinten im aktuellen Split
    if (!existing) Store.addToActiveSplit(draft.id);
    s.close();
    render();
    onSaved?.(draft.id);
  };

  const sheet = openSheet({
    title: existing ? 'Plan bearbeiten' : 'Neuer Plan',
    full: true,
    left: {
      label: 'Abbrechen',
      action: async (s) => {
        if (dirty && !(await confirmAction({ title: 'Änderungen verwerfen?', confirmLabel: 'Verwerfen' }))) return;
        s.close();
      },
    },
    right: { label: 'Sichern', style: 'primary', action: save },
    body: body(),
  });

  const rows = () => qs('[data-rows]', sheet.body);
  const repaint = () => {
    rows().innerHTML = rowsHtml();
  };
  qs('[data-f="name"]', sheet.body).addEventListener('input', (e) => { draft.name = e.target.value; dirty = true; });
  enableReorder(rows(), {
    row: '.edit-row',
    onReorder: (from, to) => {
      const [moved] = draft.exerciseIds.splice(from, 1);
      draft.exerciseIds.splice(to, 0, moved);
      dirty = true;
      repaint();
    },
  });
  sheet.body.addEventListener('click', async (e) => {
    const step = e.target.closest('[data-step]');
    if (step) {
      const eid = draft.exerciseIds[+step.dataset.i];
      draft.setCounts[eid] = Math.max(1, Math.min(12, draft.setCounts[eid] + +step.dataset.step));
      step.parentElement.querySelector('.num').textContent = draft.setCounts[eid];
      dirty = true;
      return;
    }
    const rem = e.target.closest('[data-remove]');
    if (rem) {
      const [gone] = draft.exerciseIds.splice(+rem.dataset.remove, 1);
      delete draft.setCounts[gone];
      dirty = true;
      repaint();
      return;
    }
    if (e.target.closest('[data-add]')) {
      openExercisePicker({
        fixed: draft.exerciseIds,
        fixedLabel: 'im Plan',
        onDone: (ids) => {
          ids.forEach((eid) => {
            draft.exerciseIds.push(eid);
            draft.setCounts[eid] = DEFAULT_PLAN_SETS;
          });
          dirty = true;
          repaint();
        },
      });
      return;
    }
    if (e.target.closest('[data-delete]')) {
      if (!(await confirmAction({ title: `„${existing.name}“ löschen?`, message: 'Bisherige Trainings bleiben im Verlauf.', confirmLabel: 'Plan löschen' }))) return;
      Store.deleteRoutine(existing.id);
      sheet.close();
      pop();
      toast('Plan gelöscht');
    }
  });
  return sheet;
}

// ---------- KI-Import ----------
function resolveImportedPlans(parsed) {
  const exercises = Store.getExercises();
  const byName = new Map(exercises.map((e) => [normalizeExerciseName(e.name), e]));
  const findExercise = (name) => {
    const norm = normalizeExerciseName(name);
    if (byName.has(norm)) return byName.get(norm);
    const base = normalizeExerciseName(name.replace(/\([^)]*\)/g, ''));
    if (base.length >= 4 && byName.has(base)) return byName.get(base);
    if (base.length < 4) return null;
    return exercises
      .filter((e) => {
        const n = normalizeExerciseName(e.name);
        return n.includes(base) || base.includes(n);
      })
      .sort((a, b) => a.name.length - b.name.length)[0] || null;
  };
  const created = new Map();
  const plans = parsed.plans.map((plan) => {
    const items = plan.items.map((item) => {
      const match = findExercise(item.name);
      if (match) return { exercise: match, sets: item.sets, isNew: false };
      const key = normalizeExerciseName(item.name);
      if (!created.has(key)) {
        created.set(key, {
          id: uid(),
          name: item.name,
          muscleGroup: MUSCLE_GROUPS.includes(item.muscleGroup) ? item.muscleGroup : 'Sonstiges',
          notes: '',
        });
      }
      return { exercise: created.get(key), sets: item.sets, isNew: true };
    });
    const replaces = Store.getRoutines().find((r) => r.name.trim().toLowerCase() === plan.name.trim().toLowerCase()) || null;
    return { name: plan.name, items, replaces };
  });
  return { plans, newExercises: [...created.values()], warnings: parsed.warnings };
}

function applyImportedPlans(resolved) {
  resolved.newExercises.forEach((ex) => Store.saveExercise(ex));
  resolved.plans.forEach((plan) => {
    const ids = [];
    const setCounts = {};
    plan.items.forEach((item) => {
      if (ids.includes(item.exercise.id)) return;
      ids.push(item.exercise.id);
      setCounts[item.exercise.id] = item.sets;
    });
    const id = plan.replaces ? plan.replaces.id : uid();
    Store.saveRoutine({ id, name: plan.name, exerciseIds: ids, setCounts });
    // Neue Pläne kommen in den aktuellen Split; ersetzte behalten ihren Platz
    if (!plan.replaces) Store.addToActiveSplit(id);
  });
}

function openImportSheet() {
  const sheet = openSheet({
    title: 'Plan mit KI',
    full: true,
    left: { label: 'Abbrechen' },
    right: null,
    body: `
      <div class="list" style="--sep-inset:54px">
        <div class="row"><span class="num-badge">1</span><div class="row-main"><span class="row-title">Prompt kopieren</span><span class="row-sub">Er enthält deine Übungsliste, damit die KI die richtigen Namen nutzt.</span></div></div>
        <div class="row"><span class="num-badge">2</span><div class="row-main"><span class="row-title">In ChatGPT o. ä. einfügen</span><span class="row-sub">Dann deinen Plan beschreiben – per Sprachnachricht geht es am schnellsten.</span></div></div>
        <div class="row"><span class="num-badge">3</span><div class="row-main"><span class="row-title">Antwort hier einfügen</span><span class="row-sub">Und auf „Einlesen“ tippen.</span></div></div>
      </div>
      <button class="btn btn-tinted btn-block" data-copy style="margin-top:14px">${Icon.copy} Prompt kopieren</button>
      <div class="field" style="margin-top:18px">
        <label class="field-label">Antwort der KI</label>
        <textarea class="input" rows="7" data-import-text placeholder="PLAN: Push&#10;- Bankdrücken (Langhantel) | 3&#10;- …"></textarea>
      </div>
      <button class="btn btn-primary btn-block" data-parse>Einlesen</button>`,
  });
  sheet.body.addEventListener('click', async (e) => {
    if (e.target.closest('[data-copy]')) {
      const prompt = buildPlanPrompt(Store.getExercises(), MUSCLE_GROUPS);
      try {
        await navigator.clipboard.writeText(prompt);
        toast('Prompt kopiert');
      } catch {
        const area = qs('[data-import-text]', sheet.body);
        area.value = prompt;
        area.focus();
        area.select();
        toast('Bitte von Hand kopieren');
      }
      return;
    }
    if (e.target.closest('[data-parse]')) {
      const text = qs('[data-import-text]', sheet.body).value.trim();
      if (!text) { qs('[data-import-text]', sheet.body).focus(); return; }
      openImportPreview(text, sheet);
    }
  });
}

function openImportPreview(text, importSheet) {
  const parsed = parsePlanText(text);
  if (!parsed.plans.length) {
    alertDialog({
      title: 'Kein Plan gefunden',
      message: 'Erwartet wird z. B. „PLAN: Push“ und darunter Zeilen wie „- Bankdrücken (Langhantel) | 3“. Am besten den Prompt oben verwenden.',
    });
    return;
  }
  const resolved = resolveImportedPlans(parsed);
  const count = resolved.plans.length;
  openSheet({
    title: 'Import prüfen',
    full: true,
    left: { label: 'Zurück' },
    right: {
      label: 'Übernehmen',
      style: 'primary',
      action: (s) => {
        applyImportedPlans(resolved);
        s.close();
        importSheet.close();
        ui.seg = 'plans';
        render();
        toast(count === 1 ? 'Plan übernommen' : `${count} Pläne übernommen`);
      },
    },
    body: `
      ${resolved.plans.map((p) => `
        <div class="section">
          <div class="section-head"><h2>${esc(p.name)}</h2>${p.replaces ? '<span class="tag warn">ersetzt vorhandenen</span>' : ''}</div>
          <div class="list">${p.items.map((i) => `
            <div class="row"><div class="row-main"><span class="row-title">${esc(i.exercise.name)}</span>${i.isNew ? '<span class="row-sub">wird neu angelegt</span>' : ''}</div>
            <span class="row-value">${plural(i.sets, 'Satz', 'Sätze')}</span></div>`).join('')}
          </div>
        </div>`).join('')}
      ${resolved.warnings.map((w) => `<p class="section-foot">${esc(w)}</p>`).join('')}`,
  });
}

// ---------- Aktionen ----------
registerActions({
  'training-seg': (el) => {
    if (ui.seg === el.dataset.seg) return;
    const at = (id) => SEGMENTS.findIndex((x) => x.id === id);
    const dir = Math.sign(at(el.dataset.seg) - at(ui.seg));
    ui.seg = el.dataset.seg;
    haptic();
    const seg = qs('#training-seg');
    seg.style.setProperty('--i', at(ui.seg));
    seg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === el));
    qs('#training-body').innerHTML = bodyHtml();
    if (ui.seg === 'mobility') mountMobilityList(qs('#training-body'));
    slideIn(qs('#training-body'), dir);
  },
  'ex-metric': (el) => {
    if (ui.exMetric === el.dataset.metric) return;
    ui.exMetric = el.dataset.metric;
    haptic();
    const ex = Store.getExercise(el.dataset.id);
    const box = el.closest('#ex-chart');
    if (!ex || !box) return;
    const thumb = segIndexes(box);
    box.outerHTML = chartSectionHtml(ex);
    glideSegs(qs('#ex-chart'), thumb);
    enliven(qs('#ex-chart'), 0);
  },
  'ex-filter': (el) => {
    ui.group = el.dataset.group;
    document.querySelectorAll('#ex-filters .filter-chip').forEach((b) => b.classList.toggle('active', b === el));
    qs('#ex-list').innerHTML = exerciseListHtml();
    slideIn(qs('#ex-list'), 0, { duration: 220 });
  },
  'training-add': (el) => {
    openMenu(el, [
      { label: 'Neuer Plan', icon: Icon.doc, handler: () => openPlanEditor(null, { onSaved: (id) => push('plan', { id }) }) },
      { label: 'Plan aus Vorlage', icon: Icon.grid, handler: () => openTemplates() },
      { label: 'Plan mit KI', icon: Icon.chat, handler: () => openImportSheet() },
      { label: 'Neue Übung', icon: Icon.dumbbell, handler: () => openExerciseEditor(null, { onSave: (ex) => { render(); push('exercise', { id: ex.id }); } }) },
      '-',
      { label: 'Leeres Training', icon: Icon.play, handler: () => startBlank() },
    ]);
  },
  'ex-create-from-search': () => openExerciseEditor(null, {
    name: ui.query.trim(),
    onSave: (ex) => { ui.query = ''; render(); push('exercise', { id: ex.id }); },
  }),
  'plan-new': () => openPlanEditor(null, { onSaved: (id) => push('plan', { id }) }),
  'split-switch': (el) => openSplitMenu(el),
  'split-new': () => openSplitEditor(null),
  'split-edit': () => { const sp = Store.getActiveSplit(); if (sp) openSplitEditor(sp.id); },
  'split-add-plan': (el) => {
    const split = Store.getActiveSplit();
    if (!split) { Store.addToActiveSplit(el.dataset.id); render(); return; }
    Store.saveSplit({ ...split, routineIds: [...split.routineIds, el.dataset.id] });
    render();
    toast(`Zu „${split.name}“ hinzugefügt`);
  },
  'open-archive': () => openArchive(),
  'plan-restore': (el) => { const r = Store.getRoutine(el.dataset.id); if (r) archivePlan(r, false); },
  'plan-edit': (el) => openPlanEditor(el.dataset.id),
  'open-plan': (el) => push('plan', { id: el.dataset.id }),
  'open-exercise': (el) => push('exercise', { id: el.dataset.id }),
  'exercise-edit': (el) => openExerciseEditor(el.dataset.id, { onSave: () => render() }),
  'start-routine': (el) => startRoutine(el.dataset.id, { from: el }),
  'start-blank': () => startBlank(),
  'plan-import': () => openImportSheet(),
  'plan-templates': () => openTemplates(),
  'ex-rest': (el) => {
    const ex = Store.getExercise(el.dataset.id);
    const def = Store.getSettings().restSeconds;
    const options = [{ value: null, label: `Standard (${formatRest(def)})` }, ...REST_OPTIONS.map((v) => ({ value: v, label: formatRest(v) }))];
    actionSheet({
      title: `Pause bei ${ex.name}`,
      actions: options.map((o) => ({
        label: o.label,
        handler: () => {
          Store.updateExercise(ex.id, { restSeconds: o.value });
          render();
        },
      })),
    });
  },
  'exercise-delete': async (el) => {
    const ex = Store.getExercise(el.dataset.id);
    if (ex && await deleteExercise(ex)) pop();
  },
});

// Langes Drücken: Schnellaktionen für Pläne und Übungen
registerContextMenu('plan', (el) => {
  const r = Store.getRoutine(el.dataset.id);
  if (!r) return null;
  return [
    { label: 'Training starten', icon: Icon.play, disabled: !r.exerciseIds.length, handler: () => startRoutine(r.id) },
    { label: 'Bearbeiten', icon: Icon.pencil, handler: () => openPlanEditor(r.id) },
    { label: 'Duplizieren', icon: Icon.copy, handler: () => duplicatePlan(r) },
    ...splitMenuItems(r),
    { label: r.archived ? 'Wiederherstellen' : 'Archivieren', icon: r.archived ? Icon.restore : Icon.archive, handler: () => archivePlan(r, !r.archived) },
    '-',
    { label: 'Plan löschen', icon: Icon.trash, destructive: true, handler: () => deletePlan(r) },
  ];
});

registerContextMenu('exercise', (el) => {
  const ex = Store.getExercise(el.dataset.id);
  if (!ex) return null;
  return [
    { label: 'Bearbeiten', icon: Icon.pencil, handler: () => openExerciseEditor(ex.id, { onSave: () => render() }) },
    '-',
    { label: 'Übung löschen', icon: Icon.trash, destructive: true, handler: async () => { if (await deleteExercise(ex)) render(); } },
  ];
});

// ---------- Vorlagen ----------
// Liste der Vorlagen; Antippen zeigt, was angelegt würde, und übernimmt.
export function openTemplates() {
  const list = openSheet({
    title: 'Vorlagen',
    right: { label: 'Schließen' },
    body: `
      <p class="sheet-sub">Bewährte Aufteilungen als Ausgangspunkt. Nach dem Übernehmen gehören die Pläne dir – Übungen, Sätze und Reihenfolge lassen sich frei ändern.</p>
      ${PLAN_TEMPLATES.map((t) => `
        <button class="tpl-card" data-tpl="${t.id}">
          <span class="tpl-top"><span class="tag neutral">${esc(t.level)}</span><span class="tpl-name">${esc(t.name)}</span></span>
          <span class="tpl-text">${esc(t.text)}</span>
          <span class="tpl-days"><span class="chip">${esc(t.days)}</span><span class="chip">${plural(t.plans.length, 'Plan', 'Pläne')}</span></span>
        </button>`).join('')}`,
  });
  list.body.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tpl]');
    if (b) openTemplate(PLAN_TEMPLATES.find((t) => t.id === b.dataset.tpl), list);
  });
}

function openTemplate(template, parent) {
  if (!template) return;
  const plans = resolveTemplate(template);
  const missing = plans.reduce((n, p) => n + p.missing.length, 0);
  const usable = plans.filter((p) => p.items.length);
  openSheet({
    title: template.name,
    full: true,
    left: { label: 'Zurück' },
    right: usable.length ? {
      label: 'Übernehmen',
      style: 'primary',
      action: (s) => {
        const created = applyTemplate(template);
        s.close();
        parent?.close();
        haptic(2);
        ui.seg = 'plans';
        render();
        toast(created.length ? `Split „${template.name}“ angelegt und aktiviert` : 'Keine Pläne angelegt');
      },
    } : null,
    body: `
      <p class="sheet-sub">${esc(template.text)}</p>
      ${plans.map((p) => `
        <div class="tpl-plan">
          <div class="section-head"><h2>${esc(p.name)}</h2><span class="meta">${plural(p.items.length, 'Übung', 'Übungen')} · ${plural(p.items.reduce((n, x) => n + x.sets, 0), 'Satz', 'Sätze')}</span></div>
          <div class="list">${p.items.map((x, i) => `
            <div class="row plan-ex"><span class="num-badge">${i + 1}</span>
              <div class="row-main"><span class="row-title">${esc(x.exercise.name)}</span><span class="row-sub">${esc(x.exercise.muscleGroup)}</span></div>
              <span class="row-value">${x.sets} ×</span></div>`).join('')}</div>
          ${p.exists ? '<p class="section-foot">Einen Plan mit diesem Namen gibt es schon – der neue bekommt eine Nummer, überschrieben wird nichts.</p>' : ''}
        </div>`).join('')}
      ${missing ? `<p class="section-foot" style="margin-top:16px">${plural(missing, 'Übung fehlt', 'Übungen fehlen')} in deiner Bibliothek (gelöscht oder umbenannt) und ${missing === 1 ? 'wird' : 'werden'} ausgelassen.</p>` : ''}
      <p class="section-foot" style="margin-top:16px">Wiederholungen und Gewichte schlägt die App nach deinem ersten Training selbst vor (Steigerung je Übung).</p>`,
  });
}

function duplicatePlan(r) {
  const copy = { ...r, id: uid(), name: `${r.name} (Kopie)`, exerciseIds: [...r.exerciseIds], setCounts: { ...(r.setCounts || {}) } };
  Store.saveRoutine(copy);
  render();
  toast('Plan dupliziert');
}

async function deletePlan(r) {
  if (!(await confirmAction({ title: `„${r.name}“ löschen?`, message: 'Bisherige Trainings bleiben im Verlauf.', confirmLabel: 'Plan löschen' }))) return;
  Store.deleteRoutine(r.id);
  refreshPlans();
  toast('Plan gelöscht');
}

// Liste dahinter und – falls offen – das Archiv neu zeichnen
function refreshPlans() {
  render();
  refreshArchive?.();
}

// „Zum aktuellen Split hinzufügen“ bzw. „Aus aktuellem Split entfernen“
function splitMenuItems(r) {
  const split = Store.getActiveSplit();
  if (!split || r.archived) return [];
  const inSplit = split.routineIds.includes(r.id);
  return [{
    label: inSplit ? 'Aus aktuellem Split entfernen' : 'Zum aktuellen Split hinzufügen',
    icon: inSplit ? Icon.close : Icon.plus,
    handler: () => {
      Store.saveSplit({ ...split, routineIds: inSplit ? split.routineIds.filter((id) => id !== r.id) : [...split.routineIds, r.id] });
      refreshPlans();
      toast(inSplit ? `Aus „${split.name}“ entfernt` : `Zu „${split.name}“ hinzugefügt`);
    },
  }];
}

function archivePlan(r, on) {
  Store.archiveRoutine(r.id, on);
  refreshPlans();
  toast(on ? 'Plan archiviert' : 'Plan wiederhergestellt');
}

// ---------- Splits ----------
function splitSub(split) {
  const live = split.routineIds.filter((id) => Store.getRoutine(id)).length;
  return plural(live, 'Plan', 'Pläne');
}

function openSplitMenu(anchor) {
  const active = Store.getActiveSplit();
  openMenu(anchor, [
    ...Store.getSplits().map((sp) => ({
      label: sp.name,
      sub: splitSub(sp),
      checked: sp.id === active?.id,
      handler: () => { Store.setActiveSplit(sp.id); render(); toast(`„${sp.name}“ ist jetzt aktuell`); },
    })),
    '-',
    { label: 'Neuer Split', icon: Icon.plus, handler: () => openSplitEditor(null) },
    { label: 'Splits verwalten', icon: Icon.layers, handler: () => openSplitManager() },
  ], { title: 'Split wechseln' });
}

// Alle Splits als Liste: Antippen öffnet den Editor
export function openSplitManager() {
  const listHtml = () => {
    const active = Store.getActiveSplit();
    const splits = Store.getSplits();
    return `
      ${splits.length ? `<div class="list">${splits.map((sp) => `
        <button class="row" data-split="${sp.id}">
          <div class="row-main"><span class="row-title">${esc(sp.name)}</span><span class="row-sub">${splitSub(sp)}</span></div>
          ${sp.id === active?.id ? '<span class="tag">Aktuell</span>' : ''}${chev}
        </button>`).join('')}</div>` : '<p class="empty">Noch keine Splits.</p>'}
      <button class="btn btn-tinted btn-block" data-split-new style="margin-top:12px">${Icon.plus} Neuer Split</button>
      <p class="section-foot">Ein Split ist eine Reihenfolge von Plänen – die Karte „Als Nächstes“ geht sie der Reihe nach durch. Pläne bleiben beim Löschen eines Splits erhalten.</p>`;
  };
  const sheet = openSheet({ title: 'Splits', right: { label: 'Fertig', style: 'primary' }, body: listHtml() });
  const again = () => { sheet.setBody(listHtml()); render(); };
  sheet.body.addEventListener('click', (e) => {
    const row = e.target.closest('[data-split]');
    if (row) { openSplitEditor(row.dataset.split, { onSaved: again }); return; }
    if (e.target.closest('[data-split-new]')) openSplitEditor(null, { onSaved: again });
  });
  return sheet;
}

// Checkliste: Pläne wählen, die dem Split noch fehlen
function openPlanChecklist(taken, onDone) {
  const pool = Store.getRoutines().filter((r) => !r.archived && !taken.includes(r.id));
  const chosen = [];
  const label = () => (chosen.length ? `Hinzufügen (${chosen.length})` : 'Fertig');
  const done = (s) => { s.close(); if (chosen.length) onDone(chosen); };
  const sheet = openSheet({
    title: 'Pläne hinzufügen',
    full: true,
    left: { label: 'Abbrechen' },
    right: { label: label(), style: 'primary', action: done },
    body: pool.length ? `<div class="list">${pool.map((r) => `
      <button class="row pick-row" data-pick="${r.id}">
        <div class="row-main"><span class="row-title">${esc(r.name)}</span><span class="row-sub">${plural(r.exerciseIds.length, 'Übung', 'Übungen')}</span></div>
        <span class="check">${Icon.check}</span>
      </button>`).join('')}</div>` : '<p class="empty">Alle Pläne sind schon im Split.</p>',
  });
  sheet.body.addEventListener('click', (e) => {
    const row = e.target.closest('[data-pick]');
    if (!row) return;
    const i = chosen.indexOf(row.dataset.pick);
    if (i >= 0) chosen.splice(i, 1); else chosen.push(row.dataset.pick);
    row.classList.toggle('taken', i < 0);
    qs('.check', row).classList.toggle('on', i < 0);
    sheet.setRight({ label: label(), style: 'primary', action: done });
  });
}

// Split anlegen oder bearbeiten: Name, Pläne in Reihenfolge, „Aktueller Split“
export function openSplitEditor(id = null, { onSaved = null } = {}) {
  const existing = id ? Store.getSplit(id) : null;
  const draft = existing ? { ...existing, routineIds: [...existing.routineIds] } : { id: uid(), name: '', routineIds: [] };
  // Ein neuer Split wird gleich aktuell – dafür legt man ihn meist an
  let makeActive = existing ? Store.getActiveSplit()?.id === existing.id : true;
  let dirty = false;

  const rowsHtml = () => (draft.routineIds.length ? draft.routineIds.map((rid, i) => {
    const r = Store.getRoutine(rid);
    return `
      <div class="row edit-row" data-index="${i}">
        <span class="drag-handle" data-drag-handle aria-label="Verschieben">${Icon.reorder}</span>
        <div class="row-main"><span class="row-title">${esc(r ? r.name : 'Unbekannt')}</span>${r?.archived ? '<span class="row-sub">archiviert</span>' : ''}</div>
        <button class="icon-btn remove-btn" data-remove="${i}" aria-label="Entfernen">${Icon.close}</button>
      </div>`;
  }).join('') : '<div class="row center"><div class="row-main"><span class="row-sub">Noch keine Pläne</span></div></div>');

  const body = () => `
    <div class="field">
      <label class="field-label">Name</label>
      <input class="input" data-f="name" value="${esc(draft.name)}" placeholder="z. B. Push Pull Beine" autocomplete="off" />
    </div>
    <label class="field-label">Pläne in Reihenfolge</label>
    <div class="list" data-rows>${rowsHtml()}</div>
    <button class="btn btn-tinted btn-block" data-add style="margin-top:12px">${Icon.plus} Pläne hinzufügen</button>
    <p class="field-hint" data-hint ${draft.routineIds.length > 1 ? '' : 'hidden'}>Zum Sortieren die Zeile am Griff links ziehen. Die Karte „Als Nächstes“ folgt dieser Reihenfolge.</p>
    <div class="section"><div class="list icons">
      <label class="row">
        ${iconTile(Icon.layers, TINT.blue)}
        <div class="row-main"><span class="row-title">Aktueller Split</span></div>
        <span class="toggle"><input type="checkbox" switch data-active ${makeActive ? 'checked' : ''} /><span class="toggle-track"></span></span>
      </label>
    </div></div>
    ${existing ? `<div class="section"><div class="list"><button class="row destructive center" data-delete><div class="row-main"><span class="row-title">Split löschen</span></div></button></div><p class="section-foot">Die Pläne selbst bleiben erhalten.</p></div>` : ''}`;

  const save = (s) => {
    const nameEl = qs('[data-f="name"]', s.body);
    const name = nameEl.value.trim();
    if (!name) { nameEl.focus(); toast('Bitte einen Namen eingeben'); return; }
    if (!draft.routineIds.length) { toast('Bitte mindestens einen Plan hinzufügen'); return; }
    Store.saveSplit({ ...draft, name });
    if (makeActive) Store.setActiveSplit(draft.id);
    else if (existing && Store.getActiveSplit()?.id === draft.id) {
      // „Aktuell“ abgeschaltet: ein anderer Split übernimmt, sonst bleibt dieser
      const other = Store.getSplits().find((x) => x.id !== draft.id);
      if (other) Store.setActiveSplit(other.id);
    }
    s.close();
    render();
    onSaved?.(draft.id);
  };

  const sheet = openSheet({
    title: existing ? 'Split bearbeiten' : 'Neuer Split',
    full: true,
    left: {
      label: 'Abbrechen',
      action: async (s) => {
        if (dirty && !(await confirmAction({ title: 'Änderungen verwerfen?', confirmLabel: 'Verwerfen' }))) return;
        s.close();
      },
    },
    right: { label: 'Sichern', style: 'primary', action: save },
    body: body(),
  });

  const rows = () => qs('[data-rows]', sheet.body);
  const repaint = () => {
    rows().innerHTML = rowsHtml();
    qs('[data-hint]', sheet.body).hidden = draft.routineIds.length < 2;
  };
  qs('[data-f="name"]', sheet.body).addEventListener('input', (e) => { draft.name = e.target.value; dirty = true; });
  sheet.body.addEventListener('change', (e) => {
    if (e.target.closest('[data-active]')) { makeActive = e.target.checked; dirty = true; }
  });
  enableReorder(rows(), {
    row: '.edit-row',
    onReorder: (from, to) => {
      const [moved] = draft.routineIds.splice(from, 1);
      draft.routineIds.splice(to, 0, moved);
      dirty = true;
      repaint();
    },
  });
  sheet.body.addEventListener('click', async (e) => {
    const rem = e.target.closest('[data-remove]');
    if (rem) {
      draft.routineIds.splice(+rem.dataset.remove, 1);
      dirty = true;
      repaint();
      return;
    }
    if (e.target.closest('[data-add]')) {
      openPlanChecklist(draft.routineIds, (ids) => {
        draft.routineIds.push(...ids);
        dirty = true;
        repaint();
      });
      return;
    }
    if (e.target.closest('[data-delete]')) {
      if (!(await confirmAction({ title: `„${existing.name}“ löschen?`, message: 'Die Pläne bleiben erhalten.', confirmLabel: 'Split löschen' }))) return;
      Store.deleteSplit(existing.id);
      sheet.close();
      render();
      onSaved?.(null);
      toast('Split gelöscht');
    }
  });
  return sheet;
}

// ---------- Archiv ----------
let refreshArchive = null;
function openArchive() {
  const listHtml = () => {
    const list = archivedPlans();
    const lastDone = lastDoneMap();
    return list.length ? `<div class="list">${list.map((r) => `
      <div class="row" data-menu="plan" data-id="${r.id}">
        <div class="row-main"><span class="row-title">${esc(r.name)}</span>
          <span class="row-sub">${plural(r.exerciseIds.length, 'Übung', 'Übungen')} · ${lastLabel(lastDone, r)}</span></div>
        <button class="btn btn-tinted btn-sm" data-action="plan-restore" data-id="${r.id}">Wiederherstellen</button>
      </div>`).join('')}</div>
      <p class="section-foot">Archivierte Pläne bleiben im Verlauf. Lange drücken zum Löschen.</p>` : '<p class="empty">Das Archiv ist leer.</p>';
  };
  const sheet = openSheet({
    title: 'Archiv',
    right: { label: 'Fertig', style: 'primary' },
    body: listHtml(),
    onClose: () => { refreshArchive = null; },
  });
  refreshArchive = () => sheet.setBody(listHtml());
}

async function deleteExercise(ex) {
  if (!(await confirmAction({ title: `„${ex.name}“ löschen?`, message: 'Sie wird auch aus allen Plänen entfernt. Der Verlauf bleibt erhalten.', confirmLabel: 'Übung löschen' }))) return false;
  Store.deleteExercise(ex.id);
  toast('Übung gelöscht');
  return true;
}

let noteTimer = null;
registerInputs({
  'ex-search': (el) => {
    ui.query = el.value;
    qs('#ex-list').innerHTML = exerciseListHtml();
  },
  'ex-note': (el) => {
    clearTimeout(noteTimer);
    const { id } = el.dataset;
    const value = el.value;
    noteTimer = setTimeout(() => Store.updateExercise(id, { notes: value.trim() }), 300);
  },
});

