/* PoE2 Companion – Stash-Wert: Taste im Spiel drücken → ein Bild vom Spielfenster (stashshot.py) → Items und Mengen
   erkennen (stashscan/, eigener Thread) → Preise von poe.ninja. Ein Bild pro Tastendruck (Regel von GGG), nichts geht ans Spiel.
   Der Ausschnitt mit dem Stash-Tab bleibt in D.stash gespeichert (Bild wie andere Anhänge), damit man die Tabs auch ohne Spiel
   ansehen kann; der Rest des Bildes wird verworfen. Lesen geht nur am PC, ansehen überall. */
(() => {
  const PC = !window.STATIC;
  // open: ID des gezeigten Tabs, 'all' (Liste aller Items) oder 'live' (gerade gelesen, nicht gespeichert); q: Suche in 'all', mark: Item, das im Tab hervorgehoben wird; put: letztes Speichern {id, prev}; tab/bag: gerade gelesen
  const V = { st: PC ? null : {}, busy: '', error: '', open: null, put: null, tab: null, bag: null, prices: null, league: '', record: '', q: '', mark: '', sub: {} };
  let el = null, worker = null, ready = null, listening = false, last = 0, turn = 0, peek = 0;

  const call = async (url, body) => {
    const r = await fetch(url, body ? { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || r.status), { status: r.status });
    return j;
  };

  /* ---------------------------------------------------------- Preise und Item-Bilder */
  const current = () => !!V.prices && V.league === marketLeague() && Date.now() - V.pricesAt < PRICES_FOR;
  let loading = null;
  const loadBook = () => (loading ||= fetchBook().finally(() => { loading = null; }));
  async function fetchBook() {
    await loadLeagues();
    if (current()) return;
    const league = marketLeague(), types = [...MARKET.types], prices = new Map(), key = league, old = V.league === key ? V.prices : null;
    let failed = 0, missing = 0, at = Date.now();
    await Promise.all(Array.from({ length: 3 }, async () => {
      for (let t; (t = types.shift());) {
        try {
          for (const i of (await loadPrices(t.type, false, league)).items) if (i.value != null) prices.set(i.name, { v: i.value, img: marketImg(i.image), type: t.type, id: i.id });
          at = Math.min(at, MARKET.cache[`${league}|${t.type}`].at);
        } catch {   // gerade nicht erreichbar: die bisherigen Preise gelten weiter
          failed++;
          const kept = [...(old || [])].filter(([, p]) => p.type === t.type);
          kept.forEach(([n, p]) => prices.set(n, p));
          if (kept.length) at = Math.min(at, V.asOf); else missing++;
        }
      }
    }));
    if (!prices.size) throw new Error('prices');
    Object.assign(V, { prices, league: key, asOf: at, pricesAt: failed ? Date.now() - PRICES_FOR + 60000 : at, failed: missing });   // Fehler: in einer Minute nochmal
  }
  /** Bilder aller Items mit Preis; dazu die Runen ohne Preis, sonst hielte man sie für die ähnlichste mit Preis. */
  async function iconList() {
    const art = V.art || (V.art = await call('api/stash/art')), by = new Map();
    const names = new Set([...V.prices.keys(), ...Object.keys((await loadItems())?.runes || {})]);
    for (const n of names) if (art[n]) by.set(art[n], [...(by.get(art[n]) || []), n]);
    return [...by].map(([a, n]) => [new URL(`item-art/${a}.webp`, document.baseURI).href, n]);
  }
  function send(msg, tell) {
    worker ||= new Worker('stashscan/worker.js', { type: 'module' });
    return new Promise((ok, no) => {
      const end = (f, x) => { clearTimeout(timer); f(x); };
      const stop = (why) => { worker?.terminate(); worker = null; ready = null; V.icons = ''; end(no, new Error(why)); };
      let timer;
      const alive = () => { clearTimeout(timer); timer = setTimeout(() => stop('slow'), 30000); };
      alive();
      worker.onerror = () => stop('worker');
      worker.onmessage = ({ data }) => {
        if (data.icons) { alive(); tell?.(data.icons, data.total); return; }
        if (data.error) end(no, new Error(data.error)); else end(ok, data);
      };
      worker.postMessage(msg);
    });
  }
  /** Preise und Item-Bilder bereitlegen. Beim ersten Mal werden rund 650 kleine Bilder geladen, danach liegen sie auf dem PC. */
  function prepare() {
    const league = marketLeague();
    if (ready && ready.league === league && (!ready.done || current())) return ready.p;
    const p = (async () => {
      await loadBook();
      const icons = await iconList(), key = JSON.stringify(icons);
      if (key !== V.icons) await send({ icons }, (n, of) => { V.loading = [n, of]; if (V.busy) say(''); });   // neue Preise allein ändern die Bilder nicht
      V.icons = key; V.loading = null;
    })();
    ready = { league, done: false, p };
    p.then(() => { if (ready?.p === p) ready.done = true; }, () => {});
    p.catch(() => { V.loading = null; if (ready?.p === p) ready = null; });
    return p;
  }

  /* ---------------------------------------------------------- Taste gedrückt */
  const say = (busy) => { V.busy = busy || V.busy; const b = el && $('[data-sv-busy]', el); if (b) b.innerHTML = busyHtml(); };
  const busyHtml = () => `<span class="spinner"></span>${V.loading && V.loading[1] > 20
    ? L(`Item-Bilder werden geladen, nur beim ersten Mal nötig: ${V.loading[0]} von ${V.loading[1]}`, `Loading the item pictures, only needed the first time: ${V.loading[0]} of ${V.loading[1]}`)
    : L('Bild wird gelesen …', 'Reading the picture …')}`;

  /* ---------- Preise über dem Spiel (overlay.js zeichnet, overlay.py zeigt). Einmal pro Tastendruck, wie das Lesen. */
  let lister = null;
  /** Ist eine Remnant-Belohnungsliste offen? → gelesene Zeilen, sonst []. Braucht nur Preise, nicht die Item-Bilder. */
  async function readList(shot) {
    V.art ||= await call('api/stash/art');
    if (!V.remnants?.length) V.remnants = (await call('api/stash/remnants').catch(() => ({ list: [] }))).list;   // ohne Liste zählen die Namen mit Preis
    const names = [...new Set([...V.prices.keys(), ...Object.keys(V.art)])], known = V.remnants.flatMap(([n, q]) => q.map((x) => ({ n, q: x })));
    lister ||= new Worker('stashscan/remnants-worker.js', { type: 'module' });
    return new Promise((ok, no) => {
      const stop = () => { lister?.terminate(); lister = null; no(new Error('slow')); }, timer = setTimeout(stop, 15000);
      lister.onerror = stop;
      lister.onmessage = ({ data }) => { if (data.id !== shot.id) return; clearTimeout(timer); if (data.error) no(new Error(data.error)); else ok(data.rows); };
      lister.postMessage({ id: shot.id, url: shotUrl(shot), w: shot.w, h: shot.h, names, known });
    });
  }
  const shotUrl = (shot) => new URL(`api/stash/picture?id=${shot.id}`, document.baseURI).href;
  const RANDOM = /^(Unique |Rare Unique|Random |\d+x Random)/;
  const inCoins = (div, ex = rate()) => { const { unit } = OVERLAY.opt(), big = !ex || (unit === 'auto' ? div >= 1 : unit === 'divine'); return [nice(big ? div : div * ex), big ? 'divine' : 'exalted', big ? 1 : ex]; };
  const DIV = { t: 'div', small: true, c: '#ffd56b' };   // die beiden Symbole sehen klein fast gleich aus
  /** Neben jeder Zeile: Symbol, Gesamtwert, bei mehreren der Stückpreis. Das Beste ist grün. */
  function listTags(rows) {
    const quest = new Set((V.remnants || []).filter((x) => x[2]).map((x) => x[0]));
    const all = rows.map((r) => { const each = r.is && V.prices.get(r.is.name)?.v, n = r.is?.stack; return { r, each, n, total: each != null && n ? each * n : null }; });
    const o = OVERLAY.opt(), best = o.best ? Math.max(0, ...all.map((a) => a.total || 0)) : -1, x = Math.max(...rows.map((r) => r.x)) + 0.018;
    return all.map(({ r, each, n, total }) => {
      const tag = { at: 'beside', x, y: r.y, size: 0.0162, big: true };
      if (total != null) {
        const [v, coin, k] = inCoins(total);
        return { ...tag, look: total === best ? 'good' : 'plain', parts: [{ coin }, { t: v }, ...(coin === 'divine' ? [DIV] : []), ...(n > 1 && o.each ? [{ t: `(${nice(each * k)})`, small: true, c: '#c9c2b4' }] : [])] };
      }
      if (each != null) { const [v, coin] = inCoins(each); return { ...tag, look: 'unsure', parts: [{ coin }, { t: `? × ${v}` }, ...(coin === 'divine' ? [DIV] : [])] }; }   // Anzahl nicht lesbar
      return { ...tag, size: 0.0125, look: 'dim', parts: [{ t: !r.is ? L('nicht lesbar', 'not readable') : quest.has(r.is.name) ? L('Quest-Item', 'quest item') : RANDOM.test(r.is.name) ? L('zufällig', 'random') : L('kein Preis', 'no price') }] };
    });
  }
  /** Auf jedem Item sein Wert, oben links die Summe – je nach Einstellung (Seite „Overlay“). */
  function itemTags(tab, bag, favours) {
    const o = OVERLAY.opt(), min = o.min === 'div' ? 1 : o.min / (rate() || Infinity), on = [favours ? o.ritual : o.stash, o.bag];
    const both = [tab, bag].map((t, k) => (t && on[k] ? rows(t, '').filter((r) => r.total && r.total >= min) : [])), best = o.best ? Math.max(0, ...both[0].map((r) => r.total)) : -1;
    const tags = both.flatMap((list, k) => list.map((r) => {
      const [v, coin] = inCoins(r.total), { x, y, w, h } = r.i;
      return { at: 'cell', x, y, w, h, look: !r.sure ? 'unsure' : !k && r.total === best && list.length > 1 ? 'good' : 'plain', parts: [{ t: `${r.sure ? '' : '~'}${r.more ? '≥' : ''}${v}` }, coin === 'divine' ? DIV : { coin }] };
    }));
    const sums = favours || !o.sum ? [] : [[tab, L('Tab', 'Tab')], [bag, L('Inventar', 'Inventory')]].filter(([t], k) => on[k] && t?.items.length);
    if (sums.length) tags.push({ x: 0.022, y: 0.047, size: 0.0145, parts: sums.flatMap(([t, name], k) => { const [v, coin] = inCoins(sumOf(t)); return [{ t: `${k ? '  ' : ''}${name}`, c: '#c9c2b4', small: true }, { t: `${rough(t)}${v}` }, { coin }, ...(coin === 'divine' ? [DIV] : [])]; }) });
    return tags;
  }
  const note = (text, look = 'plain') => [{ x: 0.022, y: 0.047, size: 0.0145, look, parts: [{ t: text }] }];
  /** Hinweis über dem Spiel, geht nach ein paar Sekunden von selbst weg. */
  const flash = (shot, text) => { OVERLAY.show(shot, note(text, 'unsure')); setTimeout(() => { if (V.st?.id === shot.id) OVERLAY.show(shot, []); }, 5000); };

  /** Taste „Preise im Spiel“: nur Schilder über dem Spiel, die App selbst bleibt, wie sie ist (nichts wird gespeichert). */
  async function onShow(st) {
    const my = ++peek, { shot } = st, old = () => my !== peek;
    if (!shot) return;                                                       // kein Bild → dann gibt es auch kein Overlay dafür
    const slow = setTimeout(() => { if (!old()) OVERLAY.show(shot, note(L('Wird gelesen …', 'Reading …'))); }, 600);
    const done = (fn) => { clearTimeout(slow); if (!old()) fn(); };
    let trouble = '';
    const o = OVERLAY.opt(), put = (tags) => done(() => { OVERLAY.show(shot, tags); if (o.stay < 60) setTimeout(() => { if (V.st?.id === shot.id) OVERLAY.show(shot, []); }, o.stay * 1000); });
    try {
      await loadBook();
      if (!V.art) V.art = await call('api/stash/art');
      const list = !o.list ? [] : await readList(shot).catch((e) => { if (/^(gone|black)$/.test(e.message)) throw e; trouble = e.message; return []; });
      if (old()) return;
      await OVERLAY.loadCoins(V.art);
      if (list.some((r) => r.is)) { put(listTags(list)); return; }
      if (!o.stash && !o.bag && !o.ritual) { done(() => flash(shot, trouble === 'ocr' ? ERR.ocr() : L('Keine Remnant-Liste gefunden', 'No Remnant list found'))); return; }
      await prepare();
      const { result } = await send({ read: shotUrl(shot), w: shot.w, h: shot.h });
      const at = new Date(shot.at * 1000).toISOString(), tags = itemTags(record(result, false, at), record(result, true, at), result.favours);
      if (tags.length) put(tags); else done(() => flash(shot, trouble === 'ocr' ? ERR.ocr() : result.items.length ? L('Nichts gefunden, was nach deinen Einstellungen gezeigt wird', 'Nothing found that your settings show') : L('Nichts mit Listenpreis gefunden', 'Nothing with a list price found')));
    } catch (e) { done(() => flash(shot, (ERR[e.message] || ERR.other)())); } finally { clearTimeout(slow); }
  }

  /** Taste „In die App einlesen“ */
  async function onShot(st) {
    if (st.show) return onShow(st);
    const my = ++turn, at = new Date(st.shot ? st.shot.at * 1000 : Date.now()).toISOString();
    if (view.type !== 'stashval' && !modalOpen()) setView({ type: 'stashval' });
    if (st.error === 'capture' || !st.shot) { V.busy = ''; V.error = 'capture'; draw(); return; }
    V.busy = 'read'; V.error = ''; draw();
    try {
      await prepare();
      const { result } = await send({ read: shotUrl(st.shot), w: st.shot.w, h: st.shot.h });
      if (my !== turn) return;
      const tab = record(result, false, at);
      V.tab = null; V.put = null; V.open = 'live'; V.mark = '';
      V.bag = record(result, true, at);
      if (!result.items.length && !tab) V.error = 'nothing';
      if (tab?.items.length && !result.favours) await keep(tab, st.shot.id); else V.tab = tab;   // nur Ausrüstung: könnte auch etwas anderes sein → erst auf Wunsch speichern
    } catch (e) {
      if (my !== turn) return;
      V.error = ['black', 'gone', 'icons', 'prices', 'slow'].includes(e.message) ? e.message : 'other';
    }
    V.busy = ''; draw();
  }

  /* ---------------------------------------------------------- Gespeicherte Tabs (D.stash) */
  const tabById = (id) => D.stash.find((t) => t.id === id);
  const short = (v, d = 4) => Number(v.toFixed(d));
  /** Das Gelesene in der Form, wie es gespeichert wird: Stelle in Bildhöhen, Preis beim Lesen (für unterwegs ohne Internet). */
  function record(res, bag, at) {
    const pic = res.pics[bag ? 'bag' : 'tab'], items = res.items.filter((i) => !!i.bag === bag), alt = {};
    if (!pic) return null;
    const t = { league: V.league, at, p: [pic.x, pic.y, pic.w, pic.h].map((v) => short(v)), px: [pic.bmp.width, pic.bmp.height], ex: short(rate()),
      items: items.map((i) => {
        const n = i.names[0], low = cheapest(i.names);
        if (i.names.length > 1) alt[n] = i.names;
        return { n, c: i.count, ...(i.sure ? {} : { u: 1 }), x: short(i.x), y: short(i.y), w: short(i.w), h: short(i.h), ...(low ? { e: Number(low[1].v.toPrecision(4)) } : {}) };
      }), other: res.other.filter((o) => !!o.bag === bag).length };
    if (Object.keys(alt).length) t.alt = alt;
    return Object.defineProperty(t, 'bmp', { value: pic.bmp });   // nicht aufzählbar → landet nie in den Daten
  }
  async function store(bmp) {
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    c.getContext('2d').drawImage(bmp, 0, 0);
    const blob = await c.convertToBlob({ type: 'image/webp', quality: 0.86 });
    const r = await fetch('api/images', { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob }), j = await r.json();
    if (!r.ok) throw new Error(j.error);
    return j.file;
  }
  /** Welcher gespeicherte Tab ist das? Der Name steht nicht im Bild, also zählt, was wo liegt. */
  function sameTab(t) {
    let best = null, score = 0;
    for (const o of D.stash) {
      if (o.league !== t.league || !o.items.length) continue;
      const near = (count) => t.items.filter((i) => o.items.some((x) => x.n === i.n && (!count || x.c === i.c) && Math.abs(x.x - i.x) < 0.012 && Math.abs(x.y - i.y) < 0.012)).length;
      const most = Math.max(t.items.length, o.items.length), hits = near(false), part = hits / most;
      if ((hits >= 3 ? part >= 0.4 : near(true) === most) && part > score) { best = o; score = part; }
    }
    return best;
  }
  /* Unter-Tabs (z. B. Runes → Soul Cores, Idols): im Spiel bleibt die Leiste mit den Tab-Namen dabei gleich. Verglichen wird deshalb
     die Kopfleiste (gleicher Haupt-Tab?) und danach die Fläche darunter (auch dieselbe Seite?). Gemessen an echten Bildern:
     Unter-Tabs 0 % der Kopfleiste anders, andere Tabs ab 10 %; andere Seiten ab 18 % der Fläche anders. */
  const HEAD = [0.0625, 0.0096, 0.8352, 0.0424, 92, 6], PAGE = [0.034, 0.0626, 0.9375, 0.79, 66, 66], looks = new Map();
  function look(bmp) {
    return [HEAD, PAGE].map(([x, y, w, h, n, m]) => {
      const g = new OffscreenCanvas(n, m).getContext('2d', { willReadFrequently: true });
      g.imageSmoothingQuality = 'high';
      g.drawImage(bmp, x * bmp.width, y * bmp.height, w * bmp.width, h * bmp.height, 0, 0, n, m);
      return g.getImageData(0, 0, n, m).data;
    });
  }
  /** Anteil der Stellen, die deutlich anders aussehen (0–1) */
  const apart = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 24) n++; return n / (a.length / 4); };
  /** Liegt alles auf einem gemeinsamen 12er- (oder 24er-)Raster? Dann ist es ein normaler Tab, und der hat keine Unter-Tabs. */
  const GRID = 0.0487 / 2;
  const onGrid = (items) => items.length > 3 && items.every((i) => ['x', 'y'].every((k) => { const n = (i[k] - items[0][k]) / GRID; return Math.abs(n - Math.round(n)) * GRID < 0.0022; }));
  /** → {same: derselbe Tab, main: ein Tab mit demselben Haupt-Tab} */
  async function siblings(t) {
    const mine = look(t.bmp), out = { same: null, main: null };
    let best = 0.1;
    for (const o of D.stash) {
      if (o.league !== t.league || !o.img || String(o.px) !== String(t.px)) continue;
      try {
        if (!looks.has(o.img)) looks.set(o.img, look(await createImageBitmap(await (await fetch(imgUrl(o.img))).blob())));
      } catch { continue; }                                                       // Bild fehlt auf diesem Gerät
      const [head, page] = looks.get(o.img);
      if (apart(mine[0], head) > 0.04) continue;
      out.main ||= o;
      const d = onGrid([...t.items, ...o.items]) ? 0 : apart(mine[1], page);
      if (d < best) { best = d; out.same = o; }
    }
    return out;
  }
  /** Name für eine neue Seite: die Preis-Kategorie, aus der das meiste darauf stammt („Soul Cores“, „Idols“ …). */
  function pageName(t, taken) {
    const n = {};
    for (const i of t.items) { const k = V.prices?.get(i.n)?.type; if (k) n[k] = (n[k] || 0) + 1; }
    const top = Object.keys(n).sort((a, b) => n[b] - n[a])[0], base = MARKET.types.find((x) => x.type === top)?.en || L('Seite', 'Page');
    let name = base, k = 1;
    while (taken.has(name.toLowerCase())) name = `${base} ${++k}`;
    return name;
  }
  const inMain = (main, league) => D.stash.filter((t) => t.main && t.league === league && t.main.toLowerCase() === main.toLowerCase());
  const fullName = (t) => (t.main && t.main !== t.name ? `${t.main} · ${t.name}` : t.name);

  async function keep(t, shot) {
    const known = D.stash.find((x) => x.at === t.at);
    if (known) { V.open = known.id; return; }                                   // nach F5: dasselbe Bild nochmal gelesen
    if (shot && localStorage.getItem('poe2c.stashshot') === String(shot)) { V.tab = t; return; }   // speichert gerade ein anderes Fenster
    if (shot) localStorage.setItem('poe2c.stashshot', String(shot));
    try { t.img = await store(t.bmp); } catch (e) { V.tab = t; toast(L(`Tab nicht gespeichert: ${e.message}`, `Tab not saved: ${e.message}`)); return; }
    const sib = await siblings(t).catch(() => ({})), known2 = sib.same || sameTab(t);
    if (known2 || !sib.main) { put(t, known2?.id); return; }
    const first = tabById(sib.main.id), main = first.main || first.name;          // neue Seite eines Tabs, der schon da ist
    if (!first.main) { first.main = main; first.updated = now(); }
    put(t, null, main);
  }
  function put(t, id, main) {
    const cur = tabById(id);
    if (cur) {
      V.put = { id, prev: clone(cur) };
      D.stash = D.stash.map((x) => (x.id === id ? { ...t, id, name: cur.name, ...(cur.main ? { main: cur.main } : {}), created: cur.created, updated: now() } : x));
    } else {
      const used = new Set(D.stash.map((x) => x.name));
      let n = 1;
      while (used.has(`Tab ${n}`)) n++;
      const mates = main ? inMain(main, t.league) : [], one = { ...t, id: uid(), name: main ? pageName(t, new Set(mates.map((x) => x.name.toLowerCase()))) : `Tab ${n}`, ...(main ? { main } : {}), created: now(), updated: now() };
      V.put = { id: one.id, prev: null };
      const at = mates.length ? D.stash.indexOf(mates[mates.length - 1]) + 1 : D.stash.length;
      D.stash = [...D.stash.slice(0, at), one, ...D.stash.slice(at)];
    }
    V.open = V.put.id; V.tab = null;
    persist(); render();
  }
  /** Falsch zugeordnet: das Gelesene gehört in einen anderen Tab, der bisherige bekommt seinen alten Inhalt zurück. */
  async function move(to) {
    if (!V.put) { const t = V.tab; if (t) { await keep(t); if (to !== 'new' && V.put) move(to); } return; }
    const { id: was, prev } = V.put, cur = tabById(was);
    if (!cur) return;
    const { id, name, main, created, updated, ...t } = cur;
    D.stash = prev ? D.stash.map((x) => (x.id === was ? prev : x)) : D.stash.filter((x) => x.id !== was);
    put(t, to === 'new' ? null : to);
  }
  function tabDialog(t) {
    const others = D.stash.filter((x) => x.id !== t.id && x.league === t.league), mains = [...new Set(others.filter((x) => x.main).map((x) => x.main))];
    const heads = [...mains, ...others.filter((x) => !x.main && !mains.includes(x.name)).map((x) => x.name)].sort((a, b) => a.localeCompare(b));
    if (t.main && !heads.includes(t.main)) heads.unshift(t.main);
    const m = openModal(`${modalHead(L('Stash-Tab', 'Stash tab'))}<div class="modal-body">
        ${t.main ? `<label class="field"><span>${L('Name des Haupt-Tabs', 'Name of the main tab')}</span><input id="svt-main" maxlength="40" value="${esc(t.main)}"></label>` : ''}
        <label class="field"><span>${t.main ? L('Name des Unter-Tabs', 'Name of this sub-tab') : L('Name', 'Name')}</span><input id="svt-name" maxlength="40" value="${esc(t.name)}" placeholder="${L('z. B. Währung', 'e.g. Currency')}"></label>
        ${heads.length ? `<label class="field"><span>${L('Gehört zu', 'Belongs to')}</span><select class="select" id="svt-in"><option value="">${L('Keinem, eigener Tab', 'None, a tab of its own')}</option>${heads.map((h) => `<option ${h === t.main ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></label>` : ''}</div>
      <div class="modal-foot"><button class="btn btn-danger" id="svt-del">${icon('trash')}${L('Löschen', 'Delete')}</button><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button><button class="btn btn-primary" id="svt-ok">${L('Speichern', 'Save')}</button></div>`,
    { small: true, onKey: (ev) => { if (ev.key === 'Enter' && ev.target.matches('#svt-name, #svt-main')) { ev.preventDefault(); ok(); } } });
    const input = $('#svt-name', m);
    const ok = () => {
      const cur = tabById(t.id), name = input.value.trim(), into = $('#svt-in', m)?.value ?? t.main ?? '', main = $('#svt-main', m)?.value.trim();
      closeModal();
      if (!cur) return;
      if (name) cur.name = name;
      if (into !== (t.main || '')) {                                              // in einen anderen Haupt-Tab oder wieder für sich
        if (into) { const head = D.stash.find((x) => x.id !== cur.id && x.league === cur.league && !x.main && x.name === into); if (head && !inMain(into, cur.league).length) { head.main = into; head.updated = now(); } cur.main = into; } else delete cur.main;
      } else if (cur.main && main && main !== cur.main) for (const x of inMain(cur.main, cur.league)) { x.main = main; x.updated = now(); }
      cur.updated = now(); render(); persist();
    };
    $('#svt-ok', m).onclick = ok;
    $('#svt-del', m).onclick = () => { closeModal(); undoable(L(`„${fullName(t)}“ gelöscht`, `“${fullName(t)}” deleted`), () => { D.stash = D.stash.filter((x) => x.id !== t.id); }); };
    autoFocus(input, true);
  }
  const mates = (t) => (t.main ? inMain(t.main, t.league) : [t]);
  DRAG_SAVE.stash = (ids) => { D.stash = ids.map(tabById).filter(Boolean).flatMap(mates); };   // ein Haupt-Tab nimmt seine Unter-Tabs mit
  DRAG_SAVE.stashsub = (ids) => { const own = ids.map(tabById).filter(Boolean), at = D.stash.findIndex((t) => own.includes(t)); D.stash = D.stash.filter((t) => !own.includes(t)); D.stash.splice(at, 0, ...own); };

  /** Wartet auf den nächsten Tastendruck: der Server antwortet, sobald ein Bild da ist (spätestens nach 25 s, dann von vorn). */
  async function listen() {
    if (listening) return;
    listening = true;
    while (active(V.st)) {
      try {
        const st = await call(`api/stash/wait?since=${last}`), problem = st.error !== V.st.error || st.oerror !== V.st.oerror;
        V.st = st;
        if (st.id !== last) { last = st.id; onShot(st); } else if (problem) draw();
      } catch { await new Promise((r) => setTimeout(r, 5000)); }
    }
    listening = false;
  }
  const active = (st) => !!st && (st.on || (st.overlay && !!st.okey));   // ohne okey: Server von vor der zweiten Taste
  function take(st) {
    V.st = st; last = st.id;
    if (active(st)) listen();
    draw();
  }
  async function start() {
    try {
      const st = await call('api/stash');
      take(st);
      if (st.shot && !st.show && view.type === 'stashval' && !D.stash.length) onShot(st);   // nach F5: letztes Bild, solange noch kein Tab gespeichert ist
      else if (active(st)) setTimeout(() => { prepare().catch(() => {}); }, 6000);   // damit der erste Tastendruck nicht warten muss
    } catch (e) { V.st = { supported: e.status !== 404, old: e.status === 404 }; draw(); }
  }
  async function set(change) {
    try { take(await call('api/stash', change)); if (change.on || change.overlay) prepare().catch(() => {}); return true; } catch (e) { toast(e.message === 'same key' ? L('Diese Taste ist schon für das andere eingestellt.', 'This key is already set for the other one.') : L(`Ging nicht: ${e.message}`, `That did not work: ${e.message}`)); return false; }
  }

  /* ---------------------------------------------------------- Werte */
  const rate = () => MARKET.cache[`${V.league}|Currency`]?.data?.rates?.exalted || 0;
  const coin = (id) => { const i = MARKET.cache[`${V.league}|Currency`]?.data?.items.find((x) => x.id === id); return i?.image ? `<img src="${esc(marketImg(i.image))}" alt="${id === 'divine' ? 'Divine' : 'Exalted'}">` : ` ${id === 'divine' ? 'div' : 'ex'}`; };
  const nice = (v) => (v >= 100 ? Math.round(v) : v >= 10 ? Math.round(v * 10) / 10 : v >= 0.1 ? Math.round(v * 100) / 100 : Number(v.toPrecision(1))).toLocaleString(LOCALE());
  /** Ab 1 Divine in Divine, sonst in Exalted. */
  const money = (div, ex = rate()) => { const big = div >= 1 || !ex; return `<span class="sv-money">${nice(big ? div : div * ex)}${coin(big ? 'divine' : 'exalted')}</span>`; };
  /** Uncut Gems sehen auf jedem Level gleich aus. */
  const gem = (names) => names.length > 1 && names.every((n) => /^Uncut /.test(n));
  const cheapest = (names) => { let low = null; for (const n of names) { const p = V.prices?.get(n); if (p && (!low || p.v < low[1].v)) low = [n, p]; } return low; };
  /** Aktuelle Preise, wenn sie da sind und der Tab aus der laufenden Liga ist – sonst die vom Lesen. */
  const fresh = (t) => !!V.prices && V.league === t.league;

  function rows(t, where) {
    return t.items.map((i, k) => {
      const names = t.alt?.[i.n] || [i.n], low = fresh(t) ? cheapest(names) : null, each = low?.[1].v ?? i.e ?? null, own = gem(names);
      const known = names.length > 1 ? names.map((n) => V.prices?.get(n)?.v).filter((v) => v != null) : [];
      return { k: `${where}-${k}`, i, count: i.c, sure: !i.u, name: own ? i.n.replace(/ \(.*/, '') : low?.[0] || i.n, gem: own, more: own || known.some((v) => v > each) ? names.length - 1 : 0,
        names, each, img: low?.[1].img, total: each == null ? null : each * i.c };
    });
  }
  const rough = (t) => (t.items.some((i) => i.u) ? '~' : '');   // Menge nicht sicher erkannt
  const sumOf = (t) => rows(t, '').reduce((a, r) => a + (r.total || 0), 0);

  /* ---------------------------------------------------------- Seite */
  function setup() {
    const s = V.st;
    if (!s || !PC) return '';
    if (!s.supported) return `<div class="empty"><strong>${s.old ? L('Companion neu starten', 'Restart the companion') : L('Nur unter Windows', 'Windows only')}</strong>
      ${s.old ? L('Diese Funktion ist neu und erst nach einem Neustart da.', 'This feature is new and needs a restart first.') : L('Diese Funktion braucht Windows.', 'This feature needs Windows.')}</div>`;
    return `<div class="sv-set">
      <span class="sv-key"><label class="toggle"><input type="checkbox" data-sv="on" ${s.on ? 'checked' : ''}><span class="knob"></span>${L('Tab in die App einlesen', 'Read a tab into the app')}</label>${keyHtml('key')}</span>
      ${!s.on ? '' : `<label class="toggle"><input type="checkbox" data-sv="front" ${s.front ? 'checked' : ''}><span class="knob"></span>${L('Companion nach dem Einlesen nach vorn holen', 'Bring the companion to the front after reading')}</label>`}
      ${s.okey ? `<button class="link-btn" data-action="nav" data-type="overlay">${s.overlay ? L(`Preise im Spiel: ${esc(s.okey)}, einstellen`, `Prices in the game: ${esc(s.okey)}, set up`) : L('Preise im Spiel zeigen', 'Show prices in the game')}</button>` : ''}
    </div>
    ${s.on && s.error === 'key' ? taken('key') : ''}`;
  }
  /** Knopf zum Ändern einer Taste und Hinweis, wenn sie belegt ist (auch für die Seite „Overlay“) */
  const keyHtml = (k) => `<button class="btn btn-sm ${V.record === k ? 'btn-primary' : ''}" data-action="sv-key" data-key="${k}" title="${L('Taste ändern', 'Change the key')}">${V.record === k ? L('Taste drücken …', 'Press a key …') : esc(V.st[k].replaceAll('+', ' + '))}</button>`;
  const taken = (k) => `<p class="sv-bad">${L(`${esc(V.st[k])} gehört schon einem anderen Programm. Wähle eine andere Taste.`, `${esc(V.st[k])} is already used by another program. Pick another key.`)}</p>`;
  const ERR = {
    capture: () => L('Vom Spielfenster kam kein Bild. Drück die Taste nochmal.', 'There was no picture of the game window. Press the key again.'),
    black: () => L('Das Bild war schwarz. Stelle im Spiel unter Grafik „Fenster-Vollbild“ (Windowed Fullscreen) ein.', 'The picture was black. Set the game to “Windowed Fullscreen” in its graphics options.'),
    gone: () => L('Das Bild ist nicht mehr da. Drück die Taste nochmal.', 'The picture is gone. Press the key again.'),
    icons: () => L('Die Item-Bilder konnten nicht geladen werden. Prüfe die Internetverbindung und drück die Taste nochmal.', 'The item pictures could not be loaded. Check your internet connection and press the key again.'),
    ocr: () => L('Windows fehlt die englische Texterkennung. Füge in den Windows-Einstellungen unter „Sprache und Region“ Englisch (USA) hinzu.', 'Windows is missing its English text reader. Add English (United States) under “Language & region” in the Windows settings.'),
    prices: () => L('Die Preise von poe.ninja sind gerade nicht erreichbar.', 'The prices from poe.ninja are not available right now.'),
    slow: () => L('Das Lesen hat zu lange gedauert. Drück die Taste nochmal.', 'Reading took too long. Press the key again.'),
    other: () => L('Das Bild konnte nicht gelesen werden. Drück die Taste nochmal.', 'The picture could not be read. Press the key again.'),
    nothing: () => L('Kein offener Stash-Tab und kein Inventar mit Items gefunden. Öffne den Tab und drück die Taste nochmal.', 'No open stash tab and no items in the inventory found. Open the tab and press the key again.'),
  };
  const label = (r, t) => `${r.sure ? '' : '~'}${r.more ? '≥' : ''}${money(r.total, exOf(t))}`;
  const exOf = (t) => (fresh(t) ? rate() : t.ex);
  const when = (iso) => { const d = new Date(iso), time = d.toLocaleTimeString(LOCALE(), { hour: '2-digit', minute: '2-digit' }); return d.toDateString() === new Date().toDateString() ? L(`heute um ${time}`, `today at ${time}`) : L(`${fmtDate(iso)} um ${time}`, `${fmtDate(iso)} at ${time}`); };

  const priced = () => L(`Preise von poe.ninja, Stand ${when(new Date(V.asOf).toISOString())}`, `Prices from poe.ninja, as of ${when(new Date(V.asOf).toISOString())}`);

  function picture(t, where, list) {
    const [px, py, pw, ph] = t.p, [W, H] = t.px, best = Math.max(...list.map((r) => r.total ?? 0)), alt = esc(where === 'tab' ? t.name || L('Stash-Tab', 'Stash tab') : L('Inventar', 'Inventory'));
    return `<figure class="sv-pic" style="aspect-ratio:${W}/${H};--w:${W}px">${t.bmp ? `<canvas data-pic="${where}" width="${W}" height="${H}" role="img" aria-label="${alt}"></canvas>` : `<img class="sv-shot" ${PC ? '' : 'crossorigin="anonymous"'} ${imgSrc(t.img)} alt="${alt}">`}
      ${list.map((r) => { const { x, y, w, h } = r.i, pc = (v) => `${(v * 100).toFixed(2)}%`;
        return `<span class="sv-cell ${V.mark && r.name === V.mark ? 'found' : ''}" data-k="${r.k}" style="left:${pc((x - px) / pw)};top:${pc((y - py) / ph)};width:${pc(w / pw)};height:${pc(h / ph)}" title="${esc(`${r.count} × ${r.name}`)}">${r.total == null ? '' : `<b class="${!r.sure ? 'unsure' : r.total === best && list.length > 1 ? 'best' : ''}">${label(r, t)}</b>`}</span>`; }).join('')}</figure>`;
  }
  /** Ein Tab oder das Inventar: Bild mit Werten, daneben die Liste. */
  function side(t, where, title, extra = '') {
    if (!t) return '';
    const list = rows(t, where), sum = list.reduce((a, r) => a + (r.total || 0), 0), unsure = list.some((r) => !r.sure), ex = exOf(t);
    const sorted = [...list].sort((a, b) => (b.total ?? -1) - (a.total ?? -1));
    return `<section class="sv-side"><h2><span class="sv-title">${title}</span>${list.length ? `<span class="sv-sum">${unsure ? '~' : ''}${money(sum, ex)}</span>` : ''}</h2>${extra}
      <div class="sv-two"><div>${picture(t, where, list)}<p class="sv-pick" data-pick="${where}" role="status"></p></div>
      ${list.length ? `<div class="sv-list">${sorted.map((r) => `<div class="sv-row ${r.sure ? '' : 'unsure'} ${V.mark && r.name === V.mark ? 'found' : ''}" data-k="${r.k}">
        ${r.img ? `<img src="${esc(r.img)}" alt="" onerror="this.style.visibility='hidden'">` : '<i></i>'}
        <span class="sv-name">${esc(r.name)}${r.more ? `<small>${r.gem ? L('Das Level ist nicht erkennbar, der billigste Preis zählt', 'The level cannot be seen, the cheapest price counts') : L(`oder ${r.more} andere mit demselben Bild, der billigste zählt`, `or ${r.more} more with the same picture, the cheapest counts`)}</small>` : ''}</span>
        <input type="number" min="0" max="99999" value="${r.count}" data-sv-count="${r.k}" aria-label="${L('Anzahl', 'Amount')}">
        <span class="sv-each">${r.each == null ? '' : `× ${money(r.each, ex)}`}</span>
        <span class="sv-total">${r.total == null ? L('kein Preis', 'no price') : money(r.total, ex)}</span></div>`).join('')}</div>`
        : `<div class="empty">${L('Hier liegt nichts mit festem Preis. Ausrüstung, Waystones und Tablets haben keinen Listenpreis.', 'Nothing here has a list price. Gear, waystones and tablets have none.')}</div>`}</div>
      <p class="muted small">${esc(t.league)} · ${L('Gelesen', 'Read')} ${when(t.at)} · ${fresh(t) ? priced() : L('Preise von damals (poe.ninja)', 'Prices from that time (poe.ninja)')}
        ${unsure ? ` · ${L('~ = Menge nicht sicher erkannt, du kannst sie in der Liste ändern', '~ = amount not certain, you can change it in the list')}` : ''}
        ${list.length && t.other ? ` · ${L('Items ohne Listenpreis (z. B. Ausrüstung) zählen nicht mit', 'Items without a list price (like gear) are not counted')}` : ''}
        ${V.failed && fresh(t) ? ` · ${L('Ein Teil der Preise fehlt gerade', 'Some prices are missing right now')}` : ''}</p></section>`;
  }
  /** Reiter wie im Spiel; gezählt wird nur die laufende Liga. */
  function strip() {
    if (!D.stash.length) return '';
    const here = V.league || curLeague(), own = D.stash.filter((t) => t.league === here), sum = own.reduce((a, t) => a + sumOf(t), 0);
    const all = `<button class="sv-tab sv-tab-all ${V.open === 'all' ? 'on' : ''}" data-id="all" data-group="all" data-action="sv-open" ${V.open === 'all' ? 'aria-current="true"' : ''}>${icon('search')}<span>${L('Alle Tabs', 'All tabs')}</span>${own.length ? `<i class="sv-val">${own.some(rough) ? '~' : ''}${money(sum, V.prices ? rate() : own[0].ex)}</i>` : ''}</button>`;
    const cur = tabById(V.open), mine = cur?.main ? mates(cur) : [], chip = (t, name, list, on) => { const v = list.reduce((a, x) => a + sumOf(x), 0);
      return `<button class="sv-tab ${on ? 'on' : ''}" data-id="${t.id}" data-action="sv-open" ${on ? 'aria-current="true"' : ''}><span>${esc(name)}${t.league === here ? '' : `<small>${esc(t.league)}</small>`}</span>${list.some((x) => x.items.length) ? `<i class="sv-val">${list.some(rough) ? '~' : ''}${money(v, exOf(t))}</i>` : ''}</button>`; };
    const heads = D.stash.filter((t) => mates(t)[0] === t);
    return `<div class="sv-tabs" ${heads.length > 1 ? 'data-drag="stash"' : ''}>${all}${heads.map((t) => { const g = mates(t); return chip(t, t.main || t.name, g, g.includes(cur)); }).join('')}</div>
      ${mine.length > 1 ? `<div class="sv-tabs sv-subs" data-drag="stashsub" role="group" aria-label="${esc(cur.main)}">${mine.map((t) => chip(t, t.name, [t], t === cur)).join('')}</div>` : ''}`;
  }
  /* „Alle Tabs“: jedes Item einmal, mit der Menge aus allen gelesenen Tabs. Frühere Ligen stehen als eigene Zeilen da. */
  function everything() {
    const by = new Map();
    for (const t of D.stash) for (const r of rows(t, '')) {
      if (!r.count) continue;
      const key = `${t.league}|${r.name}`, g = by.get(key) || { key, name: r.name, gem: r.gem, more: r.more, names: new Set(), league: t.league, ex: exOf(t), each: r.each, img: r.img, count: 0, total: null, sure: true, tabs: new Map() };
      r.names.forEach((n) => g.names.add(n));
      g.count += r.count; g.sure &&= r.sure; g.img ||= r.img; g.each ??= r.each;
      if (r.total != null) g.total = (g.total || 0) + r.total;
      g.tabs.set(t, (g.tabs.get(t) || 0) + r.count);
      by.set(key, g);
    }
    return [...by.values()].sort((a, b) => (b.total ?? -1) - (a.total ?? -1) || a.name.localeCompare(b.name));
  }
  function allRows() {
    const list = everything(), words = V.q.toLowerCase().split(/\s+/).filter(Boolean), here = V.league || curLeague();
    const hits = words.length ? list.filter((g) => [g.name, ...g.names].some((n) => words.every((w) => n.toLowerCase().includes(w)))) : list;
    if (!hits.length) return `<div class="empty">${words.length ? `<strong>${L(`„${esc(V.q.trim())}“ ist in keinem gelesenen Tab`, `“${esc(V.q.trim())}” is in none of the tabs you have read`)}</strong>
      ${L('Gesucht wird nach dem englischen Namen, mit dem Stand vom letzten Lesen. Ausrüstung, Waystones und Tablets werden nicht erfasst.', 'The search uses what was there when you last read each tab. Gear, waystones and tablets are not recorded.')}`
      : L('In deinen gelesenen Tabs liegt nichts mit Listenpreis.', 'Nothing in the tabs you have read has a list price.')}</div>`;
    return `<p class="muted small">${hits.length === 1 ? L('1 Item', '1 item') : L(`${hits.length} verschiedene Items`, `${hits.length} different items`)}</p>
      <div class="sv-list sv-every">${hits.map((g) => `<div class="sv-row">
        ${g.img ? `<img src="${esc(g.img)}" alt="" onerror="this.style.visibility='hidden'">` : '<i></i>'}
        <span class="sv-name">${esc(g.name)}${g.gem ? `<small>${L('Das Level ist nicht erkennbar, der billigste Preis zählt', 'The level cannot be seen, the cheapest price counts')}</small>` : g.more ? `<small>${L(`oder ${g.more} andere mit demselben Bild, der billigste zählt`, `or ${g.more} more with the same picture, the cheapest counts`)}</small>` : ''}
          <span class="sv-in">${[...g.tabs].map(([t, n]) => `<button class="sv-go" data-action="sv-go" data-id="${t.id}" data-item="${esc(g.name)}" title="${L('Im Tab zeigen', 'Show in the tab')}">${esc(fullName(t))}${g.tabs.size > 1 ? ` <b>${n.toLocaleString(LOCALE())}</b>` : ''}</button>`).join('')}${g.league === here ? '' : `<small>${esc(g.league)}</small>`}</span></span>
        <strong class="sv-count ${g.sure ? '' : 'unsure'}">${g.sure ? '' : '~'}${g.count.toLocaleString(LOCALE())}</strong>
        <span class="sv-each">${g.each == null ? '' : `× ${money(g.each, g.ex)}`}</span>
        <span class="sv-total">${g.total == null ? L('kein Preis', 'no price') : money(g.total, g.ex)}</span></div>`).join('')}</div>`;
  }
  const allView = () => `<section class="sv-side"><label class="search inline-search">${icon('search')}<input id="sv-q" type="search" autocomplete="off" placeholder="${L('Habe ich …? Item suchen', 'Do I have …? Search an item')}" value="${esc(V.q)}"></label>
    <div data-sv-every>${allRows()}</div>${V.prices ? `<p class="muted small">${priced()}</p>` : ''}</section>`;
  /** Wohin wurde das gerade Gelesene gespeichert? Änderbar, solange man nichts Neues liest. */
  function into() {
    const at = V.put?.id, others = D.stash.filter((t) => t.id !== at);
    if (!at && !V.tab) return '';
    return `<label class="sv-into">${at ? L('Gespeichert in', 'Saved in') : L('Noch nicht gespeichert', 'Not saved yet')}
      <select class="select" data-sv-into>${at ? `<option value="" selected>${esc(fullName(tabById(at) || { name: '' }))}</option>` : `<option value="" selected>${L('Speichern in …', 'Save in …')}</option>`}
      ${at && !V.put.prev ? '' : `<option value="new">${L('Neuer Tab', 'New tab')}</option>`}${others.map((t) => `<option value="${t.id}">${esc(fullName(t))}</option>`).join('')}</select></label>`;
  }
  function result() {
    if (V.busy) return `<p class="sv-busy" data-sv-busy>${busyHtml()}</p>`;
    if (V.error) return `<div class="empty">${ERR[V.error]()}</div>`;
    if (V.open === 'all') return allView();
    const s = V.st, live = V.open === 'live' || (V.put && V.open === V.put.id), t = V.open === 'live' ? V.tab : tabById(V.open), bag = live ? V.bag : null;
    if (t || bag) {
      const name = t?.id ? `${esc(fullName(t))}<button class="icon-btn" data-action="sv-edit" title="${L('Umbenennen oder löschen', 'Rename or delete')}">${icon('edit')}</button>` : L('Stash-Tab', 'Stash tab');
      return `${side(t, 'tab', name, live ? into() : '')}${side(bag, 'bag', L('Inventar', 'Inventory'))}`;
    }
    if (!PC) return D.stash.length ? '' : `<div class="empty"><strong>${L('Noch keine Tabs', 'No tabs yet')}</strong>${L('Gelesen werden Stash-Tabs in der PC-Version, mit einer Taste im Spiel. Danach kannst du sie hier ansehen.', 'Stash tabs are read in the PC version, with a key in the game. After that you can look at them here.')}</div>`;
    return s?.on ? `<div class="empty"><strong>${L('Bereit', 'Ready')}</strong>${L(`Öffne im Spiel einen Stash-Tab und drück ${esc(s.key)}.`, `Open a stash tab in the game and press ${esc(s.key)}.`)}</div>` : '';
  }
  function draw() {
    if (view.type === 'overlay') PAGES.overlay?.redraw();   // zeigt Taste und an/aus mit an
    if (!el) return;
    if (quickDrag) { quickDrag.stale = true; return; }
    if (V.open === 'all' ? !D.stash.length : V.open !== 'live' && !tabById(V.open)) V.open = V.put = null;   // gelöscht oder noch nichts gewählt
    if (!V.open && !V.error && D.stash.length) { const was = localStorage.getItem('poe2c.stashtab'); V.open = was === 'all' ? was : tabById(was)?.id || D.stash[0].id; }
    if (tabById(V.open)?.main) V.sub[tabById(V.open).main] = V.open;
    const field = document.activeElement?.id === 'sv-q' ? document.activeElement : null, caret = field && [field.selectionStart, field.selectionEnd];
    const at = V.open, lists = V.drawn === at ? [...el.querySelectorAll('.sv-list, .sv-tabs')].map((x) => [x.scrollTop, x.scrollLeft]) : [], how = $('.sv-how', el)?.open;
    V.drawn = at; V.shown = V.prices;
    el.innerHTML = `<div class="sv-page">${pageHead(L('Stash-Wert', 'Stash value'), L('Deine Stash-Tabs zum Ansehen, auch ohne Spiel, und was sie wert sind.', 'Your stash tabs to look at, even without the game, and what they are worth.'))}
      ${setup()}${strip()}<div class="sv-out">${result()}</div>
      ${V.st?.supported ? `<details class="sv-how" ${active(V.st) ? '' : 'open'}><summary>${L('So funktioniert es', 'How it works')}</summary>
        <ul><li>${L('Ein Tastendruck macht genau ein Bild vom Spielfenster. Es wird auf diesem PC gelesen.', 'One key press takes exactly one picture of the game window. It is read on this PC.')}</li>
        <li>${L('„Tab in die App einlesen“ speichert den Ausschnitt mit dem Stash-Tab, mit Konto auch in deinem Konto. Der Rest des Bildes wird verworfen.', '“Read a tab into the app” saves the part with the stash tab, with an account also in your account. The rest of the picture is dropped.')}</li>
        <li>${L('Liest du denselben Tab nochmal, wird er aktualisiert. Unter-Tabs (z. B. bei Runes) liest du einzeln, sie kommen von selbst zusammen. Den Namen erkennt der Companion nicht, du kannst ihn selbst eintragen.', 'If you read the same tab again, it is updated. Read sub-tabs (like those of Runes) one by one, they are put together automatically. The companion cannot see the name of a tab, you can enter it yourself.')}</li>
        <li>${L('Ans Spiel wird nichts geschickt. GGG erlaubt das Lesen des Bildschirms einmal pro Tastendruck, prüft oder genehmigt aber keine einzelnen Programme.', 'Nothing is sent to the game. GGG allows reading the screen once per key press, but does not check or approve individual tools.')}</li>
        <li>${L('Bewertet wird alles mit Listenpreis bei poe.ninja: Währung, Runen, Essenzen, Omen, Gems und mehr. Ausrüstung, Waystones und Tablets nicht.', 'Everything with a list price on poe.ninja is valued: currency, runes, essences, omens, gems and more. Gear, waystones and tablets are not.')}</li>
        <li>${L('Die Tasten gelten nur, solange Path of Exile 2 vorn ist und der Companion offen ist.', 'The keys only work while Path of Exile 2 is in front and the companion is open.')}</li></ul>
        <p class="muted small">${L('Die Erkennung stammt aus', 'The recognition comes from')} <a href="https://github.com/ThirstyFishX/affixsmith" target="_blank" rel="noopener">AffixSmith</a> (MIT).</p></details>` : ''}</div>`;
    [...el.querySelectorAll('.sv-list, .sv-tabs')].forEach((x, n) => { if (lists[n]) [x.scrollTop, x.scrollLeft] = lists[n]; });   // neue Preise sollen nichts verschieben
    if (how != null && $('.sv-how', el)) $('.sv-how', el).open = how;
    for (const c of el.querySelectorAll('canvas[data-pic]')) c.getContext('2d').drawImage(V[c.dataset.pic].bmp, 0, 0);
    if (field) { const q = $('#sv-q', el); q?.focus({ preventScroll: true }); q?.setSelectionRange(...caret); }   // neue Preise kommen auch beim Tippen an
  }

  /* ---------------------------------------------------------- Bedienung */
  document.addEventListener('change', async (ev) => {
    const t = ev.target;
    if (t.dataset?.sv) { if (!(await set({ [t.dataset.sv]: t.checked }))) draw(); }
    if (t.dataset?.svInto != null && t.value) move(t.value);
    if (t.dataset?.svCount != null) {
      const n = Math.floor(Number(t.value));
      const [where, k] = t.dataset.svCount.split('-'), tab = where === 'tab' && V.open !== 'live' ? tabById(V.open) : V[where], i = tab?.items[k];
      if (i && t.value !== '' && n >= 0) { i.c = Math.min(n, 99999); delete i.u; if (tab.id) { tab.updated = now(); persist(); } }
      setTimeout(() => {   // erst danach steht fest, in welches Feld man gewechselt hat
        const k = document.activeElement?.dataset?.svCount;
        draw();
        if (k != null && el) $(`[data-sv-count="${k}"]`, el)?.focus();
      });
    }
  });
  document.addEventListener('input', (ev) => {
    if (ev.target.id !== 'sv-q' || !el) return;
    V.q = ev.target.value;
    $('[data-sv-every]', el).innerHTML = allRows();
  });
  // Zeigen auf eine Zeile hebt das Item im Bild hervor und umgekehrt
  document.addEventListener('mouseover', (ev) => {
    if (!el) return;
    const k = ev.target.closest?.('.sv-page [data-k]')?.dataset.k;
    for (const x of el.querySelectorAll('[data-k]')) x.classList.toggle('hot', x.dataset.k === k);
  });
  // Antippen eines Items im Bild: Name und Wert darunter (am Handy ist für die Werte auf dem Bild kein Platz)
  document.addEventListener('click', (ev) => {
    const cell = ev.target.closest?.('.sv-cell'), out = cell && el && $(`[data-pick="${cell.dataset.k.split('-')[0]}"]`, el);
    if (!out) return;
    const total = $(`.sv-row[data-k="${cell.dataset.k}"] .sv-total`, el);
    out.innerHTML = `<strong>${esc(cell.title)}</strong> ${total?.innerHTML || ''}`;
  });
  // Taste aufnehmen: F-Tasten allein, Buchstaben und Ziffern nur mit Strg oder Alt
  window.addEventListener('keydown', async (ev) => {
    if (!V.record) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(ev.key)) return;
    const which = V.record;
    V.record = '';
    const main = /^F\d+$/.test(ev.code) ? ev.code : /^Key[A-Z]$/.test(ev.code) ? ev.key.toUpperCase().slice(0, 1) : /^Digit\d$/.test(ev.code) ? ev.code.slice(5) : '';
    if (ev.key === 'Escape') { draw(); return; }
    if (!/^(F\d+|[A-Z0-9])$/.test(main) || (main.length === 1 && !ev.ctrlKey && !ev.altKey)) {
      toast(L('Nimm eine F-Taste oder Strg/Alt mit einem Buchstaben.', 'Use an F key, or Ctrl/Alt with a letter.')); draw(); return;
    }
    if (!(await set({ [which]: `${ev.ctrlKey ? 'Ctrl+' : ''}${ev.altKey ? 'Alt+' : ''}${ev.shiftKey ? 'Shift+' : ''}${main}` }))) draw();
  }, true);
  Object.assign(ACTIONS, {
    'sv-key': (a) => { V.record = V.record === a.dataset.key ? '' : a.dataset.key; draw(); },
    'sv-open': (a) => {
      const t = tabById(a.dataset.id), g = t && !a.closest('.sv-subs') ? mates(t) : [];
      if (g.length > 1 && !V.error && g.includes(tabById(V.open))) return;                    // Haupt-Tab ist schon offen
      V.open = g.length > 1 ? (g.find((x) => x.id === V.sub[t.main]) || t).id : a.dataset.id;   // zuletzt gezeigter Unter-Tab
      V.error = V.mark = ''; localStorage.setItem('poe2c.stashtab', V.open); draw(); if (V.open === 'all') autoFocus($('#sv-q', el), true);
    },
    /** Von der Gesamtliste zum Item in seinem Tab. „Alle Tabs“ behält die Suche. */
    'sv-go': (a) => { V.open = a.dataset.id; V.mark = a.dataset.item; localStorage.setItem('poe2c.stashtab', V.open); draw(); $('.sv-side', el)?.scrollIntoView({ block: 'start' }); const row = $('.sv-row.found', el), box = row?.parentElement; if (box) box.scrollTop = row.offsetTop - box.offsetTop - 60; },
    'sv-edit': () => { const t = tabById(V.open); if (t) tabDialog(t); },
  });
  const book = () => loadBook().then(repaint, () => {});   // ohne Preise gelten die vom Lesen
  /** Neue Preise zeigen, aber nicht, während jemand eine Menge eintippt (kommt dann beim nächsten Mal). */
  function repaint() {
    if (!el || V.shown === V.prices) return;
    if (document.activeElement?.closest?.('.sv-page [data-sv-count], .sv-page select')) return;
    draw();
  }
  /** Solange die Seite zu sehen ist, bleiben die Preise von selbst aktuell. */
  const keepCurrent = () => { if (el && !document.hidden && D?.stash.length && !V.busy) { if (current()) repaint(); else book(); } };
  setInterval(keepCurrent, 60000);
  window.addEventListener('focus', keepCurrent);
  document.addEventListener('visibilitychange', keepCurrent);

  /** Für die Seite „Overlay“ (overlaypage.js) */
  window.STASHVAL = { V, start, keyHtml, taken, listTags, itemTags, ready: async () => { await loadBook(); V.art ||= await call('api/stash/art'); } };

  PAGES.stashval = {
    mount(e) {
      el = e; draw();
      if (D.stash.length) book();
      if (!PC) return;
      if (!V.st || V.st.old) start(); else if (active(V.st)) prepare().catch(() => {});
    },
    update() { if (!el.contains(document.activeElement) || !document.activeElement.id === 'sv-q' || !['INPUT', 'SELECT'].includes(document.activeElement.tagName)) draw(); },
    unmount() { el = null; V.record = ''; },
  };
  /** Web-Version: Bilder der Tabs vorab holen, damit man sie auch ohne Internet ansehen kann (sw.js merkt sie sich). */
  const warm = () => { for (const t of D.stash) if (t.img) Object.assign(new Image(), { crossOrigin: 'anonymous', src: imgUrl(t.img) }); };
  const wait = setInterval(() => { if (D) { clearInterval(wait); if (PC) { if (!V.st) start(); } else setTimeout(warm, 5000); } }, 500);   // erst, wenn die Daten da sind
})();
