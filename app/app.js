'use strict';

/* ================================================================ Icons */
const ICONS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  hammer: '<path d="m15 12-8.4 8.4a2 2 0 0 1-2.8-2.8L12.2 9.2"/><path d="M17.6 6.4 20 8.8l-3.6 3.6-6-6L14 3l1.2 1.2"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  cards: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="14" width="18" height="7" rx="2"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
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
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  coins: '<circle cx="9" cy="9" r="6"/><path d="M15.4 9.6a6 6 0 1 1-5.8 5.8"/>',
  tree: '<circle cx="12" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><circle cx="12" cy="13" r="2"/><path d="M12 7v4M10.5 14.5l-4 3M13.5 14.5l4 3"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>',
  target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/>',
  share: '<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 3v13M7 8l5-5 5 5"/>',
  cloud: '<path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4 4 0 0 1-.5 8.5z"/>',
  skull: '<path d="M12 3a8 8 0 0 0-5 14.2V20h10v-2.8A8 8 0 0 0 12 3z"/><circle cx="9" cy="11" r="1.5"/><circle cx="15" cy="11" r="1.5"/><path d="M10 20v-2M14 20v-2"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  chat: '<path d="M4 5h16v11H8l-4 4z"/>',
  dots: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
};
const icon = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;

/* ================================================================ Sprache */
/** Text in der eingestellten Sprache: L('Deutsch', 'English') */
const L = (de, en) => (D?.settings?.lang === 'de' ? de : en);   // Standard Englisch
const LOCALE = () => L('de-DE', 'en-GB');

/* ================================================================ Helfer */
const COLORS = ['#d6a84e', '#e0645f', '#5b8def', '#57c28d', '#a77bf3', '#3cc3c3', '#e88a3c', '#e46fb0'];
const $ = (sel, root = document) => root.querySelector(sel);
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

/** Trade-Links: leere Suche/Tausch in der eingestellten Liga öffnen; gespeicherte Suchen optional auf die Liga umbiegen */
function effectiveUrl(url) {
  const info = linkInfo(url);
  const s = D.settings;
  if (info.kind !== 'trade') return url;
  const u0 = new URL(url), p0 = u0.pathname.split('/').filter(Boolean);
  const league = encodeURIComponent(s.league || info.league || 'Standard');
  if (p0[1] !== 'exchange' && p0.length <= 4 && (!p0[1] || p0[1] === 'search')) return `${u0.origin}/trade2/search/poe2/${league}`;   // ohne Suche im Link: Formular leer, nichts wird sofort gesucht
  if (p0[1] === 'exchange' && p0.length <= 4) return `${u0.origin}/trade2/exchange/poe2/${league}`;
  if (!s.rewriteTrade || !s.league || !info.league || info.league === s.league) return url;
  const u = new URL(url);
  const parts = u.pathname.split('/');
  parts[4] = encodeURIComponent(s.league);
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
  for (const e of d.entries) { e.links ||= []; e.tags ||= []; e.notes ||= ''; e.images ||= []; }
  return d;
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
let saveTimer = null, saving = false, pending = false;

async function load() {
  const r = await fetch('api/data');
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || L('Laden fehlgeschlagen', 'Loading failed'));
  const fresh = j.data == null;
  D = normalize(j.data);
  version = j.version;
  dataFile = j.file;
  if (fresh) persist();
}

function persist() {
  pending = true;
  setSaveState('saving');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 350);
}

async function flush(force = false) {
  if (saving) { saveTimer = setTimeout(flush, 200); return; }
  saving = true; pending = false;
  const mine = clone(D);
  try {
    const r = await fetch('api/data', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: D, base: version, force }),
    });
    if (r.status === 409) {
      await load();
      render();
      setSaveState('ok');
      toast(L('Auf einem anderen Gerät wurde etwas geändert – Daten neu geladen.', 'Something was changed on another device – data reloaded.'), {
        label: L('Meine Version behalten', 'Keep my version'), ms: 12000,
        fn: () => { D = mine; render(); saving = false; flush(true); },
      });
      return;
    }
    const j = await r.json();
    if (!r.ok) throw new Error(j.error);
    version = j.version;
    setSaveState(pending ? 'saving' : 'ok');
    CLOUD.afterSave();
  } catch (err) {
    setSaveState('error', err.message);
  } finally {
    saving = false;
  }
}

function setSaveState(state, msg) {
  const el = $('#save-state');
  if (!el) return;
  el.className = 'save-state ' + state;
  el.textContent = state === 'saving' ? L('Speichert …', 'Saving …') : state === 'error' ? L('Speichern fehlgeschlagen', 'Saving failed') : L('Alles gespeichert', 'All saved');
  el.title = msg || dataFile;
}

async function syncCheck() {
  try {
    const r = await fetch('api/ping', { cache: 'no-store' });
    const j = await r.json();
    $('#offline').hidden = true;
    CLOUD.check();
    if (j.version !== version && !pending && !saving && !$('#modal-root').children.length) {
      await load();
      render();
      toast(L('Daten vom anderen Gerät übernommen.', 'Loaded changes from your other device.'));
    }
  } catch {
    $('#offline').hidden = false;
  }
}

/* ================================================================ Rendering */
function setView(v) {
  view = v;
  tagFilter = []; tagsOpen = false;
  $('#sidebar').classList.remove('open');
  render();
  navPush();
  if (NAV[navArea()]) { delete NAV[navArea()].from; navSave(); navButtons(); }   // normal geöffnet → kein Rücksprung
  $('#content').scrollTop = 0;
  if (v.type === 'todos') $('[data-form="todo"] input')?.focus();
}

/* ================================================================ Verlauf (Zurück/Vorwärts)
   Pro Bereich (Seite aus der Seitenleiste) ein eigener Verlauf: Zurück/Vorwärts bleibt immer im
   aktuellen Bereich und springt nie in einen anderen. Seiten mit Zwischenschritten geben ihren
   Zustand mit: PAGES[typ].navGet() → Zustand, navSet(zustand), navRoot() → Startzustand (falls man
   mitten drin einsteigt); nach jedem Schritt navPush(). Kein Browser-Verlauf mehr, Maustasten 4/5
   und Alt+←/→ laufen über navGo(). Verlauf steht in sessionStorage → übersteht F5, neues Fenster = leer. */
let NAV = (() => { try { return JSON.parse(sessionStorage.getItem('poe2c.nav')) || {}; } catch { return {}; } })();
const navArea = (v = view) => (v.type === 'cat' ? 'cat:' + v.id : v.type);
const navState = () => ({ view, sub: PAGES[view.type]?.navGet?.() ?? null });
const navSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function navSave() {
  sessionStorage.setItem('poe2c.nav', JSON.stringify(NAV));
  history.replaceState({ view }, '');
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
  navSave(); navButtons();
}
/** Sprung in eine Kategorie von einer Karte aus: „Zurück“ führt am Anfang wieder dorthin, woher man kam */
function gotoCategory(id) {
  const from = { view, tags: [...tagFilter] };
  setView({ type: 'cat', id });
  NAV[navArea()].from = from; navSave(); navButtons();
}
function navGo(d) {
  const a = NAV[navArea()];
  if (d < 0 && a?.i <= 0 && a.from) {   // Rücksprung zur Liste, von der aus die Kategorie geöffnet wurde
    const f = a.from; delete a.from;
    closeModal();
    view = f.view; tagFilter = f.tags || []; tagsOpen = false;
    render(); $('#content').scrollTop = 0;
    navSave(); navButtons();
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
  navSave(); navButtons();
}
function navButtons() {
  const a = NAV[navArea()];
  const b = $('[data-action="nav-back"]'), f = $('[data-action="nav-fwd"]');
  if (b) b.disabled = !a || (a.i <= 0 && !a.from);
  if (f) f.disabled = !a || a.i >= a.list.length - 1;
}
// Maustasten 4/5 und Alt+←/→: eigener Verlauf statt Browser-Verlauf
window.addEventListener('mousedown', (ev) => { if (ev.button === 3 || ev.button === 4) ev.preventDefault(); });
window.addEventListener('mouseup', (ev) => { if (ev.button === 3 || ev.button === 4) { ev.preventDefault(); navGo(ev.button === 3 ? -1 : 1); } });
window.addEventListener('keydown', (ev) => {
  if (ev.altKey && !ev.ctrlKey && !ev.shiftKey && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) { ev.preventDefault(); navGo(ev.key === 'ArrowLeft' ? -1 : 1); }
});

function render() {
  if (view.type === 'cat' && !catById(view.id)) view = { type: 'home' };
  renderShell();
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
  $('#offline strong').textContent = window.STATIC ? L('Keine Verbindung', 'No connection') : L('Companion ist nicht mehr erreichbar', 'Companion is no longer reachable');
  $('#offline p').textContent = window.STATIC ? L('Das Konto ist gerade nicht erreichbar. Prüfe die Internetverbindung.', 'Your account cannot be reached right now. Check your internet connection.')
    : L('Der Hintergrund-Server wurde beendet. Starte den Companion über die Verknüpfung neu.', 'The background server has stopped. Restart the companion from its shortcut.');
  $('#offline [data-action="retry"]').textContent = L('Erneut versuchen', 'Try again');
}

function renderSidebar() {
  const openTodos = D.todos.filter((t) => !t.done).length;
  const pinned = D.entries.filter((e) => e.pinned).length;
  const nav = (type, label, ic, count, id) => {
    const active = !query && view.type === type && (id == null || view.id === id);
    return `<button class="nav-item ${active ? 'active' : ''}" data-action="nav" data-type="${type}" ${id ? `data-id="${id}"` : ''}>
      ${icon(ic)}<span>${label}</span>${count != null ? `<span class="count">${count}</span>` : ''}</button>`;
  };
  $('#sidebar').innerHTML = `
    <div class="brand"><img src="icon.svg" alt="">
      <div><div class="brand-name">PoE2 Companion${BRAND_EXTRA.map((f) => f()).join('')}</div>
      <div class="brand-sub">${D.settings.league ? `${L('Liga', 'League')}: <b>${esc(D.settings.league)}</b>` : 'Path of Exile 2'}</div></div>
    </div>
    ${nav('home', L('Übersicht', 'Overview'), 'home')}
    ${nav('all', L('Alle Einträge', 'All entries'), 'grid', D.entries.length)}
    ${nav('pinned', L('Favoriten', 'Favourites'), 'star', pinned)}
    ${nav('todos', L('Aufgaben', 'Tasks'), 'todo', openTodos || '')}
    <div class="nav-label">${L('Werkzeuge', 'Tools')}</div>
    ${window.STATIC ? '' : nav('log', L('Spielprotokoll', 'Game log'), 'activity', PAGES.log?.badge?.() || '')}
    ${nav('prices', L('Preise', 'Prices'), 'coins')}
    ${nav('builds', 'Builds', 'shield', D.trees.length || '')}
    ${nav('tree', 'Skill Tree', 'tree')}
    ${nav('atlas', L('Atlas-Baum', 'Atlas tree'), 'map')}
    ${nav('craft', 'Crafting', 'hammer')}
    <div class="nav-label">${L('Kategorien', 'Categories')}
      <button class="mini-btn" data-action="new-cat" title="${L('Neue Kategorie', 'New category')}">${icon('plus')}</button></div>
    ${D.categories.map((c) => {
      const active = !query && view.type === 'cat' && view.id === c.id;
      const n = D.entries.filter((e) => e.categoryId === c.id).length;
      return `<button class="nav-item ${active ? 'active' : ''}" data-action="nav" data-type="cat" data-id="${c.id}" style="--c:${c.color}">
        <span class="dot"></span><span>${esc(c.name)}</span>
        <span class="edit-cat" data-action="edit-cat" data-id="${c.id}" title="${L('Kategorie bearbeiten', 'Edit category')}">${icon('edit')}</span>
        <span class="count">${n}</span></button>`;
    }).join('')}
    <div class="sidebar-foot">
      <button class="nav-item" data-action="settings">${icon('settings')}<span>${L('Einstellungen', 'Settings')}</span></button>
      <div class="foot-row"><div id="save-state" class="save-state">${L('Alles gespeichert', 'All saved')}</div>${SIDEBAR_FOOT.map((f) => f()).join('')}</div>
    </div>`;
}

/* Zusatz-Seiten (log.js, market.js, tree.js) melden sich hier an:
   PAGES[typ] = { mount(el), update?(el), unmount?(), badge?(), full? } */
const PAGES = {};
const BRAND_EXTRA = [];      // Funktionen, die HTML neben dem App-Namen oben links liefern (z. B. Update-Knopf)
const SIDEBAR_FOOT = [];     // Funktionen, die HTML unten in der Seitenleiste neben „Alles gespeichert“ liefern (Version/Patch notes)
const HOME_WIDGETS = [];      // Funktionen, die HTML für die Übersicht liefern
const SETTINGS_SECTIONS = []; // { html(settings), save(modal, settings) }
let mountedPage = null;

function renderContent() {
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
        <button class="${layout === 'cards' ? 'on' : ''}" data-action="cat-view" data-v="cards" title="Karten">${icon('cards')}</button>
        <button class="${layout === 'tiles' ? 'on' : ''}" data-action="cat-view" data-v="tiles" title="Kacheln">${icon('grid')}</button>
      </div>
      <button class="btn btn-sm" data-action="edit-cat" data-id="${c.id}">${icon('edit')}${L('Bearbeiten', 'Edit')}</button>`, c.color);
  }
  const all = list;
  if (tagFilter.length) list = list.filter((e) => tagFilter.every((t) => e.tags.includes(t)));
  list = sortEntries(list);
  const body = !list.length
    ? emptyBox(L('Noch nichts hier', 'Nothing here yet'), view.type === 'pinned'
      ? L('Klicke bei einem Eintrag auf den Stern, um ihn hier zu sammeln.', 'Click the star on an entry to collect it here.')
      : L('Lege einen Eintrag an – oder füge einfach einen Link mit Strg+V ein.', 'Create an entry – or simply paste a link with Ctrl+V.'), view.type !== 'pinned')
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

function homePage() {
  const pinned = sortEntries(D.entries.filter((e) => e.pinned));
  const open = D.todos.filter((t) => !t.done);
  const recent = [...D.entries].sort((a, b) => (b.created || '').localeCompare(a.created || '')).slice(0, 7);
  const links = D.entries.reduce((n, e) => n + e.links.length, 0);
  const h = new Date().getHours();
  const hello = h < 5 ? L('Noch wach, Exile?', 'Still up, Exile?') : h < 11 ? L('Guten Morgen, Exile', 'Good morning, Exile') : h < 18 ? L('Willkommen zurück, Exile', 'Welcome back, Exile') : L('Guten Abend, Exile', 'Good evening, Exile');
  return `
    <div class="hero">
      <h1>${hello}</h1>
      <p>${D.settings.league
        ? `${L('Aktuelle Liga', 'Current league')}: <b>${esc(D.settings.league)}</b>`
        : L('Tipp: Trag in den <a href="#" data-action="settings">Einstellungen</a> die aktuelle Liga ein – dann siehst du sofort, welche Trade-Links noch auf eine alte Liga zeigen.', 'Tip: set the current league in <a href="#" data-action="settings">Settings</a> – then you can see at a glance which trade links still point to an old league.')}</p>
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
      ${pinned.length ? `<div class="tiles">${pinned.map(tileHTML).join('')}</div>`
        : emptyBox(L('Noch keine Favoriten', 'No favourites yet'), L('Markiere Einträge mit dem Stern, damit sie hier landen.', 'Star entries to make them show up here.'), false)}
    </div>
    <div class="home-grid">
      <div class="section">
        <div class="section-head"><h2>${L('Offene Aufgaben', 'Open tasks')}</h2><span class="line"></span>
          <button class="btn btn-ghost btn-sm" data-action="nav" data-type="todos">${L('Alle', 'All')}</button></div>
        <form class="todo-add" data-form="todo"><input name="text" placeholder="${L('Was willst du als Nächstes machen?', 'What do you want to do next?')}" autocomplete="off"></form>
        <div class="todo-list">${open.slice(0, 8).map(todoHTML).join('') || `<div class="empty" style="padding:24px">${L('Alles erledigt', 'All done')} 🎉</div>`}</div>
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
  const s = D.settings;
  if (s.league && info.league !== s.league) {
    return s.rewriteTrade
      ? `<span class="league-chip redirect" title="${L(`Wird beim Öffnen auf „${esc(s.league)}“ umgeleitet`, `Opens in “${esc(s.league)}”`)}">→ ${esc(s.league)}</span>`
      : `<span class="league-chip old" title="${L('Zeigt auf eine andere Liga als in den Einstellungen', 'Points to a different league than in your settings')}">${esc(info.league)}</span>`;
  }
  return `<span class="league-chip">${esc(info.league)}</span>`;
}

function linkRowHTML(l) {
  const info = linkInfo(l.url);
  const sub = info.kind === 'youtube' && info.start ? `YouTube · ab ${fmtSeconds(info.start)}` : info.host;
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
      <img class="lb-img" ${imgSrc(img.file)} alt=""${esc(img.name)}">
      ${entry.images.length > 1 ? `<button class="lb-nav prev" data-lb="prev" title="${L('Vorheriges (←)', 'Previous (←)')}">${icon('left')}</button>
        <button class="lb-nav next" data-lb="next" title="${L('Nächstes (→)', 'Next (→)')}">${icon('right')}</button>` : ''}</div>`;
  };
  const step = (d) => { i = (i + d + entry.images.length) % entry.images.length; draw(); };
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
          ${yt.info.start ? `<span class="ts">ab ${fmtSeconds(yt.info.start)}</span>` : ''}</div>` : ''}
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
  return `<div class="todo ${t.done ? 'done' : ''}" data-todo="${t.id}">
    <span class="grip" data-grip>${icon('grip')}</span>
    <button class="check" data-action="todo-toggle" data-id="${t.id}" aria-label="${L('Erledigt', 'Done')}">${icon('check')}</button>
    <span class="todo-text" contenteditable="plaintext-only" spellcheck="false" data-todo-text="${t.id}">${esc(t.text)}</span>
    <button class="icon-btn" data-action="todo-del" data-id="${t.id}" title="${L('Löschen', 'Delete')}">${icon('trash')}</button>
  </div>`;
}

function todoPage() {
  const s = D.settings;
  const list = s.showDone ? D.todos : D.todos.filter((t) => !t.done);
  const done = D.todos.filter((t) => t.done).length;
  return pageHead(L('Aufgaben', 'Tasks'), L('Was du im Spiel noch erledigen oder ausprobieren willst. Ziehen zum Sortieren.', 'Things you still want to do or try in the game. Drag to reorder.'))
    + `<form class="todo-add" data-form="todo"><input name="text" placeholder="${L('Neue Aufgabe … (Enter)', 'New task … (Enter)')}" autocomplete="off" autofocus>
         <button class="btn btn-primary">${icon('plus')}${L('Hinzufügen', 'Add')}</button></form>
       <div class="todo-list" id="todo-list">${list.map(todoHTML).join('') || `<div class="empty">${L('Keine Aufgaben – füge oben eine hinzu.', 'No tasks – add one above.')}</div>`}</div>
       <div class="todo-foot">
         <span>${L(`${done} von ${D.todos.length} erledigt`, `${done} of ${D.todos.length} done`)}</span>
         <label class="toggle"><input type="checkbox" data-action="toggle-done" ${s.showDone ? 'checked' : ''}><span class="knob"></span>${L('Erledigte anzeigen', 'Show completed')}</label>
         ${done ? `<button class="btn btn-sm btn-ghost" data-action="todo-clear">${icon('trash')}${L('Erledigte löschen', 'Delete completed')}</button>` : ''}
       </div>`;
}

/* ================================================================ Toasts */
function toast(msg, opts = {}) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<span>${esc(msg)}</span>${opts.label ? `<button>${esc(opts.label)}</button>` : ''}`;
  const close = () => el.remove();
  if (opts.label) el.querySelector('button').onclick = () => { close(); opts.fn(); };
  $('#toasts').append(el);
  setTimeout(close, opts.ms || (opts.label ? 7000 : 2600));
}

function undoable(msg, apply) {
  const before = clone(D);
  apply();
  render(); persist();
  toast(msg, { label: L('Rückgängig', 'Undo'), fn: () => { D = before; render(); persist(); } });
}

/* ================================================================ Dialoge */
function openModal(html, { small = false, onKey } = {}) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-backdrop"><div class="modal ${small ? 'small' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
  const backdrop = root.firstElementChild;
  backdrop.addEventListener('mousedown', (ev) => { if (ev.target === backdrop) closeModal(); });
  root._onKey = onKey;
  return backdrop.firstElementChild;
}
function closeModal() { const r = $('#modal-root'); r.innerHTML = ''; r._onKey = null; r.onclick = null; }
/** Rückfrage vor folgenreichen Aktionen (z. B. Baum zurücksetzen). Enter = ja, Esc/✕/Abbrechen = nein. */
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
            <span><b>${L('Bild hinzufügen', 'Add image')}</b><small>${L('Auswählen, hierher ziehen oder mit Strg+V einfügen', 'Pick a file, drop it here or paste with Ctrl+V')}</small></span></button>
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
      <span class="spacer"></span><span class="hint">${L('Strg+Enter speichert', 'Ctrl+Enter saves')}</span>
      <button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
      <button class="btn btn-primary" data-action="entry-save">${L('Speichern', 'Save')}</button>
    </div>`, { onKey: (ev) => { if (ev.key === 'Enter' && ev.ctrlKey) save(); } });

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
    else { const cur = entryById(e.id); Object.assign(cur, out); if (!atlas) delete cur.atlas; }
    closeModal(); render(); persist();
    toast(isNew ? L('Eintrag angelegt', 'Entry created') : L('Änderungen gespeichert', 'Changes saved'));
    if (fresh) openEntryAtlas(entryById(out.id), true);   // gleich zum Skillen öffnen
  }

  if (isNew && entry?.links?.[0]?.url) fillFrom(linksBox.firstElementChild);
  $('#f-title', m).focus();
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
    </div>`, { small: true, onKey: (ev) => { if (ev.key === 'Enter') save(); } });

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
  $('#c-name', m).focus();
}

/** Optionen der Liga-Auswahl: aktuelle Ligen, frühere, die gespeicherte (falls nicht dabei), „Andere …“ */
function leagueOptions(cur, j) {
  const opt = (name) => `<option value="${esc(name)}" ${name === cur ? 'selected' : ''}>${esc(name)}</option>`;
  const now = (j?.leagues || []).map((l) => l.name), old = (j?.old || []).map((l) => l.name).filter((n) => !now.includes(n));
  const known = [...now, ...old];
  return `${!cur ? `<option value="" selected>${L('– keine –', '– none –')}</option>` : ''}
    ${cur && !known.includes(cur) ? opt(cur) : ''}
    ${now.length ? `<optgroup label="${L('Aktuelle Ligen', 'Current leagues')}">${now.map(opt).join('')}</optgroup>` : ''}
    ${old.length ? `<optgroup label="${L('Frühere Ligen', 'Previous leagues')}">${old.map(opt).join('')}</optgroup>` : ''}
    ${!j ? `<option disabled>${L('Lade Ligen …', 'Loading leagues …')}</option>` : ''}
    <option value="__other">${L('Andere …', 'Other …')}</option>`;
}

function openSettings() {
  const s = D.settings;
  const m = openModal(`
    ${modalHead(L('Einstellungen', 'Settings'))}
    <div class="modal-body">
      <label class="field"><span>${L('Sprache · Language', 'Language · Sprache')}</span>
        <select class="select" id="s-lang"><option value="en" ${s.lang !== 'de' ? 'selected' : ''}>English</option><option value="de" ${s.lang === 'de' ? 'selected' : ''}>Deutsch</option></select></label>
      <label class="field"><span>${L('Aktuelle Liga', 'Current league')}</span>
        <select class="select" id="s-league-sel">${leagueOptions(s.league, null)}</select>
        <input id="s-league" value="${esc(s.league)}" placeholder="${L('Name der Liga, wie auf der Trade-Seite', 'League name as on the trade site')}" hidden>
        <small id="s-league-hint">${L('Liste von poe.ninja (aktuelle Ligen zuerst). Fehlt eine neue Liga noch, „Andere …“ wählen und den Namen eintippen.', 'List from poe.ninja (current leagues first). If a new league is still missing, choose “Other …” and type its name.')}</small></label>
      <label class="toggle"><input type="checkbox" id="s-rewrite" ${s.rewriteTrade ? 'checked' : ''}><span class="knob"></span>
        ${L('Gespeicherte Trade-Suchen automatisch in der aktuellen Liga öffnen', 'Open saved trade searches in the current league')}</label>
      ${SETTINGS_SECTIONS.filter((sec) => !(window.STATIC && sec.pc)).map((sec) => sec.html(s)).join('')}
      <div class="field"><span>${L('Datensicherung', 'Backup')}</span>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-sm" data-action="export">${icon('download')}${L('Exportieren (JSON)', 'Export (JSON)')}</button>
          <button class="btn btn-sm" data-action="import">${icon('upload')}${L('Importieren …', 'Import …')}</button>
          <input type="file" id="s-file" accept=".json,application/json" hidden>
        </div>
        ${window.STATIC ? `<small>${L('Deine Daten liegen in deinem Konto. Der Export speichert sie zusätzlich als Datei (ohne Bilder).', 'Your data is stored in your account. Export saves an extra copy as a file (without images).')}</small>`
    : `<small>${L('Deine Daten liegen in dieser Datei (mit Konto zusätzlich im Konto, sonst über OneDrive synchronisiert). Pro Tag wird automatisch eine Sicherung in <code>data/backups</code> abgelegt. Bilder liegen in <code>data/images</code> und sind nicht im Export enthalten.', 'Your data lives in this file (with an account also in your account, otherwise synced via OneDrive). A backup is saved to <code>data/backups</code> once a day. Images live in <code>data/images</code> and are not part of the export.')}</small>
        <div class="path">${esc(dataFile)}</div>`}</div>
      <div class="field"><span>${L('Über', 'About')}</span>
        <small>${L('PoE2 Companion ist ein privates Fan-Tool. Es steht in keiner Verbindung zu Grinding Gear Games und wird von Grinding Gear Games weder unterstützt noch genehmigt. Path of Exile und alle Spielinhalte gehören Grinding Gear Games.',
          'PoE2 Companion is a private fan tool. This product isn’t affiliated with or endorsed by Grinding Gear Games in any way. Path of Exile and all game content belong to Grinding Gear Games.')}</small></div>
    </div>
    <div class="modal-foot"><span class="spacer"></span>
      <button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
      <button class="btn btn-primary" data-action="settings-save">${L('Speichern', 'Save')}</button></div>`, { small: true });

  m.addEventListener('click', (ev) => {
    const a = ev.target.closest('[data-action]');
    if (!a) return;
    if (a.dataset.action === 'settings-save') {
      if (s.lang !== $('#s-lang', m).value) { mountedPage?.unmount?.(); mountedPage = null; }
      s.lang = $('#s-lang', m).value;
      s.league = $('#s-league-sel', m).value === '__other' ? $('#s-league', m).value.trim() : $('#s-league-sel', m).value;
      s.rewriteTrade = $('#s-rewrite', m).checked;
      SETTINGS_SECTIONS.filter((sec) => !(window.STATIC && sec.pc)).forEach((sec) => sec.save(m, s));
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
    if (key === last || !d.w || !d.h) return;
    last = key;
    fetch('api/window', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: key }).catch(() => {});
  };
  const later = () => { clearTimeout(t); t = setTimeout(send, 800); };
  window.addEventListener('resize', later);
  setInterval(send, 15000);   // Verschieben löst kein Ereignis aus
  later();
})();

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
  settings: () => openSettings(),
  'close-modal': () => closeModal(),
  lightbox: (a) => openLightbox(entryById(a.dataset.id), +a.dataset.i || 0),
  'toggle-sidebar': () => $('#sidebar').classList.toggle('open'),
  'todo-toggle': (a) => { const t = D.todos.find((x) => x.id === a.dataset.id); t.done = !t.done; t.doneAt = t.done ? now() : null; render(); persist(); },
  'todo-del': (a) => undoable(L('Aufgabe gelöscht', 'Task deleted'), () => { D.todos = D.todos.filter((t) => t.id !== a.dataset.id); }),
  'todo-clear': () => undoable(L('Erledigte Aufgaben gelöscht', 'Completed tasks deleted'), () => { D.todos = D.todos.filter((t) => !t.done); }),
  'toggle-done': (a) => { D.settings.showDone = a.checked; render(); persist(); },
  retry: () => syncCheck(),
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

// Aufgaben per Drag & Drop sortieren (nur am Griff)
let dragId = null;
document.addEventListener('mousedown', (ev) => {
  const g = ev.target.closest('[data-grip]');
  if (g) g.closest('.todo').draggable = true;
});
document.addEventListener('dragstart', (ev) => {
  const row = ev.target.closest?.('.todo');
  if (!row) return;
  dragId = row.dataset.todo;
  row.classList.add('dragging');
  ev.dataTransfer.effectAllowed = 'move';
});
document.addEventListener('dragover', (ev) => {
  const row = ev.target.closest?.('.todo');
  if (!dragId || !row) return;
  ev.preventDefault();
  $$('.drop-before').forEach((r) => r.classList.remove('drop-before'));
  if (row.dataset.todo !== dragId) row.classList.add('drop-before');
});
document.addEventListener('drop', (ev) => {
  const row = ev.target.closest?.('.todo');
  if (!dragId || !row || row.dataset.todo === dragId) return;
  ev.preventDefault();
  const from = D.todos.findIndex((t) => t.id === dragId);
  const [moved] = D.todos.splice(from, 1);
  D.todos.splice(D.todos.findIndex((t) => t.id === row.dataset.todo), 0, moved);
  persist();
});
document.addEventListener('dragend', () => { dragId = null; render(); });

// Suche
$('#search').addEventListener('input', (ev) => { query = ev.target.value.trim(); render(); });

// Tastenkürzel
document.addEventListener('keydown', (ev) => {
  const typing = ev.target.matches('input, textarea, select, [contenteditable]');
  const modal = $('#modal-root').children.length;
  if (modal) {
    if (ev.key === 'Escape') closeModal();
    else $('#modal-root')._onKey?.(ev);
    return;
  }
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
  fetch('api/data', { method: 'PUT', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data: D, base: version }) });
});
window.addEventListener('focus', syncCheck);
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncCheck(); });
setInterval(syncCheck, 60_000);

/* ================================================================ Start */
$$('[data-icon]').forEach((el) => { el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)); });
// Erst starten, wenn auch log.js, market.js, tree.js, build.js, builds.js und atlas.js geladen sind (sie hängen sich in PAGES ein)
document.addEventListener('DOMContentLoaded', () => load().then(() => {
  render();
  sessionStorage.removeItem('poe2c.navMax');   // alter Verlauf
  navPush();
}).catch((err) => {
  console.error(err);
  $('#content').innerHTML = `<div class="empty"><strong>${L('Daten konnten nicht geladen werden', 'Could not load data')}</strong>${esc(err.message)}</div>`;
}));
