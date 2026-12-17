/* PoE2 Companion – Zurück-Geste in der Handy-/Web-Version (Wischen vom Rand, Zurück-Taste am Android).
   Nur dort (STATIC): Jeder Schritt in der App bekommt einen Eintrag im Browser-Verlauf, „Zurück“ geht der Reihe nach durch alle
   gesehenen Seiten (über Bereiche hinweg, anders als die Pfeile oben). Liegt etwas darüber (Dialog, Menü, Info-Feld, Vollbild,
   Suche), schließt „Zurück“ erst das. Ganz unten liegt ein leerer Eintrag (hi 0): er fängt die Geste auch auf der ersten Seite ab,
   sodass ein offener Dialog nicht die App beendet. Die App am PC benutzt weiter nur NAV (app.js).
   H.list[hi] = {view, sub, tags, top}; history.state.hi = Platz in der Liste; steht in sessionStorage → übersteht Neuladen. */
const BACK = (() => {
  const KEY = 'poe2c.hist', H = { list: [null], i: 0 };
  let on = false, busy = false, again = false, left = false, timer = 0;
  const now_ = () => ({ view, sub: PAGES[view.type]?.navGet?.() ?? null });
  const key = (s) => s && JSON.stringify([s.view, s.sub && { ...s.sub, tab: undefined }]);   // der Reiter eines Builds ist kein eigener Schritt
  const store = () => { try { sessionStorage.setItem(KEY, JSON.stringify(H)); } catch { /* voll */ } };

  /** history.go() wirkt erst später: bis dahin keine neuen Einträge setzen, danach nachholen */
  function settle() { clearTimeout(timer); busy = false; if (again) { again = false; sync(); } }
  function travel(n) { busy = true; clearTimeout(timer); timer = setTimeout(settle, 1000); history.go(n); }

  /** Vor dem Verlassen einer Seite: Tag-Filter, Scroll-Stand und Build-Reiter für den Rückweg merken */
  function leave() {
    const s = H.list[H.i];
    if (!on || left || !s) return;
    left = true;
    s.tags = [...tagFilter]; s.top = $('#content').scrollTop;
    if (view.type === 'builds' && view.id) s.sub = { ...s.sub, tab: BUILDS.tab };
  }
  /** Nach jedem Schritt: neuer Eintrag – oder zurück, wenn man wieder auf der Seite davor ist (Pfeil in der App) */
  function sync() {
    if (!on) return;
    if (busy) { again = true; return; }
    const cur = now_(), k = key(cur);
    left = false;
    if (key(H.list[H.i]) === k) return;
    if (H.i > 1 && key(H.list[H.i - 1]) === k) { H.i--; store(); travel(-1); return; }
    H.list = [...H.list.slice(0, H.i + 1), cur]; H.i++;
    history.pushState({ view, hi: H.i }, '');
    store();
  }

  /** Oberste Ebene schließen; false = es liegt nichts über der Seite */
  function closeTop() {
    if (popEl) { closePop(); return true; }
    const ask = $('.modal-ask');
    if (ask) { $('[data-ask="stay"]', ask).click(); return true; }
    if (modalOpen()) { leaveModal(); return true; }
    if ($('#sidebar').classList.contains('open')) { sideOpen(false); return true; }
    const info = $('.tree-info-x');
    if (info) { info.click(); return true; }
    if (treeIsFull()) { ACTIONS['tree-full'](); return true; }
    if ($('#atlas-overlay')) { closeEntryAtlas(); return true; }
    if (query) { query = ''; $('#search').value = ''; $('#search').blur(); render(); return true; }
    return false;
  }

  function show(s) {
    view = s.view; tagFilter = s.tags || []; tagsOpen = false;
    if (s.sub != null) PAGES[view.type]?.navSet?.(s.sub);
    render();
    $('#content').scrollTop = s.top || 0;
    const a = NAV[navArea()], k = key(now_()), j = a ? a.list.findIndex((x) => key(x) === k) : -1;   // Pfeile oben stehen dann auf demselben Schritt
    H.list[H.i] = { ...s, ...now_() };   // falls es die Kategorie nicht mehr gibt, zeigt render() die Übersicht
    if (j >= 0) { a.i = j; navSave(); navButtons(); } else navPush();
  }

  function onPop(ev) {
    if (busy) { settle(); return; }
    const hi = ev.state?.hi;
    if (hi == null || hi === H.i) return;
    if (closeTop()) { travel(H.i - hi); return; }   // Ebene geschlossen, Seite bleibt → Eintrag wieder nach vorn holen
    leave(); left = false;
    H.i = hi; store();
    if (H.list[hi]) { show(H.list[hi]); store(); return; }
    navSave();
    if (/Android/i.test(navigator.userAgent)) toast(L('Nochmal zurück schließt die App.', 'Go back again to close the app.'));
  }

  function init() {
    if (!window.STATIC) return;
    on = true;
    let old = null;
    try { old = JSON.parse(sessionStorage.getItem(KEY)); } catch { /* neu anfangen */ }
    const hi = history.state?.hi;
    if (hi != null && old?.list?.length > hi) { H.list = old.list; H.i = hi; }
    else history.replaceState({ view, hi: 0 }, '');
    window.addEventListener('popstate', onPop);
    // steht man ganz unten, legt der nächste Tipp wieder einen Eintrag an (ohne Tipp würde Android ihn überspringen)
    document.addEventListener('click', () => { if (H.i === 0 && !busy) sync(); }, true);
  }
  return { init, leave, sync };
})();
