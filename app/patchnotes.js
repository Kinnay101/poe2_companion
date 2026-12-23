/* PoE2 Companion – Seite „Spiel-Patches“: Patch Notes von Path of Exile 2 zum Suchen und Ordnen.
   Daten: GET /api/patchnotes (patchnotes.py, Texte von poe2db, englisch). Thema und Art jeder Änderung bestimmt diese Datei
   aus Überschrift, Link-Art (Gem/Unique/Passive) und Wortlaut – die Vorlage kennt nur Überschriften.
   (Die Patch Notes des Companion selbst sind changelog.js.) */
(() => {
  const G = { list: null, error: '', v: '', q: '', topic: '', kind: '', by: 'patch', dir: 'new', max: 0, back: '' };
  const STEP = 250;   // so viele Änderungen auf einmal zeichnen
  let el = null, timer = null, loading = null, targets = [];

  const TOPICS = [['skills', 'Skills & Supports', 'Skills & supports'], ['classes', 'Klassen & Aszendenzen', 'Classes & ascendancies'], ['passives', 'Passivbaum', 'Passive tree'],
    ['items', 'Items & Crafting', 'Items & crafting'], ['endgame', 'Endgame', 'Endgame'], ['league', 'Liga', 'League'], ['monsters', 'Monster & Bosse', 'Monsters & bosses'],
    ['campaign', 'Kampagne', 'Campaign'], ['ui', 'Oberfläche & Technik', 'Interface & technical'], ['other', 'Sonstiges', 'Other']];
  const KINDS = [['', 'Alles', 'All'], ['new', 'Neu', 'New'], ['change', 'Geändert', 'Changed'], ['fix', 'Behoben', 'Fixed']];
  const topicName = (id) => { const t = TOPICS.find((x) => x[0] === id); return L(t[1], t[2]); };

  const HEADS = [
    ['classes', /ascendanc|new class|^(titan|warbringer|smith of kitava|gemling|witch ?hunter|tactician|deadeye|pathfinder|amazon|ritualist|spirit walker|acolyte of|invoker|martial artist|blood mage|infernalist|(abyssal )?lich|chronomancer|stormweaver|disciple of|oracle|shaman|assassin|infiltrator|knight)/i],
    ['league', /\bleague\b(?! content)|league changes|conquerors|runes of aldur changes|rise of the abyssal/i],
    ['endgame', /atlas|endgame|\bmaps?\b|breach|delirium|ritual|expedition|\babyss\b|trial|temple|vaal moving|aldur moving|league content/i],
    ['passives', /passive/i], ['items', /unique|\bitems?\b(?! skill)|essence|craft/i], ['skills', /skill|support|\bgems?\b/i], ['monsters', /monster/i],
    ['campaign', /quest|campaign|\bact\b|interlude/i], ['ui', /interface|controller|console|locali[sz]|platform|microtransaction|audio/i],
  ];
  const WORDS = [
    ['classes', /ascendanc/i], ['endgame', /\batlas|waystone|tablet|\bmaps?\b|breach|ritual|delirium|expedition|citadel|pinnacle|abyss|trial of/i],
    ['ui', /crash|performance|controller|tooltip|user interface|\bpanel|\bbutton|keybind|audio|sound|stash|trade|guild|chat|localis|microtransaction|hideout|patcher|loading screen|playstation|xbox/i],
    ['campaign', /quest|\bact \w+\b|campaign/i], ['skills', /skill gem|support gem|\bskills?\b|minion|\bspirit\b/i], ['monsters', /monster|\bboss|\brare enem/i],
    ['items', /unique|\brunes?\b|\bitems?\b|weapon|armour|currency|\borbs?\b|\bmodifiers?\b|flask|charm|jewel|\bgold\b/i],
  ];
  const LINK = { u: 'items', g: 'skills', p: 'passives' };   // Klasse des Links (patchnotes.py KINDS)
  const find = (rules, text) => rules.find(([, re]) => re.test(text))?.[0] || '';
  /** Namen von Gems, Uniques und Passiven, gesammelt aus den Links aller Patches: nicht jede Erwähnung ist verlinkt. */
  const NAMES = new Map();
  function learn(patches) {
    for (const p of patches) for (const b of p.blocks) for (const [, k, name] of String(b[b.length - 1]).matchAll(/class="gp-(\w)"[^>]*>([^<]{3,60})</g)) if (/^[A-Z]/.test(name)) NAMES.set(strip(name), LINK[k]);
  }
  function named(text) {
    const w = text.replace(/[.,:;()"!?]/g, ' ').replace(/'s\b/g, '').split(/\s+/);
    for (let len = 5; len; len--) for (let i = len > 1 ? 0 : 1; i + len <= w.length; i++) { if (!/^[A-Z]/.test(w[i])) continue; const t = NAMES.get(w.slice(i, i + len).join(' ')); if (t) return t; }
    return '';
  }
  const strip = (h) => h.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const plain = (t) => t.toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ');
  const label = (v) => v.toLowerCase();
  const day = (d, month = 'long') => new Date(d.length > 10 ? d : `${d}T12:00:00`).toLocaleDateString(LOCALE(), { day: 'numeric', month, year: 'numeric' });
  const coming = (p) => !!p.date && p.date.length > 10 && Date.parse(p.date) > Date.now();
  /** Wann erschienen; bei kommenden Patches mit Uhrzeit (Ortszeit) und wie lange noch. Ohne Datum: wann der Companion ihn zuerst sah. */
  function when(p, month) {
    if (!p.date) return p.seen ? L(`um den ${day(p.seen, month)}`, `around ${day(p.seen, month)}`) : '';
    return coming(p) ? L(`kommt am ${day(p.date, month)} um ${clock(p.date)} Uhr`, `coming on ${day(p.date, month)} at ${clock(p.date)}`) : day(p.date, month);
  }
  const clock = (d) => new Date(d).toLocaleTimeString(LOCALE(), { hour: '2-digit', minute: '2-digit' });
  function until(d) {
    const h = (Date.parse(d) - Date.now()) / 3600e3;
    if (h < 1) return L('in weniger als einer Stunde', 'in less than an hour');
    const n = Math.round(h < 48 ? h : h / 24);
    return h < 48 ? L(`in ${n} ${n === 1 ? 'Stunde' : 'Stunden'}`, `in ${n} ${n === 1 ? 'hour' : 'hours'}`) : L(`in ${n} Tagen`, `in ${n} days`);
  }

  /** Blöcke → Abschnitte mit verschachtelten Punkten; jeder Punkt kennt Thema, Art und den Text samt Überschriften (zum Suchen). */
  function build(p) {
    const parts = [];
    let part = null, h1 = '', h2 = '', path = [];
    const open = () => { part = { h1, h2, nodes: [] }; parts.push(part); path = []; };
    for (const b of p.blocks) {
      if (b[0] === 'h') { if (b[1] === 1) { h1 = b[2]; h2 = ''; } else h2 = b[2]; part = null; continue; }
      if (!part) open();
      const depth = b[0] === 'i' ? b[1] : 0, html = b[b.length - 1], text = strip(html), up = b[0] === 'i' ? path[Math.min(depth, path.length) - 1] : null;
      const link = LINK[html.match(/class="gp-(\w)"/)?.[1]] || '';
      const n = { p: b[0] === 'p', html, kids: [], own: plain(text) };
      n.all = `${up ? up.all : plain(`${h1} ${h2}`)} ${n.own}`;
      n.topic = find(HEADS, h2) || find(HEADS, h1) || up?.topic || link || find(WORDS, text) || named(text) || 'other';
      n.kind = /bug ?fix|\bfixes\b/i.test(`${h1} ${h2}`) || /^(also )?fixed\b/i.test(text) ? 'fix'
        : /^(\(new\) )?(added|new\b|introduc|there (is|are) (a |now )?new|you can now)/i.test(text) || /^(other )?new (class|content|skill|item|endgame)/i.test(`${h2 || h1}`) ? 'new' : up?.kind || 'change';
      if (b[0] === 'i') { path.length = Math.min(depth, path.length); path.push(n); }
      (up ? up.kids : part.nodes).push(n);
    }
    return { ...p, parts };
  }

  /* ---------------------------------------------------------- Suchen */
  const words = () => plain(G.q).split(' ').filter(Boolean);
  const hit = (n, ws, topic = G.topic) => (!topic || n.topic === topic) && (!G.kind || n.kind === G.kind) && ws.every((w) => n.all.includes(w));
  /** Nur passende Punkte; darüber liegende bleiben als Zusammenhang stehen. → [{n, hit, kids}] */
  const prune = (nodes, ws, topic) => nodes.flatMap((n) => {
    const kids = prune(n.kids, ws, topic), is = hit(n, ws, topic);
    return is || kids.length ? [{ n, hit: is, kids }] : [];
  });
  const count = (list) => list.reduce((a, x) => a + (x.hit ? 1 : 0) + count(x.kids), 0);
  /** Punkte abzählen und nach `left` aufhören. */
  function cut(list, room) {
    const out = [];
    for (const x of list) { if (room.left <= 0) break; if (x.hit) room.left--; out.push({ ...x, kids: cut(x.kids, room) }); }
    return out;
  }
  function mark(html, ws) {
    if (!ws.length) return html;
    const re = new RegExp(`(${ws.map((w) => esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/&#39;|'/g, "(?:'|’|&#39;)")).join('|')})`, 'gi');
    return html.split(/(<[^>]+>)/).map((t) => (t.startsWith('<') ? t : t.replace(re, '<mark>$1</mark>'))).join('');
  }
  const tree = (list, ws) => {
    let html = '', open = false;
    for (const x of list) {
      if (x.n.p !== !open && open) { html += '</ul>'; open = false; }
      if (x.n.p) { html += `<p>${mark(x.n.html, ws)}</p>`; continue; }
      if (!open) { html += '<ul>'; open = true; }
      html += `<li class="${x.hit ? '' : 'gp-ctx'}">${mark(x.n.html, ws)}${x.kids.length ? tree(x.kids, ws) : ''}</li>`;
    }
    return html + (open ? '</ul>' : '');
  };

  /* ---------------------------------------------------------- Zeichnen */
  const shown = () => { const l = G.v === 'all' ? [...G.list] : G.list.filter((p) => p.v === G.v); return G.dir === 'old' ? l.reverse() : l; };
  const headHtml = (p) => `<div class="pn-head"><h2>${esc(label(p.v))}</h2><span class="muted">${esc([when(p), leagueOf(p.v)].filter(Boolean).join(' · '))}</span>${coming(p) ? `<span class="pn-tag">${esc(until(p.date))}</span>` : ''}
    <a class="gp-src" href="${esc(p.url)}" target="_blank" rel="noopener">poe2db ${icon('external')}</a></div>`;
  const leagueOf = (v) => LEAGUES[v.split('.').slice(0, 2).join('.')] || '';

  function results() {
    const ws = words(), room = { left: G.max || STEP }, patches = shown();
    let total = 0, html = '';
    targets = [];
    const section = (part, list, lead) => {
      const c = cut(list, room);
      if (!c.length) return '';
      const title = [part.h1, part.h2].filter(Boolean);
      return `<div class="gp-part">${title.length ? `<h3 ${lead ? `id="${lead}"` : ''}>${title.map((t) => mark(esc(t), ws)).join(`<span class="gp-sep">${icon('right')}</span>`)}</h3>` : ''}${tree(c, ws)}</div>`;
    };
    const patchParts = (p, topic) => p.parts.map((part) => ({ part, list: prune(part.nodes, ws, topic) })).filter((x) => x.list.length);
    if (G.by === 'topic') {
      for (const [id] of TOPICS) {
        if (G.topic && G.topic !== id) continue;
        const per = patches.map((p) => ({ p, parts: patchParts(p, id) })).filter((x) => x.parts.length), n = per.reduce((a, x) => a + x.parts.reduce((b, y) => b + count(y.list), 0), 0);
        if (!n) continue;
        total += n; targets.push([`gp-t-${id}`, topicName(id), n]);
        if (room.left <= 0) continue;
        html += `<section class="pn-ver" id="gp-t-${id}"><div class="pn-head"><h2>${esc(topicName(id))}</h2></div>
          ${per.map(({ p, parts }) => (room.left <= 0 ? '' : `${G.v === 'all' ? `<div class="gp-patch">${esc(label(p.v))}<span class="muted">${esc(when(p))}</span></div>` : ''}${parts.map((x) => section(x.part, x.list)).join('')}`)).join('')}</section>`;
      }
    } else {
      for (const p of patches) {
        const parts = patchParts(p, G.topic), n = parts.reduce((a, x) => a + count(x.list), 0), id = `gp-v-${p.v.replace(/\./g, '-')}`;
        if (!n) continue;
        total += n;
        if (G.v === 'all') targets.push([id, label(p.v), n]);
        if (room.left <= 0 && G.v === 'all') continue;
        let was = '';
        html += `<section class="pn-ver" id="${id}">${headHtml(p)}${parts.map((x, i) => {
          const lead = G.v !== 'all' && x.part.h1 && x.part.h1 !== was ? `gp-s-${i}` : '';
          if (lead) { was = x.part.h1; targets.push([lead, x.part.h1, 0]); }
          return room.left <= 0 ? '' : section(x.part, x.list, lead);
        }).join('')}</section>`;
      }
    }
    if (!total) {
      return `<div class="empty"><strong>${L('Nichts gefunden', 'Nothing found')}</strong>${L('Die Texte sind auf Englisch. Such am besten mit dem englischen Namen oder nimm einen Filter weg.', 'Try fewer words, or remove a filter.')}</div>`;
    }
    const drawn = (G.max || STEP) - Math.max(0, room.left);
    return `${html}${total > drawn ? `<button class="btn gp-more" data-action="gp-more">${L(`Mehr anzeigen (noch ${total - drawn})`, `Show more (${total - drawn} left)`)}</button>` : ''}`;
  }
  function total() { const ws = words(); return shown().reduce((a, p) => a + p.parts.reduce((b, x) => b + count(prune(x.nodes, ws, G.topic)), 0), 0); }
  function topics() {
    const ws = words(), n = new Map();
    const walk = (list) => { for (const x of list) { if (hit(x, ws, '')) n.set(x.topic, (n.get(x.topic) || 0) + 1); walk(x.kids); } };
    for (const p of shown()) for (const part of p.parts) walk(part.nodes);
    return `<button class="chip ${G.topic ? '' : 'on'}" data-action="gp-topic" data-id="">${L('Alle Themen', 'All topics')}</button>${TOPICS.filter(([id]) => n.get(id) || G.topic === id)
      .map(([id]) => `<button class="chip ${G.topic === id ? 'on' : ''}" data-action="gp-topic" data-id="${id}">${esc(topicName(id))} <span class="muted">${n.get(id) || 0}</span></button>`).join('')}`;
  }
  const seg = (name, list, on) => `<div class="seg" role="group">${list.map(([id, de, en]) => `<button class="${on === id ? 'on' : ''}" aria-pressed="${on === id}" data-action="${name}" data-id="${id}">${L(de, en)}</button>`).join('')}</div>`;
  function picker() {
    const lines = [...new Set(G.list.map((p) => p.v.split('.').slice(0, 2).join('.')))];
    return `<select class="select" id="gp-v" aria-label="Patch"><option value="all" ${G.v === 'all' ? 'selected' : ''}>${L('Alle Patches', 'All patches')}</option>
      ${lines.map((l) => `<optgroup label="${esc([l, LEAGUES[l]].filter(Boolean).join(' · '))}">${G.list.filter((p) => p.v.startsWith(`${l}.`)).map((p) => `<option value="${esc(p.v)}" ${p.v === G.v ? 'selected' : ''}>${esc([label(p.v), p.date || p.seen ? day(p.date || p.seen, 'short') : '', coming(p) ? L('kommt', 'coming') : ''].filter(Boolean).join(' · '))}</option>`).join('')}</optgroup>`).join('')}</select>`;
  }
  /** Angekündigte Patches ohne Patch Notes */
  const ahead = () => (G.next || []).filter(coming).map((p) => `<div class="gp-next">${icon('refresh')}<span>${L('Nächster Patch', 'Next patch')}: <b>${esc(label(p.v))}</b> ${esc(when(p))}</span><span class="pn-tag">${esc(until(p.date))}</span></div>`).join('');
  const controls = () => `${picker()}${seg('gp-kind', KINDS, G.kind)}${seg('gp-by', [['patch', 'Nach Patch', 'By patch'], ['topic', 'Nach Thema', 'By topic']], G.by)}
    ${G.v === 'all' ? seg('gp-dir', [['new', 'Neueste zuerst', 'Newest first'], ['old', 'Älteste zuerst', 'Oldest first']], G.dir) : ''}`;
  const side = () => (targets.length < 2 ? '' : `<nav class="pn-nav gp-nav" aria-label="${L('Springen zu', 'Jump to')}"><div class="pn-nav-title">${G.by === 'topic' ? L('Themen', 'Topics') : G.v === 'all' ? 'Patches' : L('Abschnitte', 'Sections')}</div>
    ${targets.map(([id, name, n]) => `<button class="pn-nav-item" data-action="gp-jump" data-id="${id}"><span>${esc(name)}</span>${n ? `<span class="muted">${n}</span>` : ''}</button>`).join('')}</nav>`);

  /** Alles unter dem Suchfeld neu zeichnen – das Feld selbst bleibt, damit man weitertippen kann. */
  function fill() {
    if (!el || !G.list) return;
    const out = results(), n = G.q.trim() || G.topic || G.kind ? total() : 0;
    for (const [name, html] of [['controls', controls()], ['topics', topics()]]) { const b = $(`[data-gp="${name}"]`, el), x = b.scrollLeft; b.innerHTML = html; b.scrollLeft = x; }   // gewischte Zeile bleibt, wo sie war
    $('[data-gp="count"]', el).textContent = n ? L(`${n.toLocaleString(LOCALE())} ${n === 1 ? 'Änderung' : 'Änderungen'}`, `${n.toLocaleString(LOCALE())} ${n === 1 ? 'change' : 'changes'}`) : '';
    $('[data-gp="out"]', el).innerHTML = `<div class="pn-list">${out}</div>${side()}`;
    $('.gp-clear', el).hidden = !G.q;
  }
  function draw() {
    if (!el) return;
    const top = pageHead(L('Spiel-Patches', 'Game patches'), L('Die Patch Notes von Path of Exile 2. Such nach einem Skill, Item oder Boss und sieh, was sich wann geändert hat.', 'The patch notes of Path of Exile 2. Search for a skill, item or boss and see what changed and when.'));
    if (!G.list) { el.innerHTML = top + (G.error ? `<div class="empty"><strong>${L('Patch Notes nicht erreichbar', 'Patch notes not available')}</strong>${esc(G.error)}<br><button class="btn" data-action="gp-again">${L('Nochmal versuchen', 'Try again')}</button></div>` : `<div class="empty"><span class="spinner"></span> ${L('Patch Notes werden geladen …', 'Loading the patch notes …')}</div>`); return; }
    el.innerHTML = `${top}${ahead()}<div class="gp-find"><label class="search inline-search">${icon('search')}<input id="gp-q" type="search" placeholder="${L('In allen Patches suchen, z. B. Eviscerate …', 'Search all patches, e.g. Eviscerate …')}" value="${esc(G.q)}" autocomplete="off" spellcheck="false"></label>
        <button class="btn btn-sm gp-clear" data-action="gp-clear" ${G.q ? '' : 'hidden'}>${L('Suche löschen', 'Clear search')}</button><span class="muted" data-gp="count" aria-live="polite"></span></div>
      <div class="gp-bar" data-gp="controls"></div><div class="chip-row" data-gp="topics"></div><div class="pn-wrap" data-gp="out"></div>
      <p class="muted small">${L('Texte von Grinding Gear Games, bereitgestellt von', 'Texts by Grinding Gear Games, provided by')} <a href="https://poe2db.tw/us/" target="_blank" rel="noopener">poe2db</a> (CC BY-NC-SA 3.0). ${L('Themen und Art der Änderung ordnet der Companion selbst zu, das kann im Einzelfall danebenliegen.', 'Topics and the kind of change are assigned by the companion and can be off now and then.')}</p>`;
    fill();
  }

  async function load(refresh) {
    if (loading) return loading;
    G.error = '';
    loading = (async () => {
      try {
        const r = await fetch(`api/patchnotes${refresh ? '?refresh=1' : ''}`), j = await r.json().catch(() => ({}));
        if (r.status === 404 && !window.STATIC) throw new Error(L('Diese Seite ist neu. Starte den Companion neu, dann ist sie da.', 'This page is new. Restart the companion to use it.'));
        if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
        learn(j.patches);
        G.list = j.patches.map(build);
        G.next = j.next; G.at = Date.now();
        if (G.v !== 'all' && !G.list.some((p) => p.v === G.v)) G.v = G.list[0].v;
      } catch (e) { if (!G.list) G.error = e.message; }
      loading = null;
      draw();
    })();
    return loading;
  }

  /* ---------------------------------------------------------- Bedienung */
  const reset = () => { G.max = 0; };
  function search(q) {
    const had = !!G.q.trim(), has = !!q.trim();
    G.q = q;
    if (has && !had && G.v !== 'all') { G.back = G.v; G.v = 'all'; }        // gesucht wird erst einmal überall
    if (!has && had && G.back) { if (G.v === 'all') G.v = G.back; G.back = ''; }   // und danach wieder der Patch von vorher
    reset(); fill();
  }
  document.addEventListener('input', (ev) => { if (ev.target.id === 'gp-q' && el) { clearTimeout(timer); const q = ev.target.value; timer = setTimeout(() => { if (el) search(q); }, 130); } });
  document.addEventListener('change', (ev) => { if (ev.target.id === 'gp-v' && el) { G.v = ev.target.value; G.back = ''; reset(); fill(); $('#gp-v', el)?.focus(); } });
  Object.assign(ACTIONS, {
    'gp-topic': (a) => { G.topic = G.topic === a.dataset.id ? '' : a.dataset.id; reset(); fill(); },
    'gp-kind': (a) => { G.kind = a.dataset.id; reset(); fill(); },
    'gp-by': (a) => { G.by = a.dataset.id; reset(); fill(); },
    'gp-dir': (a) => { G.dir = a.dataset.id; reset(); fill(); },
    'gp-more': () => { G.max = (G.max || STEP) + STEP * 2; fill(); },
    'gp-clear': () => { clearTimeout(timer); $('#gp-q', el).value = ''; search(''); autoFocus($('#gp-q', el)); },
    'gp-again': () => { load(); draw(); },
    /** Ziel noch nicht gezeichnet (weiter unten)? Dann erst alles bis dorthin zeichnen. */
    'gp-jump': (a) => { if (!document.getElementById(a.dataset.id)) { G.max = 1e6; fill(); } document.getElementById(a.dataset.id)?.scrollIntoView({ block: 'start' }); },
  });

  PAGES.patches = {
    mount(e) { el = e; draw(); if (!G.list || Date.now() - G.at > 3600e3) load(); if (G.list) autoFocus($('#gp-q', el)); },
    update() { if (document.activeElement?.id !== 'gp-q') draw(); },
    unmount() { clearTimeout(timer); el = null; },
  };
})();
