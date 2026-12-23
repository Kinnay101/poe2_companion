/* PoE2 Companion – Handy-/Web-Version ohne PC-Server (GitHub Pages).
   Wird als erstes Skript geladen. Läuft die App nicht über den lokalen Server (127.0.0.1), gilt STATIC = true:
   Anfragen an api/… gehen dann an fertige Dateien (static/…, von tools/build_static.py), an Supabase (Daten, Bilder)
   oder an die Supabase-Funktion „poe2-proxy“ (Preise, PoB-Codes – poe.ninja erlaubt keine direkten Abrufe).
   Zum Testen am PC: ?static=1 an die Adresse hängen (bleibt für dieses Fenster). */
(() => {
  const qs = new URLSearchParams(location.search);
  if (qs.has('static')) sessionStorage.setItem('poe2c.static', qs.get('static') === '0' ? '0' : '1');
  const forced = sessionStorage.getItem('poe2c.static');
  const local = /^(127\.0\.0\.1|localhost|\[::1\])$/.test(location.hostname);
  window.STATIC = forced ? forced === '1' : !local;
  window.REPOE_ART = 'https://repoe-fork.github.io/poe2/';
  if (!window.STATIC) return;

  const base = location.pathname.replace(/[^/]*$/, '');   // z. B. /poe2_companion/
  const orig = window.fetch.bind(window);
  const ok = (body) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const fail = (status, error) => new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json' } });
  const file = (path) => orig(base + path, { cache: 'no-cache' });
  let types = null;
  const marketTypes = async () => (types ||= await (await file('static/market_types.json')).json());

  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith(base + 'api/')) return orig(input, init);
    const route = url.pathname.slice(base.length + 4), q = url.searchParams, method = (init.method || 'GET').toUpperCase();
    try {
      switch (route) {
        case 'data': {
          if (method === 'PUT') {
            const { data, base, force } = JSON.parse(init.body);
            const v = await CLOUD.save(data, base, force);
            if (v < 0) return fail(409, 'conflict');
            CLOUD.cache.set(data, v);
            return ok({ version: v });
          }
          const c = await CLOUD.cache.get();   // null, solange niemand angemeldet ist
          try {
            const pull = CLOUD.ready().then(() => CLOUD.pull());
            let late = false;   // schwaches Netz: nach 5 s mit dem gemerkten Stand anfangen, der neue kommt danach von selbst
            const row = !c ? await pull : await Promise.race([pull, new Promise((_, no) => setTimeout(() => {
              if (document.body.classList.contains('logged-out')) return;   // Sitzung abgelaufen → auf die Anmeldung warten
              late = true; no(new Error('timeout'));
            }, 5000))]);
            pull.then(() => { if (late) syncCheck(); }, () => {});
            CLOUD.cache.set(row?.data ?? null, row?.version ?? 0);
            return ok({ data: row?.data ?? null, version: row?.version ?? 0, file: L('Konto', 'Account') });
          } catch (err) {
            // offline oder Serverfehler (z. B. Supabase pausiert) → letzter Stand
            if (c && ![401, 403].includes(err.status)) return ok({ ...c, file: 'offline' });
            throw err;
          }
        }
        case 'ping': return ok({ version: CLOUD.user ? await CLOUD.pullVersion() : version });
        case 'tree': {   // ältere Baum-Linien (Builds aus früheren Ligen): static/tree-<linie>.json, soweit mitgebaut
          const v = q.get('v');
          if (!v) return file('static/tree.json');
          const r = await file(`static/tree-${encodeURIComponent(v)}.json`);
          return r.ok ? r : fail(404, L(`Baum ${v} gibt es in der Handy-Version nicht.`, `Tree ${v} is not available in the phone version.`));
        }
        case 'tree/versions': return file('static/tree-versions.json');
        case 'items': return file('static/items.json');
        case 'atlas': {   // ältere Atlas-Linien (Pläne aus früheren Ligen): static/atlas-<linie>.json, soweit mitgebaut
          const v = q.get('v');
          if (!v) return file('static/atlas.json');
          const r = await file(`static/atlas-${encodeURIComponent(v)}.json`);
          return r.ok ? r : fail(404, L(`Atlas ${v} gibt es in der Handy-Version nicht.`, `Atlas ${v} is not available in the phone version.`));
        }
        case 'atlas/versions': return file('static/atlas-versions.json');
        case 'craft': return q.get('page') ? file(`static/craft/${encodeURIComponent(q.get('page'))}.json`) : file('static/craft/index.json');
        case 'search': return file('static/search.json');
        case 'patchnotes': return file('static/patchnotes.json');
        case 'market/leagues': {
          const r = await CLOUD.proxy({ kind: 'leagues', ...(q.get('all') === '1' ? { all: '1' } : {}) });
          return q.get('all') === '1' ? ok(r) : ok({ ...r, types: await marketTypes() });
        }
        case 'market': return ok(await CLOUD.proxy({ kind: 'market', league: q.get('league') || 'Standard', type: q.get('type') || 'Currency' }));
        case 'market/history': return ok(await CLOUD.proxy({ kind: 'history', league: q.get('league') || 'Standard', type: q.get('type') || 'Currency', id: q.get('id') || '' }));
        case 'pob': return ok(await CLOUD.proxy({ kind: 'pob', url: q.get('url') || '' }));
        case 'oembed': {   // YouTube erlaubt den direkten Abruf
          try {
            const r = await orig('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(q.get('url') || ''));
            const j = r.ok ? await r.json() : {};
            return ok({ title: j.title, author: j.author_name });
          } catch { return ok({}); }
        }
        case 'images':
          if (method !== 'POST') return fail(405, 'POST');
          return ok({ file: await CLOUD.uploadImage(init.body, init.headers?.['Content-Type'] || init.body?.type) });
        case 'update': {
          const v = await (await file('static/version.json')).json().catch(() => ({}));
          return ok({ current: v.current || '', latest: v.current || '', available: false, enabled: false, dev: false, web: true });
        }
        case 'builds': return ok({ exists: false, game: false, files: [] });
        case 'open': { const { url: u } = JSON.parse(init.body || '{}'); window.open(u, '_blank', 'noopener'); return ok({ ok: true }); }
        case 'window': return ok({ ok: true });
        default: return fail(404, L('Nur in der PC-Version', 'Only in the PC version'));
      }
    } catch (err) {
      const net = err instanceof TypeError && /fetch|network|load failed/i.test(err.message);   // je nach Browser anderer englischer Text
      return fail(502, net ? L('Keine Verbindung zum Internet.', 'No internet connection.') : err.message || String(err));
    }
  };

  /* iPhone, App vom Startbildschirm: nach Querformat → Hochformat meldet iOS die Statusleiste manchmal mit Höhe 0 oder lässt das
     Dokument verschoben stehen – die obere Leiste verschwindet dann unter der Uhrzeit. Deshalb nach jedem Drehen: zurückscrollen,
     iOS neu messen lassen (viewport-Angabe kurz ändern) und notfalls die zuletzt im Hochformat gemessene Höhe nehmen (--sat). */
  const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const portrait = () => matchMedia('(orientation: portrait)').matches;
  const measure = () => {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top)';
    document.documentElement.append(el);
    const px = parseFloat(getComputedStyle(el).paddingTop) || 0;
    el.remove();
    return px;
  };
  let sat = 0;
  const settle = () => {
    window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0;
    if (!standalone) return;
    const px = measure();
    if (portrait() && px) sat = px;
    document.documentElement.style.setProperty('--sat', portrait() ? `${sat}px` : '0px');
  };
  const rotated = () => {
    const vp = document.querySelector('meta[name=viewport]'), full = 'width=device-width, initial-scale=1, viewport-fit=cover';
    settle();
    setTimeout(() => { if (standalone) vp.content = full.replace('cover', 'auto'); }, 250);
    setTimeout(() => { vp.content = full; settle(); }, 350);
    setTimeout(settle, 900);
  };
  settle();
  matchMedia('(orientation: portrait)').addEventListener('change', rotated);
  window.addEventListener('focusout', () => setTimeout(() => { if (!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) window.scrollTo(0, 0); }, 100));   // Tastatur zu → Verschiebung zurück

  // Handy: als App installierbar (manifest + Service Worker); neue Version → Knopf „Update“ oben rechts (lädt neu)
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  let built = null;
  const checkVersion = async () => {
    try {
      const v = await (await file('static/version.json')).json();
      if (built == null) { built = v.built; return; }
      if (v.built !== built) {
        built = v.built;
        window.WEB_UPDATE = true; renderTop();   // Knopf „Update“ oben rechts (update.js)
      }
    } catch { /* offline */ }
  };
  checkVersion();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });
  setInterval(checkVersion, 30 * 60 * 1000);
})();

/** Adresse eines Item-Bildes (RePoE-Pfad ohne Endung): PC über den Server-Cache, Web direkt von RePoE */
function itemArtUrl(path) { return window.STATIC ? `${window.REPOE_ART}${path}.webp` : `item-art/${path}.webp`; }
