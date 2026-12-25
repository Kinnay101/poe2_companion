'use strict';
/* Preise: Währungs- und Item-Kurse von poe.ninja (über den lokalen Server). */

const MARKET = { leagues: null, types: null, cache: {}, type: 'Currency', search: '', error: null, loading: false };
// Kategorien liefert der Server (live von poe.ninja gelesen): [{type, de, en}]
const FALLBACK_TYPES = [{ type: 'Currency', de: 'Währung', en: 'Currency' }];
const UNITS = { divine: 'Divine', exalted: 'Exalted', chaos: 'Chaos' };

function marketLeague() {
  const ls = MARKET.leagues || [];
  const want = D.settings.marketLeague || D.settings.league;
  return (ls.find((l) => l.name === want) || ls.find((l) => !l.hardcore) || ls[0] || { name: 'Standard' }).name;
}

/* Frühere Ligen im Dropdown der Preise-Seite: nur zum Nachschauen, gilt nicht für Crafting/Übersicht und wird nicht gespeichert. */
const shownLeague = () => MARKET.past || marketLeague();
async function loadPastLeagues() {
  if (MARKET.pastLeagues) return MARKET.pastLeagues;
  const r = await fetch('api/market/leagues?all=1'), j = await r.json();
  if (!r.ok) throw new Error(j.error);
  return (MARKET.pastLeagues = j.old || []);
}

async function loadLeagues() {
  if (MARKET.leagues) return;
  const r = await fetch('api/market/leagues');
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  MARKET.leagues = j.leagues; MARKET.types = j.types;
  const run = j.leagues.find((l) => !l.hardcore)?.name;   // laufende Liga steht bei poe.ninja vorn
  if (run && run !== localStorage.getItem('poe2c.autoLeague')) {
    localStorage.setItem('poe2c.autoLeague', run);
    if (!D.settings.league && !$('#modal-root').children.length) render();
  }
  if (MARKET.type !== FAV && !j.types.some((t) => t.type === MARKET.type)) MARKET.type = 'Currency';
}

const PRICES_FOR = 10 * 60 * 1000;   // danach neu holen; so lange gelten die Antworten laut poe.ninja selbst
async function loadPrices(type, force = false, league = null) {
  await loadLeagues();
  league ||= marketLeague();
  const key = `${league}|${type}`;
  const hit = MARKET.cache[key];
  if (hit && !force && Date.now() - hit.at < PRICES_FOR) return hit.data;
  const r = await fetch(`api/market?league=${encodeURIComponent(league)}&type=${type}`);
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  MARKET.cache[key] = { at: Math.min(Date.now(), (j.fetched || Infinity) * 1000), data: j };   // Alter zählt ab dem Abruf bei poe.ninja
  return j;
}

function inUnit(divines, data, unit = D.settings.marketUnit || 'divine') {
  if (divines == null) return null;
  if (unit === 'divine') return divines;
  return divines * (data.rates?.[unit] || NaN);
}

function fmtNum(v) {
  if (v == null || !Number.isFinite(v)) return '–';
  const opts = v >= 100 ? { maximumFractionDigits: 0 } : v >= 1 ? { maximumFractionDigits: 2 } : { maximumSignificantDigits: 3 };
  return v.toLocaleString(LOCALE(), opts);
}

function sparkSVG(data) {
  if (!data?.length) return '';
  const vals = data.map((v) => v ?? 0), min = Math.min(0, ...vals), max = Math.max(0, ...vals), span = max - min || 1;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1 || 1)) * 60},${18 - ((v - min) / span) * 16}`).join(' ');
  const up = vals.at(-1) >= 0;
  return `<svg class="spark ${up ? 'up' : 'down'}" viewBox="-1 0 62 20"><polyline points="${pts}"/></svg>`;
}

// Sortierung: Wert, Name, Änderung über 7 Tage, Volumen (Klick auf die Spaltenköpfe oder Auswahl)
const SORT_KEYS = {
  value: () => L('Wert', 'Value'), name: () => L('Name', 'Name'),
  change: () => L('Änderung 7 Tage', 'Change 7 days'), volume: () => L('Volumen', 'Volume'),
};
const LOW_VOLUME = 1;   // „wenig gehandelt“ = unter 1 Divine Handelsvolumen

function marketSort() {
  const s = D.settings.marketSort;
  return s && SORT_KEYS[s.k] ? s : { k: 'value', d: -1 };
}

function sortItems(items) {
  const { k, d } = marketSort();
  const val = (i) => (k === 'name' ? i.name : i[k]);
  return items.sort((a, b) => {
    const x = val(a), y = val(b);
    if (x == null || y == null) return (x == null) - (y == null);     // ohne Wert immer ans Ende
    const c = k === 'name' ? x.localeCompare(y, LOCALE()) : x - y;
    return c * d || a.name.localeCompare(b.name, LOCALE());
  });
}

function marketImg(u) {
  // ältere Server/Proxys setzten vor die volle Adresse noch web.poecdn.com
  return u ? u.slice(u.lastIndexOf('http')) : '';
}

// Suche über alle Kategorien: Zeilen aller geladenen Kategorien der Liga
function allItems() {
  const out = [];
  for (const t of MARKET.types || []) {
    const d = MARKET.cache[`${shownLeague()}|${t.type}`]?.data;
    if (d) out.push(...d.items.map((i) => ({ ...i, cat: L(t.de, t.en), catType: t.type })));
  }
  return out;
}

/* Favoriten: settings.marketFav = ["<Kategorie>|<Item-ID>", …], gelten in jeder Liga. Eigene „Kategorie“ FAV ganz vorn in der Leiste. */
const FAV = '*fav';
const favs = () => D.settings.marketFav || [];
const favKey = (i) => `${i.catType}|${i.id}`;

function marketPage(el) {
  const typing = document.activeElement?.id === 'market-search' && document.activeElement.selectionStart;   // Zahl = Schreibmarke: bleibt, wenn Preise beim Tippen eintreffen
  const unit = D.settings.marketUnit || 'divine';
  const types = MARKET.types || FALLBACK_TYPES;
  const key = `${shownLeague()}|${MARKET.type}`;
  const fav = MARKET.type === FAV, favTypes = [...new Set(favs().map((k) => k.split('|')[0]))];
  const data = fav ? (favTypes.length ? MARKET.cache[`${shownLeague()}|${favTypes[0]}`]?.data : { items: [] }) : MARKET.cache[key]?.data;
  const sort = marketSort();
  const all = (MARKET.all && MARKET.search.trim()) || fav;
  const nFilter = !!MARKET.all + !!D.settings.marketLiquid + (sort.k !== 'value' || sort.d !== -1);   // am Handy stecken sie hinter „Filter“
  const tools = `<div class="page-tools market-tools">
    <select class="select" data-change="market-league" title="${L('Liga', 'League')}">
      ${(MARKET.leagues || [{ name: marketLeague() }]).map((l) => `<option ${l.name === shownLeague() ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}
      ${MARKET.pastLeagues?.length ? `<optgroup label="${L('Frühere Ligen', 'Past leagues')}">${MARKET.pastLeagues.map((l) => `<option ${l.name === shownLeague() ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</optgroup>` : ''}</select>
    <div class="seg">${Object.entries(UNITS).map(([k, label]) => `<button class="${unit === k ? 'on' : ''}" data-action="market-unit" data-unit="${k}">${label}</button>`).join('')}</div>
    <button class="btn btn-sm" data-action="market-refresh" title="${L('Neu laden', 'Reload')}" aria-label="${L('Neu laden', 'Reload')}">${icon('refresh')}</button></div>`;
  const th = (k, label, cls = '') => `<th class="sortable ${cls} ${sort.k === k ? 'on' : ''}" data-action="market-sort" data-key="${k}">${label}${sort.k === k ? `<span class="dir">${icon(sort.d < 0 ? 'caretDown' : 'caretUp')}</span>` : ''}</th>`;
  let body;
  if (MARKET.error) body = emptyBox(L('Preise konnten nicht geladen werden', 'Could not load prices'), esc(MARKET.error), false);
  else if (fav && !favs().length) body = emptyBox(L('Noch keine Favoriten', 'No favourites yet'), L('Tippe in einer Kategorie auf den Stern vor einem Item – dann siehst du es hier auf einen Blick.', 'Tap the star in front of an item in any category – it then shows up here at a glance.'), false);
  else if (!data && (!all || fav)) body = `<div class="loading-box"><span class="spinner"></span>${L('Lade Preise von poe.ninja …', 'Loading prices from poe.ninja …')}</div>`;
  else {
    const q = MARKET.search.toLowerCase().trim();
    const src = fav && !(MARKET.all && q) ? allItems().filter((i) => favs().includes(favKey(i))) : all ? allItems() : data.items.map((i) => ({ ...i, catType: MARKET.type }));
    const rates = (data || Object.values(MARKET.cache).find((c) => c.data?.rates && c.data.league === shownLeague())?.data || {}).rates || {};
    const ref = { rates };
    let items = src.filter((i) => !q || i.name.toLowerCase().includes(q));
    const liquid = D.settings.marketLiquid && !fav;   // Favoriten nie ausblenden
    const hidden = liquid ? items.filter((i) => (i.volume || 0) < LOW_VOLUME).length : 0;
    if (liquid) items = items.filter((i) => (i.volume || 0) >= LOW_VOLUME);
    items = sortItems(items);
    const tip = (v) => v == null ? '' : Object.entries(UNITS).filter(([k]) => k !== unit).map(([k, n]) => `${fmtNum(inUnit(v, ref, k))} ${n}`).join(' · ');
    const fetched = data?.fetched;
    body = `<div class="rate-strip">
        <span>1 Divine = <b>${fmtNum(rates.exalted)}</b> Exalted</span><span>1 Divine = <b>${fmtNum(rates.chaos)}</b> Chaos</span>
        <span class="muted">${L('Quelle', 'Source')}: poe.ninja${MARKET.past ? ` · ${L('letzter Stand', 'final prices')}` : fetched ? ` · ${new Date(fetched * 1000).toLocaleTimeString(LOCALE(), { hour: '2-digit', minute: '2-digit' })}` : ''}</span></div>
      ${MARKET.loadingAll ? `<div class="loading-box"><span class="spinner"></span>${L('Lade alle Kategorien …', 'Loading all categories …')}</div>` : ''}
      <div class="market-count muted">${items.length} ${L('Einträge', 'items')}${hidden ? ` · ${hidden} ${L('wenig gehandelte ausgeblendet', 'rarely traded hidden')}` : ''}</div>
      <div class="table-wrap"><table class="price-table"><thead><tr><th></th><th></th>${th('name', L('Name', 'Name'))}${all ? `<th class="mk-catcol">${L('Kategorie', 'Category')}</th>` : ''}
        ${th('value', `${L('Wert', 'Value')}<span class="mk-unit"> (${UNITS[unit]})</span>`, 'num')}${th('change', L('7 Tage', '7 days'), 'num')}${th('volume', L('Volumen', 'Volume'), 'num mk-vol')}</tr></thead><tbody>
        ${items.map((i) => `<tr class="mk-row" data-action="market-open" data-key="${esc(favKey(i))}">
          <td class="fav"><button class="mk-fav ${favs().includes(favKey(i)) ? 'on' : ''}" data-action="market-fav" data-key="${esc(favKey(i))}" aria-pressed="${favs().includes(favKey(i))}" aria-label="${L('Favorit', 'Favourite')}: ${esc(i.name)}" title="${L('Favorit', 'Favourite')}">${icon('star')}</button></td>
          <td class="ic">${i.image ? `<img src="${esc(marketImg(i.image))}" alt="" loading="lazy">` : ''}</td>
          <td class="mk-nm"><button class="mk-name" data-action="market-open" data-key="${esc(favKey(i))}"${hasTip(i.name) ? '' : ` title="${L('Preisverlauf', 'Price history')}"`}>${esc(i.name)}</button><small class="mk-sub">${all ? `${esc(i.cat)} · ` : ''}${L('Volumen', 'Volume')} ${fmtNum(inUnit(i.volume, ref, unit))}</small></td>${all ? `<td class="muted mk-catcol"><a href="#" data-action="market-type" data-type="${esc(i.catType)}">${esc(i.cat)}</a></td>` : ''}
          <td class="num" title="${tip(i.value)}"><b>${fmtNum(inUnit(i.value, ref, unit))}</b></td>
          <td class="num chg ${i.change >= 0 ? 'up' : 'down'}">${sparkSVG(i.spark)}${i.change != null ? `${i.change > 0 ? '+' : ''}${fmtNum(i.change)} %` : ''}</td>
          <td class="num muted mk-vol" title="${L('Handelsvolumen pro Stunde', 'Trade volume per hour')}">${fmtNum(inUnit(i.volume, ref, unit))}</td></tr>`).join('')}
      </tbody></table></div>${items.length ? '' : emptyBox(L('Nichts gefunden', 'Nothing found'), '', false)}`;
  }
  el.innerHTML = pageHead(L('Preise', 'Prices'), `${L('Liga', 'League')}: <b>${esc(shownLeague())}</b> · ${MARKET.past ? L('Preise vom Ende dieser Liga. Klick auf ein Item zeigt den Verlauf ab dem ersten Tag.', 'Prices from the end of this league. Click an item for its history from day one.') : L('Kurse von poe.ninja, alle 15 Minuten aktualisiert.', 'Rates from poe.ninja, refreshed every 15 minutes.')}`, tools)
    + `<div class="chip-row market-cats"><button class="chip ${fav ? 'on' : ''}" data-action="market-type" data-type="${FAV}">${icon('star')}${L('Favoriten', 'Favourites')}${favs().length ? ` ${favs().length}` : ''}</button>${types.map((t) => `<button class="chip ${t.type === MARKET.type && !all && !fav ? 'on' : ''}" data-action="market-type" data-type="${esc(t.type)}">${esc(L(t.de, t.en))}</button>`).join('')}</div>
       ${fav ? '' : `<div class="market-bar ${MARKET.more ? 'open' : ''}">
         <label class="search inline-search">${icon('search')}<input id="market-search" placeholder="${MARKET.all ? L('In allen Kategorien suchen …', 'Search all categories …') : L('In dieser Kategorie suchen …', 'Search this category …')}" value="${esc(MARKET.search)}"></label>
         <button class="btn mk-more ${MARKET.more ? 'on' : ''}" data-action="market-more" aria-expanded="${!!MARKET.more}">${icon('settings')}Filter${nFilter ? `<span class="bp-count">${nFilter}</span>` : ''}</button>
         <div class="mk-opts"><label class="toggle"><input type="checkbox" data-change="market-all" ${MARKET.all ? 'checked' : ''}><span class="knob"></span>${L('Alle Kategorien', 'All categories')}</label>
         <label class="toggle"><input type="checkbox" data-change="market-liquid" ${D.settings.marketLiquid ? 'checked' : ''}><span class="knob"></span>${L('Wenig gehandelte ausblenden', 'Hide rarely traded')}</label>
         <select class="select" data-change="market-sort" title="${L('Sortieren nach', 'Sort by')}">
           ${Object.entries(SORT_KEYS).map(([k, f]) => `<option value="${k}" ${sort.k === k ? 'selected' : ''}>${L('Sortieren', 'Sort')}: ${f()}</option>`).join('')}</select>
         <button class="btn btn-sm" data-action="market-dir" title="${sort.d < 0 ? L('Absteigend', 'Descending') : L('Aufsteigend', 'Ascending')}">${icon(sort.d < 0 ? 'caretDown' : 'caretUp')}</button></div>
       </div>`}`
    + body;
  showTab($('.market-cats', el));
  const input = $('#market-search', el);
  if (!input) return;   // Favoriten: ohne Suchleiste
  if (typeof typing === 'number') { input.focus(); input.setSelectionRange(typing, typing); }
  input.addEventListener('input', () => {
    MARKET.search = input.value;
    if (MARKET.all && MARKET.search.trim()) loadAll();
    marketPage(el);
  });
}

// alle Kategorien der Liga laden (für die Suche über alles); einzeln zwischengespeichert
async function loadAll() {
  if (MARKET.loadingAll) return;
  await loadLeagues();
  const missing = (MARKET.types || []).filter((t) => !MARKET.cache[`${shownLeague()}|${t.type}`]);
  if (!missing.length) return;
  MARKET.loadingAll = true;
  await Promise.all(missing.map((t) => loadPrices(t.type, false, MARKET.past).catch(() => null)));
  MARKET.loadingAll = false;
  if (view.type === 'prices' && !query) {
    marketPage($('#content'));
  }
}

async function showMarket(force = false) {
  const want = `${MARKET.past}|${MARKET.type}`;
  MARKET.error = null;
  if (view.type === 'prices') {
    marketPage($('#content'));
    await loadPastLeagues().catch(() => null);   // ohne sie fehlt nur die Gruppe im Dropdown
  }
  try {
    if (MARKET.type === FAV) {
      await loadLeagues();
      const got = await Promise.allSettled([...new Set(favs().map((k) => k.split('|')[0]))].map((t) => loadPrices(t, force, MARKET.past)));
      if (got.length && got.every((g) => g.status === 'rejected')) throw got[0].reason;
    } else await loadPrices(MARKET.type, force, MARKET.past);
  }
  catch (err) { if (want === `${MARKET.past}|${MARKET.type}`) MARKET.error = err.message; }   // nicht über eine inzwischen gewählte Kategorie legen
  if (view.type === 'prices' && !query) marketPage($('#content'));
  else if (view.type === 'home' && !query) renderContent();
}

/* ------------------------------------------------------------ Item-Tooltip wie bei poe.ninja
   Texte aus der Item-Liste (itemdb.py): ITEMDB.info = {Name: [Beschreibung, Anwendung, Stapelgröße, kleinste Mod-Stufe, [Mods je Item-Art]]},
   Runen/Seelenkerne/Idole aus ITEMDB.runes, Lineage-Gems aus ITEMDB.gems. Verknüpft über den englischen Namen. */
const tipGem = (name) => {
  const all = Object.entries(ITEMDB?.gems || {}).filter(([, g]) => g[0] === name);
  return (all.find(([, g]) => g[7] === 2) || all.find(([, g]) => g[7]) || all[0])?.[0];
};
const hasTip = (name) => !!(ITEMDB && (ITEMDB.info?.[name] || ITEMDB.runes?.[name] || tipGem(name)));

/** Inhalt ohne Namen und Bild */
function priceTipBody(name) {
  const info = ITEMDB.info?.[name], nl = (t) => esc(t).replace(/\n/g, '<br>');
  if (!info) return ITEMDB.runes?.[name] ? runeTipBody(name) : '';
  const [text, use, stack, lv, mods] = info;
  const props = [stack > 1 && [L('Stapelgröße', 'Stack size'), stack], lv && [L('Kleinste Mod-Stufe', 'Minimum modifier level'), lv]].filter(Boolean);
  return `${props.length ? `<div class="gt-props rune">${props.map(([k, v]) => `<div>${k}: <b>${v}</b></div>`).join('')}</div>` : ''}
    ${text || mods.length ? `<div class="gt-stats rune">${text ? `<div>${nl(text)}</div>` : ''}${mods.map((m) => { const k = m.indexOf(': '); return `<div><span>${esc(m.slice(0, k))}:</span> ${esc(m.slice(k + 2))}</div>`; }).join('')}</div>` : ''}
    ${use ? `<div class="gt-text gt-use">${nl(use)}</div>` : ''}`;
}

function priceTip(name, image) {
  const gem = !ITEMDB.info?.[name] && !ITEMDB.runes?.[name] && tipGem(name);
  if (gem) return gemTipHtml(gemData(gem));
  return `<div class="gt-head rune"><div class="gt-name">${esc(name)}</div></div>${priceTipBody(name)}${image ? `<div class="gt-art"><img src="${esc(image)}" alt=""></div>` : ''}`;
}

let tipRow = null;   // Zeile, deren Tooltip gerade zu sehen ist
function marketTip(row) {
  if (row === tipRow) return;
  tipRow = row;
  const btn = row && $('.mk-name', row), name = btn?.textContent;
  if (!btn || !hasTip(name)) showTip(null);
  else showTip(btn, priceTip(name, $('.ic img', row)?.src));
}
const tipTarget = (ev) => ev.target.closest?.('.mk-row :is(.ic, .mk-name)')?.closest('.mk-row') || null;   // nur Bild und Name, nicht die ganze Spalte
document.addEventListener('pointerover', (ev) => { if (tipRow || view.type === 'prices') marketTip(ev.pointerType === 'touch' ? null : tipTarget(ev)); });   // Finger: Beschreibung steht im Fenster mit dem Verlauf
document.addEventListener('mouseleave', () => { if (tipRow) marketTip(null); });
document.addEventListener('focusin', (ev) => { if (view.type === 'prices' && ev.target.matches('.mk-name:focus-visible')) marketTip(tipTarget(ev)); });
document.addEventListener('focusout', () => { if (tipRow) marketTip(null); });
document.addEventListener('scroll', () => { if (tipRow) marketTip(null); }, true);   // sonst bliebe er neben der falschen Zeile stehen
document.addEventListener('click', () => { if (tipRow) marketTip(null); }, true);

PAGES.prices = { unmount: () => marketTip(null), mount: (el) => {
  if (!ITEMDB) loadItems().then(() => { if (ITEMDB && view.type === 'prices' && !query && document.activeElement?.id !== 'market-search') marketPage($('#content')); });
  if (!MARKET.opened) { MARKET.opened = true; if (favs().length) MARKET.type = FAV; }   // mit Favoriten gleich dort anfangen
  marketPage(el); showMarket(); }, update: marketPage };

Object.assign(ACTIONS, {
  'market-type': (a, ev) => { ev?.preventDefault?.(); MARKET.type = a.dataset.type; MARKET.search = ''; MARKET.all = false; showMarket(); },
  'market-more': () => { MARKET.more = !MARKET.more; marketPage($('#content')); },
  'market-sort': (a) => {
    const k = a.dataset.key, s = marketSort();
    D.settings.marketSort = { k, d: s.k === k ? -s.d : (k === 'name' ? 1 : -1) };
    persist(); marketPage($('#content'));
  },
  'market-dir': () => { const s = marketSort(); D.settings.marketSort = { k: s.k, d: -s.d }; persist(); marketPage($('#content')); },
  'market-fav': (a) => {
    const k = a.dataset.key, list = favs();
    D.settings.marketFav = list.includes(k) ? list.filter((x) => x !== k) : [...list, k];
    persist(); if (view.type === 'prices') marketPage($('#content'));   // der Stern im Preisverlauf geht auch auf anderen Seiten
  },
  'market-unit': (a) => { D.settings.marketUnit = a.dataset.unit; persist(); marketPage($('#content')); },
  'market-refresh': () => showMarket(true),
});
document.addEventListener('change', (ev) => {
  if (ev.target.matches('[data-change="market-league"]')) {
    const v = ev.target.value, past = !!MARKET.pastLeagues?.some((l) => l.name === v);
    MARKET.past = past ? v : null;
    if (!past) { D.settings.marketLeague = v; persist(); }
    showMarket();
    if (MARKET.all) loadAll();
  } else if (ev.target.matches('[data-change="market-sort"]')) {
    const k = ev.target.value;
    D.settings.marketSort = { k, d: k === 'name' ? 1 : -1 }; persist(); marketPage($('#content'));
  } else if (ev.target.matches('[data-change="market-liquid"]')) {
    D.settings.marketLiquid = ev.target.checked; persist(); marketPage($('#content'));
  } else if (ev.target.matches('[data-change="market-all"]')) {
    MARKET.all = ev.target.checked; marketPage($('#content'));
    if (MARKET.all) loadAll();   // Suchfeld bewusst nicht fokussieren: am Handy ginge sonst die Tastatur auf
  }
});

/* Kurse auf der Übersicht: sofort da mit den zuletzt gesehenen Kursen (localStorage), neue kommen im Hintergrund nach */
const RATES_KEY = 'poe2c.rates';
const ratesWant = () => D.settings.marketLeague || D.settings.league || '';
let ratesBusy = false, ratesFailed = null;   // ratesFailed = Liga-Einstellung, für die das Laden nicht ging

function ratesNow() {
  const data = MARKET.leagues && MARKET.cache[`${marketLeague()}|Currency`]?.data;
  if (data) {
    const rows = ['divine', 'exalted', 'chaos'].map((id) => data.items.find((i) => i.id === id)).filter((i) => i?.image);
    return { want: ratesWant(), league: marketLeague(), exalted: data.rates?.exalted, chaos: data.rates?.chaos, rows: rows.map((i) => ({ name: i.name, image: i.image })) };
  }
  try {
    const old = JSON.parse(localStorage.getItem(RATES_KEY));
    if (old?.want === ratesWant() && Array.isArray(old.rows)) return { ...old, old: true };
  } catch { /* unlesbar → wie beim ersten Start */ }
  return null;
}

function ratesWidget() {
  const r = ratesNow(), failed = ratesFailed === ratesWant();
  if ((!r || r.old) && !failed) loadRates();
  if (!r && failed) return '';
  const league = r?.league || ratesWant();
  return `<div class="widget" data-rates data-action="nav" data-type="prices">
    <div class="widget-head">${icon('coins')}${L('Kurse', 'Rates')}${league ? ` · ${esc(league)}` : ''}</div>
    <b>1 Divine = ${r ? fmtNum(r.exalted) : '…'} Exalted</b>
    <small>1 Divine = ${r ? fmtNum(r.chaos) : '…'} Chaos${r?.old && failed ? ` · ${L('Stand', 'as of')} ${fmtDate(r.at)}` : ''}</small>
    <div class="widget-icons">${(r?.rows || []).map((i) => `<img src="${esc(marketImg(i.image))}" alt="${esc(i.name)}" title="${esc(i.name)}">`).join('')}</div>
  </div>`;
}
HOME_WIDGETS.push(ratesWidget);

async function loadRates() {
  if (ratesBusy || !D) return;
  ratesBusy = true;
  const want = ratesWant();
  try {
    await loadPrices('Currency');
    ratesFailed = null;
    const r = ratesNow();
    if (r && !r.old) localStorage.setItem(RATES_KEY, JSON.stringify({ ...r, at: new Date().toISOString() }));
  } catch { ratesFailed = want; } finally { ratesBusy = false; }
  // nur dieses Fenster austauschen, nicht die ganze Übersicht (sonst ginge z. B. eine halb getippte Aufgabe verloren)
  const el = $('[data-rates]');
  if (!el) { if (view.type === 'home' && !query && !ratesFailed && !$('#modal-root').children.length) renderContent(); return; }
  const box = document.createElement('div');
  box.innerHTML = ratesWidget();
  if (!box.firstElementChild) el.remove();
  else if (box.innerHTML !== el.outerHTML) el.replaceWith(box.firstElementChild);
}
setInterval(loadRates, 15 * 60 * 1000);   // das erste Laden stößt das Fenster selbst an

/* ------------------------------------------------------------ Preisverlauf eines Items (Fenster)
   poe.ninja führt den Verlauf je Handelswährung (Divine, Exalted, Chaos). Genommen wird die Währung, gegen die das Item am
   meisten gehandelt wird – daher kommt auch der Wert in der Liste –, umgerechnet mit dem Divine-Kurs des jeweiligen Tages. */
const HIST = { cache: {}, cur: null };
const HIST_RANGES = [7, 30, 0];   // Tage, 0 = alles

async function loadHistory(type, slug, league = shownLeague()) {
  const key = `${league}|${type}|${slug}`, hit = HIST.cache[key];
  if (hit && Date.now() - hit.at < 15 * 60 * 1000) return hit.data;
  const r = await fetch(`api/market/history?${new URLSearchParams({ league, type, id: slug })}`);
  const j = await r.json().catch(() => ({}));
  if (j.none) return { pairs: [] };
  if (r.status === 404) throw new Error(L('Der Companion läuft noch mit einer älteren Version. Bitte einmal neu starten.', 'The companion is still running an older version. Please restart it once.'));
  if (!r.ok) throw new Error(/unknown kind/.test(j.error) ? L('In der Handy-Version noch nicht verfügbar.', 'Not available in the phone version yet.') : j.error || `HTTP ${r.status}`);
  HIST.cache[key] = { at: Date.now(), data: j };
  return j;
}

const histSlug = (i) => i.slug || i.name.normalize('NFD').toLowerCase().replace(/['’\u0300-\u036f]/g, '').replace(/[^a-z0-9:]+/g, '-').replace(/^-|-$/g, '');
const mostTraded = (h) => h.pairs.filter((p) => p.history.length).sort((a, b) => b.volume - a.volume || b.history.length - a.history.length)[0];

/** Tageswerte [{t, v, vol}] in der gewünschten Einheit */
function histSeries(data, divine, unit) {
  const p = mostTraded(data);
  if (!p) return [];
  const div = {};   // Tag → Kurse für 1 Divine
  for (const q of divine.pairs) for (const [t, rate] of q.history) (div[t] ||= { divine: 1 })[q.id] = rate;
  return p.history.map(([t, rate, vol]) => {
    const d = div[t] || { divine: 1 };
    return { t, v: p.id === unit ? rate : (rate / d[p.id]) * d[unit], vol: vol * d[unit] };
  }).filter((x) => Number.isFinite(x.v));
}

const histDate = (t, o = { day: 'numeric', month: 'short' }) => new Date(`${t}T00:00:00Z`).toLocaleDateString(LOCALE(), { timeZone: 'UTC', ...o });

/* Vergleich mit früheren Ligen: poe.ninja hat deren Tageswerte ab dem ersten Tag. Verglichen wird nach Liga-Tag (Tag 1 = Start). */
const ENDLESS = /^(HC |SSF )*(Standard|Hardcore|Early Access)$/;   // ohne Liga-Start → kein Vergleich
const HIST_COLORS = ['#6fb0e8', '#b98ee6', '#7fc9a0'];

/** Erster Liga-Tag. Ligen starten freitags; hat poe.ninja erst ab Samstag/Sonntag Werte, zählt trotzdem der Freitag. */
function leagueStart(divine) {
  const first = divine.pairs.flatMap((p) => p.history.slice(0, 1).map((h) => h[0])).sort()[0];
  if (!first) return null;
  const t = Date.parse(first), back = (new Date(t).getUTCDay() + 2) % 7;
  return t - (back <= 2 ? back : 0) * 864e5;
}
const withDays = (pts, start) => pts.map((p) => ({ ...p, d: Math.round((Date.parse(p.t) - start) / 864e5) }));   // d = 0 am ersten Tag

async function loadOldLeagues(type, slug, past) {
  const cur = marketLeague();
  if (past || ENDLESS.test(cur)) return [];   // frühere Liga ausgewählt → nur ihr eigener Verlauf
  const hc = !!MARKET.leagues?.find((l) => l.name === cur)?.hardcore;
  return Promise.all((await loadPastLeagues()).filter((l) => !!l.hardcore === hc && l.name !== cur).slice(0, 3).map(async (l, i) => {
    const o = { name: l.name, color: HIST_COLORS[i] };
    try { [o.data, o.divine] = await Promise.all([loadHistory(type, slug, l.name), loadHistory('Currency', 'divine-orb', l.name)]); } catch { o.failed = true; }
    return o;
  }));
}

/** Wie ging es in einer früheren Liga ab dem heutigen Liga-Tag weiter? */
function outlook(o, today) {
  const at = (d) => [0, -1, 1].map((k) => o.pts.find((p) => p.d === d + k)).find(Boolean);
  const base = at(today), cell = (label, p, ref) => {
    const chg = p && ref ? (p.v / ref.v - 1) * 100 : null;
    return `<div><small>${label}</small>${ref ? `<b class="${p ? `chg ${chg >= 0 ? 'up' : 'down'}` : ''}">${p ? `${chg > 0 ? '+' : ''}${fmtNum(chg)} %` : '–'}</b><span>${p ? fmtNum(p.v) : L('keine Daten', 'no data')}</span>` : `<b>${fmtNum(p.v)}</b><span>${UNITS[HIST.cur.unit]}</span>`}</div>`;
  };
  const day = (d) => `${L('Tag', 'Day')} ${d + 1}`, rest = o.pts.filter((p) => p.d > today);
  const head = `<h4><i style="background:${o.color}"></i>${esc(o.name)}</h4>`;
  if (!base) return `<div class="mk-old">${head}<p class="muted small">${L(`Kein Wert an Tag ${today + 1}.`, `No value on day ${today + 1}.`)}</p></div>`;
  const top = rest.length ? rest.reduce((a, b) => (b.v > a.v ? b : a)) : null;
  return `<div class="mk-old">${head}<div class="mk-hstats">${cell(day(today), base)}${[7, 14, 30].map((k) => cell(day(today + k), at(today + k), base)).join('')}${top ? cell(`${L('Höchster', 'Highest')} (${day(top.d)})`, top, base) : ''}</div></div>`;
}

/** league: andere Liga als die der Preise-Seite; others: [[key, Name]] Items mit demselben Bild zum Umschalten (Stash-Wert) */
function openHistory(key, { league = shownLeague(), others = [] } = {}) {
  const [type, id] = [key.slice(0, key.indexOf('|')), key.slice(key.indexOf('|') + 1)];
  const item = MARKET.cache[`${league}|${type}`]?.data.items.find((i) => i.id === id);
  if (!item) return;
  const past = league !== marketLeague();
  const want = D.settings.marketUnit || 'divine';
  // eine Währung in sich selbst gemessen ist immer 1 → andere Einheit
  const c = HIST.cur = { key, type, item, league, past, unit: want !== id ? want : id === 'divine' ? 'exalted' : 'divine', range: 0 };
  const m = openModal(`<div class="modal-head mk-hh">${item.image ? `<img src="${esc(marketImg(item.image))}" alt="">` : ''}<h2>${esc(item.name)}</h2>
      <button class="mk-fav" data-action="hist-fav">${icon('star')}</button>
      <button class="icon-btn" data-action="close-modal" title="${L('Schließen', 'Close')}" aria-label="${L('Schließen', 'Close')}">${icon('x')}</button></div>
    ${others.length > 1 ? `<label class="mk-which"><span>${L('Im Stash sehen diese Items gleich aus:', 'These items look the same in the stash:')}</span><select class="select" id="mk-which">${others.map(([k, n]) => `<option value="${esc(k)}" ${k === key ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : ''}
    ${isTouch() && hasTip(item.name) ? `<details class="mk-what"><summary>${L('Was macht das Item?', 'What does it do?')}</summary><div class="gm-tip">${priceTip(item.name)}</div></details>` : ''}
    <div class="modal-body" id="mk-hist"><div class="loading-box"><span class="spinner"></span>${L('Lade Preisverlauf …', 'Loading price history …')}</div></div>`);
  m.classList.add('mk-hist-modal');
  histStar();
  const which = $('#mk-which', m);
  if (which) which.onchange = () => { openHistory(which.value, { league, others }); $('#mk-which')?.focus(); };
  Promise.all([loadHistory(type, histSlug(item), league), loadHistory('Currency', 'divine-orb', league), loadOldLeagues(type, histSlug(item), past).catch(() => [])])
    .then(([data, divine, old]) => { Object.assign(c, { data, divine, old }); }, (err) => { c.error = err.message; })
    .then(() => { if (HIST.cur === c) drawHistory(); });
}

function histStar() {
  const b = $('.mk-hh .mk-fav'), on = favs().includes(HIST.cur.key);
  b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  b.title = on ? L('Aus den Favoriten entfernen', 'Remove from favourites') : L('Zu den Favoriten', 'Add to favourites');
  b.setAttribute('aria-label', b.title);
}

function drawHistory() {
  const box = $('#mk-hist'), c = HIST.cur;
  if (!box) return;
  if (c.error) { box.innerHTML = emptyBox(L('Preisverlauf konnte nicht geladen werden', 'Could not load the price history'), esc(c.error), false); return; }
  const start = leagueStart(c.divine), all = withDays(histSeries(c.data, c.divine, c.unit), start);
  if (!all.length) { box.innerHTML = emptyBox(L('Noch kein Preisverlauf', 'No price history yet'), L('poe.ninja hat für dieses Item in dieser Liga noch keine Tageswerte.', 'poe.ninja has no daily values for this item in this league yet.'), false); return; }
  const old = c.old.filter((o) => o.data).map((o) => ({ ...o, pts: withDays(histSeries(o.data, o.divine, c.unit), leagueStart(o.divine)) })).filter((o) => o.pts.length);
  const shown = old.filter((o, i) => (HIST.show ? HIST.show.includes(o.name) : !i));   // Standard: die letzte Liga
  const today = all.at(-1).d;
  let ranges, range, pts = all;
  if (shown.length) {   // Vergleich: Zeitraum zählt ab Liga-Start
    const end = Math.max(...shown.map((o) => o.pts.at(-1).d));
    ranges = [14, 30, 60, 100].filter((r) => r > today + 1 && r <= end).concat(0);
    range = ranges.includes(c.cmpRange) ? c.cmpRange : ranges.find((r) => r > today + 14) || 0;
  } else {
    ranges = HIST_RANGES.filter((r) => !r || today - all[0].d > r);
    range = c.range;
    pts = all.filter((x) => !range || x.d >= today - range);
  }
  const lines = shown.map((o) => ({ name: o.name, color: o.color, pts: o.pts.filter((p) => !range || p.d < range) }));
  const last = pts.at(-1), first = pts[0], chg = (last.v / first.v - 1) * 100, unit = UNITS[c.unit], main = mostTraded(c.data).id;
  const lo = pts.reduce((a, b) => (b.v < a.v ? b : a)), hi = pts.reduce((a, b) => (b.v > a.v ? b : a));
  const stat = (label, val, sub, cls = '') => `<div><small>${label}</small><b class="${cls}">${val}</b><span>${sub}</span></div>`;
  box.innerHTML = `<div class="mk-htools">
      <div class="seg">${Object.entries(UNITS).filter(([k]) => k !== c.item.id).map(([k, n]) => `<button class="${k === c.unit ? 'on' : ''}" aria-pressed="${k === c.unit}" data-action="hist-unit" data-unit="${k}">${n}</button>`).join('')}</div>
      ${ranges.length > 1 ? `<div class="seg">${ranges.map((r) => `<button class="${r === range ? 'on' : ''}" aria-pressed="${r === range}" data-action="hist-range" data-range="${r}">${r ? L(`${r} Tage`, `${r} days`) : L('Alles', 'All')}</button>`).join('')}</div>` : ''}</div>
    <div class="mk-hstats">
      ${stat(c.past ? L('Am Ende', 'At the end') : L('Aktuell', 'Current'), fmtNum(last.v), unit)}
      ${stat(`${L('Seit', 'Since')} ${histDate(first.t)}`, pts.length > 1 ? `${chg > 0 ? '+' : ''}${fmtNum(chg)} %` : '–', `${L('von', 'from')} ${fmtNum(first.v)}`, pts.length > 1 ? `chg ${chg >= 0 ? 'up' : 'down'}` : '')}
      ${stat(L('Tiefster Wert', 'Lowest'), fmtNum(lo.v), histDate(lo.t))}
      ${stat(L('Höchster Wert', 'Highest'), fmtNum(hi.v), histDate(hi.t))}
    </div>
    ${old.length ? `<div class="mk-legend"><span class="mk-lg"><i></i>${esc(c.league)}</span><span class="muted small">${L('Vergleichen mit', 'Compare with')}</span>${old.map((o) => {
    const on = shown.includes(o);
    return `<button class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-action="hist-league" data-name="${esc(o.name)}"><i style="background:${o.color}"></i>${esc(o.name)}</button>`;
  }).join('')}</div>` : ''}
    <div class="mk-chart" id="mk-chart" tabindex="0" role="img" aria-label="${esc(`${c.item.name}: ${fmtNum(first.v)} → ${fmtNum(last.v)} ${unit}, ${histDate(first.t)} – ${histDate(last.t)}`)}"></div>
    ${old.length ? `<section class="mk-olds"><h3>${L(`Wie es in früheren Ligen ab Tag ${today + 1} weiterging`, `What happened after day ${today + 1} in earlier leagues`)}</h3>${old.map((o) => outlook(o, today)).join('')}
      <p class="muted small">${L('Nur ein Anhaltspunkt: Patches, neue Mechaniken und die Spielerzahl ändern sich von Liga zu Liga.', 'Only a rough guide: patches, new mechanics and player numbers change from league to league.')}</p></section>`
    : c.old.length ? `<p class="muted small">${c.old.every((o) => o.failed) ? L('Die Werte früherer Ligen konnten nicht geladen werden.', 'Could not load the values of earlier leagues.') : L('poe.ninja hat zu diesem Item keine Werte aus früheren Ligen.', 'poe.ninja has no values from earlier leagues for this item.')}</p>` : ''}
    <details class="mk-htable"><summary>${L('Als Tabelle', 'As a table')}</summary><div><table class="lv-table"><thead><tr><th>${L('Tag', 'Day')}</th><th>${L('Preis', 'Price')} (${unit})</th><th>${L('Volumen', 'Volume')} (${unit})</th></tr></thead><tbody>
      ${pts.slice().reverse().map((x) => `<tr><td>${histDate(x.t, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>${fmtNum(x.v)}</td><td>${fmtNum(x.vol)}</td></tr>`).join('')}</tbody></table></div></details>
    <p class="muted small">${esc(c.league)} · ${L('Quelle: poe.ninja, ein Wert pro Tag.', 'Source: poe.ninja, one value per day.')}${main !== c.unit ? ` ${L(`Wird am meisten gegen ${UNITS[main] || main} gehandelt, hier mit dem Kurs des jeweiligen Tages in ${unit} umgerechnet. Die Prozentzahl in der Liste gilt für ${UNITS[main] || main} und kann deshalb abweichen.`, `Mostly traded for ${UNITS[main] || main}, converted to ${unit} here at each day’s rate. The percentage in the list is measured in ${UNITS[main] || main}, so it can differ.`)}` : ''}</p>`;
  const el = $('#mk-chart');
  HIST.ro?.disconnect();
  HIST.ro = new ResizeObserver(() => { if (el.isConnected && Math.abs(el.clientWidth - (el._w || 0)) > 1) histChart(el, pts, unit, lines); });
  HIST.ro.observe(el);
  histChart(el, pts, unit, lines);
}

/** „runde“ Schritte für die Wert-Achse */
function niceTicks(lo, hi, n) {
  const raw = (hi - lo) / n || Math.abs(hi) / n || 1, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw * 0.999), out = [];
  for (let k = Math.floor(lo / step + 1e-9); ; k++) { out.push(+(k * step).toPrecision(12)); if (k * step >= hi - step * 1e-9) return out; }
}

/** lines = frühere Ligen [{name, color, pts}] → Achse zählt Liga-Tage statt Daten */
function histChart(el, pts, unit, lines = []) {
  const W = el._w = el.clientWidth, H = W < 480 ? 190 : 250, VH = 46, top = 10, gap = 34, cmp = lines.length > 0;
  const every = [...lines.flatMap((l) => l.pts), ...pts], vals = every.map((p) => p.v), lo = Math.min(...vals), hi = Math.max(...vals);
  const ticks = niceTicks(lo < hi * 0.5 ? 0 : lo, hi, 4), y0 = ticks[0], y1 = ticks.at(-1) > y0 ? ticks.at(-1) : y0 + 1;
  const left = Math.max(...ticks.map((t) => fmtNum(t).length)) * 6.6 + 14, right = 12;
  const d0 = cmp ? 0 : pts[0].d, n = Math.max(...every.map((p) => p.d)) - d0 + 1, slot = (W - left - right) / n;   // ein Platz pro Tag, Punkte mittig
  const xd = (d) => left + slot * (d - d0 + 0.5), x = (p) => xd(p.d), y = (v) => top + H - ((v - y0) / (y1 - y0)) * H;
  const vTop = top + H + gap, vMax = Math.max(...pts.map((p) => p.vol)) || 1, bw = Math.min(24, Math.max(1, slot - 2));
  const pathOf = (list) => list.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)} ${y(p.v).toFixed(1)}`).join('');
  const xy = pts.map((p) => [x(p), y(p.v)]), path = pathOf(pts);
  const room = Math.max(2, Math.floor((W - left) / 74));
  const skip = Math.max(1, Math.ceil((cmp ? n : pts.length) / room));
  const step = cmp ? [1, 2, 5, 7, 10, 14, 20, 30, 50, 100].find((k) => k >= skip) || skip : skip;
  const labels = cmp ? Array.from({ length: n }, (_, d) => d).filter((d) => d === 0 || (d + 1) % step === 0).filter((d) => d === 0 || d >= step * 0.6).map((d) => [xd(d), `${L('Tag', 'Day')} ${d + 1}`])
    : pts.filter((_, i) => (pts.length - 1 - i) % step === 0).map((p) => [x(p), histDate(p.t)]);
  // Haltepunkte fürs Ablesen: jeder Tag, an dem es irgendeinen Wert gibt
  const all = [{ name: HIST.cur.league, color: 'var(--gold)', pts }, ...lines];
  const stops = [...new Set(every.map((p) => p.d))].sort((a, b) => a - b).map((d) => ({ d, hits: all.map((l) => ({ l, p: l.pts.find((p) => p.d === d) })).filter((h) => h.p) }));
  el.innerHTML = `<svg width="${W}" height="${vTop + VH + 18}" aria-hidden="true">
      ${ticks.map((t) => `<line class="grid" x1="${left}" x2="${W - right}" y1="${y(t)}" y2="${y(t)}"/><text x="${left - 8}" y="${y(t) + 4}" text-anchor="end">${t ? fmtNum(t) : 0}</text>`).join('')}
      ${labels.map(([a, t]) => `<text x="${Math.min(a, W - 22)}" y="${top + H + 18}" text-anchor="middle">${t}</text>`).join('')}
      ${lines.map((l) => `<path class="line old" style="stroke:${l.color}" d="${pathOf(l.pts)}"/>`).join('')}
      <path class="area" d="${path}L${xy.at(-1)[0].toFixed(1)} ${top + H}L${xy[0][0].toFixed(1)} ${top + H}Z"/><path class="line" d="${path}"/>
      ${slot >= 22 || pts.length === 1 ? xy.map(([a, b]) => `<circle class="dot" cx="${a}" cy="${b}" r="4"/>`).join('') : ''}
      <line class="grid" x1="${left}" x2="${W - right}" y1="${vTop + VH}" y2="${vTop + VH}"/>
      ${pts.map((p) => { const h = p.vol > 0 ? Math.max(1, (p.vol / vMax) * VH) : 0, r = Math.min(4, h, bw / 2), a = x(p) - bw / 2, b = vTop + VH; return h ? `<path class="vol" d="M${a} ${b}v${-(h - r)}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>` : ''; }).join('')}
      <text x="${left}" y="${vTop + VH + 15}">${L('Handelsvolumen', 'Trade volume')}</text>
      <g class="cross" hidden><line y1="${top}" y2="${vTop + VH}"/>${all.map(() => '<circle r="5"/>').join('')}</g></svg>
    <div class="mk-tip" hidden></div>`;
  el.style.height = `${vTop + VH + 18}px`;
  const cross = $('.cross', el), tip = $('.mk-tip', el);
  const show = (i) => {
    el._i = i;
    const on = i != null;
    cross.toggleAttribute('hidden', !on); tip.hidden = !on;
    if (!on) return;
    const { d, hits } = stops[i], a = xd(d), b = Math.min(...hits.map((h) => y(h.p.v))), p = hits[0].p;
    $('line', cross).setAttribute('x1', a); $('line', cross).setAttribute('x2', a);
    [...cross.querySelectorAll('circle')].forEach((k, n) => {
      const h = hits[n];
      k.style.display = h ? '' : 'none';
      if (h) { k.setAttribute('cx', a); k.setAttribute('cy', y(h.p.v)); k.style.fill = h.l.color; }
    });
    tip.innerHTML = cmp ? `<b>${L('Tag', 'Day')} ${d + 1}</b>${hits.map((h) => `<span><i style="background:${h.l.color}"></i>${esc(h.l.name)}: <strong>${fmtNum(h.p.v)}</strong></span>`).join('')}<span class="muted">${unit}</span>`
      : `<b>${fmtNum(p.v)} ${unit}</b><span>${histDate(p.t, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span><span>${L('Volumen', 'Volume')}: ${fmtNum(p.vol)}</span>`;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = `${a + 14 + w > W ? Math.max(0, a - 14 - w) : a + 14}px`;
    tip.style.top = `${Math.min(Math.max(0, b - h / 2), top + H - h)}px`;
  };
  const at = (ev) => {
    const px = ev.clientX - el.getBoundingClientRect().left;
    show(stops.reduce((best, s, i) => (Math.abs(xd(s.d) - px) < Math.abs(xd(stops[best].d) - px) ? i : best), 0));
  };
  el.onpointermove = el.onpointerdown = at;
  el.onpointerleave = (ev) => { if (ev.pointerType === 'mouse') show(null); };   // Finger: Anzeige bleibt nach dem Loslassen stehen
  el.onblur = () => show(null);
  el.onkeydown = (ev) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
    if (!d || ev.altKey) return;
    ev.preventDefault();
    show(el._i == null ? stops.findIndex((s) => s.d === pts.at(-1).d) : Math.min(stops.length - 1, Math.max(0, el._i + d)));
  };
}

Object.assign(ACTIONS, {
  'market-open': (a) => openHistory(a.dataset.key),
  'hist-unit': (a) => { HIST.cur.unit = a.dataset.unit; drawHistory(); },
  'hist-range': (a) => { HIST.cur.range = HIST.cur.cmpRange = +a.dataset.range; drawHistory(); },
  'hist-league': (a) => {
    const on = [...document.querySelectorAll('[data-action="hist-league"].on')].map((b) => b.dataset.name), n = a.dataset.name;
    HIST.show = on.includes(n) ? on.filter((x) => x !== n) : [...on, n]; drawHistory();
  },
  'hist-fav': () => { ACTIONS['market-fav']({ dataset: { key: HIST.cur.key } }); histStar(); },
});
