'use strict';
/* Builds: ein Build = ein Skill-Tree-Plan (D.trees) mit Notizen, Stichworten, Gems und Ausrüstung.
   Item-Bilder und -Namen kommen über den Server von RePoE (aus den Spieldateien ausgelesen). */

ICONS.shield = '<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/>';
ICONS.heart = '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>';
ICONS.down = '<path d="M12 5v14M6 13l6 6 6-6"/>';

let ITEMDB = null;   // { bases, uniques, gems, game }
const BUILDS = { tab: 'overview', set: 1, slot: null, filter: '', cls: '', art: {}, pick: null, embed: null };   // embed: eingebetteter Baum 'tree:<id>' / 'atlas:<id>'

async function loadItems() {
  if (ITEMDB) return ITEMDB;
  try {
    const r = await fetch('api/items');
    if (r.ok) ITEMDB = await r.json();
  } catch { /* offline: ohne Bilder */ }
  return ITEMDB;
}
const artUrl = (art) => art ? itemArtUrl(art) : '';

/* ------------------------------------------------------------ Slots */
const SLOTS = {
  Weapon1: { de: 'Waffe', en: 'Weapon', area: 'wp', set: 1, cls: /Mace|Warstaff|Spear|Bow|Crossbow|Talisman|Sword|Axe|Flail|Dagger|Claw|Staff|Wand|Sceptre|TrapTool/ },
  Offhand1: { de: 'Nebenhand', en: 'Off-hand', area: 'of', set: 1, cls: /Shield|Targe|Buckler|Focus|Quiver|One Hand|Dagger|Claw|Wand|Sceptre|Flail/ },
  Weapon2: { de: 'Waffe (Set 2)', en: 'Weapon (set 2)', area: 'wp', set: 2, cls: null },
  Offhand2: { de: 'Nebenhand (Set 2)', en: 'Off-hand (set 2)', area: 'of', set: 2, cls: null },
  Helm: { de: 'Helm', en: 'Helmet', area: 'hm', cls: /Helmet/ },
  BodyArmour: { de: 'Rüstung', en: 'Body armour', area: 'bd', cls: /Body Armour/ },
  Gloves: { de: 'Handschuhe', en: 'Gloves', area: 'gl', cls: /Gloves/ },
  Boots: { de: 'Stiefel', en: 'Boots', area: 'bt', cls: /Boots/ },
  Amulet: { de: 'Amulett', en: 'Amulet', area: 'am', cls: /Amulet/ },
  Ring: { de: 'Ring links', en: 'Left ring', area: 'r1', cls: /Ring/ },
  Ring2: { de: 'Ring rechts', en: 'Right ring', area: 'r2', cls: /Ring/ },
  Belt: { de: 'Gürtel', en: 'Belt', area: 'bl', cls: /Belt/ },
  Flask1: { de: 'Lebensfläschchen', en: 'Life flask', area: 'f1', cls: /LifeFlask/ },
  Flask2: { de: 'Manafläschchen', en: 'Mana flask', area: 'f2', cls: /ManaFlask/ },
  Charm1: { de: 'Talisman 1', en: 'Charm 1', area: 'c1', cls: /UtilityFlask/ },
  Charm2: { de: 'Talisman 2', en: 'Charm 2', area: 'c2', cls: /UtilityFlask/ },
  Charm3: { de: 'Talisman 3', en: 'Charm 3', area: 'c3', cls: /UtilityFlask/ },
};
SLOTS.Weapon2.cls = SLOTS.Weapon1.cls; SLOTS.Offhand2.cls = SLOTS.Offhand1.cls;
const slotLabel = (k) => SLOTS[k] ? L(SLOTS[k].de, SLOTS[k].en) : k;

/** inventory_id aus Build-Dateien → unser Slot */
function slotKey(sl) {
  const id = String(sl.inventory_id || ''), x = +sl.slot_x || 0;
  const map = { Weapon: 'Weapon1', Weapon1: 'Weapon1', Offhand: 'Offhand1', Offhand1: 'Offhand1', Weapon2: 'Weapon2', Offhand2: 'Offhand2',
    Helm: 'Helm', Helmet: 'Helm', BodyArmour: 'BodyArmour', Body: 'BodyArmour', Gloves: 'Gloves', Boots: 'Boots', Amulet: 'Amulet',
    Ring: 'Ring', Ring1: 'Ring', Ring2: 'Ring2', Belt: 'Belt' };
  if (map[id]) return map[id];
  if (/^Flask/i.test(id)) return x ? 'Flask2' : 'Flask1';
  if (/^Charm/i.test(id)) return `Charm${Math.min(3, x + 1)}`;
  return null;
}

/* ------------------------------------------------------------ Item-Text aus dem Spiel */
const RARITY = { normal: 'normal', magic: 'magic', rare: 'rare', unique: 'unique', magisch: 'magic', selten: 'rare', einzigartig: 'unique', gem: 'gem' };

/** Strg+C im Spiel → { name, base, rarity, cls, mods:[{t, k}] } */
function parseItemText(text) {
  const blocks = String(text).replace(/\r/g, '').split(/\n-{4,}\n/).map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean)).filter((b) => b.length);
  if (!blocks.length) return null;
  const head = blocks[0];
  const ri = head.findIndex((l) => /^(Rarity|Seltenheit)\s*:/i.test(l));
  if (ri < 0) return null;
  const rarity = RARITY[head[ri].split(':')[1].trim().toLowerCase()] || 'normal';
  const clsLine = head.find((l) => /^(Item Class|Gegenstandsklasse)\s*:/i.test(l));
  const names = head.slice(ri + 1);
  let name = names[0] || '', base = names[1] || '';
  if (names.length === 1) { base = names[0]; name = rarity === 'normal' || rarity === 'magic' ? names[0] : ''; }
  const meta = /^(Item Level|Requires|Requirements|Requires Level|Quality|Sockets|Stack Size|Level|Gegenstandsstufe|Benötigt|Anforderungen|Qualität|Fassungen|Stufe)\b/i;
  const mods = [];
  for (const b of blocks.slice(1)) {
    if (b.every((l) => /^[^:]{2,40}:\s/.test(l) || meta.test(l))) continue;           // Eigenschaften (Rüstung: 120 …)
    if (b.length === 1 && /^(Corrupted|Verderbt|Unidentified|Nicht identifiziert)$/i.test(b[0])) { mods.push({ t: b[0], k: 'corrupt' }); continue; }
    if (!b.some((l) => /\d|\((implicit|rune|enchant)\)/i.test(l))) {
      if (rarity === 'unique') mods.push({ t: b.join('\n'), k: 'flavour' });         // Flavour-Text der Uniques
      continue;
    }
    for (const l of b) {
      const k = /\(implicit\)/i.test(l) ? 'implicit' : /\((rune|enchant)\)/i.test(l) ? 'rune' : /\(crafted\)/i.test(l) ? 'crafted' : 'mod';
      mods.push({ t: l.replace(/\s*\((implicit|rune|enchant|crafted|fractured|desecrated)\)\s*$/i, ''), k });
    }
  }
  const item = { name, base, rarity, mods, cls: clsLine ? clsLine.split(':')[1].trim() : '' };
  Object.assign(item, findArt(item));
  return item;
}

/** Bild und Größe zum Item suchen (Unique-Name, sonst Grundtyp – auch in „Hale Rusted Cuirass of …“) */
function findArt(item) {
  if (!ITEMDB) return {};
  if (item.rarity === 'unique' || !item.base) {
    const u = ITEMDB.uniques.find((x) => x[0].toLowerCase() === (item.name || item.base).toLowerCase());
    if (u) return { art: u[2], w: u[3], h: u[4], icls: u[1] };
  }
  const full = (item.base || item.name || '').toLowerCase();
  let best = null;
  for (const b of ITEMDB.bases) {
    const n = b[0].toLowerCase();
    if ((full === n || full.includes(n)) && (!best || n.length > best[0].length)) best = b;
  }
  return best ? { art: best[2], w: best[3], h: best[4], icls: best[1], base: item.rarity === 'magic' || !item.base ? best[0] : item.base } : {};
}

/* ------------------------------------------------------------ Klassenbild als Porträt */
async function loadArtMeta(sheet, line) {
  const key = `${line}/${sheet}`;
  if (BUILDS.art[key]) return;
  BUILDS.art[key] = 'loading';
  try {
    const j = await (await fetch(treeAsset(sheet + '.json', line))).json();
    BUILDS.art[key] = j;
    if (view.type === 'builds') renderBuilds();
  } catch { BUILDS.art[key] = 'error'; }
}

function portrait(p, size = 56) {
  const cls = TREE.data && planClass(p), line = TREE.lines[planLine(p)] ? planLine(p) : TREE.line;   // Bild aus dem Baum des Builds
  const sheet = cls?.art?.sheet, meta = sheet && BUILDS.art[`${line}/${sheet}`];
  if (sheet && !meta) loadArtMeta(sheet, line);
  const key = cls?.asc.find((a) => a.id === p.asc)?.art || cls?.art?.base;
  const f = meta?.frames?.[key]?.frame, total = meta?.meta?.size;
  if (!f || !total) return `<span class="bp-portrait" style="--s:${size}px">${icon('shield')}</span>`;
  const k = size / f.w;
  return `<span class="bp-portrait" style="--s:${size}px;background-image:url('${treeAsset(sheet + '.webp', line)}');background-size:${total.w * k}px ${total.h * k}px;background-position:${-f.x * k}px ${-f.y * k}px"></span>`;
}

const ascName = (p) => {
  const cls = TREE.data && planClass(p);
  return cls ? `${esc(cls.asc.find((a) => a.id === p.asc)?.name || cls.name)}` : '';
};
const gemInfo = (id) => ITEMDB?.gems?.[id] || [gemName(id), null, 'a'];

/* ------------------------------------------------------------ Liste */
function buildCard(p) {
  const gems = (p.skills || []).slice(0, 6);
  return `<article class="bp-card" data-action="build-open" data-id="${p.id}">
    ${portrait(p, 64)}
    <div class="bp-card-main">
      <h3>${esc(p.name)}</h3>
      <div class="muted small">${ascName(p)}${TREE.current && planLine(p) !== TREE.current ? ` · <span class="bp-line" title="${esc(L('Baum der Liga dieses Builds', 'Tree of this build’s league'))}">${L('Baum', 'Tree')} ${esc(planLine(p))}</span>` : ''}${p.meta?.author ? ` · ${L('von', 'by')} ${esc(p.meta.author)}` : ''} · ${L('geändert', 'updated')} ${fmtDate(p.updated)}</div>
      ${gems.length ? `<div class="bp-gems">${gems.map((g) => { const [n, art] = gemInfo(g.id); return art ? `<img src="${artUrl(art)}" alt="" title="${esc(n)}">` : ''; }).join('')}</div>` : ''}
    </div>
    <div class="bp-card-side">
      ${(p.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}
      <button class="icon-btn bp-fav ${p.fav ? 'on' : ''}" data-action="build-fav" data-id="${p.id}" title="${L('Favorit', 'Favourite')}">${icon('heart')}</button>
      <button class="icon-btn bp-more" data-action="build-menu" data-id="${p.id}" title="${L('Mehr', 'More')}">${icon('dots')}</button>
    </div>
  </article>`;
}

/* Kleines Menü an der Karte (Drei Punkte): Bearbeiten, Duplizieren, Teilen, Plan-Code kopieren, verschieben, löschen */
let popEl = null;
function closePop() { popEl?.remove(); popEl = null; document.removeEventListener('mousedown', popOutside, true); window.removeEventListener('keydown', popKey, true); }
const popOutside = (ev) => { if (popEl && !popEl.contains(ev.target)) closePop(); };
const popKey = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); closePop(); } };
function openPop(btn, items) {
  closePop();
  popEl = document.createElement('div');
  popEl.className = 'pop-menu';
  popEl.innerHTML = items.map((it, k) => (it === '-' ? '<hr>' : `<button data-k="${k}" class="${it.danger ? 'danger' : ''}" ${it.off ? 'disabled' : ''}>${icon(it.icon)}<span>${esc(it.label)}</span></button>`)).join('');
  document.body.appendChild(popEl);
  const r = btn.getBoundingClientRect(), w = popEl.offsetWidth, h = popEl.offsetHeight;
  popEl.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w))}px`;
  popEl.style.top = `${r.bottom + 4 + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 4) : r.bottom + 4}px`;
  popEl.addEventListener('click', (ev) => { const b = ev.target.closest('button[data-k]'); if (!b) return; ev.stopPropagation(); const it = items[+b.dataset.k]; closePop(); it.run(); });
  setTimeout(() => { document.addEventListener('mousedown', popOutside, true); window.addEventListener('keydown', popKey, true); });
}
let refreshing = null;
/** Automatisch von poe.ninja aktualisieren, wenn ein Build angezeigt wird (egal ob über Liste, Seitenleiste, Zurück oder F5)
 *  oder das Fenster wieder in den Vordergrund kommt (z. B. nach dem Spielen). Höchstens alle AUTO_EVERY;
 *  ein Fehlversuch wird erst nach AUTO_EVERY wiederholt (sonst bei jedem Neuzeichnen eine Anfrage). */
const AUTO_EVERY = 15 * 60e3, autoTried = {};
function autoRefresh(p) {
  const src = p?.meta?.src;
  if (!src?.url || src.auto === false || refreshing || !TREE.nodes) return;
  const last = Math.max(Date.parse(src.at || 0) || 0, autoTried[p.id] || 0);
  if (Date.now() - last < AUTO_EVERY) return;
  autoTried[p.id] = Date.now();
  runRefresh(p, true);
}
window.addEventListener('focus', () => { if (view.type === 'builds' && view.id) autoRefresh(D.trees.find((t) => t.id === view.id)); });
async function runRefresh(p, auto) {
  if (refreshing) return;
  refreshing = p.id;
  try {
    const before = p.meta.src.lv, changed = await refreshBuild(p);
    if (changed) toast(L(`„${p.name}“ von poe.ninja aktualisiert${before && p.meta.src.lv !== before ? ` (Level ${before} → ${p.meta.src.lv})` : ''}.`, `“${p.name}” updated from poe.ninja${before && p.meta.src.lv !== before ? ` (level ${before} → ${p.meta.src.lv})` : ''}.`));
    else if (!auto) toast(L('Schon aktuell – keine Änderung auf poe.ninja.', 'Already up to date – nothing changed on poe.ninja.'));
  } catch (err) {
    if (!auto) toast(L(`Aktualisieren fehlgeschlagen: ${err.message}`, `Refresh failed: ${err.message}`));
  } finally { refreshing = null; }
  if (view.type === 'builds') renderBuilds();
}

/** Reihenfolge der Liste: Favoriten zuerst, dann eigene Reihenfolge (ord, nach „Nach oben/unten“), neue Builds ohne ord ganz oben */
const listOrder = (a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || (a.ord ?? -1) - (b.ord ?? -1) || String(b.updated).localeCompare(String(a.updated));
function moveBuild(p, dir) {
  const same = D.trees.filter((t) => !!t.fav === !!p.fav).sort(listOrder);
  same.forEach((t, k) => { t.ord = k; });
  const k = same.indexOf(p), j = k + dir;
  if (j < 0 || j >= same.length) return;
  [same[k].ord, same[j].ord] = [same[j].ord, same[k].ord];
  persist(); renderBuilds();
}
function duplicateBuild(p) {
  const c = JSON.parse(JSON.stringify(p));
  c.id = uid(); c.name = `${p.name} ${L('(Kopie)', '(copy)')}`; c.created = c.updated = now(); delete c.ord; delete c.fav;
  if (p.atlas) { const a = D.atlas?.find((x) => x.id === p.atlas); if (a) { const ac = { ...JSON.parse(JSON.stringify(a)), id: uid(), name: `${a.name} ${L('(Kopie)', '(copy)')}`, updated: now() }; D.atlas.push(ac); c.atlas = ac.id; } }
  D.trees.push(c); persist(); renderBuilds();
  toast(L(`„${c.name}“ angelegt.`, `“${c.name}” created.`));
}

function buildList() {
  const q = BUILDS.filter.trim().toLowerCase();
  const list = D.trees.filter((p) => (!BUILDS.cls || p.cls === +BUILDS.cls)
    && (!q || [p.name, p.meta?.author, ...(p.tags || [])].some((s) => String(s || '').toLowerCase().includes(q))))
    .sort(listOrder);
  const classes = (TREE.lines[TREE.current] || TREE).data?.classes || [];
  return `<div class="page-head"><div><h1>Builds</h1><p>${L('Deine Builds und Guides: Skill Tree, Gems und Ausrüstung an einem Ort.', 'Your builds and guides: skill tree, gems and equipment in one place.')}</p></div>
      <span class="spacer"></span>
      <button class="btn" data-action="tree-import">${icon('download')}${L('Importieren', 'Import')}</button>
      <button class="btn btn-primary" data-action="build-new">${icon('plus')}${L('Neuer Build', 'New build')}</button></div>
    <div class="bp-filter">
      <label class="search">${icon('search')}<input id="bp-q" placeholder="${L('Name, Autor oder Stichwort …', 'Name, author or tag …')}" value="${esc(BUILDS.filter)}"></label>
      <select class="select" id="bp-cls"><option value="">${L('Alle Klassen', 'All classes')}</option>${classes.map((c) => `<option value="${c.idx}" ${String(c.idx) === BUILDS.cls ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
    </div>
    ${list.length ? `<div class="bp-list">${list.map(buildCard).join('')}</div>`
      : `<div class="empty"><strong>${D.trees.length ? L('Kein Build passt zur Suche.', 'No build matches.') : L('Noch keine Builds', 'No builds yet')}</strong>
        ${L('Lege einen neuen Build an oder importiere eine Build-Datei (z. B. „Download Build File“ bei Mobalytics oder poe.ninja).', 'Create a new build or import a build file (e.g. “Download Build File” on Mobalytics or poe.ninja).')}</div>`}`;
}

/* ------------------------------------------------------------ Detail */
function buildTop(p) {
  const tabs = [['overview', L('Übersicht', 'Overview')], ['tree', L('Passivbaum', 'Passive tree')], ['atlas', L('Atlas-Baum', 'Atlas tree')],
    ...(window.STATIC ? [] : [['log', L('Spielprotokoll', 'Game log')]])];   // Spielprotokoll nur am PC
  const pts = TREE.nodes ? points(p) : null;
  return `<div class="bp-head">
      <button class="icon-btn" data-action="nav" data-type="builds" title="${L('Zurück', 'Back')}">${icon('left')}</button>
      ${portrait(p, 72)}
      <div class="bp-title"><h1>${esc(p.name)} ${p.fav ? `<span class="bp-favmark">${icon('heart')}</span>` : ''}</h1>
        <div class="muted">${ascName(p)}${TREE.current && planLine(p) !== TREE.current ? ` · <span title="${esc(L('Baum der Liga dieses Builds – umstellen im Reiter „Passivbaum“', 'Tree of this build’s league – switch it in the “Passive tree” tab'))}">${L('Baum', 'Tree')} ${esc(lineLabel(planLine(p)))}</span>` : ''}${p.meta?.author ? ` · ${L('von', 'by')} ${esc(p.meta.author)}` : ''}${pts ? ` · ${pts.main} ${L('Punkte', 'points')}, ${pts.asc}/${ASC_POINTS} ${L('Aszendenz', 'ascendancy')}` : ''}</div>
        ${(p.tags || []).length ? `<div class="bp-tags">${p.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}</div>
      <span class="spacer"></span>
      <button class="icon-btn bp-fav ${p.fav ? 'on' : ''}" data-action="build-fav" data-id="${p.id}" title="${L('Favorit', 'Favourite')}">${icon('heart')}</button>
      <button class="icon-btn" data-action="build-edit" title="${L('Bearbeiten', 'Edit')}">${icon('edit')}</button>
      <button class="icon-btn" data-action="tree-export" title="${L('Exportieren', 'Export')}">${icon('share')}</button>
      <button class="icon-btn" data-action="build-delete" title="${L('Löschen', 'Delete')}">${icon('trash')}</button>
    </div>
    <div class="seg bp-tabs">${tabs.map(([k, l]) => `<button class="${BUILDS.tab === k ? 'on' : ''}" data-action="build-tab" data-tab="${k}">${l}</button>`).join('')}</div>`;
}
/** Reiter: Übersicht (Ausrüstung + Gems + Notizen auf einer Seite), Passivbaum, Atlas-Baum, Spielprotokoll (nur PC). Alte Ziele „gear“/„gems“ → Übersicht. */
const tabOf = (t) => (t === 'tree' || t === 'atlas' || (t === 'log' && !window.STATIC) ? t : 'overview');
const buildBody = (p) => (BUILDS.tab === 'log' ? logTab(p) : overviewTab(p));
/** Link „Ausrüstung ansehen“ o. ä. → in der Übersicht zum Abschnitt scrollen */
function scrollToPart(t) {
  const el = (t === 'gear' || t === 'gems') && $(`#bp-${t}`, buildsEl || document);
  if (el) requestAnimationFrame(() => el.scrollIntoView({ block: 'start', behavior: 'smooth' }));
}

/** Notizfeld wächst mit dem Text (kein Scrollbalken), schrumpft aber nie unter die Mindesthöhe aus dem CSS */
function autoGrow(ta) {
  const fit = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; };
  if (!ta.dataset.grow) { ta.dataset.grow = '1'; ta.addEventListener('input', fit); }
  requestAnimationFrame(fit);
}
/** Notizfeld der Übersicht; key = Feld am Build (notes = allgemein, gearNotes, gemNotes), gespeichert beim Verlassen des Felds */
const noteBox = (p, key, title, ph) => `<div class="bp-notes"><h3>${title}</h3>
  <textarea data-note="${key}" placeholder="${esc(ph)}">${esc(typeof p[key] === 'string' ? p[key] : '')}</textarea></div>`;

/** Übersicht in drei Zeilen, links 2/3 Inhalt, rechts 1/3 Notizen: Ausrüstung | Notizen (+ poe.ninja), Gems | Notizen, Allgemeine Notizen | Infos */
function overviewTab(p) {
  const m = p.meta || {}, n = p.skills?.length || 0;
  return `<div class="bp-ov">
    <section class="bp-ov-main" id="bp-gear"><h3>${L('Ausrüstung', 'Equipment')}</h3>${gearTab(p)}</section>
    <aside class="bp-ov-side">${ninjaBox(p)}
      ${noteBox(p, 'gearNotes', L('Notizen zur Ausrüstung', 'Equipment notes'), L('Welche Items, worauf beim Kaufen achten, Widerstände, Upgrades …', 'Which items, what to look for when buying, resistances, upgrades …'))}</aside>
    <section class="bp-ov-main" id="bp-gems"><h3>Gems${n ? ` <span class="bp-count">${n}</span>` : ''}</h3>${gemsTab(p)}</section>
    <aside class="bp-ov-side">${noteBox(p, 'gemNotes', L('Notizen zu den Gems', 'Gem notes'), L('Links, Reihenfolge beim Leveln, Alternativen …', 'Links, levelling order, alternatives …'))}</aside>
    <section class="bp-ov-main">${p.notes && typeof p.notes === 'object' ? '' : noteBox(p, 'notes', L('Allgemeine Notizen', 'General notes'), L('Leveling-Hinweise, Reihenfolge, Links, worauf man achten muss …', 'Levelling tips, order, links, things to watch out for …'))}
      ${m.desc ? `<h3>${L('Beschreibung aus der Build-Datei', 'Description from the build file')}</h3><p class="bp-desc">${esc(m.desc)}</p>` : ''}</section>
    <aside class="bp-ov-side bp-facts">
      ${m.link ? `<a class="btn" href="${esc(m.link)}" target="_blank" rel="noopener">${icon('external')}${L('Guide öffnen', 'Open guide')}</a>` : ''}
      ${m.file ? `<p class="muted small">${L('Importiert aus', 'Imported from')} ${esc(m.file)}</p>` : ''}
      <p class="muted small">${L('Angelegt', 'Created')}: ${fmtDate(p.created || p.updated)} · ${L('Geändert', 'Updated')}: ${fmtDate(p.updated)}</p>
      ${ITEMDB?.game ? `<p class="muted small">${L('Bilder und Item-Namen: RePoE (aus den Spieldateien), Stand', 'Images and item names: RePoE (from the game files), version')} ${esc(ITEMDB.game)}</p>` : ''}
    </aside></div>`;
}

/* ------------------------------------------------------------ Spielprotokoll im Build (nur PC): Akte, Spielzeit, Tode des Charakters */
/** Charakter zum Build: selbst gewählt (p.logChar), sonst Name aus dem poe.ninja-Link, sonst Build-Name beginnt mit dem Charakternamen */
function buildChar(p) {
  if (!LOG.chars?.length) return null;
  if (p.logChar) return findChar(p.logChar);   // '-' = bewusst keiner
  const lc = (s) => String(s || '').toLowerCase();
  return findChar(ninjaChar(p.meta?.src?.url || '')) || LOG.chars.find((c) => lc(p.name).startsWith(lc(c.name))) || null;
}
const logParts = (p) => {
  const c = buildChar(p);
  const opts = (LOG.chars || []).map((x) => `<option value="${esc(x.name)}" ${p.logChar === x.name ? 'selected' : ''}>${esc(x.name)} · ${esc(x.cls || '')} · Lv ${x.level || '–'}</option>`).join('')
    + `<option value="-" ${p.logChar === '-' ? 'selected' : ''}>${L('– keiner –', '– none –')}</option>`;
  return {
    main: `<h3>${L('Spielprotokoll', 'Game log')}${c ? ` <span class="bp-count">${esc(c.name)}</span>` : ''}</h3>
      ${!LOG.chars ? `<p class="muted small">${L('Lade …', 'Loading …')}</p>` : c ? actTable(c)
        : `<p class="muted small">${L('Kein Charakter aus dem Spielprotokoll zugeordnet. Wähle rechts den Charakter, mit dem du diesen Build spielst – dann siehst du hier die Zeit pro Akt.', 'No character from the game log linked. Pick the character you play this build with on the right to see the time per act here.')}</p>`}`,
    side: `${c ? charStats(c) : ''}
      <label class="field"><span>${L('Charakter im Spielprotokoll', 'Character in the game log')}</span>
        <select class="select" id="bp-logchar"><option value="">${L('Automatisch', 'Automatic')}${!p.logChar && c ? ` (${esc(c.name)})` : ''}</option>${opts}</select>
        <small>${L('Automatisch = Charakter aus dem poe.ninja-Link oder mit dem Namen des Builds.', 'Automatic = character from the poe.ninja link or with the build’s name.')}</small></label>`,
  };
};
/** Reiter „Spielprotokoll“: links Akt-Tabelle, rechts Spielzeit/Tode + Auswahl des Charakters */
function logTab(p) {
  if (LOG.status && !LOG.status.found) return `<div class="empty"><strong>${L('Spielprotokoll nicht gefunden', 'Game log not found')}</strong>
    ${L('Die Client.txt von Path of Exile 2 wurde auf diesem Rechner nicht gefunden. Den Pfad kannst du in den Einstellungen unter „Spielprotokoll“ eintragen.', 'Path of Exile 2’s Client.txt was not found on this PC. You can enter its path in the settings under “Game log”.')}</div>`;
  const { main, side } = logParts(p);
  return `<div class="bp-ov"><section class="bp-ov-main" id="bp-log">${main}</section><aside class="bp-ov-side bp-log-side" id="bp-log-side">${side}</aside></div>`;
}
/** Nur den Spielprotokoll-Teil neu zeichnen (sonst gingen Eingaben in den Notizfeldern verloren) */
function updateBuildLog() {
  const p = view.type === 'builds' && view.id && BUILDS.tab === 'log' && D.trees.find((t) => t.id === view.id);
  if (!p || !buildsEl) return;
  loadChars(() => {
    const a = $('#bp-log', buildsEl), b = $('#bp-log-side', buildsEl);
    if (!a || !b) {   // Spielprotokoll war beim Zeichnen noch nicht da → ganz neu zeichnen, außer man tippt gerade
      if (!buildsEl.contains(document.activeElement) || !/^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName)) renderBuilds();
      return;
    }
    const { main, side } = logParts(p);
    a.innerHTML = main; b.innerHTML = side; bindLogChar(p);
  });
}
function bindLogChar(p) {
  $('#bp-logchar', buildsEl)?.addEventListener('change', (ev) => {
    if (ev.target.value) p.logChar = ev.target.value; else delete p.logChar;
    p.updated = now(); persist(); renderBuilds();
  });
}

function ninjaBox(p) {
  const m = p.meta || {};
  return `${m.src?.url ? `<div class="bp-ninja">
        <div><b>poe.ninja</b> <a href="${esc(/^https?:/.test(m.src.url) ? m.src.url : 'https://poe.ninja/poe2/builds')}" target="_blank" rel="noopener">${L('Charakter öffnen', 'Open character')}</a></div>
        <div class="muted small">${L('Zuletzt geprüft', 'Last checked')}: ${m.src.at ? fmtDate(m.src.at) : '–'}</div>
        <div class="bp-ninja-row"><button class="btn btn-sm" data-action="build-refresh" data-id="${p.id}">${icon('refresh')}${L('Aktualisieren', 'Refresh')}</button>
          <label class="bp-auto small"><input type="checkbox" data-action="build-auto" data-id="${p.id}" ${m.src.auto === false ? '' : 'checked'}> ${L('Automatisch beim Öffnen (höchstens alle 15 Min.)', 'Automatically when opened (at most every 15 min)')}</label></div>
        <p class="muted small">${L('Überschreibt Passivbaum, Gems und Ausrüstung mit dem Stand auf poe.ninja. Name, Notizen, Stichworte und Atlas bleiben.', 'Replaces passive tree, gems and equipment with the poe.ninja state. Name, notes, tags and atlas stay.')}</p>
        ${window.STATIC ? '' : `<div class="bp-ninja-row"><button class="btn btn-sm" data-action="build-pob" data-id="${p.id}">${icon('external')}${L('In Path of Building öffnen', 'Open in Path of Building')}</button></div>
        <p class="muted small">${L('Lädt diesen Charakter in Path of Building (PoE 2). Dort kannst du z. B. einen Ring einfügen und beim Darüberfahren sehen, wie sich Schaden, Leben und Widerstände ändern.', 'Loads this character into Path of Building (PoE 2). There you can e.g. paste a ring and hover it to see how damage, life and resistances change.')}</p>`}</div>` : ''}`;
}


/* ------------------------------------------------------------ Ausrüstung */
function slotBox(p, key) {
  const it = p.gear?.[key], s = SLOTS[key];
  const sel = BUILDS.slot === key;
  return `<button class="bp-slot a-${s.area} ${it ? `r-${it.rarity || 'normal'}` : 'empty'} ${sel ? 'sel' : ''}" data-action="build-slot" data-slot="${key}" title="${esc(it ? itemTitle(it) : slotLabel(key))}">
    ${it?.art ? `<img src="${artUrl(it.art)}" alt="" loading="lazy" onerror="this.remove()">` : it ? `<span class="bp-slot-name"><b>${esc(slotLabel(key))}</b>${esc(itemTitle(it))}</span>` : `<span class="bp-slot-label">${esc(slotLabel(key))}</span>`}
    ${it?.lv ? `<span class="bp-slot-lv">${esc(lvShort(it.lv))}</span>` : ''}</button>`;
}
const itemTitle = (it) => it.name || it.base || it.note || L('Item', 'Item');
const lvShort = (ivs) => ivs.map(([a, b]) => b >= 100 ? `${a}+` : `${a}–${b}`).join(', ');

function gearTab(p) {
  const set = BUILDS.set;
  const main = ['Helm', 'BodyArmour', 'Gloves', 'Boots', 'Amulet', 'Ring', 'Ring2', 'Belt', `Weapon${set}`, `Offhand${set}`];
  const sel = BUILDS.slot && p.gear?.[BUILDS.slot];
  return `<div class="bp-gear">
    <div>
      <div class="seg bp-sets"><button class="${set === 1 ? 'on' : ''}" data-action="build-set" data-set="1">Set 1</button><button class="${set === 2 ? 'on' : ''}" data-action="build-set" data-set="2">Set 2</button></div>
      <div class="bp-doll">${main.map((k) => slotBox(p, k)).join('')}</div>
      <div class="bp-belt-row">${['Flask1', 'Charm1', 'Charm2', 'Charm3', 'Flask2'].map((k) => slotBox(p, k)).join('')}</div>
    </div>
    <div class="bp-item-panel">${sel ? itemPanel(sel, BUILDS.slot) : `<p class="muted">${L('Klicke auf einen Platz, um ein Item einzutragen oder anzusehen.', 'Click a slot to add or view an item.')}</p>
      <p class="muted small">${L('Tipp: Im Spiel mit der Maus auf ein Item zeigen, Strg+C drücken und den Text hier einfügen – dann stehen Name, Grundtyp und alle Mods drin.', 'Tip: hover an item in game, press Ctrl+C and paste the text here – name, base type and all mods are filled in.')}</p>`}</div>
  </div>`;
}

/** Gesockelte Runen/Soul Cores (aus PoB: „Rune: …“-Zeilen), gleiche zusammengefasst; leere Sockel extra */
function runeLine(it) {
  const runes = it.runes || [], free = Math.max(0, (it.sockets || 0) - runes.length);
  if (!runes.length && !free) return '';
  const count = new Map();
  for (const r of runes) count.set(r, (count.get(r) || 0) + 1);
  return `<div class="bp-runes"><span class="muted small">${L('Sockel', 'Sockets')}</span>${[...count].map(([r, n]) => `<span class="bp-rune">${esc(r)}${n > 1 ? ` ×${n}` : ''}</span>`).join('')}${free ? `<span class="bp-rune empty">${L(`${free} leer`, `${free} empty`)}</span>` : ''}</div>`;
}

function itemPanel(it, key) {
  return `<div class="bp-item r-${it.rarity || 'normal'}">
    <div class="bp-item-head">${it.art ? `<img src="${artUrl(it.art)}" alt="" onerror="this.remove()">` : ''}
      <div><div class="bp-item-name">${esc(it.name || it.base || L('Nur Notiz', 'Note only'))}</div>${it.name && it.base ? `<div class="bp-item-base">${esc(it.base)}</div>` : ''}
      <div class="muted small">${esc(slotLabel(key))}${it.lv ? ` · ${L('Level', 'Level')} ${esc(lvShort(it.lv))}` : ''}</div></div></div>
    ${runeLine(it)}
    ${(it.mods || []).length ? `<div class="bp-mods">${it.mods.map((m) => `<div class="m-${m.k}">${esc(m.t).replace(/\n/g, '<br>')}</div>`).join('')}</div>` : ''}
    ${it.note ? `<div class="bp-item-note">${esc(it.note)}</div>` : ''}
    <div class="bp-item-actions">
      <button class="btn btn-sm" data-action="build-item-edit" data-slot="${key}">${icon('edit')}${L('Bearbeiten', 'Edit')}</button>
      ${it.text ? `<button class="btn btn-sm btn-ghost" data-action="build-item-copy" data-slot="${key}">${icon('copy')}${L('Item-Text kopieren', 'Copy item text')}</button>` : ''}
      <button class="btn btn-sm btn-ghost" data-action="build-item-remove" data-slot="${key}">${icon('trash')}${L('Entfernen', 'Remove')}</button>
    </div></div>`;
}

function openItemEditor(p, key) {
  const old = p.gear?.[key] || {};
  let draft = { ...old };
  const m = openModal(`${modalHead(`${slotLabel(key)} – ${L('Item', 'Item')}`)}
    <div class="modal-body bp-editor">
      <label class="field"><span>${L('Item-Text aus dem Spiel (Strg+C über dem Item)', 'Item text from the game (Ctrl+C on the item)')}</span>
        <textarea id="ie-text" spellcheck="false" placeholder="Item Class: …&#10;Rarity: Rare&#10;…">${esc(old.text || '')}</textarea></label>
      <div class="ie-or muted small">${L('oder ohne Item-Text:', 'or without item text:')}</div>
      <div class="ie-row">
        <label class="field"><span>${L('Unique oder Grundtyp suchen', 'Search unique or base type')}</span>
          <input id="ie-search" autocomplete="off" placeholder="${L('z. B. Hrimnor oder Rusted Cuirass', 'e.g. Hrimnor or Rusted Cuirass')}" value="${esc(!old.text ? (old.name || old.base || '') : '')}"></label>
        <label class="field ie-rar"><span>${L('Seltenheit', 'Rarity')}</span><select class="select" id="ie-rarity">
          ${['normal', 'magic', 'rare', 'unique'].map((r) => `<option value="${r}" ${(old.rarity || 'rare') === r ? 'selected' : ''}>${{ normal: 'Normal', magic: L('Magisch', 'Magic'), rare: L('Selten', 'Rare'), unique: L('Einzigartig', 'Unique') }[r]}</option>`).join('')}</select></label>
      </div>
      <div class="ie-results" id="ie-results"></div>
      <div class="ie-row">
        <label class="field"><span>${L('Notiz (z. B. „Leben + Feuerwiderstand“)', 'Note (e.g. “life + fire resistance”)')}</span><input id="ie-note" value="${esc(old.note || '')}"></label>
        <label class="field ie-lv"><span>${L('Ab Level', 'From level')}</span><input id="ie-lv" type="number" min="1" max="100" value="${old.lv?.[0]?.[0] || ''}"></label>
      </div>
      <div class="ie-preview" id="ie-preview"></div>
    </div>
    <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
      <button class="btn btn-primary" id="ie-save">${L('Speichern', 'Save')}</button></div>`);
  const text = $('#ie-text', m), search = $('#ie-search', m), results = $('#ie-results', m), preview = $('#ie-preview', m), rarity = $('#ie-rarity', m);
  const showPreview = () => { preview.innerHTML = draft.name || draft.base ? itemPanel(draft, key).replace(/<div class="bp-item-actions">[\s\S]*?<\/div><\/div>$/, '</div>') : ''; };
  text.addEventListener('input', () => {
    const it = parseItemText(text.value);
    if (it) { draft = { ...draft, ...it, text: text.value.trim() }; rarity.value = it.rarity === 'gem' ? 'normal' : it.rarity; search.value = ''; }
    showPreview();
  });
  const pool = () => {
    const re = SLOTS[key].cls;
    return ITEMDB ? [...ITEMDB.uniques.map((u) => [...u, 'unique']), ...ITEMDB.bases.map((b) => [...b, 'base'])].filter((x) => !re || re.test(x[1])) : [];
  };
  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    if (q.length < 2) { results.innerHTML = ''; return; }
    const hits = pool().filter((x) => x[0].toLowerCase().includes(q)).slice(0, 12);
    results.innerHTML = hits.map((x, i) => `<button type="button" class="ie-hit ${x[5] === 'unique' ? 'r-unique' : ''}" data-i="${i}"><img src="${artUrl(x[2])}" alt="" loading="lazy" onerror="this.remove()"><span title="${esc(x[0])}">${esc(x[0])}</span><small>${esc(x[1].replace(/([a-z])([A-Z])/g, '$1 $2'))}</small></button>`).join('')
      || `<p class="muted small">${L('Nichts gefunden – du kannst den Namen trotzdem so speichern.', 'Nothing found – you can still save the name as typed.')}</p>`;
    results.onclick = (ev) => {
      const b = ev.target.closest('.ie-hit'); if (!b) return;
      const x = hits[+b.dataset.i];
      draft = x[5] === 'unique' ? { name: x[0], base: '', rarity: 'unique', art: x[2], w: x[3], h: x[4], mods: [], note: draft.note }
        : { name: '', base: x[0], rarity: rarity.value === 'unique' ? 'rare' : rarity.value, art: x[2], w: x[3], h: x[4], mods: [], note: draft.note };
      rarity.value = draft.rarity; text.value = ''; search.value = x[0]; results.innerHTML = ''; showPreview();
    };
  });
  rarity.addEventListener('change', () => { draft.rarity = rarity.value; showPreview(); });
  showPreview();
  $('#ie-save', m).onclick = () => {
    if (!text.value.trim()) {
      delete draft.text;
      const typed = search.value.trim();
      if (typed && typed !== (draft.name || draft.base)) {   // frei eingegebener Name
        draft = { rarity: rarity.value, mods: [], ...(rarity.value === 'unique' ? { name: typed, base: '' } : { name: '', base: typed }) };
        Object.assign(draft, findArt(draft));
      }
    }
    draft.rarity = rarity.value;
    draft.note = $('#ie-note', m).value.trim();
    const lv = +$('#ie-lv', m).value;
    if (lv > 0) draft.lv = [[lv, old.lv?.[0]?.[1] || 100]]; else delete draft.lv;
    if (!draft.name && !draft.base && !draft.note) { closeModal(); return; }
    p.gear = { ...(p.gear || {}), [key]: draft };
    p.updated = now(); persist(); closeModal(); BUILDS.slot = key; renderBuilds();
  };
  (old.text || !old.name ? text : search).focus();
}

/* ------------------------------------------------------------ Gems (Karten wie bei Mobalytics, Suche über alle Gems) */
/** Gem-Daten aus der Item-Liste: [Name, Item-Bild, Art a/s/m, Farbe, Tags, Text, Symbol, sichtbar 0/1/2, Werte, empfohlene Supports, Typen, Infos {p: [[Schlüssel, Wert]], q: [Qualität]}] */
function gemData(id) {
  const g = ITEMDB?.gems?.[id];
  return g ? { n: g[0], art: g[1], kind: g[2], color: g[3] || 'w', tags: g[4] || [], text: g[5] || '', icon: g[6] || '', shown: g[7] ?? 1, stats: g[8] || [], rec: g[9] || [], types: g[10] || null, info: g[11] || null }
    : { n: gemName(id), art: null, kind: 'a', color: 'w', tags: [], text: '', icon: '', shown: 0, stats: [], rec: [], types: null, info: null };
}

/** Skill-Typ-Ausdruck aus den Spieldaten auswerten (Postfix: „Persistent Buff AND“); was übrig bleibt, ist mit ODER verknüpft */
function typeExpr(tokens, has) {
  const st = [];
  for (const t of tokens) {
    if (t === 'AND') { const b = st.pop(), a = st.pop(); st.push(!!a && !!b); }
    else if (t === 'OR') { const b = st.pop(), a = st.pop(); st.push(!!a || !!b); }
    else if (t === 'NOT') st.push(!st.pop());
    else st.push(has.has(t));
  }
  return st.some(Boolean);
}
/** Passt der Support zum Skill? true / false / null (keine Daten). Nach den Skill-Typen aus den Spieldaten (RePoE). */
function supportFits(skillId, supId) {
  const sk = gemData(skillId).types, su = gemData(supId).types;
  if (!Array.isArray(sk) || !su || Array.isArray(su)) return null;
  const has = new Set(sk);
  if (su.a?.length && !typeExpr(su.a, has)) return false;
  if (su.x?.length && typeExpr(su.x, has)) return false;
  return true;
}
const gemImg = (d) => (d.icon || d.art) ? `<img src="${artUrl(d.icon || d.art)}" alt="" loading="lazy" onerror="this.remove()">` : '';

/** Gruppe eines Skills nach den Gem-Tags (wie bei Mobalytics: Hauptskills oben, Flüche, Spirit, Meta darunter) */
const GEM_GROUPS = [['main', () => L('Skills', 'Skills')], ['minion', () => L('Diener', 'Minions')], ['curse', () => L('Flüche & Marken', 'Curses & marks')],
  ['spirit', () => L('Spirit & dauerhafte Buffs', 'Spirit & persistent buffs')], ['meta', () => L('Meta & Auslöser', 'Meta & triggers')]];
function gemGroup(id) {
  const t = new Set(gemData(id).tags);
  if (t.has('Meta')) return 'meta';
  if (t.has('Minion')) return 'minion';
  if (t.has('Curse') || t.has('Mark')) return 'curse';
  if (t.has('Persistent') || t.has('Aura') || t.has('Herald')) return 'spirit';
  return 'main';
}

function gemsTab(p) {
  const skills = p.skills || [];
  const by = new Map(GEM_GROUPS.map(([k]) => [k, []]));
  skills.forEach((sk, i) => by.get(gemGroup(sk.id)).push(skillCard(sk, i)));
  const used = GEM_GROUPS.filter(([k]) => by.get(k).length);
  return `${skills.length ? `<p class="muted small gm-hint">${L('Fahre über ein Gem für Details, klicke zum Bearbeiten (Level, Notiz, Reihenfolge).', 'Hover a gem for details, click to edit (level, note, order).')}</p>` : ''}
    <div class="gm-groups">${used.map(([k, label]) => `<section class="gm-group">
        ${used.length > 1 ? `<h3 class="gm-group-h">${esc(label())}<span>${by.get(k).length}</span></h3>` : ''}
        <div class="gm-rows">${by.get(k).join('')}</div></section>`).join('')}
      <div class="gm-card gm-add"><div class="gm-add-title">${icon('plus')}${L('Skill hinzufügen', 'Add skill')}</div>${gemPicker('new', L('Skill-Gem suchen (Name oder Tag, z. B. „Fire“) …', 'Search skill gem (name or tag, e.g. “Fire”) …'))}</div>
    </div>`;
}

function skillCard(sk, i) {
  const d = gemData(sk.id);
  return `<div class="gm-card gm-row">
    <div class="gm-main"><button class="gm-skill c-${d.color}" data-action="gem-edit" data-i="${i}" data-gem="${esc(sk.id)}">
      <span class="gm-icon">${gemImg(d)}<b class="gm-num">${i + 1}</b></span>
      <span class="gm-name">${esc(d.n)}${sk.lv?.length ? `<small class="gm-lv">${esc(lvShort(sk.lv))}</small>` : ''}</span>
    </button>
    ${sk.text ? `<div class="gm-note">${esc(sk.text)}</div>` : ''}</div>
    <div class="gm-sups">${(sk.supports || []).map((su, j) => {
      const s = gemData(su.id), fit = supportFits(sk.id, su.id);
      return `<button class="gm-sup c-${s.color} ${s.shown === 2 ? 'lin' : ''} ${fit === false ? 'bad' : ''}" data-action="gem-edit" data-i="${i}" data-j="${j}" data-gem="${esc(su.id)}">
        <span class="gm-ring">${gemImg(s)}</span><span class="gm-name">${esc(s.n)}${su.lv?.length ? `<small class="gm-lv">${esc(lvShort(su.lv))}</small>` : ''}</span>${su.text ? `<span class="gm-dot" title="${esc(su.text)}"></span>` : ''}</button>`;
    }).join('')}
      ${(sk.supports || []).length < MAX_SUPPORTS ? gemPicker(String(i), L('Support suchen …', 'Search support …')) : ''}</div>
  </div>`;
}
const MAX_SUPPORTS = 5;   // mehr Support-Sockel hat ein Skill-Gem im Spiel nicht

const gemPicker = (key, ph) => `<div class="gm-pick"><label class="gm-pick-in">${icon('search')}<input data-pick="${key}" placeholder="${esc(ph)}" autocomplete="off" spellcheck="false"></label><div class="gm-drop" hidden></div></div>`;

/** Suche: Skill-Gems (inkl. Spirit/Meta) oder Supports; leere Suche beim Support = empfohlene Supports des Skills */
function gemSearch(q, sk) {
  const gems = ITEMDB?.gems || {};
  const wantSup = !!sk;
  const have = new Set(sk ? [sk.id, ...(sk.supports || []).map((x) => x.id)].map((id) => gemData(id).n) : []);
  const seen = new Set(), out = [];
  const add = (id) => {
    const g = gems[id];
    if (!g || !g[7] || (g[2] === 's') !== wantSup || have.has(g[0]) || seen.has(g[0])) return;
    seen.add(g[0]); out.push(id);
  };
  q = q.trim().toLowerCase();
  if (!q) { if (sk) gemData(sk.id).rec.forEach(add); return { list: out.slice(0, 16), rec: true }; }
  const hits = Object.keys(gems).filter((id) => { const g = gems[id]; return g[0].toLowerCase().includes(q) || (g[4] || []).some((t) => t.toLowerCase() === q); });
  const rank = (id) => { const n = gems[id][0].toLowerCase(); return n.startsWith(q) ? 0 : n.includes(q) ? 1 : 2; };
  const unfit = (id) => (sk && supportFits(sk.id, id) === false ? 1 : 0);   // passende Supports zuerst
  hits.sort((a, b) => unfit(a) - unfit(b) || rank(a) - rank(b) || gems[a][0].localeCompare(gems[b][0])).forEach(add);
  // Support-Suche findet nichts, aber ein Skill-Gem heißt so (z. B. „Despair“) → Hinweis
  const other = !out.length && sk ? Object.keys(gems).find((id) => gems[id][7] && gems[id][2] !== 's' && gems[id][0].toLowerCase().includes(q)) : null;
  return { list: out.slice(0, 40), rec: false, other };
}

function bindGemPickers(p) {
  for (const input of buildsEl.querySelectorAll('[data-pick]')) {
    const key = input.dataset.pick, drop = input.closest('.gm-pick').querySelector('.gm-drop');
    let res = [], act = 0;
    const sk = () => (key === 'new' ? null : p.skills[+key]);
    const show = () => {
      const r = gemSearch(input.value, sk());
      res = r.list; act = 0;
      if (!res.length) {
        drop.hidden = !input.value.trim();
        drop.innerHTML = r.other
          ? `<p class="muted small gm-none">${L(`„${esc(gemData(r.other).n)}“ ist ein Skill-Gem, kein Support.`, `“${esc(gemData(r.other).n)}” is a skill gem, not a support.`)}</p>`
          : `<p class="muted small gm-none">${L('Nichts gefunden.', 'Nothing found.')}</p>`;
        return;
      }
      drop.innerHTML = (r.rec ? `<div class="gm-drop-h">${L('Empfohlen für diesen Skill', 'Recommended for this skill')}</div>` : '')
        + res.map((id, k) => {
          const d = gemData(id), bad = sk() && supportFits(sk().id, id) === false;
          return `<button type="button" class="gm-opt c-${d.color} ${d.shown === 2 ? 'lin' : ''} ${bad ? 'bad' : ''} ${k === act ? 'act' : ''}" data-k="${k}" data-gem="${esc(id)}" ${bad ? 'aria-disabled="true"' : ''}>
          <span class="gm-ring">${gemImg(d)}</span><span class="gm-name">${esc(d.n)}<small>${bad ? L('passt nicht zu diesem Skill', 'can’t support this skill') : esc(d.tags.filter((t) => t !== 'Support').join(' · '))}</small></span></button>`;
        }).join('');
      drop.hidden = false;
    };
    const mark = () => drop.querySelectorAll('.gm-opt').forEach((b, k) => { b.classList.toggle('act', k === act); if (k === act) b.scrollIntoView({ block: 'nearest' }); });
    const pick = (id) => {
      if (!id) return;
      if (key !== 'new' && supportFits(sk().id, id) === false) {   // passt laut Spieldaten nicht → nicht wählbar
        toast(L(`${gemData(id).n} kann ${gemData(sk().id).n} nicht unterstützen.`, `${gemData(id).n} can’t support ${gemData(sk().id).n}.`));
        return;
      }
      if (key === 'new') { p.skills = [...(p.skills || []), { id, supports: [] }]; BUILDS.pick = String(p.skills.length - 1); }
      else {
        const s = sk();
        if ((s.supports || []).length >= MAX_SUPPORTS) return;
        s.supports = [...(s.supports || []), { id }]; BUILDS.pick = key;
      }
      p.updated = now(); persist(); renderBuilds();
    };
    input.addEventListener('focus', show);
    input.addEventListener('input', show);
    input.addEventListener('blur', () => setTimeout(() => { drop.hidden = true; }, 120));
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (res.length) { act = (act + (ev.key === 'ArrowDown' ? 1 : -1) + res.length) % res.length; mark(); } }
      else if (ev.key === 'Enter') { ev.preventDefault(); pick(res[act]); }
      else if (ev.key === 'Escape') { input.value = ''; input.blur(); }
    });
    drop.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      const b = ev.target.closest('.gm-opt'); if (!b) return;
      pick(res[+b.dataset.k]);
    });
  }
  if (BUILDS.pick != null) { buildsEl.querySelector(`[data-pick="${BUILDS.pick}"]`)?.focus(); BUILDS.pick = null; }
}

/** Eigenschaften im Gem-Tooltip (Schlüssel aus itemdb.py) */
const GEM_PROPS = {
  level: () => L('Gem-Level', 'Level'), cast: () => L('Zauberzeit', 'Cast Time'), aspd: () => L('Angriffstempo', 'Attack Speed'),
  dmg: () => L('Angriffsschaden', 'Attack Damage'), crit: () => L('Krit-Chance', 'Critical Hit Chance'), cost: () => L('Kosten', 'Cost'),
  reserve: () => L('Reserviert', 'Reservation'), cooldown: () => L('Abklingzeit', 'Cooldown'), uses: () => L('Ladungen', 'Uses'),
  costmul: () => L('Kosten-Multiplikator', 'Cost Multiplier'),
};

/** Tooltip wie im Spiel: Name, Tags, Eigenschaften, Beschreibung, Werte, Qualität */
function gemTip(el) {
  let tip = $('#gm-tip');
  if (!el) { if (tip) tip.hidden = true; return; }
  if (!tip) { tip = document.createElement('div'); tip.id = 'gm-tip'; tip.className = 'gm-tip'; document.body.appendChild(tip); }
  const id = el.dataset.gem, d = gemData(id);
  const p = curBuild(), i = el.dataset.i, j = el.dataset.j;
  const g = p && i != null ? (j != null ? p.skills?.[+i]?.supports?.[+j] : p.skills?.[+i]) : null;
  tip.innerHTML = `<div class="gt-head c-${d.color} ${d.shown === 2 ? 'lin' : ''}">${gemImg(d)}<div><div class="gt-name">${esc(d.n)}</div><div class="gt-tags">${esc(d.tags.join(' · ') || (d.kind === 's' ? 'Support' : 'Skill'))}</div></div></div>
    ${d.info?.p?.length || g?.lv?.length ? `<div class="gt-props">${(d.info?.p || []).map(([k, v]) => `<div>${esc(GEM_PROPS[k]?.() || k)}: <b>${esc(v)}</b></div>`).join('')}
      ${g?.lv?.length ? `<div>${L('Im Build ab Charakter-Level', 'In build at character level')}: <b>${esc(lvShort(g.lv))}</b></div>` : ''}</div>` : ''}
    ${d.text ? `<div class="gt-text">${esc(d.text)}</div>` : ''}
    ${d.stats.length ? `<div class="gt-stats">${d.stats.map((x) => `<div>${esc(x).replace(/\n/g, '<br>')}</div>`).join('')}</div>` : ''}
    ${d.info?.q?.length ? `<div class="gt-qual"><div class="gt-qh">${L('Zusätzliche Effekte durch Qualität:', 'Additional Effects From Quality:')}</div>${d.info.q.map((x) => `<div>${esc(x)}</div>`).join('')}</div>` : ''}
    ${g?.text ? `<div class="gt-note">${esc(g.text)}</div>` : ''}
    ${(() => { const sid = j != null ? p?.skills?.[+i]?.id : el.closest('.gm-card')?.querySelector('.gm-skill')?.dataset.gem; return sid && d.kind === 's' && supportFits(sid, id) === false ? `<div class="gt-bad">${L(`Kann ${esc(gemData(sid).n)} laut Spieldaten nicht unterstützen.`, `Can’t support ${esc(gemData(sid).n)} according to the game data.`)}</div>` : ''; })()}`;
  tip.hidden = false;
  const r = el.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
  let x = r.right + 10, y = r.top;
  if (x + tw > innerWidth - 8) x = Math.max(8, r.left - tw - 10);
  if (y + th > innerHeight - 8) y = Math.max(8, innerHeight - th - 8);
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
}

function openGemEditor(p, i, j) {
  const sk = p.skills[i], g = j != null ? sk.supports[j] : sk, d = gemData(g.id);
  const iv = g.lv?.[0] || [];
  const m = openModal(`${modalHead(esc(d.n))}
    <div class="modal-body">
      <div class="ie-row"><label class="field"><span>${L('Ab Charakter-Level', 'From character level')}</span><input id="ge-from" type="number" min="1" max="100" value="${iv[0] || ''}"></label>
        <label class="field"><span>${L('Bis Level (leer = bis zum Ende)', 'To level (empty = until the end)')}</span><input id="ge-to" type="number" min="1" max="100" value="${iv[1] && iv[1] < 100 ? iv[1] : ''}"></label></div>
      ${(g.lv?.length || 0) > 1 ? `<p class="muted small">${L('Dieses Gem hat mehrere Level-Bereiche aus der Build-Datei; Ändern ersetzt sie durch einen.', 'This gem has several level ranges from the build file; changing replaces them with one.')}</p>` : ''}
      <label class="field"><span>${L('Notiz', 'Note')}</span><textarea id="ge-text" rows="3">${esc(g.text || '')}</textarea></label>
      ${j == null && p.skills.length > 1 ? `<label class="field"><span>${L('Position', 'Position')}</span><select class="select" id="ge-pos">${p.skills.map((_, k) => `<option value="${k}" ${k === i ? 'selected' : ''}>${k + 1}</option>`).join('')}</select></label>` : ''}
    </div>
    <div class="modal-foot"><button class="btn btn-ghost" id="ge-del">${icon('trash')}${j == null ? L('Skill entfernen', 'Remove skill') : L('Support entfernen', 'Remove support')}</button><span class="spacer"></span>
      <button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button><button class="btn btn-primary" id="ge-save">${L('Speichern', 'Save')}</button></div>`, { small: true });
  $('#ge-save', m).onclick = () => {
    const from = +$('#ge-from', m).value, to = +$('#ge-to', m).value;
    if (from !== (iv[0] || 0) || to !== (iv[1] && iv[1] < 100 ? iv[1] : 0)) {
      if (from > 0) g.lv = [[from, to >= from ? to : 100]]; else delete g.lv;
    }
    const text = $('#ge-text', m).value.trim();
    if (text) g.text = text; else delete g.text;
    const pos = $('#ge-pos', m);
    if (pos && +pos.value !== i) { p.skills.splice(i, 1); p.skills.splice(+pos.value, 0, sk); }
    p.updated = now(); persist(); closeModal(); renderBuilds();
  };
  $('#ge-del', m).onclick = () => {
    closeModal();
    undoable(L(`${d.n} entfernt`, `${d.n} removed`), () => { const b = curBuild(); if (j == null) b.skills.splice(i, 1); else b.skills[i].supports.splice(j, 1); b.updated = now(); });
  };
}

/** Keystones/Notables kurz für die Übersicht */
/* ------------------------------------------------------------ Passiv- und Atlas-Baum direkt im Build */
function atlasChoice(p) {
  const plans = D.atlas || [];
  return `<div class="empty bp-atlas-choice"><strong>${L('Noch kein Atlas-Baum für diesen Build', 'No atlas tree for this build yet')}</strong>
    ${L('Lege einen eigenen Atlas-Plan für diesen Build an oder nimm einen vorhandenen. Der Plan erscheint auch auf der Seite „Atlas-Baum“.', 'Create an atlas plan for this build or use an existing one. The plan also shows up on the “Atlas tree” page.')}
    <div class="bp-atlas-row"><button class="btn btn-primary" data-action="build-atlas-new">${icon('plus')}${L('Neuer Atlas-Plan', 'New atlas plan')}</button>
      ${plans.length ? `<span class="muted">${L('oder', 'or')}</span><select class="select" id="bp-atlas-pick">${plans.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select>
        <button class="btn" data-action="build-atlas-link">${L('Verknüpfen', 'Link')}</button>` : ''}</div></div>`;
}

function embedUnmount() {
  if (!BUILDS.embed) return;
  if (BUILDS.embed.startsWith('tree:')) unmountTree(); else window.ATLAS?.unmount();
  BUILDS.embed = null;
}

function embedMount(p, el) {
  if (BUILDS.tab === 'tree') {
    if (TREE.planId !== p.id) { TREE.view = null; TREE.level = p.lv ? TREE.level : null; TREE.follow = false; }
    TREE.planId = p.id;
    BUILDS.embed = `tree:${p.id}`;
    mountTree(el, { embed: true });
  } else {
    BUILDS.embed = `atlas:${p.id}:${p.atlas}`;
    window.ATLAS.mount(el, p.atlas);
  }
}

/* ------------------------------------------------------------ Seite */
let buildsEl = null;
const _lineTried = new Set();
function renderBuilds() {
  if (!buildsEl || view.type !== 'builds') return;
  const p = view.id && D.trees.find((t) => t.id === view.id);
  if (view.id && !p) { view = { type: 'builds' }; }
  if (p) autoRefresh(p);
  // Jeder Build zeigt seinen eigenen Baum (Liga) – Übersicht/Notables brauchen dessen Daten
  if (p && planLine(p) !== TREE.line && BUILDS.tab !== 'tree') {
    if (TREE.lines[planLine(p)]) useLine(planLine(p));
    else if (!_lineTried.has(planLine(p))) { _lineTried.add(planLine(p)); ensureLine(planLine(p)).then(() => renderBuilds()); }
  }
  gemTip(null);
  if (p && BUILDS.tab === 'atlas' && p.atlas && !D.atlas.some((a) => a.id === p.atlas)) delete p.atlas;   // Plan inzwischen gelöscht
  const want = !p ? null : BUILDS.tab === 'tree' ? `tree:${p.id}` : BUILDS.tab === 'atlas' && p.atlas ? `atlas:${p.id}:${p.atlas}` : null;
  // Eingebetteter Baum ist schon da → nur Kopf neu, Baum selbst aktualisiert sich
  if (want && want === BUILDS.embed && $('#bp-top', buildsEl)) {
    $('#bp-top', buildsEl).innerHTML = buildTop(p);
    if (want.startsWith('tree:')) refreshTreeUI(); else window.ATLAS.update();
    return;
  }
  embedUnmount();
  const scroll = $('#content').scrollTop;
  buildsEl.innerHTML = p ? `<div id="bp-top">${buildTop(p)}</div>
    <div class="bp-body ${want ? 'bp-embed' : ''}" id="bp-body">${want ? '' : BUILDS.tab === 'atlas' ? atlasChoice(p) : buildBody(p)}</div>` : buildList();
  $('#content').scrollTop = want ? 0 : scroll;
  if (want) { embedMount(p, $('#bp-body', buildsEl)); return; }
  const q = $('#bp-q', buildsEl);
  q?.addEventListener('input', () => { BUILDS.filter = q.value; const pos = q.selectionStart; renderBuilds(); const n = $('#bp-q', buildsEl); n.focus(); n.setSelectionRange(pos, pos); });
  $('#bp-cls', buildsEl)?.addEventListener('change', (ev) => { BUILDS.cls = ev.target.value; renderBuilds(); });
  buildsEl.querySelectorAll('textarea[data-note]').forEach((ta) => ta.addEventListener('change', () => {
    const k = ta.dataset.note;
    if (p[k] && typeof p[k] === 'object') return;   // notes = Knoten-Notizen aus einer Build-Datei → nicht überschreiben
    if (ta.value.trim()) p[k] = ta.value; else delete p[k];
    p.updated = now(); persist();
  }));
  if (p && BUILDS.tab === 'overview') { bindGemPickers(p); buildsEl.querySelectorAll('textarea[data-note]').forEach(autoGrow); }
  if (p && BUILDS.tab === 'log') { bindLogChar(p); updateBuildLog(); }
}

PAGES.builds = {
  async mount(el) {
    buildsEl = el;
    BUILDS.embed = null;
    if (!el.dataset.gemTips) {   // Gem-Tooltips über alle Gems (Karten und Suchergebnisse)
      el.dataset.gemTips = '1';
      el.addEventListener('mouseover', (ev) => { if (view.type !== 'builds') return; const g = ev.target.closest('[data-gem]'); gemTip(g && el.contains(g) ? g : null); });
      el.addEventListener('mouseleave', () => gemTip(null));
    }
    el.innerHTML = `<div class="empty"><span class="spinner"></span>${L('Lade …', 'Loading …')}</div>`;
    const open = view.id && D.trees.find((t) => t.id === view.id);
    await Promise.all([ensureLine(open ? planLine(open) : null), loadItems()]);
    if (view.type === 'builds') renderBuilds();
    // Bäume der anderen Builds im Hintergrund (Porträts/Klassen der Karten)
    for (const line of new Set(D.trees.map(planLine))) if (!TREE.lines[line]) fetchLine(line).then(() => { if (view.type === 'builds' && !view.id) renderBuilds(); }, () => {});
  },
  update: () => renderBuilds(),
  unmount: () => { embedUnmount(); gemTip(null); buildsEl = null; },
};

const curBuild = () => D.trees.find((t) => t.id === view.id);
Object.assign(ACTIONS, {
  'build-menu': (a) => {
    const p = D.trees.find((t) => t.id === a.dataset.id);
    if (!p) return;
    const same = D.trees.filter((t) => !!t.fav === !!p.fav).sort(listOrder), k = same.indexOf(p);
    const filtered = !!(BUILDS.filter.trim() || BUILDS.cls);
    openPop(a, [
      { icon: 'edit', label: L('Bearbeiten (Name, Klasse, Stichworte)', 'Edit (name, class, tags)'), run: () => ACTIONS['build-edit']({ dataset: { id: p.id } }) },
      { icon: 'copy', label: L('Duplizieren', 'Duplicate'), run: () => duplicateBuild(p) },
      { icon: 'share', label: L('Teilen / exportieren …', 'Share / export …'), run: () => openExport(p.id) },
      { icon: 'code', label: L('Plan-Code kopieren', 'Copy plan code'), run: async () => copy(await planCode(p)) },
      ...(p.meta?.src?.url ? [{ icon: 'refresh', label: L('Von poe.ninja aktualisieren', 'Refresh from poe.ninja'), run: () => runRefresh(p, false) }] : []),
      ...(p.meta?.src?.url && !window.STATIC ? [{ icon: 'external', label: L('In Path of Building öffnen', 'Open in Path of Building'), run: () => openInPoB(p) }] : []),
      '-',
      { icon: 'up', label: L('Nach oben', 'Move up'), off: k <= 0 || filtered, run: () => moveBuild(p, -1) },
      { icon: 'down', label: L('Nach unten', 'Move down'), off: k >= same.length - 1 || filtered, run: () => moveBuild(p, 1) },
      '-',
      { icon: 'trash', label: L('Löschen', 'Delete'), danger: true, run: () => ACTIONS['build-delete']({ dataset: { id: p.id } }) },
    ]);
  },
  'build-open': (a, ev) => {
    if (ev.target.closest('.bp-fav, .bp-more')) return;
    BUILDS.tab = 'overview'; TREE.edit = false; BUILDS.slot = null; setView({ type: 'builds', id: a.dataset.id });
  },
  'build-refresh': (a) => { const p = D.trees.find((t) => t.id === a.dataset.id); if (p) runRefresh(p, false); },
  'build-pob': (a) => { const p = D.trees.find((t) => t.id === a.dataset.id); if (p?.meta?.src?.url) openInPoB(p); },
  'build-auto': (a) => { const p = D.trees.find((t) => t.id === a.dataset.id); if (!p?.meta?.src) return; p.meta.src.auto = a.checked; persist(); },
  'build-tab': (a) => { BUILDS.tab = tabOf(a.dataset.tab); renderBuilds(); scrollToPart(a.dataset.tab); },
  'gem-edit': (a) => openGemEditor(curBuild(), +a.dataset.i, a.dataset.j != null ? +a.dataset.j : null),
  'build-atlas-new': () => {
    const p = curBuild(), a = { id: uid(), name: p.name, tv: window.ATLAS.lineFor(planLine(p)), nodes: [], updated: now() };   // Atlas der Liga des Builds
    (D.atlas ||= []).push(a); p.atlas = a.id; p.updated = now(); persist(); renderBuilds(); window.ATLAS.setEdit(true); window.ATLAS.update();
  },
  'build-atlas-link': () => { const p = curBuild(); p.atlas = $('#bp-atlas-pick').value; p.updated = now(); persist(); renderBuilds(); },
  'build-atlas-unlink': () => { const p = curBuild(); if (!p) return; delete p.atlas; p.updated = now(); persist(); renderBuilds(); toast(L('Verknüpfung gelöst – der Plan bleibt im Atlas-Baum.', 'Unlinked – the plan stays in the atlas tree.')); },
  'build-set': (a) => { BUILDS.set = +a.dataset.set; if (/^(Weapon|Offhand)/.test(BUILDS.slot || '')) BUILDS.slot = null; renderBuilds(); },
  'build-fav': (a) => { const p = D.trees.find((t) => t.id === a.dataset.id); p.fav = !p.fav; persist(); renderBuilds(); },
  'build-slot': (a) => {
    const p = curBuild(), key = a.dataset.slot;
    if (!p.gear?.[key]) { openItemEditor(p, key); return; }
    BUILDS.slot = BUILDS.slot === key ? null : key; renderBuilds();
  },
  'build-item-edit': (a) => openItemEditor(curBuild(), a.dataset.slot),
  'build-item-copy': (a) => copy(curBuild().gear[a.dataset.slot].text),
  'build-item-remove': (a) => {
    const key = a.dataset.slot;
    BUILDS.slot = null;
    undoable(L(`${slotLabel(key)} geleert`, `${slotLabel(key)} cleared`), () => { const p = curBuild(); delete p.gear[key]; p.updated = now(); });
  },
  'build-totree': () => { BUILDS.tab = 'tree'; renderBuilds(); },
  'build-new': async () => {
    if (!await ensureLine(null)) { toast(TREE.error || L('Baum nicht verfügbar', 'Tree not available')); return; }
    const c = TREE.data.classes[0];
    const p = { id: uid(), name: L(`Build ${D.trees.length + 1}`, `Build ${D.trees.length + 1}`), tv: TREE.line, cls: c.idx, asc: c.asc[0]?.id || null, nodes: [], created: now(), updated: now() };
    D.trees.push(p); persist();
    BUILDS.tab = 'overview'; TREE.edit = true; setView({ type: 'builds', id: p.id });   // neuer Build: Baum gleich bearbeitbar
    ACTIONS['build-edit']();
  },
  'build-edit': async (a) => {
    const p = D.trees.find((t) => t.id === a?.dataset?.id) || curBuild();
    if (!await ensureLine(planLine(p))) { toast(TREE.error || L('Baum nicht verfügbar', 'Tree not available')); return; }
    const classes = TREE.data.classes;
    const m = openModal(`${modalHead(L('Build bearbeiten', 'Edit build'))}
      <div class="modal-body">
        <label class="field"><span>Name</span><input id="be-name" value="${esc(p.name)}"></label>
        <div class="ie-row"><label class="field"><span>${L('Klasse', 'Class')}</span><select class="select" id="be-cls">${classes.map((c) => `<option value="${c.idx}" ${c.idx === p.cls ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
          <label class="field"><span>${L('Aszendenz', 'Ascendancy')}</span><select class="select" id="be-asc"></select></label></div>
        <label class="field"><span>${L('Stichworte (mit Komma getrennt)', 'Tags (comma separated)')}</span><input id="be-tags" value="${esc((p.tags || []).join(', '))}" placeholder="Starter, Leveling, Endgame, SSF"></label>
        <label class="field"><span>${L('Link zum Guide', 'Guide link')}</span><input id="be-link" value="${esc(p.meta?.link || '')}" placeholder="https://mobalytics.gg/poe-2/builds/…"></label>
        <label class="field"><span>${L('Autor', 'Author')}</span><input id="be-author" value="${esc(p.meta?.author || '')}"></label>
      </div>
      <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
        <button class="btn btn-primary" id="be-save">${L('Speichern', 'Save')}</button></div>`, { small: true });
    const cls = $('#be-cls', m), asc = $('#be-asc', m);
    const fillAsc = () => { const c = classes.find((x) => x.idx === +cls.value); asc.innerHTML = c.asc.map((a) => `<option value="${a.id}" ${a.id === p.asc ? 'selected' : ''}>${esc(a.name)}</option>`).join(''); };
    cls.onchange = fillAsc; fillAsc();
    $('#be-save', m).onclick = () => {
      p.name = $('#be-name', m).value.trim() || p.name;
      const changed = +cls.value !== p.cls || asc.value !== p.asc;
      p.cls = +cls.value; p.asc = asc.value || null;
      if (changed && !p.lv && !p.ws) prune(p);
      p.tags = $('#be-tags', m).value.split(',').map((t) => t.trim()).filter(Boolean);
      p.meta = { ...(p.meta || {}), link: $('#be-link', m).value.trim(), author: $('#be-author', m).value.trim() };
      p.updated = now(); persist(); closeModal(); renderBuilds();
    };
    $('#be-name', m).select();
  },
  'build-delete': (a) => {
    const p = D.trees.find((t) => t.id === a?.dataset?.id) || curBuild();
    if (!p) return;
    askConfirm({ title: L(`Build „${p.name}“ löschen?`, `Delete build “${p.name}”?`), ok: L('Löschen', 'Delete'),
      text: L('Baum, Gems, Ausrüstung und Notizen dieses Builds werden entfernt.', 'Its tree, gems, gear and notes will be removed.') },
    () => undoable(L(`„${p.name}“ gelöscht`, `“${p.name}” deleted`), () => { D.trees = D.trees.filter((t) => t.id !== p.id); if (view.id === p.id) view = { type: 'builds' }; if (TREE.planId === p.id) TREE.planId = null; }));
  },
});
