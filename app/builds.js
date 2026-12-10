'use strict';
/* Builds: ein Build = ein Skill-Tree-Plan (D.trees) mit Notizen, Stichworten, Gems und Ausrüstung.
   Item-Bilder und -Namen kommen über den Server von RePoE (aus den Spieldateien ausgelesen). */

ICONS.shield = '<path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z"/>';
ICONS.heart = '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>';

let ITEMDB = null;   // { bases, uniques, gems, game }
const BUILDS = { tab: 'overview', set: 1, slot: null, filter: '', cls: '', art: {} };

async function loadItems() {
  if (ITEMDB) return ITEMDB;
  try {
    const r = await fetch('/api/items');
    if (r.ok) ITEMDB = await r.json();
  } catch { /* offline: ohne Bilder */ }
  return ITEMDB;
}
const artUrl = (art) => art ? `/item-art/${art}.webp` : '';

/* ------------------------------------------------------------ Slots */
const SLOTS = {
  Weapon1: { de: 'Waffe', en: 'Weapon', area: 'wp', set: 1, cls: /Mace|Warstaff|Spear|Bow|Crossbow|Talisman|Sword|Axe|Flail|Dagger|Claw|Staff|Wand|Sceptre|TrapTool/ },
  Offhand1: { de: 'Nebenhand', en: 'Off-hand', area: 'of', set: 1, cls: /Shield|Buckler|Focus|Quiver|One Hand|Dagger|Claw|Wand|Sceptre|Flail/ },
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
async function loadArtMeta(sheet) {
  if (BUILDS.art[sheet]) return;
  BUILDS.art[sheet] = 'loading';
  try {
    const j = await (await fetch(`/tree-assets/${sheet}.json`)).json();
    BUILDS.art[sheet] = j;
    if (view.type === 'builds') renderBuilds();
  } catch { BUILDS.art[sheet] = 'error'; }
}

function portrait(p, size = 56) {
  const cls = TREE.data && planClass(p);
  const sheet = cls?.art?.sheet, meta = sheet && BUILDS.art[sheet];
  if (sheet && !meta) loadArtMeta(sheet);
  const key = cls?.asc.find((a) => a.id === p.asc)?.art || cls?.art?.base;
  const f = meta?.frames?.[key]?.frame, total = meta?.meta?.size;
  if (!f || !total) return `<span class="bp-portrait" style="--s:${size}px">${icon('shield')}</span>`;
  const k = size / f.w;
  return `<span class="bp-portrait" style="--s:${size}px;background-image:url('/tree-assets/${sheet}.webp');background-size:${total.w * k}px ${total.h * k}px;background-position:${-f.x * k}px ${-f.y * k}px"></span>`;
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
      <div class="muted small">${ascName(p)}${p.meta?.author ? ` · ${L('von', 'by')} ${esc(p.meta.author)}` : ''} · ${L('geändert', 'updated')} ${fmtDate(p.updated)}</div>
      ${gems.length ? `<div class="bp-gems">${gems.map((g) => { const [n, art] = gemInfo(g.id); return art ? `<img src="${artUrl(art)}" alt="" title="${esc(n)}">` : ''; }).join('')}</div>` : ''}
    </div>
    <div class="bp-card-side">
      ${(p.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('')}
      <button class="icon-btn bp-fav ${p.fav ? 'on' : ''}" data-action="build-fav" data-id="${p.id}" title="${L('Favorit', 'Favourite')}">${icon('heart')}</button>
    </div>
  </article>`;
}

function buildList() {
  const q = BUILDS.filter.trim().toLowerCase();
  const list = D.trees.filter((p) => (!BUILDS.cls || p.cls === +BUILDS.cls)
    && (!q || [p.name, p.meta?.author, ...(p.tags || [])].some((s) => String(s || '').toLowerCase().includes(q))))
    .sort((a, b) => (b.fav ? 1 : 0) - (a.fav ? 1 : 0) || String(b.updated).localeCompare(String(a.updated)));
  const classes = TREE.data?.classes || [];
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
function buildDetail(p) {
  const tabs = [['overview', L('Übersicht', 'Overview')], ['gear', L('Ausrüstung', 'Equipment')], ['gems', `Gems${p.skills?.length ? ` (${p.skills.length})` : ''}`], ['tree', 'Skill Tree']];
  const pts = TREE.nodes ? points(p) : null;
  return `<div class="bp-head">
      <button class="icon-btn" data-action="nav" data-type="builds" title="${L('Zurück', 'Back')}">${icon('left')}</button>
      ${portrait(p, 72)}
      <div class="bp-title"><h1>${esc(p.name)} ${p.fav ? `<span class="bp-favmark">${icon('heart')}</span>` : ''}</h1>
        <div class="muted">${ascName(p)}${p.meta?.author ? ` · ${L('von', 'by')} ${esc(p.meta.author)}` : ''}${pts ? ` · ${pts.main} ${L('Punkte', 'points')}, ${pts.asc}/${ASC_POINTS} ${L('Aszendenz', 'ascendancy')}` : ''}</div>
        ${(p.tags || []).length ? `<div class="bp-tags">${p.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}</div>
      <span class="spacer"></span>
      <button class="icon-btn bp-fav ${p.fav ? 'on' : ''}" data-action="build-fav" data-id="${p.id}" title="${L('Favorit', 'Favourite')}">${icon('heart')}</button>
      <button class="icon-btn" data-action="build-edit" title="${L('Bearbeiten', 'Edit')}">${icon('edit')}</button>
      <button class="icon-btn" data-action="tree-export" title="${L('Exportieren', 'Export')}">${icon('share')}</button>
      <button class="icon-btn" data-action="build-delete" title="${L('Löschen', 'Delete')}">${icon('trash')}</button>
    </div>
    <div class="seg bp-tabs">${tabs.map(([k, l]) => `<button class="${BUILDS.tab === k ? 'on' : ''}" data-action="build-tab" data-tab="${k}">${l}</button>`).join('')}</div>
    <div class="bp-body">${BUILDS.tab === 'gear' ? gearTab(p) : BUILDS.tab === 'gems' ? gemsTab(p) : BUILDS.tab === 'tree' ? treeTab(p) : overviewTab(p)}</div>`;
}

function overviewTab(p) {
  const m = p.meta || {};
  return `<div class="bp-overview">
    <div class="bp-notes">
      <h3>${L('Notizen', 'Notes')}</h3>
      <textarea id="bp-notes" placeholder="${L('Leveling-Hinweise, Reihenfolge, Links, worauf man achten muss …', 'Levelling tips, order, links, things to watch out for …')}">${esc(p.notes || '')}</textarea>
      ${m.desc ? `<h3>${L('Beschreibung aus der Build-Datei', 'Description from the build file')}</h3><p class="bp-desc">${esc(m.desc)}</p>` : ''}
    </div>
    <div class="bp-facts">
      ${m.link ? `<a class="btn" href="${esc(m.link)}" target="_blank" rel="noopener">${icon('external')}${L('Guide öffnen', 'Open guide')}</a>` : ''}
      <button class="btn" data-action="build-totree">${icon('tree')}${L('Im Skill Tree öffnen', 'Open in skill tree')}</button>
      ${m.file ? `<p class="muted small">${L('Importiert aus', 'Imported from')} ${esc(m.file)}</p>` : ''}
      <p class="muted small">${L('Angelegt', 'Created')}: ${fmtDate(p.created || p.updated)} · ${L('Geändert', 'Updated')}: ${fmtDate(p.updated)}</p>
    </div></div>`;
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
      ${ITEMDB?.game ? `<p class="muted small bp-src">${L('Bilder und Item-Namen: RePoE (aus den Spieldateien), Stand', 'Images and item names: RePoE (from the game files), version')} ${esc(ITEMDB.game)}</p>` : ''}
    </div>
    <div class="bp-item-panel">${sel ? itemPanel(sel, BUILDS.slot) : `<p class="muted">${L('Klicke auf einen Platz, um ein Item einzutragen oder anzusehen.', 'Click a slot to add or view an item.')}</p>
      <p class="muted small">${L('Tipp: Im Spiel mit der Maus auf ein Item zeigen, Strg+C drücken und den Text hier einfügen – dann stehen Name, Grundtyp und alle Mods drin.', 'Tip: hover an item in game, press Ctrl+C and paste the text here – name, base type and all mods are filled in.')}</p>`}</div>
  </div>`;
}

function itemPanel(it, key) {
  return `<div class="bp-item r-${it.rarity || 'normal'}">
    <div class="bp-item-head">${it.art ? `<img src="${artUrl(it.art)}" alt="" onerror="this.remove()">` : ''}
      <div><div class="bp-item-name">${esc(it.name || it.base || L('Nur Notiz', 'Note only'))}</div>${it.name && it.base ? `<div class="bp-item-base">${esc(it.base)}</div>` : ''}
      <div class="muted small">${esc(slotLabel(key))}${it.lv ? ` · ${L('Level', 'Level')} ${esc(lvShort(it.lv))}` : ''}</div></div></div>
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
    results.innerHTML = hits.map((x, i) => `<button type="button" class="ie-hit ${x[5] === 'unique' ? 'r-unique' : ''}" data-i="${i}"><img src="${artUrl(x[2])}" alt="" loading="lazy" onerror="this.remove()"><span title="${esc(x[0])}">${esc(x[0])}</span><small>${esc(x[1])}</small></button>`).join('')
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

/* ------------------------------------------------------------ Gems / Skill Tree */
function gemsTab(p) {
  if (!p.skills?.length) return `<div class="empty"><strong>${L('Keine Gems', 'No gems')}</strong>${L('Gems kommen aus importierten Build-Dateien.', 'Gems come from imported build files.')}</div>`;
  const gem = (g, sup) => { const [n, art, kind] = gemInfo(g.id); return `<div class="bp-gem ${sup ? 'sup' : ''} k-${kind}">${art ? `<img src="${artUrl(art)}" alt="" loading="lazy" onerror="this.remove()">` : ''}
      <div><b>${esc(n)}</b>${g.lv?.length ? ` <span class="ts-lv">${esc(lvShort(g.lv))}</span>` : ''}${g.text ? `<div class="muted small">${esc(g.text)}</div>` : ''}</div></div>`; };
  return `<div class="bp-gemlist">${p.skills.map((sk) => `<div class="bp-gemgroup">${gem(sk)}${(sk.supports || []).map((s) => gem(s, true)).join('')}</div>`).join('')}</div>`;
}

function treeTab(p) {
  if (!TREE.nodes) return `<p class="muted">${L('Lade Skill Tree …', 'Loading skill tree …')}</p>`;
  const { keystones, notables } = statSummary(p.nodes);
  return `<div class="bp-treeinfo">
    <button class="btn btn-primary" data-action="build-totree">${icon('tree')}${L('Im Skill Tree öffnen', 'Open in skill tree')}</button>
    ${p.lv ? `<p class="muted small">${L('Dieser Build hat Level-Angaben: im Skill Tree in der Seitenleiste den Level-Regler einschalten – dann siehst du „Als Nächstes“.', 'This build has level ranges: turn on the level slider in the skill tree sidebar to see “Next up”.')}</p>` : ''}
    ${keystones.length ? `<h3>Keystones</h3><div>${keystones.map((n) => `<div class="ts-key">${esc(n.n)}</div>`).join('')}</div>` : ''}
    ${notables.length ? `<h3>Notables (${notables.length})</h3><div class="ts-notables">${notables.map((n) => `<span>${esc(n.n)}</span>`).join('')}</div>` : ''}
    ${!p.nodes.length ? `<p class="muted">${L('Noch keine Knoten geskillt.', 'No nodes allocated yet.')}</p>` : ''}
  </div>`;
}

/* ------------------------------------------------------------ Seite */
let buildsEl = null;
function renderBuilds() {
  if (!buildsEl || view.type !== 'builds') return;
  const p = view.id && D.trees.find((t) => t.id === view.id);
  if (view.id && !p) { view = { type: 'builds' }; }
  const scroll = $('#content').scrollTop;
  buildsEl.innerHTML = p ? buildDetail(p) : buildList();
  $('#content').scrollTop = scroll;
  const q = $('#bp-q', buildsEl);
  q?.addEventListener('input', () => { BUILDS.filter = q.value; const pos = q.selectionStart; renderBuilds(); const n = $('#bp-q', buildsEl); n.focus(); n.setSelectionRange(pos, pos); });
  $('#bp-cls', buildsEl)?.addEventListener('change', (ev) => { BUILDS.cls = ev.target.value; renderBuilds(); });
  const notes = $('#bp-notes', buildsEl);
  notes?.addEventListener('change', () => { p.notes = notes.value; p.updated = now(); persist(); });
}

PAGES.builds = {
  async mount(el) {
    buildsEl = el;
    el.innerHTML = `<div class="empty"><span class="spinner"></span>${L('Lade …', 'Loading …')}</div>`;
    await Promise.all([TREE.data ? null : loadTree(), loadItems()]);
    if (view.type === 'builds') renderBuilds();
  },
  update: () => renderBuilds(),
  unmount: () => { buildsEl = null; },
};

const curBuild = () => D.trees.find((t) => t.id === view.id);
Object.assign(ACTIONS, {
  'build-open': (a, ev) => { if (ev.target.closest('.bp-fav')) return; BUILDS.tab = 'overview'; BUILDS.slot = null; setView({ type: 'builds', id: a.dataset.id }); },
  'build-tab': (a) => { BUILDS.tab = a.dataset.tab; renderBuilds(); },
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
  'build-totree': () => { TREE.planId = view.id; TREE.view = null; setView({ type: 'tree' }); },
  'build-new': async () => {
    if (!TREE.data) await loadTree();
    const c = TREE.data.classes[0];
    const p = { id: uid(), name: L(`Build ${D.trees.length + 1}`, `Build ${D.trees.length + 1}`), cls: c.idx, asc: c.asc[0]?.id || null, nodes: [], created: now(), updated: now() };
    D.trees.push(p); persist();
    BUILDS.tab = 'overview'; setView({ type: 'builds', id: p.id });
    ACTIONS['build-edit']();
  },
  'build-edit': () => {
    const p = curBuild();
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
  'build-delete': () => {
    const p = curBuild();
    undoable(L(`„${p.name}“ gelöscht`, `“${p.name}” deleted`), () => { D.trees = D.trees.filter((t) => t.id !== p.id); view = { type: 'builds' }; if (TREE.planId === p.id) TREE.planId = null; });
  },
});
