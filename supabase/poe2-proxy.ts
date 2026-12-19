// PoE2 Companion – Durchreiche für die Handy-Version (Supabase Edge Function „poe2-proxy“).
// Der Handy-Browser darf poe.ninja/pobb.in/pastebin nicht direkt abfragen (kein CORS) – diese Funktion holt die Daten
// stellvertretend. Nur feste Adressen, nur für angemeldete Nutzer (prüft die Anmeldung selbst über /auth/v1/user –
// die JWT-Prüfung von Supabase greift bei den neuen „publishable keys“ nicht).
// Einrichten: Supabase-Dashboard → Edge Functions → Deploy a new function → Via Editor → Name „poe2-proxy“ → diesen Text einfügen → Deploy.
// Ändern: Funktion öffnen → Code → alles ersetzen → Deploy.

const ORIGINS = ['https://kinnay101.github.io'];
const UA = { 'User-Agent': 'PoE2-Companion/1.0 (private tool)' };
const NINJA = 'https://poe.ninja/poe2/api';
const IMAGE_BASE = 'https://web.poecdn.com';

function cors(req: Request) {
  const o = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Vary': 'Origin',
  };
}
const json = (req: Request, status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'Content-Type': 'application/json; charset=utf-8' } });

async function getJson(url: string) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
async function getText(url: string) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { status: r.status });
  const t = await r.text();
  if (t.length > 2 * 1024 * 1024) throw new Error('too large');
  return t.trim();
}

// Ligen wie /api/market/leagues des PC-Servers
async function leagues(all: boolean) {
  const d = await getJson(`${NINJA}/data/index-state`);
  const pick = (k: string) => (d[k] || []).filter((l: any) => !l.isPrivate).map((l: any) => ({ name: l.name, hardcore: !!l.hardcore }));
  return all ? { leagues: pick('economyLeagues'), old: pick('oldEconomyLeagues') } : { leagues: pick('economyLeagues') };
}

// Preise wie /api/market des PC-Servers (market.py → prices)
async function prices(league: string, type: string) {
  if (!/^[A-Za-z0-9 _'-]{1,60}$/.test(league) || !/^[A-Za-z]{1,40}$/.test(type)) throw new Error('bad request');
  const q = new URLSearchParams({ league, type });
  const data = await getJson(`${NINJA}/economy/exchange/current/overview?${q}`);
  const meta: Record<string, any> = {};
  for (const i of data.items || []) meta[i.id] = i;
  for (const i of data.core?.items || []) meta[i.id] = i;
  const items = (data.lines || []).map((line: any) => {
    const info = meta[line.id] || {}, spark = line.sparkline || {};
    return { id: line.id, name: info.name || line.id, slug: info.detailsId, image: info.image ? (info.image.startsWith('http') ? info.image : IMAGE_BASE + info.image) : null, value: line.primaryValue,
      volume: line.volumePrimaryValue, change: spark.totalChange, spark: spark.data || [] };
  });
  const core = data.core || {};
  return { league, type, items, rates: core.rates || {}, primary: core.primary, fetched: Math.floor(Date.now() / 1000) };
}

// Preisverlauf wie /api/market/history des PC-Servers (market.py → history)
async function history(league: string, type: string, id: string) {
  if (!/^[A-Za-z0-9 _'-]{1,60}$/.test(league) || !/^[A-Za-z]{1,40}$/.test(type) || !/^[a-z0-9:-]{1,100}$/.test(id)) throw new Error('bad request');
  let data: any;
  try { data = await getJson(`${NINJA}/economy/exchange/current/details?${new URLSearchParams({ league, type, id })}`); }
  catch (e: any) { if (e.message === 'HTTP 404') return { none: true, pairs: [] }; throw e; }
  const pairs = (data.pairs || []).map((p: any) => ({ id: p.id, volume: p.volumePrimaryValue || 0,
    history: (p.history || []).filter((h: any) => h.rate).reverse().map((h: any) => [h.timestamp.slice(0, 10), h.rate, h.volumePrimaryValue || 0]) }));
  return { id: data.item?.id, pairs, fetched: Math.floor(Date.now() / 1000) };
}

// PoB-Code wie /api/pob des PC-Servers (server.py → fetch_pob)
async function pob(url: string) {
  url = (url || '').trim();
  let m = url.match(/^https?:\/\/(?:www\.)?poe\.ninja\/poe2\/builds\/([^/?#]{1,60})\/character\/([^/?#]{1,400})\/([^/?#]{1,400})/);
  let league = '', account = '', name = '';
  if (m) [league, account, name] = m.slice(1).map(decodeURIComponent);
  else if ((m = url.match(/^pob2:\/*poeninja\/+overview\/code\?(.+)$/))) {
    const q = new URLSearchParams(m[1]);
    [league, account, name] = ['overview', 'account', 'name'].map((k) => q.get(k) || '');
  }
  if (league && account && name) {
    // Profil-Code (seit 1.0, Live-Stand) zuerst; der Übersichts-Code ist ein Ladder-Schnappschuss und hinkt hinterher
    if (!league.includes('-')) {
      try { return await getText(`https://poe.ninja/poe2/pob/raw/profile/code/${[account, league, name].map(encodeURIComponent).join('/')}?t=${Math.floor(Date.now() / 10000)}`); }   // ?t= umgeht den Zwischenspeicher von Cloudflare
      catch (e: any) { if (e.status !== 404) throw e; }
    }
    const code = (lg: string) => getText(`https://poe.ninja/poe2/pob/raw/overview/code?${new URLSearchParams({ account, name, overview: lg })}`);
    try { return await code(league); } catch (e: any) {
      if (e.status !== 404) throw e;
      const st = await getJson('https://poe.ninja/poe2/api/data/build-index-state');
      const lg = (st.leagueBuilds || []).find((l: any) => l.leagueUrl === league);
      const alt = lg ? String(lg.leagueName).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') : '';
      if (!alt || alt === league) throw new Error('poe.ninja kennt diesen Charakter nicht (mehr)');
      return await code(alt);
    }
  }
  const sites: [RegExp, string][] = [
    [/^https?:\/\/(?:www\.)?pobb\.in\/(?:u\/[A-Za-z0-9_-]+\/)?([A-Za-z0-9_-]{4,40})\/?$/, 'https://pobb.in/$1/raw'],
    [/^https?:\/\/(?:www\.)?pastebin\.com\/(?:raw\/)?([A-Za-z0-9]{4,20})\/?$/, 'https://pastebin.com/raw/$1'],
    [/^https?:\/\/(?:www\.)?poe\.ninja\/poe2\/pob\/([A-Za-z0-9_-]{3,40})\/?$/, 'https://poe.ninja/poe2/pob/raw/$1'],
  ];
  for (const [rx, tpl] of sites) if (rx.test(url)) return getText(url.replace(rx, tpl));
  throw new Error('Nur Links von pobb.in, pastebin.com oder poe.ninja');
}

// Angemeldet? Fragt Supabase Auth mit dem mitgeschickten Token (gültig, nicht abgelaufen, Nutzer existiert).
async function signedIn(req: Request) {
  const auth = req.headers.get('Authorization') || '', key = req.headers.get('apikey') || '';
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth) || !key) return false;
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, { headers: { Authorization: auth, apikey: key } });
  return r.ok;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  const q = new URL(req.url).searchParams;
  try {
    if (!(await signedIn(req))) return json(req, 401, { error: 'not signed in' });
    switch (q.get('kind')) {
      case 'leagues': return json(req, 200, await leagues(q.get('all') === '1'));
      case 'market': return json(req, 200, await prices(q.get('league') || 'Standard', q.get('type') || 'Currency'));
      case 'history': return json(req, 200, await history(q.get('league') || 'Standard', q.get('type') || 'Currency', q.get('id') || ''));
      case 'pob': return json(req, 200, { code: await pob(q.get('url') || '') });
      default: return json(req, 400, { error: 'unknown kind' });
    }
  } catch (e: any) {
    return json(req, /Nur Links|bad request|kennt diesen/.test(e.message) ? 400 : 502, { error: e.message });
  }
});
