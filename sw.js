/* Keeps the lists usable without signal: always tries the network first, falls back to the last copy.
   Map squares you have already looked at are kept too, up to a limit. */
const APP = "field-app-1", TILES = "field-tiles-1", MAX = 900;
const SHELL = ["./", "style.css", "app.js", "manifest.webmanifest", "vendor/maplibre-gl.js", "vendor/maplibre-gl.css", "data/places.json", "data/areas.json", "data/hoods.json",
  "fonts/ibm-plex-sans-latin-400-normal.woff2", "fonts/ibm-plex-sans-latin-500-normal.woff2", "fonts/ibm-plex-sans-latin-600-normal.woff2", "fonts/archivo-latin-wdth-normal.woff2"];
self.addEventListener("install", e => { e.waitUntil(caches.open(APP).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("field-") && k !== APP && k !== TILES).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
async function trim() { const c = await caches.open(TILES), k = await c.keys(); for (let i = 0; i < k.length - MAX; i++) await c.delete(k[i]); }
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url); if (r.method !== "GET") return;
  if (u.origin === location.origin) {
    e.respondWith((async () => { const c = await caches.open(APP); try { const n = await fetch(r); if (n.ok) c.put(r, n.clone()); return n; } catch (x) { return await c.match(r, { ignoreSearch: true }) || (r.mode === "navigate" ? await c.match("./") : null) || Response.error(); } })());
  } else if (u.hostname === "tiles.openfreemap.org") {
    e.respondWith((async () => { const c = await caches.open(TILES), old = await c.match(r), get = fetch(r).then(n => { if (n.ok) { c.put(r, n.clone()); if (Math.random() < .02) trim(); } return n; });
      if (old) { e.waitUntil(get.catch(() => {})); return old; } return get; })());
  }
});
