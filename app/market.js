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
  const r = await fetch('/api/market/leagues');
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
  const r = await fetch(`/api/market?league=${encodeURIComponent(marketLeague())}&type=${type}`);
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

function marketPage(el) {
  const unit = D.settings.marketUnit || 'divine';
  const types = MARKET.types || FALLBACK_TYPES;
  const key = `${marketLeague()}|${MARKET.type}`;
  const data = MARKET.cache[key]?.data;
  const tools = `
    <select class="select" data-change="market-league" title="${L('Liga', 'League')}">
      ${(MARKET.leagues || [{ name: marketLeague() }]).map((l) => `<option ${l.name === marketLeague() ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select>
    <div class="seg">${Object.entries(UNITS).map(([k, label]) => `<button class="${unit === k ? 'on' : ''}" data-action="market-unit" data-unit="${k}">${label}</button>`).join('')}</div>
    <button class="btn btn-sm" data-action="market-refresh" title="${L('Neu laden', 'Reload')}">${icon('refresh')}</button>`;
  let body;
  if (MARKET.error) body = emptyBox(L('Preise konnten nicht geladen werden', 'Could not load prices'), esc(MARKET.error), false);
  else if (!data) body = `<div class="loading-box"><span class="spinner"></span>${L('Lade Preise von poe.ninja …', 'Loading prices from poe.ninja …')}</div>`;
  else {
    const q = MARKET.search.toLowerCase();
    const items = data.items.filter((i) => !q || i.name.toLowerCase().includes(q)).sort((a, b) => (b.value || 0) - (a.value || 0));
    const rates = data.rates || {};
    body = `<div class="rate-strip">
        <span>1 Divine = <b>${fmtNum(rates.exalted)}</b> Exalted</span><span>1 Divine = <b>${fmtNum(rates.chaos)}</b> Chaos</span>
        <span class="muted">${L('Quelle', 'Source')}: poe.ninja · ${new Date(data.fetched * 1000).toLocaleTimeString(LOCALE(), { hour: '2-digit', minute: '2-digit' })}</span></div>
      <div class="table-wrap"><table class="price-table"><thead><tr><th></th><th>${L('Name', 'Name')}</th><th class="num">${L('Wert', 'Value')} (${UNITS[unit]})</th>
        <th class="num">${L('7 Tage', '7 days')}</th><th class="num">${L('Volumen', 'Volume')}</th></tr></thead><tbody>
        ${items.map((i) => `<tr>
          <td class="ic">${i.image ? `<img src="${esc(i.image)}" alt="" loading="lazy">` : ''}</td>
          <td>${esc(i.name)}</td>
          <td class="num"><b>${fmtNum(inUnit(i.value, data, unit))}</b></td>
          <td class="num chg ${i.change >= 0 ? 'up' : 'down'}">${sparkSVG(i.spark)}${i.change != null ? `${i.change > 0 ? '+' : ''}${fmtNum(i.change)} %` : ''}</td>
          <td class="num muted">${fmtNum(inUnit(i.volume, data, unit))}</td></tr>`).join('')}
      </tbody></table></div>${items.length ? '' : emptyBox(L('Nichts gefunden', 'Nothing found'), '', false)}`;
  }
  el.innerHTML = pageHead(L('Preise', 'Prices'), `${L('Liga', 'League')}: <b>${esc(marketLeague())}</b> · ${L('Kurse von poe.ninja, alle 15 Minuten aktualisiert.', 'Rates from poe.ninja, refreshed every 15 minutes.')}`, tools)
    + `<div class="chip-row">${types.map((t) => `<button class="chip ${t.type === MARKET.type ? 'on' : ''}" data-action="market-type" data-type="${esc(t.type)}">${esc(L(t.de, t.en))}</button>`).join('')}</div>
       <label class="search inline-search">${icon('search')}<input id="market-search" placeholder="${L('In dieser Kategorie suchen …', 'Search this category …')}" value="${esc(MARKET.search)}"></label>`
    + body;
  const input = $('#market-search', el);
  input.addEventListener('input', () => { MARKET.search = input.value; const pos = input.selectionStart; marketPage(el); const i2 = $('#market-search', el); i2.focus(); i2.setSelectionRange(pos, pos); });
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
  'market-type': (a) => { MARKET.type = a.dataset.type; MARKET.search = ''; showMarket(); },
  'market-unit': (a) => { D.settings.marketUnit = a.dataset.unit; persist(); marketPage($('#content')); },
  'market-refresh': () => showMarket(true),
});
document.addEventListener('change', (ev) => {
  if (ev.target.matches('[data-change="market-league"]')) {
    D.settings.marketLeague = ev.target.value; persist(); showMarket();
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
    <div class="widget-icons">${rows.map((i) => i.image ? `<img src="${esc(i.image)}" alt="${esc(i.name)}" title="${esc(i.name)}">` : '').join('')}</div>
  </div>`;
});

// Kurse für die Übersicht im Hintergrund laden und alle 15 Minuten auffrischen
(function refreshRates() {
  const run = () => { if (D) loadPrices('Currency').then(() => { if (view.type === 'home' && !query && !$('#modal-root').children.length) renderContent(); }).catch(() => {}); };
  setTimeout(run, 1500);
  setInterval(run, 15 * 60 * 1000);
})();
