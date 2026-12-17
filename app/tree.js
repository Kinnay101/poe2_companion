'use strict';
/* Skill Tree: offizieller PoE2-Passivbaum (GGG-Export) mit Planer. */

const TREE = {
  art: {},
  data: null, error: null, loading: false, nodes: null, adj: null, edges: null, sprites: null,
  view: null, hover: null, search: '', results: [], resultIdx: -1, planId: null, side: !matchMedia('(max-width: 760px)').matches,   // Handy: Seitenleiste zu (verdeckt sonst den Baum)
  sid: new Map(),          // Name im Spiel (z. B. "strength89") → Knoten-ID
  level: null,             // Level-Ansicht: null = ganzer Plan, sonst Stand bei diesem Level
  follow: false,           // Level live aus dem Spielprotokoll übernehmen
  sideTab: 'plan',
  embed: false,            // in der Build-Seite eingebettet: ohne Plan-Auswahl, Plan = dieser Build
  upto: null, uptoId: null, // Notable-Reihenfolge: beim Zeigen nur die Knoten bis zu diesem Notable als geskillt
  // Baum-Versionen: jede Linie (z. B. „0.5“, „1.0“ = eine Liga/Spielversion) hat eigene Daten. Builds behalten ihre Linie (p.tv).
  lines: {},               // Linie → {data, nodes, adj, edges, sid, sprites, art, adapted}
  line: null,              // aktive Linie (TREE.data usw. gehören zu ihr)
  current: null,           // neueste Linie
  versions: null,          // [{line, label, date}] neueste zuerst
  sb: null,                // Seite „Skill Tree“: freier Betrachter, nur im localStorage – kein Build
};
const LEGACY_LINE = '0.5';   // Builds von vor den Baum-Versionen (alle mit dem 0.5-Baum angelegt)
const planLine = (p) => p?.tv || LEGACY_LINE;
const treeAsset = (name, line = TREE.line) => `tree-assets/${line ? line + '/' : ''}${name}`;
const lineLabel = (line) => line || '';   // nur die Linie („1.0“, „0.5“) – die Export-Namen („0.5.5h“, „1.0.0 preview“) verwirren
const QUEST_MAX = 24;      // zusätzliche Passivpunkte aus der Kampagne (123 = 99 Level + 24)
const WS_COLOR = { 1: '#e0645f', 2: '#57c28d' };   // wie im Spiel: Set 1 rot, Set 2 grün
/* Waffenset-Punkte: p.ws[id] = 1|2. Jedes Set hat bis zu 24 (Questpunkte, wsMax()); ein Punkt gilt in beiden Sets zugleich,
   kostet also nur einmal: Punkte = normale + das größere der beiden Sets. Von einem Set-Weg geht es nur im selben Set weiter. */
const MISS_COLOR = '#6cb6ff';   // Guide: „fehlt dir noch“ (was der eigene Build schon hat, ist abgedunkelt)
const WS_POINTS = 24;
const wsOf = (p, id) => p.ws?.[id] || 0;
const canStep = (p, from, to) => !wsOf(p, from) || wsOf(p, from) === wsOf(p, to);
/** 24 + Aszendenz-Knoten wie „100 Passive Skill Points become Weapon Set Skill Points“ */
const wsMax = (p) => WS_POINTS + p.nodes.reduce((n, id) => { const x = TREE.nodes?.get(id); return n + (x?.a ? +(x.s.join('\n').match(/(\d+) Passive Skill Points become Weapon Set/)?.[1] || 0) : 0); }, 0);
// Juwelen-Radien in Baum-Einheiten (Path of Building: 1000/1150/1300/1500 × 1.2)
const JEWEL_RADII = [[1200, 'S'], [1380, 'M'], [1560, 'L'], [1800, 'XL']];
const KIND_R = { normal: 26, notable: 40, keystone: 56, jewel: 34, start: 70, ascStart: 44 };
const ICON_SIZE = { normal: 50, notable: 74, keystone: 104, jewel: 60 };
const ASC_POINTS = 8;
// Mitte: Ring aus group-background (Fassungen liegen auf den Startknoten, Radius ≈ 1470)
const RING_SCALE = 1470 / 783;      // Welt-Einheiten pro Pixel des Ring-Bildes
const ART_R = 1411;                 // Radius des Klassenbildes innerhalb des Rings

/* ------------------------------------------------------------ Laden */
async function loadVersions() {
  try {
    const j = await (await fetch('api/tree/versions')).json();
    TREE.versions = j.lines || [];
    if (j.current) TREE.current = j.current;
  } catch { TREE.versions = []; }
}

const _lineLoads = {};
/** Daten einer Linie laden (ohne sie aktiv zu machen). line leer = neueste. Gibt die Linie zurück oder wirft. */
async function fetchLine(line, refresh = false) {
  if (!refresh && line && TREE.lines[line]) return line;
  const key = (line || '') + (refresh ? '!' : '');
  return (_lineLoads[key] ||= (async () => {
    try {
      const q = [line && line !== TREE.current ? 'v=' + encodeURIComponent(line) : '', refresh ? 'refresh=1' : ''].filter(Boolean).join('&');
      const r = await fetch('api/tree' + (q ? '?' + q : ''));
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      const got = j.line || line || TREE.current || '?';
      if (!line || line === TREE.current) TREE.current = got;
      const b = prepareTree(j);
      b.sprites = await loadSprites(got);
      TREE.lines[got] = b;
      if (TREE.line === got) useLine(got);   // neu geladene aktive Linie (Aktualisieren)
      return got;
    } finally { delete _lineLoads[key]; }
  })());
}

/** Linie aktiv machen: TREE.data/nodes/adj/… zeigen auf sie. Beim ersten Mal werden die Pläne dieser Linie angepasst. */
function useLine(line) {
  const b = TREE.lines[line];
  if (!b) return false;
  if (TREE.line !== line) { TREE.view = null; TREE.hover = null; TREE.tap = null; }
  Object.assign(TREE, { line, data: b.data, nodes: b.nodes, adj: b.adj, edges: b.edges, sid: b.sid, sprites: b.sprites, art: b.art });
  if (!b.adapted) { b.adapted = true; adaptPlans(); }
  return true;
}

/** Linie laden und aktiv machen. Ohne Angabe: neueste. false = nicht verfügbar (TREE.error sagt warum). */
async function ensureLine(line) {
  if (!TREE.versions) await loadVersions();
  TREE.error = null;
  try {
    useLine(await fetchLine(line || TREE.current));
    return true;
  } catch (err) {
    TREE.error = err.message;
    return false;
  }
}

/** Kompatibel zu früher: neuesten Baum laden (refresh = aktive Linie neu von GitHub) */
async function loadTree(refresh = false) {
  TREE.loading = true;
  try {
    if (refresh) { TREE.error = null; useLine(await fetchLine(TREE.line || TREE.current, true)); }
    else await ensureLine(TREE.line || null);
  } catch (err) { TREE.error = err.message; } finally { TREE.loading = false; }
}

function prepareTree(data) {
  const nodes = new Map();
  // Aszendenz-Bäume liegen im Export am Rand – wir zeigen sie in der Mitte des Baums
  const box = {};
  for (const [id, n] of Object.entries(data.nodes)) {
    if (!n.a) continue;
    const b = (box[n.a] ||= [Infinity, Infinity, -Infinity, -Infinity]);
    b[0] = Math.min(b[0], n.x); b[1] = Math.min(b[1], n.y); b[2] = Math.max(b[2], n.x); b[3] = Math.max(b[3], n.y);
  }
  const off = Object.fromEntries(Object.entries(box).map(([a, b]) => [a, [-(b[0] + b[2]) / 2, -(b[1] + b[3]) / 2]]));
  for (const [id, n] of Object.entries(data.nodes)) {
    const o = n.a ? off[n.a] : [0, 0];
    nodes.set(id, { ...n, id, x: n.x + o[0], y: n.y + o[1] });
  }
  const adj = new Map([...nodes.keys()].map((id) => [id, new Set()]));
  const edges = data.edges.map(([a, b, cx, cy]) => {
    adj.get(a).add(b); adj.get(b).add(a);
    const o = nodes.get(a).a ? off[nodes.get(a).a] : [0, 0];
    return { a: nodes.get(a), b: nodes.get(b), cx: cx != null ? cx + o[0] : null, cy: cy != null ? cy + o[1] : null };
  });
  const sid = new Map([...nodes.values()].filter((n) => n.sid).map((n) => [n.sid, n.id]));
  return { data, nodes, adj, edges, sid, sprites: null, art: {}, adapted: false };
}

async function loadSprites(line) {
  const load = async (name) => {
    const r = await fetch(treeAsset(name + '.json', line));
    const meta = r.ok ? await r.json() : null;
    if (!meta?.frames) throw new Error(`${name} fehlt`);
    const img = new Image();
    img.src = treeAsset(name + '.webp', line);
    await img.decode().catch(() => {});
    return { frames: meta.frames, img, scale: parseFloat(meta.meta?.scale) || 1 };
  };
  try {
    const opt = (name) => load(name).catch(() => null);
    const [on, off, frame, ring, bg, mOn, mOff, jr] = await Promise.all([load('skills'), load('skills-disabled'), load('frame'),
      opt('group-background'), opt('background'), opt('mastery-effect-active'), opt('mastery-effect-disabled'), opt('jewel-radius')]);
    return { on, off, frame, ring, bg, mOn, mOff, jr, pattern: null };
  } catch { return null; /* ohne Icons geht es auch */ }
}

/** Klassen-/Aszendenz-Bild: lädt das Bild der Klasse beim ersten Bedarf */
function artFor(p) {
  const cls = planClass(p);
  if (!cls.art) return null;
  const sheet = TREE.art[cls.art.sheet];
  if (!sheet) {
    TREE.art[cls.art.sheet] = 'loading';
    (async () => {
      try {
        const r = await fetch(treeAsset(cls.art.sheet + '.json'));
        if (!r.ok) throw new Error();
        const meta = await r.json();
        const img = new Image();
        img.src = treeAsset(cls.art.sheet + '.webp');
        await img.decode();
        TREE.art[cls.art.sheet] = { frames: meta.frames, img };
      } catch { TREE.art[cls.art.sheet] = 'error'; }
      draw();
    })();
    return null;
  }
  if (typeof sheet === 'string') return null;
  const key = cls.asc.find((a) => a.id === p.asc)?.art || cls.art.base;
  const f = sheet.frames[key]?.frame || sheet.frames[cls.art.base]?.frame;
  return f ? { img: sheet.img, f } : null;
}

function drawCenter(p, startNode) {
  const art = artFor(p);
  ctx.save();
  ctx.beginPath(); ctx.arc(0, 0, ART_R, 0, Math.PI * 2);
  ctx.fillStyle = '#0b0d11'; ctx.fill();
  if (art) {
    ctx.clip();
    ctx.globalAlpha = 0.62;
    ctx.drawImage(art.img, art.f.x, art.f.y, art.f.w, art.f.h, -ART_R, -ART_R, ART_R * 2, ART_R * 2);
    // Rand abdunkeln, damit die Knoten lesbar bleiben
    const g = ctx.createRadialGradient(0, 0, ART_R * 0.35, 0, 0, ART_R);
    g.addColorStop(0, 'rgba(8,9,12,0)'); g.addColorStop(1, 'rgba(8,9,12,0.55)');
    ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(-ART_R, -ART_R, ART_R * 2, ART_R * 2);
  }
  ctx.restore();
  const ring = TREE.sprites?.ring;
  if (!ring) return;
  const draw1 = (name, rot) => {
    const f = ring.frames?.[`startNode:${name}`]?.frame;
    if (!f) return;
    const w = f.w * RING_SCALE, h = f.h * RING_SCALE;
    ctx.save(); ctx.rotate(rot);
    ctx.drawImage(ring.img, f.x, f.y, f.w, f.h, -w / 2, -h / 2, w, h);
    ctx.restore();
  };
  draw1('MainCircle', 0);
  // das helle Teil des aktiven Rings zeigt im Bild nach oben → zum eigenen Startknoten drehen
  if (startNode) draw1('MainCircleActive', Math.atan2(startNode.y, startNode.x) + Math.PI / 2);
}

/* ------------------------------------------------------------ Pläne */
/** Im Build eingebettet: dieser Build. Seite „Skill Tree“: der freie Betrachter (kein Build, nur im localStorage). */
function currentPlan() {
  if (TREE.embed) { const p = D.trees.find((t) => t.id === TREE.planId); if (p) return p; }
  return sandbox();
}
function sandbox() {
  if (!TREE.sb) { try { TREE.sb = JSON.parse(localStorage.getItem('poe2c-treeview') || 'null'); } catch { /* egal */ } }
  if (!TREE.sb || typeof TREE.sb !== 'object') TREE.sb = {};
  const sb = TREE.sb;
  Object.assign(sb, { id: 'sandbox', name: L('Skill Tree', 'Skill tree') });
  if (!Array.isArray(sb.nodes)) sb.nodes = [];
  if (!sb.tv) sb.tv = TREE.current || TREE.line;
  if (TREE.data && sb.tv === TREE.line) {
    if (!TREE.data.classes.some((c) => c.idx === sb.cls)) { sb.cls = TREE.data.classes[0].idx; sb.asc = null; }
    if (!planClass(sb).asc.some((a) => a.id === sb.asc)) sb.asc = planClass(sb).asc[0]?.id || null;
  }
  return sb;
}
/** Änderung speichern: Build → companion.json, freier Betrachter → nur localStorage */
function savePlan(p) {
  if (p === TREE.sb) { localStorage.setItem('poe2c-treeview', JSON.stringify({ cls: p.cls, asc: p.asc, nodes: p.nodes, tv: p.tv, ws: p.ws })); return; }
  p.updated = now(); persist();
}
const canEdit = () => !TREE.embed || BUILDS.edit === TREE.planId;   // Betrachter: immer; Build: nur nach „Charakter bearbeiten“ (builds.js)
const planData = (p) => (TREE.lines[planLine(p)] || TREE).data;
const planClass = (p) => { const d = planData(p); return d.classes.find((c) => c.idx === p.cls) || d.classes[0]; };
function roots(p) {
  const start = [...TREE.nodes.values()].find((n) => n.k === 'start' && n.c?.includes(p.cls));
  const asc = [...TREE.nodes.values()].find((n) => n.k === 'ascStart' && n.a === p.asc);
  return { start: start?.id, asc: asc?.id };
}
const visible = (n, p) => !n.a || n.a === p.asc;

/** set: 0 = normale Punkte, 1/2 = Punkte dieses Waffensets */
function shortestPath(p, target, set = canEdit() ? TREE.wsMode : 0) {
  const { start, asc } = roots(p);
  const alloc = new Set(p.nodes);
  const t = TREE.nodes.get(target);
  if (!t || alloc.has(target) || target === start || target === asc || t.k === 'start' || t.k === 'ascStart') return null;
  const isAsc = !!t.a;
  if (isAsc) set = 0;
  const free = (n) => !set || (n.k !== 'keystone' && n.k !== 'jewel');   // geht im Spiel nicht mit Waffenset-Punkten
  if (!free(t)) return null;
  const queue = [], prev = new Map();
  for (const id of [...alloc, isAsc ? asc : start]) {
    const n = TREE.nodes.get(id);
    if (id && n && !!n.a === isAsc && (!wsOf(p, id) || wsOf(p, id) === set)) { queue.push(id); prev.set(id, null); }
  }
  while (queue.length) {
    const cur = queue.shift();
    if (cur === target) break;
    for (const nb of TREE.adj.get(cur)) {
      if (prev.has(nb)) continue;
      const n = TREE.nodes.get(nb);
      if (!visible(n, p) || n.k === 'start' || (n.k === 'ascStart' && nb !== asc) || alloc.has(nb) || !free(n)) continue;   // alloc: gehört dem anderen Set
      prev.set(nb, cur); queue.push(nb);
    }
  }
  if (!prev.has(target)) return null;
  const path = [];
  for (let c = target; c && !alloc.has(c) && c !== start && c !== asc; c = prev.get(c)) path.push(c);
  return path.reverse();   // vom geskillten Teil zum Ziel = Skill-Reihenfolge
}

/** Reihenfolge so ordnen, dass jeder Knoten an einen früheren (oder den Start) anschließt – sonst bleibt sie gleich.
 *  Repariert Pläne, in denen der Weg früher rückwärts gespeichert wurde (Ziel vor dem Weg dorthin). */
function connectOrder(p) {
  const { start, asc } = roots(p);
  const placed = new Set([start, asc].filter(Boolean)), rest = [...p.nodes], out = [];
  for (let found = true; rest.length && found;) {
    found = false;
    for (let i = 0; i < rest.length; i++) {
      if ([...(TREE.adj.get(rest[i]) || [])].some((nb) => placed.has(nb) && canStep(p, nb, rest[i]))) {
        placed.add(rest[i]); out.push(...rest.splice(i, 1)); found = true; break;
      }
    }
  }
  return [...out, ...rest];
}

/** Abgeschnittene Teile wieder anbinden statt sie zu löschen (z. B. Build aus einer älteren Liga: Knoten auf dem Weg gibt es nicht mehr).
 *  Verbindet jede Insel über den kürzesten Weg im aktuellen Baum mit dem Rest. Gibt die Zahl der ergänzten Knoten zurück. */
function repairPlan(p) {
  const { start, asc } = roots(p);
  let added = 0;
  for (let guard = 0; guard < 80; guard++) {
    const alloc = new Set(p.nodes), conn = new Set([start, asc].filter(Boolean)), q = [...conn];
    while (q.length) { const c = q.shift(); for (const nb of TREE.adj.get(c) || []) if (alloc.has(nb) && !conn.has(nb)) { conn.add(nb); q.push(nb); } }
    const lost = new Set(p.nodes.filter((id) => !conn.has(id)));
    if (!lost.size) break;
    const prev = new Map([...conn].map((id) => [id, null])), bq = [...conn];
    let hit = null;
    while (bq.length && !hit) {
      const c = bq.shift();
      for (const nb of TREE.adj.get(c) || []) {
        if (prev.has(nb)) continue;
        const n = TREE.nodes.get(nb);
        if (!n || !visible(n, p) || n.k === 'start' || (n.k === 'ascStart' && nb !== asc)) continue;
        prev.set(nb, c);
        if (lost.has(nb)) { hit = nb; break; }
        bq.push(nb);
      }
    }
    if (!hit) { p.nodes = p.nodes.filter((id) => conn.has(id)); break; }   // im aktuellen Baum gar nicht erreichbar
    const path = [];
    for (let c = prev.get(hit); c && !conn.has(c); c = prev.get(c)) path.push(c);
    const at = p.nodes.findIndex((id) => lost.has(id));
    p.nodes.splice(at, 0, ...path.reverse());
    added += path.length;
  }
  return added;
}

/** Skill-Reihenfolge für Pläne ohne echte Reihenfolge (PoB-Import): immer das nächstgelegene Notable/Keystone zuerst, wie beim Leveln */
function levelOrder(p) {
  const { start, asc } = roots(p);
  const set = new Set(p.nodes), placed = new Set([start, asc].filter(Boolean)), out = [];
  const big = (id) => ['notable', 'keystone'].includes(TREE.nodes.get(id)?.k);
  for (;;) {
    const prev = new Map([...placed].map((id) => [id, null])), q = [...placed];
    let target = null, first = null;
    while (q.length && !target) {
      const c = q.shift();
      for (const nb of TREE.adj.get(c) || []) {
        if (!set.has(nb) || prev.has(nb) || !canStep(p, c, nb)) continue;
        prev.set(nb, c); first ||= nb;
        if (big(nb)) { target = nb; break; }
        q.push(nb);
      }
    }
    target ||= first;
    if (!target) break;
    const path = [];
    for (let c = target; c && !placed.has(c); c = prev.get(c)) path.push(c);
    for (const id of path.reverse()) { placed.add(id); out.push(id); }
  }
  return [...out, ...p.nodes.filter((id) => !placed.has(id))];
}

/** Plan an den Stand seiner Linie anpassen (Hotfix-Änderungen, oder nach „Auf neuen Baum umstellen“).
 *  Gibt {removed, added, changed} zurück. Aktiv sein muss die Linie des Plans. */
function adaptPlan(p) {
  const before = p.nodes.length, cls = p.cls, asc = p.asc;
  if (!TREE.data.classes.some((c) => c.idx === p.cls)) p.cls = TREE.data.classes[0].idx;
  if (p.asc && !planClass(p).asc.some((a) => a.id === p.asc)) p.asc = planClass(p).asc[0]?.id || null;
  p.nodes = p.nodes.filter((id) => TREE.nodes.has(id));
  const removed = before - p.nodes.length;
  for (const k of ['lv', 'ws', 'notes']) if (p[k]) for (const id of Object.keys(p[k])) if (!TREE.nodes.has(id)) delete p[k][id];
  const added = repairPlan(p);
  const order = connectOrder(p), moved = order.some((id, k) => id !== p.nodes[k]);
  if (moved) p.nodes = order;
  return { removed, added, changed: moved || removed > 0 || added > 0 || cls !== p.cls || asc !== p.asc };
}

/** Neuer Stand einer Linie (Hotfix): Pläne dieser Linie anpassen und Bescheid geben. Andere Linien bleiben unberührt. */
function adaptPlans() {
  const src = TREE.data.src || TREE.data.fetched, key = 'poe2c.treeSrc.' + TREE.line;
  const prev = localStorage.getItem(key);
  let removed = 0, changed = false;
  if (TREE.sb && TREE.sb.tv === TREE.line) { adaptPlan(TREE.sb); savePlan(TREE.sb); }
  for (const p of D.trees) {
    if (planLine(p) !== TREE.line) continue;
    const r = adaptPlan(p);   // Lücken schließen statt alles Abgeschnittene zu löschen (früher prune: hat importierte Builds aus älteren Ligen geleert)
    removed += r.removed;
    if (r.changed) { changed = true; p.updated = now(); }
  }
  if (changed) persist();
  if (prev && src && prev !== src) {
    toast(L(`Skill Tree auf den neuen Stand „${src}“ aktualisiert.`, `Skill tree updated to “${src}”.`)
      + (removed ? L(` ${removed} Knoten aus deinen Plänen gibt es nicht mehr – bitte prüfen.`, ` ${removed} ${removed === 1 ? 'node' : 'nodes'} in your plans no longer ${removed === 1 ? 'exists' : 'exist'} – please check.`) : ''), { ms: 12000 });
  } else if (removed) {
    toast(L(`${removed} Knoten aus deinen Plänen ${removed === 1 ? 'gibt es im aktuellen Baum nicht mehr und wurde' : 'gibt es im aktuellen Baum nicht mehr und wurden'} entfernt.`,
      `${removed} ${removed === 1 ? 'node' : 'nodes'} in your plans no longer ${removed === 1 ? 'exists' : 'exist'} in the current tree and ${removed === 1 ? 'was' : 'were'} removed.`), { ms: 12000 });
  }
  if (src) localStorage.setItem(key, src);
}

function prune(p) {
  const { start, asc } = roots(p);
  const alloc = new Set(p.nodes), keep = new Set();
  const queue = [start, asc].filter(Boolean);
  while (queue.length) {
    const cur = queue.shift();
    for (const nb of TREE.adj.get(cur) || []) {
      if (alloc.has(nb) && !keep.has(nb) && canStep(p, cur, nb)) { keep.add(nb); queue.push(nb); }
    }
  }
  p.nodes = p.nodes.filter((id) => keep.has(id) && visible(TREE.nodes.get(id), p));
  if (p.ws) { for (const id of Object.keys(p.ws)) if (!keep.has(id)) delete p.ws[id]; if (!Object.keys(p.ws).length) delete p.ws; }
}

/* ------------------------------------------------------------ Level-Ansicht */
/** Level-Bereiche eines Knotens: [[von, bis], …] oder null (= immer) */
const ivOf = (p, id) => p.lv?.[id] || null;
const inIv = (ivs, L) => !ivs || ivs.some(([a, b]) => L >= a && L <= b);

/**
 * Was ist bei Level L geskillt? Reihenfolge im Plan = Reihenfolge beim Skillen.
 * Punkte im Hauptbaum: Level − 1 + Questpunkte. Aszendenz zählt extra; Waffenset-Punkte sind die Questpunkte (beide Sets teilen sie sich).
 */
function levelState(p) {
  const st = { alloc: new Set(), later: new Set(), next: [], used: 0, total: 0, avail: null };
  const due = [], upcoming = [];
  if (TREE.level == null) {
    for (const id of p.nodes) st.alloc.add(id);
    st.used = st.total = points(p).total;
    return st;
  }
  const L = TREE.level, cost = (c) => c[0] + Math.max(c[1], c[2]), all = [0, 0, 0];
  let used = [0, 0, 0];
  st.avail = Math.max(0, L - 1) + (D.settings.treeQuest || 0);
  for (const id of p.nodes) {
    const n = TREE.nodes.get(id);
    if (!n) continue;
    const ivs = ivOf(p, id);
    if (!inIv(ivs, L)) {
      const from = Math.min(...ivs.map(([a]) => a).filter((a) => a > L));
      if (from < Infinity) { st.later.add(id); if (!n.a) upcoming.push([from, id]); }   // kommt erst später dazu
      continue;                                          // sonst: schon wieder umgeskillt
    }
    if (n.a) { st.alloc.add(id); continue; }
    const w = wsOf(p, id), next = [...used];
    all[w]++; next[w]++;
    const linked = !w || !due.length || [...TREE.adj.get(id)].some((nb) => st.alloc.has(nb) && canStep(p, nb, id));   // Set 2 ist „gratis“, hängt aber evtl. an einem Knoten, der noch fehlt
    if (cost(next) <= st.avail && linked) { st.alloc.add(id); used = next; }
    else { due.push(id); st.later.add(id); }
  }
  st.used = cost(used); st.total = cost(all);
  // Als Nächstes: erst was jetzt fällig ist, dann was mit den nächsten Leveln dazukommt
  st.next = [...due, ...upcoming.sort((a, b) => a[0] - b[0]).map(([, id]) => id)].slice(0, 3);
  return st;
}

function setLevel(L) {
  TREE.level = L == null ? null : Math.max(1, Math.min(100, Math.round(L)));
  refreshTreeUI();
}

// Live-Level aus dem Spielprotokoll folgen
setInterval(() => {
  if (!TREE.follow || !canvas) return;
  const lv = typeof LOG !== 'undefined' ? LOG.state?.level : null;
  if (lv && lv !== TREE.level) setLevel(lv);
}, 3000);

function points(p) {
  let main = 0, asc = 0;
  const ws = [0, 0, 0];
  const nodes = (TREE.lines[planLine(p)] || TREE).nodes;
  for (const id of p.nodes) { if (nodes?.get(id)?.a) asc++; else if (wsOf(p, id)) ws[wsOf(p, id)]++; else main++; }
  return { main, asc, ws, total: main + Math.max(ws[1], ws[2]) };
}

/* ------------------------------------------------------------ Seite */
function treeShell(el) {
  el.innerHTML = `<div class="tree-page">
    <div class="tree-bar" id="tree-bar"></div>
    <div class="tree-wrap" id="tree-wrap">
      <canvas id="tree-canvas"></canvas>
      <div class="tree-tip" id="tree-tip" hidden></div>
      <div class="tree-msg" id="tree-msg"></div>
      <div class="at-tools tree-ws" id="tree-ws" hidden></div>
      <aside class="tree-side" id="tree-side"></aside>
      <div class="tree-zoom">
        <button class="icon-btn" data-action="tree-zoom" data-z="1.4" title="${L('Hineinzoomen', 'Zoom in')}">${icon('plus')}</button>
        <button class="icon-btn" data-action="tree-zoom" data-z="0.7" title="${L('Herauszoomen', 'Zoom out')}"><svg class="ic" viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>
        <button class="icon-btn" data-action="tree-fit" title="${L('Ganzen Baum zeigen', 'Show whole tree')}">${icon('target')}</button>
      </div>
    </div>
    <div class="tree-prio" id="tree-prio" hidden></div></div>`;
}

/* ------------------------------------------------------------ Notable-Reihenfolge (wie Mobalytics) */
const NODE_ICON = new Map();
/** Symbol eines Knotens als kleines Bild (aus den Sprites des Baums) */
function nodeIconURL(n) {
  if (!TREE.sprites || !n) return '';
  const ik = TREE.line + ':' + n.id;
  if (NODE_ICON.has(ik)) return NODE_ICON.get(ik);
  const size = ICON_SIZE[n.k] || ICON_SIZE.normal, px = 64, k = px / (1.5 * size);
  const c = document.createElement('canvas'); c.width = c.height = px;
  const keep = ctx;
  ctx = c.getContext('2d'); ctx.translate(px / 2, px / 2); ctx.scale(k, k);
  try { drawNodeDetailed({ ...n, x: 0, y: 0 }, true, KIND_R[n.k] || 26, false); } finally { ctx = keep; }
  const url = c.toDataURL('image/png');
  NODE_ICON.set(ik, url);
  return url;
}

function treePrio() {
  const el = $('#tree-prio');
  if (!el || !TREE.nodes) return;
  const p = currentPlan();
  const pick = (asc) => p.nodes.map((id) => TREE.nodes.get(id)).filter((n) => n && (n.k === 'notable' || n.k === 'keystone') && !!n.a === asc);
  const main = pick(false), asc = pick(true);
  el.hidden = !main.length && !asc.length;
  if (el.hidden) return;
  const btn = (n) => `<button class="tp-node k-${n.k} ${TREE.own ? (TREE.own.has(n.id) ? 'have' : 'miss') : ''} ${wsOf(p, n.id) ? `ws${wsOf(p, n.id)}` : ''}" data-action="tree-goto" data-id="${n.id}" data-prio="${n.id}" aria-label="${esc(n.n || '')}${TREE.own && !TREE.own.has(n.id) ? ` (${L('fehlt dir noch', 'still missing')})` : ''}">${nodeIconURL(n) ? `<img src="${nodeIconURL(n)}" alt="">` : `<span>${esc((n.n || '?')[0])}</span>`}</button>`;
  el.innerHTML = `${main.length ? `<span class="tp-label">${L('Notable-Reihenfolge', 'Notable priority')}</span><div class="tp-list">${main.map(btn).join('')}</div>` : ''}
    ${asc.length ? `<span class="tp-label">${L('Aszendenz', 'Ascendancy')}</span><div class="tp-list">${asc.map(btn).join('')}</div>` : ''}`;
}

function prioTip(btn) {
  let tip = $('#tp-tip');
  if (!btn) { if (tip) tip.hidden = true; return; }
  if (!tip) { tip = document.createElement('div'); tip.id = 'tp-tip'; tip.className = 'tp-tip'; document.body.appendChild(tip); }
  const n = TREE.nodes.get(btn.dataset.prio), p = currentPlan();
  const list = p.nodes.filter((id) => { const x = TREE.nodes.get(id); return x && (x.k === 'notable' || x.k === 'keystone') && !!x.a === !!n.a; });
  tip.innerHTML = `<div class="tp-tip-h"><i></i><b>${list.indexOf(n.id) + 1}. ${esc(n.n)}</b><i></i></div>
    <div class="tp-tip-s">${n.s.map((x) => esc(x).replace(/\n/g, '<br>')).join('<br>')}</div>
    <div class="tp-tip-f">${L(`Punkt ${p.nodes.indexOf(n.id) + 1} von ${p.nodes.length} im Plan · Klick: im Baum zeigen`, `Point ${p.nodes.indexOf(n.id) + 1} of ${p.nodes.length} in the plan · click: show in tree`)}</div>`;
  tip.hidden = false;
  const r = btn.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
  tip.style.left = Math.max(8, Math.min(r.left + r.width / 2 - tw / 2, innerWidth - tw - 8)) + 'px';
  tip.style.top = (r.top - th - 10 > 8 ? r.top - th - 10 : r.bottom + 10) + 'px';
}

function bindPrio() {
  const el = $('#tree-prio');
  if (!el) return;
  el.addEventListener('pointerover', (ev) => {
    const b = ev.target.closest('[data-prio]');
    if (!b || ev.pointerType === 'touch') return;   // Finger: Info-Feld (tree-goto)
    const p = currentPlan();
    TREE.upto = p.nodes.indexOf(b.dataset.prio) + 1; TREE.uptoId = b.dataset.prio;
    prioTip(b); draw();
  });
  el.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'touch') return; TREE.upto = TREE.uptoId = null; prioTip(null); draw(); });
}

function treeBar() {
  const bar = $('#tree-bar');
  if (!bar || !TREE.data) return;
  const p = currentPlan(), cls = planClass(p), pts = points(p), st = levelState(p);
  const lines = TREE.versions?.length ? TREE.versions : [{ line: TREE.line, label: TREE.data.src || TREE.line }];
  const old = TREE.embed && TREE.current && planLine(p) !== TREE.current;
  bar.innerHTML = `${TREE.embed ? (old ? `<button class="btn btn-sm tb-line" data-action="tree-convert" title="${esc(L(`Dieser Build nutzt den Baum ${lineLabel(planLine(p))} (seine Liga). Klick: auf den aktuellen Baum ${lineLabel(TREE.current)} umstellen`, `This build uses the ${lineLabel(planLine(p))} tree (its league). Click: switch to the current tree ${lineLabel(TREE.current)}`))}">${icon('tree')}${L('Baum', 'Tree')} ${esc(planLine(p))}</button>` : '') : `
`}
    <div class="tb-group">${TREE.embed ? '' : `<select class="select" data-change="tree-line" title="${L('Baum-Version (Liga)', 'Tree version (league)')}">${lines.map((v) => `<option value="${esc(v.line)}" ${v.line === TREE.line ? 'selected' : ''} title="${esc(v.label || '')}">${L('Baum', 'Tree')} ${esc(v.line)}</option>`).join('')}</select>`}${canEdit() ? `
      <select class="select" data-change="tree-class">${TREE.data.classes.map((c) => `<option value="${c.idx}" ${c.idx === p.cls ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <select class="select" data-change="tree-asc">${p.asc ? '' : `<option value="">${L('– keine –', '– none –')}</option>`}${cls.asc.map((a) => `<option value="${a.id}" ${a.id === p.asc ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>`
      : `<span class="tb-class">${esc(cls.name)}${p.asc ? ` · <b>${esc(cls.asc.find((a) => a.id === p.asc)?.name || '')}</b>` : ''}</span>`}
    </div>
    <label class="search tree-search">${icon('search')}<input id="tree-search" placeholder="${L('Knoten suchen …', 'Search nodes …')}" value="${esc(TREE.search)}" spellcheck="false">
      <span class="muted small" id="tree-count">${TREE.search.length > 1 ? TREE.results.length : ''}</span></label>
    <div class="tb-points">${TREE.level != null
      ? `${L('Level', 'Level')} <b>${TREE.level}</b> · <b>${st.used}</b>/${st.total} ${L('Punkte', 'points')}`
      : `<b>${pts.total}</b> ${L('Punkte', 'points')}`} · <b>${pts.asc}</b>/${ASC_POINTS} <span class="tb-w">${L('Aszendenz', 'Ascendancy')}</span></div>
    ${canEdit() ? `<button class="icon-btn" data-action="tree-reset" title="${L('Zurücksetzen', 'Reset')}">${icon('refresh')}</button>` : ''}
    ${TREE.own ? `<span class="gd-legend"><i></i>${L('fehlt dir noch', 'still missing')}: <b>${p.nodes.filter((id) => !TREE.own.has(id) && TREE.nodes.has(id)).length}</b></span>` : TREE.embed ? `<button class="btn btn-sm ${canEdit() ? 'btn-primary' : ''}" data-action="build-editmode" title="${canEdit() ? L('Bearbeiten beenden', 'Stop editing') : L('Knoten, Klasse und Aszendenz ändern', 'Change nodes, class and ascendancy')}">${canEdit() ? `${icon('check')}${L('Fertig', 'Done')}` : `${icon('edit')}${L('Bearbeiten', 'Edit')}`}</button>` : ''}
    <button class="icon-btn ${TREE.side ? 'on' : ''}" data-action="tree-side" title="${L('Seitenleiste', 'Sidebar')}">${icon('sidebar')}</button>${TREE.embed ? fullBtn() : ''}`;
  bar.classList.toggle('editing', TREE.embed && canEdit());
  const input = $('#tree-search', bar);
  input.addEventListener('input', () => { TREE.search = input.value; runSearch(); });
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); nextResult(ev.shiftKey ? -1 : 1); } });
}

function runSearch() {
  const p = currentPlan();
  const q = TREE.search.trim().toLowerCase();
  TREE.results = q.length < 2 ? [] : [...TREE.nodes.values()].filter((n) => visible(n, p) && n.k !== 'start'
    && (n.n.toLowerCase().includes(q) || n.s.some((s) => s.toLowerCase().includes(q)))).map((n) => n.id);
  TREE.resultIdx = -1;
  const c = $('#tree-count'); if (c) c.textContent = q.length > 1 ? TREE.results.length : '';
  draw();
}

function nextResult(dir) {
  if (!TREE.results.length) return;
  TREE.resultIdx = (TREE.resultIdx + dir + TREE.results.length) % TREE.results.length;
  const n = TREE.nodes.get(TREE.results[TREE.resultIdx]);
  TREE.view = { cx: n.x, cy: n.y, s: Math.max(TREE.view.s, 0.22) };
  draw();
}

function statSummary(ids) {
  const keystones = [], notables = [], sums = new Map();
  for (const id of ids) {
    const n = TREE.nodes.get(id);
    if (!n) continue;
    if (n.k === 'keystone') keystones.push(n); else if (n.k === 'notable') notables.push(n);
    if (n.k === 'keystone') continue;
    for (const line of n.s.flatMap((s) => s.split('\n'))) {
      const nums = line.match(/\d+(?:\.\d+)?/g) || [];
      const key = line.replace(/\d+(?:\.\d+)?/g, '#');
      const cur = sums.get(key) || { count: 0, vals: nums.map(() => 0) };
      cur.count++;
      if (cur.vals.length === nums.length) nums.forEach((v, i) => { cur.vals[i] += parseFloat(v); });
      sums.set(key, cur);
    }
  }
  const lines = [...sums.entries()].map(([key, v]) => {
    let i = 0;
    const text = v.vals.length ? key.replace(/#/g, () => +v.vals[i++].toFixed(2)) : key;
    return { text, count: v.count };
  }).sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));
  return { keystones, notables, lines };
}

function treeSide() {
  const side = $('#tree-side');
  if (!side || !TREE.data) return;
  side.hidden = !TREE.side;
  if (!TREE.side) return;
  const p = currentPlan(), st = levelState(p), tab = TREE.sideTab;
  const tabs = [['plan', TREE.embed ? L('Plan', 'Plan') : L('Level', 'Level')], ['stats', L('Werte', 'Stats')]];
  const scroll = side.scrollTop;
  side.innerHTML = `<div class="ts-head"><div class="seg ts-tabs">${tabs.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-action="tree-tab" data-tab="${k}">${l}</button>`).join('')}</div>
      <button class="icon-btn" data-action="tree-side" title="${L('Schließen', 'Close')}">${icon('x')}</button></div>
    ${tab === 'stats' ? sideStats(p, st) : sidePlan(p, st)}
    <p class="muted small ts-foot">${L('Datenstand', 'Data')}: ${TREE.data.src ? `${esc(TREE.data.src)} (${esc(TREE.data.srcDate)})` : esc(TREE.data.fetched)} · ${L('prüft automatisch auf neue Stände', 'checks for updates automatically')} · <a href="#" data-action="tree-refresh">${L('Baum aktualisieren', 'Update tree')}</a></p>`;
  side.scrollTop = scroll;
  const slider = $('#ts-level', side);
  // Beim Ziehen nur Zahl, Text, „Als Nächstes“ und Baum neu – der Schieber selbst bleibt (sonst reißt das Ziehen ab)
  slider?.addEventListener('input', () => {
    TREE.follow = false; TREE.level = +slider.value;
    const tmp = document.createElement('div');
    tmp.innerHTML = sidePlan(currentPlan(), levelState(currentPlan()));
    for (const id of ['ts-lvval', 'ts-lvinfo', 'ts-dyn']) { const a = $('#' + id, side), b = tmp.querySelector('#' + id); if (a && b) a.innerHTML = b.innerHTML; }
    treeBar(); draw();
  });
  const quest = $('#ts-quest', side);
  quest?.addEventListener('change', () => { D.settings.treeQuest = Math.max(0, Math.min(QUEST_MAX, +quest.value || 0)); persist(); refreshTreeUI(); });
}

const nodeLink = (id, extra = '') => {
  const n = TREE.nodes.get(id);
  return `<a href="#" class="ts-node k-${n.k}" data-action="tree-goto" data-id="${id}">${esc(n.n || id)}</a>${extra}`;
};

function sidePlan(p, st) {
  const liveLv = typeof LOG !== 'undefined' ? LOG.state?.level : null;
  const m = p.meta || {};
  const on = TREE.level != null;
  return `
    ${m.author || m.link || m.desc ? `<div class="ts-meta">${m.author ? `<div>${L('Von', 'By')} <b>${esc(m.author)}</b></div>` : ''}
      ${webLink(m.link) ? `<a href="${esc(webLink(m.link))}" target="_blank" rel="noopener">${esc(m.link.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48))}</a>` : ''}
      ${m.desc ? `<p class="muted small">${esc(m.desc)}</p>` : ''}</div>` : ''}
    <h4>${L('Level-Ansicht', 'Level view')}</h4>
    <div class="ts-level">
      <label class="toggle"><input type="checkbox" data-action="tree-levelmode" ${on ? 'checked' : ''}><span class="knob"></span>${L('Stand bei Level …', 'State at level …')}</label>
      ${on ? `<div class="ts-slider"><input type="range" id="ts-level" min="1" max="100" value="${TREE.level}"><b id="ts-lvval">${TREE.level}</b></div>
        <label class="ts-quest">${L('Questpunkte', 'Quest points')} <input type="number" id="ts-quest" min="0" max="${QUEST_MAX}" value="${D.settings.treeQuest || 0}"></label>
        <p class="muted small" id="ts-lvinfo">${L(`Bei Level ${TREE.level} hast du ${st.avail} Punkte (Level − 1 + Questpunkte). Der Plan wird in seiner Reihenfolge verteilt.`, `At level ${TREE.level} you have ${st.avail} points (level − 1 + quest points). The plan is spent in its order.`)}</p>` : ''}
      ${liveLv ? `<button class="btn btn-sm ${TREE.follow ? 'btn-primary' : ''}" data-action="tree-follow">${icon('activity')}${TREE.follow ? L(`Folgt deinem Charakter (Level ${liveLv})`, `Following your character (level ${liveLv})`) : L(`Mein Level aus dem Spiel (${liveLv})`, `My level from the game (${liveLv})`)}</button>` : ''}
    </div>
    <div id="ts-dyn">${on ? `<h4>${L('Als Nächstes', 'Next up')}</h4>
      ${st.next.length ? `<ol class="ts-next">${st.next.map((id) => `<li>${nodeLink(id, (inIv(ivOf(p, id), TREE.level) ? '' : lvText(ivOf(p, id))) + (p.notes?.[id] ? `<div class="muted small">${esc(p.notes[id])}</div>` : ''))}</li>`).join('')}</ol>`
        : `<p class="muted small">${L('Der Plan ist für dieses Level komplett.', 'The plan is complete for this level.')}</p>`}` : ''}
    ${p.gear && Object.keys(p.gear).length ? `<h4>${L('Ausrüstung', 'Equipment')} <a href="#" class="ts-more" data-action="${TREE.embed ? 'build-tab' : 'tree-tobuild'}" data-tab="gear">${L('ansehen', 'view')}</a></h4>${Object.entries(p.gear).filter(([, it]) => !on || inIv(it.lv, TREE.level)).map(([k, it]) => `<div class="ts-slot"><b>${esc(slotLabel(k))}</b>${it.name || it.base ? ` – <span class="r-${it.rarity}">${esc(it.name || it.base)}</span>` : ''}${lvText(it.lv)}${it.note ? `<div class="muted small">${esc(it.note)}</div>` : ''}</div>`).join('')}` : ''}
    </div>${!p.nodes.length ? `<p class="muted small">${TREE.embed
      ? isTouch() ? L('Tippe auf „Bearbeiten“, dann auf einen Knoten und auf „Skillen“ – der kürzeste Weg wird automatisch mitgenommen.', 'Tap “Edit”, then a node and “Allocate” – the shortest path is added automatically.')
        : L('Klicke auf „Bearbeiten“ und dann auf Knoten, um sie zu skillen – der kürzeste Weg wird automatisch mitgenommen. Erneuter Klick entfernt sie wieder.', 'Click “Edit”, then click nodes to allocate them – the shortest path is added automatically. Click again to remove.')
      : L('Zum Ausprobieren: Klasse wählen und auf Knoten klicken – der kürzeste Weg wird mitgenommen. Wird nicht als Build gespeichert; Builds legst du auf der Seite „Builds & Guides“ an.', 'To try things out: pick a class and click nodes – the shortest path is added. Not saved as a build; create builds on the “Builds & Guides” page.')}</p>` : ''}`;
}

function sideStats(p, st) {
  const ids = [...st.alloc], only = canEdit() ? 0 : TREE.wsMode;
  const sets = only ? [] : [1, 2].map((k) => [k, statSummary(ids.filter((id) => wsOf(p, id) === k))]).filter(([, s]) => s.notables.length || s.lines.length);   // Sets nie zusammenzählen: aktiv ist immer nur eins
  const { keystones, notables, lines } = statSummary(ids.filter((id) => !wsOf(p, id) || wsOf(p, id) === only));
  if (!keystones.length && !notables.length && !lines.length && !sets.length) return `<p class="muted small">${L('Noch nichts geskillt.', 'Nothing allocated yet.')}</p>`;
  return `${keystones.length ? `<h4>Keystones</h4>${keystones.map((n) => `<div class="ts-key">${esc(n.n)}</div>`).join('')}` : ''}
    ${notables.length ? `<h4>Notables (${notables.length})</h4><div class="ts-notables">${notables.map((n) => `<span>${esc(n.n)}</span>`).join('')}</div>` : ''}
    ${lines.length ? `<h4>${L('Werte', 'Stats')}</h4>${lines.map((l) => `<div class="ts-line">${esc(l.text)}${l.count > 1 ? ` <span class="muted">×${l.count}</span>` : ''}</div>`).join('')}` : ''}
    ${sets.map(([k, s]) => `<h4><i class="ws-dot ws${k}"></i>${L('Nur mit Waffenset', 'Only with weapon set')} ${k}</h4>${s.notables.length ? `<div class="ts-notables">${s.notables.map((n) => `<span>${esc(n.n)}</span>`).join('')}</div>` : ''}${s.lines.map((l) => `<div class="ts-line">${esc(l.text)}${l.count > 1 ? ` <span class="muted">×${l.count}</span>` : ''}</div>`).join('')}`).join('')}`;
}

function sideGems(p) {
  if (!p.skills?.length) return `<p class="muted small">${L('Dieser Plan enthält keine Gems. Gems kommen aus importierten Build-Dateien (z. B. von Mobalytics oder poe.ninja).', 'This plan has no gems. Gems come from imported build files (e.g. from Mobalytics or poe.ninja).')}</p>`;
  const on = TREE.level != null;
  const list = p.skills.filter((sk) => !on || inIv(sk.lv, TREE.level));
  if (!list.length) return `<p class="muted small">${L('Für dieses Level sind keine Gems geplant.', 'No gems planned for this level.')}</p>`;
  return list.map((sk) => `<div class="ts-gem"><div class="ts-gem-name">${esc(gemName(sk.id))}${lvText(sk.lv)}</div>
      ${sk.text ? `<div class="muted small">${esc(sk.text)}</div>` : ''}
      ${(sk.supports || []).filter((su) => !on || inIv(su.lv, TREE.level)).map((su) => `<div class="ts-support">${esc(gemName(su.id))}${lvText(su.lv)}${su.text ? `<div class="muted small">${esc(su.text)}</div>` : ''}</div>`).join('')}
    </div>`).join('');
}

const lvText = (ivs) => ivs?.length ? ` <span class="ts-lv">${ivs.map(([a, b]) => b >= 100 ? L(`ab ${a}`, `${a}+`) : `${a}–${b}`).join(', ')}</span>` : '';

/** Gem-Name aus der BaseItemTypes-ID: Metadata/Items/Gems/SkillGemEarthquake → Earthquake */
function gemName(id) {
  if (typeof ITEMDB !== 'undefined' && ITEMDB?.gems?.[id]) return ITEMDB.gems[id][0];
  const last = String(id).split('/').pop().replace(/^(Skill|Support|Spirit|Meta)Gem/, '').replace(/^Support/, '');
  return last.replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/([A-Z])([A-Z][a-z])/g, '$1 $2').replace(/_/g, ' ').trim() || id;
}


/** Waffensets oben links im Baum: beim Bearbeiten = womit wird geskillt, sonst = welches Set wird gezeigt */
function treeSets() {
  const el = $('#tree-ws');
  if (!el || !TREE.nodes) return;
  const p = currentPlan(), { main, ws } = points(p), edit = canEdit(), max = wsMax(p);
  el.hidden = !edit && !ws[1] && !ws[2];
  if (el.hidden) { TREE.wsMode = 0; return; }
  const tip = edit ? L(`Punkte, mit denen du skillst. Jedes Waffenset hat bis zu ${max}; derselbe Punkt gilt in beiden Sets und kostet nur einmal.`, `The points you allocate with. Each weapon set has up to ${max}; the same point counts for both sets and is only paid once.`)
    : L('Welches Waffenset ist aktiv?', 'Which weapon set is active?');
  const btn = (k, label) => `<button class="${TREE.wsMode === k ? 'on' : ''}" data-action="tree-ws" data-k="${k}">${k ? `<i class="ws-dot ws${k}"></i>` : ''}${label}</button>`;
  el.innerHTML = `<div class="seg" title="${esc(tip)}">${btn(0, edit ? `Normal <small>${main}</small>` : L('Beide Sets', 'Both sets'))}${[1, 2].map((k) => btn(k, `Set ${k} <small class="${ws[k] > max ? 'over' : ''}">${ws[k]}/${max}</small>`)).join('')}</div>`;
}

function refreshTreeUI() { treeSets(); treeBar(); treeSide(); treePrio(); nodeSheet(); draw(); }

/* ------------------------------------------------------------ Zeichnen */
let canvas, ctx, raf = 0, ro = null;

/** whole = ganzer Baum; sonst auf die geskillten Knoten (wie Mobalytics), wenn es genug sind */
function fitView(whole = false) {
  const p = currentPlan();
  const main = p.nodes.map((id) => TREE.nodes.get(id)).filter((n) => n && !n.a);
  const own = !whole && main.length >= 5 ? new Set([...main.map((n) => n.id), roots(p).start]) : null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const n of TREE.nodes.values()) {
    if (!visible(n, p) || (own && !own.has(n.id))) continue;
    x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x); y1 = Math.max(y1, n.y);
  }
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const m = own ? 1400 : 600;
  TREE.view = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: Math.min(w / (x1 - x0 + m), h / (y1 - y0 + m), 0.4) };
}

function draw() {
  if (!canvas || !TREE.nodes || raf) return;
  raf = requestAnimationFrame(() => { raf = 0; paint(); });
}

function paint() {
  if (!canvas) return;   // Seite schon gewechselt (Zeichnen war noch geplant)
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  if (!TREE.view) fitView();
  const { cx, cy, s } = TREE.view;
  const p = currentPlan(), { start, asc } = roots(p);
  let st = levelState(p);
  if (TREE.upto != null) st = { ...st, alloc: new Set(p.nodes.slice(0, TREE.upto)), later: new Set(), next: [] };   // Notable-Reihenfolge
  const alloc = st.alloc;
  const only = canEdit() ? 0 : TREE.wsMode;   // nur ein Waffenset zeigen
  const isOn = (id) => (alloc.has(id) && (!only || !wsOf(p, id) || wsOf(p, id) === only)) || id === start || id === asc;
  const tint = (id) => (canEdit() && preview.has(id) && !TREE.nodes.get(id).a ? TREE.wsMode : wsOf(p, id));
  const planned = (id) => st.later.has(id);
  const nextIdx = new Map(st.next.map((id, i) => [id, i + 1]));
  const preview = new Set(canEdit() && TREE.hover ? shortestPath(p, TREE.hover) || [] : []);
  const hits = new Set(TREE.results);
  if (TREE.uptoId) hits.add(TREE.uptoId);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  drawBackground(w, h, cx, cy, s);
  ctx.translate(w / 2, h / 2); ctx.scale(s, s); ctx.translate(-cx, -cy);
  const pad = 200 / s, vx0 = cx - w / 2 / s - pad, vx1 = cx + w / 2 / s + pad, vy0 = cy - h / 2 / s - pad, vy1 = cy + h / 2 / s + pad;
  const onScreen = (n) => n.x > vx0 && n.x < vx1 && n.y > vy0 && n.y < vy1;

  // Mitte: Klassen-/Aszendenz-Bild im Ring, darüber liegt der Aszendenz-Baum
  drawCenter(p, TREE.nodes.get(start));
  drawMasteries(p, alloc, onScreen);
  const hov = TREE.hover && TREE.nodes.get(TREE.hover);
  if (hov?.k === 'jewel' && !hov.a) drawJewelRadius(hov, s);

  // Verbindungen
  const have = (id) => !!TREE.own && (TREE.own.has(id) || id === start || id === asc);   // Guide: hat der eigene Build schon
  const groups = { off: [], ascOff: [], own: [], own1: [], own2: [], plan: [], plan1: [], plan2: [], on: [], on1: [], on2: [], pre: [], pre1: [], pre2: [] };
  for (const e of TREE.edges) {
    if (!visible(e.a, p) || !visible(e.b, p) || (!onScreen(e.a) && !onScreen(e.b))) continue;
    let g = isOn(e.a.id) && isOn(e.b.id) ? 'on' : (preview.has(e.a.id) || isOn(e.a.id)) && (preview.has(e.b.id) || isOn(e.b.id)) && (preview.has(e.a.id) || preview.has(e.b.id)) ? 'pre' : 'off';
    if (g === 'off' && (planned(e.a.id) || isOn(e.a.id)) && (planned(e.b.id) || isOn(e.b.id))) g = 'plan';
    if (g !== 'off') {   // Waffenset-Wege in ihrer Farbe; zwei verschiedene Sets hängen nicht zusammen
      const a = tint(e.a.id), b = tint(e.b.id);
      if (a && b && a !== b) g = 'off'; else { if (g === 'on' && have(e.a.id) && have(e.b.id)) g = 'own'; g += a || b || ''; }
    }
    groups[g === 'off' && e.a.a ? 'ascOff' : g].push(e);
  }
  const lw = Math.max(1.2 / s, 9);
  for (const [g, color, width] of [['off', '#2c323c', lw], ['ascOff', 'rgba(190,196,210,0.45)', lw], ['plan', 'rgba(214,168,78,0.35)', lw * 1.2], ['plan1', WS_COLOR[1] + '59', lw * 1.2], ['plan2', WS_COLOR[2] + '59', lw * 1.2],
    ['own', 'rgba(214,168,78,0.38)', lw * 1.2], ['own1', WS_COLOR[1] + '61', lw * 1.2], ['own2', WS_COLOR[2] + '61', lw * 1.2],
    ['pre', 'rgba(240,201,119,0.55)', lw * 1.3], ['pre1', WS_COLOR[1] + '8c', lw * 1.3], ['pre2', WS_COLOR[2] + '8c', lw * 1.3], ['on', '#d6a84e', lw * 1.5], ['on1', WS_COLOR[1], lw * 1.9], ['on2', WS_COLOR[2], lw * 1.9]]) {
    ctx.beginPath();
    for (const e of groups[g]) {
      if (e.cx != null) {
        const r = Math.hypot(e.a.x - e.cx, e.a.y - e.cy);
        const a1 = Math.atan2(e.a.y - e.cy, e.a.x - e.cx), a2 = Math.atan2(e.b.y - e.cy, e.b.x - e.cx);
        let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        ctx.moveTo(e.a.x, e.a.y); ctx.arc(e.cx, e.cy, r, a1, a1 + d, d < 0);
      } else { ctx.moveTo(e.a.x, e.a.y); ctx.lineTo(e.b.x, e.b.y); }
    }
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }

  // Knoten
  const detailed = s > 0.11 && TREE.sprites;
  for (const n of TREE.nodes.values()) {
    if (!visible(n, p) || !onScreen(n)) continue;
    const on = isOn(n.id), pre = preview.has(n.id);
    const r = KIND_R[n.k] || 26;
    const dim = on && n.k !== 'start' && have(n.id);
    if (dim) { ctx.save(); ctx.globalAlpha = .4; }
    if (detailed && n.k !== 'start') drawNodeDetailed(n, on || pre, r, pre && !on, dim ? .4 : 1);
    else if (n.k === 'start' && TREE.sprites?.ring) { /* Fassung im Ring */ }
    else {
      ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fillStyle = on ? WS_COLOR[wsOf(p, n.id)] || '#d6a84e' : pre ? '#8a7140' : n.k === 'start' ? '#1c2129' : '#232831';
      ctx.fill();
      ctx.lineWidth = Math.max(1.5 / s, n.k === 'normal' ? 5 : 8);
      ctx.strokeStyle = on ? WS_COLOR[wsOf(p, n.id)] || '#f0c977' : n.k === 'keystone' ? '#b98d44' : n.k === 'notable' ? '#8a7448' : n.a ? '#6d5a8f' : '#454c58';
      ctx.stroke();
    }
    if (TREE.own && on && !dim && n.k !== 'start' && !have(n.id)) {   // Guide: fehlt dem eigenen Build noch
      ctx.beginPath(); ctx.arc(n.x, n.y, r + 26, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(2 / s, 12); ctx.strokeStyle = MISS_COLOR; ctx.stroke();
    }
    if (planned(n.id) && !on) {   // kommt laut Plan später
      ctx.beginPath(); ctx.arc(n.x, n.y, r + 10, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(1.5 / s, 7); ctx.strokeStyle = 'rgba(214,168,78,0.55)'; ctx.stroke();
    }
    if (on && p.ws?.[n.id]) {      // Waffenset-Punkt
      ctx.beginPath(); ctx.arc(n.x, n.y, r + 12, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(2 / s, 9); ctx.strokeStyle = WS_COLOR[p.ws[n.id]] || '#fff'; ctx.stroke();
    }
    if (dim) ctx.restore();
    if (nextIdx.has(n.id)) {       // die nächsten Punkte, nummeriert
      ctx.beginPath(); ctx.arc(n.x, n.y, r + 18, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(2.5 / s, 12); ctx.strokeStyle = '#57e0c8'; ctx.stroke();
      const fs = Math.max(11 / s, 48);
      ctx.fillStyle = '#57e0c8'; ctx.font = `700 ${fs}px Segoe UI, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(nextIdx.get(n.id), n.x + r + 18 + fs * 0.6, n.y - r - 18 - fs * 0.3);
    }
    if (hits.has(n.id)) {
      ctx.beginPath(); ctx.arc(n.x, n.y, r + 22, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(2.5 / s, 12); ctx.strokeStyle = TREE.results[TREE.resultIdx] === n.id || n.id === TREE.uptoId ? '#ffffff' : '#4fc3f7'; ctx.stroke();
    }
    if (n.id === TREE.tap) {   // am Finger angetippt
      ctx.beginPath(); ctx.arc(n.x, n.y, r + 24, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(3 / s, 12); ctx.strokeStyle = '#ffffff'; ctx.stroke();
    }
    if (n.k === 'start') {
      const own = n.id === start;
      ctx.fillStyle = own ? '#f0c977' : '#6b717c';
      ctx.font = `600 ${Math.max(12 / s, 70)}px Segoe UI, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const names = TREE.data.classes.filter((c) => n.c?.includes(c.idx)).map((c) => c.name).join(' / ');
      // Name außerhalb des Rings, in Richtung des Startknotens
      const len = Math.hypot(n.x, n.y) || 1, off = 300 + Math.max(16 / s, 80);
      ctx.fillText(names, n.x + (n.x / len) * off, n.y + (n.y / len) * off);
    }
  }
}

/** Steinboden-Textur – wandert beim Verschieben mit */
function drawBackground(w, h, cx, cy, s) {
  const bg = TREE.sprites?.bg;
  if (!bg?.img.complete || !bg.img.naturalWidth) return;
  const sp = TREE.sprites;
  if (!sp.pattern) {
    const f = bg.frames['background:Background2']?.frame || Object.values(bg.frames)[0]?.frame;
    if (!f) return;
    const c = document.createElement('canvas'); c.width = f.w; c.height = f.h;
    c.getContext('2d').drawImage(bg.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
    sp.pattern = ctx.createPattern(c, 'repeat');
    sp.patternSize = f.w;
  }
  const t = sp.patternSize * 2;   // Kachel auf dem Bildschirm (px)
  const ox = ((w / 2 - cx * s * 0.25) % t + t) % t, oy = ((h / 2 - cy * s * 0.25) % t + t) % t;
  sp.pattern.setTransform(new DOMMatrix([2, 0, 0, 2, ox, oy]));
  ctx.save(); ctx.globalAlpha = 0.55; ctx.fillStyle = sp.pattern; ctx.fillRect(0, 0, w, h); ctx.restore();
}

/** Mastery-Muster hinter den Knotengruppen – leuchten, sobald ein Knoten der Gruppe geskillt ist */
function drawMasteries(p, alloc, onScreen) {
  const sp = TREE.sprites, list = TREE.data.masteries;
  if (!list || !sp?.mOff) return;
  for (const [x, y, img, group, lock] of list) {
    if (lock && lock !== p.asc) continue;
    const pt = { x, y };
    if (!onScreen(pt)) continue;
    const active = sp.mOn && group.some((id) => alloc.has(id));
    const sheet = active ? sp.mOn : sp.mOff;
    const f = sheet.frames[`${active ? 'masteryEffectActive' : 'masteryEffectInactive'}:${img}`]?.frame;
    if (!f) continue;
    const fw = f.w * RING_SCALE, fh = f.h * RING_SCALE;
    ctx.globalAlpha = active ? 0.95 : 0.5;
    ctx.drawImage(sheet.img, f.x, f.y, f.w, f.h, x - fw / 2, y - fh / 2, fw, fh);
  }
  ctx.globalAlpha = 1;
}

/** Juwelen-Sockel: Radien der Time-Lost-Juwelen (klein bis sehr groß) */
function drawJewelRadius(n, s) {
  const jr = TREE.sprites?.jr;
  const f = jr?.frames['jewelRadius:JewelCircle1']?.frame;
  const big = JEWEL_RADII[2][0];
  if (f) {
    ctx.globalAlpha = 0.35;
    ctx.drawImage(jr.img, f.x, f.y, f.w, f.h, n.x - big, n.y - big, big * 2, big * 2);
    ctx.globalAlpha = 1;
  }
  ctx.font = `600 ${Math.max(11 / s, 46)}px Segoe UI, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  for (const [r, label] of JEWEL_RADII) {
    ctx.beginPath(); ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(1.2 / s, 6); ctx.strokeStyle = 'rgba(126,200,255,0.55)'; ctx.stroke();
    ctx.fillStyle = 'rgba(126,200,255,0.85)'; ctx.fillText(label, n.x, n.y - r - 8);
  }
}

function drawNodeDetailed(n, active, r, previewOnly, alpha = 1) {
  const sp = TREE.sprites;
  const type = n.k === 'keystone' ? 'keystone' : n.k === 'notable' ? 'notable' : 'normal';
  const atlas = active ? sp.on : sp.off;
  const f = n.i && atlas.frames[`${type}${active ? 'Active' : 'Inactive'}:${n.i}`]?.frame;
  const size = ICON_SIZE[n.k] || ICON_SIZE.normal;
  if (f) {
    ctx.save(); ctx.beginPath(); ctx.arc(n.x, n.y, size / 2, 0, Math.PI * 2); ctx.clip();
    ctx.globalAlpha = previewOnly ? 0.7 : alpha;
    ctx.drawImage(atlas.img, f.x, f.y, f.w, f.h, n.x - size / 2, n.y - size / 2, size, size);
    ctx.restore();
  } else {
    ctx.beginPath(); ctx.arc(n.x, n.y, size / 2, 0, Math.PI * 2); ctx.fillStyle = active ? '#d6a84e' : '#232831'; ctx.fill();
  }
  const frameName = n.k === 'ascStart' ? 'AscendancyStartNode'
    : n.a ? (n.k === 'notable' ? `AscendancyFrameNotable${active ? 'Allocated' : 'Unallocated'}` : `AscendancyFrameNormal${active ? 'Allocated' : 'Unallocated'}`)
      : n.k === 'keystone' ? `KeystoneFrame${active ? 'Allocated' : 'Unallocated'}`
        : n.k === 'notable' ? `NotableFrame${active ? 'Allocated' : 'Unallocated'}`
          : n.k === 'jewel' ? `JewelFrame${active ? 'Allocated' : 'Unallocated'}`
            : active ? 'PSSkillFrameActive' : 'PSSkillFrame';
  const fr = sp.frame.frames[`frame:${frameName}`]?.frame;
  if (fr) {
    const fw = (n.k === 'ascStart' ? 2.2 : n.k === 'jewel' ? 1.6 : 1.42) * size;
    const fh = fw * (fr.h / fr.w);
    ctx.globalAlpha = previewOnly ? 0.75 : alpha;
    ctx.drawImage(sp.frame.img, fr.x, fr.y, fr.w, fr.h, n.x - fw / 2, n.y - fh / 2, fw, fh);
    ctx.globalAlpha = 1;
  }
}

/* ------------------------------------------------------------ Maus */
function nodeAt(mx, my) {
  const { cx, cy, s } = TREE.view;
  const x = (mx - canvas.clientWidth / 2) / s + cx, y = (my - canvas.clientHeight / 2) / s + cy;
  const p = currentPlan();
  let best = null, bestD = Infinity;
  for (const n of TREE.nodes.values()) {
    if (!visible(n, p) || n.k === 'start') continue;
    const d = Math.hypot(n.x - x, n.y - y), lim = Math.max((KIND_R[n.k] || 26) * 1.5, (byTouch() ? 20 : 10) / s);
    if (d < lim && d < bestD) { best = n; bestD = d; }
  }
  return best;
}

/** Name, Art, Werte und Notizen eines Knotens (Tooltip und Info-Feld) */
function nodeInfo(n, p) {
  const kind = { normal: L('Passiv', 'Passive'), notable: 'Notable', keystone: 'Keystone', jewel: L('Juwelen-Sockel', 'Jewel socket'), ascStart: L('Aszendenz-Start', 'Ascendancy start') }[n.k] || '';
  return `<div class="tt-name k-${n.k}">${esc(n.n || kind)}</div><div class="tt-kind">${kind}${n.a ? ` · ${esc(planClass(p).asc.find((a) => a.id === n.a)?.name || '')}` : ''}</div>
    ${n.s.length ? `<div class="tt-stats">${n.s.map((s) => esc(s).replace(/\n/g, '<br>')).join('<br>')}</div>` : ''}
    ${n.opt ? `<div class="tt-stats">${n.opt.map((o) => `<b>${esc(o.n)}</b>: ${o.s.map(esc).join(', ')}`).join('<br>')}</div>` : ''}
    ${n.f ? `<div class="tt-flavour">${esc(n.f)}</div>` : ''}
    ${n.k === 'jewel' && !n.a ? `<div class="tt-kind">${L('Kreise: Radius kleiner, mittlerer, großer und sehr großer Juwelen', 'Circles: small, medium, large and very large jewel radius')}</div>` : ''}
    ${p.notes?.[n.id] ? `<div class="tt-note">${esc(p.notes[n.id])}</div>` : ''}
    ${p.lv?.[n.id] || p.ws?.[n.id] ? `<div class="tt-kind">${p.lv?.[n.id] ? `${L('Level', 'Level')}${lvText(p.lv[n.id])}` : ''}${p.ws?.[n.id] ? ` · ${L('Waffenset', 'Weapon set')} ${p.ws[n.id]}` : ''}</div>` : ''}`;
}

/** Maus: Tooltip am Knoten; n = null schließt (Name bewusst nicht showTip – das ist das Tooltip-Fenster in builds.js, alle Skripte teilen sich die Namen) */
function hoverTip(n, mx, my) {
  const tip = $('#tree-tip');
  if (!n) { tip.hidden = true; return; }
  const p = currentPlan(), alloc = p.nodes.includes(n.id);
  const path = alloc ? null : shortestPath(p, n.id);
  tip.innerHTML = `${nodeInfo(n, p)}
    <div class="tt-hint">${n.k === 'ascStart' ? '' : !canEdit() ? L('Zum Ändern oben auf „Bearbeiten“ klicken', 'Click “Edit” above to make changes') : alloc ? L('Klick: entfernen', 'Click: remove') : path ? L(`Klick: skillen (+${path.length} ${path.length === 1 ? 'Punkt' : 'Punkte'})`, `Click: allocate (+${path.length} ${path.length === 1 ? 'point' : 'points'})`) : L('Nicht erreichbar', 'Not reachable')}</div>`;
  tip.hidden = false;
  const wrap = $('#tree-wrap').getBoundingClientRect();
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  tip.style.left = Math.min(mx + 18, wrap.width - tw - 8) + 'px';
  tip.style.top = Math.min(my + 18, wrap.height - th - 8) + 'px';
}

/** Finger: Info-Feld zum angetippten Knoten (TREE.tap) */
function nodeSheet() {
  const wrap = $('#tree-wrap'), n = TREE.tap && TREE.nodes?.get(TREE.tap), p = n && currentPlan();
  if (!n || !visible(n, p)) { TREE.tap = null; return infoSheet(wrap, 'tree', null); }
  const i = p.nodes.indexOf(n.id), on = i >= 0, edit = canEdit() && n.k !== 'ascStart', path = !on && edit ? shortestPath(p, n.id) : null;
  const state = on && TREE.own ? (TREE.own.has(n.id) ? L('Hat dein Build schon', 'Your build already has this') : L('Fehlt dir noch', 'Still missing in your build'))
    : on ? L(`Punkt ${i + 1} von ${p.nodes.length} im Plan`, `Point ${i + 1} of ${p.nodes.length} in the plan`) : TREE.embed && !canEdit() ? L('Nicht im Plan', 'Not in the plan') : edit && !path ? L('Von hier aus nicht erreichbar', 'Not reachable from here') : '';
  return infoSheet(wrap, 'tree', `${nodeInfo(n, p)}${state ? `<div class="tt-hint">${state}${TREE.upto != null ? L(' · der Baum zeigt den Stand bis hierher', ' · the tree shows the plan up to here') : ''}</div>` : ''}`,
    !edit ? '' : on ? `<button class="btn" data-action="tree-info-do">${icon('x')}${L('Entfernen', 'Remove')}</button>`
      : path ? `<button class="btn btn-primary" data-action="tree-info-do">${icon('plus')}${L(`Skillen (${path.length} ${path.length === 1 ? 'Punkt' : 'Punkte'})`, `Allocate (${path.length} ${path.length === 1 ? 'point' : 'points'})`)}</button>` : '');
}
/** id = null schließt; zoom = heranfliegen (aus der Notable-Reihenfolge oder Seitenleiste) */
function tapNode(id, zoom = false) {
  TREE.tap = TREE.hover = id; if (!zoom) TREE.upto = TREE.uptoId = null;
  const el = nodeSheet(), n = id && TREE.nodes.get(id);
  if (el && n) {
    showSheet(el);
    const v = clearOfSheet(canvas, TREE.view, n, el, zoom ? Math.max(TREE.view.s, 0.32) : TREE.view.s, zoom);
    if (v) flyTo(v.cx, v.cy, v.s, zoom ? 420 : 220);
  }
  draw();
}

function toggleNode(n) {
  const p = currentPlan();
  if (n.k === 'ascStart') return;
  if (!canEdit()) { toast(L('Nur ansehen – zum Ändern oben auf „Bearbeiten“ klicken.', 'View only – click “Edit” above to make changes.')); return; }
  if (p.nodes.includes(n.id)) {
    p.nodes = p.nodes.filter((id) => id !== n.id);
    prune(p);
  } else {
    const path = shortestPath(p, n.id);
    if (!path && TREE.wsMode && ['keystone', 'jewel'].includes(n.k)) { toast(L('Keystones und Juwelen-Sockel gehen nur mit normalen Punkten.', 'Keystones and jewel sockets can only be allocated with normal points.')); return; }
    if (!path) { toast(L('Dieser Knoten ist von deinen geskillten Knoten aus nicht erreichbar.', 'This node can’t be reached from your allocated nodes.')); return; }
    if (n.a && points(p).asc + path.length > ASC_POINTS) { toast(L(`Maximal ${ASC_POINTS} Aszendenz-Punkte.`, `At most ${ASC_POINTS} ascendancy points.`)); return; }
    const set = n.a ? 0 : TREE.wsMode, max = wsMax(p);
    if (set && points(p).ws[set] + path.length > max) { toast(L(`Waffenset ${set} hat höchstens ${max} Punkte – dafür bräuchte es ${points(p).ws[set] + path.length}.`, `Weapon set ${set} has at most ${max} points – this would need ${points(p).ws[set] + path.length}.`)); return; }
    p.nodes.push(...path);
    if (set) for (const id of path) (p.ws ||= {})[id] = set;
  }
  savePlan(p);
  refreshTreeUI();
}

function bindCanvas() {
  let drag = null;
  pinchZoom(canvas, zoomAt, () => { drag = null; });   // Handy: zwei Finger zoomen
  // Mittlere Maustaste: nur ziehen – Edge/Chrome-Autoscroll (Kreuz mit Pfeilen) unterdrücken
  canvas.addEventListener('mousedown', (ev) => { if (ev.button === 1) ev.preventDefault(); });
  canvas.addEventListener('auxclick', (ev) => ev.preventDefault());
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button === 1) ev.preventDefault();
    drag = { x: ev.clientX, y: ev.clientY, cx: TREE.view.cx, cy: TREE.view.cy, moved: false };
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener('pointermove', (ev) => {
    const r = canvas.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
    if (drag) {
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > TAP_SLOP(ev)) drag.moved = true;
      if (drag.moved) {
        TREE.view.cx = drag.cx - dx / TREE.view.s; TREE.view.cy = drag.cy - dy / TREE.view.s;
        hoverTip(null); if (ev.pointerType !== 'touch') TREE.hover = null; draw(); return;
      }
    }
    if (ev.pointerType === 'touch') return;   // Finger: Info-Feld statt Tooltip
    const n = nodeAt(mx, my);
    if ((n?.id || null) !== TREE.hover) { TREE.hover = n?.id || null; draw(); }
    canvas.style.cursor = n ? 'pointer' : 'grab';
    hoverTip(n, mx, my);
  });
  canvas.addEventListener('pointerup', (ev) => {
    if (drag && !drag.moved && ev.button === 0) {
      const r = canvas.getBoundingClientRect();
      const n = nodeAt(ev.clientX - r.left, ev.clientY - r.top);
      if (ev.pointerType === 'touch') tapNode(n?.id || null);   // erst ansehen, skillen über den Knopf im Info-Feld
      else { if (TREE.tap) tapNode(null); if (n) toggleNode(n); }
    }
    drag = null;
  });
  canvas.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'touch') return; TREE.hover = null; hoverTip(null); draw(); });
  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const r = canvas.getBoundingClientRect();
    zoomAt(ev.deltaY < 0 ? 1.18 : 1 / 1.18, ev.clientX - r.left, ev.clientY - r.top);
  }, { passive: false });
}

/** Kurz zum Punkt fliegen und heranzoomen (z. B. Klick in der Notable-Reihenfolge) */
let flyRaf = 0;
function flyTo(cx, cy, s, ms = 420) {
  const from = { ...TREE.view }, t0 = performance.now();
  cancelAnimationFrame(flyRaf);
  const step = (t) => {
    if (!canvas) return;
    const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 3);
    // Zoom logarithmisch, damit es gleichmäßig wirkt
    TREE.view = { cx: from.cx + (cx - from.cx) * e, cy: from.cy + (cy - from.cy) * e, s: Math.exp(Math.log(from.s) + (Math.log(s) - Math.log(from.s)) * e) };
    paint();
    if (k < 1) flyRaf = requestAnimationFrame(step);
  };
  flyRaf = requestAnimationFrame(step);
}

function zoomAt(f, mx = canvas.clientWidth / 2, my = canvas.clientHeight / 2) {
  const v = TREE.view;
  const wx = (mx - canvas.clientWidth / 2) / v.s + v.cx, wy = (my - canvas.clientHeight / 2) / v.s + v.cy;
  const s = Math.min(1.2, Math.max(0.015, v.s * f));
  TREE.view = { s, cx: wx - (mx - canvas.clientWidth / 2) / s, cy: wy - (my - canvas.clientHeight / 2) / s };
  draw();
}

/* ------------------------------------------------------------ Einbinden */
/** opts.embed: in der Build-Seite (ohne Plan-Auswahl; vorher TREE.planId setzen) */
async function mountTree(el, opts = {}) {
  TREE.embed = !!opts.embed; TREE.wsMode = 0; TREE.tap = null; TREE.own = opts.own || null;   // own: Knoten des eigenen Builds (Reiter „Guide“)
  treeShell(el);
  canvas = $('#tree-canvas', el); ctx = canvas.getContext('2d');
  const msg = $('#tree-msg', el);
  if (!TREE.versions) await loadVersions();
  const plan = TREE.embed ? D.trees.find((t) => t.id === TREE.planId) : null;
  const want = plan ? planLine(plan) : (sandbox().tv || TREE.current);
  if (!TREE.lines[want]) msg.innerHTML = `<span class="spinner"></span>${L(`Lade den offiziellen Passivbaum ${esc(lineLabel(want) || '')} … (beim ersten Mal einige Sekunden)`, `Loading the official passive tree ${esc(lineLabel(want) || '')} … (takes a few seconds the first time)`)}`;
  let ok = await ensureLine(want);
  if (!ok && !TREE.embed && want !== TREE.current) { sandbox().tv = TREE.current; ok = await ensureLine(TREE.current); }   // Betrachter: auf den neuesten ausweichen
  if (!canvas?.isConnected) return;   // inzwischen woanders hin gewechselt
  if (!ok) {
    msg.innerHTML = `<b>${L(`Baum ${esc(want || '')} konnte nicht geladen werden`, `Could not load the ${esc(want || '')} tree`)}</b><br>${esc(TREE.error || '')}
      ${plan && want !== TREE.current && TREE.current ? `<br><br><button class="btn btn-sm" data-action="tree-convert">${L(`Auf den aktuellen Baum ${esc(lineLabel(TREE.current))} umstellen`, `Switch to the current tree ${esc(lineLabel(TREE.current))}`)}</button>` : ''}`;
    return;
  }
  msg.innerHTML = '';
  bindCanvas(); bindPrio();
  ro = new ResizeObserver(() => draw()); ro.observe(canvas);
  if (!TREE.view) fitView();
  runSearch();
  refreshTreeUI();
}

PAGES.tree = {
  full: true,
  mount: mountTree,
  update: () => { if (TREE.data && !TREE.error) refreshTreeUI(); },
  unmount: unmountTree,
};
function unmountTree() { ro?.disconnect(); ro = null; canvas = null; ctx = null; TREE.embed = false; TREE.upto = TREE.uptoId = TREE.tap = TREE.hover = null; prioTip(null); $('#tree-tip')?.setAttribute('hidden', ''); }

Object.assign(ACTIONS, {
  'tree-zoom': (a) => zoomAt(parseFloat(a.dataset.z)),
  'tree-fit': () => { fitView(true); draw(); },
  'tree-side': () => { TREE.side = !TREE.side; treeSide(); treeBar(); },
  'tree-tab': (a) => { TREE.sideTab = a.dataset.tab; treeSide(); },
  'tree-tobuild': (a) => { BUILDS.tab = tabOf(a.dataset.tab); BUILDS.slot = null; setView({ type: 'builds', id: currentPlan().id }); scrollToPart(a.dataset.tab); },
  'tree-levelmode': (a) => { TREE.follow = false; setLevel(a.checked ? (TREE.level ?? (typeof LOG !== 'undefined' && LOG.state?.level) ?? 1) : null); },
  'tree-follow': () => { TREE.follow = !TREE.follow; if (TREE.follow) setLevel(LOG.state?.level || 1); else refreshTreeUI(); },
  'tree-goto': (a) => {
    const n = TREE.nodes.get(a.dataset.id);
    if (!n) return;
    if (!byTouch()) { flyTo(n.x, n.y, Math.max(TREE.view.s, 0.32)); return; }
    if (TREE.side && canvas.clientWidth < 700) { TREE.side = false; treeSide(); treeBar(); }   // verdeckt sonst den Baum
    const i = a.dataset.prio ? currentPlan().nodes.indexOf(n.id) : -1;
    TREE.upto = i >= 0 ? i + 1 : null; TREE.uptoId = i >= 0 ? n.id : null;
    tapNode(n.id, true);
  },
  'tree-info-x': () => tapNode(null),
  'tree-info-do': () => { const n = TREE.nodes.get(TREE.tap); TREE.upto = TREE.uptoId = null; if (n) toggleNode(n); },
  'tree-reset': () => {
    const p = currentPlan();
    if (!p.nodes.length) return;
    if (p === TREE.sb) {   // Betrachter: kein Build, einfach leeren (mit Rückgängig)
      const before = [...p.nodes], ws = p.ws;
      p.nodes = []; delete p.ws; savePlan(p); refreshTreeUI();
      toast(L('Zurückgesetzt', 'Reset'), { label: L('Rückgängig', 'Undo'), fn: () => { p.nodes = before; if (ws) p.ws = ws; savePlan(p); refreshTreeUI(); } });
      return;
    }
    askConfirm({ title: L('Passivbaum zurücksetzen?', 'Reset passive tree?'), ok: L('Zurücksetzen', 'Reset'),
      text: L(`Alle ${p.nodes.length} geskillten Knoten von „${p.name}“ werden entfernt.`, `All ${p.nodes.length} allocated nodes of “${p.name}” will be removed.`) },
    () => undoable(L('Plan zurückgesetzt', 'Plan reset'), () => { const b = currentPlan(); b.nodes = []; delete b.ws; }));
  },
  'tree-ws': (a) => { TREE.wsMode = +a.dataset.k; refreshTreeUI(); },
  // Build aus einer älteren Liga auf den aktuellen Baum umstellen (fehlende Knoten raus, Lücken schließen)
  'tree-convert': () => {
    const p = TREE.embed && D.trees.find((t) => t.id === TREE.planId);
    if (!p || !TREE.current || planLine(p) === TREE.current) return;
    if (p.meta?.src?.url) { editBuild(p); return; }   // poe.ninja-Charakter → nur eine Kopie ändern
    askConfirm({ title: L(`Auf Baum ${lineLabel(TREE.current)} umstellen?`, `Switch to tree ${lineLabel(TREE.current)}?`), ok: L('Umstellen', 'Switch'), danger: false,
      text: L(`„${p.name}“ nutzt den Baum ${lineLabel(planLine(p))}. Knoten, die es im neuen Baum nicht mehr gibt, fallen weg; Lücken werden über den kürzesten Weg geschlossen. Tipp: vorher im Drei-Punkte-Menü duplizieren, dann bleibt die alte Fassung erhalten.`,
        `“${p.name}” uses the ${lineLabel(planLine(p))} tree. Nodes that no longer exist are dropped; gaps are closed via the shortest path. Tip: duplicate it first (three-dot menu) to keep the old version.`) },
    async () => {
      if (!await ensureLine(TREE.current)) { toast(TREE.error || L('Baum nicht verfügbar', 'Tree not available')); return; }
      const before = JSON.parse(JSON.stringify(p));
      p.tv = TREE.current;
      const r = adaptPlan(p);
      savePlan(p); fitView(); runSearch(); refreshTreeUI();
      if (typeof renderBuilds === 'function') renderBuilds();
      toast(L(`Auf Baum ${lineLabel(TREE.current)} umgestellt.`, `Switched to tree ${lineLabel(TREE.current)}.`)
        + (r.removed ? L(` ${r.removed} Knoten gibt es nicht mehr.`, ` ${r.removed} nodes no longer exist.`) : '')
        + (r.added ? L(` ${r.added} Knoten ergänzt.`, ` ${r.added} nodes added.`) : ''), { ms: 9000, label: L('Rückgängig', 'Undo'), fn: async () => {
        const q = D.trees.find((t) => t.id === before.id);   // nach einem Abgleich ist es ein anderes Objekt
        if (!q) return;
        Object.keys(q).forEach((k) => delete q[k]); Object.assign(q, before); savePlan(q);
        await ensureLine(planLine(q)); fitView(); refreshTreeUI(); if (typeof renderBuilds === 'function') renderBuilds();
      } });
    });
  },
  'tree-refresh': async () => {
    toast(L('Lade aktuellen Baum von GitHub …', 'Downloading the latest tree from GitHub …'));
    await loadTree(true);
    if (TREE.error) toast(TREE.error); else { refreshTreeUI(); toast(L('Baum aktualisiert', 'Tree updated')); }
  },
});

document.addEventListener('change', async (ev) => {
  const t = ev.target.dataset?.change;
  if (!t?.startsWith('tree-')) return;
  const p = currentPlan();
  if (t === 'tree-line') {   // Betrachter: anderen Baum (andere Liga) ansehen
    const line = ev.target.value;
    $('#tree-msg') && ($('#tree-msg').innerHTML = `<span class="spinner"></span>${L('Lade Baum …', 'Loading tree …')}`);
    if (!await ensureLine(line)) { if ($('#tree-msg')) $('#tree-msg').innerHTML = ''; toast(TREE.error || L('Baum nicht verfügbar', 'Tree not available')); ensureLine(p.tv); refreshTreeUI(); return; }
    if ($('#tree-msg')) $('#tree-msg').innerHTML = '';
    p.tv = line; sandbox(); adaptPlan(p); savePlan(p); fitView();
  }
  if (t === 'tree-class') {
    p.cls = +ev.target.value; p.asc = planClass(p).asc[0]?.id || null; prune(p); savePlan(p); fitView();
  }
  if (t === 'tree-asc') { p.asc = ev.target.value || null; prune(p); savePlan(p); }
  runSearch(); refreshTreeUI();
});
