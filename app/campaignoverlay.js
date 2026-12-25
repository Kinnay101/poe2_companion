/* PoE2 Companion – Kampagnen-Guide im Spiel (nur PC): zeichnet eine kleine Karte zum Gebiet, in dem man gerade ist (render), auf Tastendruck
   oder Klick eine große mit allen Boni zum Abhaken (renderBig), mit den Bausteinen aus gamecard.js, und schickt sie an den
   Server, der sie über dem Spiel zeigt (overlay.py, Card). Grundlage ist nur das Spielprotokoll; vom Bildschirm wird nichts gelesen.
   Wartet mit einer offenen Anfrage (api/guide/wait), weil Timer in einem verdeckten Fenster gebremst werden.
   Tasten und an/aus: cache/stashkey.json (guide, gkey, tkey), alles andere D.settings.guideOverlay (nur Abweichungen, opt()). */
const GUIDE_OV = (() => {
  const DEFAULTS = { size: 100, back: 85, x: 1, y: 40, bx: null, by: null, mode: 'goal', steps: true, next: true, missed: true, keys: true, click: true };
  let on = false, listening = false, st = null, sent = '', presses = null, ticked = { area: '', ids: new Set() }, el = null;
  const { t2 } = CAMPAIGN, BY = new Map(CAMPAIGN.LIST.map((r) => [r.id, r]));

  function opt() {
    const o = { ...DEFAULTS, ...(D?.settings?.guideOverlay || {}) }, num = (v, lo, hi, or) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : or), at = (v, or) => (Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : or);   // x, y: Platz der kleinen Karte in Prozent der freien Fläche, bx, by: linke obere Ecke der großen in Prozent des Bildes
    return { ...o, mode: o.mode === 'full' ? 'full' : 'goal', size: num(o.size, 70, 160, 100), back: num(o.back, 30, 100, 85), x: at(o.x, 1), y: at(o.y, 40), bx: at(o.bx, null), by: at(o.by, 8) };
  }

  /* ---------------------------------------------------------- Was steht auf der Karte? */
  /** Log-Stand {areaId, areaLevel, level, char} → Inhalt der Karte oder null (nicht in der Kampagne) */
  function content(s) {
    const area = s?.areaId ? ROUTE.real(s.areaId) : '';
    if (!ROUTE.NAMES[area]) return null;
    const town = ROUTE.town(area), here = ROUTE.act(area), endgame = area === 'G_Endgame_Town';
    // Den Wechsel des Charakters schreibt das Spiel nicht ins Protokoll: passt das Level gar nicht zum Gebiet, ist es ein anderer
    const fits = s.char && (s.areaLevel == null || s.level == null || (endgame && s.level > 50) || Math.abs(s.areaLevel - s.level) <= (town ? 20 : 12));
    const c = fits ? s.char : null, seen = {}, P = CAMPAIGN.progress(c);
    for (const [id, t] of Object.entries(c?.seen || {})) seen[ROUTE.real(id)] = t;
    if (endgame && (!c || P.on('doryani'))) return null;   // Kampagne geschafft
    if (c) seen[area] ||= new Date().toISOString();
    const was = (id) => !!seen[id] || (!!c && ROUTE.act(id) < here), open = (id) => !P.on(id);
    if (ticked.area !== `${c?.name}|${area}`) ticked = { area: `${c?.name}|${area}`, ids: new Set(), last: '' };
    const camp = CAMPAIGN.LIST.filter((r) => !r.extra);
    // Boni hier: im Gebiet selbst, oder im Lager das, was man schon geholt haben kann. Eben Abgehaktes bleibt grün stehen.
    const mine = camp.filter((r) => ((r.area === area) || (r.town === area && (r.after ? r.after.every(was) : was(r.area)))) && (open(r.id) || ticked.ids.has(r.id)));
    mine.filter((r) => open(r.id)).forEach((r) => ticked.ids.add(r.id));
    const steps = (ROUTE.STEPS[area] || []).filter(([, , k = {}]) => (!k.need || (c ? was(k.need) : !town)) && !(k.till && was(k.till)) && !(k.b && !open(k.b)));
    // Weiter: noch nicht besuchte Stopps der Route. War man schon in einem späteren Abschnitt, ist ein Stopp ausgelassen und hält hier nicht auf.
    const O = ROUTE.ORDER, been = O.map((id, i) => (seen[id] ? i : -1)).filter((i) => i >= 0), far = Math.max(-1, ...been.map(ROUTE.part));
    const at = O.includes(area) ? O.indexOf(area) : been.reduce((a, b) => (a < 0 || seen[O[b]] >= seen[O[a]] ? b : a), -1), now = ROUTE.part(at);
    const passed = (id) => !!c && !seen[id] && (O.includes(id) ? ROUTE.part(O.indexOf(id)) < far || (ROUTE.SOFT.has(id) && O.indexOf(id) < been.at(-1)) : ROUTE.act(id) < Math.max(here, far < 0 ? 0 : ROUTE.act(O[far])));
    const rank = (i) => (ROUTE.part(i) !== now ? 2 : i > at || !/^G[24]/.test(O[at]) ? 0 : 1);   // erst den Abschnitt fertig machen; auf Inseln (Akt 4) und in der Wüste (Akt 2) dort weiter, wo man ist
    const next = O.filter((id, i) => i && id !== area && (c ? !seen[id] && !passed(id) : i > at && (at >= 0 || ROUTE.act(id) >= here)))
      .sort((a, b) => rank(O.indexOf(a)) - rank(O.indexOf(b)) || O.indexOf(a) - O.indexOf(b)).slice(0, 3)
      .map((id) => ({ name: ROUTE.NAMES[id], bonus: camp.filter((r) => r.area === id && open(r.id)).map((r) => t2(r.r)) }));
    // Vielleicht vergessen: ausgelassene Gebiete zuerst, dann besuchte, in denen nichts abgehakt ist (dieser Akt zuerst)
    const missed = c ? camp.filter((r) => open(r.id) && r.area !== area && (seen[r.area] || passed(r.area)) && !mine.includes(r)).sort((a, b) => !!seen[a.area] - !!seen[b.area] || b.act - a.act) : [];
    const just = c && BY.get(ticked.last);   // eben unter „Vielleicht vergessen“ abgehakt: bleibt grün stehen, damit man es zurücknehmen kann
    if (just && !open(just.id) && !mine.includes(just)) missed.unshift(just);
    // Ohne Bonus-Kasten sähe es aus, als fehlte etwas oder als wäre man hier falsch
    const note = town || mine.length ? '' : camp.some((r) => r.area === area) ? L('Dauerhafter Bonus hier: schon geholt', 'Permanent bonus here: already claimed')
      : O.includes(area) ? L('Teil der Story, kein dauerhafter Bonus hier', 'Part of the story, no permanent bonus here') : L('Kein dauerhafter Bonus hier', 'No permanent bonus here');
    return { area, note, title: ROUTE.NAMES[area], act: here, name: c?.name || '', known: !!c,
      mine: mine.map((r) => ({ id: r.id, done: !open(r.id), r: t2(r.r), how: t2(r.how), opt: (r.opt || []).map(t2), final: r.final })),
      steps: steps.map(t2), next, missed: missed.map((r) => ({ id: r.id, r: t2(r.r), zone: r.zone, done: !open(r.id), skip: !seen[r.area] })) };
  }

  /* ---------------------------------------------------------- Zeichnen */
  const NB = '\u00a0', solo = (t) => t.replaceAll(' ', NB);   // kurze Teile nicht mittendrin umbrechen
  /** Bonus mit Kästchen, Fundort und Anleitung */
  function bonus(p, b, { tick = true, how = !b.done } = {}) {
    const { u, pad, inner, C } = p, x = u * 1.9, max = inner - x - u * 0.4, top = p.y;
    p.y += Math.round(u * 0.4);
    p.check(pad + u * 0.45, p.y + u * 0.18, u, b.done);
    p.text(b.r, { s: 1.05, w: 700, c: b.done ? C.good : C.gold, x, max });
    if (b.zone) p.text(b.zone, { s: 0.85, c: C.dim, x, max });
    if (tick) p.hit(b.id, pad, top, inner, p.y - top);   // Kästchen und Name zusammen anklickbar
    if (how) {
      p.text(b.how, { s: 0.92, x, max });
      if (b.opt.length) p.text(`${L('Wahl', 'Choice')}: ${b.opt.join(` ${L('oder', 'or')} `)}${b.final ? L(' (endgültig)', ' (final)') : ''}`, { s: 0.85, c: C.dim, x, max });
    }
    p.y += Math.round(u * 0.4);
    p.box(pad - u * 0.2, top, inner + u * 0.4, p.y - top, b.done ? 'rgba(143, 240, 154, 0.10)' : 'rgba(232, 200, 119, 0.13)');
    p.y += Math.round(u * 0.35);
  }
  const steps = (p, list) => { for (const s of list) { p.dot(p.pad + p.u * 0.35, p.y + p.u * 0.68); p.text(s, { x: p.u * 1.1, gap: 0.18 }); } };
  function next(p, list) {
    const { u, pad, C } = p, x = u * 3.9;
    p.put(L('Weiter', 'Next'), pad, p.y + u * 0.65, { s: 0.88, w: 600, c: C.dim });
    list.forEach((n, i) => {
      p.text(n.name, { s: i ? 0.92 : 1, w: i ? 400 : 700, c: i ? C.dim : C.text, x });
      if (n.bonus.length) p.text(n.bonus.join(', '), { s: 0.85, c: C.gold, x, gap: 0.12 });
    });
  }
  function missed(p, all, few, click) {
    const { u, pad, inner, C } = p, been = all.filter((m) => !m.skip), m = [...been.slice(0, been[0]?.done ? few + 1 : few), ...all.filter((x) => x.skip).slice(0, few)];
    p.text(click && been.length ? L('Vielleicht vergessen (anklicken, wenn erledigt):', 'Maybe missed (click when done):') : L('Vielleicht vergessen:', 'Maybe missed:'), { s: 0.85, w: 600, c: C.warn });
    for (const v of m) {
      const top = p.y, x = v.skip ? 0 : u * 1.4;
      p.y += Math.round(u * 0.12);
      if (!v.skip) p.check(pad + u * 0.1, p.y + u * 0.18, u * 0.86, v.done);
      p.text(`${v.r} (${v.zone}${v.skip ? L(', ausgelassen', ', skipped') : ''})`, { s: 0.92, c: v.done ? C.good : C.text, x });
      p.y += Math.round(u * 0.12);
      if (!v.skip && click) p.hit(v.id, pad, top, inner, p.y - top);
    }
    if (all.length > m.length) p.text(L(`und ${all.length - m.length} weitere`, `and ${all.length - m.length} more`), { s: 0.85, c: C.dim });
  }
  /** Was die Abhaken-Taste abhakt: nur, was auf der kleinen Karte auch zu sehen ist */
  const target = (k) => k.mine.find((b) => !b.done)?.id || (opt().mode === 'full' && opt().missed ? k.missed.find((m) => !m.skip && !m.done)?.id : '') || '';

  /** Kleine Karte: nur das aktuelle Ziel oder ausführlich. H = Höhe des Spielfensters in Pixeln */
  function render(k, H, keys = {}) {
    const o = opt(), p = GAMECARD.open({ H, size: o.size, back: o.back, wide: 25 }), { u, pad, inner, W, C } = p, full = o.mode === 'full', click = o.click && !!k.name;
    // Kopf: Gebiet, rechts der Akt; ein Klick darauf öffnet die große Karte
    const side = k.act ? L(`Akt ${k.act}`, `Act ${k.act}`) : '', sw = p.width(side, 0.85, 600), edge = p.grip(W - pad + u * 0.3, p.y) - u * 0.3;
    p.put(side, edge - sw, p.y + u * 0.88, { s: 0.85, w: 600, c: C.dim });
    p.text(k.title, { s: 1.25, w: 700, c: C.gold, max: edge - sw - pad - u });
    if (o.click) p.hit('v-big', 0, 0, W, p.y);
    if (k.note) p.text(k.note, { s: 0.85, c: C.dim });
    p.y += Math.round(u * 0.3);
    const todo = k.mine.filter((b) => !b.done), shown = full ? k.mine : todo.length ? todo.slice(0, 1) : k.mine.slice(-1);
    for (const b of shown) bonus(p, b, { tick: click });
    if (full) {
      if (o.steps) steps(p, k.steps);
      if (o.next && k.next.length) { p.rule(); next(p, k.next); }
      if (o.missed && k.missed.length) { p.rule(); missed(p, k.missed, 2, click); }
    } else {
      if (todo.length > 1) p.text(`${L('Auch hier', 'Also here')}: ${todo.slice(1).map((b) => b.r).join(', ')}`, { s: 0.85, c: C.dim });
      steps(p, k.steps);   // was hier für die Story zu tun ist, steht immer da, auch neben einem Bonus
      if (k.next.length && !todo.length) p.text(`${L('Weiter', 'Next')}: ${k.next[0].name}`, { s: 0.92, c: C.dim });
    }
    if (o.keys) {
      const t = target(k), foot = [];
      if (t && keys.tkey) foot.push(k.mine.some((b) => b.id === t) && todo.length < 2 ? solo(`${STASHVAL.keyName(keys.tkey)}: ${L('abhaken', 'tick off')}`) : `${STASHVAL.keyName(keys.tkey)}: ${L(`„${t2(BY.get(t).r)}“ abhaken`, `tick off “${t2(BY.get(t).r)}”`)}`);
      if (keys.gkey) foot.push(solo(`${STASHVAL.keyName(keys.gkey)}: ${L('alles zeigen', 'show all')}`));
      if (k.name && full) foot.push(solo(k.name));
      if (foot.length) { p.rule(); p.text(foot.join('  ·  '), { s: 0.78, c: C.dim }); }
    }
    return p.done();
  }

  /** Große Karte zum Klicken: „Jetzt“ und alle Boni je Akt. k = content() oder null (Endgame), char = Charakter aus dem Log */
  let tab = 'now', start = 0;
  const actsOf = (n) => CAMPAIGN.LIST.filter((r) => (n === 7 ? r.extra : r.act === n && !r.extra));
  const cur = (k) => (tab === 'now' && !k ? 6 : tab);
  function renderBig(k, char, H) {
    const o = opt(), p = GAMECARD.open({ H, size: o.size * 1.08, back: Math.max(o.back, 92), wide: 34 }), { u, pad, inner, W, C } = p, P = CAMPAIGN.progress(char), at = cur(k), max = H * 0.8;
    const y0 = p.y, edge = p.grip(W - pad + u * 0.3, y0) - u * 0.3, w1 = p.button(L('Klein', 'Small'), 'v-small', edge, y0, { right: true }), room = edge - pad - w1 - u;
    p.put(p.cut(char?.name || L('Kampagne', 'Campaign'), 1.25, 700, room), pad, y0 + u * 0.85, { s: 1.25, w: 700, c: C.gold });
    p.y = y0 + Math.round(u * 2.3);
    p.row([...(k ? [['t-0', L('Jetzt', 'Now'), at === 'now']] : []), ...[1, 2, 3, 4, 5, 6, 7].map((n) => { const list = actsOf(n), left = list.filter((r) => !P.on(r.id)).length;
      return [`t-${n}`, `${n === 7 ? 'Endgame' : L(`Akt ${n}`, `Act ${n}`)}${char && left ? ` (${left})` : ''}`, at === n, char && !left ? C.good : null]; })]);
    if (!char) p.text(L('Welcher Charakter spielt, steht erst nach dem nächsten Level-Up im Spielprotokoll. Bis dahin kannst du hier nichts abhaken.', 'The game log only shows which character is playing after the next level-up. Until then you cannot tick anything here.'), { s: 0.88, c: C.warn, gap: 0.3 });
    if (at === 'now') {
      p.text(`${k.title} · ${L(`Akt ${k.act}`, `Act ${k.act}`)}`, { s: 1.1, w: 700, gap: k.note ? 0 : 0.3 });
      if (k.note) p.text(k.note, { s: 0.88, c: C.dim, gap: 0.3 });
      for (const b of k.mine) bonus(p, b, { tick: !!char });
      steps(p, k.steps);
      if (k.next.length) { p.rule(); next(p, k.next); }
      if (k.missed.length) { p.rule(); missed(p, k.missed, 5, !!char); }
    } else {
      const all = actsOf(at).map((r) => ({ id: r.id, done: P.on(r.id), r: t2(r.r), zone: r.zone, how: t2(r.how), opt: (r.opt || []).map(t2), final: r.final }));
      start = Math.min(start, Math.max(0, all.length - 1));
      const tall = (b) => { const x = u * 1.9, m = inner - x - u * 0.4; return u * 1.2 + p.lines(b.r, 1.05, 700, m) + p.lines(b.zone, 0.85, 400, m) + (b.done ? 0 : p.lines(b.how, 0.92, 400, m) + (b.opt.length ? 2 * u * 1.2 : 0)); };
      // Ganz unten angekommen: so weit zurück, dass die Karte voll ist
      let rest = max - p.y - u * 2.5, last = all.length - 1, room = rest;
      while (last > 0 && (room -= tall(all[last])) > tall(all[last - 1])) last--;
      start = Math.min(start, last);
      let i = start;
      for (; i < all.length && (i === start || (rest > tall(all[i]))); i++) { rest -= tall(all[i]); bonus(p, all[i], { tick: !!char }); }
      if (start || i < all.length) p.pager(start + 1, i, all.length, 'p-prev', 'p-next');
    }
    return p.done({ solid: true });
  }

  /** Platz in Prozent der freien Fläche. Die große Karte hängt an ihrer oberen Ecke, sonst sprängen beim Umschalten die Knöpfe unter der Maus weg. */
  function spot(big, w, h, [W, H]) {
    const o = opt(), free = (v, room) => (room > 0 ? Math.min(100, v / room * 100) : 0);
    return big ? [o.bx == null ? o.x : free(o.bx / 100 * W, W - w), free(o.by / 100 * H, H - h)] : [o.x, o.y];
  }
  /** Fertiges Bild an den Server; nur, wenn sich etwas geändert hat */
  let queue = Promise.resolve();
  function push() {
    if (!on || !st?.on || !D) return;
    const H = st.game?.[1] || 1440, k = content(st), o = opt(), big = st.view === 'big', char = big ? (k ? (k.name ? st.char : null) : st.char) : null;
    const sig = JSON.stringify([k, o, H, st.gkey, st.tkey, D.settings.lang, big && [tab, start, char?.name, D.campaign?.find((x) => x.name === char?.name)?.done, char?.points.length]]);
    if (sig === sent) return;
    sent = sig;
    let url = 'api/guide/card?x=0&y=0&w=0&h=0', body = new Uint8Array(0);
    if (big || k) { const c = big ? renderBig(k, char, H) : render(k, H, st), b = GAMECARD.pack(c), [x, y] = spot(big, c.width, c.height, st.game || [2560, 1440]); url = `api/guide/card?x=${Number(x.toFixed(2))}&y=${Number(y.toFixed(2))}&${b.q}`; ({ body } = b); }
    queue = queue.then(async () => { try { if (!(await fetch(url, { method: 'PUT', body })).ok) sent = ''; } catch { sent = ''; } });
  }

  /* ---------------------------------------------------------- Verbindung zum Server */
  async function listen() {
    if (listening) return;
    listening = true;
    let since = 0;
    while (on) {
      try {
        const r = await fetch(`api/guide/wait?since=${since}`);
        if (!r.ok) throw new Error(r.status);
        const j = await r.json(), bad = st && (st.gerror !== j.gerror || st.terror !== j.terror);
        if (j.rev < since) sent = '';   // Server neu gestartet: er kennt die Karte nicht mehr
        since = j.rev;
        if (!D) { await new Promise((ok) => setTimeout(ok, 500)); since = 0; continue; }
        const todo = presses == null ? [] : j.todo.filter(([n]) => n > presses);
        if (j.view === 'big' && st?.view !== 'big') { tab = 'now'; start = 0; }
        presses = j.presses; st = j;
        for (const [n, id] of todo) await tick(n, id);
        push(); if (el) { if (bad) Object.assign(STASHVAL.V.st, { gerror: j.gerror, terror: j.terror }), PAGES.overlay.redraw(); else preview(); }
      } catch { sent = ''; await new Promise((ok) => setTimeout(ok, 5000)); }
    }
    listening = false; st = null; sent = ''; presses = null;
  }
  /** Sind mehrere Fenster des Companion offen, darf nur eins den Tastendruck oder Klick speichern */
  const claimed = async (press) => { try { return (await (await fetch(`api/guide/claim?press=${press}`, { method: 'PUT' })).json()).ok; } catch { return false; } };
  /** Karte im Spiel verschoben: „m-<x>-<y>-<b>-<h>“ in Pixeln → Platz (siehe opt()) */
  function moved(id) {
    const [x, y, w, h] = id.slice(2).split('-').map(Number), part = (v, free) => (free > 0 ? Math.round(v / free * 1000) / 10 : 0), big = st.view === 'big';
    save(big ? 'bx' : 'x', part(x, st.game[0] - (big ? 0 : w)), true); save(big ? 'by' : 'y', part(y, st.game[1] - (big ? 0 : h)));
  }
  /** Klick auf die Karte oder Abhaken-Taste (id leer). Ansehen darf jedes offene Fenster mitmachen, abhaken nur eins (claim). */
  async function tick(press, id) {
    if (id.startsWith('l-')) { STASHVAL.listClick(id); return; }
    if (id.startsWith('t-')) { tab = Number(id.slice(2)) || 'now'; start = 0; return; }
    if (id.startsWith('p-')) { if (tab !== 'now' || !content(st)) start = Math.max(0, start + { up: -1, down: 1, prev: -3, next: 3 }[id.slice(2)]); return; }
    if (id.startsWith('m-')) { if (await claimed(press)) moved(id); return; }
    const k = content(st), char = k && !k.name ? null : st.char, what = id || (k && target(k));
    if (!char || !BY.has(what)) return;
    if (!(await claimed(press))) return;
    if (k && !k.mine.some((r) => r.id === what)) ticked.last = what;
    CAMPAIGN.tick(char, what, id ? !CAMPAIGN.progress(char).on(what) : true);   // noch ein Klick nimmt das Häkchen zurück
  }
  function status(s) { on = !window.STATIC && !!(s?.guide || (s?.overlay && s.gkey)); if (on) listen(); }   // auch ohne Guide: Klicks in die Preisliste kommen auf demselben Weg
  setInterval(push, 2000);   // Häkchen, Sprache oder Einstellungen in der App geändert

  /* ---------------------------------------------------------- Einstellungen (Seite „Overlay“ → Kampagnen-Guide) */
  function save(k, v, keep) {
    const o = { ...(D.settings.guideOverlay || {}), [k]: v };
    if (v === DEFAULTS[k]) delete o[k];
    if (Object.keys(o).length) D.settings.guideOverlay = o; else delete D.settings.guideOverlay;
    if (!keep) persist();
  }
  const sw = (k, t) => `<label class="toggle ov-row"><input type="checkbox" data-go="${k}" ${opt()[k] ? 'checked' : ''}><span class="knob"></span><span>${t}</span></label>`;
  const range = (k, name, min, max, step = 5) => `<label class="ov-row"><span class="ov-line"><span>${name}</span><b data-go-val="${k}">${opt()[k]} %</b></span><input type="range" data-go="${k}" min="${min}" max="${max}" step="${step}" value="${opt()[k]}"></label>`;
  const card = (title, html) => `<section class="ov-card"><h2>${title}</h2>${html}</section>`;
  function keyCard() {
    const s = STASHVAL.V.st;
    if (!s) return '';
    if (!s.supported || !s.gkey) return `<div class="empty"><strong>${s.supported || s.old ? L('Companion neu starten', 'Restart the companion') : L('Nur unter Windows', 'Windows only')}</strong>${s.supported || s.old ? L('Der Guide im Spiel ist erst nach einem Neustart da.', 'The in-game guide is available after a restart.') : L('Das Overlay braucht Windows.', 'The overlay needs Windows.')}</div>`;
    return `<div class="sv-set ov-key"><label class="toggle"><input type="checkbox" data-sv="guide" ${s.guide ? 'checked' : ''}><span class="knob"></span>${L('Guide im Spiel zeigen', 'Show the guide in the game')}</label>
      <span class="sv-key">${L('Groß und klein', 'Large and small')} ${STASHVAL.keyHtml('gkey')}</span>
      <span class="sv-key">${L('Bonus abhaken', 'Tick off a bonus')} ${STASHVAL.keyHtml('tkey')}</span></div>
      ${s.guide && s.gerror === 'key' ? STASHVAL.taken('gkey') : ''}${s.guide && s.terror === 'key' ? STASHVAL.taken('tkey') : ''}`;
  }
  const EXAMPLE = { areaId: 'G1_11', areaLevel: 10, level: 11, char: { name: '', points: [], seen: Object.fromEntries(['G1_town', 'G1_2', 'G1_4', 'G1_5', 'G1_6', 'G1_7', 'G1_8', 'G1_9', 'G1_11'].map((a) => [a, '2026-12-11T12:00:00'])) } };
  let large = false;   // Vorschau: große Karte
  function page(e, parts) {
    el = e;
    const f = document.activeElement;
    if (f?.type === 'range' && f.dataset.go && el.contains(f)) { $('[data-go-key]', el).innerHTML = keyCard(); return; }   // beim Schieben nichts austauschen
    el.innerHTML = `<div class="ov-page">${pageHead('Overlay', L('Zeigt in der Kampagne direkt im Spiel, was im Gebiet zu tun ist und welcher Bonus dort wartet.', 'Shows right in the game what to do in each campaign area and which bonus waits there.'))}
      ${parts}<div data-go-key>${keyCard()}</div>
      <div class="ov-grid"><div class="ov-cols">
        ${card(L('Kleine Karte', 'Small card'), `<div class="seg" role="group">${[['goal', 'Nur das Ziel', 'Goal only'], ['full', 'Ausführlich', 'Detailed']].map(([id, de, en]) => `<button class="${opt().mode === id ? 'on' : ''}" aria-pressed="${opt().mode === id}" data-action="go-mode" data-id="${id}">${L(de, en)}</button>`).join('')}</div>
          <p class="muted small">${opt().mode === 'goal' ? L('Zeigt nur, was als Nächstes dran ist. Alles andere steht in der großen Karte.', 'Only shows what comes next. Everything else is in the large card.') : L('Dauerhafte Boni im Gebiet stehen immer oben.', 'Permanent bonuses of the area are always at the top.')}</p>
          ${opt().mode === 'full' ? `${sw('steps', L('Was im Gebiet zu tun ist', 'What to do in the area'))}
          ${sw('next', L('Die nächsten drei Gebiete', 'The next three areas'))}
          ${sw('missed', L('Boni, die du vielleicht vergessen hast', 'Bonuses you may have missed'))}` : ''}
          ${sw('keys', L('Tasten unten anzeigen', 'Show the keys at the bottom'))}
          ${sw('click', L('Kleine Karte anklickbar', 'Small card can be clicked'))}`)}
        ${card(L('Aussehen und Platz', 'Look and position'), `${range('size', L('Größe', 'Size'), 70, 160)}${range('back', L('Hintergrund', 'Background'), 30, 100)}
          <p class="muted small">${L('Verschieben geht direkt im Spiel: Halte den Griff mit den sechs Punkten oben rechts auf der Karte fest und zieh sie. Klein und groß haben je einen eigenen Platz.', 'Move it right in the game: hold the grip with the six dots at the top right of the card and drag it. Small and large each have their own place.')}</p>
          <canvas class="go-screen" id="go-screen" width="480" height="270" role="img" aria-label="${L('Platz auf dem Bildschirm', 'Position on the screen')}"></canvas>`)}
        </div>
        <section class="ov-card ov-show"><div class="ov-line"><h2>${L('Vorschau', 'Preview')}</h2><div class="seg" role="group">${[[0, 'Klein', 'Small'], [1, 'Groß', 'Large']].map(([id, de, en]) => `<button class="${+large === id ? 'on' : ''}" aria-pressed="${+large === id}" data-action="go-large" data-id="${id}">${L(de, en)}</button>`).join('')}</div></div><canvas id="go-canvas" class="go-card" width="10" height="10" role="img" aria-label="${L('So sieht der Guide im Spiel aus', 'This is how the guide looks in the game')}"></canvas>
          <p class="muted small" data-go-note></p>
          <button class="btn btn-sm" data-action="go-reset" ${D.settings.guideOverlay ? '' : 'disabled'}>${L('Auf Standard zurücksetzen', 'Reset to default')}</button></section></div>
      <details class="sv-how"><summary>${L('Gut zu wissen', 'Good to know')}</summary><ul>
        <li>${L('Der Guide richtet sich nur nach dem Spielprotokoll: welches Gebiet du betreten und welches Buch du benutzt hast. Er liest nichts vom Bildschirm und schickt nichts ans Spiel.', 'The guide only follows the game log: which area you entered and which book you used. It reads nothing from the screen and sends nothing to the game.')}</li>
        <li>${L('Bücher hakt er selbst ab. Alle anderen Boni schreibt das Spiel nicht ins Protokoll: Klicke dafür im Guide auf den Bonus, drück die Taste oder hak sie auf der Seite „Kampagne“ ab. Dort kannst du auch alles wieder ändern.', 'It ticks off books by itself. The game does not log any other bonus: click the bonus in the guide, press the key or tick them on the “Campaign” page, where you can also change everything again.')}</li>
        <li>${L('Die Taste „Groß und klein“ oder ein Klick auf den Gebietsnamen öffnet die große Karte. Dort siehst du alle Akte, kannst jeden Bonus anklicken und mit dem Mausrad blättern. Ein zweiter Klick nimmt ein Häkchen zurück.', 'The “Large and small” key or a click on the area name opens the large card. It shows all acts, you can click every bonus and scroll with the mouse wheel. A second click unticks it.')}</li>
        <li>${L('Auf der kleinen Karte nehmen nur der Griff, der Gebietsname und die Kästchen Klicks an, alles andere geht hindurch ins Spiel. Verdeckt sie etwas, zieh sie am Griff woandershin. Ganz weg ist sie erst, wenn du den Schalter oben ausschaltest.', 'On the small card only the grip, the area name and the checkboxes take clicks, everything else goes through into the game. If it covers something, drag it somewhere else by the grip. It is only gone when you turn off the switch at the top.')}</li>
        <li>${L('Das Spiel muss auf „Fenster-Vollbild“ stehen und der Companion offen sein. Auf Karten im Endgame ist die kleine Karte weg, die große öffnet sich weiter mit der Taste.', 'The game has to run in “Windowed Fullscreen” and the companion has to be open. On endgame maps the small card is gone, the key still opens the large one.')}</li>
        <li>${L('Ein neuer Charakter ist erst nach dem ersten Level-Up bekannt. Wechselst du den Charakter, stimmen Name und Häkchen spätestens beim nächsten Level-Up.', 'A new character is only known after its first level-up. If you switch characters, name and ticks are right at the next level-up at the latest.')}</li></ul>
        <p class="muted small">${L('Reihenfolge der Gebiete und Hinweise nach', 'Order of the areas and hints based on')} <a href="https://github.com/ThirstyFishX/affixsmith" target="_blank" rel="noopener">AffixSmith</a>, <a href="https://github.com/Lailloken/Exile-UI" target="_blank" rel="noopener">Exile UI</a> ${L('und', 'and')} <a href="https://github.com/domistae/poe2-leveling" target="_blank" rel="noopener">PoE2 leveling guide</a> (MIT).</p></details></div>`;
    preview();
  }
  function preview() {
    const c = el && $('#go-canvas', el);
    if (!c) return;
    const live = st && content(st), k = live || content(EXAMPLE), H = st?.game?.[1] || 1440, w = st?.game?.[0] || 2560, p = large ? renderBig(k, live && k.name ? st.char : live ? null : EXAMPLE.char, H) : render(k, H, STASHVAL.V.st || {}), o = opt();
    ticked = live ? ticked : { area: '', ids: new Set() };
    c.width = p.width; c.height = p.height; c.getContext('2d').drawImage(p, 0, 0);
    const s = $('#go-screen', el), g = s.getContext('2d'), z = s.width / w;
    s.height = Math.round(H * z);
    g.fillStyle = '#2b241d'; g.fillRect(0, 0, s.width, s.height);
    g.fillStyle = 'rgba(255, 255, 255, .13)';   // grob, wo im Spiel etwas steht: Leben, Mana, Minikarte
    g.beginPath(); g.arc(H * 0.1 * z, s.height, H * 0.12 * z, 0, 7); g.arc(s.width - H * 0.1 * z, s.height, H * 0.12 * z, 0, 7); g.fill();
    g.fillRect(s.width - H * 0.27 * z, 0, H * 0.27 * z, H * 0.27 * z);
    g.imageSmoothingQuality = 'high';
    const [x, y] = spot(large, p.width, p.height, [w, H]);
    g.drawImage(p, Math.max(0, w - p.width) * x / 100 * z, Math.max(0, H - p.height) * y / 100 * z, p.width * z, p.height * z);
    $('[data-go-note]', el).textContent = live ? L('Mit deinem aktuellen Stand.', 'With your current progress.') : L('Beispiel aus Akt 1.', 'Example from act 1.');
  }
  const mine = (t) => el && t.dataset?.go && el.contains(t);
  const after = () => { const b = $('[data-action="go-reset"]', el); if (b) b.disabled = !D.settings.guideOverlay; preview(); push(); };
  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (!mine(t) || t.type !== 'range') return;
    save(t.dataset.go, Number(t.value), true); $(`[data-go-val="${t.dataset.go}"]`, el).textContent = `${t.value} %`; after();
  });
  document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (mine(t)) { save(t.dataset.go, t.type === 'checkbox' ? t.checked : Number(t.value)); after(); }
  });
  Object.assign(ACTIONS, { 'go-mode': (a) => { save('mode', a.dataset.id); PAGES.overlay.redraw(); push(); }, 'go-large': (a) => { large = a.dataset.id === '1'; PAGES.overlay.redraw(); }, 'go-reset': () => { undoable(L('Guide zurückgesetzt', 'Guide reset'), () => { delete D.settings.guideOverlay; }); PAGES.overlay.redraw(); push(); } });

  return { status, page, content, render, renderBig, opt, leave: () => { el = null; } };
})();
window.GUIDE_OV = GUIDE_OV;
