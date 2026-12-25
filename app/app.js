'use strict';

/* ================================================================ Icons */
const ICONS = {
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  hammer: '<path d="m15 12-8.4 8.4a2 2 0 0 1-2.8-2.8L12.2 9.2"/><path d="M17.6 6.4 20 8.8l-3.6 3.6-6-6L14 3l1.2 1.2"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  cards: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  message: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  todo: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="m3 6 1.5 1.5L7 5M3 12l1.5 1.5L7 11M3 18l1.5 1.5L7 17"/>',
  settings: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  play: '<path d="M8 5v14l11-7z"/>',
  trade: '<path d="M12 3v18M7 21h10M4 7h16M4 7l-2.5 6a2.5 2.5 0 0 0 5 0zM20 7l-2.5 6a2.5 2.5 0 0 0 5 0z"/>',
  code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
  filter: '<path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  grip: '<circle cx="9" cy="6" r=".9"/><circle cx="15" cy="6" r=".9"/><circle cx="9" cy="12" r=".9"/><circle cx="15" cy="12" r=".9"/><circle cx="9" cy="18" r=".9"/><circle cx="15" cy="18" r=".9"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
  note: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  coins: '<circle cx="9" cy="9" r="6"/><path d="M15.4 9.6a6 6 0 1 1-5.8 5.8"/>',
  tree: '<circle cx="12" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><circle cx="12" cy="13" r="2"/><path d="M12 7v4M10.5 14.5l-4 3M13.5 14.5l4 3"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/>',
  share: '<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 3v13M7 8l5-5 5 5"/>',
  expand: '<path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5"/>',
  shrink: '<path d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5"/>',
  cloudOff: '<path d="M7 18a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 1-2M10 4.6a6 6 0 0 1 8 4.9 4 4 0 0 1 2.2 6.4M14 18H7M4 3l17 17"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  cloud: '<path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4 4 0 0 1-.5 8.5z"/>',
  skull: '<path d="M12 3a8 8 0 0 0-5 14.2V20h10v-2.8A8 8 0 0 0 12 3z"/><circle cx="9" cy="11" r="1.5"/><circle cx="15" cy="11" r="1.5"/><path d="M10 20v-2M14 20v-2"/>',
  caretUp: '<path d="M6 15l6-6 6 6"/>',
  caretDown: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  flag: '<path d="M6 21V4M6 5h11l-2.5 4L17 13H6"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  chat: '<path d="M4 5h16v11H8l-4 4z"/>',
  dots: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
};
const icon = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;

/* ================================================================ Sprache */
/** Text in der eingestellten Sprache: L('Deutsch', 'English') */
const L = (de, en) => tapText(D?.settings?.lang === 'de' ? de : en);   // Standard Englisch
/** Am Finger „tippen“ statt „klicken“ – gilt für alle Texte aus L(), dort ganz normal „Klicke …“ / “Click …” schreiben */
const isTouch = () => matchMedia('(pointer: coarse)').matches;
const tapText = (t) => (/klick|click/i.test(t) && isTouch()
  ? t.replace(/\b([Kk])lick(e|en)?\b/g, (_, k, e) => (k === 'K' ? 'T' : 't') + 'ipp' + (e || '')).replace(/\b([Cc])lick(ed|ing)?\b/g, (_, c, e) => (c === 'C' ? 'T' : 't') + 'ap' + (e ? 'p' + e : ''))
  : t);
const LOCALE = () => L('de-DE', 'en-GB');

/* ================================================================ Helfer */
const COLORS = ['#d6a84e', '#e0645f', '#5b8def', '#57c28d', '#a77bf3', '#3cc3c3', '#e88a3c', '#e46fb0'];
const $ = (sel, root = document) => root.querySelector(sel);
/** Cursor beim Öffnen ins Feld setzen – nur mit Maus/Tastatur: am Handy würde sonst ungefragt die Bildschirmtastatur aufgehen */
const autoFocus = (el, select = false) => { if (el && !isTouch()) el[select ? 'select' : 'focus'](); };
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const now = () => new Date().toISOString();
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString(LOCALE(), { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
const clone = (o) => JSON.parse(JSON.stringify(o));

function hashColor(str) {
  let h = 0;
  for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

function linkInfo(url) {
  let u;
  try { u = new URL(url); } catch { return { kind: 'web', host: url, color: '#7f838c', letter: '?' }; }
  const host = u.hostname.replace(/^www\./, '');
  const parts = u.pathname.split('/').filter(Boolean);
  if (host.endsWith('youtube.com') || host === 'youtu.be') {
    let id = host === 'youtu.be' ? parts[0] : u.searchParams.get('v');
    if (!id && (parts[0] === 'shorts' || parts[0] === 'live')) id = parts[1];
    const t = parseInt(u.searchParams.get('t') || '', 10);
    return { kind: 'youtube', host: 'YouTube', id, start: Number.isFinite(t) ? t : 0, color: '#ff5a50' };
  }
  if (host.endsWith('pathofexile.com') && parts[0] === 'trade2') {
    const league = parts[1] === 'search' && parts[3] ? decodeURIComponent(parts[3]) : '';
    return { kind: 'trade', host: 'Trade', league, color: '#d6a84e' };
  }
  if (host === 'github.com') {
    return { kind: 'github', host: 'GitHub', repo: parts.slice(0, 2).join('/'), color: '#9aa6ff' };
  }
  const name = host.split('.').slice(-2, -1)[0] || host;
  return { kind: 'web', host: host + (u.pathname.length > 1 ? u.pathname.replace(/\/$/, '') : ''), domain: host, color: hashColor(host), letter: name[0].toUpperCase() };
}

function kindIcon(info) {
  if (info.kind === 'youtube') return icon('play');
  if (info.kind === 'trade') return icon('trade');
  if (info.kind === 'github') return icon('code');
  return esc(info.letter || '');
}

/** Aktuelle Liga: in den Einstellungen gewählt, sonst automatisch die laufende Liga von poe.ninja (loadLeagues() merkt sie sich) */
const autoLeague = () => localStorage.getItem('poe2c.autoLeague') || '';
const curLeague = () => D.settings.league || autoLeague();

/** Trade-Links: leere Suche/Tausch in der aktuellen Liga öffnen; gespeicherte Suchen optional auf die Liga umbiegen */
function effectiveUrl(url) {
  const info = linkInfo(url);
  const s = D.settings, cur = curLeague();
  if (info.kind !== 'trade') return url;
  const u0 = new URL(url), p0 = u0.pathname.split('/').filter(Boolean);
  const league = encodeURIComponent(cur || info.league || 'Standard');
  if (p0[1] !== 'exchange' && p0.length <= 4 && (!p0[1] || p0[1] === 'search')) return `${u0.origin}/trade2/search/poe2/${league}`;   // ohne Suche im Link: Formular leer, nichts wird sofort gesucht
  if (p0[1] === 'exchange' && p0.length <= 4) return `${u0.origin}/trade2/exchange/poe2/${league}`;
  if (!s.rewriteTrade || !cur || !info.league || info.league === cur) return url;
  const u = new URL(url);
  const parts = u.pathname.split('/');
  parts[4] = encodeURIComponent(cur);
  u.pathname = parts.join('/');
  return u.toString();
}

function fmtSeconds(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + `:${String(s).padStart(2, '0')}`;
}

/** Mini-Markdown für Notizen: **fett**, `code`, - Listen, # Überschrift, -> Pfeile, Links */
function md(text) {
  const inline = (s) => s
    .replace(/(https?:\/\/[^\s<]+)/g, (m) => `<a href="${m}" target="_blank" rel="noopener">${m.length > 60 ? m.slice(0, 57) + '…' : m}</a>`)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\s*-{1,2}&gt;\s*/g, ' <span class="arrow">→</span> ');
  let html = '', list = false;
  for (const line of esc(text).split('\n')) {
    const li = line.match(/^\s*[-*•]\s+(.*)$/);
    if (li) { if (!list) { html += '<ul>'; list = true; } html += `<li>${inline(li[1])}</li>`; continue; }
    if (list) { html += '</ul>'; list = false; }
    const h = line.match(/^#{1,3}\s+(.*)$/);
    if (h) html += `<h4>${inline(h[1])}</h4>`;
    else if (line.trim()) html += `<p>${inline(line)}</p>`;
  }
  return html + (list ? '</ul>' : '');
}

/* ================================================================ Daten */
let D = null;            // alle Daten
let version = '0';       // Dateiversion auf dem Server
let dataFile = '';
// Start immer auf der Übersicht; nur beim Neuladen im selben Fenster bleibt die Seite (history.state)
let view = history.state?.view || { type: 'home' };
localStorage.removeItem('poe2c.view');   // früher gemerkt – wird nicht mehr benutzt
let query = '';
let tagFilter = [];   // gewählte Tags (alle müssen passen)
let quickDrag = null;   // laufendes Verschieben (Schnellzugriff, Build-Liste, Kategorien)
let tagsOpen = false;   // Tag-Leiste ausgeklappt

function defaultData() {
  return {
    version: 1,
    settings: { lang: 'en', league: '', rewriteTrade: false, sort: 'new', showDone: true, logPaths: {}, marketLeague: '', marketUnit: 'divine' },
    categories: [
      { id: 'tools', name: 'Tools & Websites', color: COLORS[0], view: 'tiles' },
      { id: 'farming', name: 'Farming strategies', color: COLORS[3], view: 'cards' },
      { id: 'guides', name: 'Guides & quests', color: COLORS[2], view: 'cards' },
      { id: 'notes', name: 'Notes', color: COLORS[4], view: 'cards' },
    ],
    entries: [],
    todos: [],
  };
}

function normalize(d) {
  const base = defaultData();
  d = d && typeof d === 'object' ? d : base;
  d.settings = { ...base.settings, ...(d.settings || {}) };
  d.categories = Array.isArray(d.categories) ? d.categories : base.categories;
  d.entries = Array.isArray(d.entries) ? d.entries : [];
  d.todos = Array.isArray(d.todos) ? d.todos : [];
  d.trees = Array.isArray(d.trees) ? d.trees : [];
  d.atlas = Array.isArray(d.atlas) ? d.atlas : [];
  d.crafts = Array.isArray(d.crafts) ? d.crafts : [];
  d.searches = Array.isArray(d.searches) ? d.searches : [];
  d.stash = Array.isArray(d.stash) ? d.stash : [];
  d.campaign = Array.isArray(d.campaign) ? d.campaign : [];
  for (const c of d.campaign) { c.done ||= {}; c.pick ||= {}; }
  for (const e of d.entries) { e.links ||= []; e.tags ||= []; e.notes ||= ''; e.images ||= []; }
  return d;
}

/* Standard-Links im Schnellzugriff: einmal pro Datenbestand (settings.starter), danach gehören sie dem Nutzer
   (ändern/löschen bleibt so). Feste IDs und Zeiten, damit zwei Geräte genau dasselbe anlegen (Abgleich). */
const STARTERS = [
  ['trade', 'Trade', 'https://www.pathofexile.com/trade2', 'Official trade site', /pathofexile\.com\/trade2(\/search(\/poe2(\/[^/?#]+)?)?)?\/?([?#]|$)/i],
  ['ninja', 'poe.ninja', 'https://poe.ninja/poe2', 'Builds & economy', /\/\/(www\.)?poe\.ninja(\/[a-z]{2}(-[a-z]{2})?)?(\/poe2)?\/?([?#]|$)/i],
  ['poe2db', 'PoE2DB', 'https://poe2db.tw/us/', 'Database', /\/\/(www\.)?poe2db\.tw(\/[a-z]{2})?\/?([?#]|$)/i],
  ['poe2re', 'poe2.re', 'https://poe2.re/', 'Regex for the stash and vendor search', /\/\/(www\.)?poe2\.re(\/|$)/i],
  ['filterblade', 'FilterBlade', 'https://www.filterblade.xyz/?game=Poe2', 'Loot filters', /\/\/(www\.)?filterblade\.xyz(\/|$)/i],
];
/** unveränderter Standard-Link? (zählt beim ersten Konto-Abgleich nicht als eigene Daten) */
const isStarter = (e) => String(e.id).startsWith('starter-') && e.updated === e.created;
function addStarters(d) {
  if (d.settings.starter) return false;
  const cat = (d.categories.find((c) => c.id === 'tools') || d.categories[0])?.id || null;
  STARTERS.forEach(([id, title, url, notes, known], i) => {
    if (d.entries.some((e) => e.links.some((l) => known.test(l.url)))) return;   // hat der Nutzer schon
    const at = `2026-01-01T12:00:0${STARTERS.length - i}.000Z`;   // absteigend = Reihenfolge in „Neueste zuerst“
    d.entries.push({ id: 'starter-' + id, title, categoryId: cat, links: [{ label: title, url }], notes, tags: [], pinned: true, images: [], created: at, updated: at });
  });
  d.settings.starter = 1;
  return true;
}

const catById = (id) => D.categories.find((c) => c.id === id);
const entryById = (id) => D.entries.find((e) => e.id === id);
const allTags = () => [...new Set(D.entries.flatMap((e) => e.tags))].sort((a, b) => a.localeCompare(b, LOCALE()));

function sortEntries(list) {
  const by = D.settings.sort;
  return [...list].sort((a, b) => by === 'az'
    ? a.title.localeCompare(b.title, 'de')
    : (b.created || '').localeCompare(a.created || ''));
}

function matches(e, q) {
  const cat = catById(e.categoryId);
  const hay = [e.title, e.notes, cat?.name, ...e.tags, ...e.links.flatMap((l) => [l.label, l.url]), ...e.images.map((i) => i.name)].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((t) => hay.includes(t));
}

/* ================================================================ Server */
let saveTimer = null, saving = false, pending = false;   // pending = es gibt Änderungen, die der Server noch nicht bestätigt hat

/* Ungespeichertes geht nie verloren: vor jedem Speichern liegt der Stand in localStorage und wird erst gelöscht, wenn der
   Server bestätigt hat. Ohne Verbindung bleibt er dort (auch über einen Neustart) und wird bei Rückkehr, „online“ und jede
   Minute erneut gesendet. Wurde inzwischen auf einem anderen Gerät etwas geändert, gilt dessen Stand; der eigene liegt dann
   unter CLASH, bis der Nutzer sich entschieden hat. Solange etwas ungespeichert ist, wird nie neu geladen. */
const UNSAVED = 'poe2c.unsaved', CLASH = 'poe2c.conflict';
let account = '';        // Konto, zu dem die geladenen Daten gehören (PC: immer leer)
let online = true;       // Server bzw. Konto erreichbar
let saveErr = null;      // Fehlertext, solange ein Speichern fehlgeschlagen und noch nicht nachgeholt ist
let kept = true;         // ungespeicherter Stand liegt sicher in localStorage
let saveState = ['ok'];
let netEl = null;        // offener Hinweis „noch nicht gespeichert“
const keptGet = (key) => { try { const o = JSON.parse(localStorage.getItem(key)); return o?.uid === account ? o : null; } catch { return null; } };
function keptSet(key, data) {
  const s = JSON.stringify({ uid: account, base: version, data });
  try { localStorage.setItem(key, s); return true; } catch { /* voll → Zwischenspeicher opfern */ }
  try { localStorage.removeItem('poe2c.cache'); localStorage.setItem(key, s); return true; } catch { return false; }
}
const sameData = (a, b) => CLOUD.hash(a) === CLOUD.hash(b);
const modalOpen = () => !!$('#modal-root').children.length;

async function fetchData() {
  const r = await fetch('api/data');
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || L('Laden fehlgeschlagen', 'Loading failed'));
  return j;
}
function useData(j) {
  D = normalize(j.data);
  const fresh = addStarters(D) || j.data == null;
  version = j.version;
  dataFile = j.file;
  account = (window.STATIC && CLOUD.user?.id) || '';
  if (fresh) persist();
}

/** Start: Daten laden; ein ungespeicherter Stand vom letzten Mal gilt weiter */
async function load() {
  let j = null, err = null;
  try { j = await fetchData(); } catch (e) { err = e; }
  account = (window.STATIC && CLOUD.user?.id) || '';
  const mine = keptGet(UNSAVED);
  if (!j && !mine) throw err;
  if (!j || j.file === 'offline') online = false;
  if (mine && (!online || mine.base === j.version)) {
    useData({ data: mine.data, version: mine.base, file: j?.file || 'offline' });
    persist();
    return;
  }
  useData(j);
  if (mine) clash(normalize(mine.data));
  else if (keptGet(CLASH)) clashToast();
}

function persist() {
  pending = true;
  setSaveState('saving');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 350);
}

async function flush() {
  clearTimeout(saveTimer);
  if (saving) { saveTimer = setTimeout(flush, 200); return; }
  saving = true; pending = false;
  kept = keptSet(UNSAVED, D);
  try {
    const r = await fetch('api/data', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: D, base: version }),
    });
    if (r.status === 409) {
      const j = await fetchData();
      if (j.file === 'offline') throw new Error(L('Keine Verbindung', 'No connection'));
      const mine = clone(D);
      clearTimeout(saveTimer); pending = false;
      useData(j);
      render();
      clash(mine);
    } else {
      const j = await r.json();
      if (!r.ok || j.version == null) throw new Error(j.error || L('Speichern fehlgeschlagen', 'Saving failed'));
      version = j.version;
      localStorage.removeItem(UNSAVED);
    }
    online = true;
    const was = saveErr;
    saveErr = null; netEl?.remove();
    if (was && r.status !== 409) toast(L('Wieder verbunden – alles gespeichert.', 'Back online – everything is saved.'));
    setSaveState(pending ? 'saving' : 'ok');
    CLOUD.afterSave();
  } catch (err) {
    pending = true;   // bleibt ungespeichert → syncCheck() versucht es wieder
    const first = !saveErr;
    saveErr = err.message || 'error';
    setSaveState('error', saveErr);
    if (first) { netEl?.remove(); netEl = toast(netText(), { ms: 6000 }); }
  } finally {
    saving = false;
  }
}

/** Auf einem anderen Gerät wurde auch etwas geändert: dessen Stand ist jetzt geladen, „mine“ bleibt zur Auswahl liegen */
function clash(mine) {
  localStorage.removeItem(UNSAVED);
  if (sameData(mine, D)) return;   // nur die Antwort auf unser eigenes Speichern ging verloren
  keptSet(CLASH, mine);
  clashToast(mine);
}
let clashEl = null;
function clashToast(mine = keptGet(CLASH)?.data) {
  clashEl?.remove();
  const done = () => localStorage.removeItem(CLASH);
  clashEl = toast(L('Auf einem anderen Gerät wurde auch etwas geändert. Du siehst jetzt den Stand von dort.', 'Something was also changed on another device. You now see the version from there.'), {
    label: L('Meine Version behalten', 'Keep my version'), sticky: true, onClose: done,
    fn: () => { done(); undoable(L('Deine Version gilt jetzt.', 'Your version is now used.'), () => { D = normalize(mine); }); },
  });
}

function setSaveState(state, msg) {
  saveState = [state, msg];
  renderTop();
  const el = $('#save-state');
  if (!el) return;
  el.className = 'save-state ' + state;
  el.textContent = state === 'saving' ? L('Speichert …', 'Saving …') : state === 'error' ? (window.STATIC && kept ? L('Noch nicht gespeichert', 'Not saved yet') : L('Speichern fehlgeschlagen', 'Saving failed')) : L('Alles gespeichert', 'All saved');
  el.title = msg || dataFile;
}

/** Verbindung da/weg: am PC ist der Hintergrund-Server beendet (Hinweis über der ganzen App), im Web läuft die App weiter */
function setOnline(on) {
  online = on;
  $('#offline').hidden = on || window.STATIC;
  if (!on) offlineText();
  renderTop();
}
/* Server beendet: Eine Webseite darf kein Programm starten, deshalb meldet der Server einen eigenen Link an (register_wake() in server.py).
   Der Knopf öffnet ihn und wartet, bis der Server wieder antwortet. */
let waking = false, wakeFailed = false;
const canWake = () => !window.STATIC && localStorage.getItem('poe2c.wake') === '1';
function offlineText() {
  if (window.STATIC) {
    $('#offline strong').textContent = L('Keine Verbindung', 'No connection');
    $('#offline p').textContent = L('Das Konto ist gerade nicht erreichbar. Prüfe die Internetverbindung.', 'Your account cannot be reached right now. Check your internet connection.');
  } else {
    $('#offline strong').textContent = waking && canWake() ? L('Companion wird gestartet …', 'Starting the companion …') : L('Companion ist nicht mehr erreichbar', 'Companion is no longer reachable');
    $('#offline p').textContent = waking ? (canWake() ? L('Falls der Browser fragt, ob er den Companion öffnen darf: erlauben.', 'If the browser asks whether it may open the companion, allow it.') : L('Verbindung wird geprüft …', 'Checking the connection …'))
      : wakeFailed ? L('Das hat nicht geklappt. Starte den Companion bitte über seine Verknüpfung, dieses Fenster verbindet sich dann von selbst.', 'That did not work. Please start the companion from its shortcut, this window then reconnects by itself.')
        : canWake() ? (pending || saving ? L('Der Hintergrund-Server wurde beendet. Deine letzte Änderung ist gemerkt und wird nach dem Neustart gespeichert.', 'The background server has stopped. Your last change is kept and is saved after the restart.')
          : L('Der Hintergrund-Server wurde beendet. Deine Daten sind gespeichert.', 'The background server has stopped. Your data is saved.'))
          : L('Der Hintergrund-Server wurde beendet. Starte den Companion über die Verknüpfung neu.', 'The background server has stopped. Restart the companion from its shortcut.');
  }
  const b = $('#offline [data-action="retry"]');
  b.disabled = waking;
  b.innerHTML = waking ? '<span class="spinner"></span>' : canWake() ? `${icon('refresh')}${L('Companion neu starten', 'Restart companion')}` : L('Erneut versuchen', 'Try again');
}
async function wake() {
  if (waking) return;
  waking = true; wakeFailed = false; offlineText();
  const alive = async () => { try { return (await fetch('api/ping', { cache: 'no-store', signal: AbortSignal.timeout(1500) })).ok; } catch { return false; } };
  const start = canWake();
  let ok = await alive();
  if (!ok && start) location.href = 'poe2-companion:start';
  for (let i = 0; !ok && i < (start ? 30 : 3); i++) { await new Promise((r) => setTimeout(r, 1000)); ok = await alive(); }
  waking = false; wakeFailed = !ok;
  if (!ok) { offlineText(); return; }
  if (!pending && !saving && !modalOpen()) { location.reload(); return; }   // frisch laden, falls inzwischen ein Update kam
  syncCheck();
}
const netText = () => (saveErr
  ? (kept ? L('Noch nicht gespeichert: Deine Änderungen liegen auf diesem Gerät und werden automatisch gesendet, sobald die Verbindung wieder da ist.', 'Not saved yet: your changes are kept on this device and are sent automatically once the connection is back.')
    : L('Speichern fehlgeschlagen. Bitte die App offen lassen, bis die Verbindung wieder da ist.', 'Saving failed. Please keep the app open until the connection is back.'))
  : L('Offline: Du siehst den zuletzt geladenen Stand. Änderungen werden später gesendet.', 'Offline: you see the last loaded data. Changes are sent later.'));
function netHtml() {
  if (!saveErr && (online || !window.STATIC)) return '';
  const t = saveErr ? L('Nicht gespeichert', 'Not saved') : 'Offline';
  return `<button class="top-btn warn" data-action="net-info" title="${esc(t)}" aria-label="${esc(t)}">${icon('cloudOff')}<span>${t}</span></button>`;
}

async function syncCheck() {
  try {
    const r = await fetch('api/ping', { cache: 'no-store' });
    const j = await r.json();
    if (!r.ok || j.version == null) throw new Error(j.error);   // Fehlerantwort ist kein neuer Stand
    if (!window.STATIC) localStorage.setItem('poe2c.wake', j.wake ? '1' : '');
    wakeFailed = false; setOnline(true);
    CLOUD.check();
    if (saving || modalOpen()) return;
    if (pending) { flush(); return; }
    if (j.version === version) return;
    const d = await fetchData();
    if (pending || saving || modalOpen() || d.file === 'offline') return;   // inzwischen etwas geändert → nicht überschreiben
    useData(d);
    render();
    toast(L('Daten vom anderen Gerät übernommen.', 'Loaded changes from your other device.'));
  } catch {
    setOnline(false);
  }
}

/* ================================================================ Rendering */
function setView(v) {
  BACK.leave();
  view = v;
  tagFilter = []; tagsOpen = false;
  sideOpen(false);
  render();
  navPush();
  if (NAV[navArea()]) { delete NAV[navArea()].from; navSave(); navButtons(); }   // normal geöffnet → kein Rücksprung
  $('#content').scrollTop = 0;
  if (v.type === 'todos') autoFocus($('[data-form="todo"] input'));
}

/* ================================================================ Verlauf (Zurück/Vorwärts)
   Pro Bereich (Seite aus der Seitenleiste) ein eigener Verlauf: Zurück/Vorwärts bleibt immer im
   aktuellen Bereich und springt nie in einen anderen. Seiten mit Zwischenschritten geben ihren
   Zustand mit: PAGES[typ].navGet() → Zustand, navSet(zustand), navRoot() → Startzustand (falls man
   mitten drin einsteigt); nach jedem Schritt navPush(). Kein Browser-Verlauf (nur in der Handy-Version zusätzlich: back.js), Maustasten 4/5
   und Alt+←/→ laufen über navGo(). Verlauf steht in sessionStorage → übersteht F5, neues Fenster = leer. */
let NAV = (() => { try { return JSON.parse(sessionStorage.getItem('poe2c.nav')) || {}; } catch { return {}; } })();
const navArea = (v = view) => (v.type === 'cat' ? 'cat:' + v.id : v.type);
const navState = () => ({ view, sub: PAGES[view.type]?.navGet?.() ?? null });
const navSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function navSave() {
  sessionStorage.setItem('poe2c.nav', JSON.stringify(NAV));
  history.replaceState({ ...history.state, view }, '');
}
function navPush() {
  const st = navState();
  let a = NAV[navArea()];
  if (!a) {
    a = NAV[navArea()] = { list: [], i: -1 };
    const pg = PAGES[view.type];
    const root = { view: view.type === 'cat' ? view : { type: view.type }, sub: pg?.navRoot ? pg.navRoot() : st.sub };
    if (!navSame(root, st)) { a.list.push(root); a.i = 0; }
  }
  if (!navSame(a.list[a.i], st)) {
    const j = a.list.findIndex((x) => navSame(x, st));
    if (j >= 0) a.i = j;
    else { a.list = [...a.list.slice(0, a.i + 1), st].slice(-50); a.i = a.list.length - 1; }
  }
  navSave(); navButtons(); BACK.sync();
}
/** Sprung in eine Kategorie von einer Karte aus: „Zurück“ führt am Anfang wieder dorthin, woher man kam */
function gotoCategory(id) {
  const from = { view, tags: [...tagFilter] };
  setView({ type: 'cat', id });
  NAV[navArea()].from = from; navSave(); navButtons();
}
function navGo(d) {
  if (modalDirty()) { leaveModal(); return; }   // erst fragen, statt Eingaben zu verwerfen
  BACK.leave();
  const a = NAV[navArea()];
  if (d < 0 && a?.i <= 0 && a.from) {   // Rücksprung zur Liste, von der aus die Kategorie geöffnet wurde
    const f = a.from; delete a.from;
    closeModal();
    view = f.view; tagFilter = f.tags || []; tagsOpen = false;
    render(); $('#content').scrollTop = 0;
    navSave(); navButtons(); BACK.sync();
    return;
  }
  const st = a?.list[a.i + d];
  if (!st) return;
  a.i += d;
  closeModal();
  view = st.view; tagFilter = []; tagsOpen = false;
  if (st.sub != null) PAGES[view.type]?.navSet?.(st.sub);
  render();
  $('#content').scrollTop = 0;
  navSave(); navButtons(); BACK.sync();
}
function navButtons() {
  const a = NAV[navArea()];
  const b = $('[data-action="nav-back"]'), f = $('[data-action="nav-fwd"]');
  if (b) b.disabled = !a || (a.i <= 0 && !a.from);
  if (f) f.disabled = !a || a.i >= a.list.length - 1;
  // Handy: führt der Pfeil oben schon zur Build-Liste, ist der zweite im Build-Kopf überflüssig (style.css)
  $('#content').classList.toggle('back-is-list', view.type === 'builds' && a?.i > 0 && !a.list[a.i - 1].view.id);
}
// Maustasten 4/5 und Alt+←/→: eigener Verlauf statt Browser-Verlauf
window.addEventListener('mousedown', (ev) => { if (ev.button === 3 || ev.button === 4) ev.preventDefault(); });
window.addEventListener('mouseup', (ev) => { if (ev.button === 3 || ev.button === 4) { ev.preventDefault(); navGo(ev.button === 3 ? -1 : 1); } });
window.addEventListener('keydown', (ev) => {
  if (ev.altKey && !ev.ctrlKey && !ev.shiftKey && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) { ev.preventDefault(); navGo(ev.key === 'ArrowLeft' ? -1 : 1); }
});

/** Leuchtende Knöpfe oben rechts (offline, Anmelden, Update) – nur bei Änderung neu zeichnen, sonst startet das Leuchten neu */
function renderTop() {
  const el = $('#top-extra'), html = D ? TOPBAR.map((f) => f()).join('') : '';
  if (el && el._html !== html) { el._html = html; el.innerHTML = html; }
}

function render() {
  if (quickDrag) { quickDrag.stale = true; return; }   // beim Ziehen nichts neu zeichnen
  if (view.type === 'cat' && !catById(view.id)) view = { type: 'home' };
  renderShell();
  renderTop();
  renderSidebar();
  renderContent();
  navButtons();
  if ($('#atlas-overlay')) window.ATLAS?.update();   // Atlas-Ebene eines Eintrags
}

/** Feste Texte aus index.html in der eingestellten Sprache */
function renderShell() {
  const lang = L('de', 'en');
  if (document.documentElement.lang === lang && document.documentElement.dataset.done) return;
  document.documentElement.lang = lang; document.documentElement.dataset.done = '1';
  $('#search').placeholder = L('Suchen …', 'Search …');
  $('.search kbd').textContent = L('Strg K', 'Ctrl K');
  $('.topbar [data-action="new-entry"]').lastChild.textContent = L('Neuer Eintrag', 'New entry');
  $('.menu-btn').title = L('Menü', 'Menu');
  $('[data-action="nav-back"]').title = L('Zurück (Alt+←)', 'Back (Alt+←)');
  $('[data-action="nav-fwd"]').title = L('Vorwärts (Alt+→)', 'Forward (Alt+→)');
  offlineText();
}

function renderSidebar() {
  if (quickDrag) { quickDrag.stale = true; return; }   // beim Ziehen nichts neu zeichnen (auch log.js/cloud.js rufen das auf)
  const openTodos = D.todos.filter((t) => !t.done).length;
  const pinned = D.entries.filter((e) => e.pinned).length;
  const nav = (type, label, ic, count, id) => {
    const active = !query && view.type === type && (id == null || view.id === id);
    return `<button class="nav-item ${active ? 'active' : ''}" ${active ? 'aria-current="page"' : ''} data-action="nav" data-type="${type}" ${id ? `data-id="${id}"` : ''}>
      ${icon(ic)}<span>${label}</span>${count != null ? `<span class="count">${count}</span>` : ''}</button>`;
  };
  const top = $('#sidebar .side-scroll')?.scrollTop || 0;   // beim Neuzeichnen nicht nach oben springen
  $('#sidebar').innerHTML = `
    <div class="side-scroll">
    <div class="brand"><img src="icon.svg" alt="">
      <div><div class="brand-name">PoE2 Companion</div>
      <div class="brand-sub" title="${curLeague() ? `${L('Aktuelle Liga', 'Current league')}: ${esc(curLeague())}` : ''}">${curLeague() ? `<b>${esc(curLeague())}</b>` : 'Path of Exile 2'}</div></div>
    </div>
    ${nav('home', L('Übersicht', 'Overview'), 'home')}
    ${nav('all', L('Alle Einträge', 'All entries'), 'grid', D.entries.length)}
    ${nav('pinned', L('Favoriten', 'Favourites'), 'star', pinned)}
    ${nav('todos', L('Aufgaben', 'Tasks'), 'todo', openTodos || '')}
    <div class="nav-label">${L('Werkzeuge', 'Tools')}</div>
    ${nav('log', L('Spielprotokoll', 'Game log'), 'activity', PAGES.log?.badge?.() || '')}
    ${nav('campaign', L('Kampagne', 'Campaign'), 'flag')}
    ${nav('prices', L('Preise', 'Prices'), 'coins')}
    ${nav('builds', 'Builds &amp; Guides', 'shield', (typeof oneCard === 'function' ? oneCard(D.trees) : D.trees).length || '')}
    ${nav('tree', 'Skill Tree', 'tree')}
    ${nav('atlas', L('Atlas-Baum', 'Atlas tree'), 'map')}
    ${nav('craft', 'Crafting', 'hammer')}
    ${nav('stash', L('Stash-Suche', 'Stash search'), 'search')}
    ${nav('stashval', L('Stash-Wert', 'Stash value'), 'target', D.stash.length || '')}
    ${window.STATIC ? '' : nav('overlay', 'Overlay', 'layers')}
    ${nav('patches', L('Spiel-Patches', 'Game patches'), 'note')}
    <div class="nav-label">${L('Kategorien', 'Categories')}
      <button class="mini-btn" data-action="new-cat" title="${L('Neue Kategorie', 'New category')}">${icon('plus')}</button></div>
    <div data-drag="cats">${D.categories.map((c) => {
      const active = !query && view.type === 'cat' && view.id === c.id;
      const n = D.entries.filter((e) => e.categoryId === c.id).length;
      return `<button class="nav-item ${active ? 'active' : ''}" ${active ? 'aria-current="page"' : ''} data-action="nav" data-type="cat" data-id="${c.id}" style="--c:${c.color}">
        <span class="dot"></span><span>${esc(c.name)}</span>
        <span class="edit-cat" data-action="edit-cat" data-id="${c.id}" title="${L('Kategorie bearbeiten', 'Edit category')}">${icon('edit')}</span>
        <span class="count">${n}</span></button>`;
    }).join('')}</div>
    </div>
    <div class="sidebar-foot">
      <button class="nav-item ${!query && view.type === 'feedback' ? 'active' : ''}" data-action="fb-open">${icon('message')}<span>Feedback</span>${PAGES.feedback?.badge?.() ? `<span class="count">${PAGES.feedback.badge()}</span>` : ''}</button>
      <button class="nav-item" data-action="settings">${icon('settings')}<span>${L('Einstellungen', 'Settings')}</span></button>
      <div class="foot-row"><div id="save-state" class="save-state">${L('Alles gespeichert', 'All saved')}</div>${SIDEBAR_FOOT.map((f) => f()).join('')}</div>
    </div>`;
  $('#sidebar .side-scroll').scrollTop = top;
  setSaveState(...saveState);
}

/* Zusatz-Seiten (log.js, market.js, tree.js) melden sich hier an:
   PAGES[typ] = { mount(el), update?(el), unmount?(), badge?(), full? } */
const PAGES = {};
const TOPBAR = [netHtml];    // Funktionen, die Knöpfe (.top-btn) für oben rechts neben „Neuer Eintrag“ liefern (Offline, Anmelden, Update)
const SIDEBAR_FOOT = [];     // Funktionen, die HTML unten in der Seitenleiste neben „Alles gespeichert“ liefern (Version/Patch notes)
const HOME_WIDGETS = [];      // Funktionen, die HTML für die Übersicht liefern
const SETTINGS_SECTIONS = []; // { tab: Bereich aus SETTINGS_TABS, html(settings), save(modal, settings), pc? }
let mountedPage = null;

function renderContent() {
  if (quickDrag) { quickDrag.stale = true; return; }
  const el = $('#content');
  const page = !query && PAGES[view.type];
  if (mountedPage && mountedPage !== page) { mountedPage.unmount?.(); mountedPage = null; el.classList.remove('full'); }
  if (page) {
    if (mountedPage !== page) { mountedPage = page; el.classList.toggle('full', !!page.full); page.mount(el); }
    else page.update?.(el);
    return;
  }
  if (query) { el.innerHTML = searchPage(); return; }
  if (view.type === 'home') el.innerHTML = homePage();
  else if (view.type === 'todos') el.innerHTML = todoPage();
  else el.innerHTML = listPage();
}

function pageHead(title, sub, tools = '', color) {
  return `<div class="page-head"><div>
      <h1>${color ? `<span class="dot" style="--c:${color}"></span>` : ''}${esc(title)}</h1>
      ${sub ? `<p>${sub}</p>` : ''}</div>
    <div class="page-tools">${tools}</div></div>`;
}

function sortSeg() {
  const s = D.settings.sort;
  return `<div class="seg">
    <button class="${s === 'new' ? 'on' : ''}" data-action="sort" data-sort="new">${L('Neueste', 'Newest')}</button>
    <button class="${s === 'az' ? 'on' : ''}" data-action="sort" data-sort="az">A–Z</button></div>`;
}

/** Tag-Leiste über den Karten: alle Tags der Liste mit Anzahl, Klick = filtern (mehrere = alle müssen passen) */
function filterBar(all, shown) {
  const count = new Map();
  for (const e of shown) for (const t of e.tags) count.set(t, (count.get(t) || 0) + 1);
  const total = new Set(all.flatMap((e) => e.tags));
  if (!total.size) return '';
  const tags = [...count.entries()].filter(([t]) => !tagFilter.includes(t)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const MAX = 12, more = tags.length - MAX;
  const vis = tagsOpen ? tags : tags.slice(0, MAX);
  return `<div class="filter-bar"><span class="fb-label">${icon('filter')}${L('Tags', 'Tags')}</span>
    ${tagFilter.map((t) => `<button class="filter-chip on" data-action="tag" data-tag="${esc(t)}" title="${L('Filter entfernen', 'Remove filter')}">#${esc(t)} ${icon('x')}</button>`).join('')}
    ${vis.map(([t, n]) => `<button class="filter-chip ${t === 'Inhalt fehlt' ? 'warn' : ''}" data-action="tag" data-tag="${esc(t)}">#${esc(t)} <span class="n">${n}</span></button>`).join('')}
    ${more > 0 ? `<button class="filter-more" data-action="tags-more">${tagsOpen ? L('weniger', 'less') : L(`+ ${more} weitere`, `+ ${more} more`)}</button>` : ''}
    ${tagFilter.length ? `<button class="filter-more" data-action="clear-tag">${L('Alle Filter löschen', 'Clear filters')}</button>` : ''}</div>`;
}

function emptyBox(title, text, withButton = true) {
  return `<div class="empty"><strong>${title}</strong>${text}
    ${withButton ? `<br><button class="btn btn-primary" data-action="new-entry">${icon('plus')}${L('Neuer Eintrag', 'New entry')}</button>` : ''}</div>`;
}

function listPage() {
  let list, head, layout = 'cards';
  if (view.type === 'all') {
    list = D.entries;
    head = pageHead(L('Alle Einträge', 'All entries'), L(`${list.length} Einträge in ${D.categories.length} Kategorien`, `${list.length} entries in ${D.categories.length} categories`), sortSeg());
  } else if (view.type === 'pinned') {
    list = D.entries.filter((e) => e.pinned);
    head = pageHead(L('Favoriten', 'Favourites'), L('Markierte Einträge erscheinen auch im Schnellzugriff auf der Übersicht.', 'Starred entries also appear in Quick access on the overview.'), sortSeg());
  } else {
    const c = catById(view.id);
    list = D.entries.filter((e) => e.categoryId === c.id);
    layout = c.view || 'cards';
    head = pageHead(c.name, `${list.length} ${list.length === 1 ? L('Eintrag', 'entry') : L('Einträge', 'entries')}`, `
      ${sortSeg()}
      <div class="seg">
        <button class="${layout === 'cards' ? 'on' : ''}" data-action="cat-view" data-v="cards" title="${L('Karten', 'Cards')}">${icon('cards')}</button>
        <button class="${layout === 'tiles' ? 'on' : ''}" data-action="cat-view" data-v="tiles" title="${L('Kacheln', 'Tiles')}">${icon('grid')}</button>
      </div>
      <button class="btn btn-sm" data-action="edit-cat" data-id="${c.id}">${icon('edit')}${L('Bearbeiten', 'Edit')}</button>`, c.color);
  }
  const all = list;
  if (tagFilter.length) list = list.filter((e) => tagFilter.every((t) => e.tags.includes(t)));
  list = sortEntries(list);
  const body = !list.length
    ? emptyBox(L('Noch nichts hier', 'Nothing here yet'), view.type === 'pinned'
      ? L('Klicke bei einem Eintrag auf den Stern, um ihn hier zu sammeln.', 'Click the star on an entry to collect it here.')
      : isTouch() ? L('Lege oben rechts einen Eintrag an.', 'Create an entry at the top right.') : L('Lege einen Eintrag an – oder füge einfach einen Link mit Strg+V ein.', 'Create an entry – or simply paste a link with Ctrl+V.'), view.type !== 'pinned')
    : layout === 'tiles' ? `<div class="tiles">${list.map(tileHTML).join('')}</div>`
      : `<div class="cards">${list.map(cardHTML).join('')}</div>`;
  const empty = !list.length && tagFilter.length ? emptyBox(L('Kein Eintrag mit diesen Tags', 'No entry with these tags'), L('Entferne einen Filter oben.', 'Remove a filter above.'), false) : null;
  return head + filterBar(all, list) + (empty || body);
}

function searchPage() {
  const list = sortEntries(D.entries.filter((e) => matches(e, query)));
  const todos = D.todos.filter((t) => t.text.toLowerCase().includes(query.toLowerCase()));
  return pageHead(L(`Suche: „${query}“`, `Search: “${query}”`), `${list.length} ${L('Treffer', 'results')}${todos.length ? `, ${todos.length} ${L('Aufgabe(n)', 'task(s)')}` : ''}`)
    + (todos.length ? `<div class="section"><div class="todo-list">${todos.map(todoHTML).join('')}</div></div>` : '')
    + (list.length ? `<div class="cards">${list.map(cardHTML).join('')}</div>`
      : todos.length ? '' : emptyBox(L('Keine Treffer', 'No results'), L('Versuch einen anderen Suchbegriff.', 'Try a different search term.'), false));
}

/** Favoriten in eigener Reihenfolge (settings.quick = IDs nach dem ersten Verschieben); neue Favoriten hinten */
function quickList() {
  const list = sortEntries(D.entries.filter((e) => e.pinned)), order = D.settings.quick;
  if (!Array.isArray(order)) return list;
  const at = (e) => { const i = order.indexOf(e.id); return i < 0 ? order.length : i; };
  return list.sort((a, b) => at(a) - at(b));
}

function homePage() {
  const pinned = quickList();
  const open = D.todos.filter((t) => !t.done);
  const recent = [...D.entries].sort((a, b) => (b.created || '').localeCompare(a.created || '')).slice(0, 7);
  const links = D.entries.reduce((n, e) => n + e.links.length, 0);
  const h = new Date().getHours();
  const hello = h < 5 ? L('Noch wach, Exile?', 'Still up, Exile?') : h < 11 ? L('Guten Morgen, Exile', 'Good morning, Exile') : h < 18 ? L('Willkommen zurück, Exile', 'Welcome back, Exile') : L('Guten Abend, Exile', 'Good evening, Exile');
  return `
    <div class="hero">
      <h1>${hello}</h1>
      <p>${curLeague()
        ? `${L('Aktuelle Liga', 'Current league')}: <b>${esc(curLeague())}</b>`
        : L('Links, Builds und Preise an einem Ort.', 'Links, builds and prices in one place.')}</p>
      <div class="hero-stats">
        <div class="stat"><b>${D.entries.length}</b><span>${L('Einträge', 'Entries')}</span></div>
        <div class="stat"><b>${links}</b><span>Links</span></div>
        <div class="stat"><b>${open.length}</b><span>${L('Offene Aufgaben', 'Open tasks')}</span></div>
        <div class="stat"><b>${D.categories.length}</b><span>${L('Kategorien', 'Categories')}</span></div>
      </div>
    </div>
    ${HOME_WIDGETS.map((w) => w()).filter(Boolean).length ? `<div class="widgets">${HOME_WIDGETS.map((w) => w()).join('')}</div>` : ''}
    <div class="section">
      <div class="section-head"><h2>${L('Schnellzugriff', 'Quick access')}</h2><span class="line"></span>
        <button class="btn btn-ghost btn-sm" data-action="nav" data-type="pinned">${L('Alle Favoriten', 'All favourites')}</button></div>
      ${pinned.length ? `<div class="tiles" data-drag="quick">${pinned.map(tileHTML).join('')}</div>`
        : emptyBox(L('Noch keine Favoriten', 'No favourites yet'), L('Markiere Einträge mit dem Stern, damit sie hier landen.', 'Star entries to make them show up here.'), false)}
    </div>
    <div class="home-grid">
      <div class="section">
        <div class="section-head"><h2>${L('Offene Aufgaben', 'Open tasks')}</h2><span class="line"></span>
          <button class="btn btn-ghost btn-sm" data-action="nav" data-type="todos">${L('Alle', 'All')}</button></div>
        <form class="todo-add" data-form="todo"><input name="text" placeholder="${L('Was willst du als Nächstes machen?', 'What do you want to do next?')}" autocomplete="off"></form>
        <div class="todo-list" data-drag="todos">${open.slice(0, 8).map(todoHTML).join('') || `<div class="empty" style="padding:24px">${L('Alles erledigt', 'All done')}</div>`}</div>
      </div>
      <div class="section">
        <div class="section-head"><h2>${L('Zuletzt hinzugefügt', 'Recently added')}</h2><span class="line"></span>
          <button class="btn btn-ghost btn-sm" data-action="nav" data-type="all">${L('Alle', 'All')}</button></div>
        <div class="recent">${recent.map((e) => {
          const c = catById(e.categoryId);
          return `<div class="recent-row" data-action="edit" data-id="${e.id}" style="--c:${c?.color || '#7f838c'}">
            <span class="dot"></span><span class="t">${esc(e.title)}</span><span class="d">${esc(c?.name || '')} · ${fmtDate(e.created)}</span></div>`;
        }).join('') || `<div class="empty" style="padding:24px">${L('Noch keine Einträge', 'No entries yet')}</div>`}</div>
      </div>
    </div>`;
}

function leagueChip(info) {
  if (info.kind !== 'trade' || !info.league) return '';
  const s = D.settings, cur = curLeague();
  if (cur && info.league !== cur) {
    return s.rewriteTrade
      ? `<span class="league-chip redirect" title="${L(`Wird beim Öffnen auf „${esc(cur)}“ umgeleitet`, `Opens in “${esc(cur)}”`)}">→ ${esc(cur)}</span>`
      : `<span class="league-chip old" title="${L('Zeigt auf eine andere als die aktuelle Liga', 'Points to a different league than the current one')}">${esc(info.league)}</span>`;
  }
  return `<span class="league-chip">${esc(info.league)}</span>`;
}

function linkRowHTML(l) {
  const info = linkInfo(l.url);
  const sub = info.kind === 'youtube' && info.start ? `YouTube · ${L('ab', 'from')} ${fmtSeconds(info.start)}` : info.host;
  return `<div class="link-row" data-action="open" data-url="${esc(l.url)}" title="${esc(l.url)}">
    <span class="link-kind" style="--k:${info.color}">${kindIcon(info)}</span>
    <span class="link-text"><div class="link-label">${esc(l.label || info.host)}${leagueChip(info)}</div>
      <div class="link-host">${esc(sub)}</div></span>
    <button class="icon-btn" data-action="copy" data-url="${esc(l.url)}" title="${L('Link kopieren', 'Copy link')}">${icon('copy')}</button>
  </div>`;
}

function galleryHTML(e) {
  const n = e.images.length;
  if (!n) return '';
  return `<div class="gallery g${Math.min(n, 4)}">${e.images.slice(0, 4).map((img, i) =>
    `<button class="gal-item" data-action="lightbox" data-id="${e.id}" data-i="${i}" title="${esc(img.name)}">
      <img loading="lazy" ${imgSrc(img.file)} alt="">
      ${i === 3 && n > 4 ? `<span class="more">+${n - 4}</span>` : ''}</button>`).join('')}</div>`;
}

function openLightbox(entry, start) {
  let i = start;
  const root = $('#modal-root');
  const draw = () => {
    const img = entry.images[i];
    root.innerHTML = `<div class="lightbox">
      <div class="lb-bar"><span class="lb-title">${esc(entry.title)}${entry.images.length > 1 ? ` · ${i + 1} / ${entry.images.length}` : ''}</span>
        <a class="icon-btn" href="${esc(imgUrl(img.file))}" target="_blank" title="${L('In Originalgröße öffnen', 'Open full size')}">${icon('external')}</a>
        <button class="icon-btn" data-lb="close" title="${L('Schließen (Esc)', 'Close (Esc)')}">${icon('x')}</button></div>
      <img class="lb-img" ${imgSrc(img.file)} alt="${esc(img.name)}">
      ${entry.images.length > 1 ? `<button class="lb-nav prev" data-lb="prev" title="${L('Vorheriges (←)', 'Previous (←)')}">${icon('left')}</button>
        <button class="lb-nav next" data-lb="next" title="${L('Nächstes (→)', 'Next (→)')}">${icon('right')}</button>` : ''}</div>`;
    if (entry.images.length > 1) swipe(root.firstElementChild);
  };
  const step = (d) => { i = (i + d + entry.images.length) % entry.images.length; draw(); };
  // wischen = nächstes Bild; nicht bei zwei Fingern oder im herangezoomten Bild, und nicht vom linken Rand (Zurück-Geste)
  const swipe = (box) => {
    let x0 = null, y0 = 0;
    box.addEventListener('touchstart', (ev) => { const t = ev.touches[0]; x0 = ev.touches.length === 1 && t.clientX > 24 && (window.visualViewport?.scale || 1) < 1.05 ? t.clientX : null; y0 = t.clientY; }, { passive: true });
    box.addEventListener('touchend', (ev) => { const t = ev.changedTouches[0], dx = t.clientX - x0; if (x0 != null && Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(t.clientY - y0)) step(dx < 0 ? 1 : -1); x0 = null; });
  };
  draw();
  root._onKey = (ev) => { if (ev.key === 'ArrowLeft') step(-1); if (ev.key === 'ArrowRight') step(1); };
  root.onclick = (ev) => {
    const b = ev.target.closest('[data-lb]');
    if (b?.dataset.lb === 'prev') step(-1);
    else if (b?.dataset.lb === 'next') step(1);
    else if (b?.dataset.lb === 'close' || ev.target.classList.contains('lightbox')) { root.onclick = null; closeModal(); }
  };
}

function cardHTML(e) {
  const c = catById(e.categoryId);
  const yt = e.links.map((l) => ({ l, info: linkInfo(l.url) })).find((x) => x.info.kind === 'youtube' && x.info.id);
  return `<article class="card" style="--c:${c?.color || '#7f838c'}">
    <div class="card-body">
      <div class="card-top">
        ${c && !(view.type === 'cat' && view.id === c.id)
          ? `<button class="card-cat link" data-action="goto-cat" data-id="${c.id}" title="${L('Kategorie öffnen', 'Open category')}">${esc(c.name)}</button>`
          : `<span class="card-cat">${esc(c?.name || L('Ohne Kategorie', 'No category'))}</span>`}
        <div class="card-actions">
          <button class="icon-btn ${e.pinned ? 'on' : ''}" data-action="pin" data-id="${e.id}" title="${L('Favorit', 'Favourite')}">${icon('star')}</button>
          <button class="icon-btn" data-action="edit" data-id="${e.id}" title="${L('Bearbeiten', 'Edit')}">${icon('edit')}</button>
        </div>
      </div>
      ${e.pinned ? `<span class="card-pin">${icon('star')}</span>` : ''}
      <h3>${esc(e.title)}</h3>
      ${yt ? `<div class="thumb" data-action="open" data-url="${esc(yt.l.url)}" title="${esc(yt.l.label || '')}">
          <img loading="lazy" src="https://i.ytimg.com/vi/${encodeURIComponent(yt.info.id)}/mqdefault.jpg" alt="" onerror="this.style.display='none'">
          <span class="play">${icon('play')}</span>
          ${yt.info.start ? `<span class="ts">${L('ab', 'from')} ${fmtSeconds(yt.info.start)}</span>` : ''}</div>` : ''}
      ${galleryHTML(e)}
      ${e.notes ? `<div class="notes">${md(e.notes)}</div>` : ''}
      ${e.links.length ? `<div class="links">${e.links.map(linkRowHTML).join('')}</div>` : ''}
      ${atlasChipHTML(e)}
      <div class="card-meta">
        ${e.tags.map((t) => `<span class="tag ${t === 'Inhalt fehlt' ? 'warn' : ''}" data-action="tag" data-tag="${esc(t)}">#${esc(t)}</span>`).join('')}
        <span class="date">${fmtDate(e.created)}</span>
      </div>
    </div>
  </article>`;
}

/** Verknüpfter Atlas-Plan eines Eintrags (z. B. Farm-Strategie) als Knopf auf der Karte */
function atlasChipHTML(e) {
  const a = e.atlas && (D.atlas || []).find((x) => x.id === e.atlas);
  if (!a) return '';
  const master = a.master || Object.keys(a.masters || {})[0];
  return `<button class="atlas-chip" data-action="entry-atlas" data-id="${e.id}" title="${L('Atlas-Baum ansehen', 'View atlas tree')}">${icon('tree')}
    <span><b>${esc(a.name)}</b><small>${a.nodes.length} ${L('Punkte', 'points')}${master ? ` · ${L('Meister', 'Master')}: ${esc(master)}` : ''}</small></span></button>`;
}

/** Atlas-Plan eines Eintrags als große Ebene über der Seite (unter den Dialogen, damit Optionen/Meister-Auswahl darüber aufgehen) */
function openEntryAtlas(e, edit = false) {
  const a = e?.atlas && (D.atlas || []).find((x) => x.id === e.atlas);
  if (!a || !window.ATLAS || view.type === 'atlas') return;
  closeEntryAtlas();
  const el = document.createElement('div');
  el.className = 'atlas-overlay'; el.id = 'atlas-overlay';
  el.innerHTML = `<div class="atlas-panel" role="dialog" aria-modal="true">
    <div class="modal-head"><h2>${esc(e.title)}</h2><button class="icon-btn" data-action="entry-atlas-close" title="${L('Schließen', 'Close')}">${icon('x')}</button></div>
    <div class="atlas-panel-body" id="ao-body"></div></div>`;
  el.addEventListener('mousedown', (ev) => { if (ev.target === el) closeEntryAtlas(); });
  document.body.appendChild(el);
  window.ATLAS.mount($('#ao-body', el), a.id, { entry: e.id, edit });
}
function closeEntryAtlas() {
  const el = $('#atlas-overlay');
  if (!el) return;
  window.ATLAS?.unmount(); el.remove(); render();
}

function tileHTML(e) {
  const c = catById(e.categoryId);
  const first = e.links[0];
  const info = first ? linkInfo(first.url) : null;
  const color = info ? info.color : c?.color || COLORS[0];
  const pic = !first && e.images[0];
  const glyph = info ? kindIcon(info.kind === 'web' ? { ...info, letter: e.title[0]?.toUpperCase() } : info)
    : pic ? `<img ${imgSrc(pic.file)} alt="">` : icon('note');
  const sub = first ? (e.links.length > 1 ? `${e.links.length} Links` : info.domain || info.host)
    : pic ? `${e.images.length} ${e.images.length === 1 ? L('Bild', 'image') : L('Bilder', 'images')}` : (e.notes ? L('Notiz', 'Note') : '');
  return `<div class="tile" style="--c:${color}" data-action="${first ? 'open' : pic ? 'lightbox' : 'edit'}" data-i="0" data-url="${esc(first?.url || '')}" data-id="${e.id}" title="${esc(e.notes || first?.url || '')}">
    <span class="tile-icon">${glyph}</span>
    <span class="tile-text"><div class="tile-title">${esc(e.title)}</div><div class="tile-sub">${esc(sub)}</div></span>
    ${e.pinned ? `<span class="pin-mark">${icon('star')}</span>` : ''}
    <button class="icon-btn tile-edit" data-action="edit" data-id="${e.id}" title="${L('Bearbeiten', 'Edit')}">${icon('edit')}</button>
  </div>`;
}

function todoHTML(t) {
  return `<div class="todo ${t.done ? 'done' : ''}" data-id="${t.id}">
    <span class="grip" data-grip title="${L('Ziehen zum Sortieren', 'Drag to reorder')}">${icon('grip')}</span>
    <button class="check" data-action="todo-toggle" data-id="${t.id}" aria-label="${L('Erledigt', 'Done')}">${icon('check')}</button>
    <span class="todo-text" contenteditable="plaintext-only" spellcheck="false" data-todo-text="${t.id}">${esc(t.text)}</span>
    <button class="icon-btn" data-action="todo-del" data-id="${t.id}" title="${L('Löschen', 'Delete')}">${icon('trash')}</button>
  </div>`;
}

function todoPage() {
  const s = D.settings;
  const list = s.showDone ? D.todos : D.todos.filter((t) => !t.done);
  const done = D.todos.filter((t) => t.done).length;
  return pageHead(L('Aufgaben', 'Tasks'), L('Was du im Spiel noch erledigen oder ausprobieren willst. Zum Sortieren am Griff ziehen.', 'Things you still want to do or try in the game. Drag the handle to reorder.'))
    + `<form class="todo-add" data-form="todo"><input name="text" placeholder="${L('Neue Aufgabe … (Enter)', 'New task … (Enter)')}" autocomplete="off">
         <button class="btn btn-primary">${icon('plus')}${L('Hinzufügen', 'Add')}</button></form>
       <div class="todo-list" id="todo-list" data-drag="todos">${list.map(todoHTML).join('') || `<div class="empty">${L('Keine Aufgaben – füge oben eine hinzu.', 'No tasks – add one above.')}</div>`}</div>
       <div class="todo-foot">
         <span>${L(`${done} von ${D.todos.length} erledigt`, `${done} of ${D.todos.length} done`)}</span>
         <label class="toggle"><input type="checkbox" data-action="toggle-done" ${s.showDone ? 'checked' : ''}><span class="knob"></span>${L('Erledigte anzeigen', 'Show completed')}</label>
         ${done ? `<button class="btn btn-sm btn-ghost" data-action="todo-clear">${icon('trash')}${L('Erledigte löschen', 'Delete completed')}</button>` : ''}
       </div>`;
}

/* ================================================================ Toasts */
function toast(msg, opts = {}) {
  const el = document.createElement('div');
  el.className = opts.sticky ? 'toast sticky' : 'toast';
  el.innerHTML = `<span>${esc(msg)}</span>${opts.label ? `<button>${esc(opts.label)}</button>` : ''}${opts.sticky ? `<button class="toast-x" title="${L('Schließen', 'Close')}" aria-label="${L('Schließen', 'Close')}">${icon('x')}</button>` : ''}`;
  const close = () => el.remove();
  if (opts.label) el.querySelector('button').onclick = () => { close(); opts.fn(); };
  $('#toasts').append(el);
  if (opts.sticky) $('.toast-x', el).onclick = () => { close(); opts.onClose?.(); };   // bleibt stehen, bis man sich entscheidet
  else setTimeout(close, opts.ms || (opts.label ? 12000 : 2600));
  return el;
}

/** Nimmt nur zurück, was sich zwischen before und after geändert hat – was danach noch geändert wurde (cur), bleibt.
    Listen mit eindeutigen IDs und Objekte werden einzeln verglichen, alles andere kommt als Ganzes zurück. */
function revert(before, after, cur) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (same(before, after)) return cur;
  if (same(cur, after)) return before;
  const all = [before, after, cur];
  if (all.every((l) => Array.isArray(l) && l.every((x) => x?.id) && new Set(l.map((x) => x.id)).size === l.length)) {
    const [b, a, c] = all.map((l) => new Map(l.map((x) => [x.id, x])));
    const left = cur.filter((x) => b.has(x.id) || !a.has(x.id)).map((x) => (b.has(x.id) && a.has(x.id) ? revert(b.get(x.id), a.get(x.id), x) : x));
    const back = before.filter((x) => !a.has(x.id) && !c.has(x.id));
    for (const x of back) {   // wieder an die alte Stelle: hinter den nächsten Vorgänger, den es noch gibt
      let i = before.indexOf(x), at = -1;
      while (i-- > 0 && at < 0) at = left.findIndex((y) => y.id === before[i].id);
      left.splice(at + 1, 0, x);
    }
    return left;
  }
  if (all.every((o) => o && typeof o === 'object' && !Array.isArray(o))) {
    const out = { ...cur };
    for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const v = revert(before[k], after[k], cur[k]);
      if (v === undefined) delete out[k]; else out[k] = v;
    }
    return out;
  }
  return before;
}

function undoable(msg, apply) {
  const before = clone(D);
  apply();
  const undo = undoTo(before);
  render(); persist();
  toast(msg, undo);
}
/** Knopf „Rückgängig“ für toast(): nimmt die Änderungen seit before zurück (aufrufen, wenn die Änderung fertig ist) */
function undoTo(before) {
  const after = clone(D);
  return { label: L('Rückgängig', 'Undo'), fn: () => { D = revert(before, after, D); render(); persist(); } };
}

/* ================================================================ Dialoge */
/** dirty: () => true, wenn es ungespeicherte Eingaben gibt → X, Esc, Abbrechen, Tipp daneben und „Zurück“ fragen erst nach */
function openModal(html, { small = false, onKey, dirty } = {}) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-backdrop"><div class="modal ${small ? 'small' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  const backdrop = root.firstElementChild;
  backdrop.addEventListener('mousedown', (ev) => { if (ev.target === backdrop) leaveModal(); });
  root._onKey = onKey; root._dirty = dirty;
  return backdrop.firstElementChild;
}
function closeModal() { const r = $('#modal-root'); r.innerHTML = ''; r._onKey = null; r._dirty = null; r.onclick = null; }
const modalDirty = () => !!$('#modal-root')._dirty?.();
/** Eingaben eines Dialogs als Text – zum Vergleich mit dem Stand beim Öffnen */
const formState = (m) => JSON.stringify($$('input:not([type=file]), textarea, select', m).map((f) => (f.type === 'checkbox' ? f.checked : f.value)));
/** Dialog verlassen, ohne zu speichern: bei geänderten Eingaben erst nachfragen (liegt über dem Dialog, der bleibt erhalten) */
function leaveModal() {
  const root = $('#modal-root');
  if ($('.modal-ask', root)) return;
  if (!modalDirty()) { closeModal(); return; }
  const back = document.activeElement;
  root.insertAdjacentHTML('beforeend', `<div class="modal-backdrop modal-ask"><div class="modal small" role="alertdialog" aria-modal="true" aria-labelledby="ask-t" aria-describedby="ask-d">
    <div class="modal-head"><h2 id="ask-t">${L('Änderungen verwerfen?', 'Discard changes?')}</h2></div>
    <div class="modal-body"><p id="ask-d">${L('Deine Eingaben sind noch nicht gespeichert.', 'Your changes have not been saved yet.')}</p></div>
    <div class="modal-foot"><button class="btn btn-danger" data-ask="drop">${L('Verwerfen', 'Discard')}</button><span class="spacer"></span><button class="btn btn-primary" data-ask="stay">${L('Weiter bearbeiten', 'Keep editing')}</button></div></div></div>`);
  const ask = root.lastElementChild;
  ask.onclick = (ev) => {
    const b = ev.target.closest('[data-ask]');
    if (!b) return;
    if (b.dataset.ask === 'drop') { closeModal(); return; }
    ask.remove(); autoFocus(back);
  };
  $('[data-ask="stay"]', ask).focus();
}
/** Rückfrage vor folgenreichen Aktionen (z. B. Baum zurücksetzen). Enter = ja, Esc/X/Abbrechen = nein. */
function askConfirm({ title, text = '', ok = L('Ja', 'Yes'), danger = true }, onOk) {
  const m = openModal(`${modalHead(esc(title))}<div class="modal-body">${text ? `<p>${esc(text)}</p>` : ''}</div>
    <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
    <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="cf-ok">${esc(ok)}</button></div>`,
  { small: true, onKey: (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } } });
  const go = () => { closeModal(); onOk(); };
  $('#cf-ok', m).onclick = go;
  $('#cf-ok', m).focus();
}
const modalHead = (title) => `<div class="modal-head"><h2>${title}</h2><button class="icon-btn" data-action="close-modal" title="${L('Schließen', 'Close')}">${icon('x')}</button></div>`;

async function autoLabel(url) {
  const info = linkInfo(url);
  if (info.kind === 'youtube') {
    try {
      const r = await fetch('api/oembed?url=' + encodeURIComponent(url));
      const j = await r.json();
      if (j.title) return j.title;
    } catch { /* offline */ }
    return 'YouTube-Video';
  }
  if (info.kind === 'trade') return L('Trade-Suche', 'Trade search');
  if (info.kind === 'github') return info.repo.split('/')[1] || 'GitHub';
  return info.domain || url;
}

function linkEditRow(l = { label: '', url: '' }) {
  const info = l.url ? linkInfo(l.url) : { kind: 'web', color: '#7f838c' };
  return `<div class="link-edit">
    <span class="link-kind" style="--k:${info.color}">${l.url ? kindIcon(info) : icon('link')}</span>
    <input class="lbl" placeholder="${L('Bezeichnung', 'Label')}" value="${esc(l.label)}">
    <input class="url-in" placeholder="https://…" value="${esc(l.url)}" spellcheck="false">
    <button type="button" class="icon-btn" data-action="link-remove" title="${L('Link entfernen', 'Remove link')}">${icon('x')}</button>
  </div>`;
}

/** Große Screenshots verkleinern (max. 2560 px) und als WebP speichern; GIFs bleiben unverändert. */
async function prepareImage(file) {
  if (file.type === 'image/gif') return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
    const canvas = new OffscreenCanvas(Math.round(bmp.width * scale), Math.round(bmp.height * scale));
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.9 });
    return blob.size < file.size || scale < 1 ? blob : file;
  } catch { return file; }
}

async function uploadImage(file) {
  const blob = await prepareImage(file);
  const r = await fetch('api/images', { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || L('Upload fehlgeschlagen', 'Upload failed'));
  return { file: j.file, name: (file.name || 'Bild').replace(/\.[a-z0-9]+$/i, '') };
}

const imageFiles = (list) => [...(list || [])].filter((f) => /^image\/(png|jpeg|webp|gif)$/.test(f.type));

function openEditor(entry, files = []) {
  const isNew = !entry?.id || !entryById(entry.id);
  const e = { title: '', categoryId: view.type === 'cat' ? view.id : D.categories[0]?.id || null, links: [], notes: '', tags: [], pinned: false, images: [], ...clone(entry || {}) };
  const imgs = e.images;          // Bilder dieses Eintrags (werden beim Speichern übernommen)
  const uploads = new Set();      // laufende Uploads
  const tags = allTags();
  const m = openModal(`
    ${modalHead(isNew ? L('Neuer Eintrag', 'New entry') : L('Eintrag bearbeiten', 'Edit entry'))}
    <div class="modal-body">
      <label class="field field-title"><input id="f-title" placeholder="${L('Titel, z. B. „Ritual Farm“', 'Title, e.g. “Ritual farm”')}" value="${esc(e.title)}"></label>
      <div class="row">
        <label class="field"><span>${L('Kategorie', 'Category')}</span>
          <select id="f-cat">${D.categories.map((c) => `<option value="${c.id}" ${c.id === e.categoryId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
            <option value="" ${!e.categoryId ? 'selected' : ''}>${L('Ohne Kategorie', 'No category')}</option></select></label>
        <label class="field"><span>Tags <small>(${L('mit Komma trennen', 'comma separated')})</small></span>
          <input id="f-tags" value="${esc(e.tags.join(', '))}" placeholder="${L('z. B. ritual, league-start', 'e.g. ritual, league-start')}" list="tag-list">
          <datalist id="tag-list">${tags.map((t) => `<option value="${esc(t)}">`).join('')}</datalist></label>
      </div>
      <div class="field"><span>Links</span>
        <div id="f-links">${(e.links.length ? e.links : [{ label: '', url: '' }]).map(linkEditRow).join('')}</div>
        <div><button type="button" class="btn btn-sm btn-ghost" data-action="link-add">${icon('plus')}${L('Link hinzufügen', 'Add link')}</button></div>
      </div>
      <label class="field"><span>${L('Notizen', 'Notes')}</span>
        <textarea id="f-notes" placeholder="${L('Strategie, Ablauf, Hinweise …', 'Strategy, steps, tips …')}">${esc(e.notes)}</textarea>
        <small>${L('**fett**, Zeilen mit „- “ werden zur Liste, „->“ wird zum Pfeil, Links werden klickbar.', '**bold**, lines starting with “- ” become a list, “->” becomes an arrow, links become clickable.')}</small></label>
      <div class="field"><span>${L('Bilder', 'Images')}</span>
        <div class="img-drop" id="f-images">
          <div class="img-grid" id="f-img-grid"></div>
          <button type="button" class="img-add" data-action="img-pick">${icon('image')}
            <span><b>${L('Bild hinzufügen', 'Add image')}</b><small>${isTouch() ? L('Aus Fotos oder Dateien auswählen', 'Choose from photos or files') : L('Auswählen, hierher ziehen oder mit Strg+V einfügen', 'Pick a file, drop it here or paste with Ctrl+V')}</small></span></button>
          <input type="file" id="f-file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden>
        </div></div>
      <label class="field"><span>${L('Atlas-Baum', 'Atlas tree')} <small>(${L('z. B. für eine Farm-Strategie', 'e.g. for a farming strategy')})</small></span>
        <select id="f-atlas" class="select"><option value="">${L('– keiner –', '– none –')}</option>
          ${(D.atlas || []).map((a) => `<option value="${a.id}" ${a.id === e.atlas ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}
          <option value="__new">${L('+ Neuer Atlas-Plan', '+ New atlas plan')}</option></select></label>
      <label class="toggle"><input type="checkbox" id="f-pin" ${e.pinned ? 'checked' : ''}><span class="knob"></span>${L('Favorit (im Schnellzugriff anzeigen)', 'Favourite (show in Quick access)')}</label>
    </div>
    <div class="modal-foot">
      ${isNew ? '' : `<button class="btn btn-danger btn-sm" data-action="entry-delete">${icon('trash')}${L('Löschen', 'Delete')}</button>`}
      <span class="spacer"></span><span class="hint kbd-hint">${L('Strg+Enter speichert', 'Ctrl+Enter saves')}</span>
      <button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
      <button class="btn btn-primary" data-action="entry-save">${L('Speichern', 'Save')}</button>
    </div>`, { onKey: (ev) => { if (ev.key === 'Enter' && ev.ctrlKey) save(); }, dirty: () => start != null && state() !== start });
  let start = null;   // Stand beim Öffnen
  const state = () => formState(m) + JSON.stringify(imgs);

  const linksBox = $('#f-links', m);
  const refreshKind = (row) => {
    const url = $('.url-in', row).value.trim();
    const kind = $('.link-kind', row);
    if (!url) { kind.style.setProperty('--k', '#7f838c'); kind.innerHTML = icon('link'); return; }
    const info = linkInfo(url);
    kind.style.setProperty('--k', info.color);
    kind.innerHTML = kindIcon(info);
  };
  const fillFrom = async (row) => {
    const url = $('.url-in', row).value.trim();
    const lbl = $('.lbl', row);
    if (!/^https?:\/\//i.test(url) || lbl.value.trim()) return;
    lbl.placeholder = L('Wird erkannt …', 'Detecting …');
    const label = await autoLabel(url);
    lbl.placeholder = L('Bezeichnung', 'Label');
    if (!lbl.value.trim()) lbl.value = label;
    const title = $('#f-title', m);
    if (!title.value.trim() && row === linksBox.firstElementChild) title.value = label;
  };
  linksBox.addEventListener('input', (ev) => { if (ev.target.matches('.url-in')) refreshKind(ev.target.closest('.link-edit')); });
  linksBox.addEventListener('change', (ev) => { if (ev.target.matches('.url-in')) fillFrom(ev.target.closest('.link-edit')); });
  linksBox.addEventListener('paste', (ev) => {
    if (ev.target.matches('.url-in')) setTimeout(() => { refreshKind(ev.target.closest('.link-edit')); fillFrom(ev.target.closest('.link-edit')); });
  });

  m.addEventListener('click', (ev) => {
    const a = ev.target.closest('[data-action]');
    if (!a) return;
    if (a.dataset.action === 'link-add') {
      linksBox.insertAdjacentHTML('beforeend', linkEditRow());
      $('.link-edit:last-child .url-in', linksBox).focus();
    } else if (a.dataset.action === 'link-remove') {
      a.closest('.link-edit').remove();
      if (!linksBox.children.length) linksBox.insertAdjacentHTML('beforeend', linkEditRow());
    } else if (a.dataset.action === 'img-pick') $('#f-file', m).click();
    else if (a.dataset.action === 'img-remove') { imgs.splice(+a.dataset.i, 1); drawImages(); }
    else if (a.dataset.action === 'entry-save') save();
    else if (a.dataset.action === 'entry-delete') {
      closeModal();
      undoable(L(`„${e.title}“ gelöscht`, `“${e.title}” deleted`), () => { D.entries = D.entries.filter((x) => x.id !== e.id); });
    }
  });

  // ---- Bilder
  const grid = $('#f-img-grid', m);
  function drawImages() {
    grid.innerHTML = imgs.map((img, i) => img.pending
      ? '<div class="img-thumb loading"><span class="spinner"></span></div>'
      : `<div class="img-thumb" title="${esc(img.name)}">
        <img ${imgSrc(img.file)} alt="">
        <button type="button" class="img-remove" data-action="img-remove" data-i="${i}" title="${L('Bild entfernen', 'Remove image')}">${icon('x')}</button></div>`).join('');
  }
  function addFiles(list) {
    for (const file of imageFiles(list)) {
      const slot = { pending: true };   // Platzhalter, damit die Reihenfolge erhalten bleibt
      imgs.push(slot);
      const p = uploadImage(file)
        .then((img) => { imgs.splice(imgs.indexOf(slot), 1, img); })
        .catch((err) => { imgs.splice(imgs.indexOf(slot), 1); toast(err.message); })
        .finally(() => { uploads.delete(p); drawImages(); });
      uploads.add(p);
    }
    drawImages();
  }
  $('#f-file', m).addEventListener('change', (ev) => { addFiles(ev.target.files); ev.target.value = ''; });
  m.addEventListener('paste', (ev) => {
    const list = imageFiles(ev.clipboardData?.files);
    if (list.length) { ev.preventDefault(); addFiles(list); }
  });
  const drop = $('#f-images', m);
  m.addEventListener('dragover', (ev) => {
    if (!ev.dataTransfer.types.includes('Files')) return;
    ev.preventDefault(); drop.classList.add('over');
  });
  m.addEventListener('dragleave', (ev) => { if (!m.contains(ev.relatedTarget)) drop.classList.remove('over'); });
  m.addEventListener('drop', (ev) => {
    if (!ev.dataTransfer.files.length) return;
    ev.preventDefault(); ev.stopPropagation(); drop.classList.remove('over');
    addFiles(ev.dataTransfer.files);
  });
  drawImages();
  start = state();
  if (files.length) addFiles(files);

  async function save() {
    if (uploads.size) {
      const btn = $('[data-action="entry-save"]', m);
      btn.disabled = true; btn.textContent = L('Bilder werden hochgeladen …', 'Uploading images …');
      await Promise.allSettled([...uploads]);
    }
    if (!m.isConnected) return;
    const links = $$('.link-edit', linksBox).map((row) => ({ label: $('.lbl', row).value.trim(), url: $('.url-in', row).value.trim() }))
      .filter((l) => l.url)
      .map((l) => ({ ...l, url: /^[a-z]+:\/\//i.test(l.url) ? l.url : 'https://' + l.url }));
    let title = $('#f-title', m).value.trim() || links[0]?.label || '';
    if (!title) {
      const btn = $('[data-action="entry-save"]', m);
      btn.disabled = false; btn.textContent = L('Speichern', 'Save');
      $('#f-title', m).focus(); $('#f-title', m).placeholder = L('Bitte einen Titel eingeben', 'Please enter a title'); return;
    }
    const out = {
      ...e, title, links, images: imgs.filter((i) => !i.pending),
      categoryId: $('#f-cat', m).value || null,
      notes: $('#f-notes', m).value.replace(/\s+$/, ''),
      tags: [...new Set($('#f-tags', m).value.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean))],
      pinned: $('#f-pin', m).checked,
      updated: now(),
    };
    let atlas = $('#f-atlas', m).value, fresh = false;
    if (atlas === '__new') {   // neuer Atlas-Plan, benannt nach dem Eintrag
      const a = { id: uid(), name: title, tv: window.ATLAS?.lineFor(null), nodes: [], updated: now() };
      (D.atlas ||= []).push(a); atlas = a.id; fresh = true;
    }
    if (atlas) out.atlas = atlas; else delete out.atlas;
    if (isNew) { out.id = uid(); out.created = now(); D.entries.push(out); }
    else {
      const cur = entryById(e.id);
      if (cur) { Object.assign(cur, out); if (!atlas) delete cur.atlas; } else D.entries.push(out);   // inzwischen auf einem anderen Gerät gelöscht → wieder anlegen
    }
    closeModal(); render(); persist();
    toast(isNew ? L('Eintrag angelegt', 'Entry created') : L('Änderungen gespeichert', 'Changes saved'));
    if (fresh) openEntryAtlas(entryById(out.id), true);   // gleich zum Skillen öffnen
  }

  if (isNew && entry?.links?.[0]?.url) fillFrom(linksBox.firstElementChild);
  autoFocus($('#f-title', m));
}

function openCategory(cat) {
  const isNew = !cat;
  const c = cat ? clone(cat) : { id: uid(), name: '', color: COLORS[D.categories.length % COLORS.length], view: 'cards' };
  const count = D.entries.filter((e) => e.categoryId === c.id).length;
  const m = openModal(`
    ${modalHead(isNew ? L('Neue Kategorie', 'New category') : L('Kategorie bearbeiten', 'Edit category'))}
    <div class="modal-body">
      <label class="field"><span>Name</span><input id="c-name" value="${esc(c.name)}" placeholder="${L('z. B. Builds, Crafting, Bossing …', 'e.g. Builds, Crafting, Bossing …')}"></label>
      <div class="field"><span>${L('Farbe', 'Colour')}</span><div class="swatches">${COLORS.map((col) =>
        `<button type="button" class="swatch ${col === c.color ? 'on' : ''}" style="--c:${col}" data-color="${col}"></button>`).join('')}</div></div>
      <div class="field"><span>${L('Darstellung', 'Layout')}</span><div><div class="seg" id="c-view">
        <button type="button" class="${c.view !== 'tiles' ? 'on' : ''}" data-v="cards">${icon('cards')}${L('Karten', 'Cards')}</button>
        <button type="button" class="${c.view === 'tiles' ? 'on' : ''}" data-v="tiles">${icon('grid')}${L('Kacheln', 'Tiles')}</button></div></div>
        <small>${L('Kacheln eignen sich für reine Link-Sammlungen, Karten für Strategien mit Notizen.', 'Tiles suit plain link collections, cards suit strategies with notes.')}</small></div>
    </div>
    <div class="modal-foot">
      ${isNew ? '' : `<button class="btn btn-danger btn-sm" data-action="cat-delete">${icon('trash')}${L('Löschen', 'Delete')}</button>`}
      <span class="spacer"></span>
      <button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
      <button class="btn btn-primary" data-action="cat-save">${L('Speichern', 'Save')}</button>
    </div>`, { small: true, onKey: (ev) => { if (ev.key === 'Enter') save(); }, dirty: () => state() !== start });
  const state = () => formState(m) + c.color + c.view, start = state();

  m.addEventListener('click', (ev) => {
    const sw = ev.target.closest('.swatch');
    if (sw) { c.color = sw.dataset.color; $$('.swatch', m).forEach((s) => s.classList.toggle('on', s === sw)); }
    const v = ev.target.closest('#c-view button');
    if (v) { c.view = v.dataset.v; $$('#c-view button', m).forEach((b) => b.classList.toggle('on', b === v)); }
    const a = ev.target.closest('[data-action]');
    if (a?.dataset.action === 'cat-save') save();
    if (a?.dataset.action === 'cat-delete') {
      closeModal();
      undoable(L(`Kategorie „${c.name}“ gelöscht${count ? ` – ${count} Einträge sind jetzt ohne Kategorie` : ''}`, `Category “${c.name}” deleted${count ? ` – ${count} entries now have no category` : ''}`), () => {
        D.categories = D.categories.filter((x) => x.id !== c.id);
        D.entries.forEach((e) => { if (e.categoryId === c.id) e.categoryId = null; });
        if (view.type === 'cat' && view.id === c.id) view = { type: 'all' };
      });
    }
  });
  function save() {
    c.name = $('#c-name', m).value.trim();
    if (!c.name) { $('#c-name', m).focus(); return; }
    if (isNew) D.categories.push(c); else Object.assign(catById(c.id), c);
    closeModal();
    if (isNew) setView({ type: 'cat', id: c.id }); else render();
    persist();
  }
  autoFocus($('#c-name', m));
}

/** Optionen der Liga-Auswahl: aktuelle Ligen, frühere, die gespeicherte (falls nicht dabei), „Andere …“ */
function leagueOptions(cur, j) {
  const opt = (name) => `<option value="${esc(name)}" ${name === cur ? 'selected' : ''}>${esc(name)}</option>`;
  const now = (j?.leagues || []).map((l) => l.name), old = (j?.old || []).map((l) => l.name).filter((n) => !now.includes(n));
  const known = [...now, ...old];
  const auto = autoLeague();
  return `<option value="" ${!cur ? 'selected' : ''}>${L('Automatisch', 'Automatic')}${auto ? ` (${esc(auto)})` : ''}</option>
    ${cur && !known.includes(cur) ? opt(cur) : ''}
    ${now.length ? `<optgroup label="${L('Aktuelle Ligen', 'Current leagues')}">${now.map(opt).join('')}</optgroup>` : ''}
    ${old.length ? `<optgroup label="${L('Frühere Ligen', 'Previous leagues')}">${old.map(opt).join('')}</optgroup>` : ''}
    ${!j ? `<option disabled>${L('Lade Ligen …', 'Loading leagues …')}</option>` : ''}
    <option value="__other">${L('Andere …', 'Other …')}</option>`;
}

// Bereiche der Einstellungen: am PC links als Menü, unter 760 px einfach untereinander
const SETTINGS_TABS = [
  ['general', 'settings', () => L('Allgemein', 'General')],
  ['account', 'user', () => L('Konto & Sync', 'Account & sync')],
  ['log', 'activity', () => L('Spielprotokoll', 'Game log')],
  ['data', 'download', () => L('Daten & Sicherung', 'Data & backup')],
  ['about', 'note', () => L('Über & Updates', 'About & updates')],
];

function openSettings(tab = 'general') {
  const s = D.settings;
  const secs = SETTINGS_SECTIONS.filter((x) => !(window.STATIC && x.pc));
  const extra = (t) => secs.filter((x) => (x.tab || 'general') === t).map((x) => x.html(s)).join('');
  const tabs = SETTINGS_TABS.filter(([t]) => ['general', 'data', 'about'].includes(t) || secs.some((x) => x.tab === t));
  if (!tabs.some(([t]) => t === tab)) tab = 'general';
  const sec = (t, html) => (tabs.some(([k]) => k === t) ? `<section class="set-sec ${t === tab ? 'on' : ''}" data-sec="${t}">${html}</section>` : '');
  const m = openModal(`
    ${modalHead(L('Einstellungen', 'Settings'))}
    <div class="set-main">
    <nav class="set-nav" aria-label="${L('Bereiche', 'Sections')}">${tabs.map(([t, ic, name]) => `<button type="button" class="${t === tab ? 'on' : ''}" aria-pressed="${t === tab}" data-action="settings-tab" data-tab="${t}">${icon(ic)}<span>${name()}</span></button>`).join('')}</nav>
    <div class="modal-body set-body">
      ${sec('general', `
      <label class="field"><span>${L('Sprache · Language', 'Language · Sprache')}</span>
        <select class="select" id="s-lang"><option value="en" ${s.lang !== 'de' ? 'selected' : ''}>English</option><option value="de" ${s.lang === 'de' ? 'selected' : ''}>Deutsch</option></select></label>
      <label class="field"><span>${L('Aktuelle Liga', 'Current league')}</span>
        <select class="select" id="s-league-sel">${leagueOptions(s.league, null)}</select>
        <input id="s-league" value="${esc(s.league)}" placeholder="${L('Name der Liga, wie auf der Trade-Seite', 'League name as on the trade site')}" hidden>
        <small id="s-league-hint">${L('„Automatisch“ nimmt immer die laufende Liga. Liste von poe.ninja, aktuelle Ligen zuerst. Fehlt eine neue Liga noch, „Andere …“ wählen und den Namen eintippen.', '“Automatic” always uses the running league. List from poe.ninja, current leagues first. If a new league is still missing, choose “Other …” and type its name.')}</small></label>
      <label class="toggle"><input type="checkbox" id="s-rewrite" ${s.rewriteTrade ? 'checked' : ''}><span class="knob"></span>
        ${L('Gespeicherte Trade-Suchen automatisch in der aktuellen Liga öffnen', 'Open saved trade searches in the current league')}</label>
      ${extra('general')}`)}
      ${sec('account', extra('account'))}
      ${sec('log', extra('log'))}
      ${sec('data', `
      <div class="field"><span>${L('Datensicherung', 'Backup')}</span>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-sm" data-action="export">${icon('download')}${L('Exportieren (JSON)', 'Export (JSON)')}</button>
          <button class="btn btn-sm" data-action="import">${icon('upload')}${L('Importieren …', 'Import …')}</button>
          <input type="file" id="s-file" accept=".json,application/json" hidden>
        </div>
        ${window.STATIC ? `<small>${L('Deine Daten liegen in deinem Konto. Der Export speichert sie zusätzlich als Datei (ohne Bilder).', 'Your data is stored in your account. Export saves an extra copy as a file (without images).')}</small>`
    : `<small>${L('Deine Daten liegen in dieser Datei, mit Konto zusätzlich im Konto. Pro Tag wird automatisch eine Sicherung in <code>data/backups</code> abgelegt. Bilder liegen in <code>data/images</code> und sind nicht im Export enthalten.', 'Your data lives in this file, and also in your account if you are signed in. A backup is saved to <code>data/backups</code> once a day. Images live in <code>data/images</code> and are not part of the export.')}</small>
        <div class="path">${esc(dataFile)}</div>`}</div>
      ${extra('data')}`)}
      ${sec('about', `${extra('about')}
      <div class="field"><span>${L('Über', 'About')}</span>
        <small>${L('PoE2 Companion ist ein privates Fan-Tool. Es steht in keiner Verbindung zu Grinding Gear Games und wird von Grinding Gear Games weder unterstützt noch genehmigt. Path of Exile und alle Spielinhalte gehören Grinding Gear Games.',
          'PoE2 Companion is a private fan tool. This product isn’t affiliated with or endorsed by Grinding Gear Games in any way. Path of Exile and all game content belong to Grinding Gear Games.')}</small></div>`)}
    </div></div>
    <div class="modal-foot"><span class="spacer"></span>
      <button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
      <button class="btn btn-primary" data-action="settings-save">${L('Speichern', 'Save')}</button></div>`);
  m.classList.add('settings');
  m.addEventListener('click', (ev) => {
    const a = ev.target.closest('[data-action]');
    if (!a) return;
    if (a.dataset.action === 'settings-tab') {
      $$('.set-nav button', m).forEach((b) => { const on = b === a; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      $$('.set-sec', m).forEach((x) => x.classList.toggle('on', x.dataset.sec === a.dataset.tab));
      $('.set-body', m).scrollTop = 0;
    } else if (a.dataset.action === 'settings-save') {
      if (s.lang !== $('#s-lang', m).value) { mountedPage?.unmount?.(); mountedPage = null; }
      s.lang = $('#s-lang', m).value;
      s.league = $('#s-league-sel', m).value === '__other' ? $('#s-league', m).value.trim() : $('#s-league-sel', m).value;
      s.rewriteTrade = $('#s-rewrite', m).checked;
      secs.forEach((x) => x.save(m, s));
      closeModal(); render(); persist(); toast(L('Einstellungen gespeichert', 'Settings saved'));
    } else if (a.dataset.action === 'export') {
      const blob = new Blob([JSON.stringify(D, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `poe2-companion-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } else if (a.dataset.action === 'import') $('#s-file', m).click();
  });
  // Liga: Auswahl aus poe.ninja, „Andere …“ = freies Feld
  const lsel = $('#s-league-sel', m), lin = $('#s-league', m);
  const otherShown = () => { lin.hidden = lsel.value !== '__other'; if (!lin.hidden) lin.focus(); };
  lsel.addEventListener('change', otherShown);
  fetch('api/market/leagues?all=1').then((r) => r.ok ? r.json() : null).then((j) => {
    if (!j || !lsel.isConnected) return;
    const keep = lsel.value === '__other' ? '__other' : null;
    lsel.innerHTML = leagueOptions(s.league, j);
    if (keep) lsel.value = keep;
    otherShown();
  }).catch(() => {});
  $('#s-file', m).addEventListener('change', async (ev) => {
    const file = ev.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!Array.isArray(data.entries)) throw new Error();
      closeModal();
      undoable(L(`Import abgeschlossen: ${data.entries.length} Einträge`, `Import complete: ${data.entries.length} entries`), () => { D = normalize(data); });
    } catch { toast(L('Die Datei ist kein gültiger Companion-Export.', 'That file is not a valid companion export.')); }
  });
}

/* ================================================================ Aktionen */
function openUrl(url) { openExternal(effectiveUrl(url)); }

/** Externe Links im Standardbrowser des PCs öffnen (das App-Fenster ist Edge im App-Modus); sonst wie gewohnt */
/* Fenstergröße merken: der Server öffnet das App-Fenster beim nächsten Start wieder so (maximiert / Vollbild / Größe + Position) */
(() => {
  if (new URLSearchParams(location.search).has('win')) sessionStorage.setItem('poe2c.win', '1');
  if (!sessionStorage.getItem('poe2c.win') || window.STATIC) return;   // normaler Browser-Tab: nichts merken
  let t = null, last = '';
  const send = () => {
    const full = window.innerHeight >= screen.height - 1 && window.innerWidth >= screen.width - 1;
    const max = !full && window.outerWidth >= screen.availWidth - 2 && window.outerHeight >= screen.availHeight - 2;
    const d = { mode: full ? 'full' : max ? 'max' : 'normal', w: window.outerWidth, h: window.outerHeight, x: window.screenX, y: window.screenY };
    const key = JSON.stringify(d);
    // Minimiert meldet Windows -32000 und 160 × 28 – so gemerkt, läge das Fenster beim nächsten Start neben dem Bildschirm
    if (key === last || document.hidden || d.x <= -20000 || d.y <= -20000 || d.w < 300 || d.h < 200) return;
    last = key;
    fetch('api/window', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: key }).catch(() => {});
  };
  const later = () => { clearTimeout(t); t = setTimeout(send, 800); };
  window.addEventListener('resize', later);
  setInterval(send, 15000);   // Verschieben löst kein Ereignis aus
  later();
})();

/* Bäume am Finger: Antippen skillt nie blind, sondern öffnet unten ein Info-Feld (Name, Werte, Kosten, Knopf).
   Mit der Maus bleibt es beim Tooltip und beim direkten Klick. */
let lastPointer = 'mouse';
document.addEventListener('pointerdown', (ev) => { lastPointer = ev.pointerType || 'mouse'; }, true);
const byTouch = () => lastPointer === 'touch';
const TAP_SLOP = (ev) => (ev.pointerType === 'touch' ? 12 : 4);   // so weit darf sich der Zeiger beim Tippen bewegen
/** Info-Feld in der Baumfläche zeigen (html = null → schließen); prefix = Aktionen tree-… bzw. atlas-… */
function infoSheet(wrap, prefix, html, btn = '') {
  let el = wrap?.querySelector('.tree-info');
  if (!html) { el?.remove(); return null; }
  if (!el) { el = document.createElement('div'); el.className = 'tree-info'; el.setAttribute('role', 'region'); el.setAttribute('aria-live', 'polite'); wrap.append(el); }
  el.innerHTML = `<button class="icon-btn tree-info-x" data-action="${prefix}-info-x" title="${L('Schließen', 'Close')}" aria-label="${L('Schließen', 'Close')}">${icon('x')}</button>
    <div class="tree-info-body">${html}</div>${btn ? `<div class="tree-info-foot">${btn}</div>` : ''}`;
  return el;
}
/** Nach dem Antippen: Info-Feld samt Knopf ins Bild holen, wenn der Baum unten aus dem Fenster ragt */
const showSheet = (el) => el.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
/** Ansicht, in der der Knoten nicht unter dem Info-Feld liegt (null = schon gut zu sehen, außer force) */
function clearOfSheet(canvas, v, n, sheet, s = v.s, force = false) {
  const w = canvas.clientWidth, h = canvas.clientHeight, side = sheet.offsetWidth < w * 0.7;   // breites Fenster: Feld steht rechts
  const fw = side ? w - sheet.offsetWidth - 16 : w, fh = side ? h : h - sheet.offsetHeight - 16;
  const x = (n.x - v.cx) * v.s + w / 2, y = (n.y - v.cy) * v.s + h / 2;
  if (!force && x > 24 && x < fw - 24 && y > 24 && y < fh - 24) return null;
  return { cx: n.x - (fw - w) / 2 / s, cy: n.y - (fh - h) / 2 / s, s };
}
/** Baum im Build am Handy auf den ganzen Bildschirm (Knopf in der Leiste, Esc beendet) */
const treeIsFull = () => !!$('.bp-embed.is-full');
const fullBtn = () => `<button class="icon-btn tree-fullbtn" data-action="tree-full" title="${treeIsFull() ? L('Vollbild beenden', 'Exit full screen') : L('Vollbild', 'Full screen')}" aria-label="${treeIsFull() ? L('Vollbild beenden', 'Exit full screen') : L('Vollbild', 'Full screen')}">${icon(treeIsFull() ? 'shrink' : 'expand')}</button>`;

/** Zwei-Finger-Zoom auf einer Baum-Zeichenfläche (Passiv/Atlas). Solange zwei Finger liegen, bekommen die normalen
    Zeiger-Ereignisse nichts mit (kein Verschieben/Skillen); reset() bricht ein angefangenes Ziehen ab. */
function pinchZoom(canvas, zoomAt, reset) {
  const pts = new Map(), cap = { capture: true };
  let last = 0, pinched = false;
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType !== 'touch') return;
    pts.set(ev.pointerId, ev);
    if (pts.size >= 2) { pinched = true; last = 0; reset(); ev.stopImmediatePropagation(); }
  }, cap);
  canvas.addEventListener('pointermove', (ev) => {
    if (!pts.has(ev.pointerId)) return;
    pts.set(ev.pointerId, ev);
    if (pts.size < 2) { if (pinched) ev.stopImmediatePropagation(); return; }
    ev.stopImmediatePropagation();
    const [a, b] = [...pts.values()], r = canvas.getBoundingClientRect();
    const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (last && d) zoomAt(d / last, (a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top);
    last = d;
  }, cap);
  const end = (ev) => {
    if (!pts.delete(ev.pointerId)) return;
    if (pinched) ev.stopImmediatePropagation();
    if (!pts.size) pinched = false;
    last = 0;
  };
  canvas.addEventListener('pointerup', end, cap);
  canvas.addEventListener('pointercancel', end, cap);
}

/** Adresse aus Textfeldern/Importen: nur http(s), „mobalytics.gg/…“ bekommt https:// davor; alles andere (z. B. javascript:) → '' */
const webLink = (s) => {
  s = String(s || '').trim();
  return /^https?:\/\//i.test(s) ? s : /^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(s) ? 'https://' + s : '';
};
async function openExternal(url) {
  if (window.STATIC) { window.open(url, '_blank', 'noopener'); return; }
  try {
    const r = await fetch('api/open', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
    if (r.ok) return;
  } catch { /* Server nicht erreichbar */ }
  window.open(url, '_blank', 'noopener');
}
// alle http(s)-Links in der App (Notizen, Guides, Build-Links …) – auch mit mittlerer Maustaste
for (const type of ['click', 'auxclick']) {
  document.addEventListener(type, (ev) => {
    const a = ev.target.closest?.('a[href]');
    if (!a || (type === 'auxclick' && ev.button !== 1) || !/^https?:\/\//i.test(a.getAttribute('href') || '')) return;
    ev.preventDefault();
    openExternal(effectiveUrl(a.href));
  });
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast(L('Link kopiert', 'Link copied')); }
  catch { toast(L('Kopieren nicht möglich', 'Copying failed')); }
}

function addTodo(text) {
  text = text.trim();
  if (!text) return;
  D.todos.push({ id: uid(), text, done: false, created: now() });
  render(); persist();
  const input = $('[data-form="todo"] input');
  if (input) input.focus();
}

/** Wischleisten (Reiter/Kategorien am Handy): den gewählten Knopf ins Bild holen */
function showTab(bar) {
  const on = bar?.querySelector('.on');
  if (on && bar.scrollWidth > bar.clientWidth) bar.scrollLeft += on.getBoundingClientRect().left - bar.getBoundingClientRect().left - 60;
}

/** Seitenleiste liegt über dem Inhalt: schmales Fenster oder Handy im Querformat (gleiche Bedingung in style.css) */
const SIDE_OVER = matchMedia('(max-width: 900px), (max-height: 480px) and (pointer: coarse)');
/** Ausklappbares Menü (schmale Fenster/Handy). Offen liegt #side-scrim über der ganzen App: ein Tipp daneben schließt nur das Menü. */
function sideOpen(on) {
  $('#sidebar').classList.toggle('open', on);
  $('.menu-btn').setAttribute('aria-expanded', on);
  $('.main').inert = on && SIDE_OVER.matches;   // dahinter auch für Tastatur/VoiceOver gesperrt
}
addEventListener('resize', () => { if (!SIDE_OVER.matches && $('.main').inert) sideOpen(false); });
{ // nach links wischen schließt ebenfalls
  let x0 = null, y0 = 0;
  for (const id of ['#sidebar', '#side-scrim']) {
    $(id).addEventListener('touchstart', (ev) => { x0 = ev.touches.length === 1 ? ev.touches[0].clientX : null; y0 = ev.touches[0].clientY; }, { passive: true });
    $(id).addEventListener('touchend', (ev) => { const t = ev.changedTouches[0]; if (x0 != null && x0 - t.clientX > 50 && Math.abs(t.clientY - y0) < 50 && !quickDrag && Date.now() - quickEnd > 300) sideOpen(false); x0 = null; });
  }
}

const ACTIONS = {
  'nav-back': () => navGo(-1),
  'nav-fwd': () => navGo(1),
  nav: (a) => { query = ''; $('#search').value = ''; setView(a.dataset.id ? { type: a.dataset.type, id: a.dataset.id } : { type: a.dataset.type }); },
  'new-entry': () => openEditor(),
  edit: (a) => openEditor(entryById(a.dataset.id)),
  'entry-atlas': (a) => openEntryAtlas(entryById(a.dataset.id)),
  'entry-atlas-close': () => closeEntryAtlas(),
  'entry-atlas-unlink': (a) => {
    const e = entryById(a.dataset.entry);
    if (!e) return;
    closeEntryAtlas();
    undoable(L('Atlas-Baum vom Eintrag gelöst – der Plan bleibt im Atlas-Baum.', 'Atlas tree unlinked – the plan stays in the atlas tree.'), () => { delete entryById(e.id).atlas; });
  },
  open: (a) => openUrl(a.dataset.url),
  copy: (a) => copy(effectiveUrl(a.dataset.url)),
  pin: (a) => { const e = entryById(a.dataset.id); e.pinned = !e.pinned; render(); persist(); },
  tag: (a) => {
    const t = a.dataset.tag;
    if (!['all', 'pinned', 'cat'].includes(view.type)) { query = ''; $('#search').value = ''; setView({ type: 'all' }); }
    tagFilter = tagFilter.includes(t) ? tagFilter.filter((x) => x !== t) : [...tagFilter, t];
    render();
  },
  'clear-tag': () => { tagFilter = []; render(); },
  'tags-more': () => { tagsOpen = !tagsOpen; render(); },
  'goto-cat': (a) => gotoCategory(a.dataset.id),
  sort: (a) => { D.settings.sort = a.dataset.sort; render(); persist(); },
  'cat-view': (a) => { catById(view.id).view = a.dataset.v; render(); persist(); },
  'new-cat': () => openCategory(),
  'edit-cat': (a) => openCategory(catById(a.dataset.id)),
  settings: (a) => openSettings(a?.dataset?.tab),
  'close-modal': () => leaveModal(),
  'net-info': () => { if (window.STATIC && !CLOUD.user) { location.reload(); return; } netEl?.remove(); netEl = toast(netText(), { ms: 6000 }); syncCheck(); },   // abgemeldet → Anmeldebildschirm
  lightbox: (a) => openLightbox(entryById(a.dataset.id), +a.dataset.i || 0),
  'toggle-sidebar': () => sideOpen(!$('#sidebar').classList.contains('open')),
  'todo-toggle': (a) => { const t = D.todos.find((x) => x.id === a.dataset.id); t.done = !t.done; t.doneAt = t.done ? now() : null; render(); persist(); },
  'todo-del': (a) => undoable(L('Aufgabe gelöscht', 'Task deleted'), () => { D.todos = D.todos.filter((t) => t.id !== a.dataset.id); }),
  'todo-clear': () => undoable(L('Erledigte Aufgaben gelöscht', 'Completed tasks deleted'), () => { D.todos = D.todos.filter((t) => !t.done); }),
  'toggle-done': (a) => { D.settings.showDone = a.checked; render(); persist(); },
  'tree-full': () => { $('.bp-embed')?.classList.toggle('is-full'); $$('.tree-fullbtn').forEach((b) => { b.outerHTML = fullBtn(); }); },
  retry: () => (window.STATIC ? syncCheck() : wake()),
};

document.addEventListener('click', (ev) => {
  const a = ev.target.closest('[data-action]');
  if (!a || !ACTIONS[a.dataset.action]) return;
  if (a.tagName === 'A') ev.preventDefault();
  ev.stopPropagation();
  ACTIONS[a.dataset.action](a, ev);
});
// Mittelklick auf Links/Kacheln öffnet ebenfalls
document.addEventListener('auxclick', (ev) => {
  const a = ev.target.closest('[data-action="open"]');
  if (a && ev.button === 1) { ev.preventDefault(); openUrl(a.dataset.url); }
});

document.addEventListener('submit', (ev) => {
  const f = ev.target.closest('[data-form="todo"]');
  if (!f) return;
  ev.preventDefault();
  addTodo(f.elements.text.value);
});

// Aufgaben direkt im Text bearbeiten
document.addEventListener('keydown', (ev) => {
  if (ev.target.matches('[data-todo-text]') && ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); }
  if (ev.target.matches('[data-todo-text]') && ev.key === 'Escape') { ev.target.textContent = D.todos.find((t) => t.id === ev.target.dataset.todoText)?.text; ev.target.blur(); }
}, true);
document.addEventListener('focusout', (ev) => {
  if (!ev.target.matches?.('[data-todo-text]')) return;
  const t = D.todos.find((x) => x.id === ev.target.dataset.todoText);
  const text = ev.target.textContent.trim();
  if (!t || text === t.text) return;
  if (!text) { ev.target.textContent = t.text; return; }
  t.text = text; persist();
});

/* Kacheln/Karten packen und verschieben: Kinder von [data-drag="<art>"], gespeichert über DRAG_SAVE[<art>](ids).
   data-group am Kind: nur innerhalb der gleichen Gruppe verschiebbar (Builds: Favoriten bleiben oben). Maus: ziehen; Finger: kurz gedrückt halten, dann ziehen
   (sonst würde Scrollen Kacheln verschieben); Aufgaben am Griff, auch mit dem Finger sofort. Die gezogene Kachel bleibt im DOM stehen, nur die anderen
   werden umgehängt – sonst verliert das iPhone die Berührung. */
let quickEnd = 0;
const DRAG_SAVE = {
  quick: (ids) => { D.settings.quick = ids; },
  cats: (ids) => { const at = (c) => { const i = ids.indexOf(c.id); return i < 0 ? ids.length : i; }; D.categories = [...D.categories].sort((a, b) => at(a) - at(b)); },
  todos: (ids) => {   // die Liste zeigt evtl. nur einen Teil (offene, die ersten 8): nur deren Plätze neu belegen
    const by = new Map(D.todos.map((t) => [t.id, t])), show = new Set(ids), next = ids.map((id) => by.get(id)).filter(Boolean);
    D.todos = D.todos.map((t) => (show.has(t.id) ? next.shift() : t));
  },
};
function quickStart(d) {
  clearTimeout(d.timer);
  d.on = true; quickDrag = d;
  d.order = [...d.grid.children];
  d.list = d.order.every((t) => t.offsetLeft === d.order[0].offsetLeft);   // untereinander → nur senkrecht ziehen
  d.tile.classList.add('dragging'); document.body.classList.add('tile-drag');
  getSelection()?.removeAllRanges();
  quickMove(d);
  const box = d.grid.closest('.side-scroll') || $('#content');   // am Rand weiterscrollen
  const tick = () => {
    if (quickDrag !== d) return;
    const r = box.getBoundingClientRect(), zone = 56;
    const v = d.y < r.top + zone ? d.y - r.top - zone : d.y > r.bottom - zone ? d.y - r.bottom + zone : 0;
    if (v) { const top = box.scrollTop; box.scrollTop += Math.max(-14, Math.min(14, v / 4)); if (box.scrollTop !== top) quickMove(d); }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function quickMove(d) {
  const { grid, tile } = d, g = grid.getBoundingClientRect(), x = d.x - g.left, y = d.y - g.top;
  const all = [...grid.children], from = all.indexOf(tile), last = all[all.length - 1];
  let to = d.list ? listTarget(all, from, y) : all.findIndex((t) => x >= t.offsetLeft && x <= t.offsetLeft + t.offsetWidth && y >= t.offsetTop && y <= t.offsetTop + t.offsetHeight);
  if (!d.list && to < 0 && x <= g.width && y <= g.height && y >= last.offsetTop && x > last.offsetLeft + last.offsetWidth) to = all.length - 1;   // freier Platz hinter der letzten
  if (to >= 0) {
    const same = all.flatMap((t, i) => t.dataset.group === tile.dataset.group ? [i] : []);
    to = Math.max(same[0], Math.min(same[same.length - 1], to));
  }
  if (to >= 0 && to !== from) {
    const old = all.map((t) => [t, t.offsetLeft, t.offsetTop]);
    if (to > from) for (let i = from + 1; i <= to; i++) grid.insertBefore(all[i], tile);
    else for (let i = from - 1; i >= to; i--) tile.after(all[i]);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const [t, l, o] of old) {
        const dx = l - t.offsetLeft, dy = o - t.offsetTop;
        if (t !== tile && (dx || dy)) t.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 170, easing: 'ease-out' });
      }
    }
  }
  tile.style.transform = d.list ? `translateY(${y - d.gy - tile.offsetTop}px)` : `translate(${x - d.gx - tile.offsetLeft}px, ${y - d.gy - tile.offsetTop}px) scale(1.03)`;
}
/** Neuer Platz in einer Liste: erst tauschen, wenn der Zeiger dort läge, wo die Karte danach steht (sonst Flackern bei ungleich hohen Karten) */
function listTarget(all, from, y) {
  const h = all[from].offsetHeight;
  let to = from;
  for (let i = from + 1; i < all.length; i++) { const b = all[i].offsetTop + all[i].offsetHeight; if (y >= Math.max(all[i].offsetTop, b - h)) to = i; }
  for (let i = from - 1; i >= 0; i--) { const t = all[i].offsetTop; if (y <= Math.min(t + all[i].offsetHeight, t + h)) to = i; }
  return to;
}
let quickPress = null;   // gedrückt, aber noch nicht gezogen
function quickStop(save) {
  const d = quickPress;
  if (!d) return;
  clearTimeout(d.timer); quickPress = null;
  if (!d.on) return;
  quickDrag = null; quickEnd = Date.now();
  document.body.classList.remove('tile-drag');
  const ids = [...d.grid.children].map((t) => t.dataset.id);
  if (save && d.grid.isConnected && ids.some((id, i) => id !== d.order[i].dataset.id)) { DRAG_SAVE[d.grid.dataset.drag](ids); d.stale = true; persist(); }
  else if (!save) d.stale = true;
  d.tile.classList.remove('dragging'); d.tile.style.transform = '';
  if (d.stale) render();
}
document.addEventListener('pointerdown', (ev) => {
  const tile = ev.target.closest('[data-drag] > *'), btn = ev.target.closest('button, .tile-edit');
  if (quickPress || !tile || ev.button !== 0 || !ev.isPrimary || (btn && btn !== tile && tile.contains(btn))) return;
  const grip = ev.target.closest('[data-grip]');
  if (tile.matches('.todo') && !grip) return;   // Aufgaben nur am Griff (der Text ist bearbeitbar)
  const r = tile.getBoundingClientRect();
  const d = quickPress = { tile, grid: tile.parentElement, id: ev.pointerId, touch: ev.pointerType !== 'mouse', x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, gx: ev.clientX - r.left, gy: ev.clientY - r.top };
  if (d.touch && grip) quickStart(d);
  else if (d.touch) d.timer = setTimeout(() => { if (quickPress === d && d.grid.isConnected) quickStart(d); }, 350);
});
document.addEventListener('pointermove', (ev) => {
  const d = quickPress;
  if (!d || ev.pointerId !== d.id) return;
  d.x = ev.clientX; d.y = ev.clientY;
  if (d.on) { quickMove(d); return; }
  if (Math.hypot(d.x - d.x0, d.y - d.y0) < (d.touch ? 10 : 6)) return;
  if (d.touch || !d.grid.isConnected) quickStop(false);   // Finger bewegt sich sofort = scrollen
  else quickStart(d);
});
document.addEventListener('pointerup', (ev) => { if (ev.pointerId === quickPress?.id) quickStop(true); });
document.addEventListener('pointercancel', (ev) => { if (ev.pointerId === quickPress?.id) quickStop(false); });
window.addEventListener('blur', () => quickStop(false));
document.addEventListener('touchmove', (ev) => { if (quickDrag) ev.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (ev) => { if (quickPress?.touch) ev.preventDefault(); });
document.addEventListener('dragstart', (ev) => { if (ev.target.closest?.('[data-drag]')) ev.preventDefault(); });
document.addEventListener('keydown', (ev) => { if (quickDrag && ev.key === 'Escape') { ev.stopPropagation(); quickStop(false); } }, true);
// Loslassen nach dem Ziehen soll den Link nicht öffnen
document.addEventListener('click', (ev) => { if (Date.now() - quickEnd < 300 && ev.target.closest('[data-drag]')) { ev.preventDefault(); ev.stopImmediatePropagation(); } }, true);

// Suche
$('#search').addEventListener('input', (ev) => { query = ev.target.value.trim(); render(); });

// Tastenkürzel
document.addEventListener('keydown', (ev) => {
  const typing = ev.target.matches('input, textarea, select, [contenteditable]');
  const modal = $('#modal-root').children.length;
  if (modal) {
    const ask = $('.modal-ask');
    if (ask) { if (ev.key === 'Escape') $('[data-ask="stay"]', ask).click(); return; }
    if (ev.key === 'Escape') leaveModal();
    else $('#modal-root')._onKey?.(ev);
    return;
  }
  if (ev.key === 'Escape' && $('#sidebar').classList.contains('open')) { sideOpen(false); return; }
  if (ev.key === 'Escape' && treeIsFull()) { ACTIONS['tree-full'](); return; }
  if (ev.key === 'Escape' && $('#atlas-overlay')) { closeEntryAtlas(); return; }
  if ((ev.ctrlKey && ev.key.toLowerCase() === 'k') || (!typing && ev.key === '/')) {
    ev.preventDefault(); $('#search').focus(); $('#search').select();
  } else if (ev.key === 'Escape' && ev.target.id === 'search') {
    ev.target.value = ''; query = ''; ev.target.blur(); render();
  } else if (!typing && !ev.ctrlKey && !ev.altKey && ev.key.toLowerCase() === 'n') {
    ev.preventDefault(); openEditor();
  }
});

// Link oder Bild irgendwo einfügen (Strg+V) → neuer Eintrag damit
document.addEventListener('paste', (ev) => {
  if ($('#modal-root').children.length || ev.target.matches('input, textarea, [contenteditable]')) return;
  const files = imageFiles(ev.clipboardData?.files);
  if (files.length) { ev.preventDefault(); openEditor(null, files); return; }
  const text = (ev.clipboardData?.getData('text') || '').trim();
  if (!/^https?:\/\/\S+$/i.test(text)) return;
  ev.preventDefault();
  openEditor({ links: [{ label: '', url: text }] });
});

// Bilddateien ins Fenster ziehen → neuer Eintrag (verhindert auch, dass der Browser die Datei öffnet)
window.addEventListener('dragover', (ev) => { if (ev.dataTransfer.types.includes('Files')) ev.preventDefault(); });
window.addEventListener('drop', (ev) => {
  if (!ev.dataTransfer.files.length) return;
  ev.preventDefault();
  const files = imageFiles(ev.dataTransfer.files);
  if (files.length && !$('#modal-root').children.length) openEditor(null, files);
});

// Speichern beim Schließen, Abgleich bei Rückkehr ins Fenster
window.addEventListener('pagehide', () => {
  if (!pending) return;
  keptSet(UNSAVED, D);   // große Datenstände nimmt der Browser beim Schließen nicht mehr an → gilt beim nächsten Start
  fetch('api/data', { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: D, base: version }) });
});
window.addEventListener('focus', syncCheck);
window.addEventListener('online', syncCheck);
window.addEventListener('offline', () => { if (window.STATIC) setOnline(false); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncCheck(); });
setInterval(syncCheck, 60_000);
setTimeout(syncCheck, 3000);   // gleich nach dem Start: merkt sich, ob der Server per Knopf neu startbar ist

/* ================================================================ Start */
$$('[data-icon]').forEach((el) => { el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)); });
// Erst starten, wenn auch log.js, market.js, tree.js, build.js, builds.js und atlas.js geladen sind (sie hängen sich in PAGES ein)
document.addEventListener('DOMContentLoaded', () => load().then(() => {
  BACK.init();   // Zurück-Geste (nur Handy-Version)
  render();
  sessionStorage.removeItem('poe2c.navMax');   // alter Verlauf
  navPush();
  loadLeagues().catch(() => {});   // laufende Liga merken (Trade-Links), auch wenn nicht die Übersicht offen ist
}).catch((err) => {
  console.error(err);
  $('#content').innerHTML = `<div class="empty"><strong>${L('Daten konnten nicht geladen werden', 'Could not load data')}</strong>${esc(err.message)}</div>`;
}));
