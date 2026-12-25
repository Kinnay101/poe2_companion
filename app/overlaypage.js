/* PoE2 Companion – Seite „Overlay“ (nur PC): Umschalter Preise | Kampagne (campaignoverlay.js zeichnet diesen Teil selbst). Preise: Taste, was im Spiel gezeigt wird und wie es aussieht, mit Vorschau.
   Die Vorschau zeichnet mit denselben Funktionen wie das echte Overlay (overlay.js, Schilder aus stashvalue.js) und echten Preisen.
   Taste und an/aus: cache/stashkey.json (stashshot.py), alles andere D.settings.overlay (nur Abweichungen vom Standard, OVERLAY.opt()). */
(() => {
  let el = null, part = 'prices', scene = 'list', loading = false, failed = false, turn = 0;
  const imgs = new Map(), HEIGHT = { list: 545, tab: 345 };
  const S = () => window.STASHVAL;
  const LIST = [['Chaos Orb', 4], ['Divine Orb', 1], ['Exalted Orb', 12], ['Regal Orb', 3], ['Vaal Orb', 2]];
  const TAB = [['Divine Orb', 3], ['Exalted Orb', 650], ['Chaos Orb', 42], ['Orb of Annulment', 6], ['Vaal Orb', 18], ['Regal Orb', 25], ['Orb of Alchemy', 60], ['Orb of Augmentation', 120],
    ['Orb of Transmutation', 300], ['Orb of Chance', 9], ["Gemcutter's Prism", 14], ["Artificer's Orb", 31]];
  const BAG = [['Exalted Orb', 7], ['Chaos Orb', 1], ['Orb of Transmutation', 4]];

  /* ---------------------------------------------------------- Einstellungen */
  function save(k, v, keep) {
    const o = { ...(D.settings.overlay || {}), [k]: v };
    if (v === OVERLAY.DEFAULTS[k]) delete o[k];
    if (Object.keys(o).length) D.settings.overlay = o; else delete D.settings.overlay;
    if (!keep) persist();
  }
  const sw = (k, de, en, hint = '') => `<label class="toggle ov-row"><input type="checkbox" data-ov="${k}" ${OVERLAY.opt()[k] ? 'checked' : ''}><span class="knob"></span><span>${L(de, en)}${hint ? `<small class="muted">${hint}</small>` : ''}</span></label>`;
  const pick = (k, name, list) => `<label class="ov-row ov-line"><span>${name}</span><select class="select" data-ov="${k}">${list.map(([v, t]) => `<option value="${v}" ${String(OVERLAY.opt()[k]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  const range = (k, name, min, max) => `<label class="ov-row"><span class="ov-line"><span>${name}</span><b data-ov-val="${k}">${OVERLAY.opt()[k]} %</b></span><input type="range" data-ov="${k}" min="${min}" max="${max}" step="5" value="${OVERLAY.opt()[k]}"></label>`;
  const card = (title, html) => `<section class="ov-card"><h2>${title}</h2>${html}</section>`;

  function keyCard() {
    const st = S().V.st;
    if (!st) return '';
    if (!st.supported || !st.okey) return `<div class="empty"><strong>${st.supported || st.old ? L('Companion neu starten', 'Restart the companion') : L('Nur unter Windows', 'Windows only')}</strong>${st.supported || st.old ? L('Das Overlay ist erst nach einem Neustart da.', 'The overlay is available after a restart.') : L('Das Overlay braucht Windows.', 'The overlay needs Windows.')}</div>`;
    return `<div class="sv-set ov-key"><label class="toggle"><input type="checkbox" data-sv="overlay" ${st.overlay ? 'checked' : ''}><span class="knob"></span>${L('Preise im Spiel zeigen', 'Show prices in the game')}</label>
      <span class="sv-key">${L('Taste', 'Key')} ${S().keyHtml('okey')}</span>
      <span class="muted">${st.overlay ? L('Drück die Taste im Spiel, wenn Stash, Inventar, Ritual oder eine Remnant-Liste offen ist.', 'Press the key in the game while your stash, inventory, a Ritual or a Remnant list is open.') : L('Ausgeschaltet', 'Switched off')}</span></div>
      ${st.overlay && st.oerror === 'key' ? S().taken('okey') : ''}`;
  }
  const parts = () => `<div class="seg ov-parts" role="group">${[['prices', 'Preise', 'Prices'], ['guide', 'Kampagnen-Guide', 'Campaign guide']].map(([id, de, en]) => `<button class="${part === id ? 'on' : ''}" aria-pressed="${part === id}" data-action="ov-part" data-id="${id}">${L(de, en)}</button>`).join('')}</div>`;
  const scenes = () => `<div class="seg" role="group">${[['list', 'Remnant', 'Remnant'], ['tab', 'Stash', 'Stash']].map(([id, de, en]) => `<button class="${scene === id ? 'on' : ''}" aria-pressed="${scene === id}" data-action="ov-scene" data-id="${id}">${L(de, en)}</button>`).join('')}</div>`;

  function draw() {
    if (!el) return;
    if (part === 'guide') { GUIDE_OV.page(el, parts()); return; }
    GUIDE_OV.leave();
    if (document.activeElement?.type === 'range' && el.contains(document.activeElement) && $('.ov-key', el)) { $('[data-ov-key]', el).innerHTML = keyCard(); return; }   // beim Schieben nichts austauschen
    const o = OVERLAY.opt(), changed = !!D.settings.overlay;
    el.innerHTML = `<div class="ov-page">${pageHead('Overlay', L('Zeigt Preise direkt im Spiel, wenn du die Taste drückst. Hier stellst du ein, was und wie.', 'Shows prices right in the game when you press the key. Set up here what is shown and how.'))}
      ${parts()}
      <div data-ov-key>${keyCard()}</div>
      <div class="ov-grid"><div class="ov-cols">
        ${card(L('Was wird gezeigt?', 'What is shown?'), `
          ${sw('list', 'Remnant-Belohnungen', 'Remnant rewards', L('nur mit englischem Spiel', 'English game only'))}
          ${sw('stash', 'Items im Stash', 'Items in the stash')}
          ${sw('bag', 'Items im Inventar', 'Items in the inventory')}
          ${sw('ritual', 'Angebote beim Ritual', 'Ritual offers')}
          ${sw('sum', 'Summe von Tab und Inventar', 'Total of tab and inventory', L('steht oben links im Bild', 'in the top left corner'))}
          ${pick('panel', L('Liste nach Preis', 'List by price'), [['key', L('mit Taste oder Klick öffnen', 'open with key or click')], ['open', L('gleich offen', 'open right away')], ['off', L('nie', 'never')]])}
          ${pick('min', L('Billiges ausblenden', 'Hide cheap items'), [[0, L('alles zeigen', 'show everything')], ...[1, 5, 10, 50, 100].map((n) => [n, L(`unter ${n} Exalted`, `below ${n} Exalted`)]), ['div', L('unter 1 Divine', 'below 1 Divine')]])}
          <p class="muted small">${L('Gilt für Stash, Inventar und Ritual. Bei Remnants siehst du immer alle Preise zum Vergleichen.', 'Applies to stash, inventory and Ritual. Remnants always show every price so you can compare.')}</p>`)}
        ${card(L('Aussehen', 'Look'), `
          ${range('size', L('Größe', 'Size'), 70, 160)}
          ${range('back', L('Hintergrund', 'Background'), 0, 100)}
          ${pick('unit', L('Preise in', 'Prices in'), [['auto', L('automatisch', 'automatic')], ['exalted', 'Exalted'], ['divine', 'Divine']])}
          ${pick('stay', L('Ausblenden', 'Hide'), [[5, L('nach 5 Sekunden', 'after 5 seconds')], [10, L('nach 10 Sekunden', 'after 10 seconds')], [20, L('nach 20 Sekunden', 'after 20 seconds')], [60, L('erst beim Klicken', 'only when I click')]])}
          ${sw('best', 'Das Wertvollste grün markieren', 'Mark the most valuable one in green')}
          ${sw('each', 'Stückpreis dazuschreiben', 'Add the price for one', L('nur bei Remnants', 'Remnants only'))}`)}
        </div>
        <section class="ov-card ov-show"><div class="ov-line"><h2>${L('Vorschau', 'Preview')}</h2>${scenes()}</div>
          <canvas id="ov-canvas" width="1000" height="${HEIGHT[scene]}" role="img" aria-label="${L('So sehen die Preise im Spiel aus', 'This is how the prices look in the game')}"></canvas>
          <p class="muted small" data-ov-note></p>
          <button class="btn btn-sm" data-action="ov-reset" ${changed ? '' : 'disabled'}>${L('Auf Standard zurücksetzen', 'Reset to default')}</button></section></div>
      <details class="sv-how"><summary>${L('Gut zu wissen', 'Good to know')}</summary><ul>
        <li>${L('Neben dem Stash steht der Knopf „Liste nach Preis“. Drück die Taste ein zweites Mal oder klick darauf, dann siehst du alles nach Wert sortiert: diesen Tab, das Inventar und alle Tabs, die du schon in die App eingelesen hast. Blättern geht mit dem Mausrad, verschieben am Griff oben rechts, ein weiterer Tastendruck schließt alles.', 'Next to the stash there is a “List by price” button. Press the key a second time or click it to see everything sorted by value: this tab, your inventory and all tabs you have already read into the app. Scroll with the mouse wheel, move it by the grip at the top right, another key press closes everything.')}</li>
        <li>${L('Ein Klick, das Mausrad, Esc oder Laufen blendet die Preise aus, spätestens nach einer Minute gehen sie von selbst weg. Danach drückst du die Taste neu.', 'A click, the mouse wheel, Esc or walking hides the prices, after a minute they go away by themselves. Then press the key again.')}</li>
        <li>${L('Das Spiel muss auf „Fenster-Vollbild“ stehen und der Companion offen sein. Klicks gehen durch die Preise hindurch ins Spiel.', 'The game has to run in “Windowed Fullscreen” and the companion has to be open. Clicks go through the prices into the game.')}</li>
        <li>${L('Jeder Tastendruck macht genau ein Bild vom Spielfenster, gespeichert wird es nicht. Ans Spiel wird nichts geschickt. GGG erlaubt das Lesen einmal pro Tastendruck, prüft oder genehmigt aber keine einzelnen Programme.', 'Each key press takes exactly one picture of the game window, it is not saved. Nothing is sent to the game. GGG allows reading once per key press, but does not check or approve individual tools.')}</li>
        <li>${L('Preise gibt es für alles mit Listenpreis bei poe.ninja. Ausrüstung, Uniques, Waystones und Tablets haben keinen.', 'There are prices for everything with a list price on poe.ninja. Gear, uniques, waystones and tablets have none.')}</li></ul></details></div>`;
    preview();
  }

  /* ---------------------------------------------------------- Vorschau */
  async function art(name) {
    if (!imgs.has(name)) imgs.set(name, (async () => { const a = S().V.art?.[name]; if (!a) return null; const r = await fetch(`item-art/${a}.webp`); return r.ok ? createImageBitmap(await r.blob()) : null; })().catch(() => null));
    return imgs.get(name);
  }
  const H = 1440;   // gezeichnet wie auf einem Bildschirm mit 1440 Zeilen
  async function preview() {
    const my = ++turn, c = $('#ov-canvas', el), out = $('[data-ov-note]', el), V = S().V;
    if (!V.prices || !V.art) {
      out.textContent = failed ? L('Die Preise sind gerade nicht erreichbar.', 'The prices are not available right now.') : L('Preise werden geladen …', 'Loading prices …');
      if (!loading && !failed) { loading = true; S().ready().catch(() => { failed = true; }).finally(() => { loading = false; if (el) preview(); }); }
      return;
    }
    await OVERLAY.loadCoins(V.art);
    const has = ([n]) => V.prices.has(n), put = (list, x, y, cols, s) => list.filter(has).map(([n, q], i) => ({ n, c: q, x: x + (i % cols) * s, y: y + Math.floor(i / cols) * s, w: s, h: s }));
    const o = OVERLAY.opt(), cell = 0.0486, off = scene === 'list' ? !o.list : !o.stash && !o.bag;
    const rows = LIST.filter(has).map(([name, stack], i) => ({ x: 0.36, y: 0.052 + i * 0.056, is: { name, stack } }));
    rows.push({ x: 0.36, y: 0.052 + rows.length * 0.056, is: { name: 'Random Currency', stack: 1 } });
    const tab = { league: V.league, items: put(TAB, 0.03, 0.09, 6, cell * 1.25) }, bag = { league: V.league, items: put(BAG, 0.46, 0.09, 3, cell * 1.25) };
    const pics = new Map(await Promise.all([...new Set([...LIST, ...TAB].map((x) => x[0]))].map(async (n) => [n, await art(n)])));
    if (my !== turn || !el || !c.isConnected) return;
    const g = c.getContext('2d'), icon = (n, x, y, s) => { const p = pics.get(n); if (!p) return; const k = s / Math.max(p.width, p.height); g.drawImage(p, x + (s - p.width * k) / 2, y + (s - p.height * k) / 2, p.width * k, p.height * k); };
    const bg = g.createLinearGradient(0, 0, c.width, c.height);
    bg.addColorStop(0, '#3a3128'); bg.addColorStop(0.5, '#57493a'); bg.addColorStop(1, '#2a241f');
    g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
    if (scene === 'list') {
      g.textBaseline = 'middle'; g.font = '600 25px Georgia, serif';
      for (const r of rows) {
        const y = r.y * H;
        g.fillStyle = 'rgba(16, 13, 11, .86)'; g.fillRect(26, y - 33, r.x * H - 26, 66);
        g.strokeStyle = 'rgba(190, 160, 105, .35)'; g.strokeRect(26.5, y - 32.5, r.x * H - 27, 65);
        icon(r.is.name, 36, y - 26, 52);
        g.fillStyle = '#d8c9a6'; g.fillText(`${r.is.stack}x ${r.is.name}`, 104, y + 1);
      }
    } else {
      g.font = '600 17px "Segoe UI", sans-serif'; g.textBaseline = 'top';
      for (const [t, cols, lines] of [[tab, 6, 2], [bag, 3, 2]]) {
        const s = cell * 1.25 * H, x0 = (t === tab ? 0.03 : 0.46) * H, y0 = 0.09 * H;
        g.fillStyle = 'rgba(12, 13, 24, .92)'; g.fillRect(x0, y0, cols * s, lines * s);
        g.strokeStyle = 'rgba(150, 130, 95, .4)';
        for (let i = 0; i < cols * lines; i++) g.strokeRect(x0 + (i % cols) * s + 0.5, y0 + Math.floor(i / cols) * s + 0.5, s, s);
        for (const i of t.items) { icon(i.n, i.x * H + 9, i.y * H + 9, s - 18); g.fillStyle = '#f4efe2'; if (i.c > 1) g.fillText(i.c, i.x * H + 6, i.y * H + 4); }
      }
    }
    if (!off) {
      const tags = scene === 'list' ? S().listTags(rows) : S().itemTags(tab, bag, false);
      const p = tags.length && OVERLAY.render({ w: c.width, h: H }, tags);
      if (p) g.drawImage(p.canvas, p.x, p.y);
    }
    out.textContent = off ? L('Das ist ausgeschaltet. Im Spiel erscheint hier nichts.', 'This is switched off. Nothing appears here in the game.') : L('Echte Preise, ausgedachte Mengen. Gezeichnet wie bei 2560 × 1440, im Spiel passt sich die Größe deiner Auflösung an.', 'Real prices, made-up amounts. Drawn as on 2560 × 1440, in the game the size follows your resolution.');
  }

  /* ---------------------------------------------------------- Bedienung */
  const value = (t) => (t.type === 'checkbox' ? t.checked : t.type === 'range' ? Number(t.value) : t.value === '' || Number.isNaN(Number(t.value)) ? t.value : Number(t.value));
  const after = () => { const b = $('[data-action="ov-reset"]', el); if (b) b.disabled = !D.settings.overlay; preview(); };
  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (!el || part !== 'prices' || t.type !== 'range' || !t.dataset.ov) return;
    save(t.dataset.ov, value(t), true); $(`[data-ov-val="${t.dataset.ov}"]`, el).textContent = `${t.value} %`; after();
  });
  document.addEventListener('change', (ev) => {
    const t = ev.target;
    if (!el || !t.dataset?.ov) return;
    save(t.dataset.ov, value(t));
    if (t.dataset.ov === 'list') { scene = 'list'; seg(); } else if (['stash', 'bag', 'sum', 'min'].includes(t.dataset.ov)) { scene = 'tab'; seg(); }   // die Vorschau zeigt, was man gerade ändert
    after();
  });
  function seg() { $('.ov-show .seg', el).outerHTML = scenes(); $('#ov-canvas', el).height = HEIGHT[scene]; }
  Object.assign(ACTIONS, {
    'ov-part': (a) => { part = a.dataset.id; S().V.record = ''; draw(); navPush(); },
    'go-open': () => { part = 'guide'; setView({ type: 'overlay' }); },
    'ov-scene': (a) => { scene = a.dataset.id; seg(); preview(); },
    'ov-reset': () => { undoable(L('Overlay zurückgesetzt', 'Overlay reset'), () => { delete D.settings.overlay; }); draw(); },
  });

  PAGES.overlay = {
    mount(e) { el = e; failed = false; if (!S().V.st || S().V.st.old) S().start(); draw(); },
    update() { if (!(el.contains(document.activeElement) && document.activeElement.tagName === 'SELECT')) draw(); },
    unmount() { el = null; S().V.record = ''; GUIDE_OV.leave(); },
    redraw: draw,
    navGet: () => part, navRoot: () => 'prices', navSet: (p) => { part = p === 'guide' ? p : 'prices'; draw(); },
  };
})();
