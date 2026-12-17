'use strict';
/* Datencheck (Einstellungen): Stand jeder Datenquelle und was die App noch nicht kennt –
   gedacht für große Patches (z. B. 1.0), damit man sofort sieht, was nachzubauen ist.
   Server: /api/datacheck. Hier zusätzlich: Item-Klassen gegen Crafting-Liste und Ausrüstungs-Slots. */
(() => {
  // Stand 0.5.5 (in 1.0 unverändert): Atlas-Bereiche, die die App kennt. Ein neuer Bereich = meist eine neue Liga-Mechanik.
  const KNOWN_SUBTREES = ['Abyss', 'Breach', 'Delirium', 'Expedition', 'Incursion', 'Ritual'];
  // Stand 1.0: Grundtypen ohne Mod-Seite bei poe2db (Klasse|Attribut; leeres Attribut = Sonder-Basen wie „Golden Plate“)
  const KNOWN_GAPS = ['Helmet|str_dex_int', 'Gloves|str_dex_int', 'Boots|str_dex_int'];
  const knownGap = (b) => !b[5] || KNOWN_GAPS.includes(`${b[1]}|${b[5]}`);
  const DAY = 86400;
  let last = null;   // letztes Ergebnis (HTML), bleibt beim erneuten Öffnen der Einstellungen stehen

  const when = (sec) => {
    if (!sec) return L('unbekannt', 'unknown');
    const d = Date.now() / 1000 - sec;
    if (d < 3600) return L('gerade eben', 'just now');
    if (d < DAY) return L(`vor ${Math.round(d / 3600)} Std.`, `${Math.round(d / 3600)} h ago`);
    return new Date(sec * 1000).toLocaleDateString(LOCALE(), { day: '2-digit', month: '2-digit', year: 'numeric' });
  };
  const ver = (v) => String(v || '').split('.').slice(0, 3).join('.');

  async function run() {
    const [r] = await Promise.all([fetch('api/datacheck').then((x) => x.json()), loadItems()]);
    const src = [], todo = [], info = [];
    const row = (state, name, text) => src.push({ state, name, text });
    const old = (sec, days) => !sec || Date.now() / 1000 - sec > days * DAY;
    const game = r.items?.game || r.atlas?.game;

    // Quellen
    if (!r.tree) row('bad', L('Skill Tree (GGG)', 'Skill tree (GGG)'), L('noch nicht geladen', 'not loaded yet'));
    else {
      const behind = game && r.tree.label && ver(game) !== ver(r.tree.label) && !ver(game).startsWith(ver(r.tree.label));
      row(behind || old(r.tree.checked, 1) ? 'warn' : 'ok', L('Skill Tree (GGG)', 'Skill tree (GGG)'),
        `${esc(r.tree.label || '?')} · ${L('Export vom', 'export from')} ${esc(r.tree.date || '?')} · ${L('geprüft', 'checked')} ${when(r.tree.checked)}`);
      if (behind) todo.push(L(`GGG hat den Skill-Tree-Export noch nicht aktualisiert (Export ${esc(r.tree.label)}, Spiel ${esc(game)}). Die App lädt ihn automatisch, sobald er da ist.`,
        `GGG has not updated the skill tree export yet (export ${esc(r.tree.label)}, game ${esc(game)}). The app loads it automatically once it is out.`));
    }
    if (!r.items) row('bad', L('Items (RePoE)', 'Items (RePoE)'), L('noch nicht geladen', 'not loaded yet'));
    else row(old(r.items.checked, 2) ? 'warn' : 'ok', L('Items (RePoE)', 'Items (RePoE)'),
      `${L('Spiel', 'game')} ${esc(r.items.game || '?')} · ${fmtNum(r.items.bases)} ${L('Grundtypen', 'bases')}, ${fmtNum(r.items.uniques)} Uniques, ${fmtNum(r.items.gems)} Gems · ${when(r.items.checked)}`);
    if (!r.atlas) row('warn', L('Atlas (RePoE + poe2db)', 'Atlas (RePoE + poe2db)'), L('noch nicht geladen (Atlas-Seite einmal öffnen)', 'not loaded yet (open the Atlas page once)'));
    else {
      row(old(r.atlas.checked, 2) || !r.atlas.options ? 'warn' : 'ok', L('Atlas (RePoE + poe2db)', 'Atlas (RePoE + poe2db)'),
        `${L('Spiel', 'game')} ${esc(r.atlas.game || '?')} · ${r.atlas.subtrees.length} ${L('Bereiche', 'areas')}, ${r.atlas.options} ${L('Auswahl-Knoten', 'choice nodes')}, ${r.atlas.masters} ${L('Meister-Knoten', 'master nodes')} · ${when(r.atlas.checked)}`);
      const fresh = r.atlas.subtrees.filter((s) => !KNOWN_SUBTREES.includes(s));
      if (fresh.length) todo.push(L(`Neuer Atlas-Bereich: <b>${fresh.map(esc).join(', ')}</b> – vermutlich eine neue Liga-Mechanik. Der Baum zeigt ihn schon an; Spielprotokoll, Preise usw. kennen sie noch nicht.`,
        `New atlas area: <b>${fresh.map(esc).join(', ')}</b> – probably a new league mechanic. The tree already shows it; game log, prices etc. don't know it yet.`));
      if (!r.atlas.options) todo.push(L('Atlas: keine Optionen der Auswahl-Knoten von poe2db (Planer-Daten geändert?).', 'Atlas: no choice-node options from poe2db (planner data changed?).'));
    }
    const cr = r.craft || {};
    if (cr.error || !cr.index) row('bad', L('Crafting-Mods (poe2db)', 'Crafting mods (poe2db)'), esc(cr.error || '?'));
    else {
      row(cr.index.error ? 'warn' : 'ok', L('Crafting-Mods (poe2db)', 'Crafting mods (poe2db)'),
        `${cr.index.count} ${L('Seiten bei poe2db', 'pages on poe2db')}, ${cr.cached} ${L('zwischengespeichert', 'cached')} · ${L('Liste', 'list')} ${when(cr.index.checked)}`);
      if (cr.index.error) todo.push(esc(cr.index.error));
      if (cr.index.new.length) todo.push(L(`Neue Item-Klassen bei poe2db, die das Crafting noch nicht kennt: <b>${cr.index.new.map(esc).join(', ')}</b>`,
        `New item classes on poe2db that crafting doesn't know yet: <b>${cr.index.new.map(esc).join(', ')}</b>`));
      if (cr.index.gone.length) todo.push(L(`Diese Crafting-Seiten gibt es bei poe2db nicht mehr: <b>${cr.index.gone.map(esc).join(', ')}</b>`,
        `These crafting pages no longer exist on poe2db: <b>${cr.index.gone.map(esc).join(', ')}</b>`));
      if (cr.empty?.length) todo.push(L(`poe2db hat für diese Item-Klassen (noch) keine Mod-Daten – Crafting dafür geht erst, wenn sie da sind: <b>${cr.empty.map(esc).join(', ')}</b>`,
        `poe2db has no mod data for these item classes (yet) – crafting them works once it is there: <b>${cr.empty.map(esc).join(', ')}</b>`));
      const pools = Object.keys(cr.pools || {});
      const fresh = pools.filter((p) => !cr.used.includes(p) && !cr.known.includes(p));
      fresh.forEach((p) => todo.push(L(`Neuer Mod-Pool <b>${esc(p)}</b> bei poe2db (z. B. ${cr.pools[p].slice(0, 3).map(esc).join(', ')}) – eine neue Crafting-Mechanik?`,
        `New mod pool <b>${esc(p)}</b> on poe2db (e.g. ${cr.pools[p].slice(0, 3).map(esc).join(', ')}) – a new crafting mechanic?`)));
      const unused = pools.filter((p) => cr.known.includes(p));
      if (unused.length) info.push(L(`Mod-Pools, die das Crafting kennt, aber (noch) nicht benutzt: ${unused.map(esc).join(', ')}.`,
        `Mod pools crafting knows but does not use (yet): ${unused.map(esc).join(', ')}.`));
      if (cr.scanned < cr.cached || !cr.cached) info.push(L(`Mod-Pools geprüft auf ${cr.scanned} von ${cr.cached} geladenen Seiten – die übrigen werden beim nächsten Öffnen der Item-Klasse im Crafting aktualisiert.`,
        `Mod pools checked on ${cr.scanned} of ${cr.cached} loaded pages – the others update the next time you open that item class in crafting.`));
    }
    const mk = r.market || {};
    row(mk.fallback ? 'warn' : 'ok', L('Preise (poe.ninja)', 'Prices (poe.ninja)'), mk.fallback
      ? L(`Kategorien nicht lesbar – Ersatzliste (${mk.fallbackCount}) in Benutzung`, `Categories not readable – fallback list (${mk.fallbackCount}) in use`)
      : `${mk.count} ${L('Kategorien', 'categories')} · ${when(mk.at)}`);
    if (mk.count && mk.count !== mk.fallbackCount) info.push(L(`poe.ninja hat ${mk.count} Preis-Kategorien, die Ersatzliste ${mk.fallbackCount} – neue Kategorien erscheinen trotzdem automatisch.`,
      `poe.ninja has ${mk.count} price categories, the fallback list ${mk.fallbackCount} – new ones still show up automatically.`));
    const lg = r.log || {};
    row(lg.found ? 'ok' : 'off', L('Spielprotokoll (Client.txt)', 'Game log (Client.txt)'),
      lg.found ? esc(lg.path) : L('auf diesem Gerät nicht gefunden', 'not found on this device'));

    // Item-Klassen gegen Crafting-Liste und Ausrüstungs-Slots
    const bases = ITEMDB?.bases || [];
    const noCraft = {}, noSlot = {}, gaps = {};
    for (const b of bases) {
      if (window.CRAFT_COVERS && !window.CRAFT_COVERS(b)) ((knownGap(b) ? gaps : noCraft)[b[1]] ||= []).push(b[0]);
      if (b[1] !== 'Jewel' && !Object.values(SLOTS).some((s) => s.cls?.test(b[1]))) (noSlot[b[1]] ||= []).push(b[0]);
    }
    const list = (o) => Object.entries(o).map(([c, n]) => `<b>${esc(c)}</b> (${n.length}${n.length <= 3 ? `: ${n.map(esc).join(', ')}` : ''})`).join(', ');
    if (Object.keys(noCraft).length) todo.push(L(`Grundtypen ohne Crafting-Seite: ${list(noCraft)}`, `Bases without a crafting page: ${list(noCraft)}`));
    if (Object.keys(gaps).length) info.push(L(`Bekannt ohne Crafting-Seite (poe2db hat keine): ${list(gaps)}`, `Known without a crafting page (poe2db has none): ${list(gaps)}`));
    if (Object.keys(noSlot).length) todo.push(L(`Item-Klassen ohne Ausrüstungs-Slot (Builds): ${list(noSlot)}`, `Item classes without a gear slot (builds): ${list(noSlot)}`));
    if (!bases.length) todo.push(L('Item-Liste nicht geladen – Klassen nicht geprüft.', 'Item list not loaded – classes not checked.'));

    const dot = { ok: L('aktuell', 'up to date'), warn: L('prüfen', 'check'), bad: L('Fehler', 'error'), off: L('nicht vorhanden', 'not present') };
    return `<ul class="dc-src">${src.map((s) => `<li class="${s.state}" title="${dot[s.state]}"><b>${s.name}</b><small>${s.text}</small></li>`).join('')}</ul>
      ${todo.length ? `<div class="dc-head">${L('Noch nicht eingebaut / zu prüfen', 'Not built in yet / to check')}</div><ul class="dc-list">${todo.map((t) => `<li>${t}</li>`).join('')}</ul>`
        : `<p class="dc-ok">${L('Nichts Neues: die App kennt alle Klassen, Seiten und Mod-Pools der Quellen.', 'Nothing new: the app knows every class, page and mod pool of its sources.')}</p>`}
      ${info.length ? `<ul class="dc-info">${info.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}
      <small class="muted">${L('Geprüft', 'Checked')} ${new Date().toLocaleTimeString(LOCALE(), { hour: '2-digit', minute: '2-digit' })}</small>`;
  }

  ACTIONS['datacheck-run'] = async (a) => {
    const out = document.getElementById('dc-out');
    if (!out) return;
    a.disabled = true;
    out.innerHTML = `<p class="muted small">${L('Prüfe …', 'Checking …')}</p>`;
    try { last = await run(); } catch (e) { last = `<p class="dc-list">${L('Datencheck fehlgeschlagen', 'Data check failed')}: ${esc(e.message)}</p>`; }
    if (document.body.contains(out)) out.innerHTML = last;
    a.disabled = false;
  };

  SETTINGS_SECTIONS.push({
    tab: 'data', pc: true,
    html: () => `<div class="field"><span>${L('Datencheck', 'Data check')}</span>
      <div><button class="btn btn-sm" data-action="datacheck-run">${L('Datenquellen prüfen', 'Check data sources')}</button></div>
      <small>${L('Zeigt, wie aktuell Skill Tree, Items, Atlas, Crafting-Mods und Preise sind – und was nach einem Patch neu ist und in der App noch fehlt (neue Item-Klassen, Mod-Pools, Atlas-Bereiche).',
        'Shows how current the skill tree, items, atlas, crafting mods and prices are – and what is new after a patch and still missing in the app (new item classes, mod pools, atlas areas).')}</small>
      <div id="dc-out">${last || ''}</div></div>`,
    save: () => {},
  });
})();
