'use strict';
/* Build-Dateien (*.build) – offizielles Format des Build Planners im Spiel
   (pathofexile.com/developer/docs/game). Import aus Datei / Spielordner / Plan-Code,
   Export ins Spiel (BuildPlanner-Ordner), als Datei oder als Plan-Code. */

/** Markup aus additional_text entfernen: <m>{<red>{Text}} → Text */
function stripMarkup(text) {
  let s = String(text || ''), prev;
  do { prev = s; s = s.replace(/<[^<>{}]*>\{([^{}]*)\}/g, '$1'); } while (s !== prev);
  return s.trim();
}

/** level_interval: Zahl (= ab diesem Level) oder [von, bis] → [[von, bis]] */
function normIv(iv) {
  if (iv == null) return null;
  if (typeof iv === 'number') return [[iv, 100]];
  if (Array.isArray(iv) && iv.length) return [[+iv[0] || 0, iv[1] != null ? +iv[1] : 100]];
  return null;
}
const ivToFile = (ivs) => ivs?.length === 1 ? (ivs[0][1] >= 100 ? ivs[0][0] : ivs[0]) : undefined;

/* ------------------------------------------------------------ Build → Plan */
function buildToPlan(build, file = '') {
  if (!build || typeof build !== 'object' || !Array.isArray(build.passives || []) || typeof build.name !== 'string') {
    throw new Error(L('Das ist keine gültige Build-Datei.', 'That is not a valid build file.'));
  }
  const nodes = [], lv = {}, ws = {}, notes = {};
  let unknown = 0;
  for (const entry of build.passives || []) {
    const o = typeof entry === 'string' ? { id: entry } : entry || {};
    const id = TREE.sid.get(o.id);
    if (!id) { unknown++; continue; }
    if (!nodes.includes(id)) nodes.push(id);
    const iv = normIv(o.level_interval);
    if (iv) (lv[id] ||= []).push(...iv);
    if (o.weapon_set === 1 || o.weapon_set === 2) ws[id] = o.weapon_set;
    if (o.additional_text) notes[id] = stripMarkup(o.additional_text);
  }
  // Ein Knoten ohne Bereich gilt immer – dann keine Bereiche für ihn speichern
  for (const entry of build.passives || []) {
    const o = typeof entry === 'string' ? { id: entry } : entry || {};
    const id = TREE.sid.get(o.id);
    if (id && o.level_interval == null) delete lv[id];
  }
  // Klasse: über die Aszendenz, sonst über den Startknoten, an dem der Build hängt
  let cls = TREE.data.classes.find((c) => c.asc.some((a) => a.id === build.ascendancy));
  if (!cls) {
    const set = new Set(nodes);
    const start = [...TREE.nodes.values()].find((n) => n.k === 'start' && [...TREE.adj.get(n.id)].some((nb) => set.has(nb)));
    cls = TREE.data.classes.find((c) => start?.c?.includes(c.idx)) || TREE.data.classes[0];
  }
  const asc = cls.asc.find((a) => a.id === build.ascendancy)?.id || cls.asc[0]?.id || null;
  const skills = (build.skills || []).map((sk) => {
    const o = typeof sk === 'string' ? { id: sk } : sk || {};
    return {
      id: o.id, lv: normIv(o.level_interval), text: stripMarkup(o.additional_text),
      supports: (o.support_skills || []).map((su) => {
        const x = typeof su === 'string' ? { id: su } : su || {};
        return { id: x.id, lv: normIv(x.level_interval), text: stripMarkup(x.additional_text) };
      }),
    };
  });
  const gear = {};
  for (const sl of build.inventory_slots || []) {
    const key = slotKey(sl);
    if (!key || gear[key]) continue;
    const it = { name: sl.unique_name || '', base: '', rarity: sl.unique_name ? 'unique' : 'normal', mods: [], note: stripMarkup(sl.additional_text), iid: sl.inventory_id };
    if (sl.slot_x != null) it.sx = sl.slot_x;
    const iv = normIv(sl.level_interval);
    if (iv) it.lv = iv;
    if (it.name) Object.assign(it, findArt(it));
    gear[key] = it;
  }
  const plan = {
    id: uid(), name: build.name.trim() || file.replace(/\.build$/, '') || L('Importierter Build', 'Imported build'),
    cls: cls.idx, asc, nodes, created: now(), updated: now(),
    meta: { author: build.author || '', link: build.link || '', desc: stripMarkup(build.description), file, raw: build },
  };
  if (Object.keys(lv).length) plan.lv = lv;
  if (Object.keys(ws).length) plan.ws = ws;
  if (Object.keys(notes).length) plan.notes = notes;
  if (skills.length) plan.skills = skills;
  const extra = build.companion && typeof build.companion === 'object' ? build.companion : null;
  if (extra?.gear && typeof extra.gear === 'object') plan.gear = extra.gear;
  else if (Object.keys(gear).length) plan.gear = gear;
  if (typeof extra?.notes === 'string' && extra.notes) plan.notes = extra.notes;
  if (Array.isArray(extra?.tags) && extra.tags.length) plan.tags = extra.tags.map(String);
  if (extra?.atlas && typeof extra.atlas === 'object' && window.ATLAS) plan.atlasCode = extra.atlas;   // wird in addPlan zum Atlas-Plan
  if (plan.meta.raw) delete plan.meta.raw.companion;
  return { plan, unknown };
}

/* ------------------------------------------------------------ Plan → Build */
function planToBuild(p) {
  const raw = p.meta?.raw || {};
  const passives = p.nodes.map((id) => {
    const sid = TREE.nodes.get(id)?.sid;
    if (!sid) return null;
    const ivs = p.lv?.[id];
    // mehrere Bereiche für denselben Knoten → mehrere Einträge
    const list = ivs?.length ? ivs : [null];
    return list.map((iv) => {
      const o = { id: sid };
      if (iv) o.level_interval = iv[1] >= 100 ? iv[0] : iv;
      if (p.ws?.[id]) o.weapon_set = p.ws[id];
      if (p.notes?.[id]) o.additional_text = p.notes[id];
      return Object.keys(o).length === 1 ? sid : o;
    });
  }).flat().filter(Boolean);
  const build = { name: p.name, author: p.meta?.author || 'PoE2 Companion' };
  if (p.meta?.link) build.link = p.meta.link;
  if (raw.description || p.meta?.desc) build.description = raw.description || p.meta.desc;
  if (p.asc) build.ascendancy = p.asc;
  build.passives = passives;
  // Gems aus dem Plan (in der App bearbeitbar), Ausrüstung aus dem Plan oder unverändert aus der importierten Datei
  if (p.skills?.length) build.skills = p.skills.map((sk) => gemToFile(sk, (sk.supports || []).map((su) => gemToFile(su))));
  else if (raw.skills) build.skills = raw.skills;
  if (p.gear && Object.keys(p.gear).length) build.inventory_slots = gearToSlots(p.gear);
  else if (raw.inventory_slots) build.inventory_slots = raw.inventory_slots;
  return build;
}

/** Gem → Eintrag der Build-Datei (nur die ID, wenn sonst nichts dran ist) */
function gemToFile(g, supports) {
  const o = { id: g.id };
  const iv = ivToFile(g.lv);
  if (iv != null) o.level_interval = iv;
  if (g.text) o.additional_text = g.text;
  if (supports?.length) o.support_skills = supports;
  return Object.keys(o).length === 1 ? g.id : o;
}

const SLOT_IDS = { Weapon1: 'Weapon1', Offhand1: 'Offhand1', Weapon2: 'Weapon2', Offhand2: 'Offhand2', Helm: 'Helm', BodyArmour: 'BodyArmour',
  Gloves: 'Gloves', Boots: 'Boots', Amulet: 'Amulet', Ring: 'Ring', Ring2: 'Ring2', Belt: 'Belt', Flask1: 'Flask', Flask2: 'Flask', Charm1: 'Charm', Charm2: 'Charm', Charm3: 'Charm' };
const SLOT_X = { Flask1: 0, Flask2: 1, Charm1: 0, Charm2: 1, Charm3: 2 };
function gearToSlots(gear) {
  return Object.entries(gear).map(([key, it]) => {
    const o = { inventory_id: it.iid || SLOT_IDS[key] || key };
    const x = it.sx ?? SLOT_X[key];
    if (x != null) o.slot_x = x;
    if (it.lv?.length) o.level_interval = ivToFile(it.lv);
    if (it.rarity === 'unique' && it.name) o.unique_name = it.name;
    const text = [it.rarity !== 'unique' ? [it.name, it.base].filter(Boolean).join(' – ') : '', it.note, ...(it.mods || []).filter((m) => m.k !== 'flavour').map((m) => m.t)].filter(Boolean).join(String.fromCharCode(10));
    if (text) o.additional_text = text;
    return o;
  });
}

const buildFileName = (p) => `Companion - ${p.name.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'Build'}.build`;

/* ------------------------------------------------------------ Plan-Code (zum Teilen) */
async function deflate(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}
const toB64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** POE2C2: komprimierte Build-Datei – enthält auch Level-Bereiche, Gems und Ausrüstung */
async function planCode(p) {
  // Code für den Companion: zusätzlich die komplette Ausrüstung, Notizen und Stichworte (die Datei fürs Spiel bleibt im offiziellen Format)
  const atlas = p.atlas && D.atlas?.find((a) => a.id === p.atlas);
  const extra = { gear: p.gear, notes: p.notes, tags: p.tags, atlas: atlas && window.ATLAS ? ATLAS.toCode(atlas) : undefined };
  return 'POE2C2:' + toB64(await deflate(JSON.stringify({ ...planToBuild(p), companion: extra })));
}
async function parsePlanCode(code) {
  code = code.trim();
  if (code.startsWith('POE2C2:')) return buildToPlan(JSON.parse(await inflate(fromB64(code.slice(7)))));
  if (code.startsWith('POE2C1:')) {   // alter Code (nur Knoten)
    const j = JSON.parse(decodeURIComponent(escape(atob(code.slice(7).replace(/-/g, '+').replace(/_/g, '/')))));
    const nodes = (j.p || []).map(String).filter((id) => TREE.nodes.has(id));
    return { plan: { id: uid(), name: j.n || L('Importierter Plan', 'Imported plan'), cls: j.c, asc: j.a, nodes, updated: now() }, unknown: (j.p || []).length - nodes.length };
  }
  if (code.startsWith('{')) return buildToPlan(JSON.parse(code));   // Inhalt einer .build-Datei
  throw new Error();
}

/* ------------------------------------------------------------ Übernehmen */
function addPlan({ plan, unknown }) {
  // gleicher Dateiname aus dem Spielordner → bestehenden Plan aktualisieren statt doppelt anlegen
  const old = plan.meta?.file && D.trees.find((t) => t.meta?.file === plan.meta.file);
  if (plan.atlasCode) { const a = ATLAS.fromCode(plan.atlasCode); (D.atlas ||= []).push(a); plan.atlas = a.id; }
  else if (old?.atlas) plan.atlas = old.atlas;
  delete plan.atlasCode;
  if (TREE.adj) plan.nodes = connectOrder(plan);   // ältere Codes: Weg rückwärts gespeichert
  if (old) { plan.id = old.id; D.trees[D.trees.indexOf(old)] = plan; } else D.trees.push(plan);
  TREE.planId = plan.id;
  TREE.level = plan.lv ? 1 : null; TREE.follow = false;
  persist(); closeModal();
  if (view.type === 'tree' && canvas) { fitView(); runSearch(); refreshTreeUI(); }
  else { BUILDS.tab = 'overview'; setView({ type: 'builds', id: plan.id }); }
  toast(L(`„${plan.name}“ ${old ? 'aktualisiert' : 'importiert'}: ${plan.nodes.length} Knoten${plan.skills ? `, ${plan.skills.length} Gems` : ''}.`,
    `“${plan.name}” ${old ? 'updated' : 'imported'}: ${plan.nodes.length} nodes${plan.skills ? `, ${plan.skills.length} gems` : ''}.`)
    + (unknown ? L(` ${unknown} Knoten passen nicht zum aktuellen Baum (anderer Spielstand?).`, ` ${unknown} nodes don’t match the current tree (different game version?).`) : ''), { ms: 9000 });
}

async function importFile(file) {
  await loadItems();
  try {
    const text = await file.text();
    addPlan(buildToPlan(JSON.parse(text), file.name));
  } catch (err) {
    toast(err.message && !/JSON/.test(err.message) ? err.message : L('Die Datei konnte nicht gelesen werden – ist es eine .build-Datei?', 'Could not read the file – is it a .build file?'));
  }
}

async function importFromGame(name) {
  await loadItems();
  try {
    const r = await fetch('/api/builds/file?name=' + encodeURIComponent(name));
    if (!r.ok) throw new Error((await r.json()).error);
    addPlan(buildToPlan(await r.json(), name));
  } catch (err) { toast(err.message || L('Import fehlgeschlagen', 'Import failed')); }
}

/* ------------------------------------------------------------ Dialoge */
async function openImport() {
  const m = openModal(`${modalHead(L('Build importieren', 'Import build'))}
    <div class="modal-body">
      <div class="field"><span>${L('Build-Datei (.build)', 'Build file (.build)')}</span>
        <button type="button" class="drop-zone" id="bi-pick">${icon('upload')}
          <span><b>${L('Datei auswählen', 'Choose file')}</b><small>${L('oder hierher ziehen – z. B. „Download Build File“ von Mobalytics oder poe.ninja', 'or drop it here – e.g. “Download Build File” from Mobalytics or poe.ninja')}</small></span></button>
        <input type="file" id="bi-file" accept=".build,.json,application/json" hidden></div>
      <div class="field"><span>${L('Aus dem Spielordner', 'From the game folder')}</span><div id="bi-game" class="bi-list muted small">${L('Suche …', 'Searching …')}</div></div>
      <label class="field"><span>${L('Plan-Code oder Inhalt einer Build-Datei', 'Plan code or build file content')}</span>
        <textarea id="bi-code" placeholder="POE2C2:…" spellcheck="false"></textarea></label>
    </div>
    <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
      <button class="btn btn-primary" id="bi-ok">${L('Code importieren', 'Import code')}</button></div>`);
  const input = $('#bi-file', m);
  $('#bi-pick', m).onclick = () => input.click();
  input.onchange = () => input.files[0] && importFile(input.files[0]);
  const zone = $('#bi-pick', m);
  zone.addEventListener('dragover', (ev) => { ev.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', (ev) => { ev.preventDefault(); ev.stopPropagation(); zone.classList.remove('over'); if (ev.dataTransfer.files[0]) importFile(ev.dataTransfer.files[0]); });
  $('#bi-ok', m).onclick = async () => {
    await loadItems();
    try { addPlan(await parsePlanCode($('#bi-code', m).value)); }
    catch (err) { toast(err.message || L('Das ist kein gültiger Plan-Code.', 'That is not a valid plan code.')); }
  };
  try {
    const j = await (await fetch('/api/builds')).json();
    const box = $('#bi-game', m);
    if (!box) return;
    box.innerHTML = !j.game
      ? L('PoE2 ist auf diesem Rechner nicht installiert (kein Ordner „My Games\\Path of Exile 2“).', 'PoE2 is not installed on this computer (no “My Games\\Path of Exile 2” folder).')
      : !j.files.length ? L(`Keine Build-Dateien in <code>${esc(j.dir)}</code>.`, `No build files in <code>${esc(j.dir)}</code>.`)
        : j.files.map((f) => `<button type="button" class="bi-file" data-name="${esc(f.name)}">${icon('tree')}<span>${esc(f.name.replace(/\.build$/, ''))}</span>
            <small>${new Date(f.mtime * 1000).toLocaleDateString(LOCALE())}</small></button>`).join('');
    box.classList.toggle('muted', !j.files.length);
    box.onclick = (ev) => { const b = ev.target.closest('.bi-file'); if (b) importFromGame(b.dataset.name); };
  } catch { /* Server-Fehler: Liste bleibt leer */ }
}

async function openExport() {
  const p = view.type === 'builds' && view.id ? D.trees.find((t) => t.id === view.id) : currentPlan();
  let game = null;
  try { game = await (await fetch('/api/builds')).json(); } catch { /* egal */ }
  const name = buildFileName(p);
  const m = openModal(`${modalHead(L('Build exportieren', 'Export build'))}
    <div class="modal-body">
      <div class="export-opt">
        <div><b>${L('Ins Spiel', 'To the game')}</b><p class="muted small">${game?.game
          ? L(`Speichert <code>${esc(name)}</code> im BuildPlanner-Ordner. Im Spiel zeigt der Build Planner dann deinen Plan an (Passivbaum, Gems, Ausrüstung).`, `Saves <code>${esc(name)}</code> to the BuildPlanner folder. The in-game Build Planner then shows your plan (passive tree, gems, equipment).`)
          : L('PoE2 ist auf diesem Rechner nicht installiert. Am Rechner mit PoE2 geht das direkt – oder lade die Datei herunter.', 'PoE2 is not installed on this computer. On the computer with PoE2 this works directly – or download the file.')}</p></div>
        <button class="btn btn-primary" id="be-game" ${game?.game ? '' : 'disabled'}>${icon('upload')}${L('Ins Spiel', 'To game')}</button></div>
      <div class="export-opt">
        <div><b>${L('Als Datei', 'As a file')}</b><p class="muted small">${L('Lädt die .build-Datei herunter – zum Weitergeben oder für die Website von PoE2.', 'Downloads the .build file – to share it or upload it on the PoE2 website.')}</p></div>
        <button class="btn" id="be-file">${icon('download')}${L('Herunterladen', 'Download')}</button></div>
      <div class="export-opt">
        <div><b>${L('Als Plan-Code', 'As plan code')}</b><p class="muted small">${L('Kopiert einen Code, den deine Freunde im Companion über „Importieren“ einfügen.', 'Copies a code your friends can paste in the companion via “Import”.')}</p></div>
        <button class="btn" id="be-code">${icon('copy')}${L('Code kopieren', 'Copy code')}</button></div>
      ${p.nodes.length && !p.lv ? `<p class="muted small">${L('Tipp: Die Reihenfolge, in der du die Knoten geklickt hast, ist die Reihenfolge im Plan.', 'Tip: the order in which you clicked the nodes is the order of the plan.')}</p>` : ''}
    </div>
    <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Schließen', 'Close')}</button></div>`, { small: true });
  $('#be-game', m).onclick = async () => {
    const r = await fetch('/api/builds/file?name=' + encodeURIComponent(name), {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(planToBuild(p)),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { toast(j.error || L('Speichern fehlgeschlagen', 'Saving failed')); return; }
    closeModal();
    toast(L(`Im Spiel gespeichert: ${name}. Öffne im Spiel den Build Planner.`, `Saved to the game: ${name}. Open the Build Planner in game.`), { ms: 9000 });
  };
  $('#be-file', m).onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(planToBuild(p), null, 2)], { type: 'application/json' }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  $('#be-code', m).onclick = async () => {
    const code = await planCode(p);
    navigator.clipboard.writeText(code).then(() => toast(L('Plan-Code kopiert – schick ihn deinen Freunden.', 'Plan code copied – send it to your friends.')), () => toast(code));
  };
}

Object.assign(ACTIONS, { 'tree-import': openImport, 'tree-export': openExport });

// .build-Datei irgendwo auf die Skill-Tree-Seite ziehen → importieren
window.addEventListener('drop', (ev) => {
  const f = [...(ev.dataTransfer?.files || [])].find((x) => /\.build$/i.test(x.name));
  if (!f || !['tree', 'builds'].includes(view.type) || !TREE.data) return;
  ev.preventDefault();
  importFile(f);
});
