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
          await CLOUD.ready();
          try {
            const row = await CLOUD.pull();
            CLOUD.cache.set(row?.data ?? null, row?.version ?? 0);
            return ok({ data: row?.data ?? null, version: row?.version ?? 0, file: L('Konto', 'Account') });
          } catch (err) {
            const c = CLOUD.cache.get();   // offline → letzter Stand
            if (c && !err.status) return ok({ ...c, file: 'offline' });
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
        case 'market/leagues': {
          const r = await CLOUD.proxy({ kind: 'leagues', ...(q.get('all') === '1' ? { all: '1' } : {}) });
          return q.get('all') === '1' ? ok(r) : ok({ ...r, types: await marketTypes() });
        }
        case 'market': return ok(await CLOUD.proxy({ kind: 'market', league: q.get('league') || 'Standard', type: q.get('type') || 'Currency' }));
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
      return fail(502, err.message || String(err));
    }
  };

  // Handy: als App installierbar (manifest + Service Worker); neue Version → Hinweis „neu laden“
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  let built = null;
  const checkVersion = async () => {
    try {
      const v = await (await file('static/version.json')).json();
      if (built == null) { built = v.built; return; }
      if (v.built !== built && typeof toast === 'function') {
        built = v.built;
        toast(L('Neue Version verfügbar.', 'A new version is available.'), { label: L('Neu laden', 'Reload'), ms: 60000, fn: () => location.reload() });
      }
    } catch { /* offline */ }
  };
  checkVersion();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });
  setInterval(checkVersion, 30 * 60 * 1000);
})();

/** Adresse eines Item-Bildes (RePoE-Pfad ohne Endung): PC über den Server-Cache, Web direkt von RePoE */
function itemArtUrl(path) { return window.STATIC ? `${window.REPOE_ART}${path}.webp` : `item-art/${path}.webp`; }
