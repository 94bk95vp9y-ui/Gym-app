// Prüft den Service Worker vor einer Veröffentlichung:
// 1. Steht jede Datei, die die App braucht, in ASSETS – und nichts, was es
//    nicht gibt? Fehlt eine Datei, ist sie offline nicht da; steht eine
//    gelöschte drin, schlägt die Installation (cache.addAll) komplett fehl
//    und niemand bekommt das Update.
// 2. Mit --base <git-ref>: Wurden App-Dateien gegenüber <ref> geändert, muss
//    auch der CACHE-Name neu sein – sonst bleibt auf dem iPhone die alte
//    Version im Cache.
import { execFileSync } from 'node:child_process';
import { ROOT, appFiles, readSw } from './sw-assets.mjs';

const errors = [];
const { cache, assets } = readSw();
if (!cache) errors.push('CACHE-Name in service-worker.js nicht gefunden.');

const listed = new Set(assets.map((a) => a.replace(/^\.\//, '')).filter(Boolean));
if (!assets.includes('./')) errors.push("ASSETS enthält './' nicht (Startseite).");
const files = appFiles();
const missing = files.filter((f) => !listed.has(f));
const stale = [...listed].filter((f) => !files.includes(f));
const dupes = assets.filter((a, i) => assets.indexOf(a) !== i);
missing.forEach((f) => errors.push(`Fehlt in ASSETS: ./${f}`));
stale.forEach((f) => errors.push(`Steht in ASSETS, existiert aber nicht: ./${f}`));
dupes.forEach((f) => errors.push(`Doppelt in ASSETS: ${f}`));

const i = process.argv.indexOf('--base');
if (i > 0 && process.argv[i + 1]) {
  const base = process.argv[i + 1];
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
  const changed = git('diff', '--name-only', `${base}...HEAD`).split('\n').filter(Boolean);
  const appChanged = changed.filter((f) => files.includes(f));
  let baseCache = null;
  try {
    baseCache = git('show', `${base}:service-worker.js`).match(/const CACHE = '([^']+)'/)?.[1] ?? null;
  } catch { /* Datei gab es in base nicht */ }
  if (appChanged.length && baseCache && baseCache === cache) {
    errors.push(`App-Dateien geändert (${appChanged.slice(0, 5).join(', ')}${appChanged.length > 5 ? ' …' : ''}), aber CACHE ist noch '${cache}'. Bitte "npm run bump" ausführen.`);
  }
}

if (errors.length) {
  console.error(`Service-Worker-Prüfung fehlgeschlagen:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log(`Service Worker ok: ${cache}, ${files.length} Dateien im Cache.`);
