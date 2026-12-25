/* PoE2 Companion – Konto und Abgleich über Supabase (eigenes kleines REST-Programm, keine fremde Bibliothek).
   - PC (lokaler Server): companion.json bleibt die Hauptquelle und funktioniert offline. Angemeldet wird nach jedem
     Speichern und jede Minute mit dem Konto abgeglichen; Bilder werden in den Speicher des Kontos hochgeladen.
   - Web/Handy (STATIC): die Daten kommen direkt aus dem Konto (static.js leitet api/data hierher um).
   Nur der öffentliche „publishable key“ steht hier – Sicherheit über Row Level Security (supabase/companion.sql).
   NIEMALS einen „secret“- oder „service_role“-Schlüssel eintragen. */
const CLOUD = (() => {
  const SUPABASE_URL = 'https://adgbntfsihgzzwrngadf.supabase.co';
  const SUPABASE_KEY = 'sb_publishable__Kw61ywelROam7y1TQlgWg_cEaqTtN8';
  const WEB_URL = 'https://kinnay101.github.io/poe2_companion/';
  // Ziel der Links in Bestätigungs-/Passwort-Mails: am PC die lokale App (http://127.0.0.1:8765/), sonst die Web-Version.
  // Beide Adressen müssen in Supabase unter Authentication → URL Configuration → Redirect URLs stehen.
  const BACK = window.STATIC ? WEB_URL : location.origin + '/';
  // Test mit Schein-Server: ?cloud=http://127.0.0.1:<port> (nur lokale Adressen, bleibt für dieses Fenster)
  const LOCAL = /^http:\/\/127\.0\.0\.1:\d{2,5}$/;
  const qs = new URLSearchParams(location.search);
  if (LOCAL.test(qs.get('cloud') || '')) sessionStorage.setItem('poe2c.cloudUrl', qs.get('cloud'));
  const over = sessionStorage.getItem('poe2c.cloudUrl');
  const BASE = over && LOCAL.test(over) ? over : SUPABASE_URL;
  const SKEY = 'poe2c.session', MKEY = 'poe2c.sync', CKEY = 'poe2c.cache';
  const LL = (de, en) => (typeof D !== 'undefined' && D ? L(de, en) : localStorage.getItem('poe2c.lang') === 'de' ? de : en);

  let session = (() => { try { return JSON.parse(localStorage.getItem(SKEY)); } catch { return null; } })();
  let refreshing = null, recovery = false, linked = false;
  const state = { busy: false, at: 0, error: '' };

  /* -------------------------------------------------------- Anfragen */
  const MSG = {
    invalid_credentials: ['E-Mail oder Passwort falsch.', 'Wrong email or password.'],
    email_not_confirmed: ['Bitte zuerst den Link in der Bestätigungs-E-Mail öffnen.', 'Please open the link in the confirmation email first.'],
    user_already_exists: ['Für diese E-Mail gibt es schon ein Konto – bitte anmelden.', 'There already is an account for this email – please sign in.'],
    weak_password: ['Passwort zu schwach (mindestens 8 Zeichen).', 'Password too weak (at least 8 characters).'],
    over_email_send_rate_limit: ['Zu viele E-Mails – bitte später noch einmal.', 'Too many emails – please try again later.'],
    validation_failed: ['E-Mail-Adresse ungültig.', 'Invalid email address.'],
  };
  function fail(status, j) {
    const code = j?.error_code || j?.code || (status === 400 && /invalid login/i.test(j?.msg || j?.error_description || '') ? 'invalid_credentials' : '');
    const m = MSG[code];
    const e = new Error(m ? LL(...m) : (j?.msg || j?.message || j?.error_description || j?.error || `HTTP ${status}`));
    e.status = status; e.code = code;
    return e;
  }
  async function req(path, { method = 'GET', body, auth = true, headers = {} } = {}) {
    const h = { apikey: SUPABASE_KEY, ...headers };
    if (auth) {
      const t = await token();
      if (!t) throw Object.assign(new Error(LL('Nicht angemeldet', 'Not signed in')), { status: 401 });
      h.Authorization = 'Bearer ' + t;
    }
    if (body !== undefined && !(body instanceof Blob) && typeof body !== 'string') { h['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
    // Ohne Netz melden Browser nur Englisches wie „Failed to fetch“
    const r = await fetch(BASE + path, { method, headers: h, body, cache: 'no-store' }).catch(() => { throw new Error(LL('Keine Verbindung zum Internet.', 'No internet connection.')); });
    const text = await r.text();
    let j = null;
    try { j = text ? JSON.parse(text) : null; } catch { j = text; }
    if (!r.ok) throw fail(r.status, j);
    return j;
  }

  /* Zuletzt geladener Stand der Handy-Version (für offline) in IndexedDB: localStorage fasst nur rund 5 MB und bleibt so für
     Ungespeichertes frei. Geht IndexedDB nicht (privates Fenster), doch localStorage. Gilt nur für das Konto, das ihn abgelegt hat. */
  let dbp = null;
  const openDb = () => (dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open('poe2c', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result); r.onerror = () => { dbp = null; rej(r.error); };
  }));
  const idb = async (mode, fn) => {
    const tx = (await openDb()).transaction('kv', mode), r = fn(tx.objectStore('kv'));
    return new Promise((res, rej) => { tx.oncomplete = () => res(r.result); tx.onerror = tx.onabort = () => rej(tx.error); });
  };
  const cache = {
    get: async () => {
      let c = null;
      try { c = await idb('readonly', (st) => st.get(CKEY)); } catch { /* dann localStorage */ }
      try { c ||= JSON.parse(localStorage.getItem(CKEY)); } catch { /* nichts da */ }
      return c && (!c.uid || c.uid === session?.user.id) ? { data: c.data, version: c.version } : null;
    },
    set: async (data, version) => {
      const c = { uid: session?.user.id, data: JSON.parse(JSON.stringify(data)), version };
      try { await idb('readwrite', (st) => st.put(c, CKEY)); localStorage.removeItem(CKEY); }
      catch { try { localStorage.setItem(CKEY, JSON.stringify(c)); } catch { /* voll */ } }
    },
  };

  /* -------------------------------------------------------- Anmeldung */
  function setSession(j) {
    if (!j?.access_token) return;
    session = {
      access_token: j.access_token, refresh_token: j.refresh_token,
      expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (Number(j.expires_in) || 3600),
      user: { id: j.user?.id, email: j.user?.email },
    };
    localStorage.setItem(SKEY, JSON.stringify(session));
  }
  function clearSession() {
    session = null;
    localStorage.removeItem(SKEY); localStorage.removeItem(MKEY); localStorage.removeItem(CKEY); localStorage.removeItem('poe2c.logs'); idb('readwrite', (st) => st.delete(CKEY)).catch(() => {});
  }
  async function token() {
    if (!session) return null;
    if (session.expires_at - 60 > Date.now() / 1000) return session.access_token;
    refreshing ||= (async () => {
      try {
        setSession(await req('/auth/v1/token?grant_type=refresh_token', { method: 'POST', auth: false, body: { refresh_token: session.refresh_token } }));
      } catch (e) {
        if (e.status >= 400 && e.status < 500) clearSession();   // Sitzung abgelaufen/widerrufen → neu anmelden
        else throw e;                                             // offline → später noch einmal
      } finally { refreshing = null; }
    })();
    await refreshing;
    return session?.access_token || null;
  }
  async function signIn(email, password) {
    setSession(await req('/auth/v1/token?grant_type=password', { method: 'POST', auth: false, body: { email, password } }));
  }
  async function signUp(email, password) {
    const j = await req('/auth/v1/signup?redirect_to=' + encodeURIComponent(BACK), { method: 'POST', auth: false, body: { email, password } });
    if (j?.access_token) { setSession(j); return 'in'; }
    return 'confirm';   // Bestätigungs-E-Mail verschickt
  }
  const recover = (email) => req('/auth/v1/recover?redirect_to=' + encodeURIComponent(BACK), { method: 'POST', auth: false, body: { email } });
  const setPassword = (password) => req('/auth/v1/user', { method: 'PUT', body: { password } });
  async function signOut() {
    try { await req('/auth/v1/logout', { method: 'POST' }); } catch { /* egal */ }
    clearSession();
  }
  // Rückkehr aus Bestätigungs-/Passwort-E-Mail: #access_token=…&refresh_token=…&type=signup|recovery
  async function fromRedirect() {
    const h = new URLSearchParams(location.hash.slice(1)), q = new URLSearchParams(location.search);
    const clean = () => history.replaceState(history.state, '', location.pathname + location.search.replace(/[?&](code|error|error_code|error_description)=[^&]*/g, '').replace(/^&/, '?'));
    const err = h.get('error_description') || q.get('error_description');
    if (err) {
      clean();
      const code = h.get('error_code') || q.get('error_code') || '';
      return /expired|otp/i.test(code + err) ? LL('Der Link aus der E-Mail ist abgelaufen oder wurde schon benutzt – bitte eine neue Mail anfordern.', 'The email link has expired or was already used – please request a new one.') : err;
    }
    if (q.get('code')) { clean(); return LL('Diese Art Link wird nicht unterstützt – bitte eine neue Mail über die App anfordern.', 'This kind of link is not supported – please request a new email from the app.'); }
    if (!h.get('access_token')) return null;
    clean();
    const tmp = { access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_in: h.get('expires_in'), expires_at: Number(h.get('expires_at')) || 0 };
    session = { ...tmp, expires_at: tmp.expires_at || Math.floor(Date.now() / 1000) + (Number(tmp.expires_in) || 3600), user: {} };
    try { session.user = await req('/auth/v1/user'); setSession({ ...tmp, user: session.user }); } catch (e) {
      clearSession();
      return LL('Anmeldung über den Link fehlgeschlagen: ', 'Signing in via the link failed: ') + e.message;
    }
    if (h.get('type') === 'recovery') recovery = true;
    else linked = true;
    return null;
  }
  const redirect = fromRedirect();

  /* -------------------------------------------------------- Daten */
  async function pull() { return (await req('/rest/v1/companion_data?select=data,version'))?.[0] || null; }
  async function pullVersion() { return (await req('/rest/v1/companion_data?select=version'))?.[0]?.version ?? 0; }
  async function save(data, base, force = false) {
    return Number(await req('/rest/v1/rpc/companion_save', { method: 'POST', body: { p_data: data, p_base: Number(base) || 0, p_force: !!force } }));
  }
  // Vergleich unabhängig von der Reihenfolge der Schlüssel (Postgres sortiert sie in jsonb um)
  function canon(o) {
    if (Array.isArray(o)) return '[' + o.map(canon).join(',') + ']';
    if (o && typeof o === 'object') return '{' + Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(o[k])).join(',') + '}';
    return JSON.stringify(o ?? null);
  }
  function hash(o) {
    const s = canon(o);
    let h1 = 0x811c9dc5, h2 = 0x01000193;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519); }
    return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36) + s.length.toString(36);
  }
  const empty = (d) => !d || !['entries', 'trees', 'atlas', 'todos', 'crafts', 'searches', 'stash', 'campaign'].some((k) => d[k]?.some((x) => k !== 'entries' || !isStarter(x)));

  /* -------------------------------------------------------- Bilder */
  const imgUrl = (file) => session ? `${BASE}/storage/v1/object/public/companion/${session.user.id}/${encodeURIComponent(file)}` : '';
  async function putImage(name, blob, type) {
    await req(`/storage/v1/object/companion/${session.user.id}/${encodeURIComponent(name)}`,
      { method: 'POST', body: blob, headers: { 'Content-Type': type || blob.type || 'application/octet-stream', 'x-upsert': 'true', 'cache-control': '31536000' } });
  }
  async function uploadImage(blob, type) {
    type = type || blob?.type || '';
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[type];
    if (!ext) throw new Error(LL('Nur PNG, JPG, WebP oder GIF', 'Only PNG, JPG, WebP or GIF'));
    if (blob.size > 25 * 1024 * 1024) throw new Error(LL('Bild zu groß (max. 25 MB)', 'Image too large (max. 25 MB)'));
    const rnd = [...crypto.getRandomValues(new Uint8Array(5))].map((b) => b.toString(16).padStart(2, '0')).join('');
    const name = `${new Date().toISOString().slice(0, 10).replace(/-/g, '')}${rnd}.${ext}`;
    await putImage(name, blob, type);
    return name;
  }
  // PC: lokale Bilder einmal ins Konto hochladen (gemerkt pro Konto)
  async function uploadLocalImages() {
    const key = `poe2c.up.${session.user.id}`;
    const done = new Set(JSON.parse(localStorage.getItem(key) || '[]'));
    const files = [...new Set([...D.entries.flatMap((e) => e.images.map((i) => i.file)), ...D.stash.map((t) => t.img)])].filter((f) => f && !done.has(f));
    for (const f of files) {
      const r = await fetch('images/' + encodeURIComponent(f));
      if (r.ok) await putImage(f, await r.blob(), r.headers.get('Content-Type'));
      if (r.ok || r.status === 404) done.add(f);   // 404 = liegt nur im Konto (z. B. vom Handy)
      localStorage.setItem(key, JSON.stringify([...done]));
    }
    // Bilder von Stash-Tabs werden bei jedem Lesen ersetzt: alte einen Tag später aus dem Konto löschen
    const skey = `poe2c.upstash.${session.user.id}`, seen = JSON.parse(localStorage.getItem(skey) || '{}');
    for (const t of D.stash) if (t.img) seen[t.img] = Date.now();
    for (const [f, at] of Object.entries(seen)) {
      if (Date.now() - at < 86400000) continue;
      try { await req(`/storage/v1/object/companion/${session.user.id}/${encodeURIComponent(f)}`, { method: 'DELETE' }); } catch (e) { if (!e.status) continue; /* keine Verbindung: später; sonst war es schon weg */ }
      delete seen[f]; done.delete(f);
    }
    localStorage.setItem(skey, JSON.stringify(seen)); localStorage.setItem(key, JSON.stringify([...done]));
  }

  /* -------------------------------------------------------- Abgleich am PC */
  const meta = () => { try { const m = JSON.parse(localStorage.getItem(MKEY)); return m?.uid === session?.user.id ? m : {}; } catch { return {}; } };
  const setMeta = (base, h) => localStorage.setItem(MKEY, JSON.stringify({ uid: session.user.id, base, hash: h }));
  let timer = null;
  function adopt(row) {
    D = normalize(row.data);
    setMeta(row.version, hash(D));
    render(); persist();   // in companion.json übernehmen
  }
  async function push(base, force) {
    const h = hash(D), v = await save(D, base, force);
    if (v < 0) return false;
    setMeta(v, h);
    return true;
  }
  function askFirst(row) {
    return new Promise((res) => {
      const n = (d) => `${d.entries?.length || 0} ${LL('Einträge', 'entries')}, ${d.trees?.length || 0} Builds`;
      const m = openModal(`${modalHead(LL('Daten abgleichen', 'Sync data'))}<div class="modal-body">
        <p>${LL('Im Konto und auf diesem PC liegen unterschiedliche Daten. Welche sollen gelten? Die anderen werden ersetzt (auf dem PC bleibt die tägliche Sicherung).', 'Your account and this PC hold different data. Which should be kept? The other one is replaced (the PC keeps its daily backup).')}</p>
        <p><b>${LL('Konto', 'Account')}:</b> ${esc(n(row.data))}<br><b>${LL('Dieser PC', 'This PC')}:</b> ${esc(n(D))}</p></div>
        <div class="modal-foot"><span class="spacer"></span><button class="btn" id="cs-cloud">${LL('Konto übernehmen', 'Use account')}</button>
        <button class="btn btn-primary" id="cs-local">${LL('Diesen PC hochladen', 'Upload this PC')}</button></div>`, { small: true });
      const done = (v) => { closeModal(); res(v); };
      $('#cs-cloud', m).onclick = () => done('cloud');
      $('#cs-local', m).onclick = () => done('local');
      // X, Esc oder Klick daneben schließen den Dialog → als „weggeklickt“ werten
      const iv = setInterval(() => { if (!document.body.contains(m)) { clearInterval(iv); res(null); } }, 400);
    });
  }
  let declined = false;   // erste Abfrage weggeklickt → erst wieder bei „Jetzt abgleichen“
  async function sync(manual = false) {
    if (window.STATIC || !session || !D) return;
    if (manual) declined = false;
    if (declined && meta().base == null) return;
    if (state.busy || pending || saving || (!manual && modalOpen())) { schedule(4000); return; }   // offener Dialog: sein Inhalt gehörte sonst zu ausgetauschten Daten
    state.busy = true; state.error = ''; foot();
    try {
      for (let tries = 0; tries < 3; tries++) {
        const m = meta(), h = hash(D);
        if (m.base != null && h === m.hash && await pullVersion() === m.base) break;   // nichts zu tun
        const row = await pull();
        if (!row) { if (await push(0)) break; continue; }
        if (hash(D) !== h) continue;   // während der Anfrage etwas geändert → neu vergleichen, sonst ginge es verloren
        if (!manual && modalOpen()) { schedule(4000); break; }
        // gleicher Inhalt (z. B. schon über OneDrive angekommen) → nur merken
        if (hash(normalize(structuredClone(row.data))) === h) { setMeta(row.version, h); break; }
        if (m.base == null) {   // erster Abgleich auf diesem Gerät
          const pick = empty(D) ? 'cloud' : empty(row.data) ? 'local' : await askFirst(row);
          if (!pick) { declined = true; break; }
          if (pick === 'cloud') adopt(row);
          else if (!(await push(row.version, true))) continue;
          break;
        }
        if (row.version === m.base) { if (h === m.hash || await push(m.base)) break; continue; }
        // im Konto ist ein neuerer Stand
        if (h === m.hash) { adopt(row); toast(LL('Änderungen aus dem Konto übernommen.', 'Loaded changes from your account.')); break; }
        const mine = clone(D);
        adopt(row);
        toast(LL('Auf einem anderen Gerät wurde gleichzeitig etwas geändert – Stand aus dem Konto übernommen.', 'Something was changed on another device at the same time – loaded the account version.'), {
          label: LL('Meine Version behalten', 'Keep my version'), ms: 15000,
          fn: async () => { D = mine; render(); persist(); try { await push(0, true); } catch (e) { toast(e.message); } },
        });
        break;
      }
      await uploadLocalImages();
      state.at = Date.now();
    } catch (e) {
      state.error = e.message;
      if (!session) toast(LL('Konto abgemeldet – bitte in den Einstellungen neu anmelden.', 'Signed out of your account – please sign in again in the settings.'));
    } finally { state.busy = false; foot(); }
  }
  function schedule(ms = 2500) { clearTimeout(timer); timer = setTimeout(sync, ms); }
  const foot = () => { const el = $('#cloud-foot'); if (el) el.outerHTML = footHtml(); renderTop(); };

  /* -------------------------------------------------------- Anmeldeformular */
  // Umschalter „Anmelden | Konto erstellen“: gleiche Felder, ein Hauptknopf
  const modeHint = (mode) => (mode === 'up'
    ? LL('Neues Konto: E-Mail eintragen und ein Passwort ausdenken (mindestens 8 Zeichen).', 'New account: enter your email and choose a password (at least 8 characters).')
    : LL('Noch nie angemeldet? Dann oben „Konto erstellen“ wählen.', 'Never signed in before? Choose “Create account” above.'));
  function setMode(form, mode) {
    const up = mode === 'up';
    form.dataset.mode = mode;
    $$('.cloud-mode button', form).forEach((b) => { const on = b.dataset.mode === mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    $('.cloud-hint', form).textContent = modeHint(mode);
    $('[type=submit]', form).textContent = up ? LL('Konto erstellen', 'Create account') : LL('Anmelden', 'Sign in');
    form.password.autocomplete = up ? 'new-password' : 'current-password';
    form.password.placeholder = up ? LL('Neues Passwort', 'New password') : LL('Passwort', 'Password');
    $('[data-cloud="forgot"]', form).hidden = up;
    $('.cloud-msg', form).textContent = '';
  }
  function formHtml(id) {
    return `<form class="cloud-form" id="${id}" data-mode="in" autocomplete="on">
      <div class="seg cloud-mode"><button type="button" class="on" data-mode="in" aria-pressed="true">${LL('Anmelden', 'Sign in')}</button><button type="button" data-mode="up" aria-pressed="false">${LL('Konto erstellen', 'Create account')}</button></div>
      <small class="cloud-hint">${modeHint('in')}</small>
      <input class="input" name="email" type="email" autocomplete="username" placeholder="${LL('E-Mail', 'Email')}" required>
      <input class="input" name="password" type="password" autocomplete="current-password" placeholder="${LL('Passwort', 'Password')}" minlength="8" required>
      <div class="cloud-btns"><button class="btn btn-primary" type="submit">${LL('Anmelden', 'Sign in')}</button>
      <button class="btn btn-ghost btn-sm" type="button" data-cloud="forgot">${LL('Passwort vergessen?', 'Forgot password?')}</button></div>
      <small class="cloud-msg" role="status"></small></form>`;
  }
  function bindForm(form, onIn) {
    const msg = $('.cloud-msg', form);
    const say = (t, bad) => { msg.textContent = t; msg.classList.toggle('bad', !!bad); };
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const email = form.email.value.trim(), pw = form.password.value, up = form.dataset.mode === 'up';
      $$('button', form).forEach((b) => { b.disabled = true; });
      say(LL('Einen Moment …', 'One moment …'));
      try {
        if (up && await signUp(email, pw) === 'confirm') {
          say(LL('Fast fertig: Bitte den Link in der E-Mail öffnen, dann hier anmelden.', 'Almost done: open the link in the email, then sign in here.'));
        } else {
          if (!up) await signIn(email, pw);
          form.password.value = '';
          await onIn();
        }
      } catch (e) { say(e.message, true); }
      $$('button', form).forEach((b) => { b.disabled = false; });
    });
    $('.cloud-mode', form).onclick = (ev) => { const b = ev.target.closest('button'); if (b) setMode(form, b.dataset.mode); };
    $('[data-cloud="forgot"]', form).onclick = async () => {
      const email = form.email.value.trim();
      if (!email) { say(LL('Bitte zuerst die E-Mail eintragen.', 'Please enter your email first.'), true); form.email.focus(); return; }
      try { await recover(email); say(LL('E-Mail zum Zurücksetzen verschickt (falls es das Konto gibt).', 'Reset email sent (if the account exists).')); } catch (e) { say(e.message, true); }
    };
  }
  /** PC: Anmelden/Registrieren als Dialog (Knopf oben rechts, solange man nicht angemeldet ist) */
  function openSignIn() {
    const m = openModal(`${modalHead(LL('Konto', 'Account'))}<div class="modal-body">
      <p>${LL('Mit einem Konto sind Einträge, Builds und Atlas-Pläne auf allen Geräten gleich, auch auf dem Handy. Ohne Konto bleibt alles wie bisher auf diesem PC.', 'With an account, entries, builds and atlas plans are the same on all your devices, including your phone. Without one, everything stays on this PC as before.')}</p>
      ${formHtml('signin-form')}</div>`, { small: true });
    bindForm($('#signin-form', m), async () => {
      closeModal(); render();
      toast(LL('Angemeldet als ', 'Signed in as ') + session.user.email);
      await sync(true);
    });
    autoFocus($('[name=email]', m));
  }
  TOPBAR.push(() => (session || window.STATIC ? ''
    : `<button class="top-btn signin" data-action="cloud-signin" title="${LL('Anmelden oder Konto erstellen', 'Sign in or create an account')}" aria-label="${LL('Anmelden oder Konto erstellen', 'Sign in or create an account')}">${icon('user')}<span>${LL('Anmelden', 'Sign in')}</span></button>`));
  function askNewPassword() {
    const m = openModal(`${modalHead(LL('Neues Passwort', 'New password'))}<form class="modal-body cloud-form" id="np-form"><p>${LL('Angemeldet als', 'Signed in as')} <b>${esc(session?.user?.email || '')}</b></p>
      <input class="input" name="password" type="password" autocomplete="new-password" minlength="8" required placeholder="${LL('Neues Passwort (mind. 8 Zeichen)', 'New password (at least 8 characters)')}">
      <small class="cloud-msg"></small><div class="modal-foot"><span class="spacer"></span><button class="btn btn-primary" type="submit">${LL('Speichern', 'Save')}</button></div></form>`, { small: true });
    $('#np-form', m).addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        await setPassword(ev.target.password.value);
        closeModal(); toast(LL('Passwort geändert.', 'Password changed.'));
        renderSidebar();
        if (!window.STATIC) sync(true);
      }
      catch (e) { $('.cloud-msg', m).textContent = e.message; }
    });
  }

  // Web/Handy: ohne Anmeldung gibt es keine Daten → Anmeldebildschirm, bis man angemeldet ist
  async function ready() {
    const err = await redirect;
    if (session && await token().catch(() => session.access_token)) return;
    document.body.classList.add('logged-out');
    const box = document.createElement('div');
    box.id = 'login'; box.className = 'login';
    box.innerHTML = `<div class="login-box"><img src="icon.svg" alt=""><h1>PoE2 Companion</h1>
      <p>${LL('Melde dich mit deinem Konto an – Einträge, Builds und Atlas-Pläne sind dann auf allen Geräten gleich.', 'Sign in with your account – entries, builds and atlas plans are then the same on all your devices.')}</p>
      ${err ? `<p class="cloud-msg bad">${esc(err)}</p>` : ''}${formHtml('login-form')}
      <small class="login-foot">${LL('Privates Fan-Projekt, nicht verbunden mit Grinding Gear Games.', 'Private fan project, not affiliated with or endorsed by Grinding Gear Games.')}</small></div>`;
    document.body.append(box);
    await new Promise((res) => bindForm($('#login-form', box), res));
    box.remove();
    document.body.classList.remove('logged-out');
  }

  /* -------------------------------------------------------- Einstellungen + Seitenleiste */
  const time = (t) => new Date(t).toLocaleTimeString(LOCALE(), { hour: '2-digit', minute: '2-digit' });
  function sectionInner() {
    if (!session) {
      return `<small>${LL(`Mit einem Konto sind Einträge, Builds und Atlas-Pläne auf allen Geräten gleich – auch auf dem Handy (${WEB_URL.replace('https://', '')}). Jede Person hat ihr eigenes Konto.`, `With an account, entries, builds and atlas plans are the same on all your devices – also on your phone (${WEB_URL.replace('https://', '')}). Everyone has their own account.`)}</small>
        ${formHtml('cloud-form')}${phoneHtml()}`;
    }
    return `<div class="cloud-in"><span>${LL('Angemeldet als', 'Signed in as')} <b>${esc(session.user.email || '?')}</b></span>
      <small>${state.error ? `<span class="bad">${esc(state.error)}</span>` : window.STATIC ? LL('Daten liegen im Konto.', 'Data is stored in your account.') : state.at ? `${LL('Zuletzt abgeglichen', 'Last synced')}: ${time(state.at)}` : ''}</small></div>
      <div class="cloud-btns">${window.STATIC ? '' : `<button class="btn btn-sm" type="button" data-action="cloud-sync">${icon('refresh')}${LL('Jetzt abgleichen', 'Sync now')}</button>`}
      <button class="btn btn-sm btn-ghost" type="button" data-action="cloud-out">${LL('Abmelden', 'Sign out')}</button></div>${phoneHtml()}`;
  }
  // PC: QR-Code zur Handy-Version (mit dem Handy scannen, dort mit demselben Konto anmelden)
  function phoneHtml() {
    if (window.STATIC || typeof QR === 'undefined') return '';
    return `<div class="cloud-qr"><div class="cloud-qr-img" aria-hidden="true">${QR.svg(WEB_URL)}</div>
      <div class="cloud-qr-text"><b>${LL('Aufs Handy', 'On your phone')}</b>
        <small>${LL('QR-Code mit der Handy-Kamera scannen und dort mit demselben Konto anmelden. Im Browser-Menü „Zum Startbildschirm hinzufügen“ – dann startet sie wie eine App.', 'Scan the QR code with your phone camera and sign in with the same account. In the browser menu choose “Add to Home screen” – then it starts like an app.')}</small>
        <code>${esc(WEB_URL.replace('https://', ''))}</code>
        <div class="cloud-btns"><button class="btn btn-sm" type="button" data-action="cloud-copy">${icon('copy')}${LL('Link kopieren', 'Copy link')}</button></div></div></div>`;
  }
  const refreshSection = () => { const el = $('#cloud-sec'); if (el) { el.innerHTML = sectionInner(); bindSection(); } };
  function bindSection() {
    const f = $('#cloud-form');
    if (f) bindForm(f, async () => { refreshSection(); if (window.STATIC) location.reload(); else { await sync(true); refreshSection(); } });
  }
  SETTINGS_SECTIONS.unshift({
    tab: 'account',
    html: () => `<div class="field"><span>${LL('Konto & Sync', 'Account & sync')}</span><div id="cloud-sec" class="cloud-sec">${sectionInner()}</div></div>`,
    save: () => {},
  });
  // Formular erst nach dem Öffnen der Einstellungen verbinden
  new MutationObserver(() => { const f = $('#cloud-form'); if (f && !f._bound) { f._bound = true; bindSection(); } })
    .observe(document.getElementById('modal-root'), { childList: true, subtree: true });

  function footHtml() {
    if (!session) return '<span id="cloud-foot" hidden></span>';
    const t = state.error ? LL('Abgleich fehlgeschlagen: ', 'Sync failed: ') + state.error
      : state.busy ? LL('Gleicht ab …', 'Syncing …') : state.at ? `${LL('Konto abgeglichen', 'Account synced')} ${time(state.at)}` : LL('Konto', 'Account');
    return `<button id="cloud-foot" class="foot-link cloud-foot ${state.error ? 'bad' : ''} ${state.busy ? 'busy' : ''}" data-action="settings" data-tab="account" title="${esc(t)}">${icon('cloud')}</button>`;
  }
  SIDEBAR_FOOT.unshift(footHtml);

  Object.assign(ACTIONS, {
    'cloud-sync': async () => { await sync(true); refreshSection(); },
    'cloud-signin': () => openSignIn(),
    'cloud-copy': () => copy(WEB_URL),
    'cloud-out': () => askConfirm({ title: LL('Abmelden?', 'Sign out?'), text: window.STATIC ? (pending ? LL('Es gibt noch nicht gespeicherte Änderungen – sie gehen beim Abmelden verloren.', 'Some changes are not saved yet – they are lost when you sign out.') : LL('Deine Daten bleiben im Konto.', 'Your data stays in your account.')) : LL('Die Daten auf diesem PC bleiben erhalten, werden aber nicht mehr abgeglichen.', 'The data on this PC stays, but is no longer synced.'), ok: LL('Abmelden', 'Sign out'), danger: false }, async () => {
      await signOut();
      if (window.STATIC) { pending = false; localStorage.removeItem(UNSAVED); localStorage.removeItem(CLASH); location.reload(); } else { refreshSection(); render(); }
    }),
  });

  // Start: nach dem Laden der Daten einmal abgleichen bzw. neues Passwort abfragen
  document.addEventListener('DOMContentLoaded', () => redirect.then((err) => {
    const wait = setInterval(() => {
      if (typeof D === 'undefined' || !D) return;
      clearInterval(wait);
      if (err && !window.STATIC) toast(err, { ms: 15000 });
      if (linked) { toast(LL('E-Mail bestätigt – angemeldet als ', 'Email confirmed – signed in as ') + (session?.user?.email || '')); renderSidebar(); }
      localStorage.setItem('poe2c.lang', D.settings.lang || 'en');
      if (recovery) askNewPassword();   // Abgleich erst danach (sonst überdeckt dessen Dialog dieses Fenster)
      else if (!window.STATIC && session) sync();
    }, 200);
  }));

  return {
    get user() { return session?.user || null; },
    ready, hash, pull, pullVersion, save, uploadImage, imgUrl, sync,
    afterSave: () => { if (session && !window.STATIC) schedule(); },
    check: () => { if (session && !window.STATIC && Date.now() - state.at > 45_000) sync(); },
    cache,
    // Feedback (feedback.js): Funktion/Tabelle direkt aufrufen. anon = geht auch ohne Anmeldung
    rpc: async (fn, body = {}, anon = false) => req('/rest/v1/rpc/' + fn, { method: 'POST', body, auth: !anon || !!(await token()) }),
    rest: (path, opt) => req('/rest/v1/' + path, opt),
    proxy: async (params) => req('/functions/v1/poe2-proxy?' + new URLSearchParams(params)),
  };
})();

/** Adresse eines Bild-Anhangs: PC über den lokalen Server (fehlt die Datei → aus dem Konto), Web aus dem Konto */
function imgUrl(file) { return window.STATIC ? CLOUD.imgUrl(file) : `images/${encodeURIComponent(file)}`; }
function imgErr(el) {
  const file = el.dataset.file;
  if (file && !el.dataset.cloud && !window.STATIC && CLOUD.user) { el.dataset.cloud = '1'; el.src = CLOUD.imgUrl(file); return; }
  el.parentElement?.classList.add('missing');
}
const imgSrc = (file) => `src="${esc(imgUrl(file))}" data-file="${esc(file)}" onerror="imgErr(this)"`;
