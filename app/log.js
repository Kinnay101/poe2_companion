'use strict';
/* Spielprotokoll: liest über den Server die Client.txt von PoE2 mit (nur lesen). */

const LOG = { status: null, state: null, events: [], lastId: 0, loaded: false, tab: 'feed', seenTrade: 0 };
const dismissed = new Set(JSON.parse(localStorage.getItem('poe2c.dismissedTrades') || '[]'));

const tradeKey = (e) => `${e.t}|${e.who}|${e.item}`;
const parseT = (t) => new Date(t);
const timeOf = (t) => parseT(t).toLocaleTimeString(LOCALE(), { hour: '2-digit', minute: '2-digit' });
const dayOf = (t) => parseT(t).toLocaleDateString(LOCALE(), { weekday: 'long', day: '2-digit', month: '2-digit' });

function dur(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '–';
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${String(m).padStart(2, '0')} min` : m ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s % 60} s`;
}
function ago(t) {
  const ms = Date.now() - parseT(t);
  const d = dur(ms).replace(/ \d+ s$/, '');
  return ms < 60000 ? L('gerade eben', 'just now') : L(`vor ${d}`, `${d} ago`);
}

async function pollLog() {
  if (window.STATIC) return;   // Handy/Web: kein Spielprotokoll
  try {
    const r = await fetch('api/log?since=' + LOG.lastId);
    const j = await r.json();
    const reset = j.lastId < LOG.lastId;   // Server hat neu eingelesen
    if (reset) { LOG.events = []; LOG.lastId = 0; return pollLog(); }
    const fresh = LOG.loaded ? j.events : [];
    LOG.events = LOG.events.concat(j.events).slice(-3000);
    LOG.status = j.status; LOG.state = j.state; LOG.lastId = j.lastId;
    if (!LOG.loaded) { LOG.loaded = true; LOG.seenTrade = j.lastId; }
    for (const e of fresh) {
      if (e.type === 'whisper' && e.dir === 'in' && e.trade) {
        toast(L(`Handelsanfrage von ${e.who}: ${e.item} für ${e.price}`, `Trade request from ${e.who}: ${e.item} for ${e.price}`), { label: L('/invite kopieren', 'Copy /invite'), ms: 15000, fn: () => copyCmd(`/invite ${e.who}`) });
      }
    }
    if (j.events.length || !LOG.rendered) refreshLogViews();
  } catch { /* Server kurz weg – syncCheck zeigt das an */ }
}

function refreshLogViews() {
  LOG.rendered = true;
  if (!D) return;
  if (!$('#modal-root').children.length && !query) {
    if (view.type === 'log') renderLog($('#content'));
    else if (view.type === 'home') renderContent();
    else if (view.type === 'builds' && typeof updateBuildLog === 'function') updateBuildLog();
    else if (view.type === 'campaign') CAMPAIGN.update();
  }
  renderSidebar();
}

(function loop() {
  const fast = !document.hidden && ['log', 'home', 'campaign'].includes(view.type);
  pollLog().finally(() => setTimeout(loop, fast ? 1500 : 8000));
})();
setInterval(() => $$('[data-since]').forEach((el) => { el.textContent = dur(Date.now() - parseT(el.dataset.since)); }), 1000);

async function copyCmd(text) {
  try { await navigator.clipboard.writeText(text); toast(L(`„${text}“ kopiert – im Spiel mit Strg+V einfügen`, `“${text}” copied – paste it in game with Ctrl+V`)); }
  catch { toast(L('Kopieren nicht möglich', 'Copying failed')); }
}

/* ---------------------------------------------------------- Auswertung */
/* Charaktere aus dem ganzen Log (Server: Spielzeit, Tode, Level, Akte). LOG.chars = eigene + die anderer Rechner (`host` gesetzt):
   - aus dem Projektordner, wenn der in OneDrive liegt (cache/logchars-<Rechner>.json, liefert der Server als `others`)
   - aus dem Konto (Tabelle companion_logs, supabase/log.sql): der Spiele-PC lädt seine Zusammenfassung hoch, Laptop/Handy lesen sie. */
const LOGS_KEY = 'poe2c.logs', CLOUD_EVERY = 5 * 60e3;
let charsAt = 0, charsId = -1, charsBusy = false, localChars = null, cloudAt = 0;
const newest = (chars) => chars.reduce((m, c) => (c.last > m ? c.last : m), '');
const charsSig = (chars) => chars.map((c) => [c.name, c.level, c.last, c.played, c.deaths, c.acts?.length, c.points?.length].join('|')).sort().join('\n');
/** Spielprotokoll auf diesem Gerät? (sonst nur die Charaktere anderer Rechner) */
const logHere = () => !window.STATIC && (!LOG.status || LOG.status.found);

/** Stand aus dem Konto [{host, chars}], gemerkt für sofortige Anzeige und offline */
function cloudLogs() {
  try { const c = JSON.parse(localStorage.getItem(LOGS_KEY)); return CLOUD.user && c?.uid === CLOUD.user.id ? c.rows : []; } catch { return []; }
}
function mergeChars() {
  const hosts = new Map(Object.entries(localChars?.others || {}));
  for (const r of cloudLogs()) {
    if (r.host !== localChars?.host && Array.isArray(r.chars) && newest(r.chars) > newest(hosts.get(r.host) || [])) hosts.set(r.host, r.chars);
  }
  const by = new Map((localChars?.chars || []).map((c) => [c.name, c]));
  for (const [host, chars] of hosts) for (const c of chars) if (!by.has(c.name) || (c.last || '') > (by.get(c.name).last || '')) by.set(c.name, { ...c, host });
  const list = [...by.values()].sort((x, y) => String(y.last || '').localeCompare(String(x.last || '')));
  if (JSON.stringify(list) === JSON.stringify(LOG.chars || null)) return;
  LOG.chars = list;
  if ($('#modal-root').children.length || query) return;
  if (view.type === 'log') renderLog($('#content'));
  else if (view.type === 'builds') drawBuildLog();
  else if (view.type === 'campaign') CAMPAIGN.update();
}

/** Charaktere laden und neu zeichnen, wenn sich etwas geändert hat. Vom Server höchstens alle 10 s und nur nach neuen Zeilen, Konto alle 5 Min. */
async function loadChars() {
  if (charsBusy) return;
  const t = Date.now();
  const local = !window.STATIC && LOG.status && t - charsAt >= 10000 && (!localChars || charsId !== LOG.lastId || t - charsAt > CLOUD_EVERY);
  const cloud = CLOUD.user && t - cloudAt > CLOUD_EVERY && (window.STATIC || localChars || local);
  if (!local && !cloud) return;
  charsBusy = true;
  try {
    if (local) {
      charsAt = t;
      const id = LOG.lastId, r = await fetch('api/log/chars'), j = await r.json();
      if (r.ok) { localChars = j; charsId = id; mergeChars(); }
    }
    if (cloud) { cloudAt = t; await syncLogs(); }
  } catch { /* offline oder Tabelle fehlt noch → es bleibt beim letzten Stand */ }
  finally { charsBusy = false; mergeChars(); }
}
async function syncLogs() {
  const uid = CLOUD.user.id;
  const rows = await CLOUD.rest('companion_logs?select=host,chars') || [];
  if (CLOUD.user?.id !== uid) return;
  const up = async (host, chars) => {
    await CLOUD.rpc('companion_log_save', { p_host: host, p_chars: chars });
    const row = rows.find((r) => r.host === host);
    if (row) row.chars = chars; else rows.push({ host, chars });
  };
  const at = (host) => rows.find((r) => r.host === host)?.chars || [];
  try {
    if (localChars?.host && localChars.chars.length && charsSig(localChars.chars) !== charsSig(at(localChars.host))) await up(localChars.host, localChars.chars);
    // Dateien anderer Rechner aus OneDrive nur, wenn im Konto nichts Neueres steht
    for (const [host, chars] of Object.entries(localChars?.others || {})) if (newest(chars) > newest(at(host))) await up(host, chars);
  } finally {
    try { localStorage.setItem(LOGS_KEY, JSON.stringify({ uid, rows })); } catch { /* voll */ }
  }
}
setTimeout(loadChars, 6000);
setInterval(loadChars, 60e3);   // auch ohne offene Protokoll-Seite, damit der Spiele-PC sein Protokoll ins Konto bringt

const hostNote = (c) => c?.host ? `<p class="muted small">${L('Vom Spielprotokoll auf', 'From the game log on')} ${esc(c.host)}${c.last ? ` · ${L('zuletzt gespielt', 'last played')} ${fmtDate(c.last)}` : ''}</p>` : '';
const noLogHint = () => emptyBox(L('Noch kein Spielprotokoll vorhanden', 'No game log available yet'),
  L('Auf diesem Gerät gibt es keine Log-Datei von PoE 2. Öffne den Companion auf deinem Spiele-PC und melde dich dort mit demselben Konto an – dann erscheinen deine Charaktere hier nach ein paar Minuten.', 'There is no PoE 2 log file on this device. Open the companion on your gaming PC and sign in with the same account there – your characters will then show up here after a few minutes.'), false);
const findChar = (name) => (LOG.chars || []).find((c) => c.name === name) || null;

/** Akte eines Charakters als Tabelle: Spielzeit (Balken), Level von–bis, Tode, fertig am; unten die Summe */
function actTable(c) {
  if (!c?.acts?.length) return `<p class="muted small">${L('Noch keine Akte im Log – sobald der Charakter ein Kampagnen-Gebiet betritt, erscheinen sie hier.', 'No acts in the log yet – they show up once the character enters a campaign zone.')}</p>`;
  const max = Math.max(...c.acts.map((a) => a.played), 1);
  const sum = c.acts.reduce((s, a) => s + a.played, 0), deaths = c.acts.reduce((s, a) => s + a.deaths, 0);
  const rows = c.acts.map((a) => `<tr><td><b>${L('Akt', 'Act')} ${a.act}</b></td>
      <td class="act-time"><span class="act-bar" style="width:${Math.max(3, (a.played / max) * 100).toFixed(1)}%"></span><span>${dur(a.played * 1000)}</span></td>
      <td>${a.lv[0]} → ${a.lv[1]}</td><td>${a.deaths}</td>
      <td class="muted">${a.end ? `${dayOf(a.end)}, ${timeOf(a.end)}` : `<span class="act-open">${L('läuft', 'in progress')}</span>`}</td></tr>`).join('');
  return `<div class="act-wrap"><table class="act-table">
    <thead><tr><th>${L('Akt', 'Act')}</th><th>${L('Spielzeit', 'Play time')}</th><th>Level</th><th>${L('Tode', 'Deaths')}</th><th>${L('Fertig', 'Finished')}</th></tr></thead>
    <tbody>${rows}</tbody>
    <tfoot><tr><td>${c.done ? L('Kampagne', 'Campaign') : L('Bisher', 'So far')}</td><td>${dur(sum * 1000)}</td><td>${c.acts[0].lv[0]} → ${c.acts.at(-1).lv[1]}</td><td>${deaths}</td>
      <td class="muted">${c.done ? `${L('Endgame', 'Endgame')}: ${dayOf(c.done)}, ${timeOf(c.done)}` : ''}</td></tr></tfoot></table></div>
    <p class="muted small">${L('Spielzeit = Zeit, in der das Spiel lief und dieser Charakter aktiv war (aus der Client.txt). Ein Akt zählt vom ersten Betreten bis zum ersten Betreten des nächsten Akts; Zurückgehen später zählt nicht mehr dazu.', 'Play time = time the game was running with this character active (from Client.txt). An act counts from first entering it until first entering the next act; going back later is not counted.')}</p>`;
}

/* ---------------------------------------------------------- Ansicht */
const EV = {
  zone: { ic: 'map', color: '#5b8def' }, level: { ic: 'up', color: '#57c28d' }, death: { ic: 'skull', color: '#e0645f' },
  whisper: { ic: 'chat', color: '#a77bf3' }, trade: { ic: 'coins', color: '#d6a84e' }, session: { ic: 'activity', color: '#7f838c' },
  joined: { ic: 'plus', color: '#7f838c' }, points: { ic: 'star', color: '#d6a84e' },
};

function statusBox() {
  const st = LOG.status;
  if (!st) return `<div class="log-status">${L('Verbinde …', 'Connecting …')}</div>`;
  if (st.found) return `<div class="log-status ok" title="${esc(st.path)}">${icon('check')}<span>${L('Liest mit', 'Reading')}: <code>${esc(st.path)}</code>${st.autodetected ? L(' (automatisch gefunden)', ' (found automatically)') : ''}</span></div>`;
  return `<div class="log-status warn">${icon('x')}<span>${L(`<b>Client.txt nicht gefunden</b> auf diesem Gerät (${esc(st.host)}).
    Ist PoE2 hier installiert? Dann trag den Pfad in den <a href="#" data-action="settings" data-tab="log">Einstellungen</a> ein –`,
    `<b>Client.txt not found</b> on this device (${esc(st.host)}).
    Is PoE2 installed here? Then enter its path in <a href="#" data-action="settings" data-tab="log">Settings</a> –`)}
    ${L('meist', 'usually')} <code>…\\Path of Exile 2\\logs\\Client.txt</code>.</span></div>`;
}

function liveCards() {
  const s = LOG.state || {};
  const deaths = s.session?.deaths ?? 0, lvUps = s.session?.levels ?? 0;
  // Spiel zu (über 30 Min. keine Zeile)? Dann feste Dauer bis zur letzten Zeile statt weiterlaufender Uhr
  const over = s.lastLine && Date.now() - parseT(s.lastLine) > 30 * 60000;
  const ch = findChar(s.character);
  loadChars();
  return `<div class="live-cards">
    <div class="live-card"><span class="lc-label">${L('Charakter', 'Character')}</span>
      <b>${esc(s.character || '–')}</b><small>${s.class ? `${esc(s.class)} · Level ${s.level}${ch ? ` · ${ch.deaths} ${ch.deaths === 1 ? L('Tod', 'death') : L('Tode', 'deaths')} · ${dur(ch.played * 1000)} ${L('gespielt', 'played')}` : ''}` : L('Noch kein Level-Up im Log', 'No level-up in the log yet')}</small></div>
    <div class="live-card"><span class="lc-label">${L('Gebiet', 'Zone')}</span>
      <b>${esc(s.zone || '–')}</b><small>${s.areaLevel ? `${L('Gebietsstufe', 'Area level')} ${s.areaLevel} · ` : ''}${s.zoneSince && !over ? `${L('seit', 'for')} <span data-since="${s.zoneSince}">${dur(Date.now() - parseT(s.zoneSince))}</span>` : ''}</small></div>
    <div class="live-card"><span class="lc-label">${over ? L('Letzte Sitzung', 'Last session') : L('Sitzung', 'Session')}</span>
      <b>${!s.sessionStart ? '–' : over ? dur(parseT(s.lastLine) - parseT(s.sessionStart)) : `<span data-since="${s.sessionStart}">${dur(Date.now() - parseT(s.sessionStart))}</span>`}</b>
      <small>${over ? `${dayOf(s.sessionStart)} · ` : `${L('Seit Spielstart', 'Since game start')}: `}+${lvUps} Level · ${deaths} ${deaths === 1 ? L('Tod', 'death') : L('Tode', 'deaths')}</small></div>
  </div>`;
}

function feedHTML() {
  const list = LOG.events.filter((e) => e.type !== 'joined').slice(-250).reverse();
  if (!list.length) return emptyBox(L('Noch keine Ereignisse', 'No events yet'), L('Sobald du spielst, erscheinen hier Gebiete, Level-Ups, Tode und Nachrichten.', 'Once you play, zones, level-ups, deaths and messages show up here.'), false);
  let html = '', day = '';
  list.forEach((e, i) => {
    const d = dayOf(e.t);
    if (d !== day) { html += `<div class="feed-day">${d}</div>`; day = d; }
    const meta = EV[e.type] || EV.session;
    let text = '';
    if (e.type === 'zone') {
      const next = list[i - 1] && list.slice(0, i).reverse().find((x) => x.type === 'zone' || x.type === 'session');
      text = `<b>${esc(e.zone)}</b>${e.areaLevel ? ` <span class="muted">${L('Stufe', 'Level')} ${e.areaLevel}</span>` : ''}
        ${next ? `<span class="muted"> · ${dur(parseT(next.t) - parseT(e.t))}</span>` : ''}`;
    } else if (e.type === 'level') text = L(`<b>${esc(e.character)}</b>${e.other ? ' (Mitspieler)' : ''} ist jetzt Level <b>${e.level}</b>`, `<b>${esc(e.character)}</b>${e.other ? ' (party member)' : ''} is now level <b>${e.level}</b>`);
    else if (e.type === 'death') text = `<b>${esc(e.character)}</b> ${L('ist gestorben', 'died')}${e.zone ? ` in ${esc(e.zone)}` : ''}`;
    else if (e.type === 'whisper') text = `<span class="muted">${e.dir === 'in' ? L('von', 'from') : L('an', 'to')}</span> <b>${esc(e.who)}</b>: ${esc(e.text)}`;
    else if (e.type === 'trade') text = e.result === 'accepted' ? L('Handel abgeschlossen', 'Trade completed') : L('Handel abgebrochen', 'Trade cancelled');
    else if (e.type === 'points') text = e.what === 'book' ? L('<b>+2</b> Waffenset-Punkte', '<b>+2</b> weapon set skill points') : e.what === 'boon' ? L('<b>+1</b> Waffenset-Punkt', '<b>+1</b> weapon set skill point') : L('<b>+1</b> Passivpunkt', '<b>+1</b> passive skill point');
    else if (e.type === 'session') text = L('Spiel gestartet', 'Game started');
    html += `<div class="feed-row"><span class="feed-time">${timeOf(e.t)}</span>
      <span class="feed-ic" style="--k:${meta.color}">${icon(meta.ic)}</span><span class="feed-text">${text}</span></div>`;
  });
  return `<div class="feed">${html}</div>`;
}

function tradesHTML() {
  const trades = LOG.events.filter((e) => e.type === 'whisper' && e.trade && !dismissed.has(tradeKey(e))).reverse();
  const joined = (e) => LOG.events.some((j) => j.type === 'joined' && j.who === e.who && j.t >= e.t);
  if (!trades.length) return emptyBox(L('Keine offenen Handelsanfragen', 'No open trade requests'), L('Eingehende und ausgehende Kaufanfragen aus dem Chat landen hier.', 'Incoming and outgoing buy requests from chat show up here.'), false);
  return `<div class="trades">${trades.slice(0, 60).map((e) => {
    const incoming = e.dir === 'in';
    const cmds = incoming
      ? [['/invite', `/invite ${e.who}`], ['/tradewith', `/tradewith ${e.who}`], [L('Verkauft', 'Sold'), `@${e.who} sorry, already sold`]]
      : [['/hideout', `/hideout ${e.who}`], [L('Danke', 'Thanks'), `@${e.who} thanks!`]];
    return `<div class="trade-card ${incoming ? 'in' : 'out'}">
      <div class="tc-head"><span class="tc-dir">${incoming ? L('Verkauf', 'Sale') : L('Kauf', 'Buy')}</span>
        <b>${esc(e.who)}</b>${joined(e) ? `<span class="tc-joined">${L('im Gebiet', 'in your area')}</span>` : ''}
        <span class="muted tc-time">${timeOf(e.t)} · ${ago(e.t)}</span>
        <button class="icon-btn" data-action="trade-dismiss" data-key="${esc(tradeKey(e))}" title="${L('Erledigt', 'Done')}">${icon('x')}</button></div>
      <div class="tc-item">${esc(e.item)}</div>
      <div class="tc-price">${icon('coins')}${esc(e.price)}${e.tab != null ? `<span class="muted"> · ${L(`Truhe „${esc(e.tab)}“, links ${e.left}, oben ${e.top}`, `stash “${esc(e.tab)}”, left ${e.left}, top ${e.top}`)}</span>` : ''}</div>
      <div class="tc-actions">${cmds.map(([label, cmd]) => `<button class="btn btn-sm" data-action="copy-cmd" data-cmd="${esc(cmd)}" title="${esc(cmd)}">${icon('copy')}${esc(label)}</button>`).join('')}</div>
    </div>`;
  }).join('')}</div>
  <p class="muted small">${L('Die Buttons kopieren den Befehl nur in die Zwischenablage – im Spiel mit Enter, Strg+V, Enter einfügen. Der Companion schickt selbst nichts ans Spiel.', 'The buttons only copy the command to the clipboard – paste it in game with Enter, Ctrl+V, Enter. The companion never sends anything to the game.')}</p>`;
}

function levelChart(c) {
  const pts = (c.levels || []).map(([t, level]) => ({ t, level }));
  if (pts.length < 2) return '';
  const t0 = +parseT(pts[0].t), t1 = +parseT(pts.at(-1).t);
  const maxL = Math.max(...pts.map((p) => p.level)), minL = Math.min(...pts.map((p) => p.level)) - 1;
  const W = 600, H = 160, x = (t) => ((+parseT(t) - t0) / Math.max(1, t1 - t0)) * (W - 40) + 30, y = (l) => H - 20 - ((l - minL) / Math.max(1, maxL - minL)) * (H - 40);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.level).toFixed(1)}`).join(' ');
  return `<svg class="level-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
    <line x1="30" y1="${H - 20}" x2="${W - 10}" y2="${H - 20}" class="axis"/>
    <text x="4" y="${y(maxL) + 4}">${maxL}</text><text x="4" y="${H - 16}">${minL + 1}</text>
    <path d="${path}" class="line"/>${pts.map((p) => `<circle cx="${x(p.t).toFixed(1)}" cy="${y(p.level).toFixed(1)}" r="2.5"><title>Level ${p.level} – ${timeOf(p.t)}</title></circle>`).join('')}
  </svg>`;
}

/** Kopf mit Zahlen eines Charakters (auch im Build verwendet) */
function charStats(c) {
  return `<div class="char-stats">
    <div class="stat"><b>${dur(c.played * 1000)}</b><span>${L('Spielzeit', 'Play time')}</span></div>
    ${c.campaign != null ? `<div class="stat"><b>${dur(c.campaign * 1000)}</b><span>${L('Kampagne', 'Campaign')}</span></div>` : ''}
    <div class="stat"><b>${c.deaths}</b><span>${L('Tode', 'Deaths')}</span></div></div>`;
}

function charBlock(c) {
  const rows = (c.levels || []).slice().reverse().map(([t, level], i, arr) => {
    const prev = arr[i + 1];
    return `<tr><td>Level ${level}</td><td>${dayOf(t)}, ${timeOf(t)}</td><td class="muted">${prev ? `+${dur(parseT(t) - parseT(prev[0]))}` : ''}</td></tr>`;
  }).join('');
  return `<div class="char-block">
    <div class="char-head"><div><h3>${esc(c.name)}</h3><span class="muted">${esc(c.cls || '')} · Level ${c.level || '–'}${c.last ? ` · ${L('zuletzt', 'last played')} ${dayOf(c.last)}` : ''}${c.host ? ` · ${esc(c.host)}` : ''}</span></div>${charStats(c)}</div>
    ${actTable(c)}
    ${levelChart(c)}
    ${rows ? `<details><summary>${L('Alle Level-Ups', 'All level-ups')}</summary><table class="lv-table">${rows}</table></details>` : ''}
  </div>`;
}

function levelsHTML() {
  loadChars();
  const chars = LOG.chars;
  if (!chars) return `<div class="empty"><span class="spinner"></span>${L('Lade …', 'Loading …')}</div>`;
  if (!chars.length) return emptyBox(L('Noch keine Charaktere im Log', 'No characters in the log yet'), L('Sobald ein Charakter aufsteigt, siehst du hier Spielzeit, Tode und die Zeit pro Akt.', 'Once a character levels up you will see play time, deaths and the time per act here.'), false);
  const recent = chars.slice(0, 3), older = chars.slice(3);
  return recent.map(charBlock).join('')
    + (older.length ? `<details class="char-older"><summary>${L(`${older.length} weitere Charaktere`, `${older.length} more characters`)}</summary>${older.map(charBlock).join('')}</details>` : '');
}

function renderLog(el) {
  const trades = LOG.events.filter((e) => e.type === 'whisper' && e.trade && !dismissed.has(tradeKey(e))).length;
  const tab = LOG.tab;
  if (tab === 'trades') LOG.seenTrade = LOG.lastId;
  const scroll = el.scrollTop;
  if (!logHere()) {   // Laptop/Handy ohne PoE 2: nur die Charaktere vom Spiele-PC
    const some = LOG.chars?.length;
    el.innerHTML = pageHead(L('Spielprotokoll', 'Game log'), L('Deine Charaktere vom Spiele-PC: Spielzeit, Tode und Zeit pro Akt.', 'Your characters from your gaming PC: play time, deaths and time per act.'))
      + (some || !LOG.chars ? levelsHTML() : (window.STATIC ? '' : statusBox()) + noLogHint());
    loadChars();
    el.scrollTop = scroll;
    return;
  }
  el.innerHTML = pageHead(L('Spielprotokoll', 'Game log'), L('Liest die Log-Datei von PoE2 mit – Gebiete, Level-Ups, Tode und Handelsanfragen. Es wird nichts ans Spiel geschickt.', 'Follows the PoE2 log file – zones, level-ups, deaths and trade requests. Nothing is sent to the game.'),
    `<div class="seg">
      <button class="${tab === 'feed' ? 'on' : ''}" data-action="log-tab" data-tab="feed">${L('Verlauf', 'History')}</button>
      <button class="${tab === 'trades' ? 'on' : ''}" data-action="log-tab" data-tab="trades">${L('Handel', 'Trades')}${trades ? ` (${trades})` : ''}</button>
      <button class="${tab === 'levels' ? 'on' : ''}" data-action="log-tab" data-tab="levels">${L('Charaktere', 'Characters')}</button></div>`)
    + statusBox() + liveCards()
    + (tab === 'trades' ? tradesHTML() : tab === 'levels' ? levelsHTML() : feedHTML());
  el.scrollTop = scroll;
}

PAGES.log = {
  mount: renderLog,
  update: renderLog,
  badge: () => LOG.events.filter((e) => e.id > LOG.seenTrade && e.type === 'whisper' && e.dir === 'in' && e.trade).length || '',
};

Object.assign(ACTIONS, {
  'log-tab': (a) => { LOG.tab = a.dataset.tab; renderLog($('#content')); renderSidebar(); },
  'copy-cmd': (a) => copyCmd(a.dataset.cmd),
  'trade-dismiss': (a) => {
    dismissed.add(a.dataset.key);
    localStorage.setItem('poe2c.dismissedTrades', JSON.stringify([...dismissed].slice(-500)));
    renderLog($('#content'));
  },
});

HOME_WIDGETS.push(() => {
  if (window.STATIC) return '';
  const s = LOG.state;
  if (!LOG.status?.found || !s?.lastLine || Date.now() - parseT(s.lastLine) > 6 * 3600 * 1000) return '';
  const open = LOG.events.filter((e) => e.type === 'whisper' && e.dir === 'in' && e.trade && !dismissed.has(tradeKey(e)) && Date.now() - parseT(e.t) < 3600000).length;
  return `<div class="widget" data-action="nav" data-type="log">
    <div class="widget-head">${icon('activity')}${L('Gerade im Spiel', 'In game now')}</div>
    <b>${esc(s.character || L('Unbekannter Charakter', 'Unknown character'))}${s.level ? ` · Level ${s.level}` : ''}</b>
    <small>${esc(s.zone || '')}${s.zoneSince ? ` · ${L('seit', 'for')} <span data-since="${s.zoneSince}">${dur(Date.now() - parseT(s.zoneSince))}</span>` : ''}</small>
    ${open ? `<span class="widget-badge">${open} ${L(open > 1 ? 'Handelsanfragen' : 'Handelsanfrage', open > 1 ? 'trade requests' : 'trade request')}</span>` : ''}
  </div>`;
});

SETTINGS_SECTIONS.push({
  tab: 'log', pc: true,
  html: (s) => {
    const host = LOG.status?.host || '';
    const auto = LOG.status?.autodetected ? LOG.status.path : '';
    return `<label class="field"><span>${L('Client.txt von PoE2', 'PoE2 Client.txt')} <small>(${L('nur für dieses Gerät', 'this device only')}${host ? `: ${esc(host)}` : ''})</small></span>
      <input id="s-logpath" value="${esc(s.logPaths?.[host] || '')}" placeholder="${esc(auto || L('Leer lassen = automatisch suchen', 'Leave empty = search automatically'))}" spellcheck="false">
      <small>${auto ? L(`Automatisch gefunden: <code>${esc(auto)}</code>`, `Found automatically: <code>${esc(auto)}</code>`)
        : LOG.status?.found ? L('Eingetragener Pfad wird benutzt.', 'Using the path entered above.')
        : L('Nicht gefunden. Gesucht wird beim Start und danach alle 30 Sekunden in allen Steam-Bibliotheken und üblichen Ordnern (Program Files, Games, Grinding Gear Games auf C:–H:). Sonst den Pfad zu <code>logs\\Client.txt</code> im Spielordner eintragen.',
          'Not found. The app searches at startup and then every 30 seconds in all Steam libraries and common folders (Program Files, Games, Grinding Gear Games on C:–H:). Otherwise enter the path to <code>logs\\Client.txt</code> in the game folder.')}</small></label>`;
  },
  save: (m, s) => {
    const host = LOG.status?.host;
    if (!host) return;
    const v = $('#s-logpath', m).value.trim().replace(/^"|"$/g, '');
    s.logPaths ||= {};
    if ((s.logPaths[host] || '') === v) return;
    if (v) s.logPaths[host] = v; else delete s.logPaths[host];
    setTimeout(() => fetch('api/log/reload', { method: 'POST' }).then(() => { LOG.events = []; LOG.lastId = 0; LOG.loaded = false; }), 1500);
  },
});
