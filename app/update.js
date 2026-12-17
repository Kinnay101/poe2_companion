/* PoE2 Companion – Updates: neue Version von GitHub (Git-Tag) installieren.
   Server: GET /api/update[?refresh=1] → {current, latest, available, notes, page, dev, enabled, error?}
           POST /api/update/install → ersetzt die Programmdateien und startet den Server neu.
   Gibt es eine neue Version: beim Öffnen der App ein kleines Fenster (einmal pro Fenster, X = alte Version weiter benutzen),
   danach leuchtet oben rechts ein Knopf „Update“; Abschnitt „Updates“ in den Einstellungen.
   Web-Version: static.js merkt an static/version.json, dass es eine neue gibt (WEB_UPDATE) → Knopf lädt neu. */
(() => {
  let UP = null, busy = false;
  const num = (t) => String(t || '').replace(/^v/, '');   // „v1.0.1“ → „1.0.1“

  async function load(refresh) {
    try {
      const res = await fetch(`api/update${refresh ? '?refresh=1' : ''}`);
      UP = await res.json();
      if (UP?.current && window.APP_VERSION !== num(UP.current)) { window.APP_VERSION = num(UP.current); if (typeof D !== 'undefined' && D) renderSidebar?.(); }
    } catch { /* Server weg – egal */ }
    return UP;
  }

  function statusText() {
    if (!UP) return L('Wird geprüft …', 'Checking …');
    if (UP.dev) return L('Entwickler-Kopie – aktualisiert sich nicht selbst.', 'Developer copy – does not update itself.');
    if (!UP.enabled) return L('Keine Update-Quelle eingestellt.', 'No update source set.');
    if (UP.available) return L(`Neue Version ${num(UP.latest)} verfügbar.`, `New version ${num(UP.latest)} available.`);
    if (UP.error && !UP.latest) return L('GitHub gerade nicht erreichbar.', 'GitHub is not reachable right now.');
    return L('Du hast die neueste Version.', 'You have the latest version.');
  }

  function sectionHtml() {
    const ver = UP?.current ? `v${esc(num(UP.current))}` : '';
    return `<div class="field" id="up-sec"><span>${L('Updates', 'Updates')}</span>
      <div class="up-row"><b>${ver}</b> <small>${esc(statusText())}</small></div>
      ${UP?.available && UP.notes ? `<div class="up-notes">${esc(UP.notes)}</div>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">
        ${UP?.available ? `<button class="btn btn-primary btn-sm" data-action="update-install">${icon('download')}${L(`Update auf ${esc(num(UP.latest))} installieren`, `Install update ${esc(num(UP.latest))}`)}</button>` : ''}
        ${UP?.enabled ? `<button class="btn btn-sm" data-action="update-check">${L('Jetzt prüfen', 'Check now')}</button>` : ''}
        <button class="btn btn-sm" data-action="update-notes">Patch notes</button>
      </div>
      <small>${L('Ein Update ersetzt nur die Programmdateien. Deine Einträge, Builds und Bilder (Ordner <code>data</code>) bleiben unverändert.',
        'An update only replaces the program files. Your entries, builds and images (<code>data</code> folder) stay untouched.')}</small></div>`;
  }

  const refreshSection = () => { const el = $('#up-sec'); if (el) el.outerHTML = sectionHtml(); };

  function openDialog() {
    if (!UP?.available) return;
    const m = openModal(`${modalHead(L('Update verfügbar', 'Update available'))}
      <div class="modal-body">
        <p class="up-lead">${L(`Version <b>${esc(num(UP.latest))}</b> ist da – du hast ${esc(num(UP.current))}.`, `Version <b>${esc(num(UP.latest))}</b> is available – you have ${esc(num(UP.current))}.`)}</p>
        ${UP.notes ? `<div class="up-notes">${esc(UP.notes)}</div>` : ''}
        <button class="up-all" data-action="update-notes">${L('Alle Patch notes ansehen', 'View all patch notes')}</button>
        <small class="muted">${L('Nur die Programmdateien werden ersetzt – deine Einträge, Builds und Bilder bleiben. Der Companion startet danach kurz neu.',
          'Only the program files are replaced – your entries, builds and images stay. The companion restarts briefly afterwards.')}</small>
      </div>
      <div class="modal-foot"><span class="spacer"></span>
        <button class="btn btn-primary" data-action="update-install">${icon('download')}${L('Update installieren', 'Update now')}</button></div>`, { small: true });
    return m;
  }

  async function install() {
    if (busy || !UP?.available) return;
    busy = true;
    const btn = $('#modal-root [data-action="update-install"]');
    if (btn) { btn.disabled = true; btn.textContent = L('Wird installiert …', 'Installing …'); }
    else toast(L('Update wird geladen …', 'Downloading update …'));
    try {
      const res = await fetch('api/update/install', { method: 'POST' });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || res.status);
    } catch (e) {
      busy = false;
      if (btn) { btn.disabled = false; btn.innerHTML = `${icon('download')}${L('Nochmal versuchen', 'Try again')}`; }
      toast(L(`Update fehlgeschlagen: ${e.message}`, `Update failed: ${e.message}`));
      return;
    }
    if (btn) btn.textContent = L('Neustart …', 'Restarting …');
    toast(L('Update installiert – Neustart …', 'Update installed – restarting …'));
    // warten, bis der neue Server antwortet, dann neu laden
    await new Promise((r) => setTimeout(r, 1500));
    for (let i = 0; i < 40; i++) {
      try { if ((await fetch('api/ping')).ok) break; } catch { /* noch nicht da */ }
      await new Promise((r) => setTimeout(r, 500));
    }
    location.reload();
  }

  ACTIONS['update-install'] = () => install();
  ACTIONS['update-open'] = () => { if (window.WEB_UPDATE) location.reload(); else openDialog(); };
  ACTIONS['update-notes'] = () => { closeModal(); setView({ type: 'changelog' }); };
  ACTIONS['update-check'] = async () => { await load(true); refreshSection(); render(); toast(statusText()); };

  SETTINGS_SECTIONS.push({ tab: 'about', pc: true, html: () => sectionHtml(), save: () => {} });

  TOPBAR.push(() => {
    if (!UP?.available && !window.WEB_UPDATE) return '';
    const t = window.WEB_UPDATE ? L('Neue Version laden', 'Load the new version') : L(`Update auf Version ${esc(num(UP.latest))}`, `Update to version ${esc(num(UP.latest))}`);
    return `<button class="top-btn update" data-action="update-open" title="${t}" aria-label="${t}">${icon('download')}<span>Update</span></button>`;
  });

  // Beim Öffnen: einmal pro Fenster (sessionStorage übersteht F5) das Update-Fenster zeigen.
  // Erst wenn die Daten geladen sind (Sprache) und kein anderes Fenster offen ist.
  // Läuft die App länger, stündlich nachsehen – dann erscheint der Knopf oben rechts (das Fenster nur beim Öffnen)
  setInterval(async () => {
    const was = UP?.available;
    const u = await load(false);
    if (u?.available && !was && D) render();
  }, 60 * 60 * 1000);

  load(false).then(async (u) => {
    if (!u?.available) return;
    for (let i = 0; i < 50 && !D; i++) await new Promise((r) => setTimeout(r, 200));
    if (!D) return;
    render();
    const key = 'poe2c.updateAsked';
    if (sessionStorage.getItem(key) === u.latest || $('#modal-root').children.length) return;
    sessionStorage.setItem(key, u.latest);
    openDialog();
  });
})();
