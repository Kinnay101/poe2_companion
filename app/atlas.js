'use strict';
/* Atlas-Baum von PoE2: Hauptbaum + Unterbäume der Liga-Mechaniken (Breach, Delirium, Ritual, …).
   Daten aus den Spieldateien (RePoE), Bilder von poe2db – beides über den eigenen Server zwischengespeichert. */
(() => {
  const A = { data: null, error: null, nodes: null, adj: null, edges: null, trees: [], planId: null, view: null, hover: null,
    search: '', results: [], resultIdx: -1, side: !matchMedia('(max-width: 760px)').matches, img: {}, masters: [], masterNames: [], masterTab: 0,
    embed: false, edit: false };   // edit: nur im Bearbeiten-Modus lassen sich Knoten, Optionen und Meister ändern   // embed: in der Build-Seite (ohne Plan-Auswahl; Import ersetzt den verknüpften Plan)
  const MASTER_PICKS = 4;
  /** Atlas-Meister wie im Spiel: Reihenfolge der Meister und Lage ihrer 12 Punkte (4 Reihen zu 3, von links nach rechts; Zahl = <Meister>Keystone<n>).
   *  Die Daten kennen nur die Reihe, nicht die Lage darin – abgelesen an Bildern aus dem Spiel, siehe CLAUDE.md. */
  const MASTER_GRID = {
    Doryani: [3, 1, 2, 5, 4, 6, 8, 9, 7, 12, 10, 11],
    Hilda: [1, 2, 3, 5, 4, 6, 9, 7, 8, 11, 12, 10],
    Jado: [3, 2, 1, 5, 6, 4, 7, 9, 8, 12, 10, 11],
  };
  const masterShort = (m) => m.split(/['’ ]/)[0];
  const byGame = (order, x) => { const i = order.indexOf(x); return i < 0 ? 99 : i; };   // Unbekanntes hinten
  const SIZE = { normal: 54, notable: 80, keystone: 110, jewel: 64 };
  const FRAME = { normal: 1.55, notable: 1.6, keystone: 1.5, jewel: 1.55 };
  const TREE_NAMES = { main: ['Hauptbaum', 'Main tree'] };
  const treeOf = (n) => n.sub || 'main';
  const treeLabel = (t) => TREE_NAMES[t] ? L(...TREE_NAMES[t]) : t;

  /* ---------------------------------------------------------- Laden */
  /* Atlas-Linien wie beim Passivbaum: eine Linie = Hauptversion = Liga („0.5“, „1.0“). Jeder Plan hat `tv`; fehlt es,
     stammt er aus der Zeit vor 1.0 (LEGACY). A.lines[linie] = vorbereitete Daten, useLine() macht eine Linie aktiv. */
  const LEGACY = '0.5';
  const PER_LINE = ['data', 'masters', 'masterNames', 'nodes', 'adj', 'edges', 'trees', 'mtrees', 'mnodes'];
  A.lines = {}; A.line = null; A.current = null; A.versions = null;
  const planLine = (p) => p?.tv || (p === A.sb ? A.current : LEGACY) || A.current;
  const lineLabel = (l) => `${L('Atlas', 'Atlas')} ${l}`;
  async function loadVersions() {
    try {
      const r = await fetch('api/atlas/versions'), j = await r.json();
      if (r.ok) { A.current = j.current; A.versions = j.lines || []; }
    } catch { /* offline: nur was schon da ist */ }
    A.versions ||= [];
  }
  async function fetchLine(line, refresh = false) {
    const q = [line && line !== A.current ? `v=${encodeURIComponent(line)}` : '', refresh ? 'refresh=1' : ''].filter(Boolean).join('&');
    const r = await fetch('api/atlas' + (q ? '?' + q : '')), j = await r.json();
    if (!r.ok) throw new Error(j.error);
    if (!A.current && j.line) A.current = j.line;
    prepare(j);
    const key = line || j.line;
    A.lines[key] = Object.fromEntries(PER_LINE.map((k) => [k, A[k]]));
    A.line = key;
    // Pläne dieser Linie an einen neuen Stand anpassen (fehlende Knoten raus) – nie Pläne einer anderen Linie
    for (const p of D.atlas || []) if (planLine(p) === key) p.nodes = p.nodes.filter((id) => A.nodes.has(id));
    if (A.sb && planLine(A.sb) === key) A.sb.nodes = A.sb.nodes.filter((id) => A.nodes.has(id));
  }
  function useLine(line) { if (A.line !== line) A.tap = A.hover = null; Object.assign(A, A.lines[line]); A.line = line; }
  async function ensureLine(line) {
    A.error = null;
    try {
      if (!line || !A.lines[line]) await fetchLine(line);
      useLine(line || A.line);
      return true;
    } catch (err) { A.error = err.message; return false; }
  }
  /** Linie für einen neuen Plan: die des Builds (falls es den Atlas dieser Liga gibt), sonst die aktuelle */
  const lineFor = (l) => { const ls = (A.versions || []).map((v) => v.line); return l && (ls.includes(l) || !ls.length) ? l : (A.current || l || LEGACY); };
  loadVersions();   // gleich beim Start: neue Pläne brauchen die aktuelle Linie

  function prepare(data) {
    A.data = data;
    const gridPos = (m) => byGame(MASTER_GRID[masterShort(m.master)] || [], +(/(\d+)$/.exec(m.icon) || [])[1]);
    // Atlas-Meister gibt es erst seit 0.5 (poe2db hat nur die aktuellen, auch für ältere Linien)
    A.masters = (parseFloat(data.line) < 0.5 ? [] : data.masters || []).map((m) => ({ ...m, s: m.s.filter((t) => !/\[[-\d, ]+\]$/.test(t)) }))   // interne Werte ohne Spieltext („… [100]“) weglassen
      .sort((a, b) => a.tier - b.tier || gridPos(a) - gridPos(b));
    A.masterNames = [...new Set(A.masters.map((m) => m.master))].sort((a, b) => byGame(Object.keys(MASTER_GRID), masterShort(a)) - byGame(Object.keys(MASTER_GRID), masterShort(b)));
    A.nodes = new Map(Object.entries(data.nodes).map(([id, n]) => [id, { ...n, id }]));
    A.adj = new Map([...A.nodes.keys()].map((id) => [id, new Set()]));
    A.edges = data.edges.map(([a, b, cx, cy]) => {
      A.adj.get(a).add(b); A.adj.get(b).add(a);
      return { a: A.nodes.get(a), b: A.nodes.get(b), cx: cx ?? null, cy: cy ?? null };
    });
    // Bäume: Hauptbaum zuerst, dann Unterbäume; Mittelpunkt/Ausdehnung für Hintergrund und Sprung
    const box = {};
    for (const n of A.nodes.values()) {
      const t = treeOf(n), b = (box[t] ||= [Infinity, Infinity, -Infinity, -Infinity]);
      b[0] = Math.min(b[0], n.x); b[1] = Math.min(b[1], n.y); b[2] = Math.max(b[2], n.x); b[3] = Math.max(b[3], n.y);
    }
    const sub = Object.fromEntries((data.subtrees || []).map((s) => [s.id, s]));
    A.trees = ['main', ...Object.keys(sub)].filter((t) => box[t]).map((t) => {
      const b = box[t];
      return { id: t, root: t === 'main' ? [...A.nodes.values()].find((n) => n.k === 'root' && !n.sub)?.id : sub[t].root,
        bg: sub[t]?.bg, image: sub[t]?.image, cx: (b[0] + b[2]) / 2, cy: (b[1] + b[3]) / 2, w: b[2] - b[0], h: b[3] - b[1] };
    });
    // Höchstpunkte = alle Knoten des Bereichs (stimmt bei den Mechaniken mit den bekannten Zahlen überein: Breach 32, Delirium 31,
    // Ritual 36, Abyss 35); im Hauptbaum gibt es weniger Punkte als Knoten → KNOWN_MAX
    for (const t of A.trees) t.max = KNOWN_MAX[data.line]?.[t.id] || [...A.nodes.values()].filter((n) => treeOf(n) === t.id && usable(n) && n.k !== 'root').length;
    layout();
  }

  /** Unterbäume ordentlich anordnen: links/rechts vom Hauptbaum je eine Spalte, alle Rahmen gleich groß, mit Abstand
   *  (in den Daten liegen sie so dicht, dass sich die Rahmen überlappen). Verschiebt Knoten und Bogen-Mittelpunkte. */
  const PAD = 240, TOP = 320, GAP = 200;
  /** Höchstpunkte im Hauptbaum laut Guides (12/2026; nicht aus den Spieldaten): 1.0 = 75 von 80 Knoten, 0.5 = 301 von 336 */
  const KNOWN_MAX = { '1.0': { main: 75 }, '0.5': { main: 301 } };
  function layout() {
    A.mtrees = []; A.mnodes = new Map();
    const main = A.trees.find((t) => t.id === 'main'), subs = A.trees.filter((t) => t.id !== 'main');
    if (!main) return;
    main.frame = [main.cx - main.w / 2 - PAD, main.cy - main.h / 2 - PAD - TOP, main.cx + main.w / 2 + PAD, main.cy + main.h / 2 + PAD];
    if (!subs.length) return;
    const W = Math.max(...subs.map((t) => t.w)), H = Math.max(...subs.map((t) => t.h));
    const fw = W + 2 * PAD, fh = H + 2 * PAD + TOP;
    // Seite nach der ursprünglichen Lage (links/rechts vom Hauptbaum), dann ausgleichen – in älteren Atlanten liegen die
    // Unterbäume teils im Hauptbaum oder alle auf einer Seite; die Spalten kommen immer neben den Rahmen des Hauptbaums.
    const left = subs.filter((t) => t.cx < main.cx).sort((a, b) => a.cy - b.cy);
    const right = subs.filter((t) => t.cx >= main.cx).sort((a, b) => a.cy - b.cy);
    while (left.length - right.length > 1) right.push(left.splice(left.reduce((m, t, i) => (t.cx > left[m].cx ? i : m), 0), 1)[0]);
    while (right.length - left.length > 1) left.push(right.splice(right.reduce((m, t, i) => (t.cx < right[m].cx ? i : m), 0), 1)[0]);
    const shift = {}, mw = A.masterNames.length ? layoutMasters(main, fh) : 0;
    for (const [side, colX] of [[left, main.frame[0] - GAP * 2 - fw / 2 - (mw && mw + GAP)], [right, main.frame[2] + GAP * 2 + fw / 2]]) {
      side.sort((a, b) => a.cy - b.cy);
      let y = main.cy - (side.length * fh + (side.length - 1) * GAP) / 2;
      for (const t of side) {
        const cy = y + TOP + PAD + H / 2;   // Mitte des Bereichs unter der Überschrift
        shift[t.id] = [colX - t.cx, cy - t.cy];
        t.frame = [colX - fw / 2, y, colX + fw / 2, y + fh];
        t.cx = colX; t.cy = cy;
        y += fh + GAP;
      }
    }
    for (const n of A.nodes.values()) { const d = shift[treeOf(n)]; if (d) { n.x += d[0]; n.y += d[1]; } }
    for (const e of A.edges) { const d = shift[treeOf(e.a)]; if (d && e.cx != null) { e.cx += d[0]; e.cy += d[1]; } }
  }

  /** Atlas-Meister als eigene Felder direkt links neben dem Hauptbaum, untereinander, die Punkte im Raster wie im Spiel. Gibt die Breite zurück. */
  function layoutMasters(main, fh) {
    const M = 130, SP = 95, tile = (fh - TOP - 2 * M - 3 * SP) / 4, mw = 3 * tile + 2 * SP + 2 * M;
    const x1 = main.frame[0] - GAP * 2, x0 = x1 - mw;
    let y = main.cy - (A.masterNames.length * fh + (A.masterNames.length - 1) * GAP) / 2;
    for (const master of A.masterNames) {
      const t = { id: 'm|' + master, master, tile, max: MASTER_PICKS, cx: (x0 + x1) / 2, cy: y + TOP + (fh - TOP) / 2, w: mw, h: fh - TOP, frame: [x0, y, x1, y + fh] };
      A.mtrees.push(t);
      for (const tier of [1, 2, 3, 4]) A.masters.filter((m) => m.master === master && m.tier === tier).forEach((m, col) => {
        const id = `m|${master}|${m.name}`;
        A.mnodes.set(id, { id, m, n: m.name, s: m.s, x: x0 + M + tile / 2 + col * (tile + SP), y: y + TOP + M + tile / 2 + (tier - 1) * (tile + SP), tile });
      });
      y += fh + GAP;
    }
    return mw;
  }
  const nodeOf = (id) => A.nodes?.get(id) || A.mnodes?.get(id);

  function img(path) {
    if (!path) return null;
    let im = A.img[path];
    if (!im) {
      im = A.img[path] = new Image();
      im.onload = () => draw();
      im.src = `atlas-art/${path}.webp`;
    }
    return im.complete && im.naturalWidth ? im : null;
  }

  /* ---------------------------------------------------------- Pläne */
  /** Seite „Atlas-Baum“ = freier Betrachter wie „Skill Tree“: immer klickbar, Stand nur im localStorage (kein Plan).
   *  Gespeicherte Pläne gibt es nur in Builds und Einträgen (eingebettet, ändern nach „Bearbeiten“). */
  const SB_KEY = 'poe2c-atlasview';
  function sandbox() {
    if (!A.sb) {
      try { A.sb = JSON.parse(localStorage.getItem(SB_KEY) || 'null'); } catch { /* egal */ }
      if (!A.sb) {   // erster Start: den größten Plan übernehmen, der an nichts hängt (früher auf dieser Seite angelegt)
        const used = new Set([...(D.trees || []).map((t) => t.atlas), ...(D.entries || []).map((e) => e.atlas)]);
        const free = (D.atlas || []).filter((a) => !used.has(a.id)).sort((a, b) => b.nodes.length - a.nodes.length)[0];
        A.sb = free ? JSON.parse(JSON.stringify({ tv: planLine(free), nodes: free.nodes, opts: free.opts, masters: free.masters, master: free.master })) : {};
      }
      A.sb.name = L('Atlas', 'Atlas'); A.sb.nodes ||= []; A.sb.opts ||= {}; A.sb.masters ||= {};
      if (!A.sb.master) delete A.sb.master;
    }
    return A.sb;
  }
  const editing = () => !A.embed || A.edit;
  /** Änderung speichern: Betrachter → localStorage, Plan → Datei */
  function save(p) {
    if (p === A.sb) { const { name, ...rest } = p; localStorage.setItem(SB_KEY, JSON.stringify(rest)); return; }
    p.updated = now(); persist();
  }
  /** Änderung mit „Rückgängig“ (nur dieser Plan) */
  function change(msg, fn) {
    const p = plan(), before = JSON.stringify(p);
    fn(p); save(p); refresh();
    toast(msg, { label: L('Rückgängig', 'Undo'), fn: async () => {
      const q = p === A.sb ? p : D.atlas.find((a) => a.id === p.id);   // nach einem Abgleich ist es ein anderes Objekt
      if (!q) return;
      for (const k of Object.keys(q)) delete q[k];
      Object.assign(q, JSON.parse(before)); save(q); await relineRefresh();
    } });
  }

  function plan() {
    if (!A.embed) return sandbox();
    let p = D.atlas.find((t) => t.id === A.planId) || D.atlas[0];
    if (!p) { p = { id: uid(), name: L('Mein Atlas', 'My atlas'), tv: lineFor(null), nodes: [], updated: now() }; D.atlas.push(p); persist(); }
    A.planId = p.id;
    p.opts ||= {}; p.masters ||= {};
    return p;
  }
  const rootOf = (t) => A.trees.find((x) => x.id === t)?.root;
  const usable = (n) => n && n.k !== 'deco';

  function shortestPath(p, target) {
    const t = A.nodes.get(target);
    if (!usable(t) || t.k === 'root' || p.nodes.includes(target)) return null;
    const tree = treeOf(t), root = rootOf(tree);
    const start = [root, ...p.nodes.filter((id) => treeOf(A.nodes.get(id)) === tree)];
    const prev = new Map(start.map((id) => [id, null])), queue = [...start], alloc = new Set(start);
    while (queue.length) {
      const cur = queue.shift();
      if (cur === target) break;
      for (const nb of A.adj.get(cur) || []) {
        const n = A.nodes.get(nb);
        if (prev.has(nb) || !usable(n) || treeOf(n) !== tree || (n.k === 'root' && nb !== root)) continue;
        prev.set(nb, cur); queue.push(nb);
      }
    }
    if (!prev.has(target)) return null;
    const path = [];
    for (let c = target; c && !alloc.has(c); c = prev.get(c)) path.push(c);
    return path.reverse();
  }

  function prune(p) {
    const keep = new Set(), alloc = new Set(p.nodes);
    const queue = A.trees.map((t) => t.root).filter(Boolean);
    while (queue.length) {
      const cur = queue.shift();
      for (const nb of A.adj.get(cur) || []) if (alloc.has(nb) && !keep.has(nb)) { keep.add(nb); queue.push(nb); }
    }
    p.nodes = p.nodes.filter((id) => keep.has(id));
    for (const id of Object.keys(p.opts || {})) if (!keep.has(id)) delete p.opts[id];
  }

  const pointsByTree = (p) => {
    const c = Object.fromEntries(A.trees.map((t) => [t.id, 0]));
    for (const id of p.nodes) { const n = A.nodes.get(id); if (n) c[treeOf(n)]++; }
    return c;
  };

  /* ---------------------------------------------------------- Seite */
  let canvas, ctx, raf = 0, ro = null;
  const $a = (s) => document.querySelector(s);

  function shell(el) {
    el.innerHTML = `<div class="tree-page">
      <div class="tree-bar" id="at-bar"></div>
      <div class="tree-wrap" id="at-wrap">
        <canvas id="at-canvas"></canvas>
        <div class="tree-tip" id="at-tip" hidden></div>
        <div class="tree-msg" id="at-msg"></div>
        <aside class="tree-side" id="at-side"></aside>
        <div class="at-tools" id="at-tools" hidden></div>
        <div class="tree-zoom">
          <button class="icon-btn" data-action="atlas-zoom" data-z="1.4" title="${L('Hineinzoomen', 'Zoom in')}">${icon('plus')}</button>
          <button class="icon-btn" data-action="atlas-zoom" data-z="0.7" title="${L('Herauszoomen', 'Zoom out')}"><svg class="ic" viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button>
          <button class="icon-btn" data-action="atlas-fit" title="${L('Ganzen Baum zeigen', 'Show whole tree')}">${icon('target')}</button>
        </div>
      </div></div>`;
  }

  function bar() {
    const el = $a('#at-bar');
    if (!el || !A.data) return;
    const p = plan(), pts = pointsByTree(p);
    el.innerHTML = A.embed ? `
      <div class="tb-group">
        <button class="icon-btn" data-action="atlas-import" title="${L('Code einfügen', 'Paste code')}">${icon('download')}</button>
        <button class="icon-btn" data-action="atlas-share" title="${L('Als Code teilen', 'Share as code')}">${icon('share')}</button>
        ${A.entry ? `<button class="icon-btn" data-action="atlas-rename" title="${L('Umbenennen', 'Rename')}">${icon('edit')}</button>
        <button class="icon-btn" data-action="entry-atlas-unlink" data-entry="${A.entry}" title="${L('Verknüpfung mit diesem Eintrag lösen (der Plan bleibt gespeichert und lässt sich wieder verknüpfen)', 'Unlink from this entry (the plan stays saved and can be linked again)')}">${icon('x')}</button>`
        : `<button class="icon-btn" data-action="build-atlas-unlink" title="${L('Verknüpfung mit diesem Build lösen (der Plan bleibt gespeichert und lässt sich wieder verknüpfen)', 'Unlink from this build (the plan stays saved and can be linked again)')}">${icon('x')}</button>`}
      </div>${planLine(p) !== A.current && A.current ? `<button class="btn btn-sm tb-line" data-action="atlas-convert" title="${esc(L(`Dieser Plan nutzt den Atlas ${planLine(p)} (seine Liga). Klick: auf den aktuellen Atlas ${A.current} umstellen`, `This plan uses the ${planLine(p)} atlas (its league). Click: switch to the current atlas ${A.current}`))}">${icon('map')}${esc(lineLabel(planLine(p)))}</button>` : ''}` + barRest(p, pts) : `
      <div class="tb-group">
        ${(A.versions || []).length > 1 ? `<select class="select" data-change="atlas-line" title="${L('Atlas-Version (Liga)', 'Atlas version (league)')}">${A.versions.map((v) => `<option value="${esc(v.line)}" ${v.line === A.line ? 'selected' : ''}>${esc(lineLabel(v.line))}</option>`).join('')}</select>` : ''}
        <button class="icon-btn" data-action="atlas-import" title="${L('Code einfügen', 'Paste code')}">${icon('download')}</button>
        <button class="icon-btn" data-action="atlas-share" title="${L('Als Code teilen', 'Share as code')}">${icon('share')}</button>
      </div>` + barRest(p, pts);
    const input = $a('#at-search');
    input.addEventListener('input', () => { A.search = input.value; runSearch(); });
    input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); nextResult(ev.shiftKey ? -1 : 1); } });
  }
  const masterJump = (p) => (A.mtrees.length ? `<button data-action="atlas-jump" data-tree="masters">${L('Meister', 'Masters')} <span class="at-pts ${masterCount(p) ? 'on' : ''}"><b>${masterCount(p)}</b>/${MASTER_PICKS}</span></button>` : '');
  const barRest = (p, pts, mjump = masterJump(p)) => `
      <div class="seg at-jump">${A.trees.map((t, i) => `${i === 1 ? mjump : ''}<button data-action="atlas-jump" data-tree="${t.id}">${esc(treeLabel(t.id))} <span class="at-pts ${pts[t.id] ? 'on' : ''}"><b>${pts[t.id] || 0}</b>/${t.max}</span></button>`).join('')}</div>
      <label class="search tree-search">${icon('search')}<input id="at-search" placeholder="${L('Knoten suchen …', 'Search nodes …')}" value="${esc(A.search)}" spellcheck="false">
        <span class="muted small" id="at-count">${A.search.length > 1 ? A.results.length : ''}</span></label>
      ${A.masters.length ? masterButton(p) : ''}
      ${editing() ? `<button class="icon-btn" data-action="atlas-reset" title="${L('Zurücksetzen', 'Reset')}">${icon('refresh')}</button>` : ''}
      ${A.embed ? `<button class="btn btn-sm ${A.edit ? 'btn-primary' : ''}" data-action="atlas-edit">${A.edit ? `${icon('check')}${L('Fertig', 'Done')}` : `${icon('edit')}${L('Bearbeiten', 'Edit')}`}</button>` : ''}
      <button class="icon-btn ${A.side ? 'on' : ''}" data-action="atlas-side" title="${L('Zusammenfassung', 'Summary')}">${icon('sidebar')}</button>${A.embed && !A.entry ? fullBtn() : ''}`;

  function runSearch() {
    const q = A.search.trim().toLowerCase(), hit = (n) => n.n.toLowerCase().includes(q) || n.s.some((s) => s.toLowerCase().includes(q));
    A.results = q.length < 2 ? [] : [...A.nodes.values()].filter((n) => usable(n) && hit(n)).concat([...A.mnodes.values()].filter(hit)).map((n) => n.id);
    A.resultIdx = -1;
    const c = $a('#at-count'); if (c) c.textContent = q.length > 1 ? A.results.length : '';
    draw();
  }
  function nextResult(dir) {
    if (!A.results.length) return;
    A.resultIdx = (A.resultIdx + dir + A.results.length) % A.results.length;
    const n = nodeOf(A.results[A.resultIdx]);
    A.view = { cx: n.x, cy: n.y, s: Math.max(A.view.s, 0.3) }; draw();
  }

  function side() {
    const el = $a('#at-side');
    if (!el || !A.data) return;
    el.hidden = !A.side;
    if (!A.side) return;
    const p = plan();
    const parts = A.trees.map((t) => {
      const ids = p.nodes.filter((id) => treeOf(A.nodes.get(id)) === t.id).map((id) => A.nodes.get(id));
      if (!ids.length) return '';
      const keys = ids.filter((n) => n.k === 'keystone'), nots = ids.filter((n) => n.k === 'notable'), small = ids.filter((n) => n.k === 'normal');
      return `<h4>${esc(treeLabel(t.id))} · ${ids.length} ${L('Punkte', 'points')}</h4>
        ${keys.map((n) => `<div class="ts-key" title="${esc(n.s.join(' · '))}">${esc(n.n)}</div><div class="ts-line">${n.s.map(esc).join('<br>')}</div>${optLine(p, n)}`).join('')}
        ${nots.map((n) => `<div class="at-not"><b>${esc(n.n)}</b><div class="ts-line">${n.s.map(esc).join('<br>')}</div></div>`).join('')}
        ${small.length ? `<div class="muted small">+ ${small.length} ${L('kleine Knoten', 'small nodes')}</div>` : ''}`;
    }).join('');
    el.innerHTML = `<div class="ts-head">${L('Zusammenfassung', 'Summary')}<button class="icon-btn" data-action="atlas-side">${icon('x')}</button></div>
      ${masterSummary(p)}
      ${parts || `<p class="muted small">${L('Klicke auf Knoten, um sie zu skillen – der Weg wird automatisch mitgenommen. Oben springst du zwischen Hauptbaum und den Unterbäumen der Mechaniken (eigene Punkte pro Unterbaum).', 'Click nodes to allocate them – the path is added automatically. Use the buttons above to jump between the main tree and the mechanic subtrees (separate points per subtree).')}</p>`}
      <p class="muted small ts-foot">${L('Daten', 'Data')}: RePoE ${esc(A.data.game || '')} (${L('aus den Spieldateien', 'from the game files')}), ${L('Bilder', 'images')}: poe2db · <a href="#" data-action="atlas-refresh">${L('Neu laden', 'Reload')}</a></p>`;
  }

  /** Im Spiel ist immer nur ein Meister aktiv: p.master; Auswahl der anderen bleibt gespeichert, zählt aber nicht */
  const activeMaster = (p) => (p.master && p.masters?.[p.master]?.length ? p.master : Object.keys(p.masters || {}).find((m) => p.masters[m].length) || null);
  const masterCount = (p) => { const m = activeMaster(p); return m ? p.masters[m].length : 0; };
  const masterPicks = (p, m) => (p.masters?.[m] || []).map((name) => A.masters.find((x) => x.master === m && x.name === name)).filter(Boolean);
  /** Knopf oben: aktiver Meister mit den Symbolen seiner gewählten Knoten */
  function masterButton(p) {
    const m = activeMaster(p);
    if (!m) return `<button class="btn btn-sm" data-action="atlas-masters">${icon('star')}${L('Atlas-Meister', 'Atlas masters')}</button>`;
    return `<button class="btn btn-sm at-mbtn" data-action="atlas-masters" title="${esc(`${L('Aktiver Meister', 'Active master')}: ${m}\n${masterPicks(p, m).map((x) => x.name).join(', ')}`)}">${icon('star')}<b>${esc(masterShort(m))}</b>
      ${masterPicks(p, m).map((x) => `<img src="atlas-art/${esc(x.icon)}.webp" alt="">`).join('')}<span class="at-mcount">${masterCount(p)}/${MASTER_PICKS}</span></button>`;
  }
  function optLine(p, n) {
    if (!n.o) return '';
    const i = p.opts?.[n.id];
    return i == null ? `<div class="at-opt missing">${L('Option noch nicht gewählt', 'No option chosen yet')}</div>`
      : `<div class="at-opt"><b>${i + 1}</b> ${esc(n.o[i] || '')}</div>`;
  }
  function masterSummary(p) {
    const parts = A.masterNames.filter((m) => m === activeMaster(p)).map((m) => {
      const picks = (p.masters?.[m] || []).map((name) => A.masters.find((x) => x.master === m && x.name === name)).filter(Boolean);
      if (!picks.length) return '';
      return `<h4>${L('Aktiver Meister', 'Active master')}: ${esc(m)} · ${picks.length}/${MASTER_PICKS}</h4>${picks.map((x) => `<div class="at-mrow"><img src="atlas-art/${esc(x.icon)}.webp" alt=""><div><b>${esc(x.name)}</b> <span class="muted small">T${x.tier}</span><div class="ts-line">${x.s.map(esc).join('<br>')}</div></div></div>`).join('')}`;
    }).join('');
    return parts;
  }

  /* ---------------------------------------------------------- Auswahl-Knoten und Meister */
  function openChoice(n, fresh, run = false) {
    const p = plan(), left = run ? openOpts(p).length : 0;
    const m = openModal(`${modalHead(esc(n.n) + (run ? ` <span class="muted small">· ${L(`noch ${left} offen`, `${left} left`)}</span>` : ''))}
      <div class="modal-body"><p class="muted">${n.s.map(esc).join('<br>')}</p>
        <p class="muted small">${L('Die gewählte Option kann im Spiel jederzeit gewechselt werden.', 'The selected option can be changed at any time in game.')}</p>
        <div class="at-choices">${n.o.map((t, i) => `<button class="at-choice ${p.opts[n.id] === i ? 'on' : ''}" data-i="${i}"><span>${i + 1}</span>${esc(t)}</button>`).join('')}</div></div>
      <div class="modal-foot"><button class="btn btn-ghost" id="at-unalloc">${L('Knoten entfernen', 'Remove node')}</button><span class="spacer"></span>
        <button class="btn btn-ghost" data-action="close-modal">${run ? L('Aufhören', 'Stop') : fresh ? L('Später wählen', 'Choose later') : L('Schließen', 'Close')}</button></div>`, { small: true });
    m.querySelectorAll('.at-choice').forEach((b) => b.onclick = () => {
      p.opts[n.id] = +b.dataset.i; save(p); closeModal(); refresh();
      if (run && openOpts(p).length) setTimeout(nextOpt, 120);   // gleich die nächste offene Auswahl
    });
    $('#at-unalloc', m).onclick = () => { closeModal(); p.nodes = p.nodes.filter((id) => id !== n.id); prune(p); save(p); refresh(); };
  }

  function masterHtml() {
    const p = plan(), name = A.masterNames[A.masterTab] || A.masterNames[0];
    const picks = p.masters[name] || [];
    const list = A.masters.filter((m) => m.master === name);   // schon in der Reihenfolge des Spiels
    const act = activeMaster(p);
    return `<div class="seg at-mtabs">${A.masterNames.map((m, i) => `<button class="${m === name ? 'on' : ''}" data-action="atlas-mtab" data-i="${i}">${m === act ? `${icon('star')}` : ''}${esc(m)} <b>${(p.masters[m] || []).length}</b></button>`).join('')}</div>
      <div class="at-mhead">${L('Gewählt', 'Selected')}: <b>${picks.length}</b> / ${MASTER_PICKS}
        ${name === act ? `<span class="at-mactive">${icon('star')}${L('Aktiver Meister', 'Active master')}</span>`
          : picks.length && editing() ? `<button class="btn btn-sm" data-action="atlas-mactive" data-name="${esc(name)}">${L('Als aktiven Meister setzen', 'Make active master')}</button>` : ''}
        ${editing() ? '' : `<div class="at-mview">${icon('edit')}${L('Nur ansehen – zum Ändern im Atlas-Baum auf „Bearbeiten“ klicken.', 'View only – click “Edit” in the atlas tree to make changes.')}</div>`}
        <div class="muted small">${L('Im Spiel ist immer nur ein Meister aktiv. Jede Reihe schaltest du über Aufgaben des Meisters frei. Die Auswahl der anderen Meister bleibt hier gespeichert, zählt aber nicht.', 'Only one master can be active in game. Each row is unlocked through the master’s missions. Picks for the other masters stay saved here but don’t count.')}</div></div>
      <div class="at-mgrid">${list.map((m) => `<button class="at-mcard ${picks.includes(m.name) ? 'on' : ''}" data-action="atlas-mpick" data-name="${esc(m.name)}" title="${esc(m.s.join(String.fromCharCode(10)))}">
          <img src="atlas-art/${esc(m.icon)}.webp" alt="" loading="lazy"><b>${esc(m.name)}</b><span class="at-mtier">T${m.tier}</span>
          <small>${m.s.map(esc).join('<br>')}</small></button>`).join('')}</div>
      <p class="muted small">${L('Quelle', 'Source')}: poe2db (CC BY-NC-SA)</p>`;
  }
  function openMasters() {
    A.masterTab = Math.max(0, A.masterNames.indexOf(activeMaster(plan())));
    openModal(`${modalHead(L('Atlas-Meister', 'Atlas masters'))}<div class="modal-body" id="at-mbody">${masterHtml()}</div>`);
  }
  const rerenderMasters = () => { const b = $a('#at-mbody'); if (b) b.innerHTML = masterHtml(); };

  const refresh = () => { bar(); tools(); side(); sheet(); draw(); };
  /** Nach einem Linienwechsel des Plans: Daten der Linie laden, dann neu zeichnen */
  async function relineRefresh() {
    const want = planLine(plan());
    if (want !== A.line) { A.view = null; if (!(await ensureLine(want))) { toast(A.error); return; } runSearch(); }
    refresh();
  }

  /** Im Bearbeiten-Modus: alles skillen, offene Optionen der Reihe nach wählen */
  const openOpts = (p) => p.nodes.map((id) => A.nodes.get(id)).filter((n) => n?.o && p.opts?.[n.id] == null);
  function allNodes() {   // alle Knoten, in einer Reihenfolge, in der jeder an einen früheren anschließt
    const out = [], seen = new Set(A.trees.map((t) => t.root));
    const queue = A.trees.map((t) => t.root).filter(Boolean);
    while (queue.length) {
      const cur = queue.shift(), tree = treeOf(A.nodes.get(cur));
      for (const nb of A.adj.get(cur) || []) {
        const n = A.nodes.get(nb);
        if (seen.has(nb) || !usable(n) || n.k === 'root' || treeOf(n) !== tree) continue;
        seen.add(nb); out.push(nb); queue.push(nb);
      }
    }
    return out;
  }
  function tools() {
    const el = $a('#at-tools');
    if (!el) return;
    el.hidden = !editing();
    if (!editing()) return;
    const p = plan(), open = openOpts(p).length, missing = allNodes().filter((id) => !p.nodes.includes(id)).length;
    el.innerHTML = `${missing ? `<button class="btn btn-sm" data-action="atlas-fill" title="${L('Alle Knoten in allen Bereichen skillen', 'Allocate every node in every area')}">${icon('check')}${L('Alles skillen', 'Allocate all')}</button>` : ''}
      ${open ? `<button class="btn btn-sm at-open" data-action="atlas-nextopt" title="${L('Die Knoten mit Auswahl nacheinander öffnen', 'Open the choice nodes one after another')}"><span class="at-q">?</span>${L(`${open} ${open === 1 ? 'Option' : 'Optionen'} wählen`, `Choose ${open} ${open === 1 ? 'option' : 'options'}`)}</button>` : ''}
      ${!missing && !open ? `<span class="muted small">${L('Alles geskillt, alle Optionen gewählt.', 'Everything allocated, all options chosen.')}</span>` : ''}`;
  }
  function nextOpt() {
    const n = openOpts(plan())[0];
    if (!n) { toast(L('Alle Optionen gewählt.', 'All options chosen.')); return; }
    A.view = { cx: n.x, cy: n.y, s: Math.max(A.view?.s || 0, 0.22) }; draw();
    openChoice(n, false, true);
  }

  /* ---------------------------------------------------------- Zeichnen */
  function fit(t) {
    const h = canvas.clientHeight, sd = $a('#at-side'), cover = sd && !sd.hidden && sd.offsetWidth < canvas.clientWidth * 0.4 ? sd.offsetWidth + 10 : 0;
    const w = canvas.clientWidth - cover;   // die Zusammenfassung liegt rechts über dem Baum → in den freien Teil einpassen
    const set = (cx, cy, s) => { A.view = { cx: cx + cover / 2 / s, cy, s }; };
    if (t?.frame) { const [a, b, c, d] = t.frame; set((a + c) / 2, (b + d) / 2, Math.min(w / (c - a + 300), h / (d - b + 300), 0.35)); return; }
    if (t) { set(t.cx, t.cy, Math.min(w / (t.w + 900), h / (t.h + 900), 0.35)); return; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const x of [...A.trees, ...A.mtrees]) { const f = x.frame || [x.cx - x.w / 2, x.cy - x.h / 2, x.cx + x.w / 2, x.cy + x.h / 2]; x0 = Math.min(x0, f[0]); y0 = Math.min(y0, f[1]); x1 = Math.max(x1, f[2]); y1 = Math.max(y1, f[3]); }
    const tl = $a('#at-tools'), top = tl && !tl.hidden ? tl.offsetHeight + 12 : 0;   // Werkzeuge oben links nicht über die Felder legen
    const k = Math.min(w / (x1 - x0 + 300), (h - top) / (y1 - y0 + 300));
    set((x0 + x1) / 2, (y0 + y1) / 2 - top / 2 / k, k);
  }
  function draw() { if (!canvas || !A.nodes || raf) return; raf = requestAnimationFrame(() => { raf = 0; if (canvas) paint(); }); }   // ohne canvas: Seite schon gewechselt

  function paint() {
    const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    if (!A.view) fit();
    const { cx, cy, s } = A.view, p = plan(), alloc = new Set(p.nodes);
    const roots = new Set(A.trees.map((t) => t.root));
    const isOn = (id) => alloc.has(id) || roots.has(id);
    const preview = new Set(editing() && A.hover ? shortestPath(p, A.hover) || [] : []);
    const hits = new Set(A.results);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2); ctx.scale(s, s); ctx.translate(-cx, -cy);
    const pad = 300 / s, vx0 = cx - w / 2 / s - pad, vx1 = cx + w / 2 / s + pad, vy0 = cy - h / 2 / s - pad, vy1 = cy + h / 2 / s + pad;
    const onScreen = (n) => n.x > vx0 && n.x < vx1 && n.y > vy0 && n.y < vy1;

    // Bereiche: Rahmen (gleich groß, nicht überlappend), Hintergrundbild darin, Kopfleiste mit Name + Punkten
    const pts = pointsByTree(p), act = activeMaster(p);
    for (const t of A.mtrees) pts[t.id] = masterPicks(p, t.master).length;
    for (const t of [...A.trees, ...A.mtrees]) {
      const lit = t.master ? t.master === act : pts[t.id];   // bei den Meistern leuchtet nur der aktive
      const [x0, y0, x1, y1] = t.frame || [t.cx - t.w / 2, t.cy - t.h / 2, t.cx + t.w / 2, t.cy + t.h / 2];
      const fw = x1 - x0, fh = y1 - y0, r = 140;
      ctx.save();
      ctx.beginPath(); ctx.roundRect(x0, y0, fw, fh, r);
      ctx.fillStyle = t.id === 'main' ? 'rgba(20,24,32,0.55)' : 'rgba(14,17,23,0.82)'; ctx.fill();
      ctx.clip();
      if (t.bg) {
        const im = img(t.bg), size = Math.max(fw, fh) * 1.05;
        if (im) { ctx.globalAlpha = 0.5; ctx.drawImage(im, t.cx - size / 2, t.cy - size / 2, size, size); ctx.globalAlpha = 1; }
      }
      // Kopfleiste
      const g = ctx.createLinearGradient(0, y0, 0, y0 + TOP);
      g.addColorStop(0, 'rgba(233,194,122,0.16)'); g.addColorStop(1, 'rgba(233,194,122,0.02)');
      ctx.fillStyle = g; ctx.fillRect(x0, y0, fw, TOP);
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(x0 + r * 0.6, y0 + TOP); ctx.lineTo(x1 - r * 0.6, y0 + TOP);
      ctx.lineWidth = Math.max(1 / s, 6); ctx.strokeStyle = 'rgba(233,194,122,0.22)'; ctx.stroke();
      ctx.beginPath(); ctx.roundRect(x0, y0, fw, fh, r);
      ctx.lineWidth = Math.max(1.2 / s, 10); ctx.strokeStyle = lit ? `rgba(233,194,122,${t.master ? 0.85 : 0.55})` : 'rgba(233,194,122,0.25)'; ctx.stroke();
      ctx.beginPath(); ctx.roundRect(x0 + 28, y0 + 28, fw - 56, fh - 56, r - 24);
      ctx.lineWidth = Math.max(0.6 / s, 4); ctx.strokeStyle = 'rgba(233,194,122,0.10)'; ctx.stroke();
      const fs = Math.max(14 / s, 120);
      ctx.font = `650 ${fs}px Segoe UI, sans-serif`; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(240,206,140,0.95)'; ctx.textAlign = 'left';
      const label = t.master ? masterShort(t.master) : treeLabel(t.id), room = fw - 240;
      const sum = `${pts[t.id] || 0} / ${t.max} ${t.master && lit ? L('aktiv', 'active') : L('Punkte', 'pts')}`;
      const nameW = ctx.measureText(label).width;   // weit herausgezoomt (Handy): Name verkleinern, Punkte nur wenn noch Platz ist
      if (nameW > room) ctx.font = `650 ${fs * room / nameW}px Segoe UI, sans-serif`;
      ctx.fillText(label, x0 + 120, y0 + TOP / 2 + 8);
      ctx.textAlign = 'right'; ctx.fillStyle = lit ? 'rgba(240,206,140,0.95)' : 'rgba(200,190,170,0.45)';
      ctx.font = `600 ${fs * 0.8}px Segoe UI, sans-serif`;
      const fits = [sum, `${pts[t.id] || 0} / ${t.max}`].find((x) => nameW + ctx.measureText(x).width + fs * 0.6 < room);   // sonst nur die Zahlen
      if (fits) ctx.fillText(fits, x1 - 120, y0 + TOP / 2 + 8);
    }
    // Punkte der Atlas-Meister
    for (const n of A.mnodes.values()) {
      if (!onScreen(n)) continue;
      const on = (p.masters?.[n.m.master] || []).includes(n.n), live = on && n.m.master === act, k = n.tile, x = n.x - k / 2, y = n.y - k / 2, im = img(n.m.icon);
      ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, k, k, k * 0.08); ctx.clip();
      ctx.fillStyle = '#232831'; ctx.fill();
      if (im) ctx.drawImage(im, x, y, k, k);
      if (!live) { ctx.fillStyle = `rgba(10,12,16,${on ? 0.3 : A.hover === n.id ? 0.4 : 0.62})`; ctx.fill(); }
      else { ctx.fillStyle = 'rgba(240,201,119,0.22)'; ctx.fill(); }
      ctx.restore();
      ctx.beginPath(); ctx.roundRect(x, y, k, k, k * 0.08);
      ctx.lineWidth = on ? Math.max(2.2 / s, 22) : Math.max(0.8 / s, 6); ctx.strokeStyle = live ? '#f0c977' : on ? 'rgba(240,201,119,0.55)' : A.hover === n.id ? '#8b93a3' : '#3a404c'; ctx.stroke();
      if (n.id === A.tap || hits.has(n.id)) {
        ctx.beginPath(); ctx.roundRect(x - 26, y - 26, k + 52, k + 52, k * 0.12); ctx.lineWidth = Math.max(2.5 / s, 12);
        ctx.strokeStyle = n.id === A.tap || A.results[A.resultIdx] === n.id ? '#ffffff' : '#4fc3f7'; ctx.stroke();
      }
    }
    // Mastery-Verzierungen
    for (const n of A.nodes.values()) {
      if (n.k !== 'deco' || !onScreen(n)) continue;
      const im = img(n.i);
      if (im) { ctx.globalAlpha = 0.35; ctx.drawImage(im, n.x - 90, n.y - 90, 180, 180); ctx.globalAlpha = 1; }
    }
    // Verbindungen
    const groups = { off: [], pre: [], on: [] };
    for (const e of A.edges) {
      if (!onScreen(e.a) && !onScreen(e.b)) continue;
      const g = isOn(e.a.id) && isOn(e.b.id) ? 'on' : (preview.has(e.a.id) || isOn(e.a.id)) && (preview.has(e.b.id) || isOn(e.b.id)) && (preview.has(e.a.id) || preview.has(e.b.id)) ? 'pre' : 'off';
      groups[g].push(e);
    }
    const lw = Math.max(1.2 / s, 10);
    for (const [g, color, width] of [['off', '#353b47', lw], ['pre', 'rgba(240,201,119,0.6)', lw * 1.3], ['on', '#d6a84e', lw * 1.5]]) {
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
    const frames = A.data.frames || {};
    for (const n of A.nodes.values()) {
      if (n.k === 'deco' || !onScreen(n)) continue;
      const on = isOn(n.id), pre = preview.has(n.id);
      if (n.k === 'root') {
        const t = A.trees.find((x) => x.root === n.id);
        const im = img(t?.image) || img(frames.ascendancystart_frame?.allocated);
        const sz = t?.image ? 260 : 200;
        if (im) ctx.drawImage(im, n.x - sz / 2, n.y - sz / 2, sz, sz);
        else { ctx.beginPath(); ctx.arc(n.x, n.y, 60, 0, Math.PI * 2); ctx.fillStyle = '#d6a84e'; ctx.fill(); }
        continue;
      }
      const size = SIZE[n.k] || SIZE.normal;
      const icon = img(n.i);
      ctx.save(); ctx.beginPath(); ctx.arc(n.x, n.y, size / 2, 0, Math.PI * 2); ctx.clip();
      if (icon) {
        ctx.globalAlpha = on || pre ? 1 : 0.55;
        ctx.drawImage(icon, n.x - size / 2, n.y - size / 2, size, size);
      } else { ctx.fillStyle = on ? '#d6a84e' : '#232831'; ctx.fill(); }
      ctx.restore();
      if (!on && !pre && icon) { // nicht geskillt: etwas abdunkeln wie im Spiel
        ctx.beginPath(); ctx.arc(n.x, n.y, size / 2, 0, Math.PI * 2); ctx.fillStyle = 'rgba(10,12,16,0.35)'; ctx.fill();
      }
      const fr = frames[n.k === 'keystone' ? 'keystone_frame' : n.k === 'notable' ? 'notable_frame' : 'passive_frame'];
      const fim = img(on ? fr?.allocated : pre ? fr?.allocatable : fr?.unallocated);
      const fs = size * (FRAME[n.k] || 1.55);
      if (fim) ctx.drawImage(fim, n.x - fs / 2, n.y - fs / 2, fs, fs);
      else { ctx.beginPath(); ctx.arc(n.x, n.y, size / 2, 0, Math.PI * 2); ctx.lineWidth = 6; ctx.strokeStyle = on ? '#f0c977' : '#454c58'; ctx.stroke(); }
      if (n.o) {   // Auswahl-Knoten: ? = noch nichts gewählt (rot, wenn geskillt), sonst die Nummer
        const ch = on ? p.opts?.[n.id] : null, r = Math.max(9 / s, 30), bx = n.x + fs * 0.36, by = n.y - fs * 0.36;
        ctx.globalAlpha = on ? 1 : 0.75;
        ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fillStyle = !on ? '#2a303c' : ch == null ? '#b5523b' : '#1d2330'; ctx.fill();
        ctx.lineWidth = r * 0.18; ctx.strokeStyle = '#e9c27a'; ctx.stroke(); ctx.globalAlpha = 1;
        ctx.fillStyle = '#f3dca6'; ctx.font = `700 ${r * 1.2}px Segoe UI, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(ch == null ? '?' : String(ch + 1), bx, by + r * 0.05);
      }
      if (n.id === A.tap) {   // am Finger angetippt
        ctx.beginPath(); ctx.arc(n.x, n.y, fs / 2 + 14, 0, Math.PI * 2); ctx.lineWidth = Math.max(3 / s, 12); ctx.strokeStyle = '#ffffff'; ctx.stroke();
      }
      if (hits.has(n.id)) {
        ctx.beginPath(); ctx.arc(n.x, n.y, fs / 2 + 14, 0, Math.PI * 2);
        ctx.lineWidth = Math.max(2.5 / s, 12); ctx.strokeStyle = A.results[A.resultIdx] === n.id ? '#ffffff' : '#4fc3f7'; ctx.stroke();
      }
    }
  }

  /* ---------------------------------------------------------- Maus */
  function nodeAt(mx, my) {
    const { cx, cy, s } = A.view;
    const x = (mx - canvas.clientWidth / 2) / s + cx, y = (my - canvas.clientHeight / 2) / s + cy;
    let best = null, bestD = Infinity;
    for (const n of A.mnodes.values()) {
      const d = Math.max(Math.abs(n.x - x), Math.abs(n.y - y));
      if (d < n.tile * 0.62 && d < bestD) { best = n; bestD = d; }
    }
    if (best) return best;
    for (const n of A.nodes.values()) {
      if (!usable(n) || n.k === 'root') continue;
      const d = Math.hypot(n.x - x, n.y - y), lim = Math.max((SIZE[n.k] || 54) * 0.75, (byTouch() ? 20 : 10) / s);
      if (d < lim && d < bestD) { best = n; bestD = d; }
    }
    return best;
  }

  const masterInfo = (n) => `<div class="tt-name k-notable">${esc(n.n)}</div><div class="tt-kind">${esc(n.m.master)} · ${L('Reihe', 'Row')} ${n.m.tier}</div>
      <div class="tt-stats">${n.s.map(esc).join('<br>')}</div>`;
  /** Punkt eines Meisters an- oder abwählen; wer gerade gewählt wird, ist aktiv */
  function pickMaster(master, name) {
    if (!editing()) { toast(L('Nur ansehen – zum Ändern oben auf „Bearbeiten“ klicken.', 'View only – click “Edit” above to make changes.')); return false; }
    const p = plan(), l = (p.masters[master] ||= []);
    if (l.includes(name)) l.splice(l.indexOf(name), 1);
    else if (l.length >= MASTER_PICKS) { toast(L(`Höchstens ${MASTER_PICKS} Punkte pro Meister.`, `At most ${MASTER_PICKS} points per master.`)); return false; }
    else l.push(name);
    if (!l.length) delete p.masters[master];
    if (l.length) p.master = master; else if (p.master === master) delete p.master;
    save(p); return true;
  }
  /** Meister mit gewählten Punkten, dessen Feld (nicht ein Punkt) an dieser Stelle liegt und der noch nicht aktiv ist */
  function idleMasterAt(mx, my) {
    const { cx, cy, s } = A.view, x = (mx - canvas.clientWidth / 2) / s + cx, y = (my - canvas.clientHeight / 2) / s + cy, p = plan();
    const t = A.mtrees.find(({ frame: f }) => x > f[0] && x < f[2] && y > f[1] && y < f[3]);
    return editing() && t && t.master !== activeMaster(p) && p.masters?.[t.master]?.length ? t : null;
  }
  const activate = (master) => { if (!editing()) return; const p = plan(); p.master = master; save(p); rerenderMasters(); refresh(); };

  /** Name, Art, Werte und Optionen eines Knotens (Tooltip und Info-Feld) */
  function nodeInfo(n, p) {
    const kind = { normal: L('Atlas-Passiv', 'Atlas passive'), notable: 'Notable', keystone: 'Keystone' }[n.k] || '';
    return `<div class="tt-name k-${n.k}">${esc(n.n || kind)}</div><div class="tt-kind">${kind} · ${esc(treeLabel(treeOf(n)))}</div>
      ${n.s.length ? `<div class="tt-stats">${n.s.map((x) => esc(x).replace(/\n/g, '<br>')).join('<br>')}</div>` : ''}
      ${n.o ? `<div class="tt-opts">${n.o.map((t, i) => `<div class="${p.opts?.[n.id] === i ? 'on' : ''}"><b>${i + 1}</b> ${esc(t)}</div>`).join('')}</div>` : ''}
      ${n.f ? `<div class="tt-flavour">${esc(n.f)}</div>` : ''}`;
  }

  function tip(n, mx, my) {
    const el = $a('#at-tip');
    if (!n) { el.hidden = true; return; }
    const p = plan(), alloc = p.nodes.includes(n.id), path = alloc ? null : shortestPath(p, n.id);
    const on = n.m && p.masters?.[n.m.master]?.includes(n.n);
    el.innerHTML = n.master ? `<div class="tt-name k-notable">${esc(n.master)}</div><div class="tt-hint">${L('Klick: als aktiven Meister setzen', 'Click: make active master')}</div>`
      : n.m ? `${masterInfo(n)}<div class="tt-hint">${!editing() ? L('Zum Ändern oben auf „Bearbeiten“ klicken', 'Click “Edit” above to make changes') : on ? L('Klick: abwählen', 'Click: deselect') : L('Klick: wählen', 'Click: select')}</div>`
      : `${nodeInfo(n, p)}
      <div class="tt-hint">${!editing() ? L('Zum Ändern oben auf „Bearbeiten“ klicken', 'Click “Edit” above to make changes') : alloc && n.o ? L('Klick: Option wählen oder entfernen', 'Click: choose option or remove') : alloc ? L('Klick: entfernen', 'Click: remove') : path ? L(`Klick: skillen (+${path.length} ${path.length === 1 ? 'Punkt' : 'Punkte'})`, `Click: allocate (+${path.length} ${path.length === 1 ? 'point' : 'points'})`) : L('Nicht erreichbar', 'Not reachable')}</div>`;
    el.hidden = false;
    const wrap = $a('#at-wrap').getBoundingClientRect();
    el.style.left = Math.min(mx + 18, wrap.width - el.offsetWidth - 8) + 'px';
    el.style.top = Math.min(my + 18, wrap.height - el.offsetHeight - 8) + 'px';
  }

  /** Finger: Info-Feld zum angetippten Knoten (A.tap) */
  function sheet() {
    const wrap = $a('#at-wrap'), n = A.tap && nodeOf(A.tap);
    if (n?.m) {
      const p = plan(), picks = p.masters?.[n.m.master] || [], on = picks.includes(n.n), idle = picks.length && n.m.master !== activeMaster(p);
      return infoSheet(wrap, 'atlas', `${masterInfo(n)}${on ? `<div class="tt-hint">${L('Im Plan', 'In the plan')}</div>` : !editing() ? `<div class="tt-hint">${L('Nicht im Plan', 'Not in the plan')}</div>` : ''}`,
        !editing() ? '' : `<button class="btn ${on ? '' : 'btn-primary'}" data-action="atlas-info-do">${on ? `${icon('x')}${L('Abwählen', 'Deselect')}` : `${icon('plus')}${L('Wählen', 'Select')}`}</button>${idle ? `<button class="btn" data-action="atlas-mactive" data-name="${esc(n.m.master)}">${icon('star')}${L('Als aktiven Meister setzen', 'Make active master')}</button>` : ''}`);
    }
    if (!n || !usable(n)) { A.tap = null; return infoSheet(wrap, 'atlas', null); }
    const p = plan(), on = p.nodes.includes(n.id), edit = editing(), path = !on && edit ? shortestPath(p, n.id) : null;
    const state = on ? L('Im Plan', 'In the plan') : !edit ? L('Nicht im Plan', 'Not in the plan') : path ? '' : L('Von hier aus nicht erreichbar', 'Not reachable from here');
    return infoSheet(wrap, 'atlas', `${nodeInfo(n, p)}${state ? `<div class="tt-hint">${state}</div>` : ''}`,
      !edit ? '' : on ? `<button class="btn" data-action="atlas-info-do">${n.o ? `${icon('edit')}${L('Option wählen oder entfernen', 'Choose option or remove')}` : `${icon('x')}${L('Entfernen', 'Remove')}`}</button>`
        : path ? `<button class="btn btn-primary" data-action="atlas-info-do">${icon('plus')}${L(`Skillen (${path.length} ${path.length === 1 ? 'Punkt' : 'Punkte'})`, `Allocate (${path.length} ${path.length === 1 ? 'point' : 'points'})`)}</button>` : '');
  }
  function tap(id) {
    A.tap = A.hover = id;
    const el = sheet(), n = id && nodeOf(id);
    const v = el && n && clearOfSheet(canvas, A.view, n, el);
    if (v) A.view = v;
    if (el) showSheet(el);
    draw();
  }

  function toggle(n) {
    const p = plan();
    if (n.m) { if (pickMaster(n.m.master, n.n)) refresh(); return; }
    if (!editing()) { toast(L('Nur ansehen – zum Ändern oben auf „Bearbeiten“ klicken.', 'View only – click “Edit” above to make changes.')); return; }
    if (p.nodes.includes(n.id)) {
      if (n.o) { tip(null); openChoice(n, false); return; }
      p.nodes = p.nodes.filter((id) => id !== n.id); prune(p);
    } else {
      const path = shortestPath(p, n.id);
      if (!path) { toast(L('Dieser Knoten ist nicht erreichbar.', 'This node can’t be reached.')); return; }
      p.nodes.push(...path);
    }
    save(p); refresh();
    if (n.o && p.nodes.includes(n.id)) { tip(null); openChoice(n, true); }
  }

  function zoomAt(f, mx = canvas.clientWidth / 2, my = canvas.clientHeight / 2) {
    const v = A.view;
    const wx = (mx - canvas.clientWidth / 2) / v.s + v.cx, wy = (my - canvas.clientHeight / 2) / v.s + v.cy;
    const s = Math.min(1.5, Math.max(0.02, v.s * f));
    A.view = { s, cx: wx - (mx - canvas.clientWidth / 2) / s, cy: wy - (my - canvas.clientHeight / 2) / s };
    draw();
  }

  function bind() {
    let drag = null;
    pinchZoom(canvas, zoomAt, () => { drag = null; });   // Handy: zwei Finger zoomen
    canvas.addEventListener('mousedown', (ev) => { if (ev.button === 1) ev.preventDefault(); });   // kein Autoscroll mit der mittleren Taste
    canvas.addEventListener('auxclick', (ev) => ev.preventDefault());
    canvas.addEventListener('pointerdown', (ev) => { if (ev.button === 1) ev.preventDefault(); drag = { x: ev.clientX, y: ev.clientY, cx: A.view.cx, cy: A.view.cy, moved: false }; canvas.setPointerCapture(ev.pointerId); });
    canvas.addEventListener('pointermove', (ev) => {
      const r = canvas.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
      if (drag) {
        const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > TAP_SLOP(ev)) drag.moved = true;
        if (drag.moved) { A.view.cx = drag.cx - dx / A.view.s; A.view.cy = drag.cy - dy / A.view.s; tip(null); if (ev.pointerType !== 'touch') A.hover = null; draw(); return; }
      }
      if (ev.pointerType === 'touch') return;   // Finger: Info-Feld statt Tooltip
      const n = nodeAt(mx, my);
      if ((n?.id || null) !== A.hover) { A.hover = n?.id || null; draw(); }
      const idle = n ? null : idleMasterAt(mx, my);
      canvas.style.cursor = n || idle ? 'pointer' : 'grab';
      tip(n || idle, mx, my);
    });
    canvas.addEventListener('pointerup', (ev) => {
      if (drag && !drag.moved && ev.button === 0) { const r = canvas.getBoundingClientRect(); const n = nodeAt(ev.clientX - r.left, ev.clientY - r.top); if (ev.pointerType === 'touch') tap(n?.id || null); else { if (A.tap) tap(null); const idle = n ? null : idleMasterAt(ev.clientX - r.left, ev.clientY - r.top); if (n) toggle(n); else if (idle) { tip(null); activate(idle.master); } } }
      drag = null;
    });
    canvas.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'touch') return; A.hover = null; tip(null); draw(); });
    canvas.addEventListener('wheel', (ev) => { ev.preventDefault(); const r = canvas.getBoundingClientRect(); zoomAt(ev.deltaY < 0 ? 1.18 : 1 / 1.18, ev.clientX - r.left, ev.clientY - r.top); }, { passive: false });
  }

  /* ---------------------------------------------------------- Teilen */
  const code = (p) => 'POE2A1:' + btoa(unescape(encodeURIComponent(JSON.stringify({ n: p.name, v: planLine(p), p: p.nodes.map(Number), o: p.opts || {}, m: p.masters || {}, a: activeMaster(p) || undefined })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const readCode = (c) => JSON.parse(decodeURIComponent(escape(atob(c.trim().replace(/^POE2A1:/, '').replace(/-/g, '+').replace(/_/g, '/')))));
  /** Code gegen die Daten der gerade aktiven Linie prüfen (vorher ensureLine(j.v || LEGACY)) */
  function parseCode(j) {
    const nodes = (j.p || []).map(String).filter((id) => A.nodes.has(id));
    const opts = Object.fromEntries(Object.entries(j.o || {}).filter(([id, i]) => nodes.includes(id) && Number.isInteger(i) && A.nodes.get(id).o?.[i]));
    const masters = Object.fromEntries(Object.entries(j.m || {}).map(([m, l]) => [m, (Array.isArray(l) ? l : []).filter((x) => A.masters.some((y) => y.master === m && y.name === x)).slice(0, MASTER_PICKS)]).filter(([, l]) => l.length));
    const out = { id: uid(), name: j.n || L('Importierter Atlas', 'Imported atlas'), tv: A.line, nodes, opts, masters, updated: now() };
    if (masters[j.a]) out.master = j.a;
    return out;
  }

  /* ---------------------------------------------------------- Einbinden */
  async function mount(el, opts = {}) {
    const vk = opts.embed ? A.planId : 'sb';   // Betrachter und eingebetteter Plan haben eigene Ansichten
    if (A.viewOf !== vk) { A.view = null; A.viewOf = vk; }
    A.embed = !!opts.embed; A.entry = opts.entry || null; A.tap = A.hover = null;
    shell(el);
    canvas = $a('#at-canvas'); ctx = canvas.getContext('2d');
    const msg = $a('#at-msg');
    if (A.versions == null) { await loadVersions(); if (!canvas?.isConnected) return; }
    const want = planLine(plan());   // Linie des Plans (Builds behalten den Atlas ihrer Liga)
    if (!A.data || A.line !== want) {
      if (!A.lines[want]) msg.innerHTML = `<span class="spinner"></span>${L(`Lade den Atlas-Baum ${want || ''} …`, `Loading the atlas tree ${want || ''} …`)}`;
      if (A.line !== want) A.view = null;
      await ensureLine(want);
      if (!canvas?.isConnected) return;   // inzwischen woanders hin gewechselt
    }
    if (A.error) { msg.innerHTML = `<b>${L('Atlas-Baum konnte nicht geladen werden', 'Could not load the atlas tree')}</b><br>${esc(A.error)}`; return; }
    msg.innerHTML = '';
    bind();
    ro = new ResizeObserver(() => draw()); ro.observe(canvas);
    runSearch(); refresh();
  }

  PAGES.atlas = {
    full: true, mount,
    update: () => { if (A.data && !A.error && canvas) refresh(); },
    unmount,
  };
  function unmount() { ro?.disconnect(); ro = null; canvas = null; ctx = null; A.embed = false; A.entry = null; $a('#at-tip')?.setAttribute('hidden', ''); }

  /** Für die Build-Seite: Atlas-Plan eines Builds direkt dort anzeigen (p.atlas = ID in D.atlas) */
  window.ATLAS = {
    // opts.entry: eingebettet in einen Eintrag (Fenster) statt in einen Build; opts.edit: gleich im Bearbeiten-Modus
    mount: (el, planId, opts = {}) => { if (A.planId !== planId) { A.view = null; A.edit = false; } A.planId = planId; if (opts.entry) A.edit = !!opts.edit; return mount(el, { embed: true, entry: opts.entry }); },
    setEdit: (on) => { A.edit = !!on; },
    update: () => { if (A.data && !A.error && canvas) refresh(); },
    unmount,
    toCode: (p) => ({ n: p.name, v: planLine(p), p: p.nodes.map(Number), o: p.opts || {}, m: p.masters || {}, a: activeMaster(p) || undefined }),
    // aus einem Plan-Code: Knoten werden beim Laden des Atlas gegen die Daten seiner Linie geprüft (alte Codes ohne v = vor 1.0)
    lineFor,
    fromCode: (j) => ({ id: uid(), name: String(j.n || L('Atlas', 'Atlas')), tv: typeof j.v === 'string' && /^\d+\.\d+$/.test(j.v) ? j.v : LEGACY, nodes: (Array.isArray(j.p) ? j.p : []).map(String),
      opts: j.o && typeof j.o === 'object' ? j.o : {}, masters: j.m && typeof j.m === 'object' ? j.m : {}, ...(typeof j.a === 'string' ? { master: j.a } : {}), updated: now() }),
  };

  /** Betrachter: Atlas-Version wechseln – der Stand jeder Version bleibt erhalten */
  document.addEventListener('change', async (ev) => {
    if (ev.target.dataset?.change !== 'atlas-line') return;
    const s = sandbox(), from = planLine(s), to = ev.target.value;
    s.keep ||= {};
    s.keep[from] = { nodes: s.nodes, opts: s.opts, masters: s.masters, ...(s.master ? { master: s.master } : {}) };
    const k = s.keep[to] || {};
    delete s.keep[to];
    Object.assign(s, { tv: to, nodes: k.nodes || [], opts: k.opts || {}, masters: k.masters || {} });
    if (k.master) s.master = k.master; else delete s.master;
    save(s); await relineRefresh();
  });

  Object.assign(ACTIONS, {
    'atlas-info-x': () => tap(null),
    'atlas-info-do': () => { const n = nodeOf(A.tap); if (n) toggle(n); },
    'atlas-zoom': (a) => zoomAt(parseFloat(a.dataset.z)),
    'atlas-fit': () => { fit(); draw(); },
    'atlas-jump': (a) => {
      const m = A.mtrees;
      fit(a.dataset.tree === 'masters' && m.length ? { frame: [m[0].frame[0], m[0].frame[1], m[0].frame[2], m.at(-1).frame[3]] } : A.trees.find((t) => t.id === a.dataset.tree)); draw();
    },
    'atlas-side': () => { A.side = !A.side; side(); bar(); },
    'atlas-reset': () => {
      const p = plan();
      if (!p.nodes.length && !Object.keys(p.masters || {}).length) return;
      askConfirm({ title: L('Atlas-Baum zurücksetzen?', 'Reset atlas tree?'), ok: L('Zurücksetzen', 'Reset'),
        text: p.nodes.length ? L(`Alle ${p.nodes.length} geskillten Knoten, gewählten Optionen und Meister von „${p.name}“ werden entfernt.`, `All ${p.nodes.length} allocated nodes, chosen options and masters of “${p.name}” will be removed.`)
          : L(`Die gewählten Atlas-Meister von „${p.name}“ werden entfernt.`, `The chosen atlas masters of “${p.name}” will be removed.`) },
      () => change(L('Atlas-Baum zurückgesetzt', 'Atlas tree reset'), (q) => { q.nodes = []; q.opts = {}; q.masters = {}; delete q.master; }));
    },
    'atlas-rename': () => {
      const p = plan();
      const m = openModal(`${modalHead(L('Plan umbenennen', 'Rename plan'))}
        <div class="modal-body"><label class="field"><span>Name</span><input id="ap-name" value="${esc(p.name)}"></label></div>
        <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
        <button class="btn btn-primary" id="ap-save">${L('Speichern', 'Save')}</button></div>`, { small: true, onKey: (ev) => { if (ev.key === 'Enter') save(); } });
      const save = () => { p.name = $('#ap-name', m).value.trim() || p.name; closeModal(); persist(); bar(); };
      $('#ap-save', m).onclick = save; autoFocus($('#ap-name', m), true);
    },
    'atlas-share': () => { const c = code(plan()); navigator.clipboard.writeText(c).then(() => toast(L('Atlas-Code kopiert – schick ihn deinen Freunden.', 'Atlas code copied – send it to your friends.')), () => toast(c)); },
    'atlas-import': () => {
      const m = openModal(`${modalHead(L('Atlas-Code einfügen', 'Paste atlas code'))}
        <div class="modal-body"><label class="field"><span>Code</span><textarea id="ap-code" placeholder="POE2A1:…" spellcheck="false"></textarea></label></div>
        <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
        <button class="btn btn-primary" id="ap-ok">${L('Importieren', 'Import')}</button></div>`, { small: true });
      $('#ap-ok', m).onclick = async () => {
        let j;
        try { j = readCode($('#ap-code', m).value); } catch { toast(L('Das ist kein gültiger Atlas-Code.', 'That is not a valid atlas code.')); return; }
        const line = typeof j.v === 'string' && /^\d+\.\d+$/.test(j.v) ? j.v : LEGACY;   // alte Codes ohne Version = vor 1.0
        if (!(await ensureLine(line))) { toast(A.error); return; }
        const p = parseCode(j); prune(p);
        const cur = plan();   // im Build/Eintrag: verknüpften Plan ersetzen, sonst den Betrachter
        Object.assign(cur, { tv: line, nodes: p.nodes, opts: p.opts, masters: p.masters, master: p.master }); if (!cur.master) delete cur.master;
        save(cur); closeModal(); A.view = null; refresh(); toast(L(`„${p.name}“ importiert`, `“${p.name}” imported`));
      };
      autoFocus($('#ap-code', m));
    },
    'atlas-masters': () => openMasters(),
    'atlas-fill': () => {
      const p = plan(), add = allNodes().filter((id) => !p.nodes.includes(id));
      if (!add.length) return;
      change(L(`${add.length} Knoten geskillt`, `${add.length} nodes allocated`), (q) => { q.nodes = [...q.nodes, ...add.filter((id) => !q.nodes.includes(id))]; });
    },
    'atlas-nextopt': () => nextOpt(),
    'atlas-mtab': (a) => { A.masterTab = +a.dataset.i; rerenderMasters(); },
    'atlas-mpick': (a) => { if (pickMaster(A.masterNames[A.masterTab] || A.masterNames[0], a.dataset.name)) { rerenderMasters(); refresh(); } },
    'atlas-edit': () => { A.edit = !A.edit; A.hover = null; refresh(); },
    'atlas-mactive': (a) => activate(a.dataset.name),
    'atlas-refresh': async () => {
      toast(L('Lade Atlas-Baum neu …', 'Reloading atlas tree …'));
      try { await fetchLine(A.line, true); useLine(A.line); refresh(); } catch (err) { toast(err.message); }
    },
    'atlas-convert': () => {
      const p = plan(), from = planLine(p);
      askConfirm({ title: L(`Auf den Atlas ${A.current} umstellen?`, `Switch to the ${A.current} atlas?`), ok: L('Umstellen', 'Switch'),
        text: L(`Der Plan nutzt den Atlas ${from}. Im aktuellen Atlas gibt es viele Knoten nicht mehr – die fehlenden fallen weg. Rückgängig ist möglich.`,
          `This plan uses the ${from} atlas. Many nodes no longer exist in the current atlas – missing ones are removed. You can undo this.`) },
      async () => {
        if (!(await ensureLine(A.current))) { toast(A.error); return; }
        A.view = null;
        change(L(`Auf den Atlas ${A.current} umgestellt`, `Switched to the ${A.current} atlas`), (q) => {
          q.tv = A.current; q.nodes = q.nodes.filter((id) => A.nodes.has(id)); prune(q);
          for (const id of Object.keys(q.opts || {})) if (!q.nodes.includes(id)) delete q.opts[id];
        });
        runSearch();
      });
    },
  });
})();
