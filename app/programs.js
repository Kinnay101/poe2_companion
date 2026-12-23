/* PoE2 Companion – Programme: alles, was man neben dem Spiel braucht, mit einem Knopf starten (programs.py, nur PC).
   Die Liste gilt nur für diesen PC und geht nicht übers Konto. „Alle starten“ lässt weg, was schon läuft. */
(() => {
  if (window.STATIC) return;
  const KEY = 'poe2c.programs';   // zuletzt gesehene Liste: das Feld steht beim Öffnen sofort in richtiger Größe da
  const P = { supported: true, list: [], ...(() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })(), busy: false };
  const LIKELY = /\bpoe|path of (exile|building)|exile|mobalytics|awakened|ancients|filterblade|chaos recipe|sidekick|swarm|icue|g hub|synapse/i;

  const img = (p, cls = '') => (p.icon ? `<img class="${cls}" src="program-icon/${esc(p.id)}" alt="">` : icon('external'));
  const call = async (url, body) => {
    const r = await fetch(url, body ? { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(explain(j.error || r.status)), { status: r.status });
    return j;
  };
  const explain = (e) => (/full path/.test(e) ? L('Bitte den ganzen Pfad zu einer .exe-, .lnk- oder .url-Datei eingeben.', e)
    : /not found/i.test(e) ? L('Datei nicht gefunden.', 'File not found.')
    : /at most/i.test(e) ? L('So viele Programme gehen nicht auf einmal.', 'That is too many programs at once.') : String(e));

  /* ---------------------------------------------------------- Feld auf der Übersicht */
  function widget() {
    if (!P.supported) return '';
    const head = `<div class="widget-head">${icon('play')}${L('Programme', 'Programs')}
      ${P.list.length ? `<button class="icon-btn" data-action="prog-edit" title="${L('Programme auswählen', 'Choose programs')}" aria-label="${L('Programme auswählen', 'Choose programs')}">${icon('edit')}</button>` : ''}</div>`;
    if (!P.list.length) return `<div class="widget pg-widget" data-programs>${head}
      <small>${L('Starte alles, was du neben dem Spiel brauchst, mit einem Klick.', 'Start everything you need next to the game with one click.')}</small>
      <button class="btn btn-sm" data-action="prog-edit">${icon('plus')}${L('Programme auswählen', 'Choose programs')}</button></div>`;
    return `<div class="widget pg-widget" data-programs>${head}
      <div class="pg-icons">${P.list.map((p) => {
        const t = `${p.name}${p.missing ? ` – ${L('nicht mehr gefunden', 'no longer found')}` : p.running ? ` – ${L('läuft', 'running')}` : ''}`;
        return `<button class="pg-icon ${p.running ? 'on' : ''} ${p.missing ? 'gone' : ''}" data-action="prog-start" data-id="${esc(p.id)}" title="${esc(t)}" aria-label="${esc(t)}">${img(p)}</button>`;
      }).join('')}</div>
      <button class="btn btn-sm btn-primary" data-action="prog-start" ${P.busy ? 'disabled' : ''}>${icon('play')}${P.busy ? L('Startet …', 'Starting …') : L('Alle starten', 'Start all')}</button></div>`;
  }
  const redraw = () => { const el = $('[data-programs]'); if (el) el.outerHTML = widget(); };
  function take(j) {
    P.supported = j.supported; P.list = j.list || [];
    localStorage.setItem(KEY, JSON.stringify({ supported: P.supported, list: P.list.map((p) => ({ ...p, running: null })) }));
    redraw();
  }
  let last = 0;
  async function load() {
    last = Date.now();
    try { take(await call('api/programs')); } catch (e) { if (e.status === 404) { P.supported = false; redraw(); } }   // Server noch ohne programs.py (vor dem Neustart): Feld ausblenden
  }
  HOME_WIDGETS.push(() => { if (Date.now() - last > 5000) load(); return widget(); });
  window.addEventListener('focus', () => { if ($('[data-programs]')) load(); });

  async function start(id) {
    if (P.busy) return;
    P.busy = !id; redraw();
    try {
      const r = await call('api/programs/start', { id: id || '' }), names = (l) => l.join(', ');
      toast([r.started.length && `${L('Gestartet', 'Started')}: ${names(r.started)}`,
        r.running.length && (r.started.length || r.failed.length ? `${L('Läuft schon', 'Already running')}: ${names(r.running)}` : L('Alles läuft schon.', 'Everything is already running.')),
        r.failed.length && `${L('Nicht gestartet', 'Not started')}: ${names(r.failed)}`].filter(Boolean).join(' · '));
    } catch (e) { toast(L(`Starten fehlgeschlagen: ${e.message}`, `Could not start: ${e.message}`)); }
    P.busy = false; redraw();
    for (const ms of [2500, 8000]) setTimeout(load, ms);   // bis die Programme da sind
  }

  /* ---------------------------------------------------------- Auswahl */
  async function edit() {
    const chosen = P.list.map((p) => ({ ...p })), before = JSON.stringify(chosen.map((p) => p.id));
    let all = null, error = '';
    const m = openModal(`${modalHead(L('Programme auswählen', 'Choose programs'))}
      <div class="modal-body">
        <p class="muted small">${L('„Alle starten“ öffnet sie in dieser Reihenfolge. Die Auswahl gilt nur für diesen PC.', '“Start all” opens them in this order. The selection is for this PC only.')}</p>
        <div class="pg-chosen"></div>
        <label class="search inline-search">${icon('search')}<input id="pg-find" placeholder="${L('Programm suchen …', 'Search programs …')}" autocomplete="off" spellcheck="false"></label>
        <div class="pg-list"></div>
        <details class="pg-own"><summary>${L('Nicht dabei? Pfad eingeben', 'Not listed? Enter the path')}</summary>
          <div class="pg-own-row field"><input id="pg-path" placeholder="C:\\…\\Program.exe" spellcheck="false" autocomplete="off"><button class="btn" type="button" data-pg="own">${L('Hinzufügen', 'Add')}</button></div></details>
      </div>
      <div class="modal-foot"><span class="spacer"></span><button class="btn" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
        <button class="btn btn-primary" data-pg="save">${L('Speichern', 'Save')}</button></div>`,
    { dirty: () => JSON.stringify(chosen.map((p) => p.id || p.path)) !== before });
    m.classList.add('pg-modal');
    const draw = () => {
      $('.pg-chosen', m).innerHTML = chosen.map((p, i) => `<span class="pg-pick">${img(p)}<span>${esc(p.name)}</span>
        <button type="button" data-pg="drop" data-i="${i}" title="${L('Entfernen', 'Remove')}" aria-label="${esc(p.name)}: ${L('Entfernen', 'Remove')}">${icon('x')}</button></span>`).join('')
        || `<span class="muted small">${L('Noch nichts ausgewählt.', 'Nothing selected yet.')}</span>`;
      const q = $('#pg-find', m).value.trim().toLowerCase(), box = $('.pg-list', m), top = box.scrollTop;
      if (!all) { box.innerHTML = error ? `<p class="muted small">${esc(error)}</p>` : `<div class="loading-box"><span class="spinner"></span>${L('Suche Programme …', 'Looking for programs …')}</div>`; return; }
      const hit = all.filter((p) => !q || `${p.name} ${p.folder}`.toLowerCase().includes(q));
      const twice = (p) => all.filter((o) => o.name === p.name).length > 1;
      const row = (p) => { const on = chosen.some((c) => c.id === p.id); return `<button type="button" class="pg-row ${on ? 'on' : ''}" data-pg="pick" data-id="${esc(p.id)}" aria-pressed="${on}">${img(p)}<span>${esc(p.name)}${twice(p) ? ` <small>${esc(p.folder)}</small>` : ''}</span>${on ? icon('check') : ''}</button>`; };
      const likely = q ? [] : hit.filter((p) => LIKELY.test(p.name)), rest = hit.filter((p) => !likely.includes(p));
      box.innerHTML = (likely.length ? `<h3>${L('Passt zu PoE2', 'Useful for PoE2')}</h3>${likely.map(row).join('')}<h3>${L('Alle Programme', 'All programs')}</h3>` : '') + rest.map(row).join('')
        || `<p class="muted small">${L('Nichts gefunden. Unten kannst du den Pfad selbst eingeben.', 'Nothing found. You can enter the path yourself below.')}</p>`;
      box.scrollTop = top;
    };
    $('#pg-find', m).oninput = draw;
    $('#pg-path', m).onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); $('[data-pg="own"]', m).click(); } };
    m.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-pg]');
      if (!b) return;
      if (b.dataset.pg === 'drop') { chosen.splice(+b.dataset.i, 1); draw(); }
      if (b.dataset.pg === 'pick') {
        const i = chosen.findIndex((c) => c.id === b.dataset.id);
        if (i >= 0) chosen.splice(i, 1); else chosen.push({ ...all.find((p) => p.id === b.dataset.id) });
        draw();
      }
      if (b.dataset.pg === 'own') {
        const path = $('#pg-path', m).value.trim().replace(/^"|"$/g, '');
        if (!/^[a-z]:\\.+\.(exe|lnk|url)$/i.test(path)) { toast(explain('full path')); return; }
        if (!chosen.some((c) => c.path === path)) chosen.push({ path, name: path.split('\\').pop().replace(/\.\w+$/, '') });
        $('#pg-path', m).value = ''; draw();
      }
      if (b.dataset.pg === 'save') {
        b.disabled = true;
        try { take(await call('api/programs', { list: chosen.map((p) => (p.id ? { id: p.id } : { path: p.path })) })); closeModal(); }
        catch (e) { b.disabled = false; toast(L(`Nicht gespeichert: ${e.message}`, `Not saved: ${e.message}`)); }
      }
    });
    draw(); autoFocus($('#pg-find', m));
    try { all = (await call('api/programs/available')).list; } catch (e) { error = L(`Programme konnten nicht gelesen werden: ${e.message}`, `Could not read the programs: ${e.message}`); }
    if (m.isConnected) draw();
  }

  ACTIONS['prog-start'] = (a) => start(a.dataset.id);
  ACTIONS['prog-edit'] = () => edit();
})();
