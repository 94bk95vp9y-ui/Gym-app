// Zählt den CACHE-Namen im Service Worker hoch (gym-cache-v41 → v42) und
// gleicht die ASSETS-Liste mit den vorhandenen Dateien ab. Nach jeder
// Änderung an App-Dateien ausführen – erst dann holt sich das iPhone die
// neue Version.
import { writeFileSync } from 'node:fs';
import { SW_FILE, appFiles, readSw } from './sw-assets.mjs';

const { text, cache, assets } = readSw();
const m = cache?.match(/^(.*-v)(\d+)$/);
if (!m) {
  console.error(`CACHE-Name '${cache}' hat nicht die Form …-v<Zahl>.`);
  process.exit(1);
}
const next = `${m[1]}${Number(m[2]) + 1}`;
// Reihenfolge der Liste bleibt; gelöschte Dateien fallen raus, neue kommen
// hinten dazu
const files = appFiles().map((f) => `./${f}`);
const kept = assets.filter((a) => a === './' || files.includes(a));
const added = files.filter((f) => !kept.includes(f));
if (!kept.includes('./')) kept.unshift('./');
const list = [...kept, ...added].map((f) => `  '${f}',`).join('\n');
const out = text
  .replace(`const CACHE = '${cache}'`, `const CACHE = '${next}'`)
  .replace(/const ASSETS = \[[\s\S]*?\];/, `const ASSETS = [\n${list}\n];`);
writeFileSync(SW_FILE, out);
console.log(`CACHE: ${cache} → ${next}`);
if (added.length) console.log(`Neu in ASSETS: ${added.join(', ')}`);
const removed = assets.filter((a) => !kept.includes(a));
if (removed.length) console.log(`Aus ASSETS entfernt: ${removed.join(', ')}`);
