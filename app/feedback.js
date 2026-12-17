/* PoE2 Companion – Seite „Feedback“: Ideen und Fehler melden (supabase/feedback.sql).
   - Senden geht mit und ohne Konto (RPC companion_feedback_send). Mitgeschickt werden nur Version, Seite, Fenstergröße und
     PC/Web – das steht auch unter dem Formular. Keine E-Mail, keine eigenen Daten.
   - Angemeldet: eigene Meldungen mit Status. Wer in companion_admins steht, sieht alle, kann abhaken und löschen;
     die Zahl der offenen steht dann in der Seitenleiste.
   - Nicht gesendeter Text bleibt als Entwurf im localStorage. */
(() => {
  const KEY = 'poe2c.feedback';
  const F = { kind: 'bug', text: '', name: '', from: '', ...(() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })(), list: null, admin: false, err: '', busy: false, all: false };
  let uid = null, lang = '';
  const keep = () => localStorage.setItem(KEY, JSON.stringify({ kind: F.kind, text: F.text, name: F.name }));
  const info = () => ({ version: window.APP_VERSION || '', page: F.from, window: `${innerWidth}×${innerHeight}`, scale: Math.round(devicePixelRatio * 100) / 100, app: window.STATIC ? 'web' : 'pc' });
  const infoText = (i) => [i.version && `v${i.version}`, i.app === 'web' ? L('Handy/Web', 'phone/web') : 'PC', i.page && `${L('Seite', 'page')}: ${i.page}`, i.window && `${i.window}${i.scale && i.scale !== 1 ? ` @${i.scale}` : ''}`].filter(Boolean).join(' · ');
  const isOpen = () => view.type === 'feedback' && !query;

  function explain(e) {
    if (e.status === 404 || /PGRST20[25]/.test(e.code || '')) return L('Feedback ist auf dem Server noch nicht eingerichtet.', 'Feedback is not set up on the server yet.');
    if (/limit/i.test(e.message)) return L('Heute sind schon sehr viele Meldungen eingegangen – bitte morgen noch einmal.', 'Too many reports today – please try again tomorrow.');
    if (!e.status) return L('Keine Verbindung. Dein Text bleibt gespeichert.', 'No connection. Your text is kept.');
    return e.message;
  }

  /* ---------------------------------------------------------- Anzeige */
  const kinds = () => `<div class="seg fb-kind">${[['bug', L('Fehler', 'Bug')], ['idea', L('Idee', 'Idea')]].map(([k, l]) => `<button type="button" class="${F.kind === k ? 'on' : ''}" data-action="fb-kind" data-k="${k}">${l}</button>`).join('')}</div>`;
  const hint = () => (F.kind === 'bug' ? L('Was ist passiert? Was hast du davor gemacht, und was hättest du erwartet?', 'What happened? What did you do before, and what did you expect?') : L('Was würdest du dir wünschen?', 'What would you like to have?'));
  const form = () => `<form class="fb-form" data-form="feedback">
      ${kinds()}
      <textarea id="fb-text" maxlength="4000" placeholder="${esc(hint())}">${esc(F.text)}</textarea>
      <label class="field"><span>${L('Dein Name (freiwillig)', 'Your name (optional)')}</span><input id="fb-name" maxlength="60" value="${esc(F.name)}" autocomplete="off"></label>
      <p class="muted small">${L('Wird mitgeschickt', 'Sent along')}: ${esc(infoText(info()))}</p>
      <div class="fb-send"><button class="btn btn-primary" type="submit">${L('Senden', 'Send')}</button></div>
    </form>`;
  function item(f) {
    return `<article class="fb-item ${f.done ? 'done' : ''}">
      <div class="fb-item-head"><span class="fb-tag ${f.kind === 'bug' ? 'bug' : 'idea'}">${f.kind === 'bug' ? L('Fehler', 'Bug') : L('Idee', 'Idea')}</span>
        ${F.admin ? `<b>${esc(f.name || L('Ohne Namen', 'No name'))}</b>` : ''}<span class="muted small">${new Date(f.created_at).toLocaleString(LOCALE(), { dateStyle: 'medium', timeStyle: 'short' })}</span>
        ${f.done ? `<span class="muted small">${L('erledigt', 'done')}</span>` : ''}
        ${F.admin ? `<span class="fb-acts"><button class="btn btn-sm" data-action="fb-done" data-id="${+f.id}">${f.done ? L('Wieder öffnen', 'Reopen') : L('Erledigt', 'Done')}</button>
          <button class="icon-btn" data-action="fb-del" data-id="${+f.id}" title="${L('Löschen', 'Delete')}">${icon('trash')}</button></span>` : ''}</div>
      <p>${esc(f.body)}</p>${F.admin ? `<div class="muted small">${esc(infoText(f.info || {}))}</div>` : ''}</article>`;
  }
  function listHtml() {
    if (!CLOUD.user) return `<p class="muted small">${L('Mit einem Konto (Einstellungen → Konto & Sync) siehst du hier deine Meldungen und ob sie erledigt sind.', 'With an account (Settings → Account & sync) your reports and their status are shown here.')}</p>`;
    if (F.err) return `<p class="muted">${esc(F.err)}</p>`;
    if (!F.list) return `<p class="muted">${L('Lade …', 'Loading …')}</p>`;
    const open = F.list.filter((f) => !f.done), done = F.list.filter((f) => f.done), shown = F.all ? [...open, ...done] : open;
    return `<h3>${F.admin ? L('Alle Meldungen', 'All reports') : L('Deine Meldungen', 'Your reports')} <span class="bp-count">${open.length} ${L('offen', 'open')}</span></h3>
      ${shown.map(item).join('') || `<p class="muted">${L('Nichts offen.', 'Nothing open.')}</p>`}
      ${done.length ? `<button class="btn btn-sm btn-ghost" data-action="fb-all">${F.all ? L('Erledigte ausblenden', 'Hide done') : L(`Erledigte anzeigen (${done.length})`, `Show done (${done.length})`)}</button>` : ''}`;
  }
  const drawList = () => { const el = isOpen() && $('#fb-list'); if (el) el.innerHTML = listHtml(); };
  function draw(el) {
    lang = D.settings.lang;
    el.innerHTML = pageHead('Feedback', L('Etwas geht nicht oder fehlt dir? Schreib es hier auf.', 'Something is broken or missing? Write it down here.'))
      + `<div class="fb-wrap">${form()}<section id="fb-list" class="fb-list">${listHtml()}</section></div>`;
    $('#fb-text', el).oninput = (ev) => { F.text = ev.target.value; keep(); };
    $('#fb-name', el).oninput = (ev) => { F.name = ev.target.value; keep(); };
  }

  /* ---------------------------------------------------------- Laden und Senden */
  async function load() {
    const me = CLOUD.user?.id || null;
    if (me !== uid) { uid = me; F.list = null; F.admin = false; }
    if (!me) { drawList(); return; }
    try {
      const admin = await CLOUD.rpc('companion_is_admin') === true;
      const list = await CLOUD.rest('companion_feedback?select=id,kind,body,name,info,done,created_at&order=created_at.desc&limit=300') || [];
      if ((CLOUD.user?.id || null) !== me) return;
      const n = count();
      F.admin = admin; F.list = list; F.err = '';
      if (count() !== n) renderSidebar();
    } catch (e) { F.err = explain(e); }
    drawList();
  }
  const count = () => (F.admin && F.list ? F.list.filter((f) => !f.done).length : 0);

  async function send() {
    if (F.busy) return;
    F.text = $('#fb-text').value; F.name = $('#fb-name').value;
    if (F.text.trim().length < 3) { toast(L('Bitte erst etwas schreiben.', 'Please write something first.')); $('#fb-text').focus(); return; }
    F.busy = true;
    const btn = $('.fb-send .btn'); if (btn) btn.disabled = true;
    try {
      await CLOUD.rpc('companion_feedback_send', { p_kind: F.kind, p_body: F.text, p_name: F.name, p_info: info() }, true);
      F.text = ''; keep();
      const ta = $('#fb-text'); if (ta) ta.value = '';
      toast(L('Danke! Deine Meldung ist angekommen.', 'Thank you! Your report has arrived.'));
      load();
    } catch (e) { toast(explain(e), { ms: 8000 }); }
    F.busy = false;
    const b = $('.fb-send .btn'); if (b) b.disabled = false;
  }
  document.addEventListener('submit', (ev) => { if (ev.target.matches?.('[data-form="feedback"]')) { ev.preventDefault(); send(); } });

  Object.assign(ACTIONS, {
    'fb-open': () => { if (view.type !== 'feedback') F.from = view.type; query = ''; $('#search').value = ''; setView({ type: 'feedback' }); },
    'fb-kind': (a) => { F.kind = a.dataset.k; keep(); $('.fb-kind').outerHTML = kinds(); $('#fb-text').placeholder = hint(); },
    'fb-all': () => { F.all = !F.all; drawList(); },
    'fb-done': async (a) => {
      const f = F.list?.find((x) => x.id === +a.dataset.id);
      if (!f) return;
      try { await CLOUD.rest(`companion_feedback?id=eq.${f.id}`, { method: 'PATCH', body: { done: !f.done } }); f.done = !f.done; drawList(); renderSidebar(); } catch (e) { toast(explain(e)); }
    },
    'fb-del': (a) => {
      const id = +a.dataset.id;
      askConfirm({ title: L('Meldung löschen?', 'Delete report?'), text: L('Das lässt sich nicht rückgängig machen.', 'This can’t be undone.'), ok: L('Löschen', 'Delete') }, async () => {
        try { await CLOUD.rest(`companion_feedback?id=eq.${id}`, { method: 'DELETE' }); F.list = F.list.filter((x) => x.id !== id); drawList(); renderSidebar(); } catch (e) { toast(explain(e)); }
      });
    },
  });
  PAGES.feedback = {
    badge: () => count() || '',
    mount: (el) => { draw(el); load(); },
    update: (el) => { if (lang !== D.settings.lang) draw(el); else drawList(); },   // Formular beim Tippen nicht neu zeichnen
  };
  // Empfänger: neue Meldungen auch ohne offene Seite zählen (nach dem Start und jede halbe Stunde)
  setTimeout(load, 5000);
  setInterval(load, 30 * 60 * 1000);
})();
