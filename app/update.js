/* PoE2 Companion – Updates: neue Version von GitHub (Git-Tag) installieren.
   Server: GET /api/update[?refresh=1] → {current, latest, available, notes, page, dev, enabled, error?}
           POST /api/update/install → ersetzt die Programmdateien und startet den Server neu.
   Hinweis auf der Übersicht, wenn es eine neue Version gibt; Abschnitt „Updates“ in den Einstellungen. */
(() => {
  let UP = null, busy = false;
  const num = (t) => String(t || '').replace(/^v/, '');   // „v1.0.1“ → „1.0.1“

  async function load(refresh) {
    try {
      const res = await fetch(`/api/update${refresh ? '?refresh=1' : ''}`);
      UP = await res.json();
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
      </div>
      <small>${L('Ein Update ersetzt nur die Programmdateien. Deine Einträge, Builds und Bilder (Ordner <code>data</code>) bleiben unverändert.',
        'An update only replaces the program files. Your entries, builds and images (<code>data</code> folder) stay untouched.')}</small></div>`;
  }

  const refreshSection = () => { const el = $('#up-sec'); if (el) el.outerHTML = sectionHtml(); };

  async function install() {
    if (busy || !UP?.available) return;
    if (!confirm(L(`Update auf ${num(UP.latest)} installieren? Der Companion startet danach kurz neu.`, `Install update ${num(UP.latest)}? The companion will restart briefly.`))) return;
    busy = true;
    toast(L('Update wird geladen …', 'Downloading update …'));
    try {
      const res = await fetch('/api/update/install', { method: 'POST' });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || res.status);
    } catch (e) {
      busy = false;
      toast(L(`Update fehlgeschlagen: ${e.message}`, `Update failed: ${e.message}`));
      return;
    }
    toast(L('Update installiert – Neustart …', 'Update installed – restarting …'));
    // warten, bis der neue Server antwortet, dann neu laden
    await new Promise((r) => setTimeout(r, 1500));
    for (let i = 0; i < 40; i++) {
      try { if ((await fetch('/api/ping')).ok) break; } catch { /* noch nicht da */ }
      await new Promise((r) => setTimeout(r, 500));
    }
    location.reload();
  }

  ACTIONS['update-install'] = () => install();
  ACTIONS['update-check'] = async () => { await load(true); refreshSection(); render(); toast(statusText()); };

  SETTINGS_SECTIONS.push({ html: () => sectionHtml(), save: () => {} });

  HOME_WIDGETS.push(() => {
    if (!UP?.available) return '';
    return `<div class="widget up-widget" data-action="update-install">
      <div class="widget-head">${icon('download')}${L('Update', 'Update')}</div>
      <b>${L(`Version ${esc(num(UP.latest))} ist da`, `Version ${esc(num(UP.latest))} is out`)}</b>
      <small>${L('Klicken zum Installieren – deine Daten bleiben.', 'Click to install – your data stays.')}</small></div>`;
  });

  // Erst neu zeichnen, wenn die Daten schon geladen sind – sonst zeigt der erste render() den Hinweis ohnehin
  load(false).then((u) => { if (u?.available && D) render(); });
})();
