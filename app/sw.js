/* PoE2 Companion – Service Worker der Handy-/Web-Version (nur auf GitHub Pages registriert, siehe static.js).
   App-Dateien und Spieldaten: erst Netz (immer der neueste Stand), offline aus dem Zwischenspeicher.
   Bilder (Baum, Atlas, Items von RePoE): einmal laden, dann aus dem Zwischenspeicher. Konto-Anfragen (Supabase) nie. */
const CACHE = 'poe2c-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url), same = u.origin === location.origin;
  const art = (same && /\/(tree-assets|atlas-art)\//.test(u.pathname)) || u.hostname === 'repoe-fork.github.io';
  if (!same && !art) return;
  if (art) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) c.put(req, r.clone());
      return r;
    }));
    return;
  }
  e.respondWith(fetch(req).then((r) => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return r;
  }).catch(async () => (await caches.match(req, { ignoreSearch: true })) || Response.error()));
});
