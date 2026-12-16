// Feste Zeitzone, damit Tageswechsel und Sommerzeit überall gleich rechnen
process.env.TZ = 'Europe/Berlin';

// Minimale Browser-Umgebung für die Logik-Module in js/core/.
// store.js liest beim Import localStorage und hängt sich an window – hier
// gibt es beides als Attrappe. DOM-Module (js/ui, js/views) werden in den
// Tests nicht geladen.
class MemoryStorage {
  #map = new Map();
  get length() { return this.#map.size; }
  key(i) { return [...this.#map.keys()][i] ?? null; }
  getItem(k) { return this.#map.has(k) ? this.#map.get(k) : null; }
  setItem(k, v) { this.#map.set(String(k), String(v)); }
  removeItem(k) { this.#map.delete(k); }
  clear() { this.#map.clear(); }
}

const storage = new MemoryStorage();
// Object.keys(localStorage) nutzt store.wipeAll – als Proxy nachbilden
globalThis.localStorage = new Proxy(storage, {
  ownKeys: (t) => Array.from({ length: t.length }, (_, i) => t.key(i)),
  getOwnPropertyDescriptor: (t, k) => (t.getItem(k) !== null ? { enumerable: true, configurable: true, value: t.getItem(k) } : undefined),
  get: (t, k) => (typeof t[k] === 'function' ? t[k].bind(t) : t[k]),
});

const events = new EventTarget();
globalThis.window = {
  addEventListener: events.addEventListener.bind(events),
  removeEventListener: events.removeEventListener.bind(events),
  dispatchEvent: events.dispatchEvent.bind(events),
  matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
};
