// Hell/Dunkel, Akzentfarbe und Töne aus den Einstellungen anwenden.
import { Store, ACCENTS } from '../core/store.js';
import { setSoundEnabled, setSoundVolume, setSoundIgnoreMute } from '../core/sound.js';
import { setHapticsEnabled } from './haptics.js';

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Tageszeit für „Seide“: der Hintergrund zeigt das passende Licht
function phase(hour = new Date().getHours()) {
  if (hour >= 5 && hour < 11) return 'morgen';
  if (hour >= 11 && hour < 17) return 'tag';
  if (hour >= 17 && hour < 22) return 'abend';
  return 'nacht';
}
export function syncPhase() {
  const p = phase();
  if (document.documentElement.dataset.phase !== p) document.documentElement.dataset.phase = p;
}

export function applyTheme() {
  const s = Store.getSettings();
  const own = s.design !== 'luft'; // bringt eigene Farben mit, immer hell
  const dark = !own && (s.theme === 'dark' || (s.theme === 'system' && darkQuery.matches));
  const docEl = document.documentElement;
  docEl.dataset.theme = dark ? 'dark' : 'light';
  docEl.dataset.design = s.design;
  docEl.classList.toggle('solid-bars', !!s.solidBars);
  syncPhase();
  if (own) {
    // Farben kommen aus css/designs.css – die Akzentfarbe aus „Luft“ darf
    // sie nicht überschreiben
    ['--accent', '--accent-2', '--accent-ink', '--graph', '--on-accent'].forEach((k) => docEl.style.removeProperty(k));
    docEl.dataset.accent = s.design;
    setStatusBar('#f5f6fb');
    return;
  }
  const accent = ACCENTS.find((a) => a.id === s.accent) || ACCENTS[0];
  const color = dark ? accent.dark : accent.light;
  docEl.dataset.accent = accent.id;
  docEl.style.setProperty('--accent', color);
  docEl.style.setProperty('--accent-2', dark ? accent.toDark : accent.to);
  // Schrift und Daten in Akzentfarbe: im Dunkeln die Farbe selbst, auf
  // hellem Grund die kräftigere Variante
  docEl.style.setProperty('--accent-ink', dark ? color : accent.ink);
  docEl.style.setProperty('--graph', color);
  // Weiße Schrift auf der Akzentfläche – nur Graphit ist im Dunkeln hell
  docEl.style.setProperty('--on-accent', dark && accent.id === 'graphite' ? '#14161f' : '#ffffff');
  // Statusleiste in der Farbe des Hintergrunds
  setStatusBar(getComputedStyle(docEl).getPropertyValue('--bg').trim() || (dark ? '#0c0d13' : '#f5f6fb'));
}

function setStatusBar(bg) {
  document.querySelectorAll('meta[name="theme-color"]').forEach((m, i) => {
    if (i === 0) { m.removeAttribute('media'); m.content = bg; } else m.remove();
  });
  if (dimmed) dimStatusBar(true);
}

// Statusleiste mit abdunkeln, solange ein Sheet oder Menü den Hintergrund
// abdunkelt – sonst bliebe oben ein heller Streifen stehen.
let dimmed = false;
export function dimStatusBar(on) {
  dimmed = !!on;
  const docEl = document.documentElement;
  const css = getComputedStyle(docEl);
  const bg = css.getPropertyValue('--bg').trim();
  let color = bg;
  if (dimmed && /^#[0-9a-f]{6}$/i.test(bg)) {
    const alpha = docEl.dataset.theme === 'dark' ? 0.6 : 0.36;
    const [r, g, b] = hexToRgb(bg).map((v) => Math.round(v * (1 - alpha)));
    color = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta && color) meta.content = color;
}

export function applySettings() {
  const s = Store.getSettings();
  applyTheme();
  setSoundEnabled(s.sound);
  setSoundVolume(s.soundVolume);
  setSoundIgnoreMute(s.soundIgnoreMute);
  setHapticsEnabled(s.haptics);
}

darkQuery.addEventListener?.('change', () => {
  if (Store.getSettings().theme === 'system') applyTheme();
});

