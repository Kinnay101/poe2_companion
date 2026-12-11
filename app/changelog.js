/* PoE2 Companion – Seite „Patch notes“: alle Versionen aus app/changelog.md (kommt mit jedem Update mit).
   Format: „## 1.0.1 – 2026-12-24“, darunter Zeilen mit „- “ (Punkte) oder normaler Text. tools/release.py trägt neue Versionen ein.
   Die installierte Version (GET /api/update → current) wird markiert. */
(() => {
  let notes = null, current = '', active = '', scroller = null;
  const NAV_MIN = 4;   // Versions-Menü rechts erst ab so vielen Versionen
  const anchor = (v) => `pn-${v.replace(/\./g, '-')}`;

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
      return `<section class="pn-ver ${n.v === current ? 'pn-cur' : ''}" id="${anchor(n.v)}" data-v="${esc(n.v)}">
        <div class="pn-head"><h2>${esc(n.v)}</h2>${n.date ? `<span class="muted">${esc(fmtDay(n.date))}</span>` : ''}
          ${n.v === current ? `<span class="pn-tag">${L('installiert', 'installed')}</span>` : ''}</div>
        ${ps}${lis ? `<ul>${lis}</ul>` : ''}</section>`;
    }).join('');
  }

  // Menü rechts: Versionen nach Hauptversion (1.0, 1.1 …) gruppiert, Klick springt hin, die gerade sichtbare ist markiert
  function nav() {
    if (!notes || notes.length < NAV_MIN) return '';
    const groups = [];
    for (const n of notes) {
      const g = n.v.split('.').slice(0, 2).join('.');
      if (!groups.length || groups[groups.length - 1].g !== g) groups.push({ g, list: [] });
      groups[groups.length - 1].list.push(n);
    }
    return `<nav class="pn-nav" aria-label="${L('Versionen', 'Versions')}"><div class="pn-nav-title">${L('Versionen', 'Versions')}</div>
      ${groups.map(({ g, list }) => `${groups.length > 1 ? `<div class="pn-nav-group">${esc(g)}</div>` : ''}
        ${list.map((n) => `<button class="pn-nav-item ${n.v === (active || notes[0].v) ? 'on' : ''}" data-action="pn-jump" data-v="${esc(n.v)}" title="${esc(fmtDay(n.date))}">
          <span>${esc(n.v)}</span>${n.v === current ? '<i class="pn-dot" title="installed"></i>' : ''}</button>`).join('')}`).join('')}</nav>`;
  }

  function draw(el) {
    el.innerHTML = pageHead('Patch notes', L('Was sich in jeder Version geändert hat.', 'What changed in each version.')) + `<div class="pn-wrap"><div class="pn-list">${view()}</div>${nav()}</div>`;
    watch(el);
  }

  // Beim Scrollen die oberste sichtbare Version im Menü markieren
  function onScroll() {
    if (!scroller) return;
    const top = scroller.getBoundingClientRect().top + 80;
    let v = notes?.[0]?.v || '';
    for (const s of scroller.querySelectorAll('.pn-ver')) { if (s.getBoundingClientRect().top <= top) v = s.dataset.v; else break; }
    if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) v = notes[notes.length - 1].v;   // ganz unten: letzte
    if (v === active) return;
    active = v;
    for (const b of scroller.querySelectorAll('.pn-nav-item')) b.classList.toggle('on', b.dataset.v === v);
  }
  function watch(el) {
    const sc = el.closest('.content') || el;
    if (scroller === sc) return;
    unwatch();
    scroller = sc;
    scroller.addEventListener('scroll', onScroll, { passive: true });
  }
  function unwatch() { scroller?.removeEventListener('scroll', onScroll); scroller = null; active = ''; }

  ACTIONS['pn-jump'] = (a) => {
    const s = document.getElementById(anchor(a.dataset.v));
    if (!s) return;
    s.scrollIntoView({ behavior: 'smooth', block: 'start' });
    active = a.dataset.v;
    for (const b of document.querySelectorAll('.pn-nav-item')) b.classList.toggle('on', b.dataset.v === active);
  };

  async function load(el) {
    try {
      const [md, up] = await Promise.all([
        fetch('changelog.md').then((r) => (r.ok ? r.text() : '')),
        fetch('api/update').then((r) => r.json()).catch(() => ({})),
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
    unmount: () => unwatch(),
  };
})();
