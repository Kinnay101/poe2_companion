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

async function loadLeagues() {
  if (MARKET.leagues) return;
  const r = await fetch('api/market/leagues');
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  MARKET.leagues = j.leagues; MARKET.types = j.types;
  if (!j.types.some((t) => t.type === MARKET.type)) MARKET.type = 'Currency';
}

async function loadPrices(type, force = false) {
  await loadLeagues();
  const key = `${marketLeague()}|${type}`;
  const hit = MARKET.cache[key];
  if (hit && !force && Date.now() - hit.at < 15 * 60 * 1000) return hit.data;
  const r = await fetch(`api/market?league=${encodeURIComponent(marketLeague())}&type=${type}`);
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  MARKET.cache[key] = { at: Date.now(), data: j };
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
    const d = MARKET.cache[`${marketLeague()}|${t.type}`]?.data;
    if (d) out.push(...d.items.map((i) => ({ ...i, cat: L(t.de, t.en), catType: t.type })));
  }
  return out;
}

function marketPage(el) {
  const unit = D.settings.marketUnit || 'divine';
  const types = MARKET.types || FALLBACK_TYPES;
  const key = `${marketLeague()}|${MARKET.type}`;
  const data = MARKET.cache[key]?.data;
  const sort = marketSort();
  const all = MARKET.all && MARKET.search.trim();
  const tools = `
    <select class="select" data-change="market-league" title="${L('Liga', 'League')}">
      ${(MARKET.leagues || [{ name: marketLeague() }]).map((l) => `<option ${l.name === marketLeague() ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>
    <div class="seg">${Object.entries(UNITS).map(([k, label]) => `<button class="${unit === k ? 'on' : ''}" data-action="market-unit" data-unit="${k}">${label}</button>`).join('')}</div>
    <button class="btn btn-sm" data-action="market-refresh" title="${L('Neu laden', 'Reload')}">${icon('refresh')}</button>`;
  const th = (k, label, cls = '') => `<th class="sortable ${cls} ${sort.k === k ? 'on' : ''}" data-action="market-sort" data-key="${k}">${label}${sort.k === k ? `<span class="dir">${sort.d < 0 ? '▼' : '▲'}</span>` : ''}</th>`;
  let body;
  if (MARKET.error) body = emptyBox(L('Preise konnten nicht geladen werden', 'Could not load prices'), esc(MARKET.error), false);
  else if (!data && !all) body = `<div class="loading-box"><span class="spinner"></span>${L('Lade Preise von poe.ninja …', 'Loading prices from poe.ninja …')}</div>`;
  else {
    const q = MARKET.search.toLowerCase().trim();
    const src = all ? allItems() : data.items;
    const rates = (data || Object.values(MARKET.cache).find((c) => c.data?.rates)?.data || {}).rates || {};
    const ref = { rates };
    let items = src.filter((i) => !q || i.name.toLowerCase().includes(q));
    const hidden = D.settings.marketLiquid ? items.filter((i) => (i.volume || 0) < LOW_VOLUME).length : 0;
    if (D.settings.marketLiquid) items = items.filter((i) => (i.volume || 0) >= LOW_VOLUME);
    items = sortItems(items);
    const tip = (v) => v == null ? '' : Object.entries(UNITS).filter(([k]) => k !== unit).map(([k, n]) => `${fmtNum(inUnit(v, ref, k))} ${n}`).join(' · ');
    const fetched = data?.fetched;
    body = `<div class="rate-strip">
        <span>1 Divine = <b>${fmtNum(rates.exalted)}</b> Exalted</span><span>1 Divine = <b>${fmtNum(rates.chaos)}</b> Chaos</span>
        <span class="muted">${L('Quelle', 'Source')}: poe.ninja${fetched ? ` · ${new Date(fetched * 1000).toLocaleTimeString(LOCALE(), { hour: '2-digit', minute: '2-digit' })}` : ''}</span></div>
      ${MARKET.loadingAll ? `<div class="loading-box"><span class="spinner"></span>${L('Lade alle Kategorien …', 'Loading all categories …')}</div>` : ''}
      <div class="market-count muted">${items.length} ${L('Einträge', 'items')}${hidden ? ` · ${hidden} ${L('wenig gehandelte ausgeblendet', 'rarely traded hidden')}` : ''}</div>
      <div class="table-wrap"><table class="price-table"><thead><tr><th></th>${th('name', L('Name', 'Name'))}${all ? `<th>${L('Kategorie', 'Category')}</th>` : ''}
        ${th('value', `${L('Wert', 'Value')} (${UNITS[unit]})`, 'num')}${th('change', L('7 Tage', '7 days'), 'num')}${th('volume', L('Volumen', 'Volume'), 'num')}</tr></thead><tbody>
        ${items.map((i) => `<tr>
          <td class="ic">${i.image ? `<img src="${esc(marketImg(i.image))}" alt="" loading="lazy">` : ''}</td>
          <td>${esc(i.name)}</td>${all ? `<td class="muted"><a href="#" data-action="market-type" data-type="${esc(i.catType)}">${esc(i.cat)}</a></td>` : ''}
          <td class="num" title="${tip(i.value)}"><b>${fmtNum(inUnit(i.value, ref, unit))}</b></td>
          <td class="num chg ${i.change >= 0 ? 'up' : 'down'}">${sparkSVG(i.spark)}${i.change != null ? `${i.change > 0 ? '+' : ''}${fmtNum(i.change)} %` : ''}</td>
          <td class="num muted" title="${L('Gehandelt in den letzten 24 Std.', 'Traded in the last 24 h')}">${fmtNum(inUnit(i.volume, ref, unit))}</td></tr>`).join('')}
      </tbody></table></div>${items.length ? '' : emptyBox(L('Nichts gefunden', 'Nothing found'), '', false)}`;
  }
  el.innerHTML = pageHead(L('Preise', 'Prices'), `${L('Liga', 'League')}: <b>${esc(marketLeague())}</b> · ${L('Kurse von poe.ninja, alle 15 Minuten aktualisiert.', 'Rates from poe.ninja, refreshed every 15 minutes.')}`, tools)
    + `<div class="chip-row">${types.map((t) => `<button class="chip ${t.type === MARKET.type && !all ? 'on' : ''}" data-action="market-type" data-type="${esc(t.type)}">${esc(L(t.de, t.en))}</button>`).join('')}</div>
       <div class="market-bar">
         <label class="search inline-search">${icon('search')}<input id="market-search" placeholder="${MARKET.all ? L('In allen Kategorien suchen …', 'Search all categories …') : L('In dieser Kategorie suchen …', 'Search this category …')}" value="${esc(MARKET.search)}"></label>
         <label class="toggle"><input type="checkbox" data-change="market-all" ${MARKET.all ? 'checked' : ''}><span class="knob"></span>${L('Alle Kategorien', 'All categories')}</label>
         <label class="toggle"><input type="checkbox" data-change="market-liquid" ${D.settings.marketLiquid ? 'checked' : ''}><span class="knob"></span>${L('Wenig gehandelte ausblenden', 'Hide rarely traded')}</label>
         <select class="select" data-change="market-sort" title="${L('Sortieren nach', 'Sort by')}">
           ${Object.entries(SORT_KEYS).map(([k, f]) => `<option value="${k}" ${sort.k === k ? 'selected' : ''}>${L('Sortieren', 'Sort')}: ${f()}</option>`).join('')}</select>
         <button class="btn btn-sm" data-action="market-dir" title="${sort.d < 0 ? L('Absteigend', 'Descending') : L('Aufsteigend', 'Ascending')}">${sort.d < 0 ? '▼' : '▲'}</button>
       </div>`
    + body;
  const input = $('#market-search', el);
  input.addEventListener('input', () => {
    MARKET.search = input.value; const pos = input.selectionStart;
    if (MARKET.all && MARKET.search.trim()) loadAll();
    marketPage(el); const i2 = $('#market-search', el); i2.focus(); i2.setSelectionRange(pos, pos);
  });
}

// alle Kategorien der Liga laden (für die Suche über alles); einzeln zwischengespeichert
async function loadAll() {
  if (MARKET.loadingAll) return;
  await loadLeagues();
  const missing = (MARKET.types || []).filter((t) => !MARKET.cache[`${marketLeague()}|${t.type}`]);
  if (!missing.length) return;
  MARKET.loadingAll = true;
  await Promise.all(missing.map((t) => loadPrices(t.type).catch(() => null)));
  MARKET.loadingAll = false;
  if (view.type === 'prices' && !query) {
    const el = $('#content'), active = document.activeElement?.id === 'market-search';
    const pos = $('#market-search')?.selectionStart;
    marketPage(el);
    if (active) { const i2 = $('#market-search', el); i2.focus(); i2.setSelectionRange(pos, pos); }
  }
}

async function showMarket(force = false) {
  MARKET.error = null;
  if (view.type === 'prices') marketPage($('#content'));
  try { await loadPrices(MARKET.type, force); }
  catch (err) { MARKET.error = err.message; }
  if (view.type === 'prices' && !query) marketPage($('#content'));
  else if (view.type === 'home' && !query) renderContent();
}

PAGES.prices = { mount: (el) => { marketPage(el); showMarket(); }, update: marketPage };

Object.assign(ACTIONS, {
  'market-type': (a, ev) => { ev?.preventDefault?.(); MARKET.type = a.dataset.type; MARKET.search = ''; MARKET.all = false; showMarket(); },
  'market-sort': (a) => {
    const k = a.dataset.key, s = marketSort();
    D.settings.marketSort = { k, d: s.k === k ? -s.d : (k === 'name' ? 1 : -1) };
    persist(); marketPage($('#content'));
  },
  'market-dir': () => { const s = marketSort(); D.settings.marketSort = { k: s.k, d: -s.d }; persist(); marketPage($('#content')); },
  'market-unit': (a) => { D.settings.marketUnit = a.dataset.unit; persist(); marketPage($('#content')); },
  'market-refresh': () => showMarket(true),
});
document.addEventListener('change', (ev) => {
  if (ev.target.matches('[data-change="market-league"]')) {
    D.settings.marketLeague = ev.target.value; persist(); showMarket();
    if (MARKET.all) loadAll();
  } else if (ev.target.matches('[data-change="market-sort"]')) {
    const k = ev.target.value;
    D.settings.marketSort = { k, d: k === 'name' ? 1 : -1 }; persist(); marketPage($('#content'));
  } else if (ev.target.matches('[data-change="market-liquid"]')) {
    D.settings.marketLiquid = ev.target.checked; persist(); marketPage($('#content'));
  } else if (ev.target.matches('[data-change="market-all"]')) {
    MARKET.all = ev.target.checked; marketPage($('#content'));
    if (MARKET.all) loadAll();
    $('#market-search')?.focus();
  }
});

HOME_WIDGETS.push(() => {
  const data = MARKET.cache[`${marketLeague()}|Currency`]?.data;
  if (!data) return '';
  const pick = (id) => data.items.find((i) => i.id === id);
  const rows = ['divine', 'exalted', 'chaos'].map(pick).filter(Boolean);
  return `<div class="widget" data-action="nav" data-type="prices">
    <div class="widget-head">${icon('coins')}${L('Kurse', 'Rates')} · ${esc(marketLeague())}</div>
    <b>1 Divine = ${fmtNum(data.rates?.exalted)} Exalted</b>
    <small>1 Divine = ${fmtNum(data.rates?.chaos)} Chaos</small>
    <div class="widget-icons">${rows.map((i) => i.image ? `<img src="${esc(marketImg(i.image))}" alt="${esc(i.name)}" title="${esc(i.name)}">` : '').join('')}</div>
  </div>`;
});

// Kurse für die Übersicht im Hintergrund laden und alle 15 Minuten auffrischen
(function refreshRates() {
  const run = () => { if (D) loadPrices('Currency').then(() => { if (view.type === 'home' && !query && !$('#modal-root').children.length) renderContent(); }).catch(() => {}); };
  setTimeout(run, 1500);
  setInterval(run, 15 * 60 * 1000);
})();
