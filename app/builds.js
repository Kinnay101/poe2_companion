'use strict';
/* Builds: ein Build = ein Skill-Tree-Plan (D.trees) mit Notizen, Stichworten, Gems und Ausrüstung.
   Item-Bilder und -Namen kommen über den Server von RePoE (aus den Spieldateien ausgelesen). */

ICONS.shield = '<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/>';
ICONS.heart = '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>';
ICONS.down = '<path d="M12 5v14M6 13l6 6 6-6"/>';
ICONS.book = '<path d="M12 6.5C10 5 7.500 4.500 4 4.500v13.500c3.500 0 6 .5 8 2 2-1.500 4.500-2 8-2V4.500c-3.500 0-6 .5-8 2zM12 6.500V20"/>';

let ITEMDB = null;   // { bases, uniques, gems, game }
const BUILDS = { kind: NAV.builds?.list?.[NAV.builds.i]?.sub?.kind || 'build', edit: null, tab: 'overview', set: 1, slot: null, filter: '', cls: '', line: '', art: {}, pick: null, embed: null };   // kind: Umschalter der Liste 'build' | 'guide'; edit: ID des Builds, der gerade bearbeitet wird; embed: eingebetteter Baum 'tree:<id>' / 'atlas:<id>'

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
  Amulet: { de: 'Amu\u00adlett', en: 'Amulet', area: 'am', cls: /Amulet/ },
  Ring: { de: 'Ring links', en: 'Left ring', area: 'r1', cls: /Ring/ },
  Ring2: { de: 'Ring rechts', en: 'Right ring', area: 'r2', cls: /Ring/ },
  Belt: { de: 'Gürtel', en: 'Belt', area: 'bl', cls: /Belt/ },
  Flask1: { de: 'Lebens\u00adfläsch\u00adchen', en: 'Life flask', area: 'f1', cls: /LifeFlask/ },
  Flask2: { de: 'Mana\u00adfläsch\u00adchen', en: 'Mana flask', area: 'f2', cls: /ManaFlask/ },
  Charm1: { de: 'Talis\u00adman 1', en: 'Charm 1', area: 'c1', cls: /UtilityFlask/ },
  Charm2: { de: 'Talis\u00adman 2', en: 'Charm 2', area: 'c2', cls: /UtilityFlask/ },
  Charm3: { de: 'Talis\u00adman 3', en: 'Charm 3', area: 'c3', cls: /UtilityFlask/ },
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
  if (map[id.replace(/1$/, '')]) return map[id.replace(/1$/, '')];   // Mobalytics: Helm1, BodyArmour1, Gloves1 …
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
      mods.push({ t: l.replace(/(\s*\((implicit|rune|enchant|crafted|fractured|desecrated)\))+\s*$/i, ''), k });
    }
  }
  const item = { name, base, rarity, mods, cls: clsLine ? clsLine.split(':')[1].trim() : '' };
  item.q = +(String(text).match(/^(?:Quality|Qualität)[^:\n]*:\s*\+?(\d+)/im)?.[1] || 0);
  const lvReq = String(text).match(/^(?:Requires|Requirements|Benötigt|Anforderungen)\b[^\n]*(?:\n)?[^\n]*?(?:Level|Stufe):?\s*(\d+)/im);
  if (lvReq) item.rq = +lvReq[1];
  const sock = String(text).match(/^(?:Sockets|Fassungen):\s*(\S[^\n]*)$/im)?.[1].trim().split(/\s+/).length;
  if (sock) item.sockets = sock;
  const il = String(text).match(/^(?:Item Level|Gegenstandsstufe):\s*(\d+)/im);
  if (il) item.il = +il[1];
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
/** Steht der Build unter „Guides“? p.isGuide = fest eingeordnet (Import unter Guides, Menü); fehlt es, zählt, ob ein anderer Build ihn als Ziel hat */
const isGuide = (p) => p.isGuide ?? (!p.guide && D.trees.some((t) => t.guide === p.id));
/** Vor dem Lösen/Löschen: der Guide von p bleibt unter „Guides“, auch wenn kein Build mehr auf ihn zeigt */
const keepGuide = (p) => { const g = guideOf(p); if (g && isGuide(g)) g.isGuide = true; };
/** Varianten eines Guides (Mobalytics: „lvl 65+“, „lvl 90“ …; vg/vn/vi, siehe groupVariants() in build.js) in ihrer Reihenfolge; ohne Gruppe nur p selbst */
const variants = (p) => (!p ? [] : !p.vg ? [p] : D.trees.filter((t) => t.vg === p.vg && isGuide(t) === isGuide(p)).sort((a, b) => (a.vi ?? 0) - (b.vi ?? 0)));
const vKey = (p) => `${p.vg}|${isGuide(p) ? 1 : 0}`;
/** Zuletzt angesehene Variante je Gruppe (Karte der Liste öffnet sie wieder) */
const lastVariant = (() => { try { return JSON.parse(localStorage.getItem('poe2c.variant')) || {}; } catch { return {}; } })();
function rememberVariant(p) {
  if (!p?.vg || lastVariant[vKey(p)] === p.id) return;
  lastVariant[vKey(p)] = p.id;
  localStorage.setItem('poe2c.variant', JSON.stringify(lastVariant));
}
/** Was die Karte einer Gruppe öffnet: zuletzt angesehene Variante, sonst die erste */
const openVariant = (p) => { const v = variants(p); return v.find((t) => t.id === lastVariant[vKey(p)]) || v[0] || p; };
/** Eine Karte pro Gruppe */
function oneCard(list) {
  const seen = new Set();
  return list.filter((p) => { if (!p.vg) return true; const k = vKey(p); if (seen.has(k)) return false; seen.add(k); return true; });
}
/** Umschalter zwischen den Varianten; action = build-variant (Guide selbst) bzw. guide-variant (Reiter „Guide“ eines Builds) */
function variantSeg(p, action) {
  const v = variants(p);
  if (v.length < 2) return '';
  return `<div class="bp-variants"><span class="muted small">${L('Variante', 'Variant')}</span><div class="seg">${v.map((t) => `<button class="${t.id === p.id ? 'on' : ''}" aria-pressed="${t.id === p.id}" data-action="${action}" data-id="${t.id}">${esc(t.vn || t.name)}</button>`).join('')}</div></div>`;
}
function buildCard(p) {
  const gems = (p.skills || []).slice(0, 6), vs = variants(p), shown = vs.length > 1 ? openVariant(p) : p;
  return `<article class="bp-card" data-action="build-open" data-id="${shown.id}" data-group="${p.fav ? 'fav' : ''}">
    ${portrait(p, 64)}
    <div class="bp-card-main">
      <h3>${esc(p.name)}</h3>
      <div class="muted small">${ascName(p)}${TREE.current && planLine(p) !== TREE.current ? ` · <span class="bp-line" title="${esc(L('Baum der Liga dieses Builds', 'Tree of this build’s league'))}">${L('Baum', 'Tree')} ${esc(planLine(p))}</span>` : ''}${p.meta?.author ? ` · ${L('von', 'by')} ${esc(p.meta.author)}` : ''} · ${L('geändert', 'updated')} ${fmtDate(p.updated)}</div>
      ${vs.length > 1 ? `<div class="bp-vchips">${vs.map((t) => `<button class="tag ${t.id === shown.id ? 'on' : ''}" data-action="build-open" data-id="${t.id}" title="${L('Variante öffnen', 'Open variant')}">${esc(t.vn || t.name)}</button>`).join('')}</div>`
    : p.vn ? `<div class="muted bp-vn">${esc(p.vn)}</div>` : ''}
      ${gems.length ? `<div class="bp-gems">${gems.map((g) => { const [n, art] = gemInfo(g.id); return art ? `<img src="${artUrl(art)}" alt="" title="${esc(n)}">` : ''; }).join('')}</div>` : ''}
    </div>
    <div class="bp-card-side">
      ${(p.tags || []).length ? `<div class="bp-card-tags">${p.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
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
  const last = Math.max(p.stats ? Date.parse(src.at || 0) || 0 : 0, autoTried[p.id] || 0);   // ohne Werte (vor 1.0.1 geladen) gleich nachholen
  if (Date.now() - last < AUTO_EVERY) return;
  autoTried[p.id] = Date.now();
  runRefresh(p, true);
}
/** „Charakter öffnen“ geklickt: poe.ninja holt Charaktere nur ab und zu aus dem Spiel, sofort nur über „Refresh character“ auf der Profilseite
 *  (angemeldet). Kommt man danach zurück, gleich neu laden statt erst nach AUTO_EVERY – auch mehrmals, NINJA_WAIT lang. */
const NINJA_WAIT = 10 * 60e3;
let ninjaVisit = null;   // {id, until, last}
document.addEventListener('click', (ev) => { const a = ev.target.closest?.('a[data-ninja]'); if (a) ninjaVisit = { id: a.dataset.ninja, until: Date.now() + NINJA_WAIT, last: 0 }; }, true);
window.addEventListener('focus', () => {
  const v = ninjaVisit, p = v && Date.now() < v.until && view.type === 'builds' && D.trees.find((t) => t.id === v.id);
  if (!p?.meta?.src?.url || view.id !== p.id) return;
  if (refreshing || !TREE.nodes || Date.now() - v.last < 10e3) return;   // 10 s: so lange gilt ein Abruf auf dem Server
  v.last = autoTried[p.id] = Date.now();
  runRefresh(p, true);
});
window.addEventListener('focus', () => { if (view.type === 'builds' && view.id) autoShown(D.trees.find((t) => t.id === view.id)); });
/** Im Reiter „Guide“ auch den Guide prüfen (nacheinander: nach jedem Abruf wird neu gezeichnet) */
function autoShown(p) { autoRefresh(p); if (BUILDS.tab === 'guide') autoRefresh(guideOf(p)); }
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

/** Reihenfolge der Liste: Favoriten zuerst, dann eigene Reihenfolge (ord, nach dem Verschieben), neue Builds ohne ord ganz oben */
const listOrder = (a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || (a.ord ?? -1) - (b.ord ?? -1) || String(b.updated).localeCompare(String(a.updated));
DRAG_SAVE.builds = (ids) => {   // Ziehen: app.js; eine Karte = alle Varianten
  const pos = new Map();
  ids.forEach((id, i) => { const p = D.trees.find((t) => t.id === id); for (const t of variants(p)) pos.set(t.id, i); });
  for (const t of D.trees) if (pos.has(t.id)) t.ord = pos.get(t.id);
};
function moveKind(p) {
  const vs = variants(p), olds = vs.map((t) => t.isGuide), to = !isGuide(p);
  vs.forEach((t) => { t.isGuide = to; }); persist(); renderBuilds();
  toast(to ? L(`„${p.name}“ steht jetzt unter „Guides“.`, `“${p.name}” is now under “Guides”.`) : L(`„${p.name}“ steht jetzt unter „Builds“.`, `“${p.name}” is now under “Builds”.`),
    { label: L('Rückgängig', 'Undo'), fn: () => { vs.forEach((x, i) => { const b = D.trees.find((t) => t.id === x.id); if (!b) return; if (olds[i] == null) delete b.isGuide; else b.isGuide = olds[i]; }); persist(); renderBuilds(); } });
}
function duplicateBuild(p) {
  const c = JSON.parse(JSON.stringify(p));
  c.id = uid(); c.name = `${p.vg && variants(p).length > 1 ? `${p.name} – ${p.vn}` : p.name} ${L('(Kopie)', '(copy)')}`; c.created = c.updated = now(); delete c.ord; delete c.fav;
  delete c.vg; delete c.vn; delete c.vi;   // Kopie = eigener Eintrag, keine weitere Variante
  if (isGuide(p)) c.isGuide = true;
  if (c.meta?.src) {   // Kopie eines poe.ninja-Charakters = eigener Build: wird nicht mehr überschrieben und ist bearbeitbar
    const ch = ninjaChar(c.meta.src.url || '');
    if (ch && !c.logChar) c.logChar = ch;
    delete c.meta.src;
  }
  if (p.atlas) { const a = D.atlas?.find((x) => x.id === p.atlas); if (a) { const ac = { ...JSON.parse(JSON.stringify(a)), id: uid(), name: `${a.name} ${L('(Kopie)', '(copy)')}`, updated: now() }; D.atlas.push(ac); c.atlas = ac.id; } }
  D.trees.push(c); persist(); renderBuilds();
  toast(L(`„${c.name}“ angelegt.`, `“${c.name}” created.`));
  return c;
}

/* Bearbeiten: Builds sind standardmäßig nur zum Ansehen; BUILDS.edit gilt für Ausrüstung, Gems und Passivbaum.
   poe.ninja-Charaktere zeigen immer den Stand aus dem Spiel und werden nie direkt geändert, nur als Kopie. */
const editing = (p) => !!p && BUILDS.edit === p.id;
function editBuild(p) {
  if (!p.meta?.src?.url) { BUILDS.edit = p.id; renderBuilds(); return; }
  askConfirm({ title: L('Kopie bearbeiten?', 'Edit a copy?'), ok: L('Kopie erstellen', 'Create copy'), danger: false,
    text: L('Dieser Charakter kommt von poe.ninja und zeigt immer den Stand aus dem Spiel. Zum Ausprobieren legt die App eine Kopie an, die du frei ändern kannst – das Original bleibt, wie es ist.',
      'This character comes from poe.ninja and always shows its state in the game. To try things out, the app creates a copy you can change freely – the original stays as it is.') },
  () => { const c = duplicateBuild(p); setView({ type: 'builds', id: c.id }); BUILDS.edit = c.id; renderBuilds(); });
}

/** Liga je Spielversion (= Baum-Linie). Neue Liga: hier eintragen; bis dahin steht für die laufende Version der Name von poe.ninja da */
const LEAGUES = { '0.2': 'Dawn of the Hunt', '0.3': 'Rise of the Abyssal', '0.4': 'Fate of the Vaal', '0.5': 'Runes of Aldur', '1.0': 'Conquerors of Wraeclast' };
const leagueName = (line) => { const n = LEAGUES[line] || (line === TREE.current && autoLeague()) || ''; return n ? `${n} (${line})` : line; };
function buildList() {
  const q = BUILDS.filter.trim().toLowerCase(), guides = BUILDS.kind === 'guide';
  const lines = [...new Set([TREE.current, ...D.trees.map(planLine)].filter(Boolean))].sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  if (!lines.includes(BUILDS.line)) BUILDS.line = '';
  const found = D.trees.filter((p) => (!BUILDS.cls || p.cls === +BUILDS.cls) && (!BUILDS.line || planLine(p) === BUILDS.line)
    && (!q || [p.name, p.meta?.author, ...(p.tags || [])].some((s) => String(s || '').toLowerCase().includes(q))));
  const list = oneCard(found.filter((p) => isGuide(p) === guides).sort(listOrder));   // Varianten eines Guides = eine Karte
  const nGuides = oneCard(found.filter(isGuide)).length, nBuilds = oneCard(found.filter((p) => !isGuide(p))).length, any = D.trees.some((p) => isGuide(p) === guides);
  const classes = (TREE.lines[TREE.current] || TREE).data?.classes || [];
  const tab = (k, label, n) => `<button class="${BUILDS.kind === k ? 'on' : ''}" aria-pressed="${BUILDS.kind === k}" data-action="build-kind" data-kind="${k}">${label} <span class="bp-count">${n}</span></button>`;
  return `<div class="page-head"><div><h1>Builds &amp; Guides</h1><p>${guides
    ? L('Builds, denen du folgst. Im Reiter „Guide“ deines Builds siehst du, was dir noch fehlt.', 'Builds you follow. The “Guide” tab of your own build shows what you are still missing.')
    : L('Deine Builds: Skill Tree, Gems und Ausrüstung an einem Ort.', 'Your builds: skill tree, gems and equipment in one place.')}${list.length > 1 ? ` ${isTouch() ? L('Zum Ordnen gedrückt halten und ziehen.', 'Hold and drag to reorder.') : L('Zum Ordnen ziehen.', 'Drag to reorder.')}` : ''}</p></div>
      <div class="page-tools"><button class="btn" data-action="tree-import">${icon('download')}${L('Importieren', 'Import')}</button>
      <button class="btn btn-primary" data-action="build-new">${icon('plus')}${guides ? L('Neuer Guide', 'New guide') : L('Neuer Build', 'New build')}</button></div></div>
    <div class="bp-filter">
      <div class="seg">${tab('build', 'Builds', nBuilds)}${tab('guide', 'Guides', nGuides)}</div>
      <label class="search">${icon('search')}<input id="bp-q" placeholder="${L('Name, Autor oder Stichwort …', 'Name, author or tag …')}" value="${esc(BUILDS.filter)}"></label>
      <select class="select" id="bp-cls"><option value="">${L('Alle Klassen', 'All classes')}</option>${classes.map((c) => `<option value="${c.idx}" ${String(c.idx) === BUILDS.cls ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <select class="select" id="bp-line" aria-label="${L('Liga', 'League')}"><option value="">${L('Alle Ligen', 'All leagues')}</option>${lines.map((l) => `<option value="${esc(l)}" ${l === BUILDS.line ? 'selected' : ''}>${esc(leagueName(l))}</option>`).join('')}</select>
    </div>
    ${list.length ? `<div class="bp-list" ${!q && !BUILDS.cls && !BUILDS.line && list.length > 1 ? 'data-drag="builds"' : ''}>${list.map(buildCard).join('')}</div>`
      : `<div class="empty"><strong>${any ? (guides ? L('Kein Guide passt zur Suche.', 'No guide matches.') : L('Kein Build passt zur Suche.', 'No build matches.')) : guides ? L('Noch keine Guides', 'No guides yet') : L('Noch keine Builds', 'No builds yet')}</strong>
        ${any ? '' : guides ? L('Importiere einen Build, dem du folgst (z. B. „Download Build File“ bei Mobalytics). Vorhandene Builds verschiebst du über das Drei-Punkte-Menü hierher.', 'Import a build you follow (e.g. “Download Build File” on Mobalytics). Move existing builds here with their three-dot menu.')
    : L('Lege einen neuen Build an oder importiere eine Build-Datei (z. B. „Download Build File“ bei Mobalytics oder poe.ninja).', 'Create a new build or import a build file (e.g. “Download Build File” on Mobalytics or poe.ninja).')}</div>`}`;
}

/* ------------------------------------------------------------ Detail */
function buildTop(p) {
  const tabs = [['overview', L('Übersicht', 'Overview')], ['tree', L('Passivbaum', 'Passive tree')], ['atlas', L('Atlas-Baum', 'Atlas tree')],
    ...(isGuide(p) ? [] : [['guide', 'Guide'], ['log', L('Spielprotokoll', 'Game log')]])];   // ein Guide braucht selbst kein Ziel und ist kein eigener Charakter
  const pts = TREE.nodes ? points(p) : null;
  return `<div class="bp-head" data-tab="${BUILDS.tab}">
      <button class="icon-btn" data-action="nav" data-type="builds" title="${L('Zurück', 'Back')}">${icon('left')}</button>
      ${portrait(p, 72)}
      <div class="bp-title"><h1>${esc(p.name)} ${p.fav ? `<span class="bp-favmark">${icon('heart')}</span>` : ''}</h1>
        <div class="muted">${ascName(p)}${TREE.current && planLine(p) !== TREE.current ? ` · <span title="${esc(L('Baum der Liga dieses Builds – umstellen im Reiter „Passivbaum“', 'Tree of this build’s league – switch it in the “Passive tree” tab'))}">${L('Baum', 'Tree')} ${esc(lineLabel(planLine(p)))}</span>` : ''}${p.meta?.author ? ` · ${L('von', 'by')} ${esc(p.meta.author)}` : ''}${pts ? ` · ${pts.total} ${L('Punkte', 'points')}, ${pts.asc}/${ASC_POINTS} ${L('Aszendenz', 'ascendancy')}` : ''}</div>
        ${(p.tags || []).length ? `<div class="bp-tags">${p.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
        ${variants(p).length < 2 && p.vn ? `<div class="muted small">${L('Variante', 'Variant')}: ${esc(p.vn)}</div>` : ''}</div>
      <div class="bp-head-acts"><button class="icon-btn bp-fav ${p.fav ? 'on' : ''}" data-action="build-fav" data-id="${p.id}" title="${L('Favorit', 'Favourite')}">${icon('heart')}</button>
      ${isGuide(p) && !p.meta?.src?.url ? `<button class="icon-btn" data-action="guide-update" data-id="${p.id}" title="${L('Neue Version einspielen', 'Import new version')}">${icon('refresh')}</button>` : ''}
      <button class="icon-btn" data-action="build-edit" title="${L('Name, Stichworte und Guide-Link', 'Name, tags and guide link')}">${icon('settings')}</button>
      <button class="icon-btn" data-action="tree-export" title="${L('Exportieren', 'Export')}">${icon('share')}</button>
      <button class="icon-btn" data-action="build-delete" title="${L('Löschen', 'Delete')}">${icon('trash')}</button>
      ${BUILDS.tab === 'overview' ? `<button class="btn ${editing(p) ? 'btn-primary' : ''}" data-action="build-editmode">${editing(p) ? `${icon('check')}${L('Fertig', 'Done')}` : `${icon('edit')}${L('Charakter bearbeiten', 'Edit character')}`}</button>` : ''}</div>
      ${variantSeg(p, 'build-variant')}
    </div>
    <div class="seg bp-tabs">${tabs.map(([k, l]) => `<button class="${BUILDS.tab === k ? 'on' : ''}" data-action="build-tab" data-tab="${k}">${l}</button>`).join('')}</div>${BUILDS.tab === 'guide' ? guideBar(p) : ''}`;
}
/** Reiter: Übersicht (Ausrüstung + Gems + Notizen auf einer Seite), Passivbaum, Atlas-Baum, Spielprotokoll. Alte Ziele „gear“/„gems“ → Übersicht. */
const tabOf = (t) => (t === 'tree' || t === 'atlas' || t === 'log' || t === 'guide' ? t : 'overview');
const buildBody = (p) => (BUILDS.tab === 'log' ? logTab(p) : BUILDS.tab === 'guide' ? guideTab(p) : overviewTab(p));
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

/** Charakterwerte wie auf poe.ninja (von Path of Building berechnet, kommen mit dem Import: parsePoBStats() in build.js) */
function statsBox(p) {
  const s = p.stats, v = s?.v;
  if (!v) return '';
  const n = (x, d = 0) => Number(x).toLocaleString(LOCALE(), { maximumFractionDigits: d });
  const k = (x) => x >= 1e6 ? `${n(x / 1e6, 2)}M` : x >= 1000 ? `${(x / 1000).toLocaleString(LOCALE(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })}k` : n(x);
  const row = (label, val) => val ? `<div class="bs-row"><span>${label}</span><b>${val}</b></div>` : '';
  const num = (key, suffix = '', always = false) => v[key] || (always && v[key] != null) ? n(v[key], suffix === ' m' ? 1 : 0) + suffix : '';
  // mehrere Werte in Farbe: [Zahl, Farbklasse, Name für den Tooltip]
  const multi = (list, fmt) => list.every((x) => x[0] == null) ? '' : list.map(([x, c, t]) => `<i class="bs-${c}" title="${t}">${x == null ? '–' : fmt(x)}</i>`).join(' / ');
  const el = { phys: L('Physisch', 'Physical'), fire: L('Feuer', 'Fire'), cold: L('Kälte', 'Cold'), light: L('Blitz', 'Lightning'), chaos: L('Chaos', 'Chaos') };
  const rarity = Object.values(p.gear || {}).flatMap((it) => it?.mods || []).reduce((a, m) => a + (+(String(m.t).match(/(\d+)% increased Rarity of Items found/i)?.[1]) || 0), 0);
  const group = (title, rows) => { const h = rows.filter(Boolean).join(''); return h ? `<div class="bs-group"><h4>${title}</h4>${h}</div>` : ''; };
  const main = s.main ? gemData(s.main) : null;
  return `<section class="bp-ov-full" id="bp-stats"><h3>${L('Werte', 'Stats')}</h3>
    <div class="bs-grid">
    ${group(L('Charakter', 'Character'), [
      row(L('Attribute', 'Attributes'), multi([[v.Str, 'fire', L('Stärke', 'Strength')], [v.Dex, 'dex', L('Geschick', 'Dexterity')], [v.Int, 'cold', L('Intelligenz', 'Intelligence')]], n)),
      row(L('Lauftempo', 'Movement speed'), v.EffectiveMovementSpeedMod ? `${n(v.EffectiveMovementSpeedMod * 100)}%` : ''),
      row(L('Item-Seltenheit (Ausrüstung)', 'Item rarity (equipment)'), rarity ? `${rarity}%` : ''),
      row(L('Ladungen (max.)', 'Charges (max.)'), multi([[v.EnduranceChargesMax, 'fire', 'Endurance'], [v.FrenzyChargesMax, 'dex', 'Frenzy'], [v.PowerChargesMax, 'cold', 'Power']], n)),
      row(L('Lebensregeneration', 'Life regen'), v.LifeRegenRecovery ? `${n(v.LifeRegenRecovery)}/s` : ''),
      row(L('Manaregeneration', 'Mana regen'), v.ManaRegenRecovery ? `${n(v.ManaRegenRecovery)}/s` : ''),
      row(L('Energieschild-Regeneration', 'Energy shield regen'), v.EnergyShieldRegenRecovery ? `${n(v.EnergyShieldRegenRecovery)}/s` : '')])}
    ${group(L('Verteidigung', 'Defensive'), [
      row(L('Leben', 'Life'), num('Life')), row(L('Energieschild', 'Energy shield'), num('EnergyShield')), row('Runic Ward', num('Ward')),
      row('Mana', num('Mana')), row('Spirit', num('Spirit')),
      row(L('Rüstung', 'Armour'), num('Armour')), row(L('Schadensreduktion', 'Damage reduction'), num('PhysicalDamageReduction', '%')),
      row(L('Ausweichwert', 'Evasion rating'), num('Evasion')), row(L('Ausweichchance', 'Evade chance'), num('EvadeChance', '%')),
      row(L('Ablenkchance', 'Deflect chance'), num('DeflectChance', '%')), row(L('Blockchance', 'Block chance'), num('EffectiveBlockChance', '%'))])}
    ${group(L('Widerstände und Treffer', 'Resistances and hits'), [
      ...[['FireResist', 'fire'], ['ColdResist', 'cold'], ['LightningResist', 'light'], ['ChaosResist', 'chaos']].map(([key, c]) => row(el[c], v[key] == null ? '' : `<i class="bs-${c}">${n(v[key])}%</i>`)),
      row(L('Effektive Lebenspunkte', 'Effective health pool'), v.TotalEHP ? k(v.TotalEHP) : ''),
      row(L('Größter Treffer', 'Max hit'), multi([['Physical', 'phys'], ['Fire', 'fire'], ['Cold', 'cold'], ['Lightning', 'light'], ['Chaos', 'chaos']].map(([a, c]) => [v[`${a}MaximumHitTaken`], c, el[c]]), k))])}
    ${group(L('Hauptskill', 'Main skill'), [
      main ? `<div class="bs-main">${gemImg(main)}<b>${esc(main.n)}</b></div>` : '',
      row(L('Schaden pro Treffer', 'Average hit'), v.AverageDamage ? k(v.AverageDamage) : ''), row(L('Schaden pro Sekunde', 'DPS'), v.TotalDPS ? k(v.TotalDPS) : ''),
      row(L('Schaden über Zeit', 'Damage over time'), v.TotalDotDPS >= 10 ? `${k(v.TotalDotDPS)}/s` : ''),
      row(L('Diener: Schaden pro Sekunde', 'Minion DPS'), s.minion?.TotalDPS ? k(s.minion.TotalDPS) : ''),
      row(L('Tempo', 'Speed'), v.Speed ? `${n(v.Speed, 2)}/s` : ''), row(L('Kritische Trefferchance', 'Crit chance'), v.CritChance ? `${n(v.CritChance, 1)}%` : ''),
      row(L('Kritischer Schaden', 'Crit damage'), v.CritChance && v.CritMultiplier ? `${n(v.CritMultiplier * 100)}%` : ''),
      row(L('Trefferchance', 'Hit chance'), num('HitChance', '%')), row(L('Radius', 'Radius'), num('AreaOfEffectRadiusMetres', ' m')),
      ...(s.full || []).map(([name, dps]) => row(esc(name), `${k(dps)} DPS`))])}
    </div>
    <p class="muted small">${L('Berechnet von Path of Building, Stand', 'Calculated by Path of Building, as of')} ${fmtDate(s.at)}. ${L('Schaden gibt es nur für den Hauptskill.', 'Damage is only available for the main skill.')}${p.meta?.src?.url ? '' : ` ${L('Änderungen am Build ändern diese Werte nicht.', 'Changes to the build don’t change these values.')}`}</p></section>`;
}

/** Übersicht in Zeilen, links 2/3 Inhalt, rechts 1/3 Notizen: Ausrüstung | Notizen (+ poe.ninja), Werte (ganze Breite), Gems | Notizen, Allgemeine Notizen | Infos */
function overviewTab(p) {
  const m = p.meta || {}, n = p.skills?.length || 0;
  return `<div class="bp-ovwrap"><div class="bp-ov">
    <section class="bp-ov-main" id="bp-gear"><h3>${L('Ausrüstung', 'Equipment')}</h3>${gearTab(p)}</section>
    <aside class="bp-ov-side">${ninjaBox(p)}
      ${noteBox(p, 'gearNotes', L('Notizen zur Ausrüstung', 'Equipment notes'), L('Welche Items, worauf beim Kaufen achten, Widerstände, Upgrades …', 'Which items, what to look for when buying, resistances, upgrades …'))}</aside>
    ${statsBox(p)}
    <section class="bp-ov-main" id="bp-gems"><h3>Gems${n ? ` <span class="bp-count">${n}</span>` : ''}</h3>${gemsTab(p)}</section>
    <aside class="bp-ov-side">${noteBox(p, 'gemNotes', L('Notizen zu den Gems', 'Gem notes'), L('Links, Reihenfolge beim Leveln, Alternativen …', 'Links, levelling order, alternatives …'))}</aside>
    <section class="bp-ov-main">${p.notes && typeof p.notes === 'object' ? '' : noteBox(p, 'notes', L('Allgemeine Notizen', 'General notes'), L('Leveling-Hinweise, Reihenfolge, Links, worauf man achten muss …', 'Levelling tips, order, links, things to watch out for …'))}
      ${m.desc ? `<h3>${L('Beschreibung aus der Build-Datei', 'Description from the build file')}</h3><p class="bp-desc">${esc(m.desc)}</p>` : ''}</section>
    <aside class="bp-ov-side bp-facts">
      ${webLink(m.link) ? `<a class="btn" href="${esc(webLink(m.link))}" target="_blank" rel="noopener">${icon('external')}${L('Guide öffnen', 'Open guide')}</a>` : ''}
      ${m.file ? `<p class="muted small">${L('Importiert aus', 'Imported from')} ${esc(m.file)}</p>` : ''}
      <p class="muted small">${L('Angelegt', 'Created')}: ${fmtDate(p.created || p.updated)} · ${L('Geändert', 'Updated')}: ${fmtDate(p.updated)}</p>
      ${ITEMDB?.game ? `<p class="muted small">${L('Bilder und Item-Namen: RePoE (aus den Spieldateien), Stand', 'Images and item names: RePoE (from the game files), version')} ${esc(ITEMDB.game)}</p>` : ''}
    </aside></div></div>`;
}

/* ------------------------------------------------------------ Spielprotokoll im Build: Akte, Spielzeit, Tode des Charakters */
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
      ${!LOG.chars ? `<p class="muted small">${L('Lade …', 'Loading …')}</p>` : c ? actTable(c) + CAMPAIGN.buildBox(c)
        : `<p class="muted small">${L('Kein Charakter aus dem Spielprotokoll zugeordnet. Wähle rechts den Charakter, mit dem du diesen Build spielst – dann siehst du hier die Zeit pro Akt.', 'No character from the game log linked. Pick the character you play this build with on the right to see the time per act here.')}</p>`}`,
    side: `${c ? charStats(c) + hostNote(c) : ''}
      <label class="field"><span>${L('Charakter im Spielprotokoll', 'Character in the game log')}</span>
        <select class="select" id="bp-logchar"><option value="">${L('Automatisch', 'Automatic')}${!p.logChar && c ? ` (${esc(c.name)})` : ''}</option>${opts}</select>
        <small>${L('Automatisch = Charakter aus dem poe.ninja-Link oder mit dem Namen des Builds.', 'Automatic = character from the poe.ninja link or with the build’s name.')}</small></label>`,
  };
};
/** Reiter „Spielprotokoll“: links Akt-Tabelle, rechts Spielzeit/Tode + Auswahl des Charakters */
function logTab(p) {
  if (!logHere() && LOG.chars && !LOG.chars.length) return noLogHint();
  const { main, side } = logParts(p);
  return `<div class="bp-ovwrap"><div class="bp-ov"><section class="bp-ov-main" id="bp-log">${main}</section><aside class="bp-ov-side bp-log-side" id="bp-log-side">${side}</aside></div></div>`;
}
/** Nur den Spielprotokoll-Teil neu zeichnen (sonst gingen Eingaben in den Notizfeldern verloren) */
function updateBuildLog() {
  if (view.type === 'builds' && view.id && BUILDS.tab === 'log') loadChars();
}
function drawBuildLog() {
  const p = view.type === 'builds' && view.id && BUILDS.tab === 'log' && D.trees.find((t) => t.id === view.id);
  if (!p || !buildsEl) return;
  const a = $('#bp-log', buildsEl), b = $('#bp-log-side', buildsEl);
  if (!a || !b) {   // Spielprotokoll war beim Zeichnen noch nicht da → ganz neu zeichnen, außer man tippt gerade
    if (!buildsEl.contains(document.activeElement) || !/^(TEXTAREA|INPUT)$/.test(document.activeElement.tagName)) renderBuilds();
    return;
  }
  const { main, side } = logParts(p);
  a.innerHTML = main; b.innerHTML = side; bindLogChar(p);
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
        <div><b>poe.ninja</b> <a data-ninja="${p.id}" href="${esc(ninjaPage(m.src.url))}" target="_blank" rel="noopener">${L('Charakter öffnen', 'Open character')}</a></div>
        <div class="muted small">${L('Zuletzt geprüft', 'Last checked')}: ${m.src.at ? fmtDate(m.src.at) : '–'}</div>
        <div class="bp-ninja-row"><button class="btn btn-sm" data-action="build-refresh" data-id="${p.id}">${icon('refresh')}${L('Aktualisieren', 'Refresh')}</button>
          <label class="toggle bp-auto small"><input type="checkbox" data-action="build-auto" data-id="${p.id}" ${m.src.auto === false ? '' : 'checked'}><span class="knob"></span>${L('Automatisch beim Öffnen (höchstens alle 15 Min.)', 'Automatically when opened (at most every 15 min)')}</label></div>
        <p class="muted small">${L('Überschreibt Passivbaum, Gems, Ausrüstung und Werte mit dem Stand auf poe.ninja. Name, Notizen, Stichworte und Atlas bleiben.', 'Replaces passive tree, gems, equipment and stats with the poe.ninja state. Name, notes, tags and atlas stay.')}</p>
        <p class="muted small">${L('poe.ninja holt den Charakter nur ab und zu aus dem Spiel. Sofort: „Charakter öffnen“, dort angemeldet „Refresh character“ klicken und hierher zurückkommen – der neue Stand wird dann von selbst geladen.', 'poe.ninja only fetches the character from the game now and then. Right away: “Open character”, click “Refresh character” there while logged in and come back here – the new state then loads by itself.')}</p>
        ${window.STATIC ? '' : `<div class="bp-ninja-row"><button class="btn btn-sm" data-action="build-pob" data-id="${p.id}">${icon('external')}${L('In Path of Building öffnen', 'Open in Path of Building')}</button></div>
        <p class="muted small">${L('Lädt diesen Charakter in Path of Building (PoE 2). Dort kannst du z. B. einen Ring einfügen und beim Darüberfahren sehen, wie sich Schaden, Leben und Widerstände ändern.', 'Loads this character into Path of Building (PoE 2). There you can e.g. paste a ring and hover it to see how damage, life and resistances change.')}</p>`}</div>` : ''}`;
}


/* ------------------------------------------------------------ Ausrüstung */
function slotBox(p, key) {
  const it = p.gear?.[key], s = SLOTS[key];
  if (it && !it.art && (it.name || it.base)) { const f = findArt(it); if (f.art) Object.assign(it, { art: f.art, w: f.w, h: f.h }); }   // Bild kam erst später in die Item-Liste
  const sel = BUILDS.slot === key;
  const runes = it ? socketsOf(it).filter((r) => r !== null) : [], names = runes.filter(Boolean);
  return `<button class="bp-slot a-${s.area} ${it ? `r-${it.rarity || 'normal'}` : 'empty'} ${sel ? 'sel' : ''}" ${it || editing(p) ? '' : 'disabled'} data-action="build-slot" data-slot="${key}" title="${esc(it ? itemTitle(it) : slotLabel(key))}" ${names.length ? `aria-label="${esc([itemTitle(it), ...names].join(', '))}"` : ''}>
    ${it?.art ? `<img src="${artUrl(it.art)}" alt="" loading="lazy" onerror="this.remove()">` : it ? `<span class="bp-slot-name"><b>${esc(slotLabel(key))}</b>${esc(itemTitle(it))}</span>` : `<span class="bp-slot-label">${esc(slotLabel(key)).replace(/\u00adfläsch\u00adchen/, '<i>$&</i>')}</span>`}
    ${runes.length ? `<span class="bp-sockets n${Math.min(runes.length, 6)}">${runes.map((r) => `<span class="bp-socket" ${runeTipAttr(r, it)}>${runeImg(r)}</span>`).join('')}</span>` : ''}
    ${it?.lv ? `<span class="bp-slot-lv" title="${esc(lvShort(it.lv))}">${it.lv.map(([x, y]) => (y >= 100 ? `${x}+` : `${x}–${y}`)).join(', ')}</span>` : ''}</button>`;
}
const itemTitle = (it) => it.name || it.base || it.note || L('Item', 'Item');
const lvShort = (ivs) => ivs.map(([a, b]) => b >= 100 ? L(`ab Lv ${a}`, `from Lv ${a}`) : `Lv ${a}–${b}`).join(', ');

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
    <div class="bp-item-panel">${sel ? itemPanel(sel, BUILDS.slot, editing(p)) : !editing(p) ? `<p class="muted">${Object.keys(p.gear || {}).length ? L('Klicke auf ein Item, um es anzusehen.', 'Click an item to view it.') : L('Noch keine Ausrüstung. Über „Charakter bearbeiten“ kannst du Items eintragen.', 'No equipment yet. Use “Edit character” to add items.')}</p>` : `<p class="muted">${L('Klicke auf einen Platz, um ein Item einzutragen oder anzusehen.', 'Click a slot to add or view an item.')}</p>
      ${isTouch() ? '' : `<p class="muted small">${L('Tipp: Im Spiel mit der Maus auf ein Item zeigen, Strg+C drücken und den Text hier einfügen – dann stehen Name, Grundtyp und alle Mods drin.', 'Tip: hover an item in game, press Ctrl+C and paste the text here – name, base type and all mods are filled in.')}</p>`}`}</div>
  </div>`;
}

/** Sockel eines Items: Name der Rune | '' (gefüllt, Name unbekannt: der Item-Text aus dem Spiel nennt nur die Wirkung) | null (leer) */
function socketsOf(it) {
  const runes = (it.runes || []).filter((r) => r !== 'None'), unknown = !runes.length && (it.mods || []).some((m) => m.k === 'rune');
  return [...runes, ...Array(Math.max(0, (it.sockets || 0) - runes.length)).fill(unknown ? '' : null)];
}
const runeImg = (r) => { const art = r && ITEMDB?.runes?.[r]?.[0]; return art ? `<img src="${artUrl(art)}" alt="" loading="lazy" onerror="this.remove()">` : ''; };

const MAX_RUNES = 6;
/** Item-Arten der Runen-Wirkungen (Schlüssel aus den Spieldaten) → passt zur Item-Klasse? */
const RUNE_FOR = (() => {
  const martial = /^(Bow|Crossbow|Spear|Warstaff|Talisman|Dagger|Claw|TrapTool|Flail|(One|Two) Hand .+)$/, armour = /^(Body Armour|Helmet|Gloves|Boots|Focus|Buckler|Targe|TowerShield|CrestShield)$/;
  const weapon = { test: (c) => martial.test(c) || /^(Wand|Staff|Sceptre)$/.test(c) }, any = { test: (c) => armour.test(c) || weapon.test(c) };
  return { All: any, Armour: armour, 'Martial Weapon': martial, 'Martial Or Caster Weapon': weapon, 'Martial Weapon Wand or Staff': { test: (c) => martial.test(c) || /^(Wand|Staff)$/.test(c) },
    'Wand or Staff': /^(Wand|Staff)$/, 'Caster Weapon': /^(Wand|Staff)$/, Shield: /^(Buckler|Targe|TowerShield|CrestShield)$/, 'Buckler or Targe': /^(Buckler|Targe)$/, 'Non-parrying Shields': /^(TowerShield|CrestShield)$/,
    'One Hand Mace or Quarterstaff': /^(One Hand Mace|Warstaff)$/, 'Crossbow Bow or Spear': /^(Crossbow|Bow|Spear)$/, 'Maces or Talisman': /^((One|Two) Hand Mace|Talisman)$/, 'Quarterstaff or Spear': /^(Warstaff|Spear)$/,
    Sword: /^(One|Two) Hand Sword$/, Trap: /^TrapTool$/, Quarterstaff: /^Warstaff$/ };
})();
const itemCls = (it) => itemBase(it)?.[1] || it.icls || findArt(it).icls || '';
const canSocket = (cls) => RUNE_FOR.All.test(cls);
/** Wirkung einer Rune auf dieser Item-Klasse; [] = passt nicht (oder keine Daten) */
const runeText = (r, cls) => [...new Set(Object.entries(ITEMDB?.runes?.[r]?.[1] || {}).filter(([k]) => (RUNE_FOR[k] ? RUNE_FOR[k].test(cls) : k === cls)).flatMap(([, t]) => t))];
/** title="" unterdrückt den Browser-Hinweis des Items darunter */
const runeTipAttr = (r, it) => (ITEMDB?.runes?.[r] ? `data-runetip="${esc(r)}" data-cls="${esc(itemCls(it))}" title=""` : '');
const RUNE_KINDS = { All: 'All Equipment', 'Martial Or Caster Weapon': 'Weapon', 'Martial Weapon Wand or Staff': 'Martial Weapon, Wand or Staff', 'Crossbow Bow or Spear': 'Crossbow, Bow or Spear' };
/** Inhalt des Runen-Tooltips wie im Spiel: Name, Level, Wirkung je Item-Art (was für dieses Item gilt, ist hell) */
function runeTipHtml(r, cls) {
  return `<div class="gt-head rune">${runeImg(r)}<div class="gt-name">${esc(r)}</div></div>${runeTipBody(r, cls)}`;
}
/** Level + Wirkungen; ohne cls (Preise-Seite) ist alles hell */
function runeTipBody(r, cls) {
  const [, cats, lv] = ITEMDB.runes[r];
  const rows = Object.entries(cats || {}).filter(([, t]) => t.length).map(([k, t]) => `<div class="${cls == null || (RUNE_FOR[k] ? RUNE_FOR[k].test(cls) : k === cls) ? '' : 'off'}"><span>${esc(RUNE_KINDS[k] || k)}:</span> ${t.map(esc).join('<br>')}</div>`).join('');
  return `${lv > 1 ? `<div class="gt-props rune">${L('Benötigt', 'Requires')}: <b>Level ${lv}</b></div>` : ''}${rows ? `<div class="gt-stats rune">${rows}</div>` : ''}`;
}
/** Runen einsetzen: Namen + Wirkungen (gleiche zählen wie im Spiel zusammen) ersetzen die bisherigen Runen des Items */
function applyRunes(it, runes) {
  const cls = itemCls(it), lines = [];
  for (const t of runes.flatMap((r) => runeText(r, cls))) {
    const same = lines.findIndex((x) => modKey(x) === modKey(t)), nums = t.match(/\d+(?:\.\d+)?/g) || [];
    if (same < 0 || !(nums.length === 1 || (nums.length === 2 && /^Adds /.test(t)))) { lines.push(t); continue; }
    let i = 0;
    lines[same] = lines[same].replace(/\d+(?:\.\d+)?/g, (x) => String(Math.round((+x + +nums[i++]) * 100) / 100));
  }
  it.mods = [...lines.map((t) => ({ t, k: 'rune' })), ...(it.mods || []).filter((m) => m.k !== 'rune')];
  if (runes.length) it.runes = [...runes]; else delete it.runes;
  if (it.sockets && it.sockets < runes.length) it.sockets = runes.length;
  return it;
}

/** Gesockelte Runen/Soul Cores (aus PoB: „Rune: …“-Zeilen), gleiche zusammengefasst; leere Sockel extra */
function runeLine(it) {
  const all = socketsOf(it), runes = all.filter((r) => r !== null).map((r) => r || 'Rune'), free = all.length - runes.length;
  if (!all.length) return '';
  const count = new Map();
  for (const r of runes) count.set(r, (count.get(r) || 0) + 1);
  return `<div class="bp-runes"><span class="muted small">${L('Sockel', 'Sockets')}</span>${[...count].map(([r, n]) => `<span class="bp-rune" ${runeTipAttr(r, it)}>${runeImg(r)}${esc(r)}${n > 1 ? ` ×${n}` : ''}</span>`).join('')}${free ? `<span class="bp-rune empty">${L(`${free} leer`, `${free} empty`)}</span>` : ''}</div>`;
}

/* ------------------------------------------------------------ Item auf der Trade-Seite suchen
   Nur ein Link (gleiches Format wie gespeicherte Trade-Suchen: gzip + base64url), keine Anfrage an GGG. Öffnet mit fertiger Suche,
   dort lässt sich alles weiter anpassen. Unikat = Name; sonst Item-Art + alle gewürfelten Mods,
   jeder mit dem Mindestwert seiner Stufe (modTiers()). */
const TRADE_CAT = { Helmet: 'armour.helmet', 'Body Armour': 'armour.chest', Gloves: 'armour.gloves', Boots: 'armour.boots', Focus: 'armour.focus', Quiver: 'armour.quiver', Buckler: 'armour.buckler',
  Ring: 'accessory.ring', Amulet: 'accessory.amulet', Belt: 'accessory.belt', Bow: 'weapon.bow', Crossbow: 'weapon.crossbow', Spear: 'weapon.spear', Staff: 'weapon.staff', Warstaff: 'weapon.warstaff',
  Wand: 'weapon.wand', Sceptre: 'weapon.sceptre', 'One Hand Mace': 'weapon.onemace', 'Two Hand Mace': 'weapon.twomace', Jewel: 'jewel',
  Dagger: 'weapon.dagger', Claw: 'weapon.claw', TrapTool: 'weapon.trap', Flail: 'weapon.flail', Talisman: 'weapon.talisman', 'One Hand Sword': 'weapon.onesword', 'Two Hand Sword': 'weapon.twosword', 'One Hand Axe': 'weapon.oneaxe', 'Two Hand Axe': 'weapon.twoaxe',
  TowerShield: 'armour.shield', Targe: 'armour.shield', CrestShield: 'armour.shield' };   // andere Klassen: nach dem Grundtyp suchen
// diese Mods stehen auch auf der Trade-Seite als „reduced/less“ (positiver Wert), alle anderen dort als „increased“ mit Minus
const TRADE_LESS = /(ignite|shock|chill|freeze|elemental ailment) duration on you|reduced mana cost of skills|less flask charges used|^hits against you have/i;
const modKey = (t) => t.replace(/\d+(?:\.\d+)?/g, '#').trim().toLowerCase();

/** gzip ohne Kompression („stored“) – synchron, damit der Link fertig im <a> steht (iPhone blockt sonst das Öffnen) */
function gzipStored(text) {
  const data = new TextEncoder().encode(text), n = data.length, out = new Uint8Array(n + 23);
  let crc = -1;
  for (const b of data) { crc ^= b; for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0); }
  out.set([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 255, 1, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255]);
  out.set(data, 15);
  const v = new DataView(out.buffer);
  v.setUint32(n + 15, ~crc >>> 0, true); v.setUint32(n + 19, n, true);
  return out;
}

function tradeQuery(it) {
  const q = { status: { option: 'securable' }, stats: [{ type: 'and', filters: [] }] };
  const base = itemBase(it), cls = base?.[1] || '';
  if (it.rarity === 'unique' && it.name) {
    if (base) Object.assign(q, { name: it.name, type: it.base }); else q.term = it.name;
    return q;
  }
  if (!base) return null;
  const weapon = !/Helmet|Body Armour|Gloves|Boots|Shield|Targe|Buckler|Focus|Quiver|Ring|Amulet|Belt|Jewel|Flask/.test(cls), armour = /Helmet|Body Armour|Gloves|Boots|Shield|Targe|Buckler|Focus/.test(cls);
  const filters = [], tiers = tiersOf(it), found = modTiers(it, tiers);
  // Widerstände zählen zusammen: Feuer + Kälte + Blitz = ein Filter (egal, wie sie verteilt sind), Chaos hat auf der Trade-Seite einen eigenen.
  // „to all Elemental Resistances“ bleibt ein einzelner Filter (Wunsch des Nutzers)
  const addRes = (kind, v) => {
    const id = `pseudo.pseudo_total_${kind}_resistance`, old = filters.find((f) => f.id === id);
    if (old) old.value.min += v; else filters.push({ id, value: { min: v }, disabled: false });
  };
  (it.mods || []).forEach((m, i) => {
    if (!rolledMod(m)) return;   // Implicits, Runen, Verderbt: nicht gewürfelt
    for (const line of m.t.split('\n')) {
      const key = modKey(line), ids = ITEMDB.trade?.[key];
      if (!ids) continue;
      const local = weapon || /Flask/.test(cls) || (armour && /armour|evasion|energy shield|block|runic ward/i.test(line));   // Werte des Items selbst
      const hash = local ? ids[1] || ids[0] : ids[0] || ids[1];
      const nums = (line.match(/\d+(?:\.\d+)?/g) || []).map(Number);
      // Mindestwerte der Stufe (bei Summen mehrerer Mods zusammengezählt); passt nichts: die höchste Stufe, die der Wert noch schafft
      const low = (t) => t.rng[t.keys.indexOf(key)].map((r) => r[0]), reach = (t, k, n) => t.rng[k].length === n.length && t.rng[k].every((r, j) => r[0] <= n[j]);
      const lows = found[i] ? found[i].low : (tiers?.lines[key] || []).filter((t) => t.keys.every((k, j) => (k === key ? reach(t, j, nums) : it.mods.some((x) => rolledMod(x) && modKey(x.t) === k && reach(t, j, (x.t.match(/\d+(?:\.\d+)?/g) || []).map(Number))))))
        .map(low).sort((x, y) => y[0] - x[0])[0] || nums;
      const avg = lows.length === 2 && /\bto\b.*damage/i.test(line) ? (lows[0] + lows[1]) / 2 : lows[0];   // „Adds 10 to 18“: die Trade-Seite rechnet mit dem Mittelwert
      const min = avg >= 1 ? Math.floor(avg) : avg;
      const res = line.match(/^\+\d+% to ((?:Fire|Cold|Lightning|Chaos)(?: and (?:Fire|Cold|Lightning|Chaos))?) Resistances?$/i)?.[1].toLowerCase();
      if (res) {
        const n = res.split(' and ').filter((x) => x !== 'chaos').length;
        if (n) addRes('elemental', n * min);
        if (res.includes('chaos')) addRes('chaos', min);
        continue;
      }
      const kind = !tiers || tiers.lines[key] || !['desecrated', 'crafted'].includes(m.k) ? 'explicit' : m.k, id = `${kind}.stat_${hash}`;
      if (!hash || filters.some((f) => f.id === id)) continue;
      const less = /\b(reduced|less|fewer)\b/i.test(line) && !TRADE_LESS.test(line);   // auf der Trade-Seite negativ: „15 % reduced“ = höchstens −15
      if (less && found[i]?.ts.some((x) => x.t.keys.length > 1)) continue;     // Nachteil eines kombinierten Mods
      filters.push({ id, ...(min ? { value: less ? { max: -min } : { min } } : {}), disabled: false });
    }
  });
  const cat = it.rarity === 'rare' && filters.length ? TRADE_CAT[cls] : '';
  if (!cat) q.type = it.base;
  q.filters = { type_filters: { filters: { ...(cat ? { category: { option: cat } } : {}), rarity: { option: 'nonunique' } } } };
  q.stats[0].filters = filters;
  return q;
}

function tradeLink(it) {
  const q = it && tradeQuery(it);
  if (!q) return '';
  const code = btoa(String.fromCharCode(...gzipStored(JSON.stringify(q)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `https://www.pathofexile.com/trade2/search/poe2/${encodeURIComponent(curLeague() || 'Standard')}/${code}`;
}
const tradeButton = (it, small) => {
  const url = tradeLink(it);
  return !url ? '' : `<a class="${small ? 'icon-btn' : 'btn btn-sm'} it-trade" href="${url}" target="_blank" rel="noopener" title="${L('Ähnliche Items auf der Trade-Seite suchen', 'Search for similar items on the trade site')}" aria-label="${L('Auf Trade suchen', 'Search on trade')}">${icon('trade')}${small ? '' : L('Auf Trade suchen', 'Search on trade')}</a>`;
};

/* ------------------------------------------------------------ Werte und Mod-Stufen eines Items
   Grundwerte aus den Spieldaten (ITEMDB.bases[7] …) + lokale Mods wie im Spiel: (Grundwert + flach) × (1 + % erhöht) × (1 + Qualität).
   Stufen: Mod-Daten der Crafting-Seite (poe2db), erst beim Anzeigen geladen. Stufe 1 = beste. */
const ITEM_TIERS = {};   // <Crafting-Seite>: {lines: {<Mod-Text mit #>: [Stufe …]}} | 'loading' | null (nicht verfügbar)
const ELEMENTS = { fire: ['Feuer', 'Fire'], cold: ['Kälte', 'Cold'], lightning: ['Blitz', 'Lightning'], chaos: ['Chaos', 'Chaos'] };
const CLASS_NAMES = { TrapTool: 'Trap', Warstaff: 'Quarterstaff' };
const className = (c) => CLASS_NAMES[c] || c.replace(/([a-z])([A-Z])/g, '$1 $2');
const itemBase = (it) => ITEMDB?.bases.find((b) => b[0] === it.base);

const rolledMod = (m) => ['mod', 'crafted', 'fractured', 'desecrated'].includes(m.k);
const tiersOf = (it) => { const b = itemBase(it), t = b && ITEM_TIERS[window.CRAFT_PAGE?.(b)]; return t && t !== 'loading' ? t : null; };
/** Mod-Stufen mehrerer Items laden; true = es kam etwas Neues dazu */
async function needTiers(items) {
  const pages = [...new Set(items.map(itemBase).filter(Boolean).map((b) => window.CRAFT_PAGE?.(b)).filter((x) => x && ITEM_TIERS[x] === undefined))];
  await Promise.all(pages.map(loadTiers));
  return pages.some((x) => ITEM_TIERS[x]);
}

async function loadTiers(page) {
  ITEM_TIERS[page] = 'loading';
  try {
    const r = await fetch('api/craft?page=' + encodeURIComponent(page)), j = await r.json();
    if (!r.ok) throw new Error(j.error);
    const groups = new Map();
    let n = 0;
    for (const [gen, lvl, , fam, text, name, , pool = ''] of j.mods) {
      if (pool || (gen !== 1 && gen !== 2)) continue;
      const parts = text.split(' / '), keys = parts.map((t) => modKey(t.replace(/\(-?[\d.]+[-–—]-?[\d.]+\)/g, '#')));
      const id = `${gen}|${fam}|${keys.join('|')}`;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push({ id: n++, fam: String(fam), gen, lvl, name, keys, parts, rng: parts.map((t) => (t.match(/\(-?[\d.]+[-–—]-?[\d.]+\)|\d+(?:\.\d+)?/g) || []).map((x) => { const n = x.match(/\d+(?:\.\d+)?/g).map(Number); return [n[0], n.at(-1)]; })) });
    }
    const lines = {};
    for (const g of groups.values()) {
      g.sort((a, b) => b.lvl - a.lvl).forEach((t, i) => { t.tier = i + 1; t.of = g.length; t.keys.forEach((k) => (lines[k] ||= []).push(t)); });
    }
    ITEM_TIERS[page] = { lines };
  } catch { ITEM_TIERS[page] = null; setTimeout(() => { if (ITEM_TIERS[page] === null) delete ITEM_TIERS[page]; }, 60000); }
}

const numsOf = (t) => (t.match(/\d+(?:\.\d+)?/g) || []).map(Number);
/** Alle Kombinationen von Mods, die zusammen genau die Werte des Items ergeben: höchstens cap Präfixe und cap Suffixe, jede Mod-Familie einmal.
    Eine Zeile darf die Summe mehrerer Mods sein, ein Hybrid-Mod braucht alle seine Zeilen. → {skips: nicht erklärbare Zeilen, sols: [[{t, at: [Zeile je Teil]}]], cut} */
function solveMods(lines, tiers, cap, { il, exact }) {
  const first = lines.map(() => []), hit = lines.map(() => false), rng = (t, j, k) => (exact ? [t.rng[j][k][0], t.rng[j][k][0]] : t.rng[j][k]);
  const seen = new Set();
  for (const l of lines) for (const t of tiers.lines[l.key] || []) {
    if (seen.has(t.id) || (il && t.lvl > il)) continue;
    seen.add(t.id);
    let at = [[]];   // gleiche Zeile mehrfach am Item (z. B. ein Desecrated-Mod extra) → jede Zuordnung
    t.keys.forEach((key, j) => {
      const where = lines.flatMap((x, i) => (x.key === key && x.n.length === t.rng[j].length && x.n.every((v, k) => t.rng[j][k][0] <= v) ? [i] : []));
      at = at.flatMap((a) => where.filter((i) => !a.includes(i)).map((i) => [...a, i]));
    });
    for (const a of at) { first[Math.min(...a)].push({ t, at: a }); a.forEach((i) => { hit[i] = true; }); }
  }
  const sum = lines.map((l) => ({ c: 0, lo: l.n.map(() => 0), hi: l.n.map(() => 0) })), used = [0, 0, 0], fams = new Set(), chosen = [];
  const E = 1e-6;
  let sols = [], left = 0, steps = 0, cut = false;
  const put = (p, d) => p.at.forEach((i, j) => { const s = sum[i]; s.c += d; s.lo.forEach((_, k) => { const [a, b] = rng(p.t, j, k); s.lo[k] += d * a; s.hi[k] += d * b; }); });
  const rec = (i, from) => {
    if (cut || ++steps > 60000 || sols.length > 4000) { cut = true; return; }
    if (i === lines.length) { sols.push(chosen.slice()); return; }
    const s = sum[i], v = lines[i].n;
    if (s.c) { if (v.every((x, k) => x > s.lo[k] - E && x < s.hi[k] + E)) rec(i + 1, 0); }
    else if (!hit[i]) rec(i + 1, 0);
    else if (left > 0) { left--; rec(i + 1, 0); left++; }
    for (let q = from; q < first[i].length; q++) {
      const p = first[i][q];
      if (used[p.t.gen] >= cap || fams.has(p.t.fam)) continue;
      put(p, 1);
      if (p.at.every((x) => lines[x].n.every((w, k) => sum[x].lo[k] < w + E))) {
        used[p.t.gen]++; fams.add(p.t.fam); chosen.push(p);
        rec(i, q + 1);
        used[p.t.gen]--; fams.delete(p.t.fam); chosen.pop();
      }
      put(p, -1);
    }
  };
  let skips = 0;
  for (; skips <= lines.length && !sols.length; skips++) { left = skips; steps = 0; cut = false; rec(0, 0); }
  return { skips: skips - 1 + hit.filter((x) => !x).length, sols, cut };
}

const _modTiers = new Map();
/** Mods und Stufen je Zeile, passend zum ganzen Item: [null | {ts: [{t, part}], sure, low}] – mehrere ts = Summe mehrerer Mods,
    sure = es gibt nur diese eine Erklärung, low = niedrigster Wurf dieser Stufen je Zahl */
function modTiers(it, tiers) {
  const mods = it.mods || [];
  if (!tiers) return mods.map(() => null);
  const b = itemBase(it), id = JSON.stringify([b?.[0], it.rarity, it.il, it.iid != null, mods.map((m) => [m.k, m.t])]), hit = _modTiers.get(id);
  if (hit?.tiers === tiers) return hit.out;
  const idx = mods.flatMap((m, i) => (rolledMod(m) ? [i] : [])), lines = idx.map((i) => ({ key: modKey(mods[i].t), n: numsOf(mods[i].t) }));
  const cap = it.rarity === 'magic' ? 1 : /Jewel/.test(b?.[1] || '') ? 2 : 3;
  // erst streng (Guides nennen den Mindestwert jeder Stufe, Item-Level begrenzt die Stufen), dann lockerer – nur, wenn es mehr Zeilen erklärt
  let best = null;
  for (const o of [{ il: it.il, exact: it.iid != null }, { il: it.il }, {}, { cap: 3 }]) {
    const r = solveMods(lines, tiers, o.cap || cap, o);
    if (!best || r.skips < best.skips) best = r;
    if (!best.skips) break;
  }
  // wahrscheinlichste zuerst: möglichst wenige Mods, dann die engsten Bereiche
  const cost = (sol) => sol.length * 1000 + sol.reduce((x, p) => x + p.t.rng.flat().reduce((y, [a, c]) => y + Math.log(c - a + 1), 0), 0);
  const top = best.sols.reduce((x, y) => (x && cost(x) <= cost(y) ? x : y), null) || [];
  const at = (sol, i) => sol.filter((p) => p.at.includes(i)), low = (ps, i) => lines[i].n.map((_, k) => ps.reduce((x, p) => x + p.t.rng[p.at.indexOf(i)][k][0], 0));
  const out = mods.map(() => null);
  idx.forEach((m, i) => {
    const ps = at(top, i).sort((x, y) => x.t.gen - y.t.gen);
    if (!ps.length) return;
    const all = new Map(best.sols.map((sol) => { const q = at(sol, i); return [q.map((p) => p.t.id).sort().join(), q]; }));
    const sure = all.size === 1 && !best.cut;
    // Summe, aber Stufen offen: kleinste Summe aller Möglichkeiten
    const lows = !sure && ps.length > 1 ? [...all.values()].filter((q) => q.length).map((q) => low(q, i)).reduce((x, y) => (y[0] < x[0] ? y : x)) : low(ps, i);
    out[m] = { ts: ps.map((p) => ({ t: p.t, part: p.at.indexOf(i) })), sure, low: lows };
  });
  if (_modTiers.size > 300) _modTiers.clear();
  _modTiers.set(id, { tiers, out });
  return out;
}

/** Werte des Items mit den eingetragenen Würfen */
function itemStats(it) {
  const b = itemBase(it), p = b?.[7];
  if (!p || !Object.keys(p).length) return null;
  const lines = (it.mods || []).flatMap((m) => (m.k === 'flavour' || m.k === 'corrupt' || /^Bonded:/i.test(m.t) ? [] : m.t.split('\n')));
  const add = (re) => lines.reduce((s, l) => { const m = l.match(re); return m ? s + (/reduced/i.test(l) ? -1 : 1) * +m[1] : s; }, 0);
  const q = 1 + (it.q || 0) / 100, out = {};
  if (p.attack_time) {
    const flat = { physical: [0, 0], fire: [0, 0], cold: [0, 0], lightning: [0, 0], chaos: [0, 0] };
    for (const l of lines) { const m = l.match(/^Adds (\d+) to (\d+) (\w+) Damage$/i), f = m && flat[m[3].toLowerCase()]; if (f) { f[0] += +m[1]; f[1] += +m[2]; } }
    const conv = b[11] || {}, rest = 1 - Object.values(conv).reduce((s, v) => s + v, 0) / 100;
    const inc = 1 + add(/^(\d+)% (?:increased|reduced) Physical Damage$/i) / 100;
    const range = [p.physical_damage_min, p.physical_damage_max];
    out.physical = range.map((v, i) => Math.round((v * rest + flat.physical[i]) * inc * q));
    for (const e of Object.keys(ELEMENTS)) out[e] = range.map((v, i) => Math.round(v * (conv[e] || 0) / 100 * q + flat[e][i]));
    out.crit = Math.round((p.critical_strike_chance / 100 + add(/^\+([\d.]+)% to Critical Hit Chance$/i)) * (1 + add(/^(\d+)% (?:increased|reduced) Critical Hit Chance$/i) / 100) * 100) / 100;
    out.aps = Math.round(1000 / p.attack_time * (1 + add(/^(\d+)% (?:increased|reduced) Attack Speed$/i) / 100) * 100) / 100;
    out.range = p.range;
    out.dps = Math.round(['physical', ...Object.keys(ELEMENTS)].reduce((s, e) => s + (out[e][0] + out[e][1]) / 2 * out.aps, 0));
  }
  const names = { armour: 'Armour', evasion: 'Evasion', energy_shield: 'Energy Shield', ward: 'Runic Ward' };
  for (const [k, n] of Object.entries(names)) {
    if (!p[k]) continue;
    const flat = add(new RegExp(`^\\+(\\d+) to (?:maximum )?${n}(?: Rating)?$`, 'i'));
    const inc = lines.reduce((s, l) => { const m = l.match(/^(\d+)% (increased|reduced) ([A-Za-z, ]+)$/i); return m && m[3].split(/,| and /i).map((x) => x.trim().replace(/ Rating$/i, '')).every((x) => Object.values(names).includes(x)) && m[3].includes(n) ? s + (m[2] === 'reduced' ? -1 : 1) * +m[1] : s; }, 0);
    out[k] = Math.round((p[k] + flat) * (1 + inc / 100) * q);
  }
  if (p.block) out.block = Math.round(p.block * (1 + add(/^(\d+)% (?:increased|reduced) Block chance$/i) / 100));
  for (const k of ['life_per_use', 'mana_per_use', 'duration', 'charges_max', 'charges_per_use']) if (p[k]) out[k] = p[k];
  return out;
}

function itemInfo(it) {
  const b = itemBase(it);
  if (!b) return '';
  const guide = it.iid != null;   // aus einer Build-Datei: nur Mindestwerte, keine Qualität bekannt
  const s = itemStats(it);
  const row = (label, f, cls = '') => {
    const v = s && f(s);
    return !v ? '' : `<div><span>${label}</span><b class="${cls}">${v}</b></div>`;
  };
  const span = (k) => (x) => (x[k]?.[1] ? `${x[k][0]}–${x[k][1]}` : ''), num = (k, unit = '', div = 1) => (x) => (x[k] ? `${fmtNum(x[k] / div)}${unit}` : '');
  const flask = /Flask/.test(b[1]);
  const rows = row(L('Physischer Schaden', 'Physical Damage'), span('physical'))
    + Object.entries(ELEMENTS).map(([k, [de, en]]) => row(L(`${de}schaden`, `${en} Damage`), span(k), `e-${k}`)).join('')
    + row(L('Krit. Trefferchance', 'Critical Hit Chance'), num('crit', ' %')) + row(L('Angriffe pro Sekunde', 'Attacks per Second'), num('aps'))
    + row(L('Reichweite', 'Range'), num('range', ' m', 10)) + row('DPS', num('dps'))
    + row(L('Rüstung', 'Armour'), num('armour')) + row(L('Ausweichwert', 'Evasion Rating'), num('evasion')) + row(L('Energieschild', 'Energy Shield'), num('energy_shield')) + row(L('Runenschutz', 'Runic Ward'), num('ward'))
    + row(L('Blockchance', 'Block Chance'), num('block', ' %'))
    + row(L('Leben pro Einsatz', 'Life per use'), num('life_per_use')) + row(L('Mana pro Einsatz', 'Mana per use'), num('mana_per_use')) + row(L('Dauer', 'Duration'), num('duration', ' s', 10))
    + row(L('Ladungen', 'Charges'), (x) => (x.charges_max ? `${x.charges_per_use} ${L('von', 'of')} ${x.charges_max}` : ''));
  const less = (it.mods || []).reduce((n, m) => { const x = m.t.match(/^(\d+)% (reduced|increased) Attribute Requirements$/i); return x ? n + (x[2].toLowerCase() === 'reduced' ? -1 : 1) * +x[1] : n; }, 0);
  const level = it.rq || (it.rarity === 'unique' ? 0 : b[8]), attrs = ['Str', 'Dex', 'Int'].map((a, i) => [a, Math.ceil((b[9]?.[i] || 0) * (1 + less / 100))]).filter((x) => x[1] > 0);
  const req = [level > 1 ? `Level ${level}` : '', ...(it.rarity === 'unique' ? [] : attrs.map(([a, v]) => `${v} ${a}`))].filter(Boolean).join(', ');
  const hint = flask && rows ? L('Grundwerte ohne die Mods', 'Base values without the mods') : guide && rows ? L('Mit den niedrigsten Würfen, ohne Qualität', 'With the lowest rolls, without quality') : it.q == null && rows ? L('Ohne Qualität gerechnet', 'Without quality') : '';
  return (rows || it.q ? `<div class="bp-props">${it.q ? `<div><span>${L('Qualität', 'Quality')}</span><b>+${it.q} %</b></div>` : ''}${rows}${hint ? `<small>${hint}</small>` : ''}</div>` : '')
    + (req ? `<div class="bp-req"><span>${L('Benötigt', 'Requires')}</span> ${req}</div>` : '');
}

const _panels = {};   // sichtbare Item-Ansichten, die noch auf die Mod-Stufen warten
/** bare = Vorschau im Editor (ohne Knöpfe) */
function itemPanel(it, key, edit, bare) {
  const trade = bare ? '' : tradeButton(it), b = itemBase(it), page = b && window.CRAFT_PAGE?.(b);
  let tiers = page ? ITEM_TIERS[page] : null, pid = '';
  if (page && tiers === undefined) loadTiers(page).then(() => {
    for (const [id, args] of Object.entries(_panels)) { const el = $(`[data-ipid="${id}"]`); delete _panels[id]; if (el) el.outerHTML = itemPanel(...args); }
  });
  if (page && ITEM_TIERS[page] === 'loading') { pid = uid(); _panels[pid] = [it, key, edit, bare]; tiers = null; }
  const found = it.rarity === 'unique' ? [] : modTiers(it, tiers);
  const open = (f) => !f.sure && f.ts.length > 1;   // Summe, aber die Stufen sind nicht eindeutig → nur „P+S“, keine geratenen Zahlen
  const range = (f) => (!f || open(f) ? '' : f.ts.map(({ t, part }) => (t.parts[part].match(/\([^)]*\)/g) || []).map((x) => `<i>${esc(x)}</i>`).join(' ')).filter(Boolean).join(' + '));
  const tier = (f) => {
    if (!f) return '';
    const tip = f.ts.map(({ t }) => `${t.gen === 1 ? L('Präfix', 'Prefix') : L('Suffix', 'Suffix')}${open(f) ? '' : ` ${L(`„${t.name}“`, `“${t.name}”`)} · ${L('Stufe', 'tier')} ${t.tier} ${L('von', 'of')} ${t.of} · ${L('ab Item-Level', 'from item level')} ${t.lvl}${t.keys.length > 1 ? `\n${L('ein Mod mit', 'one mod with')}: ${t.parts.join(' / ')}` : ''}`}`);
    if (open(f)) tip.splice(0, tip.length, `${L('Summe aus', 'Sum of')} ${tip.join(' + ')}`);
    else if (f.ts.length > 1) tip.unshift(L('Summe mehrerer Mods:', 'Sum of several mods:'));
    if (!f.sure) tip.push(open(f) ? L('Die Stufen sind nicht eindeutig.', 'The tiers are not certain.') : L('Nicht eindeutig: Auch andere Mods können diese Werte ergeben.', 'Not certain: other mods could also give these values.'));
    return `<small class="${f.sure ? '' : 'maybe'}" title="${esc(tip.join('\n'))}">${f.ts.map(({ t }) => `${t.gen === 1 ? 'P' : 'S'}${open(f) ? '' : t.tier}`).join('+')}</small>`;
  };
  const own = (it.mods || []).some((m) => m.k === 'implicit'), imp = own || it.rarity === 'unique' ? [] : b?.[10] || [];
  const order = ['rune', 'implicit'], rank = (m) => (order.includes(m.k) ? order.indexOf(m.k) : 2);
  const mods = [...imp.map((t) => ({ m: { t, k: 'implicit' } })), ...(it.mods || []).map((m, i) => ({ m, f: found[i] }))].sort((x, y) => rank(x.m) - rank(y.m));
  return `<div class="bp-item r-${it.rarity || 'normal'}" ${pid ? `data-ipid="${pid}"` : ''}>
    <div class="bp-item-head">${it.art ? `<img src="${artUrl(it.art)}" alt="" onerror="this.remove()">` : ''}
      <div><div class="bp-item-name">${esc(it.name || it.base || L('Nur Notiz', 'Note only'))}</div>${it.name && it.base ? `<div class="bp-item-base">${esc(it.base)}</div>` : ''}
      <div class="muted small">${esc(slotLabel(key))}${b && /^(Weapon|Offhand)/.test(key) ? ` · ${esc(className(b[1]))}` : ''}${it.il ? ` · ${L('Item-Level', 'Item level')} ${it.il}` : ''}${it.lv ? ` · ${esc(lvShort(it.lv))}` : ''}</div></div></div>
    ${itemInfo(it)}
    ${runeLine(it)}
    ${mods.length ? `<div class="bp-mods">${mods.map(({ m, f }, i) => `<div class="m-${m.k} ${i && rank(m) !== rank(mods[i - 1].m) ? 'sep' : ''}"><span>${esc(m.t).replace(/\n/g, '<br>')} ${range(f)}</span>${tier(f)}</div>`).join('')}</div>` : ''}
    ${it.note ? `<div class="bp-item-note">${esc(it.note)}</div>` : ''}
    ${bare || (!edit && !it.text && !trade) ? '' : `<div class="bp-item-actions">${trade}
      ${edit ? `<button class="btn btn-sm" data-action="build-item-edit" data-slot="${key}">${icon('edit')}${L('Bearbeiten', 'Edit')}</button>` : ''}
      ${it.text ? `<button class="btn btn-sm btn-ghost" data-action="build-item-copy" data-slot="${key}">${icon('copy')}${L('Item-Text kopieren', 'Copy item text')}</button>` : ''}
      ${edit ? `<button class="btn btn-sm btn-ghost" data-action="build-item-remove" data-slot="${key}">${icon('trash')}${L('Entfernen', 'Remove')}</button>` : ''}
    </div>`}</div>`;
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
      <div id="ie-runes" hidden>
        <label class="field"><span>${L('Runen, Soul Cores und Idole', 'Runes, soul cores and idols')}</span>
          <input id="ie-rune" autocomplete="off" placeholder="${L('Name oder Wirkung suchen, z. B. Iron oder Fire Resistance', 'Search name or effect, e.g. Iron or Fire Resistance')}"></label>
        <div class="ie-runeset" id="ie-runeset"></div>
        <div class="ie-results ie-runehits" id="ie-runehits"></div>
      </div>
      <div class="ie-row">
        <label class="field"><span>${L('Notiz (z. B. „Leben + Feuerwiderstand“)', 'Note (e.g. “life + fire resistance”)')}</span><input id="ie-note" value="${esc(old.note || '')}"></label>
        <label class="field ie-lv"><span>${L('Ab Level', 'From level')}</span><input id="ie-lv" type="number" min="1" max="100" value="${old.lv?.[0]?.[0] || ''}"></label>
      </div>
      <div class="ie-preview" id="ie-preview"></div>
    </div>
    <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
      <button class="btn btn-primary" id="ie-save">${L('Speichern', 'Save')}</button></div>`, { dirty: () => start != null && state() !== start });
  let start = null;   // Stand beim Öffnen (Suchfeld der Runen zählt nicht)
  const state = () => JSON.stringify([draft, ...['#ie-text', '#ie-search', '#ie-rarity', '#ie-note', '#ie-lv'].map((s) => $(s, m).value)]);
  const text = $('#ie-text', m), search = $('#ie-search', m), results = $('#ie-results', m), preview = $('#ie-preview', m), rarity = $('#ie-rarity', m);
  const runeBox = $('#ie-runes', m), runeIn = $('#ie-rune', m), runeSet = $('#ie-runeset', m), runeHits = $('#ie-runehits', m);
  const runesOf = () => (draft.runes || []).filter((r) => r !== 'None');
  const drawRunes = () => {
    const cls = draft.name || draft.base ? itemCls(draft) : '', have = runesOf();
    runeBox.hidden = !canSocket(cls) || !ITEMDB?.runes;
    if (runeBox.hidden) return;
    runeSet.innerHTML = have.map((r, i) => `<button type="button" class="bp-rune" data-i="${i}" title="${esc([L('Entfernen', 'Remove'), ...runeText(r, cls)].join('\n'))}" aria-label="${esc(L(`${r} entfernen`, `Remove ${r}`))}">${runeImg(r)}${esc(r)}${icon('x')}</button>`).join('');
    const q = runeIn.value.trim().toLowerCase();
    if (q.length < 2) { runeHits.innerHTML = ''; return; }
    if (have.length >= MAX_RUNES) { runeHits.innerHTML = `<p class="muted small">${L(`Mehr als ${MAX_RUNES} Runen passen nicht.`, `No more than ${MAX_RUNES} runes fit.`)}</p>`; return; }
    const hits = Object.keys(ITEMDB.runes).map((r) => ({ r, t: runeText(r, cls) })).filter((x) => x.t.length && (x.r.toLowerCase().includes(q) || x.t.join(' ').toLowerCase().includes(q)))
      .sort((a, b) => b.r.toLowerCase().includes(q) - a.r.toLowerCase().includes(q) || a.r.localeCompare(b.r)).slice(0, 24);
    runeHits.innerHTML = hits.map(({ r, t }) => `<button type="button" class="ie-hit" data-rune="${esc(r)}">${runeImg(r)}<span><b>${esc(r)}</b><small>${esc(t.join(' · '))}</small></span></button>`).join('')
      || `<p class="muted small">${L('Keine passende Rune für dieses Item gefunden.', 'No matching rune found for this item.')}</p>`;
  };
  const putRunes = (list) => { draft = applyRunes({ ...draft }, list); showPreview(); };
  runeIn.addEventListener('input', drawRunes);
  runeSet.onclick = (ev) => { const b = ev.target.closest('[data-i]'); if (b) putRunes(runesOf().filter((_, i) => i !== +b.dataset.i)); };
  runeHits.onclick = (ev) => { const b = ev.target.closest('[data-rune]'); if (b) putRunes([...runesOf(), b.dataset.rune]); };
  const showPreview = () => { preview.innerHTML = draft.name || draft.base ? itemPanel(draft, key, false, true) : ''; drawRunes(); };
  text.addEventListener('input', () => {
    const it = parseItemText(text.value);
    if (it) { draft = { ...it, note: draft.note, lv: draft.lv, text: text.value.trim() };   // nichts vom alten Item behalten (Bild, Item-Level, Guide-Kennung …)
      rarity.value = it.rarity === 'gem' ? 'normal' : it.rarity; search.value = ''; }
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
  start = state();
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
  autoFocus(old.text || !old.name ? text : search);
}

/* ------------------------------------------------------------ Gems (Karten wie bei Mobalytics, Suche über alle Gems) */
/** Gem-Daten aus der Item-Liste: [Name, Item-Bild, Art a/s/m, Farbe, Tags, Text, Symbol, sichtbar 0/1/2, Werte, empfohlene Supports, Typen, Infos {p: [[Schlüssel, Wert]], q: [Qualität]}, Typen der Teil-Skills] */
function gemData(id) {
  const g = ITEMDB?.gems?.[id];
  return g ? { n: g[0], art: g[1], kind: g[2], color: g[3] || 'w', tags: g[4] || [], text: g[5] || '', icon: g[6] || '', shown: g[7] ?? 1, stats: g[8] || [], rec: g[9] || [], types: g[10] || null, info: g[11] || null, more: g[12] || [] }
    : { n: gemName(id), art: null, kind: 'a', color: 'w', tags: [], text: '', icon: '', shown: 0, stats: [], rec: [], types: null, info: null, more: [] };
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
  const { types: sk, more } = gemData(skillId), su = gemData(supId).types;
  if (!Array.isArray(sk) || !su || Array.isArray(su)) return null;
  // es reicht, wenn er zu einem Teil passt: eine Falle z. B. hat „Hit“ und „Area“ nur im ausgelösten Teil
  return [sk, ...more].some((t) => {
    const has = new Set(t);
    return !(su.a?.length && !typeExpr(su.a, has)) && !(su.x?.length && typeExpr(su.x, has));
  });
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
  const skills = p.skills || [], edit = editing(p);
  if (!skills.length && !edit) return `<p class="muted">${L('Noch keine Gems. Über „Charakter bearbeiten“ kannst du welche eintragen.', 'No gems yet. Use “Edit character” to add some.')}</p>`;
  const by = new Map(GEM_GROUPS.map(([k]) => [k, []]));
  skills.forEach((sk, i) => by.get(gemGroup(sk.id)).push(skillCard(sk, i, edit)));
  const used = GEM_GROUPS.filter(([k]) => by.get(k).length);
  return `${!skills.length ? '' : `<p class="muted small gm-hint">${isTouch() ? (edit ? L('Tippe auf ein Gem zum Bearbeiten (Level, Notiz, Reihenfolge).', 'Tap a gem to edit it (level, note, order).') : L('Tippe auf ein Gem für Details.', 'Tap a gem for details.')) : edit ? L('Fahre über ein Gem für Details, klicke zum Bearbeiten (Level, Notiz, Reihenfolge).', 'Hover a gem for details, click to edit (level, note, order).') : L('Fahre über ein Gem für Details.', 'Hover a gem for details.')}</p>`}
    <div class="gm-groups">${used.map(([k, label]) => `<section class="gm-group">
        ${used.length > 1 ? `<h3 class="gm-group-h">${esc(label())}<span>${by.get(k).length}</span></h3>` : ''}
        <div class="gm-rows">${by.get(k).join('')}</div></section>`).join('')}
      ${!edit ? '' : `<div class="gm-card gm-add"><div class="gm-add-title">${icon('plus')}${L('Skill hinzufügen', 'Add skill')}</div>${gemPicker('new', L('Skill-Gem suchen (Name oder Tag, z. B. „Fire“) …', 'Search skill gem (name or tag, e.g. “Fire”) …'))}</div>`}
    </div>`;
}

function skillCard(sk, i, edit) {
  const act = edit ? 'data-action="gem-edit"' : '';
  const d = gemData(sk.id);
  return `<div class="gm-card gm-row">
    <div class="gm-main"><button class="gm-skill c-${d.color}" ${act} data-i="${i}" data-gem="${esc(sk.id)}">
      <span class="gm-icon">${gemImg(d)}<b class="gm-num">${i + 1}</b></span>
      <span class="gm-name">${esc(d.n)}${sk.lv?.length ? `<small class="gm-lv">${esc(lvShort(sk.lv))}</small>` : ''}</span>
    </button>
    ${sk.text ? `<div class="gm-note">${esc(sk.text)}</div>` : ''}</div>
    <div class="gm-sups">${(sk.supports || []).map((su, j) => {
      const s = gemData(su.id), fit = supportFits(sk.id, su.id);
      return `<button class="gm-sup c-${s.color} ${s.shown === 2 ? 'lin' : ''} ${fit === false ? 'bad' : ''}" ${act} data-i="${i}" data-j="${j}" data-gem="${esc(su.id)}">
        <span class="gm-ring">${gemImg(s)}</span><span class="gm-name">${esc(s.n)}${su.lv?.length ? `<small class="gm-lv">${esc(lvShort(su.lv))}</small>` : ''}</span>${su.text ? `<span class="gm-dot" title="${esc(su.text)}"></span>` : ''}</button>`;
    }).join('')}
      ${edit && (sk.supports || []).length < MAX_SUPPORTS ? gemPicker(String(i), L('Support suchen …', 'Search support …')) : ''}</div>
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

/** Das eine Tooltip-Fenster der App (Gems, Runen, Preise); el = null → ausblenden */
function showTip(el, html) {
  let tip = $('#gm-tip');
  if (!el) { if (tip) tip.hidden = true; return; }
  if (!tip) { tip = document.createElement('div'); tip.id = 'gm-tip'; tip.className = 'gm-tip'; document.body.appendChild(tip); }
  tip.innerHTML = html;
  placeTip(tip, el);
}

/** Tooltip wie im Spiel: Name, Tags, Eigenschaften, Beschreibung, Werte, Qualität; g = das Gem im Build (Level, Notiz) */
function gemTipHtml(d, g) {
  return `<div class="gt-head c-${d.color} ${d.shown === 2 ? 'lin' : ''}">${gemImg(d)}<div><div class="gt-name">${esc(d.n)}</div><div class="gt-tags">${esc(d.tags.join(' · ') || (d.kind === 's' ? 'Support' : 'Skill'))}</div></div></div>
    ${d.info?.p?.length || g?.lv?.length ? `<div class="gt-props">${(d.info?.p || []).map(([k, v]) => `<div>${esc(GEM_PROPS[k]?.() || k)}: <b>${esc(v)}</b></div>`).join('')}
      ${g?.lv?.length ? `<div>${L('Im Build ab Charakter-Level', 'In build at character level')}: <b>${esc(lvShort(g.lv))}</b></div>` : ''}</div>` : ''}
    ${d.text ? `<div class="gt-text">${esc(d.text)}</div>` : ''}
    ${d.stats.length ? `<div class="gt-stats">${d.stats.map((x) => `<div>${esc(x).replace(/\n/g, '<br>')}</div>`).join('')}</div>` : ''}
    ${d.info?.q?.length ? `<div class="gt-qual"><div class="gt-qh">${L('Zusätzliche Effekte durch Qualität:', 'Additional Effects From Quality:')}</div>${d.info.q.map((x) => `<div>${esc(x)}</div>`).join('')}</div>` : ''}
    ${g?.text ? `<div class="gt-note">${esc(g.text)}</div>` : ''}`;
}

function gemTip(el) {
  if (!el) { showTip(null); return; }
  if (el.dataset.runetip) { showTip(el, runeTipHtml(el.dataset.runetip, el.dataset.cls)); return; }
  const id = el.dataset.gem, d = gemData(id);
  const p = shownBuild(), i = el.dataset.i, j = el.dataset.j;
  const g = p && i != null ? (j != null ? p.skills?.[+i]?.supports?.[+j] : p.skills?.[+i]) : null;
  const sid = j != null ? p?.skills?.[+i]?.id : el.closest('.gm-card')?.querySelector('.gm-skill')?.dataset.gem;
  const bad = sid && d.kind === 's' && supportFits(sid, id) === false;
  showTip(el, gemTipHtml(d, g) + (bad ? `<div class="gt-bad">${L(`Kann ${esc(gemData(sid).n)} laut Spieldaten nicht unterstützen.`, `Can’t support ${esc(gemData(sid).n)} according to the game data.`)}</div>` : ''));
}

function placeTip(tip, el) {
  tip.hidden = false;
  const r = el.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
  let x = r.right + 10, y = r.top;
  if (x + tw > innerWidth - 8) x = r.left - tw - 10;
  if (x < 8) {   // schmal: weder rechts noch links Platz → darunter oder darüber, nicht auf dem Element
    x = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), innerWidth - tw - 8);
    y = r.bottom + 10 + th > innerHeight - 8 && r.top - th - 10 >= 8 ? r.top - th - 10 : r.bottom + 10;
  }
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
      <button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button><button class="btn btn-primary" id="ge-save">${L('Speichern', 'Save')}</button></div>`, { small: true, dirty: () => formState(m) !== start });
  const start = formState(m);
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
    ${L('Lege einen eigenen Atlas-Plan für diesen Build an oder nimm einen vorhandenen.', 'Create an atlas plan for this build or use an existing one.')}
    <div class="bp-atlas-row"><button class="btn btn-primary" data-action="build-atlas-new">${icon('plus')}${L('Neuer Atlas-Plan', 'New atlas plan')}</button>
      ${plans.length ? `<span class="muted">${L('oder', 'or')}</span><select class="select" id="bp-atlas-pick">${plans.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('')}</select>
        <button class="btn" data-action="build-atlas-link">${L('Verknüpfen', 'Link')}</button>` : ''}</div></div>`;
}

const isTreeEmbed = (key) => /^(tree|guide):/.test(key);
function embedUnmount() {
  if (!BUILDS.embed) return;
  if (isTreeEmbed(BUILDS.embed)) unmountTree(); else window.ATLAS?.unmount();
  BUILDS.embed = null;
}

function embedMount(p, el) {
  if (BUILDS.tab === 'tree') {
    if (TREE.planId !== p.id) { TREE.view = null; TREE.level = p.lv ? TREE.level : null; TREE.follow = false; }
    TREE.planId = p.id;
    BUILDS.embed = `tree:${p.id}`;
    mountTree(el, { embed: true });
  } else if (BUILDS.tab === 'guide') {   // Baum des Guides; blau umrandet = fehlt dem eigenen Build (TREE.own) noch, Vorhandenes abgedunkelt
    const g = guideOf(p), node = BUILDS.flyNode;
    if (TREE.planId !== g.id) { TREE.view = null; TREE.level = null; TREE.follow = false; }
    TREE.planId = g.id; BUILDS.flyNode = null;
    BUILDS.embed = `guide:${p.id}:${g.id}`;
    mountTree(el, { embed: true, own: new Set(p.nodes) }).then(() => { const n = node && TREE.planId === g.id && TREE.nodes?.get(node); if (n && TREE.view) { TREE.uptoId = node; flyTo(n.x, n.y, 0.32); } });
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
  if (quickDrag) { quickDrag.stale = true; return; }   // beim Ziehen nicht neu zeichnen
  const p = view.id && D.trees.find((t) => t.id === view.id);
  if (view.id && !p) { view = { type: 'builds' }; }
  if (BUILDS.edit && BUILDS.edit !== view.id) BUILDS.edit = null;   // anderer Build/Liste → Bearbeiten beendet
  if (p && isGuide(p) && /^(guide|log)$/.test(BUILDS.tab)) BUILDS.tab = 'overview';
  if (p) { BUILDS.kind = isGuide(p) ? 'guide' : 'build'; autoShown(p); rememberVariant(p); }   // „Zurück“ führt in die passende Liste
  // Jeder Build zeigt seinen eigenen Baum (Liga) – Übersicht/Notables brauchen dessen Daten
  const sp = p && BUILDS.tab === 'guide' ? guideOf(p) || p : p;   // im Reiter „Guide“ der Baum des Guides
  if (p && planLine(sp) !== TREE.line && BUILDS.tab !== 'tree') {
    if (TREE.lines[planLine(sp)]) useLine(planLine(sp));
    else if (!_lineTried.has(planLine(sp))) { _lineTried.add(planLine(sp)); ensureLine(planLine(sp)).then(() => renderBuilds()); }
  }
  if (D.trees.filter(syncAutoName).length) persist();   // Aszendenz/Level im Namen von poe.ninja-Builds, auch ohne neuen Abruf
  if (sp && upgradeImport(sp)) persist();   // ältere Datei-Importe nachbessern
  gemTip(null);
  if (p && BUILDS.tab === 'atlas' && p.atlas && !D.atlas.some((a) => a.id === p.atlas)) delete p.atlas;   // Plan inzwischen gelöscht
  const want = !p ? null : BUILDS.tab === 'tree' ? `tree:${p.id}` : BUILDS.tab === 'atlas' && p.atlas ? `atlas:${p.id}:${p.atlas}` : BUILDS.tab === 'guide' && sp !== p && BUILDS.gv === 'tree' ? `guide:${p.id}:${sp.id}` : null;
  // Eingebetteter Baum ist schon da → nur Kopf neu, Baum selbst aktualisiert sich
  if (want && want === BUILDS.embed && $('#bp-top', buildsEl)) {
    $('#bp-top', buildsEl).innerHTML = buildTop(p); showTab($('.bp-tabs', buildsEl)); buildsEl.querySelectorAll('.bp-variants .seg').forEach(showTab);
    if (want.startsWith('guide:')) TREE.own = new Set(p.nodes);
    if (isTreeEmbed(want)) refreshTreeUI(); else window.ATLAS.update();
    return;
  }
  embedUnmount();
  const scroll = $('#content').scrollTop;
  buildsEl.innerHTML = p ? `<div id="bp-top">${buildTop(p)}</div>
    <div class="bp-body ${want ? 'bp-embed' : ''}" id="bp-body">${want ? '' : BUILDS.tab === 'atlas' ? atlasChoice(p) : buildBody(p)}</div>` : buildList();
  $('#content').scrollTop = want ? 0 : scroll;
  showTab($('.bp-tabs', buildsEl)); buildsEl.querySelectorAll('.bp-variants .seg').forEach(showTab);
  if (want) { embedMount(p, $('#bp-body', buildsEl)); return; }
  const q = $('#bp-q', buildsEl);
  q?.addEventListener('input', () => { BUILDS.filter = q.value; const pos = q.selectionStart; renderBuilds(); const n = $('#bp-q', buildsEl); n.focus(); n.setSelectionRange(pos, pos); });
  $('#bp-cls', buildsEl)?.addEventListener('change', (ev) => { BUILDS.cls = ev.target.value; renderBuilds(); });
  $('#bp-line', buildsEl)?.addEventListener('change', (ev) => { BUILDS.line = ev.target.value; renderBuilds(); });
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
      el.addEventListener('mouseover', (ev) => { if (view.type !== 'builds') return; const g = ev.target.closest('[data-gem], [data-runetip]'); gemTip(g && el.contains(g) ? g : null); });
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
  navGet: () => ({ kind: BUILDS.kind }),
  navSet: (st) => { BUILDS.kind = st.kind === 'guide' ? 'guide' : 'build'; if (st.tab) BUILDS.tab = st.tab; },
  unmount: () => { BUILDS.edit = null; embedUnmount(); gemTip(null); buildsEl = null; },
};

const curBuild = () => D.trees.find((t) => t.id === view.id);
Object.assign(ACTIONS, {
  'build-menu': (a) => {
    const p = D.trees.find((t) => t.id === a.dataset.id);
    if (!p) return;
    openPop(a, [
      { icon: 'edit', label: L('Name, Stichworte, Guide-Link', 'Name, tags, guide link'), run: () => ACTIONS['build-edit']({ dataset: { id: p.id } }) },
      { icon: 'copy', label: L('Duplizieren', 'Duplicate'), run: () => duplicateBuild(p) },
      { icon: isGuide(p) ? 'shield' : 'book', label: isGuide(p) ? L('Zu „Builds“ verschieben', 'Move to “Builds”') : L('Zu „Guides“ verschieben', 'Move to “Guides”'), run: () => moveKind(p) },
      { icon: 'share', label: L('Teilen / exportieren …', 'Share / export …'), run: () => openExport(p.id) },
      { icon: 'code', label: L('Plan-Code kopieren', 'Copy plan code'), run: async () => copy(await planCode(p)) },
      ...(isGuide(p) && !p.meta?.src?.url ? [{ icon: 'refresh', label: L('Neue Version einspielen …', 'Import new version …'), run: () => openImport({ replace: p.id }) }] : []),
      ...(p.meta?.src?.url ? [{ icon: 'refresh', label: L('Von poe.ninja aktualisieren', 'Refresh from poe.ninja'), run: () => runRefresh(p, false) }] : []),
      ...(p.meta?.src?.url && !window.STATIC ? [{ icon: 'external', label: L('In Path of Building öffnen', 'Open in Path of Building'), run: () => openInPoB(p) }] : []),
      '-',
      { icon: 'trash', label: L('Löschen', 'Delete'), danger: true, run: () => ACTIONS['build-delete']({ dataset: { id: p.id } }) },
    ]);
  },
  'build-kind': (a) => { if (BUILDS.kind === a.dataset.kind) return; BUILDS.kind = a.dataset.kind; renderBuilds(); navPush(); },
  'build-open': (a, ev) => {
    if (ev.target.closest('.bp-fav, .bp-more')) return;
    BUILDS.tab = 'overview'; BUILDS.edit = null; BUILDS.slot = null; setView({ type: 'builds', id: a.dataset.id });
  },
  'build-editmode': () => {
    const p = curBuild();
    if (!p) return;
    TREE.wsMode = 0;
    if (editing(p)) { BUILDS.edit = null; renderBuilds(); } else editBuild(p);
  },
  'build-refresh': (a) => { const p = D.trees.find((t) => t.id === a.dataset.id); if (p) runRefresh(p, false); },
  'build-pob': (a) => { const p = D.trees.find((t) => t.id === a.dataset.id); if (p?.meta?.src?.url) openInPoB(p); },
  'build-auto': (a) => { const p = D.trees.find((t) => t.id === a.dataset.id); if (!p?.meta?.src) return; p.meta.src.auto = a.checked; persist(); },
  'build-tab': (a) => {
    if (BUILDS.tab === 'guide' && /^(gear|gems)$/.test(a.dataset.tab)) { BUILDS.gv = 'build'; renderBuilds(); return; }   // „ansehen“ im Baum des Guides
    if (tabOf(a.dataset.tab) !== BUILDS.tab) BUILDS.slot = null;
    BUILDS.tab = tabOf(a.dataset.tab); renderBuilds(); scrollToPart(a.dataset.tab); },
  'gem-edit': (a) => openGemEditor(curBuild(), +a.dataset.i, a.dataset.j != null ? +a.dataset.j : null),
  'build-atlas-new': () => {
    const p = curBuild(), a = { id: uid(), name: p.name, tv: window.ATLAS.lineFor(planLine(p)), nodes: [], updated: now() };   // Atlas der Liga des Builds
    (D.atlas ||= []).push(a); p.atlas = a.id; p.updated = now(); persist(); renderBuilds(); window.ATLAS.setEdit(true); window.ATLAS.update();
  },
  'build-atlas-link': () => { const p = curBuild(); p.atlas = $('#bp-atlas-pick').value; p.updated = now(); persist(); renderBuilds(); },
  'build-atlas-unlink': () => { const p = curBuild(); if (!p) return; delete p.atlas; p.updated = now(); persist(); renderBuilds(); toast(L('Verknüpfung gelöst – der Plan bleibt im Atlas-Baum.', 'Unlinked – the plan stays in the atlas tree.')); },
  'build-set': (a) => { BUILDS.set = +a.dataset.set; if (/^(Weapon|Offhand)/.test(BUILDS.slot || '')) BUILDS.slot = null; renderBuilds(); },
  'build-fav': (a) => { const p = D.trees.find((t) => t.id === a.dataset.id), on = !p.fav; for (const t of variants(p)) t.fav = on; persist(); renderBuilds(); },
  'build-variant': (a) => {   // andere Variante desselben Guides, gleicher Reiter
    if (a.dataset.id === view.id) return;
    BUILDS.edit = null; BUILDS.slot = null; setView({ type: 'builds', id: a.dataset.id });
  },
  'build-slot': (a) => {
    const p = shownBuild(), key = a.dataset.slot;
    if (!p.gear?.[key]) { if (editing(p)) openItemEditor(p, key); return; }
    BUILDS.slot = BUILDS.slot === key ? null : key; renderBuilds();
    // Handy: die Info steht unter der Puppe → hinscrollen, sonst merkt man den Klick nicht
    const panel = BUILDS.slot && $('.bp-item-panel'), doll = $('.bp-doll');
    if (panel && doll && panel.getBoundingClientRect().top > doll.getBoundingClientRect().bottom) panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  },
  'build-item-edit': (a) => openItemEditor(curBuild(), a.dataset.slot),
  'build-item-copy': (a) => copy(shownBuild().gear[a.dataset.slot].text),
  'build-item-remove': (a) => {
    const key = a.dataset.slot;
    BUILDS.slot = null;
    undoable(L(`${slotLabel(key)} geleert`, `${slotLabel(key)} cleared`), () => { const p = curBuild(); delete p.gear[key]; p.updated = now(); });
  },
  'build-totree': () => { BUILDS.tab = 'tree'; renderBuilds(); },
  'build-new': async () => {
    if (!await ensureLine(null)) { toast(TREE.error || L('Baum nicht verfügbar', 'Tree not available')); return; }
    const c = TREE.data.classes[0];
    const guide = BUILDS.kind === 'guide';
    const p = { id: uid(), name: `${guide ? 'Guide' : 'Build'} ${D.trees.filter((t) => isGuide(t) === guide).length + 1}`, ...(guide ? { isGuide: true } : {}), tv: TREE.line, cls: c.idx, asc: c.asc[0]?.id || null, nodes: [], created: now(), updated: now() };
    ACTIONS['build-edit'](null, null, p);   // angelegt wird er erst beim Speichern – Abbrechen/Esc/X lässt nichts zurück
  },
  'build-edit': async (a, ev, fresh) => {
    const p = fresh || D.trees.find((t) => t.id === a?.dataset?.id) || curBuild();
    if (!await ensureLine(planLine(p))) { toast(TREE.error || L('Baum nicht verfügbar', 'Tree not available')); return; }
    const classes = TREE.data.classes;
    const m = openModal(`${modalHead(fresh ? (p.isGuide ? L('Neuer Guide', 'New guide') : L('Neuer Build', 'New build')) : L('Name und Infos', 'Name and info'))}
      <div class="modal-body">
        ${fresh ? `<div class="field"><span>${p.isGuide ? L('Guide von Mobalytics?', 'Guide from Mobalytics?') : L('Build-Datei vorhanden?', 'Have a build file?')}</span>${dropZone('be-drop', p.isGuide
    ? L('Datei(en) hierher ziehen statt von Hand anlegen: die ZIP von „Download Build File“, den entpackten Ordner oder einzelne .build-Dateien – alle Varianten auf einmal', 'Drop the file(s) here instead of creating it by hand: the ZIP from “Download Build File”, the unzipped folder or single .build files – all variants at once')
    : L('.build-Datei, ZIP oder Ordner hierher ziehen statt von Hand anlegen', 'Drop a .build file, ZIP or folder here instead of creating it by hand'))}</div>
        <div class="be-or"><span>${L('oder von Hand anlegen', 'or create it by hand')}</span></div>` : ''}
        <label class="field"><span>Name</span><input id="be-name" value="${esc(p.name)}"></label>
        ${variants(p).length > 1 ? `<label class="field"><span>${L('Name der Variante', 'Variant name')}</span><input id="be-vn" value="${esc(p.vn || '')}"></label>` : ''}
        <div class="ie-row" ${fresh ? '' : 'hidden'}><label class="field"><span>${L('Klasse', 'Class')}</span><select class="select" id="be-cls">${classes.map((c) => `<option value="${c.idx}" ${c.idx === p.cls ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
          <label class="field"><span>${L('Aszendenz', 'Ascendancy')}</span><select class="select" id="be-asc"></select></label></div>
        <label class="field"><span>${L('Stichworte (mit Komma getrennt)', 'Tags (comma separated)')}</span><input id="be-tags" value="${esc((p.tags || []).join(', '))}" placeholder="Starter, Leveling, Endgame, SSF"></label>
        <label class="field"><span>${L('Link zum Guide', 'Guide link')}</span><input id="be-link" value="${esc(p.meta?.link || '')}" placeholder="https://mobalytics.gg/poe-2/builds/…"></label>
        <label class="field"><span>${L('Autor', 'Author')}</span><input id="be-author" value="${esc(p.meta?.author || '')}"></label>
      </div>
      <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
        <button class="btn btn-primary" id="be-save">${fresh ? L('Anlegen', 'Create') : L('Speichern', 'Save')}</button></div>`, { small: true, dirty: () => start != null && formState(m) !== start });
    let start = null;
    const cls = $('#be-cls', m), asc = $('#be-asc', m);
    const fillAsc = () => { const c = classes.find((x) => x.idx === +cls.value); asc.innerHTML = (p.asc ? '' : `<option value="">${L('– keine –', '– none –')}</option>`) + c.asc.map((a) => `<option value="${a.id}" ${a.id === p.asc ? 'selected' : ''}>${esc(a.name)}</option>`).join(''); };
    cls.onchange = fillAsc; fillAsc();
    start = formState(m);
    bindDropZone($('#be-drop', m), (list) => { closeModal(); importReplace = null; importFor = null; importSources(list); });
    $('#be-save', m).onclick = () => {
      p.name = $('#be-name', m).value.trim() || p.name;
      const changed = +cls.value !== p.cls || (asc.value || null) !== (p.asc || null);
      p.cls = +cls.value; p.asc = asc.value || null;
      if (changed && !p.lv && !p.ws) prune(p);
      p.tags = $('#be-tags', m).value.split(',').map((t) => t.trim()).filter(Boolean);
      p.meta = { ...(p.meta || {}), link: $('#be-link', m).value.trim(), author: $('#be-author', m).value.trim() };
      p.updated = now();
      if ($('#be-vn', m)) p.vn = $('#be-vn', m).value.trim() || p.vn;
      for (const t of fresh ? [] : variants(p)) if (t !== p) {   // Name, Stichworte, Link, Autor gelten für alle Varianten
        t.name = p.name; t.tags = [...p.tags]; t.meta = { ...(t.meta || {}), link: p.meta.link, author: p.meta.author }; t.updated = p.updated;
      }
      if (fresh) D.trees.push(p);
      persist(); closeModal();
      if (fresh) { BUILDS.tab = 'overview'; BUILDS.slot = null; setView({ type: 'builds', id: p.id }); BUILDS.edit = p.id; renderBuilds(); }   // neuer Build: gleich bearbeitbar
      else renderBuilds();
    };
    autoFocus($('#be-name', m), true);
  },
  'build-delete': (a) => {
    const p = D.trees.find((t) => t.id === a?.dataset?.id) || curBuild();
    if (!p) return;
    const vs = variants(p);
    const del = (list, title) => askConfirm({ title, ok: L('Löschen', 'Delete'),
      text: list.length > 1 ? L(`Alle ${list.length} Varianten mit Baum, Gems, Ausrüstung und Notizen werden entfernt.`, `All ${list.length} variants with their tree, gems, gear and notes will be removed.`) : L('Baum, Gems, Ausrüstung und Notizen dieses Builds werden entfernt.', 'Its tree, gems, gear and notes will be removed.') },
    () => undoable((list.length > 1 ? L(`„${p.name}“ gelöscht (${list.length} Varianten)`, `“${p.name}” deleted (${list.length} variants)`) : L(`„${list[0].vn && vs.length > 1 ? list[0].vn : p.name}“ gelöscht`, `“${list[0].vn && vs.length > 1 ? list[0].vn : p.name}” deleted`)), () => {
      const ids = new Set(list.map((t) => t.id));
      for (const t of list) keepGuide(t);
      // Builds, die einer gelöschten Variante folgen, folgen jetzt einer übrigen
      const rest = vs.filter((t) => !ids.has(t.id));
      if (rest.length) for (const t of D.trees) if (ids.has(t.guide)) t.guide = rest[0].id;
      D.trees = D.trees.filter((t) => !ids.has(t.id));
      if (ids.has(view.id)) view = rest.length && view.id === p.id ? { type: 'builds', id: rest[0].id } : { type: 'builds' };
      if (ids.has(TREE.planId)) TREE.planId = null;
    }));
    if (vs.length < 2) { del([p], L(`Build „${p.name}“ löschen?`, `Delete build “${p.name}”?`)); return; }
    const all = () => del(vs, L(`„${p.name}“ mit allen ${vs.length} Varianten löschen?`, `Delete “${p.name}” with all ${vs.length} variants?`));
    if (!a?.getBoundingClientRect || a.closest('.pop-menu')) { all(); return; }   // aus dem Menü der Karte: der ganze Guide
    openPop(a, [
      { icon: 'trash', label: L(`Nur Variante „${p.vn}“`, `Only variant “${p.vn}”`), danger: true, run: () => del([p], L(`Variante „${p.vn}“ löschen?`, `Delete variant “${p.vn}”?`)) },
      { icon: 'trash', label: L(`Ganzen Guide (${vs.length} Varianten)`, `Whole guide (${vs.length} variants)`), danger: true, run: all },
    ]);
  },

});
