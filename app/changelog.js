/* PoE2 Companion – Seite „Patch notes“: alle Versionen aus app/changelog.md (kommt mit jedem Update mit).
   Format: „## 1.0.1 – 2026-12-24“, darunter Zeilen mit „- “ (Punkte) oder normaler Text. tools/release.py trägt neue Versionen ein.
   Die installierte Version (GET /api/update → current) wird markiert. */
(() => {
  let notes = null, current = '';

  function parse(md) {
    const out = [];
    let cur = null;
    for (const raw of md.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
      const line = raw.trim();
      const h = line.match(/^##\s+v?(\d+\.\d+\.\d+)\s*(?:[–-]\s*(.+))?$/);
      if (h) { cur = { v: h[1], date: (h[2] || '').trim(), items: [] }; out.push(cur); continue; }
      if (!cur || !line || line.startsWith('#')) continue;
      cur.items.push(line.startsWith('- ') ? { li: line.slice(2) } : { p: line });
    }
    return out;
  }

  const fmtDay = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00`).toLocaleDateString(LOCALE(), { day: '2-digit', month: 'long', year: 'numeric' }) : d);

  function view() {
    if (!notes) return `<div class="empty"><p>${L('Lade …', 'Loading …')}</p></div>`;
    if (!notes.length) return `<div class="empty"><p>${L('Noch keine Patch notes.', 'No patch notes yet.')}</p></div>`;
    return notes.map((n) => {
      const lis = n.items.filter((x) => x.li).map((x) => `<li>${esc(x.li)}</li>`).join('');
      const ps = n.items.filter((x) => x.p).map((x) => `<p>${esc(x.p)}</p>`).join('');
      return `<section class="pn-ver ${n.v === current ? 'pn-cur' : ''}">
        <div class="pn-head"><h2>${esc(n.v)}</h2>${n.date ? `<span class="muted">${esc(fmtDay(n.date))}</span>` : ''}
          ${n.v === current ? `<span class="pn-tag">${L('installiert', 'installed')}</span>` : ''}</div>
        ${ps}${lis ? `<ul>${lis}</ul>` : ''}</section>`;
    }).join('');
  }

  function draw(el) {
    el.innerHTML = pageHead('Patch notes', L('Was sich in jeder Version geändert hat.', 'What changed in each version.')) + `<div class="pn-list">${view()}</div>`;
  }

  async function load(el) {
    try {
      const [md, up] = await Promise.all([
        fetch('changelog.md').then((r) => (r.ok ? r.text() : '')),
        fetch('/api/update').then((r) => r.json()).catch(() => ({})),
      ]);
      notes = parse(md);
      current = String(up.current || '').replace(/^v/, '');
    } catch { notes = []; }
    if (mountedPage === PAGES.changelog) draw(el);
  }

  // Kein Eintrag in der Seitenleiste (gehört nicht zum Spiel): kleiner Link „v1.0.0 · Patch notes“ unten neben „Alles gespeichert“
  SIDEBAR_FOOT.push(() => `<button class="foot-link ${view.type === 'changelog' ? 'on' : ''}" data-action="nav" data-type="changelog" title="Patch notes">${window.APP_VERSION ? `v${esc(window.APP_VERSION)} · ` : ''}Patch notes</button>`);

  PAGES.changelog = {
    mount: (el) => { draw(el); load(el); },
    update: (el) => draw(el),
  };
})();
