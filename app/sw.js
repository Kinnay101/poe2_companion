/* PoE2 Companion – Service Worker der Handy-/Web-Version (nur auf GitHub Pages registriert, siehe static.js).
   App-Dateien und Spieldaten: erst Netz (immer der neueste Stand), offline oder bei schwachem Netz aus dem Zwischenspeicher.
   Bilder (Baum, Atlas, Items von RePoE): einmal laden, dann aus dem Zwischenspeicher. Konto-Anfragen (Supabase) nie –
   außer den Bildern der Stash-Tabs (stashvalue.js lädt sie mit crossorigin), damit man sie auch offline ansehen kann. */
const CACHE = 'poe2c-1';   // bleibt gleich: ein neuer Name würde alle gemerkten Bilder löschen
const STASH = 'poe2c-stash';
const WAIT_PAGE = 3000, WAIT_FILE = 8000;   // so lange gilt „erst Netz“, dann der Zwischenspeicher
const DATA = ['version', 'tree', 'tree-versions', 'items', 'atlas', 'atlas-versions', 'market_types', 'search', 'craft/index'].map((n) => `static/${n}.json`);

// Im Zwischenspeicher ohne „?v=…“ (die Nummer hängt tools/build_static.py an, damit der Browser nach einem Update keine alten Skripte nimmt)
const keyOf = (url) => { const u = new URL(url, location.href); return u.origin + u.pathname; };

// Beim Installieren alles ablegen, was die App zum Starten braucht (Skripte und CSS stehen in index.html) → offline geht ab dem ersten Besuch
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(CACHE), page = await fetch('./', { cache: 'no-cache' });
    if (!page.ok) return;
    const html = await page.clone().text();
    const files = [...html.matchAll(/(?:src|href)="([^":]+\.(?:js|css|svg|png|webmanifest)(?:\?v=\d+)?)"/g)].map((m) => m[1]);
    await Promise.all(files.map(async (f) => {
      const r = await fetch(f, { cache: 'no-cache' });
      if (!r.ok) throw new Error(f);
      await c.put(keyOf(f), r);
    }));
    await c.put('./', page);
    await Promise.allSettled(DATA.map((f) => c.add(f)));
  })().catch(() => { /* schwaches Netz: dann füllt sich der Zwischenspeicher beim Benutzen */ }));
});
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && k !== STASH) await caches.delete(k);
  const c = await caches.open(CACHE);
  for (const r of await c.keys()) if (/\?v=/.test(r.url)) await c.delete(r);   // Reste des ersten Service Workers (1.0.0)
  await self.clients.claim();
})()));

/* Kam schon die Seite selbst aus dem Zwischenspeicher, kommen auch ihre Dateien von dort – sonst mischten sich alte und neue.
   Merkt sich die Fenster dazu; version.json nur einmal, damit die App später die neue Version bemerkt (Knopf „Update“). */
const old = new Map();   // Fenster → version.json schon aus dem Zwischenspeicher geliefert?
async function appFile(e) {
  const req = e.request, page = req.mode === 'navigate', id = page ? e.resultingClientId : e.clientId;
  const key = keyOf(req.url), hit = await caches.match(key);
  if (hit && old.has(id)) {
    const ver = req.url.endsWith('/static/version.json');
    if (!ver || !old.get(id)) { if (ver) old.set(id, true); return hit; }
  }
  let late = false;
  // no-cache = beim Server nachfragen: GitHub Pages erlaubt dem Browser sonst 10 Min. alte Dateien
  const net = fetch(req, { cache: 'no-cache' }).then((r) => {
    if (r.ok && !late) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy))); }
    return r;
  });
  if (!hit) return net;
  const r = await Promise.race([net.catch(() => null), new Promise((ok) => setTimeout(ok, page ? WAIT_PAGE : WAIT_FILE, null))]);
  if (r && r.status < 500) return r;
  late = true;
  if (page) old.set(id, false);
  return hit;
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url), same = u.origin === location.origin;
  const art = (same && /\/(tree-assets|atlas-art)\//.test(u.pathname)) || u.hostname === 'repoe-fork.github.io';
  if (!same && req.mode === 'cors' && req.destination === 'image' && u.pathname.includes('/object/public/companion/')) {
    e.respondWith(caches.open(STASH).then(async (c) => {
      const hit = await c.match(req.url);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) { await c.put(req.url, r.clone()); for (const k of (await c.keys()).slice(0, -80)) await c.delete(k); }   // höchstens die letzten 80
      return r;
    }));
    return;
  }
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
  e.respondWith(appFile(e));
});
