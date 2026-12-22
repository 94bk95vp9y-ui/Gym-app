const CACHE = 'gym-cache-v48';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/tokens.css',
  './css/base.css',
  './css/components.css',
  './css/views.css',
  './css/workout.css',
  './css/designs.css',
  './img/seide-morgen.jpg',
  './img/seide-tag.jpg',
  './img/seide-abend.jpg',
  './img/seide-nacht.jpg',
  './img/seide-1.jpg',
  './img/seide-2.jpg',
  './img/seide-3.jpg',
  './img/seide-4.jpg',
  './img/seide-5.jpg',
  './img/garten-seite.jpg',
  './img/garten-karte.jpg',
  './icons/icon2-192.png',
  './icons/apple-touch-icon-2.png',
  './js/core/breaks.js',
  './js/core/catalog.js',
  './js/core/days.js',
  './js/core/fatigue.js',
  './js/core/format.js',
  './js/core/insights.js',
  './js/core/milestones.js',
  './js/core/muscles.js',
  './js/core/plan-import.js',
  './js/core/plates.js',
  './js/core/progression.js',
  './js/core/runs.js',
  './js/core/sound.js',
  './js/core/store.js',
  './js/core/supplements.js',
  './js/core/templates.js',
  './js/core/training.js',
  './js/main.js',
  './js/mobility/data.js',
  './js/mobility/figure.js',
  './js/mobility/figures.js',
  './js/mobility/library.js',
  './js/mobility/plans.js',
  './js/mobility/player.js',
  './js/mobility/routines.js',
  './js/mobility/skin.js',
  './models/figure.glb',
  './js/ui/bodymap.js',
  './js/ui/chart.js',
  './js/ui/components.js',
  './js/ui/confetti.js',
  './js/ui/dom.js',
  './js/ui/haptics.js',
  './js/ui/icons.js',
  './js/ui/keypad.js',
  './js/ui/motion.js',
  './js/ui/reorder.js',
  './js/ui/router.js',
  './js/ui/sharecard.js',
  './js/ui/sheet.js',
  './js/ui/swipe.js',
  './js/ui/theme.js',
  './js/ui/toast.js',
  './js/vendor/three.module.min.js',
  './js/vendor/GLTFLoader.js',
  './js/vendor/BufferGeometryUtils.js',
  './js/views/body.js',
  './js/views/breaks.js',
  './js/views/goal.js',
  './js/views/history.js',
  './js/views/mobility.js',
  './js/views/picker.js',
  './js/views/runs.js',
  './js/views/settings.js',
  './js/views/supplements.js',
  './js/views/today.js',
  './js/views/training.js',
  './js/views/workout.js',
];

// Beim Installieren alles frisch vom Server holen (cache: 'reload'), nicht
// aus dem HTTP-Cache des Browsers – sonst könnte eine neue Version mit alten
// Dateien gemischt im Cache landen (GitHub Pages: 10 Minuten).
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })))));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

// Cache zuerst: die App startet sofort aus dem Speicher, auch bei schlechtem
// Netz im Gym. Vorher fragte sie bei jedem Start jede Datei zuerst übers Netz
// ab (bis zu 2,5 s Wartezeit je Datei).
//
// Neue Versionen kommen trotzdem gleich an: jede Veröffentlichung ändert
// diese Datei (CACHE-Name). Der Browser prüft sie beim Start, installiert die
// neue Version im Hintergrund mit allen Dateien und übernimmt sofort
// (skipWaiting, clients.claim). Die Seite lädt sich dann einmal neu (siehe
// main.js) und läuft ab da komplett auf der neuen Version.
// Cache einmal öffnen und behalten statt bei jeder Datei neu zu suchen
let opened = null;
const cacheReady = () => { opened = opened || caches.open(CACHE); return opened; };

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    cacheReady().then((cache) => cache.match(request, { ignoreSearch: true })).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok) {
          const clone = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, clone));
        }
        return response;
      }).catch(() => (request.mode === 'navigate' ? caches.match('./index.html') : Response.error()));
    }),
  );
});
