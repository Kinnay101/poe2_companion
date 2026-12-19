'use strict';
/* Reiter „Guide“ im Build: ein anderer Build (z. B. Mobalytics-Import) als Ziel.
   p.guide = ID dieses Builds (ganz normaler Eintrag der Liste „Builds & Guides“, dort unter „Guides“ – isGuide() in builds.js; darf bei mehreren Builds Ziel sein).
   Ansichten (BUILDS.gv): diff = was fehlt noch, build = Ausrüstung und Gems des Guides, tree = sein Passivbaum,
   darin blau umrandet, was dem eigenen Build noch fehlt; Vorhandenes (TREE.own) ist abgedunkelt. Der Guide wird hier nur angezeigt, nie geändert. */
Object.assign(BUILDS, { gv: 'diff', glv: true, flyNode: null });

/** Guide-Build zu p; ein gelöschter Guide zählt nicht (kommt er per „Rückgängig“ zurück, gilt die Verknüpfung wieder) */
const guideOf = (p) => (p?.guide && D.trees.find((t) => t.id === p.guide && t.id !== p.id)) || null;
/** Der Build, dessen Ausrüstung/Gems gerade zu sehen sind (im Reiter „Guide“ der Guide) */
const shownBuild = () => { const p = curBuild(); return (BUILDS.tab === 'guide' && guideOf(p)) || p; };

/** Aktuelles Level des eigenen Charakters: poe.ninja, Spielprotokoll, „Lv 76“ im Namen */
const ownLevel = (p) => +(p.meta?.src?.lv || buildChar(p)?.level || String(p.name).match(/\bLv\.? ?(\d+)/i)?.[1] || 0) || null;
/** Hat der Guide Level-Bereiche? (Mobalytics: welche Knoten/Gems/Items ab welchem Level) */
const hasLevels = (g) => !!(g.lv && Object.keys(g.lv).length) || (g.skills || []).some((s) => s.lv?.length || s.supports?.some((x) => x.lv?.length)) || Object.values(g.gear || {}).some((it) => it.lv?.length);

/* Item-Werte vergleichen: gewürfelte Mods des Guides gegen die des eigenen Items, gleiche Zeilen zusammengezählt.
   st: ok = mindestens der Wert des Guides, low = gleicher Wert, aber niedriger, sim = etwas Vergleichbares (andere Elementar-Resistenz …), miss = fehlt.
   Nur Werte des Items selbst: Runen zählen nicht und stehen auch nicht da (Wunsch des Nutzers), Implicits stehen nur grau dabei. */
const SIMILAR = [/^\+#% to (fire|cold|lightning) resistance$/, /^#% increased ((armour|evasion|energy shield|runic ward)( rating)?(, | and )?)+$/,
  /^\+# to (maximum )?(armour|evasion|energy shield|runic ward)( rating)?$/, /^\+# to (strength|dexterity|intelligence)$/, /^adds # to # (fire|cold|lightning) damage( to attacks)?$/];
const statValue = (x) => (x.n.length ? x.n.reduce((s, v) => s + v, 0) / x.n.length : 0);   // „Adds 10 to 18“ = Mittelwert
function statLines(mods) {
  const out = new Map();
  for (const t of mods.flatMap((m) => m.t.split('\n'))) {
    const key = modKey(t), old = out.get(key), n = numsOf(t);
    if (!old) { out.set(key, { key, t, n }); continue; }
    old.n = old.n.map((v, i) => Math.round((v + n[i]) * 100) / 100);
    let i = 0;
    old.t = t.replace(/\d+(?:\.\d+)?/g, () => old.n[i++]);
  }
  return [...out.values()];
}
function compareItem(it, me) {
  const goal = statLines((it.mods || []).filter(rolledMod)), mine = statLines((me?.mods || []).filter(rolledMod));
  const rows = goal.map((g) => {
    const i = mine.findIndex((x) => x.key === g.key);
    if (i < 0) return { g, st: 'miss' };
    const m = mine.splice(i, 1)[0], d = Math.round((statValue(m) - statValue(g)) * 100) / 100;
    return { g, m, d, st: d < 0 ? 'low' : 'ok' };
  });
  for (const r of rows) {
    const fam = r.st === 'miss' && SIMILAR.find((re) => re.test(r.g.key));
    const best = fam && mine.filter((x) => fam.test(x.key)).sort((a, b) => statValue(b) - statValue(a))[0];
    if (best) { mine.splice(mine.indexOf(best), 1); r.m = best; r.st = 'sim'; }
  }
  const count = (st) => rows.filter((r) => r.st === st).length;
  return { rows, extra: mine, ok: count('ok'), score: count('ok') + count('low') * .6 + count('sim') * .3 };
}
/** Ringe und Talismane sind austauschbar: so zuordnen, dass möglichst viel zum Guide passt → {Slot im Guide: eigener Slot} */
function pairSlots(p, g, keys) {
  const pair = Object.fromEntries(keys.map((k) => [k, k]));
  for (const group of [['Ring', 'Ring2'], ['Charm1', 'Charm2', 'Charm3']]) {
    const goals = group.filter((k) => keys.includes(k));
    const score = (k, own) => {
      const it = g.gear[k], me = p.gear?.[own];
      if (!me) return 0;
      const same = it.name && String(me.name).toLowerCase() === it.name.toLowerCase();
      return (same ? 10 : 0) + (it.base && it.base === me.base ? 2 : 0) + (it.rarity === 'unique' ? 0 : compareItem(it, me).score) + (k === own ? .01 : 0);
    };
    let best = null;
    const rec = (i, used, sum) => {
      if (i === goals.length) { if (!best || sum > best.sum) best = { sum, used }; return; }
      for (const own of group) if (!used.includes(own)) rec(i + 1, [...used, own], sum + score(goals[i], own));
    };
    rec(0, [], 0);
    goals.forEach((k, i) => { pair[k] = best.used[i]; });
  }
  return pair;
}

function compareGuide(p, g, lvl) {
  const at = (ivs) => inIv(ivs?.length ? ivs : null, lvl || 100);
  const mine = new Set(p.nodes), goal = g.nodes.filter((id) => at(ivOf(g, id)));
  const node = (id) => TREE.nodes?.get(id), big = (id) => ['notable', 'keystone'].includes(node(id)?.k);
  const goalSet = new Set(goal);
  const own = new Map((p.skills || []).map((s) => [s.id, s]));
  const skills = (g.skills || []).filter((s) => at(s.lv)).map((s) => {
    const me = own.get(s.id), have = new Set((me?.supports || []).map((x) => x.id));
    return { id: s.id, has: !!me, text: s.text, supports: (s.supports || []).filter((x) => at(x.lv)).map((x) => ({ id: x.id, has: have.has(x.id) })) };
  });
  const worn = Object.values(p.gear || {}).map((it) => String(it.name || '').toLowerCase()).filter(Boolean);
  const keys = Object.keys(SLOTS).filter((k) => g.gear?.[k] && at(g.gear[k].lv)), pair = pairSlots(p, g, keys);
  const gear = keys.map((k) => {
    const it = g.gear[k], unique = it.rarity === 'unique' && it.name, me = p.gear?.[pair[k]];
    return { k, it, me, own: pair[k], unique: !!unique, has: unique ? worn.includes(it.name.toLowerCase()) : null, cmp: compareItem(unique ? {} : it, me) };
  });
  return {
    total: goal.length, have: goal.filter((id) => mine.has(id)).length,
    todo: goal.filter((id) => big(id) && !mine.has(id)), done: goal.filter((id) => big(id) && mine.has(id)).length,
    extra: p.nodes.filter((id) => big(id) && !goalSet.has(id)), skills, gear,
  };
}

/** Kopfzeile des Reiters (steht in #bp-top, damit sie auch über dem eingebetteten Baum bleibt) */
function guideBar(p) {
  const g = guideOf(p);
  if (!g) return '';
  const tabs = [['diff', L('Was fehlt noch', 'What’s missing')], ['build', L('Ausrüstung und Gems', 'Equipment and gems')], ['tree', L('Passivbaum', 'Passive tree')]];
  const src = g.meta?.src?.url ? g.meta.src : null, link = webLink(g.meta?.link) || (src ? ninjaPage(src.url) : '');
  return `<div class="gd-bar">
    <div class="gd-name"><button data-action="guide-open" data-id="${g.id}" title="${L('Guide im Companion öffnen', 'Open the guide in the Companion')}">${portrait(g, 40)}<span><b>${esc(g.name)}</b><span class="muted small">${variants(g).length > 1 ? '' : g.vn ? `${esc(g.vn)} · ` : ''}${ascName(g)}${g.meta?.author ? ` · ${L('von', 'by')} ${esc(g.meta.author)}` : ''}</span></span>${icon('right')}</button></div>
    <div class="seg">${tabs.map(([k, l]) => `<button class="${BUILDS.gv === k ? 'on' : ''}" data-action="guide-view" data-v="${k}">${l}</button>`).join('')}</div>
    <div class="gd-acts">${link ? `<a class="btn btn-sm" href="${esc(link)}" target="_blank" rel="noopener">${icon('external')}${L('Guide öffnen', 'Open guide')}</a>` : ''}
      ${src ? `<button class="btn btn-sm" data-action="build-refresh" data-id="${g.id}" title="${L('Zuletzt geprüft', 'Last checked')}: ${src.at ? fmtDate(src.at) : '–'}">${icon('refresh')}${L('Aktualisieren', 'Refresh')}</button>
        <label class="toggle bp-auto small" title="${L('Beim Öffnen von poe.ninja aktualisieren, höchstens alle 15 Min. Ausgeschaltet bleibt der Guide auf dem jetzigen Stand.', 'Refresh from poe.ninja when opened, at most every 15 min. Switched off, the guide stays as it is now.')}"><input type="checkbox" data-action="build-auto" data-id="${g.id}" ${src.auto === false ? '' : 'checked'}><span class="knob"></span>${L('Automatisch aktualisieren', 'Update automatically')}</label>`
    : `<button class="btn btn-sm" data-action="guide-update" data-id="${g.id}">${icon('refresh')}${L('Neue Version', 'New version')}</button>`}
      <button class="btn btn-sm btn-ghost" data-action="guide-unlink">${icon('x')}${L('Anderer Guide', 'Change guide')}</button></div>
    ${variantSeg(g, 'guide-variant')}</div>`;
}

function guideChoice(p) {
  const list = D.trees.filter((t) => t.id !== p.id).sort(listOrder);
  const group = (label, l) => (l.length ? `<optgroup label="${label}">${l.map((t) => `<option value="${t.id}">${esc(t.vg && variants(t).length > 1 ? `${t.name} – ${t.vn}` : t.name)}</option>`).join('')}</optgroup>` : '');
  return `<div class="empty bp-atlas-choice"><strong>${L('Noch kein Guide für diesen Build', 'No guide for this build yet')}</strong>
    ${L('Füge den Build hinzu, dem du folgst. Dann siehst du hier dein Ziel und was dir noch fehlt: Passivbaum, Gems und Ausrüstung. Bei Mobalytics: Guide öffnen, „Download Build File“ klicken und die Datei hier importieren.',
      'Add the build you are following. You then see your goal here and what you are still missing: passive tree, gems and equipment. On Mobalytics: open the guide, click “Download Build File” and import the file here.')}
    <div class="bp-atlas-row"><button class="btn btn-primary" data-action="guide-import">${icon('download')}${L('Guide importieren', 'Import guide')}</button>
      ${list.length ? `<span class="muted">${L('oder', 'or')}</span><select class="select" id="gd-pick">${group('Guides', list.filter(isGuide))}${group('Builds', list.filter((t) => !isGuide(t)))}</select>
        <button class="btn" data-action="guide-link">${L('Verknüpfen', 'Link')}</button>` : ''}</div></div>`;
}

const gdMark = (ok) => `<span class="gd-mark ${ok ? 'ok' : 'no'}" title="${ok ? L('Hast du schon', 'You have this') : L('Fehlt noch', 'Still missing')}">${icon(ok ? 'check' : 'plus')}</span>`;

const GD_STATES = () => [['ok', L('erreicht', 'reached')], ['low', L('zu niedrig', 'too low')], ['sim', L('ähnlicher Wert', 'similar stat')], ['miss', L('fehlt', 'missing')], ['extra', L('zusätzlich', 'extra')]];
/** Eine Zeile der Ausrüstung: links der Guide, rechts das eigene Item, gleiche Werte nebeneinander */
function gearRow({ k, it, me, own, has, cmp }) {
  const head = (x) => `<b class="r-${x.rarity || 'normal'}">${esc(x.name || x.base || '')}</b>${x.name && x.base ? `<small>${esc(x.base)}</small>` : ''}`;
  const line = (left, right) => `<div class="gd-line"><span>${left}</span><span>${right}</span></div>`;
  const stat = (r) => (!me ? '' : r.st === 'miss' ? `<span class="gs-miss">${L('fehlt', 'missing')}</span>`
    : `<span class="gs-${r.st}">${esc(r.m.t)}${r.st === 'sim' ? ` <em>${L('ähnlich', 'similar')}</em>` : r.d ? ` <em>${r.d > 0 ? '+' : '−'}${fmtNum(Math.abs(r.d))}</em>` : ''}</span>`);
  const fixed = (me?.mods || []).filter((m) => !rolledMod(m) && m.k !== 'rune' && m.k !== 'flavour' && !/^Bonded:/i.test(m.t));
  const tag = { implicit: 'implicit', corrupt: L('verderbt', 'corrupted') };
  return `<div class="gd-row"><span class="muted small">${esc(slotLabel(k))}</span><div class="gd-cmp">
    <div class="gd-line head"><div>${has == null ? '' : gdMark(has)}<div>${head(it)}</div>${has ? '' : tradeButton(it, true)}</div>
      <div>${me ? `<div>${head(me)}${own !== k ? `<small class="muted">${esc(slotLabel(own))}</small>` : ''}</div>${cmp.rows.length ? `<span class="bp-count" title="${L('So viele Werte des Guides erreichst du', 'How many of the guide’s stats you reach')}">${cmp.ok}/${cmp.rows.length}</span>` : ''}` : `<span class="muted">${L('Nichts angelegt', 'Nothing equipped')}</span>`}</div></div>
    ${cmp.rows.map((r) => line(esc(r.g.t), stat(r))).join('')}
    ${cmp.extra.map((x) => line('', `<span class="gs-extra">${esc(x.t)}</span>`)).join('')}
    ${fixed.map((m) => line('', `<span class="gs-extra">${esc(m.t)}${tag[m.k] ? ` <em>${tag[m.k]}</em>` : ''}</span>`)).join('')}
    ${it.note ? line(`<span class="gd-note">${esc(it.note)}</span>`, '') : ''}</div></div>`;
}

function guideDiff(p, g) {
  if (!TREE.nodes || planLine(g) !== TREE.line) return TREE.error ? `<div class="empty">${L('Der Passivbaum des Guides konnte nicht geladen werden', 'The guide’s passive tree could not be loaded')}: ${esc(TREE.error)}</div>` : `<div class="empty"><span class="spinner"></span>${L('Lade …', 'Loading …')}</div>`;
  const me = ownLevel(p), levels = hasLevels(g) && me, lvl = levels && BUILDS.glv ? me : null;
  const c = compareGuide(p, g, lvl);
  const gemsHave = c.skills.filter((s) => s.has).length, sup = c.skills.flatMap((s) => s.supports), uni = c.gear.filter((x) => x.unique);
  const bar = (label, have, total) => total ? `<div class="gd-stat"><div><span>${label}</span><b>${have}/${total}</b></div><div class="gd-prog"><i style="width:${Math.round(100 * have / total)}%"></i></div></div>` : '';
  const nodeBtn = (id) => { const n = TREE.nodes.get(id); return `<button class="gd-node k-${n.k}" data-action="guide-node" data-id="${id}" title="${esc((n.s || []).join('\n'))}">${esc(n.n || id)}${lvText(ivOf(g, id))}</button>`; };
  const other = [];
  if (planClass(p).idx !== planClass(g).idx || p.asc !== g.asc) other.push(L(`Der Guide ist für ${ascName(g)}, dein Build ist ${ascName(p)}.`, `The guide is for ${ascName(g)}, your build is ${ascName(p)}.`));
  if (planLine(p) !== planLine(g)) other.push(L(`Der Guide nutzt den Baum ${esc(lineLabel(planLine(g)))}, dein Build den Baum ${esc(lineLabel(planLine(p)))}.`, `The guide uses the ${esc(lineLabel(planLine(g)))} tree, your build the ${esc(lineLabel(planLine(p)))} tree.`));
  const stats = c.gear.reduce((s, x) => [s[0] + x.cmp.ok, s[1] + x.cmp.rows.length], [0, 0]);
  return `<div class="gd">
    ${other.map((t) => `<p class="cr-weights">${icon('activity')}<span>${t}</span></p>`).join('')}
    ${levels ? `<div class="gd-lv"><span class="muted small">${L('Vergleichen mit', 'Compare with')}</span><div class="seg"><button class="${BUILDS.glv ? 'on' : ''}" data-action="guide-level" data-v="1">${L(`Guide bei Level ${me}`, `Guide at level ${me}`)}</button><button class="${BUILDS.glv ? '' : 'on'}" data-action="guide-level" data-v="">${L('Fertiger Build', 'Final build')}</button></div></div>` : ''}
    <div class="gd-stats">${bar(L('Passivbaum', 'Passive tree'), c.have, c.total)}${bar('Skills', gemsHave, c.skills.length)}${bar('Supports', sup.filter((s) => s.has).length, sup.length)}${bar('Uniques', uni.filter((x) => x.has).length, uni.length)}${bar(L('Item-Werte', 'Item stats'), ...stats)}</div>
    <div class="gd-cols">
      <section><h3>${L('Passivbaum: fehlt noch', 'Passive tree: still missing')} <span class="bp-count">${c.todo.length}</span></h3>
        ${c.todo.length ? `<div class="gd-nodes">${c.todo.map(nodeBtn).join('')}</div><p class="muted small">${L('Klick zeigt den Knoten im Baum des Guides.', 'Click to show the node in the guide’s tree.')}</p>`
          : `<p class="muted">${c.total ? L('Alle wichtigen Knoten des Guides hast du schon.', 'You already have all key nodes of the guide.') : L('Der Guide enthält keinen Passivbaum.', 'The guide has no passive tree.')}</p>`}
        ${c.extra.length && c.total ? `<h4>${L('Hast du, aber nicht im Guide', 'You have these, the guide doesn’t')}</h4><div class="gd-nodes dim">${c.extra.map((id) => `<span class="gd-node" title="${esc((TREE.nodes.get(id).s || []).join('\n'))}">${esc(TREE.nodes.get(id).n || id)}</span>`).join('')}</div>` : ''}</section>
      <section><h3>Gems</h3>${c.skills.length ? c.skills.map((s) => { const d = gemData(s.id); return `<div class="gd-skill ${s.has ? '' : 'miss'}">
          <div class="gd-gem" data-gem="${esc(s.id)}">${gdMark(s.has)}${gemImg(d)}<b>${esc(d.n)}</b></div>
          ${s.supports.length ? `<div class="gd-sups">${s.supports.map((x) => `<span class="gd-gem ${x.has ? '' : 'miss'}" data-gem="${esc(x.id)}">${gdMark(x.has)}${esc(gemData(x.id).n)}</span>`).join('')}</div>` : ''}
          ${s.text ? `<p class="muted small">${esc(s.text)}</p>` : ''}</div>`; }).join('') : `<p class="muted">${L('Der Guide enthält keine Gems.', 'The guide has no gems.')}</p>`}</section>
    </div>
    <section><h3>${L('Ausrüstung', 'Equipment')}</h3>${c.gear.length ? `${stats[1] ? `<p class="gd-key">${GD_STATES().map(([st, l]) => `<span class="gs-${st}"><i></i>${l}</span>`).join('')}</p>` : ''}
      <div class="gd-gear"><div class="gd-row head"><span></span><div class="gd-line"><span>${L('Ziel laut Guide', 'Goal from the guide')}</span><span>${L('Trägst du', 'You wear')}</span></div></div>
      ${c.gear.map(gearRow).join('')}</div>` : `<p class="muted">${L('Der Guide enthält keine Ausrüstung.', 'The guide has no equipment.')}</p>`}</section>
  </div>`;
}

/** Ausrüstung, Gems und Texte des Guides (nur ansehen) */
function guideBuild(g) {
  const notes = [['gearNotes', L('Notizen zur Ausrüstung', 'Equipment notes')], ['gemNotes', L('Notizen zu den Gems', 'Gem notes')], ['notes', L('Allgemeine Notizen', 'General notes')]]
    .filter(([k]) => typeof g[k] === 'string' && g[k].trim()).map(([k, t]) => `<h3>${t}</h3><p class="bp-desc">${esc(g[k])}</p>`).join('');
  return `<div class="bp-ovwrap"><div class="bp-ov">
    <section class="bp-ov-full" id="bp-gear"><h3>${L('Ausrüstung', 'Equipment')}</h3>${gearTab(g)}</section>
    <section class="bp-ov-full"><h3>Gems${g.skills?.length ? ` <span class="bp-count">${g.skills.length}</span>` : ''}</h3>${gemsTab(g)}</section>
    ${g.meta?.desc || notes ? `<section class="bp-ov-full">${g.meta?.desc ? `<h3>${L('Beschreibung', 'Description')}</h3><p class="bp-desc">${esc(g.meta.desc)}</p>` : ''}${notes}</section>` : ''}</div></div>`;
}

function guideTab(p) {
  const g = guideOf(p);
  // Trade-Knöpfe im Vergleich brauchen die Mod-Stufen
  if (g && BUILDS.gv !== 'build') needTiers(Object.values(g.gear || {}).filter((it) => it.rarity !== 'unique')).then((fresh) => { if (fresh && view.type === 'builds' && view.id === p.id && BUILDS.tab === 'guide') renderBuilds(); });
  return !g ? guideChoice(p) : BUILDS.gv === 'build' ? guideBuild(g) : guideDiff(p, g);
}

function linkGuide(p, id) {
  p.guide = id; p.updated = now();
  const g = guideOf(p);
  if (g && g.isGuide == null && !g.guide) g.isGuide = true;   // steht ab jetzt unter „Guides“
  BUILDS.gv = 'diff'; BUILDS.slot = null;
}

Object.assign(ACTIONS, {
  'guide-view': (a) => { BUILDS.gv = a.dataset.v; BUILDS.slot = null; renderBuilds(); },
  'guide-level': (a) => { BUILDS.glv = !!a.dataset.v; renderBuilds(); },
  'guide-import': () => openImport({ guideFor: view.id }),
  'guide-open': (a) => {
    BACK.leave();
    const n = NAV.builds, st = n?.list[n.i];
    if (st) {   // „Zurück“ führt wieder in diesen Reiter, auch wenn der Guide früher schon im Verlauf stand
      st.sub = { ...st.sub, tab: 'guide' };
      n.list = n.list.slice(0, n.i + 1).filter((x) => x.view.id !== a.dataset.id);
      n.i = n.list.length - 1;
    }
    BUILDS.tab = 'overview'; BUILDS.edit = null; BUILDS.slot = null; setView({ type: 'builds', id: a.dataset.id });
  },
  'guide-update': (a) => openImport({ replace: a.dataset.id }),
  'guide-variant': (a) => {   // andere Variante desselben Guides als Ziel
    const p = curBuild();
    if (!p || p.guide === a.dataset.id) return;
    p.guide = a.dataset.id; p.updated = now(); BUILDS.slot = null; persist(); renderBuilds();
  },
  'guide-link': () => { const p = curBuild(); linkGuide(p, $('#gd-pick').value); persist(); renderBuilds(); },
  'guide-unlink': () => {
    const p = curBuild(), old = p.guide;
    keepGuide(p); delete p.guide; p.updated = now(); persist(); renderBuilds();
    toast(L('Verknüpfung gelöst – der Guide bleibt unter „Guides“.', 'Unlinked – the guide stays under “Guides”.'), { label: L('Rückgängig', 'Undo'), fn: () => { const b = D.trees.find((t) => t.id === p.id); if (b) { b.guide = old; persist(); renderBuilds(); } } });
  },
  'guide-node': (a) => { BUILDS.flyNode = a.dataset.id; BUILDS.gv = 'tree'; renderBuilds(); },
});
