// Einstellungen (über das Zahnrad auf „Heute“) und Datensicherung.
import { Store, ACCENTS, DESIGNS, REST_OPTIONS, validateBackup } from '../core/store.js';
import { dayKey } from '../core/supplements.js';
import { formatRest, formatDateTime, relativeDay, plural } from '../core/format.js';
import { Sound, setSoundVolume, testSound, canIgnoreMute } from '../core/sound.js';
import { plateSettings, ALL_PLATES, BAR_OPTIONS } from '../core/plates.js';
import { formatNumber } from '../core/format.js';
import { registerActions, registerInputs, esc, prefersReducedMotion } from '../ui/dom.js';
import { Icon } from '../ui/icons.js';
import { haptic, HAP } from '../ui/haptics.js';
import { registerPage, render } from '../ui/router.js';
import { actionSheet, confirmAction, alertDialog } from '../ui/sheet.js';
import { toast } from '../ui/toast.js';
import { applySettings } from '../ui/theme.js';
import { chev, iconTile, TINT } from '../ui/components.js';

const BACKUP_INTERVAL_DAYS = 14;
const APP_VERSION = '4.0';

// Sicherung fällig? Nur wenn es überhaupt etwas zu sichern gibt.
export function backupDue() {
  const s = Store.getSettings();
  if (!s.backupReminder) return false;
  const hasData = Store.getRoutines().length || Store.getWorkouts().length || Store.getSupplements().length;
  if (!hasData) return false;
  if (s.backupSnoozedUntil && new Date(s.backupSnoozedUntil) > new Date()) return false;
  if (!s.lastBackupAt) return true;
  return Date.now() - new Date(s.lastBackupAt).getTime() > BACKUP_INTERVAL_DAYS * 86400000;
}

// Über das Teilen-Menü: in der installierten App führt ein normaler Download
// ins Leere. So lässt sich die Datei in „Dateien“, iCloud Drive oder per
// AirDrop ablegen.
export async function exportBackup() {
  const json = JSON.stringify(Store.exportAll(), null, 2);
  const name = `gym-sicherung-${dayKey()}.json`;
  const done = () => Store.updateSettings({ lastBackupAt: new Date().toISOString(), backupSnoozedUntil: null });
  const file = typeof File === 'function' ? new File([json], name, { type: 'application/json' }) : null;
  if (file && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Gym-Sicherung' });
      done();
      toast('Sicherung erstellt');
    } catch (err) {
      if (err?.name !== 'AbortError') toast('Teilen nicht möglich');
    }
    return;
  }
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  done();
  toast('Sicherung heruntergeladen');
}

// Schriftfarbe auf einer Akzentfläche: dunkel auf hellen Farben
function onColor(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 128 ? '#10120a' : '#ffffff';
}

function seg(key, options, value, { wide = false } = {}) {
  const i = Math.max(0, options.findIndex((o) => o.value === value));
  return `
    <div class="seg" style="--n:${options.length};--i:${i};${wide ? '' : `min-width:${options.length * 56}px`}">
      ${options.map((o) => `<button class="${o.value === value ? 'active' : ''}" data-action="set-seg" data-key="${key}" data-value="${o.value}">${HAP}${o.label}</button>`).join('')}
      <span class="seg-thumb"></span>
    </div>`;
}

function toggleRow(key, title, sub, checked, icon, color) {
  return `
    <label class="row">
      ${iconTile(icon, color)}
      <div class="row-main"><span class="row-title">${title}</span>${sub ? `<span class="row-sub">${sub}</span>` : ''}</div>
      <span class="toggle"><input type="checkbox" switch data-change="set-toggle" data-key="${key}" ${checked ? 'checked' : ''} /><span class="toggle-track"></span></span>
    </label>`;
}

function stackedRow(icon, color, title, control) {
  return `
    <div class="row stacked">
      <div class="stacked-head">${iconTile(icon, color)}<span class="row-title">${title}</span></div>
      ${control}
    </div>`;
}

registerPage('settings', {
  title: 'Einstellungen',
  render: () => {
    const s = Store.getSettings();
    const dark = document.documentElement.dataset.theme === 'dark';
    const gear = plateSettings(s);
    return `
      <div class="detail-head"><h1 class="detail-title">Einstellungen</h1></div>

      <div class="section-label">Training</div>
      <div class="list icons">
        <div class="row"><span class="icon-tile text" style="--c:${TINT.blue}">kg</span><div class="row-main"><span class="row-title">Einheit</span></div>
          ${seg('unit', [{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }], s.unit)}</div>
        <div class="row">${iconTile(Icon.target, TINT.red)}<div class="row-main"><span class="row-title">Wochenziel</span><span class="row-sub">Trainings pro Woche</span></div>
          <span class="stepper"><button data-action="set-goal" data-delta="-1" aria-label="Weniger">${HAP}${Icon.minus}</button><span>${s.weeklyGoal}</span><button data-action="set-goal" data-delta="1" aria-label="Mehr">${HAP}${Icon.plus}</button></span></div>
        <button class="row" data-action="set-rest">${iconTile(Icon.timer, TINT.orange)}<div class="row-main"><span class="row-title">Satzpause</span><span class="row-sub">Standard – pro Übung änderbar</span></div>
          <span class="row-value">${formatRest(s.restSeconds)}</span>${chev}</button>
        ${toggleRow('progressiveOverload', 'Steigerungs-Ziele', 'Für jede Übung: erst mehr Wdh, dann mehr Gewicht – mit Plateau- und Pausen-Erkennung', s.progressiveOverload, Icon.stairs, TINT.green)}
        ${toggleRow('appKeypad', 'Zahlenfeld der App', 'Große Tasten mit ± statt der iPhone-Tastatur', s.appKeypad, Icon.keypad, TINT.indigo)}
        ${toggleRow('keepAwake', 'Bildschirm anlassen', 'Während des Trainings sperrt sich das iPhone nicht', s.keepAwake, Icon.phone, TINT.gray)}
      </div>

      <div class="section-label">Hantel und Scheiben</div>
      <div class="list icons">
        <button class="row" data-action="set-bar">${iconTile(Icon.dumbbell, TINT.gray)}<div class="row-main"><span class="row-title">Langhantel</span><span class="row-sub">Gewicht der Stange – je Übung änderbar</span></div>
          <span class="row-value">${formatNumber(gear.bar)} ${gear.unit}</span>${chev}</button>
        ${stackedRow(Icon.layers, TINT.blue, 'Vorhandene Scheiben', `<div class="choices">${ALL_PLATES[gear.unit].map((p) => `
            <button class="choice ${gear.plates.includes(p) ? 'active' : ''}" data-action="set-plate" data-plate="${p}" aria-pressed="${gear.plates.includes(p)}">${HAP}${formatNumber(p)}</button>`).join('')}</div>`)}
      </div>
      <p class="section-foot">Im Training zeigt das Zahlenfeld bei Langhantel-Übungen, welche Scheiben auf jede Seite kommen.</p>

      <div class="section-label">Design</div>
      <div class="designs" role="radiogroup" aria-label="Design">${DESIGNS.map((d) => `
        <button class="design ${s.design === d.id ? 'active' : ''}" data-action="set-design" data-id="${d.id}" role="radio" aria-checked="${s.design === d.id}">${HAP}
          <span class="dz dz-${d.id}" aria-hidden="true"><i class="dz-title"></i><i class="dz-hero"><b></b><em></em></i><i class="dz-row"></i><i class="dz-row"></i><i class="dz-bar"></i></span>
          <span class="design-name">${esc(d.name)}${s.design === d.id ? `<span class="design-on">${Icon.check}</span>` : ''}</span>
          <span class="design-text">${esc(d.text)}</span>
        </button>`).join('')}
      </div>

      <div class="section-label">Darstellung</div>
      <div class="list icons">
        ${s.design !== 'luft' ? '' : `
        ${stackedRow(Icon.moon, TINT.indigo, 'Erscheinungsbild', seg('theme', [{ value: 'light', label: 'Hell' }, { value: 'dark', label: 'Dunkel' }, { value: 'system', label: 'Wie iPhone' }], s.theme, { wide: true }))}
        ${stackedRow(Icon.palette, TINT.pink, 'Akzentfarbe', `<div class="swatches">${ACCENTS.map((a) => `
            <button class="swatch ${s.accent === a.id ? 'active' : ''}" data-action="set-accent" data-id="${a.id}" aria-label="${a.label}"
              style="background:${dark ? a.dark : a.light}"><span style="color:${onColor(dark ? a.dark : a.light)}">${s.accent === a.id ? Icon.check : ''}</span></button>`).join('')}</div>`)}`}
        ${toggleRow('solidBars', 'Transparenz reduzieren', 'Leisten und Menüs undurchsichtig statt Glas', s.solidBars, Icon.layers, TINT.gray)}
        ${toggleRow('haptics', 'Haptik', 'Kurzes Klopfen beim Abhaken und Tippen', s.haptics, Icon.haptic, TINT.purple)}
        ${toggleRow('sound', 'Töne', 'Beim Abhaken, bei Rekorden und am Ende der Pause', s.sound, Icon.voiceOn, TINT.red)}
        ${s.sound ? `<div class="row"><span class="icon-tile" style="background:transparent"></span><div class="row-main">
          <input type="range" class="slider" min="0" max="100" step="5" value="${Math.round(s.soundVolume * 100)}" data-input="set-volume" data-change="set-volume" aria-label="Lautstärke" /></div></div>
        ${canIgnoreMute() ? toggleRow('soundIgnoreMute', 'Auch bei Stumm-Schalter', 'Töne trotz Stummschaltung – Musik aus anderen Apps kann dabei pausieren', s.soundIgnoreMute, Icon.bell, TINT.orange) : ''}
        <button class="row center accent" data-action="sound-test"><div class="row-main"><span class="row-title">Ton testen</span></div></button>` : ''}
      </div>
      ${s.sound ? `<p class="section-foot" id="sound-hint">Hörst du nichts? Am iPhone schaltet der Stumm-Schalter (bzw. der Stumm-Modus) die Töne von Web-Apps ab${canIgnoreMute() ? ' – außer mit „Auch bei Stumm-Schalter“' : ''}. Bei gesperrtem Bildschirm laufen keine Töne.</p>` : ''}

      <div class="section-label">Mobility</div>
      <div class="list icons">
        ${stackedRow(Icon.stretch, TINT.teal, 'Dauer der täglichen Routine', seg('mobilityBudget', [5, 10, 15, 20].map((v) => ({ value: v, label: `${v} Min` })), s.mobilityBudget, { wide: true }))}
        ${toggleRow('mobilityVoice', 'Sprachansage', 'Übung, Seitenwechsel und Atmung', s.mobilityVoice, Icon.voiceOn, TINT.teal)}
      </div>

      <div class="section-label">Neu starten</div>
      <div class="list icons">
        <button class="row" data-action="fresh-start">${iconTile(Icon.restore, TINT.green)}<div class="row-main"><span class="row-title">Ab heute neu zählen</span>
          <span class="row-sub">Supplement-Kalender, Serie und Quote beginnen heute. Pläne und Trainings bleiben.</span></div>${chev}</button>
      </div>

      <div class="section-label">Daten</div>
      <div class="list icons">
        <button class="row" data-action="backup-export">${iconTile(Icon.archive, TINT.blue)}<div class="row-main"><span class="row-title">Sicherung erstellen</span>
          <span class="row-sub">${s.lastBackupAt ? `Zuletzt ${relativeDay(s.lastBackupAt)}` : 'Noch nie gesichert'}</span></div>${chev}</button>
        <label class="row">${iconTile(Icon.restore, TINT.gray)}<div class="row-main"><span class="row-title">Sicherung wiederherstellen</span><span class="row-sub">Ersetzt alle Daten auf diesem Gerät</span></div>${chev}
          <input type="file" accept=".json,application/json" data-change="backup-import" hidden /></label>
        ${toggleRow('backupReminder', 'An Sicherung erinnern', `Wenn die letzte über ${BACKUP_INTERVAL_DAYS} Tage her ist`, s.backupReminder, Icon.bell, TINT.orange)}
      </div>
      <div class="section"><div class="list">
        <button class="row destructive center" data-action="wipe-data"><div class="row-main"><span class="row-title">Alle Daten löschen</span></div></button>
      </div>
      <p class="section-foot" style="text-align:center">Alle Daten bleiben ausschließlich auf diesem Gerät.<br>Gym ${APP_VERSION}</p></div>`;
  },
});

registerActions({
  // Ton testen: abspielen und sagen, was los ist, wenn der Kontext nicht läuft
  'sound-test': async () => {
    const state = await testSound();
    const hint = document.getElementById('sound-hint');
    if (state === 'running') toast('Ton abgespielt – nichts gehört? Stumm-Schalter und Lautstärke prüfen');
    else if (state === 'unsupported') toast('Dieses Gerät unterstützt keine Töne in Web-Apps');
    else toast('Ton blockiert – einmal tippen und erneut testen');
    hint?.classList.add('pop-in');
  },
  'set-seg': async (el) => {
    haptic();
    const { key } = el.dataset;
    if (key === 'unit' && el.dataset.value !== Store.getSettings().unit) {
      // Gewichte sind ohne Einheit gespeichert – ohne Umrechnen stünde aus
      // 100 kg plötzlich 100 lb im Verlauf
      const toLb = el.dataset.value === 'lb';
      if (Store.getWorkouts().length || Store.getActive()) {
        if (!(await confirmAction({
          title: `Auf ${toLb ? 'Pfund (lb)' : 'Kilogramm (kg)'} umstellen?`,
          message: 'Alle Gewichte im Verlauf werden umgerechnet.',
          confirmLabel: 'Umstellen und umrechnen',
          destructive: false,
        }))) { render(); return; }
        Store.convertWeights(toLb ? 2.20462 : 0.453592);
      } else {
        Store.resetIncrements();
      }
    }
    const raw = el.dataset.value;
    const value = ['mobilityBudget'].includes(key) ? +raw : raw;
    Store.updateSettings({ [key]: value });
    applySettings();
    render();
  },
  'set-goal': (el) => {
    const s = Store.getSettings();
    Store.updateSettings({ weeklyGoal: Math.max(1, Math.min(7, s.weeklyGoal + +el.dataset.delta)) });
    render();
  },
  'set-rest': () => {
    actionSheet({
      title: 'Pause zwischen Sätzen',
      message: 'Startet automatisch nach jedem abgehakten Satz.',
      actions: REST_OPTIONS.map((v) => ({ label: formatRest(v), handler: () => { Store.updateSettings({ restSeconds: v }); render(); } })),
    });
  },
  'set-bar': () => {
    const { unit, bar } = plateSettings();
    actionSheet({
      title: 'Gewicht der Langhantel',
      message: 'Olympische Stangen wiegen 20 kg, kürzere oft 15 oder 10 kg.',
      actions: BAR_OPTIONS[unit].filter((v) => v > 0).map((v) => ({
        label: `${formatNumber(v)} ${unit}${v === bar ? ' ✓' : ''}`,
        handler: () => { Store.updateSettings({ barWeight: v }); render(); },
      })),
    });
  },
  'set-plate': (el) => {
    const { plates } = plateSettings();
    const p = +el.dataset.plate;
    const next = plates.includes(p) ? plates.filter((x) => x !== p) : [...plates, p];
    if (!next.length) { toast('Mindestens eine Scheibe'); return; }
    Store.updateSettings({ plates: next.sort((a, b) => b - a) });
    haptic();
    render();
  },
  // Design wechseln: wo der Browser es kann, blendet die Seite weich über
  'set-design': (el) => {
    if (Store.getSettings().design === el.dataset.id) return;
    haptic();
    const apply = () => { Store.updateSettings({ design: el.dataset.id }); applySettings(); render(); };
    if (document.startViewTransition && !prefersReducedMotion()) document.startViewTransition(apply); else apply();
  },
  'set-accent': (el) => {
    Store.updateSettings({ accent: el.dataset.id });
    applySettings();
    render();
  },
  'backup-export': () => exportBackup().then(() => render()),
  'fresh-start': async () => {
    const active = Store.getActive();
    const stale = active && Date.now() - new Date(active.startedAt).getTime() > 12 * 3600000;
    if (!(await confirmAction({
      title: 'Ab heute neu zählen?',
      message: `Vergangene Tage zählen im Supplement-Kalender nicht mehr als vergessen, Serie und Quote starten heute.${stale ? ' Das alte, nicht beendete Training wird verworfen.' : ''} Pläne, Übungen und Trainings bleiben erhalten.`,
      confirmLabel: 'Ab heute neu zählen',
      destructive: false,
    }))) return;
    Store.restartSupplements(dayKey());
    if (stale) Store.clearActive();
    render();
    toast('Neustart – ab heute zählt alles');
  },
  'wipe-data': async () => {
    if (!(await confirmAction({ title: 'Alle Daten löschen?', message: 'Pläne, Trainings, Supplements und Einstellungen werden unwiderruflich gelöscht.', confirmLabel: 'Alles löschen' }))) return;
    Store.wipeAll();
    applySettings();
    render();
    toast('Alle Daten gelöscht');
  },
});

registerInputs({
  'change:set-toggle': (el) => {
    Store.updateSettings({ [el.dataset.key]: el.checked });
    applySettings();
    if (el.dataset.key === 'sound') {
      if (el.checked) Sound.setDone();
      render();
    }
  },
  'set-volume': (el) => setSoundVolume(+el.value / 100),
  'change:set-volume': (el) => {
    Store.updateSettings({ soundVolume: +el.value / 100 });
    applySettings();
    Sound.setDone();
  },
  'change:backup-import': async (el) => {
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    let data;
    try {
      data = JSON.parse(await file.text());
    } catch {
      alertDialog({ title: 'Datei nicht lesbar', message: 'Ist es eine Gym-Sicherung (.json)?' });
      return;
    }
    const problem = validateBackup(data);
    if (problem) { alertDialog({ title: 'Sicherung ungültig', message: problem }); return; }
    const count = Array.isArray(data.workouts) ? data.workouts.length : 0;
    const plans = Array.isArray(data.routines) ? data.routines.length : 0;
    const when = data.exportedAt ? ` vom ${formatDateTime(data.exportedAt)}` : '';
    if (!(await confirmAction({
      title: `Sicherung${when} wiederherstellen?`,
      message: `${plural(plans, 'Plan', 'Pläne')}, ${plural(count, 'Training', 'Trainings')}. Alle aktuellen Daten werden ersetzt.`,
      confirmLabel: 'Wiederherstellen',
    }))) return;
    Store.importAll(data);
    applySettings();
    render();
    toast('Sicherung wiederhergestellt');
  },
});

