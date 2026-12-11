'use strict';
/* Atlas-Baum von PoE2: Hauptbaum + Unterbäume der Liga-Mechaniken (Breach, Delirium, Ritual, …).
   Daten aus den Spieldateien (RePoE), Bilder von poe2db – beides über den eigenen Server zwischengespeichert. */
(() => {
  const A = { data: null, error: null, nodes: null, adj: null, edges: null, trees: [], planId: null, view: null, hover: null,
    search: '', results: [], resultIdx: -1, side: !matchMedia('(max-width: 760px)').matches, img: {}, masters: [], masterNames: [], masterTab: 0,
    embed: false, edit: false };   // edit: nur im Bearbeiten-Modus lassen sich Knoten, Optionen und Meister ändern   // embed: in der Build-Seite (ohne Plan-Auswahl; Import ersetzt den verknüpften Plan)
  const MASTER_PICKS = 4;
  const SIZE = { normal: 54, notable: 80, keystone: 110, jewel: 64 };
  const FRAME = { normal: 1.55, notable: 1.6, keystone: 1.5, jewel: 1.55 };
  const TREE_NAMES = { main: ['Hauptbaum', 'Main tree'] };
  const treeOf = (n) => n.sub || 'main';
  const treeLabel = (t) => TREE_NAMES[t] ? L(...TREE_NAMES[t]) : t;

  /* ---------------------------------------------------------- Laden */
  async function load(refresh = false) {
    A.error = null;
    try {
      const r = await fetch('api/atlas' + (refresh ? '?refresh=1' : ''));
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      prepare(j);
    } catch (err) { A.error = err.message; }
  }

  function prepare(data) {
    A.data = data;
    A.masters = data.masters || [];
    A.masterNames = [...new Set(A.masters.map((m) => m.master))];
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
    for (const p of D.atlas) p.nodes = p.nodes.filter((id) => A.nodes.has(id));
  }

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
  function plan() {
    let p = D.atlas.find((t) => t.id === A.planId) || D.atlas[0];
    if (!p) { p = { id: uid(), name: L('Mein Atlas', 'My atlas'), nodes: [], updated: now() }; D.atlas.push(p); persist(); }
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
        <button class="icon-btn" data-action="entry-atlas-unlink" data-entry="${A.entry}" title="${L('Verknüpfung mit diesem Eintrag lösen (der Plan bleibt im Atlas-Baum)', 'Unlink from this entry (the plan stays in the atlas tree)')}">${icon('x')}</button>`
        : `<button class="icon-btn" data-action="build-atlas-unlink" title="${L('Verknüpfung mit diesem Build lösen (der Plan bleibt im Atlas-Baum)', 'Unlink from this build (the plan stays in the atlas tree)')}">${icon('x')}</button>`}
      </div>` + barRest(p, pts) : `
      <div class="tb-group">
        <select class="select" data-change="atlas-plan">${D.atlas.map((t) => `<option value="${t.id}" ${t.id === p.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
        <button class="icon-btn" data-action="atlas-new" title="${L('Neuer Plan', 'New plan')}">${icon('plus')}</button>
        <button class="icon-btn" data-action="atlas-rename" title="${L('Umbenennen', 'Rename')}">${icon('edit')}</button>
        <button class="icon-btn" data-action="atlas-import" title="${L('Code einfügen', 'Paste code')}">${icon('download')}</button>
        <button class="icon-btn" data-action="atlas-share" title="${L('Als Code teilen', 'Share as code')}">${icon('share')}</button>
        <button class="icon-btn" data-action="atlas-delete" title="${L('Plan löschen', 'Delete plan')}">${icon('trash')}</button>
      </div>` + barRest(p, pts);
    const input = $a('#at-search');
    input.addEventListener('input', () => { A.search = input.value; runSearch(); });
    input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); nextResult(ev.shiftKey ? -1 : 1); } });
  }
  const barRest = (p, pts) => `
      <div class="seg at-jump">${A.trees.map((t) => `<button data-action="atlas-jump" data-tree="${t.id}">${esc(treeLabel(t.id))}${pts[t.id] ? ` <b>${pts[t.id]}</b>` : ''}</button>`).join('')}</div>
      <label class="search tree-search">${icon('search')}<input id="at-search" placeholder="${L('Knoten suchen …', 'Search nodes …')}" value="${esc(A.search)}" spellcheck="false">
        <span class="muted small" id="at-count">${A.search.length > 1 ? A.results.length : ''}</span></label>
      ${A.masters.length ? masterButton(p) : ''}
      <button class="btn btn-sm ${A.edit ? 'btn-primary' : ''}" data-action="atlas-edit">${A.edit ? `${icon('check')}${L('Fertig', 'Done')}` : `${icon('edit')}${L('Bearbeiten', 'Edit')}`}</button>
      <button class="icon-btn ${A.side ? 'on' : ''}" data-action="atlas-side" title="${L('Zusammenfassung', 'Summary')}">${icon('sidebar')}</button>`;

  function runSearch() {
    const q = A.search.trim().toLowerCase();
    A.results = q.length < 2 ? [] : [...A.nodes.values()].filter((n) => usable(n) && (n.n.toLowerCase().includes(q) || n.s.some((s) => s.toLowerCase().includes(q)))).map((n) => n.id);
    A.resultIdx = -1;
    const c = $a('#at-count'); if (c) c.textContent = q.length > 1 ? A.results.length : '';
    draw();
  }
  function nextResult(dir) {
    if (!A.results.length) return;
    A.resultIdx = (A.resultIdx + dir + A.results.length) % A.results.length;
    const n = A.nodes.get(A.results[A.resultIdx]);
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
    return `<button class="btn btn-sm at-mbtn" data-action="atlas-masters" title="${esc(`${L('Aktiver Meister', 'Active master')}: ${m}\n${masterPicks(p, m).map((x) => x.name).join(', ')}`)}">${icon('star')}<b>${esc(m.split(/['’ ]/)[0])}</b>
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
      p.opts[n.id] = +b.dataset.i; p.updated = now(); persist(); closeModal(); refresh();
      if (run && openOpts(p).length) setTimeout(nextOpt, 120);   // gleich die nächste offene Auswahl
    });
    $('#at-unalloc', m).onclick = () => { closeModal(); p.nodes = p.nodes.filter((id) => id !== n.id); prune(p); p.updated = now(); persist(); refresh(); };
  }

  function masterHtml() {
    const p = plan(), name = A.masterNames[A.masterTab] || A.masterNames[0];
    const picks = p.masters[name] || [];
    const list = A.masters.filter((m) => m.master === name).sort((a, b) => a.tier - b.tier);
    const act = activeMaster(p);
    return `<div class="seg at-mtabs">${A.masterNames.map((m, i) => `<button class="${m === name ? 'on' : ''}" data-action="atlas-mtab" data-i="${i}">${m === act ? `${icon('star')}` : ''}${esc(m)} <b>${(p.masters[m] || []).length}</b></button>`).join('')}</div>
      <div class="at-mhead">${L('Gewählt', 'Selected')}: <b>${picks.length}</b> / ${MASTER_PICKS}
        ${name === act ? `<span class="at-mactive">${icon('star')}${L('Aktiver Meister', 'Active master')}</span>`
          : picks.length && A.edit ? `<button class="btn btn-sm" data-action="atlas-mactive" data-name="${esc(name)}">${L('Als aktiven Meister setzen', 'Make active master')}</button>` : ''}
        ${A.edit ? '' : `<div class="at-mview">${icon('edit')}${L('Nur ansehen – zum Ändern im Atlas-Baum auf „Bearbeiten“ klicken.', 'View only – click “Edit” in the atlas tree to make changes.')}</div>`}
        <div class="muted small">${L('Im Spiel ist immer nur ein Meister aktiv. Jede Reihe schaltest du über Aufgaben des Meisters frei. Die Auswahl der anderen Meister bleibt hier gespeichert, zählt aber nicht.', 'Only one master can be active in game. Each row is unlocked through the master’s missions. Picks for the other masters stay saved here but don’t count.')}</div></div>
      <div class="at-mgrid">${list.map((m) => `<button class="at-mcard ${picks.includes(m.name) ? 'on' : ''}" data-action="atlas-mpick" data-name="${esc(m.name)}" title="${esc(m.s.join(String.fromCharCode(10)))}">
          <img src="atlas-art/${esc(m.icon)}.webp" alt="" loading="lazy"><b>${esc(m.name)}</b><span class="at-mtier">T${m.tier}</span>
          <small>${m.s.map(esc).join('<br>')}</small></button>`).join('')}</div>
      <p class="muted small">${L('Quelle', 'Source')}: poe2db (CC BY-NC-SA)</p>`;
  }
  function openMasters() {
    openModal(`${modalHead(L('Atlas-Meister', 'Atlas masters'))}<div class="modal-body" id="at-mbody">${masterHtml()}</div>`);
  }
  const rerenderMasters = () => { const b = $a('#at-mbody'); if (b) b.innerHTML = masterHtml(); };

  const refresh = () => { bar(); tools(); side(); draw(); };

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
    el.hidden = !A.edit;
    if (!A.edit) return;
    const p = plan(), open = openOpts(p).length, missing = allNodes().filter((id) => !p.nodes.includes(id)).length;
    el.innerHTML = `${missing ? `<button class="btn btn-sm" data-action="atlas-fill" title="${L('Alle Knoten in allen Bereichen skillen', 'Allocate every node in every area')}">${icon('check')}${L('Alles skillen', 'Allocate all')}</button>` : ''}
      ${open ? `<button class="btn btn-sm at-open" data-action="atlas-nextopt" title="${L('Die Knoten mit Auswahl nacheinander öffnen', 'Open the choice nodes one after another')}"><span class="at-q">?</span>${L(`${open} ${open === 1 ? 'Option' : 'Optionen'} wählen`, `Choose ${open} ${open === 1 ? 'option' : 'options'}`)}</button>` : ''}
      ${!missing && !open ? `<span class="muted small">${L('Alles geskillt, alle Optionen gewählt.', 'Everything allocated, all options chosen.')}</span>` : ''}
      <button class="icon-btn" data-action="atlas-reset" title="${L('Zurücksetzen', 'Reset')}">${icon('refresh')}</button>`;
  }
  function nextOpt() {
    const n = openOpts(plan())[0];
    if (!n) { toast(L('Alle Optionen gewählt.', 'All options chosen.')); return; }
    A.view = { cx: n.x, cy: n.y, s: Math.max(A.view?.s || 0, 0.22) }; draw();
    openChoice(n, false, true);
  }

  /* ---------------------------------------------------------- Zeichnen */
  function fit(t) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (t) { A.view = { cx: t.cx, cy: t.cy, s: Math.min(w / (t.w + 900), h / (t.h + 900), 0.35) }; return; }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of A.nodes.values()) { x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y); x1 = Math.max(x1, n.x); y1 = Math.max(y1, n.y); }
    A.view = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: Math.min(w / (x1 - x0 + 800), h / (y1 - y0 + 800)) };
  }
  function draw() { if (!canvas || !A.nodes || raf) return; raf = requestAnimationFrame(() => { raf = 0; paint(); }); }

  function paint() {
    const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    if (!A.view) fit();
    const { cx, cy, s } = A.view, p = plan(), alloc = new Set(p.nodes);
    const roots = new Set(A.trees.map((t) => t.root));
    const isOn = (id) => alloc.has(id) || roots.has(id);
    const preview = new Set(A.edit && A.hover ? shortestPath(p, A.hover) || [] : []);
    const hits = new Set(A.results);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2); ctx.scale(s, s); ctx.translate(-cx, -cy);
    const pad = 300 / s, vx0 = cx - w / 2 / s - pad, vx1 = cx + w / 2 / s + pad, vy0 = cy - h / 2 / s - pad, vy1 = cy + h / 2 / s + pad;
    const onScreen = (n) => n.x > vx0 && n.x < vx1 && n.y > vy0 && n.y < vy1;

    // Hintergrund der Unterbäume + Name
    for (const t of A.trees) {
      if (t.bg) {
        const im = img(t.bg), size = Math.max(t.w, t.h) + 1100;
        if (im) { ctx.globalAlpha = 0.55; ctx.drawImage(im, t.cx - size / 2, t.cy - size / 2, size, size); ctx.globalAlpha = 1; }
      }
      if (t.id !== 'main') {   // dünner Rahmen als Abgrenzung (Platz oben für den Namen)
        const pd = 300, top = 330;
        ctx.beginPath(); ctx.roundRect(t.cx - t.w / 2 - pd, t.cy - t.h / 2 - pd - top, t.w + 2 * pd, t.h + 2 * pd + top, 260);
        ctx.lineWidth = Math.max(1 / s, 8); ctx.strokeStyle = 'rgba(233,194,122,0.28)'; ctx.stroke();
      }
      ctx.fillStyle = 'rgba(233,194,122,0.85)'; ctx.font = `650 ${Math.max(14 / s, 90)}px Segoe UI, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(treeLabel(t.id), t.cx, t.cy - t.h / 2 - 160);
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
    for (const n of A.nodes.values()) {
      if (!usable(n) || n.k === 'root') continue;
      const d = Math.hypot(n.x - x, n.y - y), lim = Math.max((SIZE[n.k] || 54) * 0.75, 10 / s);
      if (d < lim && d < bestD) { best = n; bestD = d; }
    }
    return best;
  }

  function tip(n, mx, my) {
    const el = $a('#at-tip');
    if (!n) { el.hidden = true; return; }
    const p = plan(), alloc = p.nodes.includes(n.id), path = alloc ? null : shortestPath(p, n.id);
    const kind = { normal: L('Atlas-Passiv', 'Atlas passive'), notable: 'Notable', keystone: 'Keystone' }[n.k] || '';
    el.innerHTML = `<div class="tt-name k-${n.k}">${esc(n.n || kind)}</div><div class="tt-kind">${kind} · ${esc(treeLabel(treeOf(n)))}</div>
      ${n.s.length ? `<div class="tt-stats">${n.s.map((x) => esc(x).replace(/\n/g, '<br>')).join('<br>')}</div>` : ''}
      ${n.o ? `<div class="tt-opts">${n.o.map((t, i) => `<div class="${p.opts?.[n.id] === i ? 'on' : ''}"><b>${i + 1}</b> ${esc(t)}</div>`).join('')}</div>` : ''}
      ${n.f ? `<div class="tt-flavour">${esc(n.f)}</div>` : ''}
      <div class="tt-hint">${!A.edit ? L('Zum Ändern oben auf „Bearbeiten“ klicken', 'Click “Edit” above to make changes') : alloc && n.o ? L('Klick: Option wählen oder entfernen', 'Click: choose option or remove') : alloc ? L('Klick: entfernen', 'Click: remove') : path ? L(`Klick: skillen (+${path.length} ${path.length === 1 ? 'Punkt' : 'Punkte'})`, `Click: allocate (+${path.length} ${path.length === 1 ? 'point' : 'points'})`) : L('Nicht erreichbar', 'Not reachable')}</div>`;
    el.hidden = false;
    const wrap = $a('#at-wrap').getBoundingClientRect();
    el.style.left = Math.min(mx + 18, wrap.width - el.offsetWidth - 8) + 'px';
    el.style.top = Math.min(my + 18, wrap.height - el.offsetHeight - 8) + 'px';
  }

  function toggle(n) {
    const p = plan();
    if (!A.edit) { toast(L('Nur ansehen – zum Ändern oben auf „Bearbeiten“ klicken.', 'View only – click “Edit” above to make changes.')); return; }
    if (p.nodes.includes(n.id)) {
      if (n.o) { tip(null); openChoice(n, false); return; }
      p.nodes = p.nodes.filter((id) => id !== n.id); prune(p);
    } else {
      const path = shortestPath(p, n.id);
      if (!path) { toast(L('Dieser Knoten ist nicht erreichbar.', 'This node can’t be reached.')); return; }
      p.nodes.push(...path);
    }
    p.updated = now(); persist(); refresh();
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
        if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
        if (drag.moved) { A.view.cx = drag.cx - dx / A.view.s; A.view.cy = drag.cy - dy / A.view.s; tip(null); A.hover = null; draw(); return; }
      }
      const n = nodeAt(mx, my);
      if ((n?.id || null) !== A.hover) { A.hover = n?.id || null; draw(); }
      canvas.style.cursor = n ? 'pointer' : 'grab';
      tip(n, mx, my);
    });
    canvas.addEventListener('pointerup', (ev) => {
      if (drag && !drag.moved && ev.button === 0) { const r = canvas.getBoundingClientRect(); const n = nodeAt(ev.clientX - r.left, ev.clientY - r.top); if (n) toggle(n); }
      drag = null;
    });
    canvas.addEventListener('pointerleave', () => { A.hover = null; tip(null); draw(); });
    canvas.addEventListener('wheel', (ev) => { ev.preventDefault(); const r = canvas.getBoundingClientRect(); zoomAt(ev.deltaY < 0 ? 1.18 : 1 / 1.18, ev.clientX - r.left, ev.clientY - r.top); }, { passive: false });
  }

  /* ---------------------------------------------------------- Teilen */
  const code = (p) => 'POE2A1:' + btoa(unescape(encodeURIComponent(JSON.stringify({ n: p.name, p: p.nodes.map(Number), o: p.opts || {}, m: p.masters || {}, a: activeMaster(p) || undefined })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function parseCode(c) {
    const j = JSON.parse(decodeURIComponent(escape(atob(c.trim().replace(/^POE2A1:/, '').replace(/-/g, '+').replace(/_/g, '/')))));
    const nodes = (j.p || []).map(String).filter((id) => A.nodes.has(id));
    const opts = Object.fromEntries(Object.entries(j.o || {}).filter(([id, i]) => nodes.includes(id) && Number.isInteger(i) && A.nodes.get(id).o?.[i]));
    const masters = Object.fromEntries(Object.entries(j.m || {}).map(([m, l]) => [m, (Array.isArray(l) ? l : []).filter((x) => A.masters.some((y) => y.master === m && y.name === x)).slice(0, MASTER_PICKS)]).filter(([, l]) => l.length));
    const out = { id: uid(), name: j.n || L('Importierter Atlas', 'Imported atlas'), nodes, opts, masters, updated: now() };
    if (masters[j.a]) out.master = j.a;
    return out;
  }

  /* ---------------------------------------------------------- Einbinden */
  async function mount(el, opts = {}) {
    A.embed = !!opts.embed; A.entry = opts.entry || null;
    shell(el);
    canvas = $a('#at-canvas'); ctx = canvas.getContext('2d');
    const msg = $a('#at-msg');
    if (!A.data) {
      msg.innerHTML = `<span class="spinner"></span>${L('Lade den Atlas-Baum …', 'Loading the atlas tree …')}`;
      await load();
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
    toCode: (p) => ({ n: p.name, p: p.nodes.map(Number), o: p.opts || {}, m: p.masters || {}, a: activeMaster(p) || undefined }),
    // aus einem Plan-Code: Knoten werden beim Laden des Atlas gegen die Daten geprüft (prepare)
    fromCode: (j) => ({ id: uid(), name: String(j.n || L('Atlas', 'Atlas')), nodes: (Array.isArray(j.p) ? j.p : []).map(String),
      opts: j.o && typeof j.o === 'object' ? j.o : {}, masters: j.m && typeof j.m === 'object' ? j.m : {}, ...(typeof j.a === 'string' ? { master: j.a } : {}), updated: now() }),
  };

  Object.assign(ACTIONS, {
    'atlas-zoom': (a) => zoomAt(parseFloat(a.dataset.z)),
    'atlas-fit': () => { fit(); draw(); },
    'atlas-jump': (a) => { fit(A.trees.find((t) => t.id === a.dataset.tree)); draw(); },
    'atlas-side': () => { A.side = !A.side; side(); bar(); },
    'atlas-reset': () => {
      const p = plan();
      if (!p.nodes.length && !Object.keys(p.masters || {}).length) return;
      askConfirm({ title: L('Atlas-Baum zurücksetzen?', 'Reset atlas tree?'), ok: L('Zurücksetzen', 'Reset'),
        text: p.nodes.length ? L(`Alle ${p.nodes.length} geskillten Knoten, gewählten Optionen und Meister von „${p.name}“ werden entfernt.`, `All ${p.nodes.length} allocated nodes, chosen options and masters of “${p.name}” will be removed.`)
          : L(`Die gewählten Atlas-Meister von „${p.name}“ werden entfernt.`, `The chosen atlas masters of “${p.name}” will be removed.`) },
      () => undoable(L('Atlas-Plan zurückgesetzt', 'Atlas plan reset'), () => { const q = plan(); q.nodes = []; q.opts = {}; q.masters = {}; delete q.master; }));
    },
    'atlas-new': () => { const p = { id: uid(), name: L(`Atlas ${D.atlas.length + 1}`, `Atlas ${D.atlas.length + 1}`), nodes: [], updated: now() }; D.atlas.push(p); A.planId = p.id; A.edit = true; persist(); refresh(); },
    'atlas-rename': () => {
      const p = plan();
      const m = openModal(`${modalHead(L('Plan umbenennen', 'Rename plan'))}
        <div class="modal-body"><label class="field"><span>Name</span><input id="ap-name" value="${esc(p.name)}"></label></div>
        <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
        <button class="btn btn-primary" id="ap-save">${L('Speichern', 'Save')}</button></div>`, { small: true, onKey: (ev) => { if (ev.key === 'Enter') save(); } });
      const save = () => { p.name = $('#ap-name', m).value.trim() || p.name; closeModal(); persist(); bar(); };
      $('#ap-save', m).onclick = save; $('#ap-name', m).select();
    },
    'atlas-delete': () => { const p = plan(); undoable(L(`„${p.name}“ gelöscht`, `“${p.name}” deleted`), () => { D.atlas = D.atlas.filter((t) => t.id !== p.id); A.planId = null; }); },
    'atlas-share': () => { const c = code(plan()); navigator.clipboard.writeText(c).then(() => toast(L('Atlas-Code kopiert – schick ihn deinen Freunden.', 'Atlas code copied – send it to your friends.')), () => toast(c)); },
    'atlas-import': () => {
      const m = openModal(`${modalHead(L('Atlas-Code einfügen', 'Paste atlas code'))}
        <div class="modal-body"><label class="field"><span>Code</span><textarea id="ap-code" placeholder="POE2A1:…" spellcheck="false"></textarea></label></div>
        <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
        <button class="btn btn-primary" id="ap-ok">${L('Importieren', 'Import')}</button></div>`, { small: true });
      $('#ap-ok', m).onclick = () => {
        try {
          const p = parseCode($('#ap-code', m).value); prune(p);
          if (A.embed) { const cur = plan(); Object.assign(cur, { nodes: p.nodes, opts: p.opts, masters: p.masters, master: p.master, updated: now() }); if (!cur.master) delete cur.master; }   // im Build: verknüpften Plan ersetzen
          else { D.atlas.push(p); A.planId = p.id; }
          persist(); closeModal(); refresh(); toast(L(`„${p.name}“ importiert`, `“${p.name}” imported`));
        }
        catch { toast(L('Das ist kein gültiger Atlas-Code.', 'That is not a valid atlas code.')); }
      };
      $('#ap-code', m).focus();
    },
    'atlas-masters': () => openMasters(),
    'atlas-fill': () => {
      const p = plan(), add = allNodes().filter((id) => !p.nodes.includes(id));
      if (!add.length) return;
      undoable(L(`${add.length} Knoten geskillt`, `${add.length} nodes allocated`), () => { const q = plan(); q.nodes = [...q.nodes, ...add.filter((id) => !q.nodes.includes(id))]; });
    },
    'atlas-nextopt': () => nextOpt(),
    'atlas-mtab': (a) => { A.masterTab = +a.dataset.i; rerenderMasters(); },
    'atlas-mpick': (a) => {
      if (!A.edit) { toast(L('Nur ansehen – zum Ändern im Atlas-Baum auf „Bearbeiten“ klicken.', 'View only – click “Edit” in the atlas tree to make changes.')); return; }
      const p = plan(), name = A.masterNames[A.masterTab] || A.masterNames[0];
      const l = (p.masters[name] ||= []), x = a.dataset.name;
      if (l.includes(x)) l.splice(l.indexOf(x), 1);
      else if (l.length >= MASTER_PICKS) { toast(L(`Höchstens ${MASTER_PICKS} Knoten pro Meister.`, `At most ${MASTER_PICKS} nodes per master.`)); return; }
      else l.push(x);
      if (!l.length) delete p.masters[name];
      if (l.length) p.master = name; else if (p.master === name) delete p.master;   // wer gerade gewählt wird, ist aktiv
      p.updated = now(); persist(); rerenderMasters(); bar(); side();
    },
    'atlas-edit': () => { A.edit = !A.edit; A.hover = null; refresh(); },
    'atlas-mactive': (a) => {
      if (!A.edit) return; const p = plan(); p.master = a.dataset.name; p.updated = now(); persist(); rerenderMasters(); bar(); side(); },
    'atlas-refresh': async () => { toast(L('Lade Atlas-Baum neu …', 'Reloading atlas tree …')); await load(true); if (A.error) toast(A.error); else refresh(); },
  });

  document.addEventListener('change', (ev) => {
    if (ev.target.dataset?.change !== 'atlas-plan') return;
    A.planId = ev.target.value; A.edit = false; refresh();
  });
})();
