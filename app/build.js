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

/** Ab welchem Charakter-Level lässt sich ein Gem der Stufe n benutzen? (Index = Gem-Stufe) */
const GEM_REQ = [0, 1, 3, 6, 10, 14, 18, 22, 26, 31, 36, 41, 46, 52, 58, 64, 66, 72, 78, 84, 90];
/** Mobalytics schreibt an jedes Item/Gem „ab Level <Anforderung>“. Das ist keine Planung → weglassen, echte Bereiche bleiben. */
function planIv(iv, req) {
  const ivs = normIv(iv);
  return ivs && ivs[0][1] >= 100 && ivs[0][0] <= (req || 1) ? null : ivs;
}
const gemReq = (id) => GEM_REQ[parseInt(String(ITEMDB?.gems?.[id]?.[11]?.p?.find((x) => x[0] === 'level')?.[1] || '').replace(/\D*/, ''), 10) || 0] || 1;

/** additional_text eines Items. Mobalytics: erste Zeile Grundtyp, darunter nummerierte Mods („1. +20 to maximum Life“) → Item; sonst null (= Notiz) */
function parseSlotText(text, unique) {
  const lines = stripMarkup(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean), num = /^\d+\.\s+/;
  const mods = lines.filter((l) => num.test(l)).map((l) => ({ t: l.replace(num, ''), k: 'mod' }));
  const rest = lines.filter((l) => !num.test(l));
  const first = rest[0] || '', known = ITEMDB?.bases?.find((b) => b[0].toLowerCase() === first.toLowerCase());
  if (!mods.length && !known) return null;
  if (first && (known || !unique)) rest.shift();
  return { base: known ? known[0] : unique ? '' : first, mods, rarity: unique ? 'unique' : mods.length > 2 ? 'rare' : mods.length ? 'magic' : 'normal', note: rest.join('\n'), req: known?.[6] };
}

/** Vor 15.12.2026 importierte Build-Dateien nachbessern (Items standen nur als Notiz da, Waffenset-Punkte falsch zugeordnet) */
const IMPORT_REV = 2;
function upgradeImport(p) {
  if (!p?.meta?.raw || p.meta.rev >= IMPORT_REV || !ITEMDB || !TREE.sid || planLine(p) !== TREE.line) return false;
  p.meta.rev = IMPORT_REV;
  if (!p.meta.raw.passives) return true;
  let fresh;
  try { fresh = buildToPlan(p.meta.raw, p.meta.file || '').plan; } catch { return true; }
  if (fresh.ws) { p.ws = Object.fromEntries(Object.entries(fresh.ws).filter(([id]) => p.nodes.includes(id))); p.nodes = connectOrder(p); }
  for (const [k, it] of Object.entries(fresh.gear || {})) {   // selbst eingetragene Items bleiben
    const old = p.gear?.[k];
    if (!old || (!old.name && !old.base && !old.mods?.length) || (!old.art && old.name === it.name)) (p.gear ||= {})[k] = it;
  }
  const clean = (g) => { if (g.lv && !planIv(g.lv[0], gemReq(g.id))) delete g.lv; };
  for (const sk of p.skills || []) { clean(sk); (sk.supports || []).forEach(clean); }
  return true;
}

/* ------------------------------------------------------------ Build → Plan */
function buildToPlan(build, file = '') {
  if (!build || typeof build !== 'object' || !Array.isArray(build.passives || []) || typeof build.name !== 'string') {
    throw new Error(L('Das ist keine gültige Build-Datei.', 'That is not a valid build file.'));
  }
  const nodes = [], lv = {}, ws = {}, sets = {}, notes = {};
  let unknown = 0;
  for (const entry of build.passives || []) {
    const o = typeof entry === 'string' ? { id: entry } : entry || {};
    const id = TREE.sid.get(o.id);
    if (!id) { unknown++; continue; }
    if (!nodes.includes(id)) nodes.push(id);
    const iv = normIv(o.level_interval);
    if (iv) (lv[id] ||= []).push(...iv);
    (sets[id] ||= []).push(o.weapon_set === 1 || o.weapon_set === 2 ? o.weapon_set : 0);
    if (o.additional_text) notes[id] = stripMarkup(o.additional_text);
  }
  // Waffenset: Mobalytics führt Knoten mehrfach auf (am Ende alle Attribut-Knoten nochmal ohne Set) → der erste Eintrag gilt;
  // in beiden Sets = kostet dasselbe wie ein normaler Punkt
  for (const [id, list] of Object.entries(sets)) if (list[0] && !list.some((x) => x && x !== list[0])) ws[id] = list[0];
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
  const asc = (build.ascendancy && (cls.asc.find((a) => a.id === build.ascendancy) || cls.asc[0])?.id) || null;   // null = noch keine Aszendenz
  const skills = (build.skills || []).map((sk) => {
    const o = typeof sk === 'string' ? { id: sk } : sk || {};
    return {
      id: o.id, lv: planIv(o.level_interval, gemReq(o.id)), text: stripMarkup(o.additional_text),
      supports: (o.support_skills || []).map((su) => {
        const x = typeof su === 'string' ? { id: su } : su || {};
        return { id: x.id, lv: planIv(x.level_interval, gemReq(x.id)), text: stripMarkup(x.additional_text) };
      }),
    };
  });
  const gear = {};
  for (const sl of build.inventory_slots || []) {
    const key = slotKey(sl);
    if (!key || gear[key]) continue;
    const t = parseSlotText(sl.additional_text, !!sl.unique_name);
    const it = { name: sl.unique_name || '', base: t?.base || '', rarity: sl.unique_name ? 'unique' : t?.rarity || 'normal', mods: t?.mods || [], note: t ? t.note : stripMarkup(sl.additional_text), iid: sl.inventory_id };
    if (sl.slot_x != null) it.sx = sl.slot_x;
    const iv = planIv(sl.level_interval, t?.req);
    if (iv) it.lv = iv;
    if (it.name || it.base) Object.assign(it, findArt(it));
    gear[key] = it;
  }
  const plan = {
    id: uid(), name: build.name.trim() || file.replace(/\.build$/, '') || L('Importierter Build', 'Imported build'),
    cls: cls.idx, asc, nodes, created: now(), updated: now(),
    meta: { author: build.author || '', link: build.link || '', desc: stripMarkup(build.description), file, raw: build, rev: IMPORT_REV },
  };
  if (Object.keys(lv).length) plan.lv = lv;
  if (Object.keys(ws).length) plan.ws = ws;
  if (Object.keys(notes).length) plan.notes = notes;
  if (skills.length) plan.skills = skills;
  const extra = build.companion && typeof build.companion === 'object' ? build.companion : null;
  if (extra?.gear && typeof extra.gear === 'object') plan.gear = extra.gear;
  else if (Object.keys(gear).length) plan.gear = gear;
  if (typeof extra?.notes === 'string' && extra.notes) plan.notes = extra.notes;
  for (const k of ['gearNotes', 'gemNotes']) if (typeof extra?.[k] === 'string' && extra[k]) plan[k] = extra[k];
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
  const build = { name: fullName(p), author: p.meta?.author || 'PoE2 Companion' };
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

/** Name mit Variante wie bei Mobalytics („lvl 90 Cluster traps - Fubgun Shadow“), damit der Build Planner die Varianten unterscheidet */
const fullName = (p) => (p.vg && p.vn ? `${p.vn} - ${p.name}` : p.name);
const buildFileName = (p) => `Companion - ${fullName(p).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'Build'}.build`;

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
  await ensureLine(planLine(p));   // Spiel-Namen der Knoten kommen aus dem Baum des Builds
  // Code für den Companion: zusätzlich die komplette Ausrüstung, Notizen und Stichworte (die Datei fürs Spiel bleibt im offiziellen Format)
  const atlas = p.atlas && D.atlas?.find((a) => a.id === p.atlas);
  const extra = { tv: planLine(p), gear: p.gear, notes: p.notes, gearNotes: p.gearNotes, gemNotes: p.gemNotes, tags: p.tags, atlas: atlas && window.ATLAS ? ATLAS.toCode(atlas) : undefined };
  return 'POE2C2:' + toB64(await deflate(JSON.stringify({ ...planToBuild(p), companion: extra })));
}
/** Baum für einen Import aktiv machen: gewünschte Linie (Liga des Builds), sonst die neueste. Gibt die Linie zurück. */
async function useImportLine(line) {
  if (!(line && (!TREE.versions?.length || TREE.versions.some((v) => v.line === line)) && await ensureLine(line))) await ensureLine(null);
  return TREE.line;
}
/** Inhalt einer .build-Datei bzw. eines POE2C2-Codes → Plan (im Baum, mit dem er erstellt wurde) */
async function fileToPlan(j, file = '') {
  const tv = await useImportLine(j?.companion?.tv);   // .build-Dateien aus dem Spiel/Mobalytics: kein tv → neuester Baum
  const res = buildToPlan(j, file);
  res.plan.tv = tv;
  return res;
}
async function parsePlanCode(code) {
  code = code.trim();
  if (code.startsWith('POE2C2:')) return fileToPlan(JSON.parse(await inflate(fromB64(code.slice(7)))));
  if (code.startsWith('POE2C1:')) {   // alter Code (nur Knoten)
    await useImportLine(LEGACY_LINE);
    const j = JSON.parse(decodeURIComponent(escape(atob(code.slice(7).replace(/-/g, '+').replace(/_/g, '/')))));
    const nodes = (j.p || []).map(String).filter((id) => TREE.nodes.has(id));
    return { plan: { id: uid(), name: j.n || L('Importierter Plan', 'Imported plan'), tv: TREE.line, cls: j.c, asc: j.a, nodes, updated: now() }, unknown: (j.p || []).length - nodes.length };
  }
  if (code.startsWith('{')) return fileToPlan(JSON.parse(code));   // Inhalt einer .build-Datei
  if (/^(www\.)?(poe\.ninja|pobb\.in|pastebin\.com)\//i.test(code)) code = 'https://' + code;   // ohne https:// kopiert
  if (/^(https?:\/\/|pob2:)/i.test(code)) {   // pobb.in / pastebin / poe.ninja → Server holt den PoB-Code
    code = ninjaLink(code);
    if (/^https?:\/\/(www\.)?poe\.ninja\/poe2\/(profile|builds)\//i.test(code) && !ninjaChar(code)) {
      throw new Error(L('In diesem poe.ninja-Link steckt kein Charakter. Öffne dort erst den Charakter und kopiere dann den Link der Seite.',
        'This poe.ninja link has no character in it. Open the character there first, then copy the link of that page.'));
    }
    const res = await parsePoB(await fetchPoB(code));
    const ch = ninjaChar(code);
    if (ch) {   // poe.ninja-Charakter: Quelle merken → „Aktualisieren“ (poe.ninja holt den Charakter regelmäßig neu)
      res.plan.name = `${ch} · ${res.plan.name.replace(/ \(PoB\)$/, '')}`;
      res.plan.meta = { ...(res.plan.meta || {}), src: { url: code.replace(/#.*$/, ''), at: now(), lv: +(res.plan.name.match(/Lv (\d+)/)?.[1] || 0) } };
    }
    return res;
  }
  if (/^[A-Za-z0-9_\-+/=\s]{40,}$/.test(code)) return parsePoB(code);   // Path-of-Building-Code
  throw new Error();
}

/* ------------------------------------------------------------ Path of Building (PoE2)
   Code = base64url(zlib(XML)). XML <PathOfBuilding2>: <Build level className ascendClassName>,
   <Tree activeSpec><Spec ascendancyInternalId nodes="1,2,…"><WeaponSet1 nodes>…</Spec></Tree>,
   <Skills activeSkillSet><SkillSet id><Skill label enabled><Gem gemId level/></Skill></SkillSet></Skills>,
   <Items activeItemSet><Item id>Rohtext</Item><ItemSet id><Slot name itemId/></ItemSet></Items>, <Notes>. */
const POB_SLOTS = { 'Weapon 1': 'Weapon1', 'Weapon 2': 'Offhand1', 'Weapon 1 Swap': 'Weapon2', 'Weapon 2 Swap': 'Offhand2', Helmet: 'Helm',
  'Body Armour': 'BodyArmour', Gloves: 'Gloves', Boots: 'Boots', Amulet: 'Amulet', 'Ring 1': 'Ring', 'Ring 2': 'Ring2', Belt: 'Belt',
  'Flask 1': 'Flask1', 'Flask 2': 'Flask2', 'Charm 1': 'Charm1', 'Charm 2': 'Charm2', 'Charm 3': 'Charm3' };

async function fetchPoB(url) {
  const r = await fetch('api/pob?url=' + encodeURIComponent(url));
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = j.error || '';   // PC-Server meldet auf Englisch, der Proxy der Handy-Version auf Deutsch
    throw new Error(/doesn.t know|kennt diesen/.test(e) ? L('poe.ninja kennt diesen Charakter nicht (mehr).', 'poe.ninja doesn’t know this character (any more).')
      : /only links|nur links/i.test(e) ? L('Nur Links von pobb.in, pastebin.com oder poe.ninja.', 'Only links from pobb.in, pastebin.com or poe.ninja.') : e || L('Laden fehlgeschlagen', 'Download failed'));
  }
  return j.code;
}
/** poe.ninja-Profilseite (poe2/profile/<account>/<liga>/character/<name>, seit 1.0) → Charakterseite (poe2/builds/<liga>/character/<account>/<name>).
 *  Auch aus anderen Seitensprachen (poe.ninja/de/poe2/…) und vom PoB-Knopf der Profilseite (pob2://poeninja/profile/code/<account>/<liga>/<name>).
 *  So versteht auch die Handy-Version (Supabase-Proxy) den Link, und gespeicherte Quellen haben eine Form. Andere Links bleiben. */
function ninjaLink(url) {
  url = String(url).trim().replace(/^(https?:\/\/(?:www\.)?poe\.ninja)\/[a-z]{2}(?:-[a-z]{2,4})?\/(?=poe2\/)/i, '$1/');
  const m = url.match(/^https?:\/\/(?:www\.)?poe\.ninja\/poe2\/profile\/([^/?#]+)\/([^/?#]+)\/character\/([^/?#]+)/i)
    || url.match(/^pob2:\/*poeninja\/+profile\/code\/([^/?#]+)\/([^/?#]+)\/([^/?#]+)/i);
  return m ? `https://poe.ninja/poe2/builds/${m[2]}/character/${m[1]}/${m[3]}` : url;
}
/** Seite des Charakters zum Öffnen im Browser: immer die Profilseite (Live-Stand). Die Charakterseite unter /builds/ zeigt nur den letzten
 *  Ladder-Schnappschuss und meldet „Not Found“, sobald der Charakter dort nicht (mehr) drin ist. Gespeichert bleibt die /builds/-Form. */
function ninjaPage(url) {
  const m = String(url || '').match(/^https?:\/\/(?:www\.)?poe\.ninja\/poe2\/builds\/([^/?#]+)\/character\/([^/?#]+)\/([^/?#]+)/i);
  return m ? `https://poe.ninja/poe2/profile/${m[2]}/${m[1]}/character/${m[3]}` : webLink(url) || 'https://poe.ninja/poe2/builds';
}
/** Path of Building (PoE2) mit dem poe.ninja-Charakter eines Builds öffnen – nur PC (Server startet pob2://poeninja/…) */
async function openInPoB(p) {
  const r = await fetch('api/pob/open', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: p.meta.src.url }) }).catch(() => null);
  const j = r ? await r.json().catch(() => ({})) : {};
  if (r?.ok) toast(L('Path of Building wird geöffnet …', 'Opening Path of Building …'));
  else toast(/not installed/.test(j.error || '') ? L('Path of Building (PoE 2) ist auf diesem PC nicht installiert.', 'Path of Building (PoE 2) is not installed on this PC.')
    : (j.error || L('Path of Building ließ sich nicht öffnen.', 'Could not open Path of Building.')));
}
/** Charaktername aus einem poe.ninja-Link (Charakterseite oder pob2://poeninja/…), sonst '' */
function ninjaChar(url) {
  const m = String(url).match(/poe\.ninja\/poe2\/builds\/[^/]+\/character\/[^/]+\/([^/?#]+)/i) || String(url).match(/^pob2:\/*poeninja\/.*[?&]name=([^&#]+)/i);
  try { return m ? decodeURIComponent(m[1]) : ''; } catch { return m[1]; }
}

/** Namen, den der Import vergeben hat („Charakter · Aszendenz · Lv n“), an Aszendenz und Level des Builds anpassen, z. B. nach einem Wechsel
 *  der Aszendenz. Selbst vergebene Namen bleiben. Gibt zurück, ob sich etwas geändert hat (auch ohne Abruf: renderBuilds()). */
function syncAutoName(p) {
  const src = p.meta?.src, ch = src?.url && ninjaChar(src.url), data = TREE.lines?.[planLine(p)]?.data;
  if (!ch || !data || !p.name.startsWith(`${ch} · `)) return false;
  const m = p.name.slice(ch.length + 3).match(/^(.+?)(?: · Lv \d+)?$/);
  const cls = data.classes.find((c) => c.idx === p.cls);
  if (!m || !cls || !data.classes.some((c) => c.name === m[1] || c.asc.some((a) => a.name === m[1]))) return false;
  const name = `${ch} · ${cls.asc.find((a) => a.id === p.asc)?.name || cls.name}${src.lv ? ` · Lv ${src.lv}` : ''}`;
  if (name === p.name) return false;
  p.name = name;
  return true;
}
/** Build von seiner Quelle (poe.ninja) neu laden: Baum, Aszendenz, Waffensets, Gems, Ausrüstung, Werte. Selbst vergebener Name, Notizen, Stichworte, Atlas bleiben.
 *  Gibt zurück, ob sich etwas geändert hat. */
async function refreshBuild(p) {
  const src = p.meta?.src;
  if (!src?.url || !TREE.nodes) return false;
  const { plan } = await parsePoB(await fetchPoB(src.url));
  const sig = (x) => JSON.stringify([planLine(x), x.cls, x.asc, [...x.nodes].sort(), x.ws || {}, x.skills || [], x.gear || {}]);
  const changed = sig(plan) !== sig(p);
  const lv = +(plan.name.match(/Lv (\d+)/)?.[1] || 0);
  if (changed) {
    Object.assign(p, { tv: plan.tv, cls: plan.cls, asc: plan.asc, nodes: plan.nodes, skills: plan.skills || [], gear: plan.gear || {} });
    if (plan.ws) p.ws = plan.ws; else delete p.ws;
    delete p.lv;
    p.updated = now();
  }
  if (src.lv && lv && src.lv !== lv && p.name.includes(`Lv ${src.lv}`)) p.name = p.name.replace(`Lv ${src.lv}`, `Lv ${lv}`);
  const vals = (s) => JSON.stringify(s ? { ...s, at: 0 } : null), newStats = vals(plan.stats) !== vals(p.stats);
  if (plan.stats) p.stats = plan.stats; else delete p.stats;
  p.meta.src = { ...src, at: now(), lv: lv || src.lv };
  const renamed = syncAutoName(p);
  persist();
  return changed || newStats || renamed;
}

async function parsePoB(code) {
  let xml;
  try {
    const bytes = fromB64(code.replace(/\s+/g, '').replace(/=+$/, ''));
    xml = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).text();
  } catch { throw new Error(L('Das ist kein gültiger Path-of-Building-Code.', 'That is not a valid Path of Building code.')); }
  const doc = new DOMParser().parseFromString(xml, 'text/xml');
  const root = doc.documentElement;
  if (!root || root.nodeName === 'parsererror' || doc.querySelector('parsererror')) throw new Error(L('Der PoB-Code ließ sich nicht lesen.', 'Could not read the PoB code.'));
  if (root.nodeName === 'PathOfBuilding') throw new Error(L('Das ist ein Code aus Path of Building für PoE 1, nicht für PoE 2.', 'That is a Path of Building code for PoE 1, not PoE 2.'));
  const kids = (el, name) => el ? [...el.children].filter((c) => c.nodeName === name) : [];
  const pick = (list, idx) => list[Math.max(0, (+idx || 1) - 1)] || list[0];
  const build = kids(root, 'Build')[0];

  // Baum: aktive Spec – im Baum der Liga, aus der der Build stammt (PoB: treeVersion="0_5" → Linie 0.5)
  const treeEl = kids(root, 'Tree')[0], spec = pick(kids(treeEl, 'Spec'), treeEl?.getAttribute('activeSpec'));
  const tv = await useImportLine((spec?.getAttribute('treeVersion') || '').replace('_', '.'));
  const raw = (spec?.getAttribute('nodes') || '').split(',').map((x) => x.trim()).filter(Boolean);
  const nodes = raw.filter((id) => TREE.nodes.has(id) && !['start', 'ascStart'].includes(TREE.nodes.get(id).k));   // Startknoten zählen nicht
  const ws = {};
  for (const k of [1, 2]) for (const id of (kids(spec, 'WeaponSet' + k)[0]?.getAttribute('nodes') || '').split(',')) if (TREE.nodes.has(id.trim())) ws[id.trim()] = k;
  const ascId = spec?.getAttribute('ascendancyInternalId') || '';
  const ascName = build?.getAttribute('ascendClassName') || '', clsName = build?.getAttribute('className') || '';
  let cls = TREE.data.classes.find((c) => c.asc.some((a) => a.id === ascId || a.name === ascName))
    || TREE.data.classes.find((c) => c.name.toLowerCase() === clsName.toLowerCase());
  if (!cls) {   // über den Startknoten, an dem der Baum hängt
    const set = new Set(nodes);
    const start = [...TREE.nodes.values()].find((n) => n.k === 'start' && [...TREE.adj.get(n.id)].some((nb) => set.has(nb)));
    cls = TREE.data.classes.find((c) => start?.c?.includes(c.idx)) || TREE.data.classes[0];
  }
  const asc = cls.asc.find((a) => a.id === ascId || a.name === ascName)?.id || null;   // null = Charakter hat noch keine Aszendenz

  // Gems: aktives Skill-Set, pro Gruppe der erste aktive Skill + Supports
  const skillsEl = kids(root, 'Skills')[0];
  const sets = kids(skillsEl, 'SkillSet');
  const groups = sets.length ? kids(pick(sets, skillsEl?.getAttribute('activeSkillSet')), 'Skill') : kids(skillsEl, 'Skill');
  const skills = [];
  for (const g of groups) {
    const gems = kids(g, 'Gem').map((x) => x.getAttribute('gemId')).filter((id) => id && ITEMDB?.gems?.[id]);
    const act = gems.filter((id) => gemData(id).kind !== 's'), sup = gems.filter((id) => gemData(id).kind === 's');
    if (!act.length) continue;
    // Von Items/Aszendenz/Waffe gewährte Skills nur, wenn Supports drin stecken (z. B. Shrapnel Trap, das eine Waffe auslöst:
    // die Supports stehen in der Gruppe „Default Attack“, der Skill daneben noch einmal ohne)
    if (g.getAttribute('source') && !sup.length) continue;
    const label = g.getAttribute('label') || '';
    act.forEach((id, k) => {
      const sups = k ? [] : sup.map((x) => ({ id: x }));
      const same = skills.find((x) => x.id === id);
      if (same && !sups.length) return;   // gleicher Skill nochmal ohne Supports (z. B. zweites Waffenset)
      if (same && !same.supports.length) { same.supports = sups; return; }
      skills.push({ id, ...(label && !k ? { text: label } : {}), supports: sups });
    });
  }

  // Ausrüstung: aktives Item-Set
  const itemsEl = kids(root, 'Items')[0];
  const items = new Map(kids(itemsEl, 'Item').map((it) => [it.getAttribute('id'), [...it.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join('')]));
  const iset = pick(kids(itemsEl, 'ItemSet'), itemsEl?.getAttribute('activeItemSet'));
  const gear = {};
  for (const sl of kids(iset, 'Slot')) {
    const key = POB_SLOTS[sl.getAttribute('name')], text = items.get(sl.getAttribute('itemId'));
    if (key && text && !gear[key]) { const it = parsePoBItem(text); if (it) gear[key] = it; }
  }

  const lvl = +build?.getAttribute('level') || 0;
  const plan = {
    id: uid(), name: `${cls.asc.find((a) => a.id === asc)?.name || cls.name}${lvl ? ` · Lv ${lvl}` : ''} (PoB)`, tv,
    cls: cls.idx, asc, nodes, created: now(), updated: now(),
  };
  if (Object.keys(ws).length) plan.ws = ws;
  // Build aus älterer Liga: fehlende Knoten auf dem Weg ergänzen; PoB kennt keine Skill-Reihenfolge → nächstgelegene Notables zuerst
  const repaired = repairPlan(plan);
  plan.nodes = levelOrder(plan);
  if (skills.length) plan.skills = skills;
  if (Object.keys(gear).length) plan.gear = gear;
  const notes = (kids(root, 'Notes')[0]?.textContent || '').replace(/\^x[0-9A-Fa-f]{6}|\^\d/g, '').trim();   // PoB-Farbcodes raus
  if (notes) plan.notes = notes;
  const stats = parsePoBStats(build, groups, kids);
  if (stats) plan.stats = stats;
  return { plan, unknown: raw.filter((id) => !TREE.nodes.has(id)).length, repaired };
}

/** Von Path of Building berechnete Werte (<PlayerStat>/<MinionStat>/<FullDPSSkill> im <Build>); Schaden gibt es nur für den Hauptskill.
 *  → {at, v: {<PoB-Name>: Zahl}, main?: Gem-ID, minion?: {…}, full?: [[Skill, DPS]]} */
const POB_STATS = ['Str', 'Dex', 'Int', 'EffectiveMovementSpeedMod', 'EnduranceChargesMax', 'FrenzyChargesMax', 'PowerChargesMax',
  'Life', 'EnergyShield', 'Ward', 'Mana', 'Spirit', 'Armour', 'PhysicalDamageReduction', 'Evasion', 'EvadeChance', 'DeflectChance', 'EffectiveBlockChance',
  'FireResist', 'ColdResist', 'LightningResist', 'ChaosResist', 'TotalEHP',
  'PhysicalMaximumHitTaken', 'FireMaximumHitTaken', 'ColdMaximumHitTaken', 'LightningMaximumHitTaken', 'ChaosMaximumHitTaken',
  'LifeRegenRecovery', 'ManaRegenRecovery', 'EnergyShieldRegenRecovery',
  'AverageDamage', 'TotalDPS', 'TotalDotDPS', 'FullDPS', 'Speed', 'CritChance', 'CritMultiplier', 'HitChance', 'AreaOfEffectRadiusMetres'];
function parsePoBStats(build, groups, kids) {
  const read = (tag, names) => {
    const out = {};
    for (const el of kids(build, tag)) {
      const k = el.getAttribute('stat'), v = parseFloat(el.getAttribute('value'));
      if (names.includes(k) && Number.isFinite(v)) out[k] = Math.round(v * 100) / 100;
    }
    return out;
  };
  const v = read('PlayerStat', POB_STATS);
  if (!v.Life) return null;   // Code ohne berechnete Werte
  const out = { at: now(), v };
  const g = groups[(+build.getAttribute('mainSocketGroup') || 1) - 1];
  const act = g ? kids(g, 'Gem').map((x) => x.getAttribute('gemId')).filter((id) => id && ITEMDB?.gems?.[id] && gemData(id).kind !== 's') : [];
  const main = act[(+g?.getAttribute('mainActiveSkill') || 1) - 1] || act[0];
  if (main) out.main = main;
  const minion = read('MinionStat', ['AverageDamage', 'TotalDPS', 'Life']);
  if (minion.TotalDPS) out.minion = minion;
  const full = kids(build, 'FullDPSSkill').map((el) => [el.getAttribute('stat') || '', Math.round(parseFloat(el.getAttribute('value')))]).filter((x) => x[0] && x[1] > 0);
  if (full.length) out.full = full;
  return out;
}

/** Item-Rohtext aus PoB: „Rarity: RARE“, Name, Grundtyp, „Schlüssel: Wert“-Zeilen, „Implicits: n“, dann Mods mit {…}-Präfixen */
function parsePoBItem(text) {
  const lines = String(text).replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  const ri = lines.findIndex((l) => /^Rarity:/i.test(l));
  if (ri < 0) return null;
  const rarity = RARITY[lines[ri].split(':')[1].trim().toLowerCase()] || 'normal';
  const two = rarity === 'rare' || rarity === 'unique';
  const name = lines[ri + 1] || '', base = two ? (lines[ri + 2] || '') : '';
  const rest = lines.slice(ri + (two ? 3 : 2));
  const ii = rest.findIndex((l) => /^Implicits:\s*\d+/i.test(l));
  const nImp = ii >= 0 ? +rest[ii].match(/\d+/)[0] : 0;
  const modLines = ii >= 0 ? rest.slice(ii + 1) : rest.filter((l) => !/^[A-Za-z][A-Za-z ]{1,30}:\s/.test(l));
  const mods = modLines.map((l, i) => {
    if (/^(Corrupted|Mirrored|Unidentified)$/i.test(l)) return { t: l, k: 'corrupt' };
    const tags = (l.match(/^(\{[^}]*\})+/) || [''])[0];
    const t = l.slice(tags.length).trim();
    // {rune}/{enchant} zuerst: PoB zählt Rune-Wirkungen und Verzauberungen zu den Implicits
    const k = /\{(rune|enchant)\}/i.test(tags) ? 'rune' : i < nImp ? 'implicit' : /\{crafted\}/i.test(tags) ? 'crafted' : /\{fractured\}/i.test(tags) ? 'fractured' : /\{desecrated\}/i.test(tags) ? 'desecrated' : 'mod';
    return t ? { t, k } : null;
  }).filter(Boolean);
  const it = { name: two ? name : (rarity === 'magic' ? name : ''), base: two ? base : name, rarity, mods };
  const runes = rest.slice(0, ii >= 0 ? ii : rest.length).filter((l) => /^Rune:\s*(?!None$)\S/i.test(l)).map((l) => l.replace(/^Rune:\s*/i, ''));   // „Rune: Greater Iron Rune“
  const sockets = (rest.find((l) => /^Sockets:/i.test(l)) || '').replace(/^Sockets:\s*/i, '').split(/\s+/).filter(Boolean).length;
  if (runes.length) it.runes = runes;
  if (rarity !== 'normal' || ii >= 0) it.q = +(rest.find((l) => /^Quality:\s*\+?\d+/i.test(l)) || '0').match(/\d+/)[0];   // Qualität und nötiges Level für die Item-Werte
  const req = rest.find((l) => /^LevelReq:\s*\d+/i.test(l));
  if (req) it.rq = +req.match(/\d+/)[0];
  const il = rest.find((l) => /^Item Level:\s*\d+/i.test(l));
  if (il) it.il = +il.match(/\d+/)[0];
  if (sockets) it.sockets = sockets;
  if (rarity === 'normal') it.name = '';
  Object.assign(it, findArt(it));
  return it;
}

/* ------------------------------------------------------------ Übernehmen */
let importFor = null;   // Build, für den ein Guide importiert wird (Reiter „Guide“), sonst null
let importReplace = null;   // Build, der durch den Import ersetzt wird („Neue Version einspielen“), sonst null
/** Gleiche Datei nochmal geladen? Name ohne „ (1)“ vom Browser; dazu muss der Build-Name passen – Mobalytics gibt allen Varianten eines Guides denselben Dateinamen */
const fileKey = (p) => (p.meta?.file ? `${p.meta.file.replace(/( ?\(\d+\))+(?=\.build$)/i, '')}|${p.meta.raw?.name || ''}` : null);
const rawName = (p) => String(p.meta?.raw?.name || '').trim();
/** Name, den der Import vergeben hat (fehlt bei älteren Importen = Name aus der Datei) – weicht p.name davon ab, hat der Nutzer umbenannt */
const autoName = (p) => p.meta?.auto ?? rawName(p);
/* Varianten (Mobalytics): ein Guide hat mehrere Stufen („lvl 65+ Concussive“, „lvl 90 Cluster traps“ …). „Download Build File“ liefert
   eine ZIP mit einer .build pro Variante, Name „<Variante> - <Guide, auf 40 Zeichen gekürzt>“, alle mit demselben Link.
   Jede Variante bleibt ein normaler Eintrag in D.trees: vg = Gruppe (der Mobalytics-Link), vn = Name der Variante, vi = Reihenfolge. */
const splitVariant = (name) => { const m = /^(.+?)\s+-\s+(.+)$/.exec(name || ''); return m ? { vn: m[1].trim(), gname: m[2].trim() } : null; };
function variantKey(plan) {
  const link = plan.meta?.link || '';
  if (plan.meta?.src || plan.meta?.raw?.companion || !/^https?:\/\/(www\.)?mobalytics\.gg\//i.test(link)) return null;
  const s = splitVariant(rawName(plan));
  return s && { link, ...s };
}
const fileBase = (p) => String(p.meta?.file || '').replace(/( ?\(\d+\))+(?=\.(build|json)$)/i, '').replace(/\.(build|json)$/i, '').trim();
/** Alle Varianten einer Gruppe richten: gleicher Name, Reihenfolge, Favorit/Stichworte/Einordnung; ältere Einzel-Importe mit demselben Link kommen dazu */
function groupVariants(vg, guide, from, batch, prev) {
  const mem = D.trees.filter((t) => (t.vg === vg || (!t.vg && t.meta?.link === vg && variantKey(t))) && isGuide(t) === guide);
  if (!mem.length) return;
  const known = mem.filter((t) => !batch.has(t.id));   // schon vorher da und nicht neu eingelesen
  const renamed = mem.find((t) => t.meta?.raw && t.name !== autoName(t));
  // Vorrang: selbst umbenannt > bisheriger Name der Gruppe > Name der ZIP/des Ordners > Dateiname > Name aus der Datei
  const name = renamed?.name || prev || known.find((t) => t.vg && t.meta?.auto)?.meta.auto || from
    || mem.map(fileBase).find((b) => b && !splitVariant(b)) || splitVariant(rawName(mem[0]))?.gname || mem[0].name;
  const base = known.find((t) => t.vg) || known[0];
  const order = (t) => (t.vi != null && !batch.has(t.id) ? [0, t.vi] : batch.has(t.id) ? [1, batch.get(t.id)] : [0, 999]);
  mem.sort((a, b) => order(a)[0] - order(b)[0] || order(a)[1] - order(b)[1]);
  mem.forEach((t, i) => {
    t.vg = vg; t.vi = i;
    t.vn ||= splitVariant(rawName(t))?.vn || t.name;
    if (t.name === autoName(t) || batch.has(t.id)) { t.name = name; t.meta = { ...(t.meta || {}), auto: name }; }
    if (base && base !== t && batch.has(t.id)) for (const k of ['fav', 'ord']) if (base[k] != null && t[k] == null) t[k] = base[k];
    if (base && base !== t && !t.tags?.length && base.tags?.length) t.tags = [...base.tags];
  });
}
/** Variante, die zum Level passt: höchste „lvl N“ ≤ Level, sonst die erste */
function variantForLevel(list, lvl) {
  const n = (t) => +(String(t.vn || '').match(/\bl(?:v|vl|evel)\.?\s*(\d+)/i)?.[1] || 0);
  return (lvl && list.filter((t) => n(t) && n(t) <= lvl).sort((a, b) => n(b) - n(a))[0]) || list[0];
}
/** Neue Fassung eines Builds: alles, was der Nutzer selbst eingetragen hat, bleibt */
function keepOwn(plan, old) {
  const raw = old.meta?.raw;
  for (const k of ['id', 'guide', 'isGuide', 'fav', 'ord', 'created', 'logChar', 'vi']) if (old[k] != null) plan[k] = old[k];
  if (raw ? old.name !== autoName(old) : !/\(PoB\)$/.test(old.name)) plan.name = old.name;   // selbst umbenannt
  if (old.vn && old.vg && old.vn !== splitVariant(raw?.name)?.vn) plan.vn = old.vn;   // Variante selbst umbenannt
  if (old.tags?.length) plan.tags = old.tags;
  for (const k of ['notes', 'gearNotes', 'gemNotes']) if (typeof old[k] === 'string' && old[k].trim()) plan[k] = old[k];
  for (const k of ['link', 'author']) if (old.meta?.[k] && (!plan.meta?.[k] || old.meta[k] !== (raw?.[k] || ''))) plan.meta = { ...(plan.meta || {}), [k]: old.meta[k] };
}
/** Was hat sich gegenüber der alten Fassung geändert? '' = nichts */
function planChanges(old, plan) {
  const added = plan.nodes.filter((id) => !old.nodes.includes(id)).length, gone = old.nodes.filter((id) => !plan.nodes.includes(id)).length;
  const diff = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter((k) => a.get(k) !== b.get(k)).length;
  const gems = (p) => new Map((p.skills || []).map((s) => [s.id, JSON.stringify([s.lv, s.text, s.supports])]));
  const items = (p) => new Map(Object.entries(p.gear || {}).map(([k, it]) => [k, JSON.stringify([it.name, it.base, it.rarity, it.note, (it.mods || []).filter((m) => m.k !== 'rune').map((m) => m.t)])]));
  const g = diff(gems(old), gems(plan)), i = diff(items(old), items(plan));
  const out = [added && L(`${added} Knoten neu`, `${added} nodes added`), gone && L(`${gone} Knoten weg`, `${gone} nodes removed`),
    g && L(`${g} ${g === 1 ? 'Gem' : 'Gems'} geändert`, `${g} ${g === 1 ? 'gem' : 'gems'} changed`), i && L(`${i} ${i === 1 ? 'Item' : 'Items'} geändert`, `${i} ${i === 1 ? 'item' : 'items'} changed`)].filter(Boolean);
  if (!out.length && JSON.stringify([planLine(old), old.cls, old.asc, old.ws || {}, old.lv || {}, old.meta?.desc || '']) !== JSON.stringify([planLine(plan), plan.cls, plan.asc, plan.ws || {}, plan.lv || {}, plan.meta?.desc || ''])) out.push(L('Details geändert', 'details changed'));
  return out.join(', ');
}
const addPlan = (res) => addPlans([res]);
/** Ein oder mehrere eingelesene Pläne übernehmen. from = Name der ZIP bzw. des Ordners (= Name des Guides), bad = nicht lesbare Dateien */
function addPlans(list, from = '', bad = []) {
  const target = importFor && D.trees.find((t) => t.id === importFor);
  // „Neue Version einspielen“ bzw. gleiche Datei nochmal → bestehenden Plan aktualisieren statt doppelt anlegen
  const wanted = importReplace && D.trees.find((t) => t.id === importReplace), replace = !!wanted && list.length === 1;
  const guide = wanted ? isGuide(wanted) : !!target || (view.type === 'builds' && BUILDS.kind === 'guide');
  const before = clone(D), used = new Set(), batch = new Map(), done = [], prev = new Map();
  importReplace = null;
  list.forEach(({ plan, unknown, repaired }, i) => {
    const key = variantKey(plan);
    // Varianten: die gleichnamige Variante aktualisieren (auch bei „Neue Version“ – die Datei kann eine andere Variante sein)
    let old = replace && !(key && wanted.vg === key.link) ? wanted : null;
    if (!old && key) old = D.trees.find((t) => !used.has(t.id) && (t.vg === key.link || t.meta?.link === key.link) && rawName(t) === rawName(plan) && isGuide(t) === guide);
    if (!old && fileKey(plan)) old = D.trees.find((t) => !used.has(t.id) && fileKey(t) === fileKey(plan));
    if (old) used.add(old.id);
    if (plan.atlasCode) { const a = ATLAS.fromCode(plan.atlasCode); (D.atlas ||= []).push(a); plan.atlas = a.id; }
    else if (old?.atlas) plan.atlas = old.atlas;
    delete plan.atlasCode;
    plan.tv ||= TREE.line;
    if (TREE.adj && planLine(plan) === TREE.line) plan.nodes = connectOrder(plan);   // ältere Codes: Weg rückwärts gespeichert
    if (guide) plan.isGuide = true;   // unter „Guides“, als Guide eines Builds oder als neue Fassung eines Guides importiert
    for (const [k, it] of Object.entries(plan.gear || {})) {   // Build-Dateien enthalten keine Runen: selbst eingetragene behalten
      const was = old?.gear?.[k];
      if (was?.runes?.length && !it.runes && was.base === it.base && was.name === it.name) applyRunes(it, was.runes);
    }
    const fileName = plan.name, changes = old && planChanges(old, plan);
    if (key) { plan.vg = key.link; plan.vn = key.vn; plan.name = key.gname; plan.meta.auto = key.gname; if (old?.vg && old.meta?.auto) prev.set(key.link, old.meta.auto); }
    if (old) { const g = plan.isGuide; keepOwn(plan, old); if (g) plan.isGuide = true; D.trees[D.trees.indexOf(old)] = plan; } else D.trees.push(plan);
    batch.set(plan.id, i);
    done.push({ plan, old, changes, unknown, repaired, fileName });
  });
  for (const vg of new Set(done.map((d) => d.plan.vg).filter(Boolean))) groupVariants(vg, guide, from, batch, prev.get(vg));
  const undo = () => { const u = undoTo(before); return { ...u, fn: () => { embedUnmount(); u.fn(); } }; };
  const unknown = done.reduce((s, d) => s + (d.unknown || 0), 0), repaired = done.reduce((s, d) => s + (d.repaired || 0), 0);
  const extra = (unknown ? L(` ${unknown} Knoten passen nicht zum aktuellen Baum (anderer Spielstand?).`, ` ${unknown} nodes don’t match the current tree (different game version?).`) : '')
    + (repaired ? L(` ${repaired} Knoten ergänzt, damit der Baum zusammenhängt (Baum hat sich seit dem Build geändert).`, ` ${repaired} nodes added to keep the tree connected (the tree changed since this build).`) : '')
    + (bad.length ? L(` Nicht lesbar: ${bad.join(', ')}.`, ` Could not read: ${bad.join(', ')}.`) : '');
  const label = (p) => (p.vg ? `${p.name} – ${p.vn}` : p.name);
  importFor = null;
  if (replace && done[0].old) {   // man bleibt, wo man ist (Liste, Guide selbst oder Reiter „Guide“)
    const { plan, old, changes, fileName } = done[0];
    const other = !plan.vg && plan.name !== fileName && fileName !== (old.meta?.raw?.name.trim() || fileName) ? L(` Der Build in der Datei heißt „${fileName}“.`, ` The build in the file is called “${fileName}”.`) : '';
    embedUnmount(); persist(); closeModal(); render();
    toast((changes ? L(`„${label(plan)}“ aktualisiert: ${changes}.`, `“${label(plan)}” updated: ${changes}.`) : L(`„${label(plan)}“ ist schon auf diesem Stand – keine Änderung.`, `“${label(plan)}” already matches this version – nothing changed.`)) + other + extra, { ...(changes ? undo() : {}), ms: 12000 });
    return;
  }
  // Angezeigt wird die erste Variante (bzw. als Guide eines Builds die, die zu dessen Level passt); „Neue Version“ mit mehreren Dateien: man bleibt, wo man ist
  const plans = done.map((d) => d.plan).sort((a, b) => (a.vi ?? 0) - (b.vi ?? 0));
  if (wanted) { const upd = done.filter((d) => d.old).length; embedUnmount(); persist(); closeModal(); render();
    toast(L(`„${plans[0].name}“: ${done.length} Varianten eingespielt (${upd} aktualisiert, ${done.length - upd} neu).`, `“${plans[0].name}”: ${done.length} variants imported (${upd} updated, ${done.length - upd} new).`) + extra, { ...undo(), ms: 12000 });
    return; }
  const first = target && plans.length > 1 ? (plans.find((p) => p.id === target.guide) || variantForLevel(plans, ownLevel(target))) : plans[0];
  TREE.planId = first.id;
  TREE.level = first.lv ? 1 : null; TREE.follow = false;
  const asGuide = target && target.id !== first.id;
  if (asGuide) { linkGuide(target, first.id); TREE.level = null; }   // Guide: gleich der fertige Baum, nicht Level 1
  persist(); closeModal();
  BUILDS.tab = asGuide ? 'guide' : 'overview';
  if (asGuide && view.id === target.id) renderBuilds(); else setView({ type: 'builds', id: asGuide ? target.id : first.id });
  const changed = done.some((d) => d.old && d.changes);
  if (done.length > 1) {
    const upd = done.filter((d) => d.old).length, groups = new Set(plans.map((p) => p.vg || p.id)).size;
    toast((groups === 1 && first.vg ? L(`„${first.name}“: ${done.length} Varianten`, `“${first.name}”: ${done.length} variants`) : L(`${done.length} Builds`, `${done.length} builds`))
      + (upd ? L(` übernommen (${upd} schon da und aktualisiert).`, ` imported (${upd} already existed and ${upd === 1 ? 'was' : 'were'} updated).`) : L(' importiert.', ' imported.'))
      + (first.vg && groups === 1 ? L(' Oben kannst du zwischen den Varianten wechseln.', ' Switch between the variants at the top.') : '') + extra, { ...(changed ? undo() : {}), ms: 9000 });
    return;
  }
  const { plan, old, changes } = done[0];
  toast((old ? L(`„${label(plan)}“ war schon da und wurde aktualisiert: ${changes || 'keine Änderung'}.`, `“${label(plan)}” already existed and was updated: ${changes || 'no changes'}.`)
    : L(`„${label(plan)}“ importiert: ${plan.nodes.length} Knoten${plan.skills ? `, ${plan.skills.length} Gems` : ''}.`, `“${label(plan)}” imported: ${plan.nodes.length} nodes${plan.skills ? `, ${plan.skills.length} gems` : ''}.`)) + extra, { ...(changed ? undo() : {}), ms: 9000 });
}

/* Dateien einlesen: .build/.json direkt, ZIP (Mobalytics: eine .build pro Variante) entpackt, Ordner durchsucht */
const MAX_FILES = 60;
/** ZIP-Datei → [{name, text}] der .build-/.json-Dateien darin (Verfahren „stored“ und „deflate“, wie Mobalytics/Windows sie schreiben) */
async function unzip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder();
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error(L('Die ZIP-Datei ist beschädigt.', 'The ZIP file is damaged.'));
  const out = [];
  for (let i = 0, n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true); i < n && out.length < MAX_FILES; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) break;
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nlen = v.getUint16(p + 28, true), off = v.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (!/\.(build|json)$/i.test(name) || /(^|\/)(__MACOSX|\.)/.test(name) || size > 4e6) continue;
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), raw = u8.subarray(start, start + size);
    if (method !== 0 && method !== 8) continue;
    const bytes = method === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    out.push({ name: name.split('/').pop(), text: dec.decode(bytes) });
  }
  return out;
}
/** Beim Hineinziehen synchron aufrufen (Ordner-Einträge gibt es nur während des Events) */
const dropEntries = (dt) => { const e = [...(dt?.items || [])].filter((i) => i.kind === 'file').map((i) => i.webkitGetAsEntry?.()).filter(Boolean); return e.length ? e : [...(dt?.files || [])]; };
const isBuildFile = (name) => /\.(build|zip)$/i.test(name);
/** Hat das Hineinziehen etwas für den Import? (Ordner zählen immer) */
const dropHasBuilds = (list) => list.some((x) => x.isDirectory || isBuildFile(x.name));
/** Dateien/Ordner-Einträge → [{name, text, from}]; from = Name der ZIP bzw. des Ordners */
async function readSources(list) {
  const out = [];
  const add = async (file, from) => {
    if (out.length >= MAX_FILES) return;
    if (/\.zip$/i.test(file.name)) { for (const f of await unzip(await file.arrayBuffer())) out.push({ ...f, from: file.name.replace(/( ?\(\d+\))*\.zip$/i, '').trim() }); }
    else if (/\.(build|json)$/i.test(file.name) && file.size < 4e6) out.push({ name: file.name, text: await file.text(), from });
  };
  const walk = async (entry, from, depth) => {
    if (entry.isFile) { await add(await new Promise((res, rej) => entry.file(res, rej)), from); return; }
    if (!entry.isDirectory || depth > 3) return;
    const r = entry.createReader();
    for (let part; (part = await new Promise((res, rej) => r.readEntries(res, rej))).length && out.length < MAX_FILES;) for (const x of part) await walk(x, from || entry.name, depth + 1);
  };
  for (const x of list) {
    if (x instanceof File) { const dir = (x.webkitRelativePath || '').split('/'); await add(x, dir.length > 1 ? dir[0] : ''); }
    else await walk(x, '', 0);
  }
  return out;
}
async function importSources(list) {
  let src;
  try { src = await readSources(list); } catch (err) { toast(err.message || L('Die Dateien konnten nicht gelesen werden.', 'Could not read the files.')); return; }
  if (!src.length) { toast(L('Keine Build-Datei gefunden – erwartet wird eine .build-Datei, die ZIP von Mobalytics oder ein Ordner damit.', 'No build file found – expected a .build file, the ZIP from Mobalytics or a folder with them.')); return; }
  await loadItems();
  const res = [], bad = [];
  let error = '';
  for (const s of src) {
    try { res.push(await fileToPlan(JSON.parse(s.text), s.name)); } catch (err) { bad.push(s.name); error ||= err.message && !/JSON/.test(err.message) ? err.message : ''; }
  }
  if (!res.length) { toast(error || L('Die Datei konnte nicht gelesen werden – ist es eine .build-Datei?', 'Could not read the file – is it a .build file?')); return; }
  const from = [...new Set(src.map((s) => s.from).filter(Boolean))];
  addPlans(res, from.length === 1 ? from[0] : '', res.length > 1 || src.length > 1 ? bad : []);
}
const importFile = (file) => importSources([file]);
/** Feld zum Hineinziehen/Auswählen von Build-Dateien (Import-Dialog, „Neuer Guide“); bindDropZone() hängt die Ereignisse an */
const dropZone = (id, text) => `<div class="drop-wrap" id="${id}"><button type="button" class="drop-zone">${icon('upload')}
    <span><b>${isTouch() ? L('Dateien auswählen', 'Choose files') : L('Hierher ziehen oder auswählen', 'Drop here or choose')}</b>
    <small>${text || L('.build-Datei, die ZIP von Mobalytics („Download Build File“) oder einen Ordner damit – alle Varianten eines Guides auf einmal', '.build file, the ZIP from Mobalytics (“Download Build File”) or a folder with them – all variants of a guide at once')}</small></span></button>
  ${isTouch() ? '' : `<button type="button" class="btn btn-sm btn-ghost" data-dir>${icon('folder')}${L('Ordner auswählen', 'Choose folder')}</button>`}
  <input type="file" accept=".build,.zip,.json,application/json,application/zip" multiple hidden><input type="file" webkitdirectory hidden></div>`;
function bindDropZone(wrap, go) {
  if (!wrap) return;
  const zone = $('.drop-zone', wrap), [files, dir] = wrap.querySelectorAll('input[type=file]');
  zone.onclick = () => files.click();
  files.onchange = () => files.files.length && go([...files.files]);
  const d = $('[data-dir]', wrap);
  if (d) { d.onclick = () => dir.click(); dir.onchange = () => dir.files.length && go([...dir.files]); }
  zone.addEventListener('dragover', (ev) => { ev.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', (ev) => { ev.preventDefault(); ev.stopPropagation(); zone.classList.remove('over'); go(dropEntries(ev.dataTransfer)); });
}

async function importFromGame(name) {
  await loadItems();
  try {
    const r = await fetch('api/builds/file?name=' + encodeURIComponent(name));
    if (!r.ok) throw new Error((await r.json()).error);
    addPlan(await fileToPlan(await r.json(), name));
  } catch (err) { toast(err.message || L('Import fehlgeschlagen', 'Import failed')); }
}

/* ------------------------------------------------------------ Dialoge */
async function openImport(opts) {
  importFor = opts?.guideFor || null;
  const rep = opts?.replace && D.trees.find((t) => t.id === opts.replace);
  importReplace = rep ? rep.id : null;
  const m = openModal(`${modalHead(rep ? L('Neue Version einspielen', 'Import new version') : importFor || (view.type === 'builds' && BUILDS.kind === 'guide') ? L('Guide importieren', 'Import guide') : L('Build importieren', 'Import build'))}
    <div class="modal-body">
      ${rep ? `<div class="bi-replace"><p>${L(`Ersetzt Passivbaum, Gems und Ausrüstung von <b>${esc(rep.name)}</b>. Verknüpfung, eigener Name, Notizen, Stichworte und Favorit bleiben.`, `Replaces the passive tree, gems and equipment of <b>${esc(rep.name)}</b>. Links to your builds, your own name, notes, tags and favourite stay.`)}</p>
        ${webLink(rep.meta?.link) ? `<a class="btn btn-sm" href="${esc(webLink(rep.meta.link))}" target="_blank" rel="noopener">${icon('external')}${L('Guide-Seite öffnen', 'Open guide page')}</a>` : ''}</div>` : ''}
      <div class="field"><span>${L('Build-Datei', 'Build file')}</span>${dropZone('bi-drop')}</div>
      <div class="field"><span>${L('Aus dem Spielordner', 'From the game folder')}</span><div id="bi-game" class="bi-list muted small">${L('Suche …', 'Searching …')}</div></div>
      <label class="field"><span>${L('Code oder Link', 'Code or link')}</span>
        <textarea id="bi-code" placeholder="POE2C2:… · Path of Building · pobb.in/… · poe.ninja/poe2/profile/…/character/…" spellcheck="false"></textarea>
        <small>${L('Plan-Code aus dem Companion, Inhalt einer Build-Datei oder ein <b>Path-of-Building-Code</b> (PoE 2) bzw. Link von pobb.in/pastebin. <b>Eigener Charakter:</b> bei poe.ninja (Builds) den Charakter öffnen und den <b>Link der Seite</b> einfügen – dann lässt sich der Build später mit einem Klick (oder automatisch) aktualisieren.',
          'Plan code from the Companion, build file content or a <b>Path of Building code</b> (PoE 2) or pobb.in/pastebin link. <b>Your own character:</b> open it on poe.ninja (Builds) and paste the <b>page link</b> – then the build can be refreshed later with one click (or automatically).')}</small></label>
    </div>
    <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
      <button class="btn btn-primary" id="bi-ok">${L('Code importieren', 'Import code')}</button></div>`);
  bindDropZone($('#bi-drop', m), importSources);
  $('#bi-ok', m).onclick = async () => {
    await loadItems();
    try { addPlan(await parsePlanCode($('#bi-code', m).value)); }
    catch (err) { toast(err.message || L('Das ist kein gültiger Plan-Code.', 'That is not a valid plan code.')); }
  };
  try {
    const j = await (await fetch('api/builds')).json();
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

async function openExport(id) {
  const p = (typeof id === 'string' && D.trees.find((t) => t.id === id)) || (view.type === 'builds' && view.id ? D.trees.find((t) => t.id === view.id) : null);
  if (!p) return;
  await ensureLine(planLine(p));   // Spiel-Namen der Knoten aus dem Baum des Builds
  let game = null;
  try { game = await (await fetch('api/builds')).json(); } catch { /* egal */ }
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
    const r = await fetch('api/builds/file?name=' + encodeURIComponent(name), {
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

Object.assign(ACTIONS, { 'tree-import': openImport, 'tree-export': () => openExport() });

// .build-Datei, ZIP oder Ordner irgendwo auf die Builds-Seite ziehen → importieren
window.addEventListener('drop', (ev) => {
  if (view.type !== 'builds' || !TREE.data) return;
  const list = dropEntries(ev.dataTransfer);
  if (!dropHasBuilds(list)) return;
  ev.preventDefault();
  importReplace = null;
  importFor = view.id && BUILDS.tab === 'guide' ? view.id : null;   // auf den Reiter „Guide“ gezogen
  importSources(list);
});
