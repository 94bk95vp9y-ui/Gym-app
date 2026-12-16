// Gemeinsame Helfer für check-sw.mjs und bump-cache.mjs.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const SW_FILE = join(ROOT, 'service-worker.js');

// Was die App zum Laufen braucht und deshalb offline im Cache liegen muss.
// Nicht dazu gehören: icons/*.svg (Vorlagen der PNGs), reminders/*.ics
// (werden nur bei Bedarf heruntergeladen), Doku, Tests, Werkzeuge.
const DIRS = ['css', 'js', 'models', 'icons'];
const TOP = ['index.html', 'manifest.webmanifest'];
const SKIP = [/\.svg$/, /\.DS_Store$/, /\.md$/, /LICENSE/];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

export function appFiles() {
  const files = DIRS.flatMap((d) => walk(join(ROOT, d)))
    .map((f) => relative(ROOT, f).split('\\').join('/'))
    .filter((f) => !SKIP.some((re) => re.test(f)));
  return [...TOP, ...files].sort();
}

export function readSw() {
  const text = readFileSync(SW_FILE, 'utf8');
  const cache = text.match(/const CACHE = '([^']+)'/)?.[1] ?? null;
  const block = text.match(/const ASSETS = \[([\s\S]*?)\];/)?.[1] ?? '';
  const assets = [...block.matchAll(/'([^']*)'/g)].map((m) => m[1]);
  return { text, cache, assets };
}
