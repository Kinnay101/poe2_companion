'use strict';
/* Craft-Rechner: Mods einer Item-Klasse (poe2db, mit Gewichtungen), Ziel festlegen, aktuelles Item eintragen
   und für jeden möglichen nächsten Schritt (Währung + Omen) die Chance berechnen.
   Gewichtungen sind Schätzungen der Community – die Spieldateien von PoE2 enthalten keine. */
(() => {
  const C = { page: null, cat: null, base: null, choose: false, mode: 'calc', data: null, error: null, loading: false, groups: [], tiers: [],
    ilvl: 82, cap: 3, rarity: 'normal', mods: [], des: null, corrupt: false, targets: {}, open: new Set(), q: '', all: false, prices: null, rune: '', frac: null, crafted: null, catal: '', plan: null,
    sim: { steps: [], runs: 1000, baseCost: 0 }, simRes: null, simRun: null,
    adv: false, basePrice: 5, clean: [0, 0, 0], edited: false, unknown: [], texts: {}, sOpen: '', sWay: 'mine', quick: null, quickSig: '' };   // einfache Ansicht
  const STORE = 'poe2c-craft';
  // Höchstzahl Präfixe/Suffixe: selten 3/3, Juwelen nur 2/2 (C.cap, gesetzt in prepare). „any“ = Vaal auf Juwel ignoriert die Grenze.
  const MAX = { normal: [0, 0], magic: [1, 1], get rare() { return [C.cap, C.cap]; }, any: [3, 3] };
  const RAR = { normal: ['Normal', 'Normal'], magic: ['Magisch', 'Magic'], rare: ['Selten', 'Rare'] };
  // Spezial-Runen: solange sie gesockelt sind, rollen zusätzliche Mod-Pools (poe2db: decay/marksman)
  const RUNES = { decay: { name: "Katla's Gloom", pool: 'Decay' }, marksman: { name: "Kolr's Hunt", pool: 'Marksman' },
    soul: { name: "Medved's Tending", pool: 'Soul' }, destruction: { name: "Thrud's Might", pool: 'Destruction' },
    chronomancy: { name: "Uhtred's Sidereus", pool: 'Chronomancy' }, berserking: { name: "Vorana's Carnage", pool: 'Berserking' } };
  // Desecrated (Knochen → am Well of Souls aufdecken, 1 von 3 Optionen) und Corrupted (Vaal Orb → Verzauberung):
  // eigene Mod-Pools, rollen nie zufällig. Verzauberungen haben in den Daten Feld 1 = 5.
  const LORDS = { ulaman: 'Omen of the Sovereign', amanamu: 'Omen of the Liege', kurgal: 'Omen of the Blackblooded' };
  const BONES = [['g', 'Gnawed', { max: 64 }], ['p', 'Preserved', {}], ['a', 'Ancient', { min: 40 }]];
  /** Knochen-Sorte der aktuellen Item-Klasse (Rib = Rüstung, Jawbone = Waffe/Köcher, Collarbone = Schmuck, Cranium = Juwel) */
  const boneKind = () => {
    const c = findCat(C.page)?.id;
    if (['body', 'boots', 'gloves', 'helmet'].includes(c)) return 'Rib';
    if (c === 'offhand') return C.page === 'Quivers' ? 'Jawbone' : 'Rib';
    if (c === 'one' || c === 'two') return 'Jawbone';
    return c === 'jewellery' ? 'Collarbone' : c === 'jewel' ? 'Cranium' : null;
  };
  const lordsHere = () => (['Jawbone', 'Collarbone'].includes(boneKind()) ? Object.keys(LORDS).filter((l) => C.tiers.some((t) => t.pool === 'desecrated' && t.tags.includes(l))) : []);
  // Bloodvials (1.0, Liga Conquerors of Wraeclast): ersetzen einen Suffix nach Wahl durch einen Bloodmark-Mod („of Blood“)
  // Eldra = Rüstung/Gürtel, Komaki = Waffe/Köcher, Rithva = Ring/Amulett (Sevira = Amulett/Gürtel, gleicher Pool)
  const bloodVial = () => {
    const c = findCat(C.page)?.id;
    if (['body', 'boots', 'gloves', 'helmet'].includes(c) || C.page === 'Belts') return 'Bloodvial of Eldra';
    if (c === 'one' || c === 'two' || C.page === 'Quivers') return 'Bloodvial of Komaki';
    return ['Amulets', 'Rings'].includes(C.page) ? 'Bloodvial of Rithva' : null;
  };
  // Genesis Tree (Breach): Wombgifts „gebären“ dort Ringe und Gürtel; mit den passenden Knoten können diese Minion-/Caster-Mods haben,
  // die normale Währung nie würfelt. Annahmen: 4 Mods wie bei der Orb of Alchemy, Gewichtung 1000 pro Stufe.
  const GENESIS = { breach_minion: 'Minion', breach_caster: 'Caster' };
  const wombgift = () => ({ Rings: 'Signet Wombgift', Belts: 'Banded Wombgift' }[C.page] || null);
  const GEN_MODS = 4;
  const genTarget = () => Object.keys(C.targets).some((k) => GENESIS[C.groups.find((g) => g.key === k)?.pool]);
  const isBlood = (i) => T(i).pool === 'bloodmark';
  const sideTag = (t) => (t.gen === 1 ? 'P' : t.gen === 2 ? 'S' : t.gen === 6 ? 'V+' : 'V');
  // Orb of Sacrifice (Atziri): verbessert die Vaal-Verzauberung eines seltenen, corrupted Items und entfernt einen zufälligen Mod – je Item-Art eine Sorte
  const SACRIFICE = { Jawbone: "Yaomac's Orb of Sacrifice", Rib: "Kopec's Orb of Sacrifice", Collarbone: "Kamasa's Orb of Sacrifice", Cranium: "Yugul's Orb of Sacrifice" };
  // Katalysatoren (Ring/Amulett, „Refined“ für Juwelen): Omen of Catalysing Exaltation verbraucht die Qualität und macht Mods mit passendem Tag
  // wahrscheinlicher. Annahme: 20 % Qualität = Gewicht × 5 (poe2wiki), Qualität wird dabei verbraucht.
  const CATALYSTS = { life: ['Flesh', ['life']], mana: ['Neural', ['mana']], defences: ['Carapace', ['armour', 'evasion', 'energy shield', 'defences']],
    physical: ["Uul-Netol's", ['physical']], fire: ["Xoph's", ['fire']], cold: ["Tul's", ['cold']], lightning: ["Esh's", ['lightning']], chaos: ["Chayula's", ['chaos']],
    attack: ['Reaver', ['attack']], caster: ['Sibilant', ['caster']], speed: ['Skittering', ['speed']], attribute: ['Adaptive', ['attribute']], minion: ['Necrotic', ['minion']] };
  const CAT_MULT = 5;
  const catHere = () => ['Rings', 'Amulets'].includes(C.page) || findCat(C.page)?.id === 'jewel';
  const catHit = (g) => !!C.catal && CATALYSTS[C.catal]?.[1].some((x) => g.tags.some((t) => t.toLowerCase() === x));
  const catName = () => (C.catal ? `${findCat(C.page)?.id === 'jewel' ? 'Refined ' : ''}${CATALYSTS[C.catal][0]} Catalyst` : '');

  /* ---------------------------------------------------------- Auswahl: Gruppe → Klasse → Grundtyp
     Grundtypen aus der Item-Liste (RePoE): [Name, Klasse, Bild, B, H, Attribut, Drop-Level, Werte, Level].
     Jede Klasse gehört zu einer Mod-Seite von poe2db. */
  const ATTRS = ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'];
  const attrLabel = (a) => a.split('_').map((x) => x.toUpperCase()).join('/');
  const byAttr = (cls, page, de, en, extra = []) => [...ATTRS, ...extra].map((a) => ({ page: `${page}_${a}`, de: `${de} (${attrLabel(a)})`, en: `${en} (${attrLabel(a)})`, match: (b) => b[1] === cls && b[5] === a }));
  const one = (page, cls, de, en) => ({ page, de, en, match: (b) => b[1] === cls });
  const CATS = [
    { id: 'body', de: 'Körperrüstung', en: 'Body Armour', classes: byAttr('Body Armour', 'Body_Armours', 'Körperrüstung', 'Body Armour', ['str_dex_int']) },
    { id: 'boots', de: 'Stiefel', en: 'Boots', classes: byAttr('Boots', 'Boots', 'Stiefel', 'Boots') },
    { id: 'gloves', de: 'Handschuhe', en: 'Gloves', classes: byAttr('Gloves', 'Gloves', 'Handschuhe', 'Gloves') },
    { id: 'helmet', de: 'Helm', en: 'Helmet', classes: byAttr('Helmet', 'Helmets', 'Helm', 'Helmet') },
    { id: 'offhand', de: 'Nebenhand', en: 'Offhand', classes: [
      // seit 1.0 eigene Klassen: Tower Shield (STR), Targe (STR/DEX), Crest Shield (STR/INT) – vorher „Shield“ + Attribut
      one('Tower_Shields', 'TowerShield', 'Turmschilde', 'Tower Shields'), one('Targes', 'Targe', 'Tartschen', 'Targes'),
      one('Crest_Shields', 'CrestShield', 'Wappenschilde', 'Crest Shields'),
      one('Bucklers', 'Buckler', 'Buckler', 'Buckler'), one('Foci', 'Focus', 'Fokus', 'Focus'), one('Quivers', 'Quiver', 'Köcher', 'Quiver')] },
    { id: 'one', de: 'Einhandwaffe', en: 'One-Handed Weapon', classes: [
      one('Claws', 'Claw', 'Klauen', 'Claws'), one('Daggers', 'Dagger', 'Dolche', 'Daggers'), one('Wands', 'Wand', 'Zauberstäbe', 'Wands'),
      one('One_Hand_Swords', 'One Hand Sword', 'Einhandschwerter', 'One Hand Swords'), one('One_Hand_Axes', 'One Hand Axe', 'Einhandäxte', 'One Hand Axes'),
      one('One_Hand_Maces', 'One Hand Mace', 'Einhandkeulen', 'One Hand Maces'), one('Sceptres', 'Sceptre', 'Zepter', 'Sceptres'),
      one('Spears', 'Spear', 'Speere', 'Spears'), one('Flails', 'Flail', 'Flegel', 'Flails')] },
    { id: 'two', de: 'Zweihandwaffe', en: 'Two-Handed Weapon', classes: [
      one('Bows', 'Bow', 'Bögen', 'Bows'), one('Crossbows', 'Crossbow', 'Armbrüste', 'Crossbows'), one('Staves', 'Staff', 'Stäbe', 'Staves'),
      one('Quarterstaves', 'Warstaff', 'Kampfstäbe', 'Quarterstaves'), one('Two_Hand_Swords', 'Two Hand Sword', 'Zweihandschwerter', 'Two Hand Swords'),
      one('Two_Hand_Axes', 'Two Hand Axe', 'Zweihandäxte', 'Two Hand Axes'), one('Two_Hand_Maces', 'Two Hand Mace', 'Zweihandkeulen', 'Two Hand Maces'),
      one('Traps', 'TrapTool', 'Fallen', 'Traps'), one('Talismans', 'Talisman', 'Talismane', 'Talismans')] },
    { id: 'jewellery', de: 'Schmuck', en: 'Jewellery', classes: [one('Amulets', 'Amulet', 'Amulette', 'Amulets'), one('Rings', 'Ring', 'Ringe', 'Rings'), one('Belts', 'Belt', 'Gürtel', 'Belts')] },
    { id: 'jewel', de: 'Juwel', en: 'Jewel', classes: ['Ruby', 'Emerald', 'Sapphire', 'Diamond', 'Time-Lost Ruby', 'Time-Lost Emerald', 'Time-Lost Sapphire', 'Time-Lost Diamond']
      .map((n) => ({ page: n.replace(/ /g, '_'), de: n, en: n, match: (b) => b[1] === 'Jewel' && b[0] === n })) },
    { id: 'flask', de: 'Fläschchen', en: 'Flask', classes: [one('Life_Flasks', 'LifeFlask', 'Lebensfläschchen', 'Life Flasks'), one('Mana_Flasks', 'ManaFlask', 'Manafläschchen', 'Mana Flasks')] },
    { id: 'charm', de: 'Charm', en: 'Charm', classes: [one('Charms', 'UtilityFlask', 'Charms', 'Charms')] },
  ];
  // für den Datencheck: deckt das Crafting diesen Grundtyp ab?
  window.CRAFT_COVERS = (b) => CATS.some((c) => c.classes.some((k) => k.match(b)));
  // für die Item-Ansicht der Builds: Seite mit den Mod-Stufen dieses Grundtyps
  window.CRAFT_PAGE = (b) => CATS.flatMap((c) => c.classes).find((k) => k.match(b))?.page || '';
  const basesOf = (cl) => (ITEMDB?.bases || []).filter(cl.match).sort((a, b) => a[6] - b[6] || a[0].localeCompare(b[0]));
  const findCat = (page) => CATS.find((c) => c.classes.some((k) => k.page === page));
  const findClass = (page) => findCat(page)?.classes.find((k) => k.page === page);
  const PROPS = { armour: ['Rüstung', 'Armour'], evasion: ['Ausweichen', 'Evasion'], energy_shield: ['Energieschild', 'Energy Shield'], ward: ['Runenschutz', 'Runic Ward'], block: ['Block', 'Block'] };

  /* ---------------------------------------------------------- Laden */
  // Seiten, die poe2db umbenannt hat (1.0: Schilde je Klasse statt je Attribut) – alte Stände/Abläufe umschreiben
  const OLD_PAGES = { Shields_str: 'Tower_Shields', Shields_str_dex: 'Targes', Shields_str_int: 'Crest_Shields' };
  const newPage = (p) => OLD_PAGES[p] || p;
  function restore() {
    try { Object.assign(C, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* egal */ }
    C.page = newPage(C.page);
    if (C.page && !findClass(C.page)) { C.page = null; C.cat = null; C.base = null; }
  }
  function save() {
    localStorage.setItem(STORE, JSON.stringify({ page: C.page, cat: C.cat, base: C.base, mode: C.mode, flowId: C.flowId, ilvl: C.ilvl, rarity: C.rarity, mods: C.mods, des: C.des, frac: C.frac, crafted: C.crafted, catal: C.catal, corrupt: C.corrupt, targets: C.targets, sim: C.sim, rune: C.rune, adv: C.adv, basePrice: C.basePrice, clean: C.clean, edited: C.edited, unknown: C.unknown, texts: C.texts }));
  }

  async function loadPage(page) {
    C.page = page; C.data = null; C.error = null; C.loading = true; render();
    try {
      const r = await fetch('api/craft?page=' + encodeURIComponent(page));
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      if (C.page !== page) return;
      prepare(j);
    } catch (err) {
      if (C.page !== page) return;   // inzwischen eine andere Klasse gewählt
      C.error = err.message;
    }
    C.loading = false; save(); render();
  }

  const template = (t) => t.replace(/\((-?[\d.]+)–(-?[\d.]+)\)|-?\d+(\.\d+)?/g, '#');

  function prepare(j) {
    C.data = j; C.simActs = null;   // Aktionen gehören zu den alten Daten
    const byKey = new Map();
    C.tiers = j.mods.map(([gen, lvl, w, fam, text, name, tags, pool = ''], i) => {
      const key = `${gen}|${fam}|${template(text)}`;
      const t = { i, gen, lvl, w, fam: fam.split('|'), text, name, tags, key, pool, est: !!GENESIS[pool] };
      if (!byKey.has(key)) byKey.set(key, { key, gen, fam: t.fam, tiers: [], tags, pool });
      byKey.get(key).tiers.push(t);
      return t;
    });
    // Essenzen: garantierter Mod – gleiche Stufe wie ein normaler Mod oder eigener (nur per Essenz)
    C.essences = (j.essences || []).map(([gen, lvl, fam, text, name, pf]) => {
      let t = C.tiers.find((x) => x.gen === gen && x.text === text);
      if (!t) {
        const key = `${gen}|${fam}|${template(text)}`;
        t = { i: C.tiers.length, gen, lvl, w: 0, fam: fam.split('|'), text, name, tags: [], key, essOnly: true };
        C.tiers.push(t);
        if (!byKey.has(key)) byKey.set(key, { key, gen, fam: t.fam, tiers: [], tags: [] });
        byKey.get(key).tiers.push(t);
      }
      // perfect = entfernt einen zufälligen Mod und fügt den garantierten hinzu (Perfect, Corrupted Essences, Alloys)
      // crafted = Liquid Emotions (Juwelen) und Essence of the Breach: höchstens ein Crafted-Mod pro Item; frac = zusätzlich gleich fractured
      return { name, tier: t, alts: [t], perfect: pf != null ? !!pf : /^Perfect/.test(name), crafted: pf >= 2, frac: pf === 3, emo: pf >= 2 && /Liquid/.test(name) };
    });
    // Manche Emotions haben zwei Fassungen (Präfix/Suffix) → eine Aktion mit beiden Möglichkeiten
    C.emotions = [];
    for (const e of C.essences.filter((x) => x.emo)) {
      const same = C.emotions.find((x) => x.name === e.name);
      if (same) same.alts.push(e.tier); else C.emotions.push(e);
      e.tier.emo = [...(e.tier.emo || []), e.name];
      const m = e.tier.text.match(/^\+1 (Prefix|Suffix) Modifiers? allowed$/i);
      if (m) e.tier.extra = m[1].toLowerCase() === 'prefix' ? 1 : 2;   // Contempt: ein Platz mehr auf der anderen Seite
    }
    C.essences = C.essences.filter((x) => !x.emo);
    C.hasExtra = C.tiers.some((t) => t.extra);
    C.hasCrafted = C.emotions.length > 0 || C.essences.some((e) => e.crafted);
    const est = j.est || {}, estAll = [...(est.same || []), ...(est.fam || []), ...(est.none || [])];
    for (const i of estAll) C.tiers[i].est = true;   // Gewichtung fehlt bei poe2db, ergänzt in craftdb.py
    C.groups = [...byKey.values()];
    for (const g of C.groups) {
      g.tiers.sort((a, b) => b.lvl - a.lvl);
      g.tiers.forEach((t, n) => { t.tier = n + 1; t.group = g; });
      g.w = g.tiers.reduce((s, t) => s + t.w, 0);
      g.label = g.tiers[0].text;
    }
    C.groups.sort((a, b) => a.gen - b.gen || !!a.pool - !!b.pool || b.w - a.w);
    C.hasGenesis = !!wombgift() && C.groups.some((g) => GENESIS[g.pool]);
    C.pools = [...new Set(C.groups.map((g) => g.pool).filter((x) => RUNES[x]))];
    if (C.rune && !C.pools.includes(C.rune)) C.rune = '';
    C.mods = C.pendingMods ? fromPairs(C.pendingMods) : C.mods.filter((i) => C.tiers[i]);
    if (C.pendingDes !== undefined) C.des = C.pendingDes ? fromPairs([C.pendingDes])[0] ?? null : null;
    if (C.des != null && !C.mods.includes(C.des)) C.des = null;
    if (C.pendingFrac !== undefined) C.frac = C.pendingFrac ? fromPairs([C.pendingFrac])[0] ?? null : null;
    if (C.frac != null && !C.mods.includes(C.frac)) C.frac = null;
    C.pendingFrac = undefined;
    if (C.pendingCrafted !== undefined) C.crafted = C.pendingCrafted ? fromPairs([C.pendingCrafted])[0] ?? null : null;
    if (C.crafted != null && !C.mods.includes(C.crafted)) C.crafted = null;
    C.pendingCrafted = undefined;
    if (C.mods.some((i) => C.tiers[i].gen > 2)) C.corrupt = true;
    C.pendingMods = null; C.pendingDes = undefined;
    C.hasVaal = C.groups.some((g) => g.pool === 'corrupted');
    // Vaal-Verzauberung → verbesserte Version (Orb of Sacrifice): Code „CorruptionX“ und „CorruptionUpgradeX“
    const upBy = new Map(C.tiers.filter((t) => t.gen === 6).map((t) => [t.name, t]));
    C.up = new Map(C.tiers.filter((t) => t.gen === 5 && upBy.has(t.name.replace(/^Corruption/, 'CorruptionUpgrade'))).map((t) => [t.i, upBy.get(t.name.replace(/^Corruption/, 'CorruptionUpgrade')).i]));
    if (C.catal && !catHere()) C.catal = '';
    C.hasSac = !!SACRIFICE[boneKind()] && C.up.size > 0;
    C.cap = findCat(C.page)?.id === 'jewel' ? 2 : 3;
    for (const k of Object.keys(C.targets)) if (!byKey.has(k)) delete C.targets[k];
    C.quickSig = '';
  }

  /* ---------------------------------------------------------- Rechnen */
  const T = (i) => C.tiers[i];
  const isEx = (i) => T(i).gen <= 2;   // Präfix/Suffix (nicht Verzauberung)
  const sides = (mods) => mods.reduce((c, i) => (isEx(i) && c[T(i).gen - 1]++, c), [0, 0]);
  /** Höchstzahl [Präfixe, Suffixe] – selten: ein Contempt-Mod erlaubt einen Platz mehr auf der anderen Seite */
  function lim(mods, rarity = 'rare') {
    const m = [...MAX[rarity]];
    if (C.hasExtra && rarity === 'rare') for (const i of mods) if (T(i).extra) m[T(i).extra - 1]++;
    return m;
  }
  const room = (mods) => { const m = lim(mods); return m[0] + m[1]; };
  const clash = (mods, t) => mods.some((i) => isEx(i) && T(i).fam.some((f) => t.fam.includes(f)));
  const live = (t) => !t.pool || t.pool === C.rune;   // Rune-Mods nur mit passender Rune
  const hits = (mods) => new Set(mods.filter((i) => C.targets[T(i).key] && T(i).tier <= C.targets[T(i).key]).map((i) => T(i).key));

  /** Mögliche Mods für „einen zufälligen Mod hinzufügen“ */
  /** Tags der vorhandenen Mods (Omen of Homogenising: neuer Mod hat einen davon) */
  const modTags = (mods) => new Set(mods.filter(isEx).flatMap((i) => T(i).group.tags));
  function pool(mods, rarity, { minLvl = 0, side = 0, homog = false, cat = false } = {}) {
    const used = sides(mods), max = lim(mods, rarity), tags = homog && modTags(mods);
    const list = [], ws = [];
    let total = 0;
    for (const t of C.tiers) {
      if (!t.w || t.lvl > C.ilvl || t.lvl < minLvl || !live(t)) continue;
      if (side && t.gen !== side) continue;
      if (tags && !t.group.tags.some((x) => tags.has(x))) continue;
      if (used[t.gen - 1] >= max[t.gen - 1]) continue;
      if (clash(mods, t)) continue;
      const w = t.w * (cat && catHit(t.group) ? CAT_MULT : 1);
      list.push(t); ws.push(w); total += w;
    }
    return { list, ws, total };
  }

  /** Verteilung nach einem zufälligen neuen Mod: [{p, mods}] */
  function addOne(dist, rarity, opts) {
    const out = [];
    for (const o of dist) {
      const { list, ws, total } = pool(o.mods, rarity, opts);
      if (!total) { out.push({ ...o, fail: true }); continue; }
      list.forEach((t, k) => out.push({ p: o.p * ws[k] / total, mods: [...o.mods, t.i] }));
    }
    return out;
  }
  /** Verteilung nach dem Entfernen eines zufälligen Mods */
  function removeOne(dist, { side = 0, lowest = false } = {}) {
    const out = [];
    for (const o of dist) {
      let cand = o.mods.filter((i) => isEx(i) && i !== C.frac && (!side || T(i).gen === side));   // fractured bleibt
      if (lowest && cand.length) { const lo = Math.min(...cand.map((i) => T(i).lvl)); cand = cand.filter((i) => T(i).lvl === lo); }
      if (!cand.length) { out.push({ ...o, fail: true }); continue; }
      for (const i of cand) out.push({ p: o.p / cand.length, mods: o.mods.filter((x) => x !== i) });
    }
    return out;
  }
  /** Liquid Emotion auf ein seltenes Juwel: zufälliger Mod raus, garantierter Crafted-Mod rein – alle möglichen Ausgänge [{mods, t, w}].
      Entfernt wird nur, was Platz für den neuen Mod schafft; passen beide Fassungen einer Emotion, sind sie gleich wahrscheinlich (Annahmen).
      Nicht anwendbar, solange schon ein Crafted-Mod drauf ist (bzw. bei Contempt ein fractured Mod). */
  function emotionOuts(e, { mods, f, k }) {
    if (!mods.length || k != null || (e.frac && f != null)) return [];
    const out = [];
    for (const x of mods.filter((i) => isEx(i) && i !== f)) {
      const rest = mods.filter((i) => i !== x), max = lim(rest);
      const fit = e.alts.filter((t) => t.lvl <= C.ilvl && !clash(rest, t) && sides(rest)[t.gen - 1] < max[t.gen - 1]);
      for (const t of fit) out.push({ mods: [...rest, t.i], t, w: 1 / fit.length });
    }
    return out;
  }
  /** Zufallsstichprobe (Orb of Alchemy: 4 Mods) */
  function sample(rarity, count, order) {
    const runs = 6000, out = [];
    for (let r = 0; r < runs; r++) {
      let mods = [];
      const seq = order ? [...order].sort(() => Math.random() - 0.5) : Array(count).fill(0);
      for (const side of seq) {
        const { list, total } = pool(mods, rarity, { side });
        if (!total) break;
        let x = Math.random() * total;
        const t = list.find((m) => (x -= m.w) <= 0) || list[list.length - 1];
        mods = [...mods, t.i];
      }
      out.push({ p: 1 / runs, mods });
    }
    return out;
  }

  /** Fehlende Ziele passen nicht mehr (Platz voll oder gleiche Mod-Gruppe in schlechter Stufe belegt) */
  function blocked(mods) {
    const got = hits(mods), used = sides(mods), max = lim(mods);
    const need = [0, 0];
    for (const [k, min] of Object.entries(C.targets)) {
      if (got.has(k)) continue;
      const g = C.groups.find((x) => x.key === k);
      if (!g || g.gen > 2) continue;
      if (mods.some((i) => isEx(i) && !got.has(T(i).key) && T(i).fam.some((f) => g.fam.includes(f)))) return true;
      need[g.gen - 1]++;
      const x = g.tiers[0].extra;
      if (x) max[x - 1]++;
    }
    return need[0] > max[0] - used[0] || need[1] > max[1] - used[1];
  }

  function evaluate(dist) {
    const before = hits(C.mods), wasBlocked = blocked(C.mods), goal = Object.keys(C.targets).length;
    const r = { gain: 0, loss: 0, done: 0, block: 0, fail: 0 };
    for (const o of dist) {
      if (o.fail) { r.fail += o.p; continue; }
      const after = hits(o.mods);
      const lost = [...before].some((k) => !after.has(k));
      if (lost) r.loss += o.p;
      else if (after.size > before.size) r.gain += o.p;
      if (goal && after.size === goal) r.done += o.p;
      if (!wasBlocked && blocked(o.mods)) r.block += o.p;
    }
    return r;
  }

  const emoNote = (e) => [L('entfernt zufälligen Mod, fügt garantierten Crafted-Mod hinzu', 'removes a random mod, adds a guaranteed crafted mod'),
    e.alts.length > 1 ? L('Präfix- oder Suffix-Fassung (Annahme: je 50 %)', 'prefix or suffix version (assumption: 50% each)') : '', e.frac ? L('wird gleich fractured', 'becomes fractured') : ''].filter(Boolean).join(', ');
  const TIERS3 = [['', 0], ['Greater ', 1], ['Perfect ', 2]];
  /** Alle sinnvollen nächsten Schritte für den aktuellen Zustand */
  const calcState = () => ({ r: C.rarity, mods: [...C.mods], d: C.des ?? undefined, f: C.frac ?? undefined, k: C.crafted ?? undefined, c: !!C.corrupt, q: !!C.catal });
  function actions() {
    const mods = C.mods, n = mods.length, [p, s] = sides(mods), list = [];
    const start = [{ p: 1, mods }];
    const add = (name, cost, dist, note) => list.push({ name, cost, note, ...evaluate(dist) });
    // Aktionen mit Zufallsanteil, den der Rechner nicht exakt rechnet: Verteilung per Stichprobe aus dem Simulator
    const sampled = (re) => {
      const st = calcState();
      for (const a of simActs()) {
        if (!re.test(a.id)) continue;
        const runs = a.id === 'annl' ? 1 : /^(vaal|gen)/.test(a.id) ? 4000 : 1200, dist = [];
        for (let k = 0; k < runs; k++) { const r = a.run(st); if (!r) break; dist.push({ p: 1 / runs, mods: r.mods }); }
        if (dist.length === runs) add(a.name, a.cost, dist, a.note || '');
      }
    };
    if (C.corrupt) { sampled(/^sac/); return list; }   // corrupted: nur noch Orb of Sacrifice
    if (C.rarity === 'normal') {
      for (const [pre, k] of TIERS3) {
        const minLvl = [0, 44, 70][k];
        add(`${pre}Orb of Transmutation`, [`${pre}Orb of Transmutation`], addOne(start, 'magic', { minLvl }), minLvl ? L(`Mods ab Stufe ${minLvl}`, `mods level ${minLvl}+`) : '');
      }
      add('Orb of Alchemy', ['Orb of Alchemy'], sample('rare', 4), L('4 zufällige Mods (simuliert)', '4 random mods (simulated)'));
      add('Orb of Alchemy + Omen of Sinistral Alchemy', ['Orb of Alchemy', 'Omen of Sinistral Alchemy'], sample('rare', 4, [1, 1, 1, 2]), L('3 Präfixe, 1 Suffix (simuliert)', '3 prefixes, 1 suffix (simulated)'));
      add('Orb of Alchemy + Omen of Dextral Alchemy', ['Orb of Alchemy', 'Omen of Dextral Alchemy'], sample('rare', 4, [1, 2, 2, 2]), L('1 Präfix, 3 Suffixe (simuliert)', '1 prefix, 3 suffixes (simulated)'));
    }
    if (C.rarity === 'normal' && genTarget()) sampled(/^gen/);   // Geburt am Genesis Tree
    if (C.rarity === 'magic') {
      if (n < 2) for (const [pre, k] of TIERS3) {
        const minLvl = [0, 44, 70][k];
        add(`${pre}Orb of Augmentation`, [`${pre}Orb of Augmentation`], addOne(start, 'magic', { minLvl }), minLvl ? L(`Mods ab Stufe ${minLvl}`, `mods level ${minLvl}+`) : '');
      }
      for (const [pre, k] of TIERS3) {
        const minLvl = [0, 35, 50][k];
        add(`${pre}Regal Orb`, [`${pre}Regal Orb`], addOne(start, 'rare', { minLvl }), minLvl ? L(`Mods ab Stufe ${minLvl}`, `mods level ${minLvl}+`) : '');
        if (!k) {
          add('Regal Orb + Omen of Sinistral Coronation', ['Regal Orb', 'Omen of Sinistral Coronation'], addOne(start, 'rare', { side: 1 }), L('nur Präfix', 'prefix only'));
          add('Regal Orb + Omen of Dextral Coronation', ['Regal Orb', 'Omen of Dextral Coronation'], addOne(start, 'rare', { side: 2 }), L('nur Suffix', 'suffix only'));
          if (n) add('Regal Orb + Omen of Homogenising Coronation', ['Regal Orb', 'Omen of Homogenising Coronation'], addOne(start, 'rare', { homog: true }), L('Mod mit gleichem Tag wie ein vorhandener', 'mod sharing a tag with an existing one'));
        }
      }
      for (const e of C.essences.filter((x) => !x.perfect)) {
        const t = e.tier;
        if (!C.targets[t.key] || t.lvl > C.ilvl || clash(mods, t) || sides(mods)[t.gen - 1] >= lim(mods)[t.gen - 1]) continue;
        add(e.name, [e.name], [{ p: 1, mods: [...mods, t.i] }], L('garantierter Mod, wird selten', 'guaranteed mod, becomes rare'));
      }
    }
    if (C.rarity === 'rare') {
      const max = lim(mods), all = max[0] + max[1];
      if (n < all) for (const [pre, k] of TIERS3) {
        const minLvl = [0, 35, 50][k], lv = minLvl ? L(`ab Stufe ${minLvl}`, `level ${minLvl}+`) : '';
        add(`${pre}Exalted Orb`, [`${pre}Exalted Orb`], addOne(start, 'rare', { minLvl }), lv);
        if (p < max[0]) add(`${pre}Exalted Orb + Omen of Sinistral Exaltation`, [`${pre}Exalted Orb`, 'Omen of Sinistral Exaltation'], addOne(start, 'rare', { minLvl, side: 1 }), [L('nur Präfix', 'prefix only'), lv].filter(Boolean).join(', '));
        if (s < max[1]) add(`${pre}Exalted Orb + Omen of Dextral Exaltation`, [`${pre}Exalted Orb`, 'Omen of Dextral Exaltation'], addOne(start, 'rare', { minLvl, side: 2 }), [L('nur Suffix', 'suffix only'), lv].filter(Boolean).join(', '));
        if (n && !k) add('Exalted Orb + Omen of Homogenising Exaltation', ['Exalted Orb', 'Omen of Homogenising Exaltation'], addOne(start, 'rare', { homog: true }), L('Mod mit gleichem Tag wie ein vorhandener', 'mod sharing a tag with an existing one'));
        if (!k && C.catal) add('Exalted Orb + Omen of Catalysing Exaltation', ['Exalted Orb', 'Omen of Catalysing Exaltation'], addOne(start, 'rare', { cat: true }), L(`${CATALYSTS[C.catal][0]}-Mods × ${CAT_MULT} (20 % Qualität, wird verbraucht)`, `${CATALYSTS[C.catal][0]} mods × ${CAT_MULT} (20% quality, consumed)`));
        if (n < all - 1) add(`${pre}Exalted Orb + Omen of Greater Exaltation`, [`${pre}Exalted Orb`, 'Omen of Greater Exaltation'], addOne(addOne(start, 'rare', { minLvl }), 'rare', { minLvl }), [L('2 Mods', '2 mods'), lv].filter(Boolean).join(', '));
      }
      if (n) {
        for (const [pre, k] of TIERS3) {
          const minLvl = [0, 35, 50][k], lv = minLvl ? L(`ab Stufe ${minLvl}`, `level ${minLvl}+`) : '';
          add(`${pre}Chaos Orb`, [`${pre}Chaos Orb`], addOne(removeOne(start), 'rare', { minLvl }), lv);
          add(`${pre}Chaos Orb + Omen of Whittling`, [`${pre}Chaos Orb`, 'Omen of Whittling'], addOne(removeOne(start, { lowest: true }), 'rare', { minLvl }), [L('entfernt niedrigsten Mod', 'removes lowest mod'), lv].filter(Boolean).join(', '));
          if (p) add(`${pre}Chaos Orb + Omen of Sinistral Erasure`, [`${pre}Chaos Orb`, 'Omen of Sinistral Erasure'], addOne(removeOne(start, { side: 1 }), 'rare', { minLvl }), [L('entfernt Präfix', 'removes a prefix'), lv].filter(Boolean).join(', '));
          if (s) add(`${pre}Chaos Orb + Omen of Dextral Erasure`, [`${pre}Chaos Orb`, 'Omen of Dextral Erasure'], addOne(removeOne(start, { side: 2 }), 'rare', { minLvl }), [L('entfernt Suffix', 'removes a suffix'), lv].filter(Boolean).join(', '));
        }
        add('Orb of Annulment', ['Orb of Annulment'], removeOne(start), L('entfernt zufälligen Mod', 'removes a random mod'));
        if (n >= 2) add('Orb of Annulment + Omen of Greater Annulment', ['Orb of Annulment', 'Omen of Greater Annulment'], removeOne(removeOne(start)), L('entfernt 2 zufällige Mods', 'removes 2 random mods'));
        const ex = mods.filter(isEx);
        if (C.frac == null && ex.length >= 4) {   // Fracturing: ein zufälliger Mod wird fest (Chaos/Annulment/Essenz entfernen ihn nicht mehr)
          const got = hits(mods), good = ex.filter((i) => got.has(T(i).key)).length;
          list.push({ name: 'Fracturing Orb', cost: ['Fracturing Orb'], note: L('macht einen zufälligen Mod fest – ab 4 Mods', 'locks a random mod – needs 4 mods'), gain: 0, loss: 0, done: 0, block: 0, fail: 0, lock: good / ex.length });
        }
        if (p) add('Orb of Annulment + Omen of Sinistral Annulment', ['Orb of Annulment', 'Omen of Sinistral Annulment'], removeOne(start, { side: 1 }), L('entfernt Präfix', 'removes a prefix'));
        if (s) add('Orb of Annulment + Omen of Dextral Annulment', ['Orb of Annulment', 'Omen of Dextral Annulment'], removeOne(start, { side: 2 }), L('entfernt Suffix', 'removes a suffix'));
      }
      for (const e of C.essences.filter((x) => x.perfect)) {
        const t = e.tier;
        if (!C.targets[t.key] || t.lvl > C.ilvl || !n || (e.crafted && C.crafted != null) || (e.frac && C.frac != null)) continue;
        for (const [side, om, note] of [[0, '', L('entfernt zufälligen Mod, fügt garantierten hinzu', 'removes a random mod, adds a guaranteed one')],
          [1, 'Omen of Sinistral Crystallisation', L('entfernt einen Präfix, fügt garantierten hinzu', 'removes a prefix, adds a guaranteed one')],
          [2, 'Omen of Dextral Crystallisation', L('entfernt einen Suffix, fügt garantierten hinzu', 'removes a suffix, adds a guaranteed one')]]) {
          if (side && !sides(mods)[side - 1]) continue;
          const dist = removeOne(start, { side }).map((o) => (o.fail || clash(o.mods, t) || sides(o.mods)[t.gen - 1] >= lim(o.mods)[t.gen - 1] ? { ...o, fail: true } : { p: o.p, mods: [...o.mods, t.i] }));
          add(om ? `${e.name} + ${om}` : e.name, om ? [e.name, om] : [e.name], dist, note);
        }
      }
      for (const e of C.emotions) {
        if (!e.alts.some((t) => C.targets[t.key])) continue;
        const outs = emotionOuts(e, { mods, f: C.frac, k: C.crafted }), tot = outs.reduce((x, o) => x + o.w, 0);
        if (tot) add(e.name, [e.name], outs.map((o) => ({ p: o.w / tot, mods: o.mods })), emoNote(e));
      }
    }
    // Desecrate (Knochen, Altered Collarbone, Putrefaction) und Vaal Orb: Verteilung per Stichprobe aus dem Simulator
    sampled(/^(des|vaal|annl|blood)/);
    // Annulment: „Gewinn“ heißt hier, einen unerwünschten Mod loszuwerden
    for (const a of list) if (/Annulment/.test(a.name) && !/Essence|Light/.test(a.name)) {
      const base = [{ p: 1, mods }];
      const dist = /Greater Annulment/.test(a.name) ? removeOne(removeOne(base)) : removeOne(base, { side: /Sinistral/.test(a.name) ? 1 : /Dextral/.test(a.name) ? 2 : 0 });
      const bad = (o) => C.mods.filter((i) => !o.mods.includes(i)).every((i) => !hits([i]).size);
      a.clean = dist.filter((o) => !o.fail && bad(o)).reduce((x, o) => x + o.p, 0);
    }
    for (const a of list) if (/Omen of Light/.test(a.name)) a.clean = C.des != null && !hits([C.des]).size ? 1 : 0;
    return list;
  }

  /** Gibt es diese Gruppe (ab der Mindest-Stufe) nur als Crafted-Mod? */
  const craftedOnly = (g, min) => {
    const ok = (t) => t.group === g && t.tier <= min;
    return g.gen <= 2 && !g.tiers.some((t) => ok(t) && t.w) && !C.essences.some((e) => !e.crafted && ok(e.tier)) && [...C.emotions, ...C.essences.filter((e) => e.crafted)].some((e) => e.alts.some(ok));
  };
  /** Ist das Ziel überhaupt möglich? */
  function feasibility() {
    const issues = [], notes = [], keys = Object.keys(C.targets);
    if (!keys.length) return null;
    const need = [0, 0];
    const gs = keys.map((k) => C.groups.find((g) => g.key === k)).filter(Boolean);
    for (const g of gs) {
      if (g.gen <= 2) need[g.gen - 1]++;
      const t = g.tiers[C.targets[g.key] - 1];
      const best = g.tiers.filter((x) => x.tier <= C.targets[g.key]).map((x) => x.lvl);
      if (t && Math.min(...best) > C.ilvl) issues.push(L(`„${short(g.label)}“ braucht Item-Level ${Math.min(...best)}`, `“${short(g.label)}” needs item level ${Math.min(...best)}`));
      if (g.pool && g.pool !== C.rune && RUNES[g.pool]) issues.push(L(`„${short(g.label)}“ rollt nur mit ${RUNES[g.pool].name} im Sockel`, `“${short(g.label)}” only rolls with ${RUNES[g.pool].name} socketed`));
      if (g.gen === 6 && !C.hasSac) issues.push(L(`„${short(g.label)}“ gibt es nur per Orb of Sacrifice`, `“${short(g.label)}” only via Orb of Sacrifice`));
      if (g.gen !== 6 && g.tiers.every((x) => x.essOnly || !x.w) && ![...C.essences, ...C.emotions].some((e) => e.alts.some((x) => x.group === g))) issues.push(L(`„${short(g.label)}“ kann nicht zufällig erscheinen`, `“${short(g.label)}” can’t roll randomly`));
    }
    const des = gs.filter((g) => g.pool === 'desecrated'), cor = gs.filter((g) => g.gen > 2);
    if (des.length > 1) issues.push(L('Nur ein Desecrated-Mod pro Item möglich', 'Only one desecrated mod per item'));
    const bl = gs.filter((g) => g.pool === 'bloodmark');
    if (bl.length > 1) issues.push(L('Nur ein Bloodmark pro Item möglich', 'Only one bloodmark per item'));
    if (bl.length && !bloodVial()) issues.push(L('Für diese Item-Klasse gibt es keine Bloodvial', 'No bloodvial for this item class'));
    if (cor.length > 1) issues.push(L('Nur eine Vaal-Verzauberung pro Item möglich', 'Only one Vaal enchantment per item'));
    // Ziele, die es nur als Crafted-Mod gibt (Liquid Emotion, Essence of the Breach)
    const only = gs.filter((g) => craftedOnly(g, C.targets[g.key]));
    if (only.length > 1) issues.push(L(`Nur ein Crafted-Mod pro Item möglich – ${only.map((g) => `„${short(g.label)}“`).join(' und ')} gehen nicht zusammen`, `Only one crafted mod per item – ${only.map((g) => `“${short(g.label)}”`).join(' and ')} can’t be combined`));
    const gen = gs.filter((g) => GENESIS[g.pool]);
    if (new Set(gen.map((g) => g.pool)).size > 1) notes.push(L('Minion- und Caster-Mods zusammen: dafür müssen am Genesis Tree beide Knoten aktiv sein.', 'Minion and caster mods together: both nodes must be allocated on the Genesis Tree.'));
    if (gen.length) notes.push(L(`Genesis-Tree-Mods bekommt ein Item nur bei der Geburt (${wombgift()}). Exalted, Chaos & Co. können sie nicht hinzufügen.`, `An item only gets Genesis Tree mods at birth (${wombgift()}). Exalted, Chaos etc. can’t add them.`));
    const cap = [C.cap, C.cap];
    for (const g of gs) if (g.tiers[0].extra) cap[g.tiers[0].extra - 1]++;
    if (need[0] > cap[0]) issues.push(L(`${need[0]} Präfixe gewünscht – höchstens ${cap[0]} möglich`, `${need[0]} prefixes wanted – at most ${cap[0]} possible`));
    if (need[1] > cap[1]) issues.push(L(`${need[1]} Suffixe gewünscht – höchstens ${cap[1]} möglich`, `${need[1]} suffixes wanted – at most ${cap[1]} possible`));
    for (let a = 0; a < gs.length; a++) for (let b = a + 1; b < gs.length; b++)
      if ((gs[a].gen > 2) === (gs[b].gen > 2) && gs[a].fam.some((f) => gs[b].fam.includes(f))) issues.push(L(`„${short(gs[a].label)}“ und „${short(gs[b].label)}“ schließen sich aus`, `“${short(gs[a].label)}” and “${short(gs[b].label)}” exclude each other`));
    // Chance, dass ein zufälliger Mod (Exalted, volles Item-Level) ein bestimmtes Ziel trifft
    const per = gs.map((g) => {
      if (g.pool === 'desecrated' || g.pool === 'corrupted' || g.pool === 'bloodmark' || GENESIS[g.pool] || craftedOnly(g, C.targets[g.key])) return { g, p: null };
      const { list, total } = pool([], 'rare', { side: g.gen });
      const w = list.filter((t) => t.group === g && t.tier <= C.targets[g.key]).reduce((s, t) => s + t.w, 0);
      return { g, p: total ? w / total : 0 };
    });
    return { ok: !issues.length, issues, notes, need, per };
  }

  /* ---------------------------------------------------------- Item-Text */
  function matchText(text) {
    // ausführlicher Text (Strg+Alt+C): Kopfzeilen { … }, Bereiche hinter den Werten und Zusätze weglassen
    text = String(text).replace(/^\s*\{.*\}\s*$\n?/gm, '').replace(/(\d)\(-?[\d.]+-+[\d.]+\)/g, '$1').replace(/ — Unscalable Value/g, '');
    const item = parseItemText(text);
    if (!item) return null;
    const ilvl = text.match(/(Item Level|Gegenstandsstufe):\s*(\d+)/i);
    const lines = item.mods.filter((m) => m.k === 'mod' || m.k === 'crafted').map((m) => m.t);
    const cr = new Set(item.mods.filter((m) => m.k === 'crafted').map((m) => m.t));
    const fr = new Set(String(text).split(/\r?\n/).filter((l) => /\(fractured\)/i.test(l)).map((l) => l.replace(/(\s*\((crafted|fractured|desecrated)\))+\s*$/i, '').trim()));
    const dr = new Set(String(text).split(/\r?\n/).filter((l) => /\(desecrated\)/i.test(l)).map((l) => l.replace(/(\s*\((crafted|fractured|desecrated)\))+\s*$/i, '').trim()));
    const found = [], unknown = [], texts = {};
    let frac = null, crafted = null, desec = null;
    const re = (t) => {
      const ranges = [];
      const src = t.split(' / ').map((seg) => '^' + seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\\\((-?[\d.]+)–(-?[\d.]+)\\\)/g, (m, a, b) => (ranges.push([+a, +b]), '(-?[\\d.]+)')) + '$');
      return { src: src.map((s) => new RegExp(s, 'i')), ranges };
    };
    const used = new Set();
    const cands = C.tiers.filter((t) => t.w || t.essOnly).map((t) => ({ t, ...re(t.text) })).sort((a, b) => b.src.length - a.src.length);
    for (let li = 0; li < lines.length; li++) {
      if (used.has(li)) continue;
      let best = null;
      for (const c of cands) {
        const vals = [], idx = [];
        let ok = true;
        for (const [n, r] of c.src.entries()) {
          const j = n === 0 ? li : lines.findIndex((l, k) => k > li && !used.has(k) && r.test(l));
          const m = j >= 0 ? lines[j].match(r) : null;
          if (!m) { ok = false; break; }
          idx.push(j); vals.push(...m.slice(1).map(Number));
        }
        if (!ok) continue;
        const fit = c.ranges.every(([a, b], k) => vals[k] >= Math.min(a, b) && vals[k] <= Math.max(a, b));
        const score = (fit ? 1000 : 0) + c.src.length * 100 - c.t.tier;
        if (!best || score > best.score) best = { c, idx, score };
      }
      if (best) { best.idx.forEach((j) => used.add(j)); found.push(best.c.t.i); texts[best.c.t.i] = best.idx.map((j) => lines[j]).join(' / '); if (best.idx.some((j) => fr.has(lines[j]))) frac = best.c.t.i; if (best.idx.some((j) => cr.has(lines[j]))) crafted = best.c.t.i; if (best.idx.some((j) => dr.has(lines[j]))) desec = best.c.t.i; }
      else unknown.push(lines[li]);
    }
    const rm = text.match(/Can roll (\w+) modifiers/i);
    const rune = (rm && Object.keys(RUNES).find((k) => RUNES[k].pool.toLowerCase() === rm[1].toLowerCase())) || '';
    const des = found.find((i) => T(i).pool === 'desecrated') ?? desec;
    const corrupt = /^\s*(Corrupted|Verderbt)\s*$/mi.test(text);
    return { rarity: ['normal', 'magic', 'rare'].includes(item.rarity) ? item.rarity : 'rare', ilvl: ilvl ? +ilvl[2] : null, mods: found.filter((i) => T(i).gen <= 2), texts, unknown, cls: item.cls, rune, des, frac, crafted, corrupt };
  }

  /* ---------------------------------------------------------- Preise */
  async function prices() {
    if (C.prices) return C.prices;
    if (typeof loadPrices !== 'function') return null;
    const map = {}, img = map.__img = {};
    for (const type of ['Currency', 'Ritual', 'Essences', 'Runes', 'Abyss', 'Delirium', 'Forgemarks']) {
      try {
        const data = await loadPrices(type);
        for (const i of data?.items || []) { map[i.name.toLowerCase()] = i.value; if (i.image) img[i.name.toLowerCase()] = marketImg(i.image); }
        if (type === 'Currency') map.__data = data;
      } catch { /* ohne Preise weiter */ }
    }
    C.prices = map;
    return map;
  }
  const priceOf = (names) => {
    if (!C.prices) return null;
    let sum = 0;
    for (const n of names) { const v = C.prices[n.toLowerCase()]; if (v == null) return null; sum += v; }
    return sum;
  };
  const fmtPrice = (div) => {
    if (div == null) return '–';
    const data = C.prices?.__data;
    if (div < 1 && data?.rates?.exalted) return `${fmtNum(div * data.rates.exalted)} ex`;
    return `${fmtNum(div)} div`;
  };

  /* ---------------------------------------------------------- Anzeige */
  const short = (t) => t.length > 48 ? t.slice(0, 46) + '…' : t;
  const pct = (p) => p >= 0.9995 ? '100 %' : p <= 0 ? '0 %' : p < 0.001 ? '< 0,1 %'.replace(',', LOCALE().startsWith('de') ? ',' : '.') : `${(p * 100).toLocaleString(LOCALE(), { maximumFractionDigits: p < 0.1 ? 1 : 0 })} %`;
  let el = null;

  function render() {
    if (!el) return;
    const adv = C.adv, tools = `<div class="seg">${[[0, L('Einfach', 'Simple')], [1, L('Erweitert', 'Advanced')]].map(([k, v]) => `<button class="${!!k === !!adv ? 'on' : ''}" data-action="craft-view" data-v="${k}">${v}</button>`).join('')}</div>
      ${adv ? `<div class="seg">${[['calc', L('Rechner', 'Calculator')], ['plan', L('Planer', 'Planner')], ['sim', L('Simulator', 'Simulator')]].map(([k, v]) => `<button class="${C.mode === k ? 'on' : ''}" data-action="craft-mode" data-m="${k}">${v}</button>`).join('')}</div>` : ''}
      <label class="cr-ilvl">${L('Item-Level', 'Item level')} <input type="number" min="1" max="100" value="${C.ilvl}" data-change="craft-ilvl"></label>
      <button class="btn btn-sm" data-action="craft-paste">${icon('download')}${adv ? L('Item-Text einfügen', 'Paste item text') : L('Item einfügen', 'Paste item')}</button>`;
    let body;
    if (C.error) body = selector() + emptyBox(L('Mod-Daten konnten nicht geladen werden', 'Could not load mod data'), `${esc(C.error)}<br><br><button class="btn btn-sm" data-action="craft-retry">${icon('refresh')}${L('Erneut versuchen', 'Try again')}</button>`, false);
    // Gruppe gewechselt, aber noch keine neue Klasse/Basis gewählt (auch nach Neuladen: „choose“ wird nicht gespeichert)
    // → nur die Auswahl zeigen, nicht die Mods des alten Items unter der neuen Gruppe
    else if (!C.page || !C.base || C.choose || (C.cat && findCat(C.page)?.id !== C.cat)) body = (adv ? '' : simpleIntro()) + selector();
    else if (C.loading || !C.data) body = selector() + `<div class="loading-box"><span class="spinner"></span>${L('Lade Mods von poe2db …', 'Loading mods from poe2db …')}</div>`;
    else if (!adv) body = selector() + simpleView();
    else if (C.mode === 'sim') body = selector() + weightHint() + simView();
    else if (C.mode === 'plan') body = selector() + weightHint() + planView();
    else body = selector() + weightHint() + `<div class="cr-grid"><div class="cr-mods">${modList()}</div><div class="cr-side">${itemBox()}${goalBox()}${stepBox()}</div></div>`;
    el.innerHTML = pageHead(L('Crafting', 'Crafting'), !adv ? L('Item einfügen, anklicken, was anders sein soll, und Schritte mit Chance und Kosten ablesen.', 'Paste an item, click what should be different and read the steps with chance and cost.') : L('Chance pro Schritt aus den Mod-Gewichtungen. Gewichtungen sind Schätzungen der Community (poe2db) – die Spieldateien enthalten keine.', 'Chance per step from mod weights. Weights are community estimates (poe2db) – the game files contain none.'), tools) + body;
    const s = $('#cr-search', el);
    // Nur die Liste neu zeichnen, nicht das Suchfeld (sonst geht der Listener verloren)
    if (s) s.addEventListener('input', () => { C.q = s.value; const l = $('.cr-modlist', el); if (l) l.innerHTML = modSides(); });
  }

  const simpleIntro = () => `<section class="cr-card cs-intro"><div><b>${L('Item aus dem Spiel einfügen', 'Paste an item from the game')}</b>
      <p class="muted small">${L('Im Spiel über das Item fahren, <b>Strg+C</b> drücken und hier <b>Strg+V</b>. Klasse, Grundtyp und Mods erkennt die App selbst. Oder wähle unten eine weiße Basis.', 'Hover the item in the game, press <b>Ctrl+C</b> and then <b>Ctrl+V</b> here. The app recognises class, base and mods itself. Or choose a white base below.')}</p></div>
      <button class="btn btn-primary" data-action="craft-paste">${icon('download')}${L('Item einfügen', 'Paste item')}</button></section>`;

  function selector() {
    const cat = CATS.find((c) => c.id === C.cat), cl = cat?.classes.find((k) => k.page === C.page);
    const base = C.base && (ITEMDB?.bases || []).find((b) => b[0] === C.base && (!cl || cl.match(b)));
    const img = (b, cls = '') => b ? `<img class="${cls}" src="${artUrl(b[2])}" alt="" loading="lazy">` : '';
    if (base && cl && !C.choose) {
      const props = Object.entries(base[7] || {}).filter(([k]) => PROPS[k]).map(([k, v]) => `${L(...PROPS[k])} ${v}`).join(' · ');
      return `<div class="cr-picked">${img(base)}<div class="cr-picked-text"><small>${esc(L(cat.de, cat.en))} › ${esc(L(cl.de, cl.en))}</small><b>${esc(base[0])}</b>
        <span class="muted small">${[props, `${L('Drop-Level', 'Drop level')} ${base[6]}`, base[8] > 1 ? `${L('benötigt Level', 'requires level')} ${base[8]}` : ''].filter(Boolean).join(' · ')}</span></div>
        <button class="btn btn-sm" data-action="craft-change">${L('Ändern', 'Change')}</button></div>`;
    }
    const firstBase = (c) => { for (const k of c.classes) { const b = basesOf(k); if (b.length) return b[b.length - 1]; } return null; };
    let html = `<section class="cr-pick"><h3>${L('Item-Gruppe wählen', 'Choose an item group')}</h3><div class="cr-chips">
      ${CATS.map((c) => `<button class="cr-chip ${c.id === C.cat ? 'on' : ''}" data-action="craft-cat" data-id="${c.id}">${img(firstBase(c))}${esc(L(c.de, c.en))}</button>`).join('')}</div>`;
    if (cat) html += `<h3>${L('Item-Klasse wählen', 'Choose an item class')}</h3><div class="cr-chips">
      ${cat.classes.map((k) => { const bs = basesOf(k); return bs.length ? `<button class="cr-chip ${k.page === C.page ? 'on' : ''}" data-action="craft-cls" data-page="${k.page}">${img(bs[bs.length - 1])}${esc(L(k.de, k.en))} <span class="muted">${bs.length}</span></button>` : ''; }).join('')}</div>`;
    if (cl) {
      const bs = basesOf(cl);
      html += `<h3>${L('Grundtyp wählen', 'Choose an item base')}</h3><div class="cr-chips cr-bases">
        ${bs.map((b) => `<button class="cr-chip ${b[0] === C.base ? 'on' : ''}" data-action="craft-base" data-name="${esc(b[0])}" title="${esc(L('Drop-Level', 'Drop level') + ' ' + b[6])}">${img(b)}${esc(b[0])}<span class="muted">${b[6]}</span></button>`).join('') || `<span class="muted small">${L('Keine Grundtypen gefunden – Item-Liste noch nicht geladen?', 'No bases found – item list not loaded yet?')}</span>`}</div>`;
    }
    if (!ITEMDB) html += `<p class="muted small">${L('Item-Liste wird geladen …', 'Loading item list …')}</p>`;
    return html + '</section>';
  }

  /** Wie verlässlich sind die Chancen dieser Item-Klasse? (poe2db hat nicht für alle Mods eine Gewichtung) */
  function weightHint() {
    const d = C.data, rows = C.tiers.filter((t) => !t.pool && !t.essOnly && t.gen < 3), n = rows.length;
    if (!d || !n) return '';
    const none = d.est?.none?.length || 0, like = (d.est?.same?.length || 0) + (d.est?.fam?.length || 0);
    let msg = '';
    if (!rows.some((t) => t.w)) msg = L('Für diese Item-Klasse gibt es keine Gewichtungen – die App zeigt nur, welche Mods möglich sind. Chancen, Planer und Simulator gehen hier nicht.', 'There are no weights for this item class – the app only shows which mods are possible. Chances, planner and simulator don’t work here.');
    else if (none >= n / 2) msg = L('Für diese Item-Klasse kennt poe2db keine Gewichtungen. Die App behandelt fast alle Stufen als gleich wahrscheinlich – die Chancen sind nur ein grober Anhaltspunkt.', 'poe2db has no weights for this item class. The app treats almost all tiers as equally likely – chances are only a rough guide.');
    else if (none + like === n) msg = L(`Für diese ganze Item-Klasse steht auf poe2db bei jeder Mod-Stufe nur der Platzhalter 1, keine echte Gewichtung. Die App nimmt darum die Werte gleicher Mods von ähnlichen Items (mit ~ markiert)${none ? `, ${none} von ${n} sind eine Annahme` : ''}.`, `For this whole item class poe2db only lists the placeholder 1 on every mod tier, not a real weight. The app therefore uses the values of the same mods on similar items (marked with ~)${none ? `; ${none} of ${n} are an assumption` : ''}.`);
    else if (none + like) msg = L(`Bei ${none + like} von ${n} Mod-Stufen fehlt die Gewichtung auf poe2db (mit ~ markiert).${like ? ` ${like} sind von ähnlichen Items übernommen.` : ''}${none ? ` ${none} sind eine Annahme.` : ''}`, `${none + like} of ${n} mod tiers have no weight on poe2db (marked with ~).${like ? ` ${like} are taken from similar items.` : ''}${none ? ` ${none} are an assumption.` : ''}`);
    if (d.fixed === false) msg += (msg ? ' ' : '') + L('Die Mod-Liste dieser Schildart ist gerade unvollständig, weil die Spieldaten nicht erreichbar waren.', 'The mod list for this shield type is incomplete right now because the game data could not be reached.');
    return msg ? `<p class="cr-weights">${icon('activity')}<span>${msg}</span></p>` : '';
  }

  function modSides() {
    const q = C.q.trim().toLowerCase();
    const has = new Set(C.mods.map((i) => T(i).key));
    const enchW = C.tiers.filter((t) => t.pool === 'corrupted' && t.lvl <= C.ilvl).reduce((x, t) => x + t.w, 0);
    const special = (g) => {
      if (g.pool === 'desecrated') {
        const lord = g.tags.find((t) => LORDS[t]);
        return `<span class="cr-tag des" title="${L('Nur per Desecrate (Knochen) – beim Aufdecken im Well of Souls als eine von 3 Optionen', 'Only via Desecrate (bones) – offered as one of 3 options when revealing at the Well of Souls')}">Desecrated${lord ? ' · ' + esc(lord[0].toUpperCase() + lord.slice(1)) : ''}</span>`;
      }
      if (g.pool === 'corruption_upgrade') return `<span class="cr-tag vaal" title="${L(`Nur per ${SACRIFICE[boneKind()] || 'Orb of Sacrifice'}: verbessert die Vaal-Verzauberung auf einem corrupted Item`, `Only via ${SACRIFICE[boneKind()] || 'Orb of Sacrifice'}: upgrades the Vaal enchantment on a corrupted item`)}">Sacrifice</span>`;
      if (g.pool === 'breach_otherworldly') return `<span class="cr-tag des" title="${L('Nur per Altered Collarbone – beim Aufdecken als Option möglich', 'Only via Altered Collarbone – can be offered when revealing')}">Otherworldly</span>`;
      if (g.pool === 'bloodmark') return `<span class="cr-tag blood" title="${L(`Nur per ${bloodVial() || 'Bloodvial'}: ersetzt einen Suffix deiner Wahl durch einen zufälligen Bloodmark-Mod (Annahme: alle gleich wahrscheinlich, einer pro Item)`, `Only via ${bloodVial() || 'Bloodvial'}: replaces a suffix of your choice with a random bloodmark mod (assumption: all equally likely, one per item)`)}">Bloodmark</span>`;
      if (GENESIS[g.pool]) return `<span class="cr-tag gen" title="${L(`Nur auf Items, die am Genesis Tree geboren wurden (${wombgift()}) – Währung würfelt diesen Mod nicht. Gewichtung unbekannt, alle Stufen gelten als gleich wahrscheinlich.`, `Only on items birthed at the Genesis Tree (${wombgift()}) – currency can’t roll this mod. Weight unknown, all tiers count as equally likely.`)}">Genesis · ${GENESIS[g.pool]}</span>`;
      if (g.pool === 'corrupted') return `<span class="cr-tag vaal" title="${L('Nur per Vaal Orb: 1 von 4 Ausgängen ist eine Verzauberung', 'Only via Vaal Orb: 1 of 4 outcomes is an enchantment')}">Vaal</span>`;
      return '';
    };
    const side = (gen) => {
      const total = C.groups.filter((g) => g.gen === gen).reduce((s, g) => s + g.tiers.filter((t) => t.lvl <= C.ilvl && live(t)).reduce((x, t) => x + t.w, 0), 0);
      const gs = C.groups.filter((g) => g.gen === gen && (!q || g.tiers.some((t) => t.text.toLowerCase().includes(q)) || g.tags.some((t) => t.toLowerCase().includes(q))));
      if (gen > 2 && !C.groups.some((g) => g.gen === gen)) return '';
      return `<h3>${gen === 1 ? L('Präfixe', 'Prefixes') : gen === 2 ? L('Suffixe', 'Suffixes') : gen === 6 ? L('Verbesserte Verzauberungen (Orb of Sacrifice)', 'Upgraded enchantments (Orb of Sacrifice)') : L('Vaal-Verzauberungen (Corrupted)', 'Vaal enchantments (corrupted)')}</h3>
        ${gs.map((g) => {
          const avail = g.tiers.filter((t) => t.lvl <= C.ilvl), w = avail.reduce((s, t) => s + t.w, 0);
          const open = C.open.has(g.key), target = C.targets[g.key];
          return `<div class="cr-group ${target ? 'is-target' : ''} ${has.has(g.key) ? 'is-on' : ''}">
            <div class="cr-row" data-action="craft-open" data-key="${esc(g.key)}">
              <span class="cr-chev">${icon(open ? 'caretDown' : 'right')}</span>
              <span class="cr-text">${esc(g.label)}${g.tiers.every((t) => t.essOnly) ? ` <span class="cr-tag" ${g.tiers[0].emo ? `title="${esc(g.tiers[0].emo.join(', '))}"` : ''}>${g.tiers[0].emo ? L('nur Liquid Emotion', 'liquid emotion only') : L('nur Essenz', 'essence only')}</span>` : ''}${RUNES[g.pool] ? ` <span class="cr-tag ${g.pool === C.rune ? 'on' : ''}" title="${L(`Rollt nur mit ${RUNES[g.pool].name} im Sockel`, `Only rolls with ${RUNES[g.pool].name} socketed`)}">${RUNES[g.pool].pool}</span>` : ''} ${special(g)}</span>
              <span class="cr-meta">${avail.length}/${g.tiers.length} ${L('Stufen', 'tiers')} · ${g.gen === 6 ? '–' : g.pool === 'corrupted' ? (enchW ? pct(0.25 * w / enchW) : '–') : total && live(g) ? (w && avail.some((t) => t.est) ? '~' : '') + pct(w / total) : '–'}</span>
              ${target ? `<span class="cr-badge">${L('Ziel', 'Target')} T${target}+</span>` : ''}
            </div>
            ${open ? `<table class="cr-tiers"><tbody>${g.tiers.map((t) => `<tr class="${t.lvl > C.ilvl ? 'off' : ''} ${target && t.tier <= target ? 'hit' : ''}">
              <td class="t">T${t.tier}</td><td class="lv">${L('St.', 'Lv')} ${t.lvl}</td><td>${esc(t.text)}<small>${esc(t.name)}${t.emo && !t.emo.includes(t.name) ? `${t.name ? ' · ' : ''}${L('auch per', 'also via')} ${esc(t.emo.join(', '))}` : ''}</small></td>
              <td class="num">${t.w ? (t.est ? '~' : '') + fmtNum(t.w) : '–'}</td>
              <td class="act"><button class="btn btn-xs ${target === t.tier ? 'btn-primary' : ''}" data-action="craft-target" data-key="${esc(g.key)}" data-tier="${t.tier}" title="${L('Ziel: diese Stufe oder besser', 'Target: this tier or better')}">${icon('target')}</button>
                <button class="btn btn-xs" data-action="craft-addmod" data-i="${t.i}" title="${L('Liegt schon auf meinem Item', 'Already on my item')}">${icon('plus')}</button></td></tr>`).join('')}</tbody></table>` : ''}
          </div>`;
        }).join('') || `<p class="muted small">${L('Nichts gefunden', 'Nothing found')}</p>`}`;
    };
    return side(1) + side(2) + side(5) + side(6);
  }
  function modList() {
    return `<label class="search inline-search">${icon('search')}<input id="cr-search" placeholder="${L('Mods suchen (z. B. Leben, Resistenz) …', 'Search mods (e.g. life, resistance) …')}" value="${esc(C.q)}"></label>
      <p class="muted small">${L(`Klick auf einen Mod zeigt seine Stufen. ${icon('target')} = als Ziel (diese Stufe oder besser), + = liegt schon auf deinem Item. Prozent = Anteil an allen Präfixen bzw. Suffixen bei diesem Item-Level.`, `Click a mod to see its tiers. ${icon('target')} = target (this tier or better), + = already on your item. Percent = share of all prefixes or suffixes at this item level.`)}</p>
      <div class="cr-modlist">${modSides()}</div>`;
  }

  function itemBox() {
    const [p, s] = sides(C.mods), max = lim(C.mods, C.rarity);
    const got = hits(C.mods);
    return `<section class="cr-card"><h3>${L('Dein Item', 'Your item')}</h3>
      <div class="seg cr-rar">${Object.entries(RAR).map(([k, v]) => `<button class="${C.rarity === k ? 'on' : ''}" data-action="craft-rarity" data-r="${k}">${esc(L(...v))}</button>`).join('')}</div>
      ${runePicker()}${catPicker()}
      <div class="cr-slots">${L('Präfixe', 'Prefixes')} ${p}/${max[0]} · ${L('Suffixe', 'Suffixes')} ${s}/${max[1]}
        ${C.hasVaal ? `<label class="cr-corrupt"><input type="checkbox" data-change="craft-corrupt" ${C.corrupt ? 'checked' : ''}> Corrupted</label>` : ''}</div>
      ${C.mods.length ? `<ul class="cr-list">${C.mods.map((i) => { const t = T(i); return `<li class="${got.has(t.key) ? 'good' : t.gen > 2 ? '' : 'bad'}">
          <span class="cr-side-tag">${sideTag(t)}</span><span>${esc(t.text)} <small>T${t.tier}</small>${i === C.des ? ' <span class="cr-tag des">Desecrated</span>' : ''}${i === C.frac ? ' <span class="cr-tag frac">Fractured</span>' : ''}${i === C.crafted ? ' <span class="cr-tag">Crafted</span>' : ''}</span>
          ${isEx(i) && C.rarity === 'rare' ? `<button class="icon-btn cr-desbtn ${i === C.frac ? 'on' : ''}" data-action="craft-frac" data-i="${i}" title="${L('Fractured: Chaos, Annulment und Essenzen entfernen ihn nicht (nur einer pro Item)', 'Fractured: Chaos, Annulment and essences can’t remove it (one per item)')}">F</button>` : ''}
          ${C.hasCrafted && C.rarity === 'rare' && [...C.emotions, ...C.essences].some((e) => e.crafted && e.alts.includes(t)) ? `<button class="icon-btn cr-desbtn ${i === C.crafted ? 'on' : ''}" data-action="craft-crafted" data-i="${i}" title="${L('Crafted: kam per Liquid Emotion bzw. Essence of the Breach drauf (nur einer pro Item – der nächste geht erst, wenn er weg ist)', 'Crafted: came from a Liquid Emotion or Essence of the Breach (one per item – the next one only works once it is gone)')}">C</button>` : ''}
          ${boneKind() && isEx(i) && t.pool !== 'desecrated' ? `<button class="icon-btn cr-desbtn ${i === C.des ? 'on' : ''}" data-action="craft-des" data-i="${i}" title="${L('Kam per Desecrate drauf (dann geht kein weiteres Desecrate, Omen of Light entfernt ihn)', 'Came from Desecrate (no further desecration; Omen of Light removes it)')}">D</button>` : ''}
          <button class="icon-btn" data-action="craft-delmod" data-i="${i}" title="${L('Entfernen', 'Remove')}">${icon('x')}</button></li>`; }).join('')}</ul>`
        : `<p class="muted small">${C.rarity === 'normal' ? L('Weißes Item ohne Mods – oder Mods links mit + eintragen bzw. Item-Text einfügen.', 'White item without mods – or add mods on the left with + or paste item text.') : L('Noch keine Mods eingetragen.', 'No mods entered yet.')}</p>`}
      ${Object.keys(C.targets).length && blocked(C.mods) ? `<div class="cr-issue">${L('Blockiert: die fehlenden Ziele passen so nicht mehr drauf (Platz voll oder gleiche Mod-Gruppe in schlechterer Stufe). Erst einen Mod entfernen – Annulment oder Chaos.', 'Blocked: the missing targets no longer fit (slot full or same mod group in a worse tier). Remove a mod first – Annulment or Chaos.')}</div>` : ''}
      ${C.corrupt ? `<div class="cr-issue">${C.hasSac ? L(`Corrupted: nur noch ${SACRIFICE[boneKind()]} möglich (verbessert die Verzauberung, entfernt einen Mod).`, `Corrupted: only ${SACRIFICE[boneKind()]} still works (upgrades the enchantment, removes a mod).`) : L('Corrupted: das Item lässt sich nicht mehr verändern.', 'Corrupted: the item can no longer be modified.')}</div>` : ''}
      ${C.mods.length ? `<button class="btn btn-sm btn-ghost" data-action="craft-clear">${L('Item leeren', 'Clear item')}</button>` : ''}
    </section>`;
  }

  function runePicker() {
    if (!C.pools?.length) return '';
    return `<div class="cr-rune"><span class="muted small">${L('Rune im Sockel', 'Socketed rune')}</span><div class="seg">
      <button class="${!C.rune ? 'on' : ''}" data-action="craft-rune" data-r="">${L('keine', 'none')}</button>
      ${C.pools.map((k) => `<button class="${C.rune === k ? 'on' : ''}" data-action="craft-rune" data-r="${k}" title="${L(`Schaltet die ${RUNES[k].pool}-Mods frei`, `Unlocks the ${RUNES[k].pool} mods`)}">${esc(RUNES[k].name)}</button>`).join('')}</div></div>`;
  }
  function catPicker() {
    if (!catHere()) return '';
    return `<label class="cr-rune"><span class="muted small" title="${L('Mit Omen of Catalysing Exaltation: Mods mit passendem Tag werden beim nächsten Exalted Orb wahrscheinlicher (Annahme: 20 % Qualität = × 5). Kosten der Katalysatoren in die Basis-Kosten einrechnen.', 'With Omen of Catalysing Exaltation: mods with the matching tag become likelier on the next Exalted Orb (assumption: 20% quality = × 5). Add the catalyst cost to the base cost.')}">${L('Katalysator-Qualität (20 %)', 'Catalyst quality (20%)')}</span>
      <select class="select select-sm" data-change="craft-catal"><option value="">${L('keine', 'none')}</option>
        ${Object.entries(CATALYSTS).map(([k, [n]]) => `<option value="${k}" ${C.catal === k ? 'selected' : ''}>${esc(`${findCat(C.page)?.id === 'jewel' ? 'Refined ' : ''}${n} Catalyst`)}</option>`).join('')}</select></label>`;
  }
  const runeCost = () => (C.rune ? priceOf([RUNES[C.rune].name, "Artificer's Orb"]) ?? 0 : 0);

  function goalBox() {
    const f = feasibility();
    if (!f) return `<section class="cr-card"><h3>${L('Ziel', 'Target')}</h3><p class="muted small">${L(`Noch kein Ziel. Klappe links einen Mod auf und klicke bei der gewünschten Mindest-Stufe auf ${icon('target')}.`, `No target yet. Expand a mod on the left and click ${icon('target')} at the minimum tier you want.`)}</p></section>`;
    return `<section class="cr-card"><h3>${L('Ziel', 'Target')} <button class="btn btn-xs btn-ghost" data-action="craft-cleartargets">${L('leeren', 'clear')}</button></h3>
      <ul class="cr-list">${f.per.map(({ g, p }) => `<li><span class="cr-side-tag">${sideTag(g)}</span><span>${esc(g.label)} <small>T${C.targets[g.key]}+</small></span>
        ${p == null ? `<span class="cr-p">${g.pool === 'corrupted' ? 'Vaal' : g.pool === 'bloodmark' ? 'Bloodvial' : GENESIS[g.pool] ? 'Genesis Tree' : g.tiers[0].emo ? 'Liquid Emotion' : g.tiers[0].essOnly ? L('Essenz', 'Essence') : 'Desecrate'}</span>` : `<span class="cr-p" title="${L('Chance pro zufälligem Mod (Exalted Orb auf leerem Platz derselben Seite)', 'Chance per random mod (Exalted Orb on a free slot of the same side)')}">${pct(p)}</span>`}
        <button class="icon-btn" data-action="craft-target" data-key="${esc(g.key)}" data-tier="0" title="${L('Ziel entfernen', 'Remove target')}">${icon('x')}</button></li>`).join('')}</ul>
      <div class="cr-verdict ${f.ok ? 'ok' : 'no'}">${f.ok ? `${icon('check')} ${L('Möglich', 'Possible')} – ${f.need[0]} ${L('Präfix(e)', 'prefix(es)')}, ${f.need[1]} ${L('Suffix(e)', 'suffix(es)')}` : `${icon('x')} ${L('So nicht möglich', 'Not possible like this')}`}</div>
      ${f.issues.map((i) => `<div class="cr-issue">${esc(i)}</div>`).join('')}
      ${f.notes.map((i) => `<p class="muted small">${esc(i)}</p>`).join('')}
    </section>`;
  }

  function stepBox() {
    if (!Object.keys(C.targets).length) return '';
    const list = actions();
    if (C.corrupt && !list.length) return `<section class="cr-card"><h3>${L('Nächster Schritt', 'Next step')}</h3><p class="muted small">${L('Corrupted – hier geht nichts mehr. Vaal Orb immer erst ganz am Ende benutzen.', 'Corrupted – nothing more to do. Always use a Vaal Orb last.')}</p></section>`;
    if (!list.length) return `<section class="cr-card"><h3>${L('Nächster Schritt', 'Next step')}</h3><p class="muted small">${L('Für diesen Zustand gibt es keinen passenden Schritt.', 'No matching step for this state.')}</p></section>`;
    for (const a of list) a.price = priceOf(a.cost);
    const stuck = blocked(C.mods);
    const score = (a) => (a.lock != null ? a.lock * 0.3 : stuck && a.clean != null ? a.clean - a.loss * 0.5 : a.clean != null ? -1 : a.gain);
    list.sort((a, b) => score(b) - score(a) || a.block - b.block || a.loss - b.loss);
    if (!stuck) for (const a of list) if (a.clean != null) a.clean = null;
    const useful = list.filter((a) => a.gain > 0 || a.clean > 0 || a.lock > 0);
    const shown = C.all || !useful.length ? list : useful.slice(0, 8);
    const best = list[0];
    return `<section class="cr-card"><h3>${L('Nächster Schritt', 'Next step')}</h3>
      <div class="table-wrap"><table class="cr-steps"><thead><tr><th>${L('Schritt', 'Step')}</th>
        <th class="num" title="${L('Bringt mindestens einen Ziel-Mod mehr, ohne einen zu verlieren', 'Adds at least one more target mod without losing one')}">${L('Treffer', 'Hit')}</th>
        <th class="num" title="${L('Ein Ziel-Mod, der schon drauf ist, geht verloren', 'A target mod already on the item is lost')}">${L('Verlust', 'Loss')}</th>
        <th class="num" title="${L('Danach passen die fehlenden Ziele nicht mehr (Platz voll oder gleiche Mod-Gruppe in schlechter Stufe) – nur mit Chaos/Annulment zu retten', 'Afterwards the missing targets no longer fit (slot full or same mod group in a worse tier) – only fixable with Chaos/Annulment')}">${L('Blockiert', 'Blocked')}</th>
        <th class="num">${L('Fertig', 'Done')}</th><th class="num">${L('Preis', 'Price')}</th></tr></thead><tbody>
        ${shown.map((a) => `<tr class="${a === best && score(a) > 0 ? 'best' : ''}"><td><b>${esc(a.name)}</b>${a.note ? `<small>${esc(a.note)}</small>` : ''}</td>
          <td class="num good">${a.lock != null ? `<span title="${L('Chance, dass ein Ziel-Mod fest wird', 'Chance that a target mod gets locked')}">${pct(a.lock)}†</span>` : a.clean != null ? `<span title="${L('Entfernt einen unerwünschten Mod', 'Removes an unwanted mod')}">${pct(a.clean)}*</span>` : pct(a.gain)}</td>
          <td class="num ${a.loss ? 'bad' : 'muted'}">${pct(a.loss)}</td><td class="num ${a.block ? 'warn' : 'muted'}">${pct(a.block)}</td>
          <td class="num">${pct(a.done)}</td><td class="num muted">${fmtPrice(a.price)}</td></tr>`).join('')}
      </tbody></table></div>
      ${list.length > shown.length || C.all ? `<button class="btn btn-sm btn-ghost" data-action="craft-all">${C.all ? L('Weniger zeigen', 'Show fewer') : L(`Alle ${list.length} Schritte zeigen`, `Show all ${list.length} steps`)}</button>` : ''}
      <p class="muted small">${list.some((a) => a.lock != null) ? L('† bei Fracturing: Chance, dass ein Ziel-Mod fest wird. ', '† for Fracturing: chance that a target mod gets locked. ') : ''}${L('* bei Annulment: Chance, einen unerwünschten Mod zu entfernen. Preise pro Anwendung (Währung + Omen) von poe.ninja, Liga aus den Preis-Einstellungen. Ø-Gesamtkosten einer ganzen Strategie rechnet der Rechner noch nicht.', '* for Annulment: chance to remove an unwanted mod. Prices per use (currency + omen) from poe.ninja, league from the price settings. Average total cost of a full strategy is not calculated yet.')}</p>
    </section>`;
  }

  /* ---------------------------------------------------------- Simulator
     Schritte wie bei craftofexile: Aktion → Bedingung prüfen → bei Erfolg weiter/Ende/Sprung,
     sonst Neustart (neue Basis), wiederholen oder Sprung. Zufall mit denselben Gewichtungen wie der Rechner. */
  const LV = { t: [0, 44, 70], r: [0, 35, 50] };
  /** Genesis Tree: Kürzel, freigeschaltete Pools, Name */
  const GEN_WAYS = [['m', ['breach_minion'], 'Minion'], ['c', ['breach_caster'], 'Caster'], ['b', ['breach_minion', 'breach_caster'], 'Minion + Caster']];
  const genName = (label, sure) => `${wombgift()} (${sure ? L(`${sure}× ${label} garantiert`, `${sure}× ${label} guaranteed`) : L(`${label}-Mods möglich`, `${label} mods possible`)})`;
  const PRE = ['', 'Greater ', 'Perfect '];
  /** Alle Aktionen des Simulators: id → {name, cost, run(state)} (run gibt null zurück, wenn nicht anwendbar) */
  function simActs() {
    if (C.simActs?.page === C.page && C.simActs.ilvl === C.ilvl && C.simActs.rune === C.rune && C.simActs.catal === C.catal) return C.simActs.list;
    const cache = new Map();
    // berechtigte Mod-Gruppen je (Mindeststufe, Seite) – Auswahl erst Gruppe, dann Stufe
    const elig = (minLvl, side) => {
      const k = minLvl + '|' + side;
      if (!cache.has(k)) cache.set(k, C.groups.filter((g) => !side || g.gen === side).map((g) => {
        const tiers = g.tiers.filter((t) => t.w && t.lvl <= C.ilvl && t.lvl >= minLvl && live(t));
        return { g, tiers, w: tiers.reduce((s, t) => s + t.w, 0) };
      }).filter((e) => e.w));
      return cache.get(k);
    };
    const roll = (list, w) => { let x = Math.random() * w; for (const e of list) if ((x -= e.w) <= 0) return e; return list[list.length - 1]; };
    // opt.homog: nur Gruppen mit einem Tag der vorhandenen Mods; opt.cat: Katalysator-Gruppen × CAT_MULT
    const pick = (mods, rarity, minLvl = 0, side = 0, opt = {}) => {
      const used = sides(mods), max = lim(mods, rarity), fams = new Set(mods.flatMap((i) => T(i).fam)), tags = opt.homog && modTags(mods);
      const list = elig(minLvl, side).filter((e) => used[e.g.gen - 1] < max[e.g.gen - 1] && !e.g.fam.some((f) => fams.has(f)) && (!tags || e.g.tags.some((x) => tags.has(x))));
      if (!list.length) return null;
      let e;
      if (opt.cat) {
        const ws = list.map((x) => x.w * (catHit(x.g) ? CAT_MULT : 1));
        let x = Math.random() * ws.reduce((a, b) => a + b, 0);
        e = list.find((_, k) => (x -= ws[k]) <= 0) || list[list.length - 1];
      } else e = roll(list, list.reduce((s, x) => s + x.w, 0));
      return roll(e.tiers, e.w).i;
    };
    const add = (mods, rarity, minLvl, side, opt) => { const i = pick(mods, rarity, minLvl, side, opt); return i == null ? null : [...mods, i]; };
    // keep = fractured Mod (wird nie entfernt)
    const remove = (mods, side = 0, lowest = false, keep = null) => {
      let c = mods.filter((i) => isEx(i) && i !== keep && (!side || T(i).gen === side));
      if (lowest && c.length) { const lo = Math.min(...c.map((i) => T(i).lvl)); c = c.filter((i) => T(i).lvl === lo); }
      if (!c.length) return null;
      const x = c[Math.floor(Math.random() * c.length)];
      return mods.filter((i) => i !== x);
    };
    const list = [];
    // Corrupted: nichts geht mehr. Der Desecrated-Mod (d) bleibt markiert, solange er drauf ist.
    // anyState: auch auf corrupted Items (Orb of Sacrifice). Desecrated (d), fractured (f) und Katalysator-Qualität (q) bleiben erhalten.
    const def = (id, name, cost, run, note = '', anyState = false) => list.push({ id, name, cost, note, run: (s) => {
      if (s.c && !anyState) return null;
      const o = run(s);
      if (o && o.d === undefined && s.d != null && o.mods.includes(s.d)) o.d = s.d;
      if (o && o.f === undefined && s.f != null && o.mods.includes(s.f)) o.f = s.f;
      if (o && o.k === undefined && s.k != null && o.mods.includes(s.k)) o.k = s.k;   // Crafted-Mod
      if (o && o.q === undefined) o.q = s.q;
      return o;
    } });
    for (const k of [0, 1, 2]) {
      def(`tra${k}`, `${PRE[k]}Orb of Transmutation`, [`${PRE[k]}Orb of Transmutation`], (s) => s.r === 'normal' && (s = add([], 'magic', LV.t[k])) && { r: 'magic', mods: s });
      def(`aug${k}`, `${PRE[k]}Orb of Augmentation`, [`${PRE[k]}Orb of Augmentation`], (s) => s.r === 'magic' && s.mods.length < 2 && (s = add(s.mods, 'magic', LV.t[k])) && { r: 'magic', mods: s });
      def(`reg${k}`, `${PRE[k]}Regal Orb`, [`${PRE[k]}Regal Orb`], (s) => s.r === 'magic' && (s = add(s.mods, 'rare', LV.r[k])) && { r: 'rare', mods: s });
    }
    def('reg0s', 'Regal Orb + Omen of Sinistral Coronation', ['Regal Orb', 'Omen of Sinistral Coronation'], (s) => s.r === 'magic' && (s = add(s.mods, 'rare', 0, 1)) && { r: 'rare', mods: s });
    def('reg0d', 'Regal Orb + Omen of Dextral Coronation', ['Regal Orb', 'Omen of Dextral Coronation'], (s) => s.r === 'magic' && (s = add(s.mods, 'rare', 0, 2)) && { r: 'rare', mods: s });
    def('reg0h', 'Regal Orb + Omen of Homogenising Coronation', ['Regal Orb', 'Omen of Homogenising Coronation'], (s) => s.r === 'magic' && (s = add(s.mods, 'rare', 0, 0, { homog: true })) && { r: 'rare', mods: s }, L('Mod mit gleichem Tag wie ein vorhandener', 'mod sharing a tag with an existing one'));
    const alch = (order) => (s) => {
      if (s.r !== 'normal') return null;
      let mods = [];
      for (const side of order ? [...order].sort(() => Math.random() - 0.5) : [0, 0, 0, 0]) mods = add(mods, 'rare', 0, side) || mods;
      return { r: 'rare', mods };
    };
    def('alc', 'Orb of Alchemy', ['Orb of Alchemy'], alch(null));
    def('alcs', 'Orb of Alchemy + Omen of Sinistral Alchemy', ['Orb of Alchemy', 'Omen of Sinistral Alchemy'], alch([1, 1, 1, 2]));
    def('alcd', 'Orb of Alchemy + Omen of Dextral Alchemy', ['Orb of Alchemy', 'Omen of Dextral Alchemy'], alch([1, 2, 2, 2]));
    for (const k of [0, 1, 2]) {
      const ex = `${PRE[k]}Exalted Orb`, ch = `${PRE[k]}Chaos Orb`, lv = LV.r[k];
      const exalt = (side, two, opt) => (s) => {
        if (s.r !== 'rare' || s.mods.length >= room(s.mods) - (two ? 1 : 0) || (opt?.cat && !s.q)) return null;
        let m = add(s.mods, 'rare', lv, side, opt);
        if (opt?.cat) return m && { r: 'rare', mods: m, q: false };   // Qualität verbraucht
        if (m && two) m = add(m, 'rare', lv, side) || m;
        return m && { r: 'rare', mods: m };
      };
      def(`exa${k}`, ex, [ex], exalt(0));
      def(`exa${k}s`, `${ex} + Omen of Sinistral Exaltation`, [ex, 'Omen of Sinistral Exaltation'], exalt(1));
      def(`exa${k}d`, `${ex} + Omen of Dextral Exaltation`, [ex, 'Omen of Dextral Exaltation'], exalt(2));
      def(`exa${k}g`, `${ex} + Omen of Greater Exaltation`, [ex, 'Omen of Greater Exaltation'], exalt(0, true));
      if (!k) def('exa0h', `${ex} + Omen of Homogenising Exaltation`, [ex, 'Omen of Homogenising Exaltation'], exalt(0, false, { homog: true }), L('Mod mit gleichem Tag wie ein vorhandener', 'mod sharing a tag with an existing one'));
      if (!k && C.catal) def('exa0c', `${ex} + Omen of Catalysing Exaltation`, [ex, 'Omen of Catalysing Exaltation'], exalt(0, false, { cat: true }), L(`${CATALYSTS[C.catal][0]}-Mods × ${CAT_MULT}, verbraucht die Qualität`, `${CATALYSTS[C.catal][0]} mods × ${CAT_MULT}, consumes the quality`));
      const chaos = (side, lowest) => (s) => {
        if (s.r !== 'rare' || !s.mods.length) return null;
        const r = remove(s.mods, side, lowest, s.f);
        const m = r && add(r, 'rare', lv);
        return m && { r: 'rare', mods: m };
      };
      def(`cha${k}`, ch, [ch], chaos(0));
      def(`cha${k}w`, `${ch} + Omen of Whittling`, [ch, 'Omen of Whittling'], chaos(0, true));
      def(`cha${k}s`, `${ch} + Omen of Sinistral Erasure`, [ch, 'Omen of Sinistral Erasure'], chaos(1));
      def(`cha${k}d`, `${ch} + Omen of Dextral Erasure`, [ch, 'Omen of Dextral Erasure'], chaos(2));
    }
    const annul = (side) => (s) => { if (s.r === 'normal') return null; const m = remove(s.mods, side, false, s.f); return m && { r: s.r, mods: m }; };
    def('ann', 'Orb of Annulment', ['Orb of Annulment'], annul(0));
    def('anns', 'Orb of Annulment + Omen of Sinistral Annulment', ['Orb of Annulment', 'Omen of Sinistral Annulment'], annul(1));
    def('annd', 'Orb of Annulment + Omen of Dextral Annulment', ['Orb of Annulment', 'Omen of Dextral Annulment'], annul(2));
    def('ann2', 'Orb of Annulment + Omen of Greater Annulment', ['Orb of Annulment', 'Omen of Greater Annulment'], (s) => {
      if (s.r === 'normal') return null;
      const m = remove(s.mods, 0, false, s.f), m2 = m && remove(m, 0, false, s.f);
      return m2 && { r: s.r, mods: m2 };
    }, L('entfernt 2 zufällige Mods', 'removes 2 random mods'));
    // Fracturing Orb: ein zufälliger Mod eines seltenen Items mit mind. 4 Mods wird fest (nur einer pro Item)
    def('frac', 'Fracturing Orb', ['Fracturing Orb'], (s) => {
      const ex = s.mods.filter(isEx);
      if (s.r !== 'rare' || s.f != null || ex.length < 4) return null;
      return { r: 'rare', mods: s.mods, f: ex[Math.floor(Math.random() * ex.length)] };
    }, L('macht einen zufälligen Mod fest – ab 4 Mods', 'locks a random mod – needs 4 mods'));
    C.essences.forEach((e, n) => {
      const t = e.tier;
      if (t.lvl > C.ilvl) return;
      const fits = (m) => !clash(m, t) && sides(m)[t.gen - 1] < lim(m)[t.gen - 1];
      const perfect = (side) => (s) => {
        if (s.r !== 'rare' || !s.mods.length || (e.crafted && s.k != null) || (e.frac && s.f != null)) return null;
        const m = remove(s.mods, side, false, s.f);
        return m && fits(m) ? { r: 'rare', mods: [...m, t.i], ...(e.crafted ? { k: t.i } : {}), ...(e.frac ? { f: t.i } : {}) } : null;
      };
      def(`ess${n}`, e.name, [e.name], e.perfect ? perfect(0) : (s) => (s.r === 'magic' && fits(s.mods) ? { r: 'rare', mods: [...s.mods, t.i] } : null));
      if (e.perfect) {   // Crystallisation-Omen: entfernt nur Präfix bzw. Suffix
        def(`ess${n}s`, `${e.name} + Omen of Sinistral Crystallisation`, [e.name, 'Omen of Sinistral Crystallisation'], perfect(1), L('entfernt einen Präfix', 'removes a prefix'));
        def(`ess${n}d`, `${e.name} + Omen of Dextral Crystallisation`, [e.name, 'Omen of Dextral Crystallisation'], perfect(2), L('entfernt einen Suffix', 'removes a suffix'));
      }
    });
    // Liquid Emotions (Juwelen)
    C.emotions.forEach((e, n) => def(`emo${n}`, e.name, [e.name], (s) => {
      if (s.r !== 'rare') return null;
      const outs = emotionOuts(e, s);
      if (!outs.length) return null;
      const o = roll(outs, outs.reduce((x, v) => x + v.w, 0));
      return { r: 'rare', mods: o.mods, k: o.t.i, ...(e.frac ? { f: o.t.i } : {}) };
    }, emoNote(e)));
    // Genesis Tree: ein Wombgift wird zum fertigen seltenen Item – mit freigeschaltetem Minion-/Caster-Pool, auf Wunsch mit 1–2 garantierten Mods daraus
    if (C.hasGenesis) for (const [way, pools, label] of GEN_WAYS) {
      const mk = (can) => C.groups.map((g) => { const tiers = g.tiers.filter((t) => t.w && t.lvl <= C.ilvl && can(t)); return { g, tiers, w: tiers.reduce((a, t) => a + t.w, 0) }; }).filter((x) => x.w);
      const own = mk((t) => pools.includes(t.pool)), all = mk((t) => live(t) || pools.includes(t.pool));
      if (own.length) for (const sure of way === 'b' ? [0] : [0, 1, 2]) def(`gen${way}${sure}`, genName(label, sure), [wombgift()], (s) => {
        if (s.r !== 'normal') return null;
        let mods = [];
        for (let i = 0; i < GEN_MODS; i++) {
          const used = sides(mods), max = lim(mods), fams = new Set(mods.flatMap((x) => T(x).fam));
          const cand = (i < sure ? own : all).filter((x) => used[x.g.gen - 1] < max[x.g.gen - 1] && !x.g.fam.some((f) => fams.has(f)));
          if (!cand.length) break;
          const x = roll(cand, cand.reduce((a, c) => a + c.w, 0));
          mods = [...mods, roll(x.tiers, x.w).i];
        }
        return { r: 'rare', mods };
      }, L(`seltenes Item mit ${GEN_MODS} Mods (Annahme, simuliert)`, `rare item with ${GEN_MODS} mods (assumption, simulated)`));
    }
    // Desecrate: Knochen fügt einen verdeckten Mod hinzu (Platz voll → zufälliger Mod fliegt raus), Aufdecken zeigt 3 Optionen,
    // davon mindestens eine exklusive (ab Item-Level 65). Gewählt wird ein fehlender Ziel-Mod, sonst irgendeine Option.
    const kind = boneKind();
    if (kind) {
      const exAll = C.tiers.filter((t) => t.pool === 'desecrated' && t.lvl <= C.ilvl);
      const exOther = [...exAll, ...C.tiers.filter((t) => t.pool === 'breach_otherworldly')];   // Altered Collarbone
      const drawFrom = (norm, ex, avoid) => {
        const items = [];
        let tot = 0;
        for (const e of norm) if (!avoid.has(e.g.key)) { items.push([e.w, e]); tot += e.w; }
        for (const t of ex) if (!avoid.has(t.group.key)) { items.push([t.w, t]); tot += t.w; }
        if (!tot) return null;
        let x = Math.random() * tot, hit = items[items.length - 1][1];
        for (const [w, it] of items) if ((x -= w) <= 0) { hit = it; break; }
        return hit.g ? roll(hit.tiers, hit.w).i : hit.i;
      };
      const reveal = (mods, side, ml, lord, echoes, other) => {
        const fams = new Set(mods.flatMap((i) => T(i).fam));
        const norm = elig(ml, side).filter((e) => !e.g.fam.some((f) => fams.has(f)));
        const ex = (other ? exOther : exAll).filter((t) => t.gen === side && !t.fam.some((f) => fams.has(f)));
        const exL = lord && ex.some((t) => t.tags.includes(lord)) ? ex.filter((t) => t.tags.includes(lord)) : ex;
        const got = hits(mods), good = (i) => C.targets[T(i).key] && T(i).tier <= C.targets[T(i).key] && !got.has(T(i).key);
        let any = null;
        for (let round = 0; round < (echoes ? 2 : 1); round++) {
          const avoid = new Set(), opts = [];
          for (let k = 0; k < 3; k++) {
            const i = k === 0 && exL.length ? drawFrom([], exL, avoid) : drawFrom(norm, ex, avoid);
            if (i == null) break;
            avoid.add(T(i).group.key); opts.push(i);
          }
          if (!opts.length) return null;
          const g = opts.find(good);
          if (g != null) return g;
          any = opts[Math.floor(Math.random() * opts.length)];
        }
        return any;
      };
      // Omen of Putrefaction: alle Mods (außer fractured) weg, jeder freie Platz bekommt einen Desecrated-Mod (aufgedeckt wie sonst), dann corrupted
      const putrefy = (ml, maxIl, other) => (s) => {
        if (s.r !== 'rare' || (maxIl && C.ilvl > maxIl)) return null;
        let mods = s.f != null ? [s.f] : [];
        const [p0, s0] = sides(mods), mx2 = lim(mods), slots = [...Array(Math.max(0, mx2[0] - p0)).fill(1), ...Array(Math.max(0, mx2[1] - s0)).fill(2)].sort(() => Math.random() - 0.5);
        for (const side of slots) { const i = reveal(mods, side, ml, '', false, other); if (i != null) mods = [...mods, i]; }
        return { r: 'rare', mods, c: true, d: undefined, f: s.f };
      };
      const desecrate = (ml, maxIl, side0, lord, echoes, other) => (s) => {
        if (s.r !== 'rare' || s.d != null || (maxIl && C.ilvl > maxIl)) return null;
        let mods = s.mods, side = side0;
        const [p, x] = sides(mods), mxs = lim(mods), full = (g) => (g === 1 ? p : x) >= mxs[g - 1];
        if (side && full(side)) mods = remove(mods, side, false, s.f);
        else if (!side && mods.length >= mxs[0] + mxs[1]) { const before = mods; mods = remove(mods, 0, false, s.f); side = mods && T(before.find((i) => !mods.includes(i))).gen; }
        else if (!side) side = !full(1) && !full(2) ? (Math.random() < 0.5 ? 1 : 2) : full(1) ? 2 : 1;
        if (!mods) return null;
        const i = reveal(mods, side, ml, lord, echoes, other);
        return i == null ? null : { r: 'rare', mods: [...mods, i], d: i };
      };
      for (const [k, pre, lim] of BONES) {
        if (kind === 'Cranium' && k !== 'p') continue;
        const bone = `${pre} ${kind}`, ml = lim.min || 0, mx = lim.max || 0;
        const note = [lim.max ? L(`nur bis Item-Level ${lim.max}`, `item level ${lim.max} max`) : '', ml ? L(`Optionen ab Stufe ${ml}`, `options level ${ml}+`) : ''].filter(Boolean).join(', ');
        const both = (x) => [x, note].filter(Boolean).join(', ');
        def(`des${k}`, bone, [bone], desecrate(ml, mx, 0), both(L('dann aufdecken (simuliert)', 'then reveal (simulated)')));
        def(`des${k}s`, `${bone} + Omen of Sinistral Necromancy`, [bone, 'Omen of Sinistral Necromancy'], desecrate(ml, mx, 1), both(L('nur Präfix', 'prefix only')));
        def(`des${k}d`, `${bone} + Omen of Dextral Necromancy`, [bone, 'Omen of Dextral Necromancy'], desecrate(ml, mx, 2), both(L('nur Suffix', 'suffix only')));
        def(`des${k}e`, `${bone} + Omen of Abyssal Echoes`, [bone, 'Omen of Abyssal Echoes'], desecrate(ml, mx, 0, '', true), both(L('Optionen einmal neu würfeln', 'reroll the options once')));
        for (const l of lordsHere()) def(`des${k}${l[0]}`, `${bone} + ${LORDS[l]}`, [bone, LORDS[l]], desecrate(ml, mx, 0, l), both(L(`garantiert eine ${l[0].toUpperCase() + l.slice(1)}-Option`, `guarantees a ${l[0].toUpperCase() + l.slice(1)} option`)));
        def(`des${k}p`, `${bone} + Omen of Putrefaction`, [bone, 'Omen of Putrefaction'], putrefy(ml, mx, false), both(L('ersetzt alle Mods durch Desecrated-Mods, dann corrupted (simuliert)', 'replaces all mods with desecrated ones, then corrupted (simulated)')));
      }
      // Altered Collarbone (Ring/Amulett/Gürtel): Aufdecken mit Chance auf Otherworldly-Mods (Breach)
      if (kind === 'Collarbone' && exOther.length > exAll.length) {
        const bone = 'Altered Collarbone', note = L('auch Otherworldly-Mods möglich (simuliert)', 'otherworldly mods possible too (simulated)');
        def('desx', bone, [bone], desecrate(0, 0, 0, '', false, true), note);
        def('desxs', `${bone} + Omen of Sinistral Necromancy`, [bone, 'Omen of Sinistral Necromancy'], desecrate(0, 0, 1, '', false, true), L('nur Präfix', 'prefix only'));
        def('desxd', `${bone} + Omen of Dextral Necromancy`, [bone, 'Omen of Dextral Necromancy'], desecrate(0, 0, 2, '', false, true), L('nur Suffix', 'suffix only'));
        def('desxe', `${bone} + Omen of Abyssal Echoes`, [bone, 'Omen of Abyssal Echoes'], desecrate(0, 0, 0, '', true, true), L('Optionen einmal neu würfeln', 'reroll the options once'));
        def('desxp', `${bone} + Omen of Putrefaction`, [bone, 'Omen of Putrefaction'], putrefy(0, 0, true), L('ersetzt alle Mods, dann corrupted (simuliert)', 'replaces all mods, then corrupted (simulated)'));
      }
      def('annl', 'Orb of Annulment + Omen of Light', ['Orb of Annulment', 'Omen of Light'],
        (s) => (s.d != null && s.r !== 'normal' ? { r: s.r, mods: s.mods.filter((i) => i !== s.d) } : null), L('entfernt nur den Desecrated-Mod', 'removes only the desecrated mod'));
    }
    // Bloodvial: ersetzt einen Suffix nach Wahl (hier: einen unerwünschten, nie fractured) durch einen zufälligen Bloodmark-Mod.
    // Annahmen: magisch oder selten, höchstens ein Bloodmark pro Item, Item wird nicht corrupted.
    const blood = C.tiers.filter((t) => t.pool === 'bloodmark' && t.lvl <= C.ilvl), vial = bloodVial();
    if (blood.length && vial) {
      def('blood', vial, [vial], (s) => {
        if (s.r === 'normal' || s.mods.some(isBlood)) return null;
        const good = (i) => C.targets[T(i).key] && T(i).tier <= C.targets[T(i).key];
        const bad = s.mods.filter((i) => isEx(i) && T(i).gen === 2 && i !== s.f && !good(i));
        if (!bad.length) return null;
        const x = bad[Math.floor(Math.random() * bad.length)], rest = s.mods.filter((i) => i !== x);
        const fams = new Set(rest.flatMap((i) => T(i).fam).filter(Boolean));
        const cand = blood.filter((t) => !t.fam.some((f) => f && fams.has(f)));
        if (!cand.length) return null;
        return { r: s.r, mods: [...rest, roll(cand, cand.reduce((a, t) => a + t.w, 0)).i] };
      }, L('ersetzt einen unerwünschten Suffix durch einen zufälligen Bloodmark-Mod', 'replaces an unwanted suffix with a random bloodmark mod'));
    }
    // Vaal Orb: 4 gleich wahrscheinliche Ausgänge – nichts, bis zu 3 Mods neu würfeln, Verzauberung,
    // Sockel (Juwel: Mod hinzufügen oder entfernen). Danach corrupted.
    if (C.hasVaal) {
      const ench = C.tiers.filter((t) => t.pool === 'corrupted' && t.lvl <= C.ilvl), ew = ench.reduce((x, t) => x + t.w, 0);
      const jewel = findCat(C.page)?.id === 'jewel';
      const vaalRun = (change) => (s) => {
        let mods = [...s.mods];
        const o = change ? 1 + Math.floor(Math.random() * 3) : Math.floor(Math.random() * 4);
        if (o === 1) {
          for (const i of mods.filter((x) => isEx(x) && x !== s.f).sort(() => Math.random() - 0.5).slice(0, 3)) {
            const rest = mods.filter((x) => x !== i), n = pick(rest, s.r === 'normal' ? 'rare' : s.r, 0, T(i).gen);
            mods = n == null ? rest : [...rest, n];
          }
        } else if (o === 2 && ew) mods.push(roll(ench, ew).i);
        else if (o === 3 && jewel) mods = (Math.random() < 0.5 ? remove(mods, 0, false, s.f) : add(mods, 'any', 0, 0)) || mods;
        return { r: s.r, mods, c: true, d: s.d != null && mods.includes(s.d) ? s.d : undefined, f: s.f };
      };
      def('vaal', 'Vaal Orb', ['Vaal Orb'], vaalRun(false), L('1 von 4: Verzauberung, 1 von 4: bis zu 3 Mods neu – danach unveränderbar (simuliert)', '1 in 4: enchantment, 1 in 4: up to 3 mods rerolled – unmodifiable afterwards (simulated)'));
      def('vaalc', 'Vaal Orb + Omen of Corruption', ['Vaal Orb', 'Omen of Corruption'], vaalRun(true), L('immer eine Änderung: je 1 von 3 Verzauberung / Mods neu / Sockel (simuliert)', 'always a change: 1 in 3 each enchantment / mods rerolled / socket (simulated)'));
    }
    // Orb of Sacrifice: nur auf seltenem, corrupted Item mit Vaal-Verzauberung – verbessert sie und entfernt einen zufälligen Mod
    if (C.hasSac) {
      const name = SACRIFICE[boneKind()];
      def('sac', name, [name], (s) => {
        if (!s.c || s.r !== 'rare') return null;
        const e = s.mods.find((i) => C.up.has(i));
        if (e == null || s.mods.some((i) => T(i).gen === 6)) return null;
        const ex = s.mods.filter((i) => isEx(i) && i !== s.f), x = ex.length ? ex[Math.floor(Math.random() * ex.length)] : null;
        return { r: 'rare', mods: [...s.mods.filter((i) => i !== e && i !== x), C.up.get(e)], c: true };
      }, L('verbessert die Verzauberung, entfernt einen zufälligen Mod', 'upgrades the enchantment, removes a random mod'), true);
    }
    C.simActs = { page: C.page, ilvl: C.ilvl, rune: C.rune, catal: C.catal, list, byId: new Map(list.map((a) => [a.id, a])) };
    return list;
  }
  const actById = (id) => (simActs(), C.simActs.byId.get(id));

  const CONDS = {
    none: [['immer', 'always'], null],
    count: [['mind. n Ziel-Mods', 'at least n target mods'], 'n'],
    all: [['alle Ziel-Mods', 'all target mods'], null],
    has: [['bestimmter Ziel-Mod', 'specific target mod'], 'key'],
    pfree: [['Präfix frei', 'open prefix'], null],
    sfree: [['Suffix frei', 'open suffix'], null],
    bad: [['höchstens n unerwünschte Mods', 'at most n unwanted mods'], 'n'],
  };
  function check(c, s) {
    const got = hits(s.mods), [p, x] = sides(s.mods), max = lim(s.mods, s.r);
    switch (c.type) {
      case 'count': return got.size >= (c.n || 1);
      case 'all': return got.size >= Object.keys(C.targets).length;
      case 'has': return got.has(c.key);
      case 'pfree': return p < max[0] || (s.r === 'magic' && p < C.cap);
      case 'sfree': return x < max[1] || (s.r === 'magic' && x < C.cap);
      case 'bad': return s.mods.filter((i) => isEx(i) && !got.has(T(i).key)).length <= (c.n || 0);
      default: return true;
    }
  }
  const newStep = (act) => ({ act, cond: { type: 'none', n: 1, key: '' }, ok: 'next', fail: 'restart' });

  /** Vorlagen für typische Strategien */
  function simTemplate(kind) {
    const steps = [];
    const st = (act, type, ok, fail, extra = {}) => steps.push({ act, cond: { type, n: 1, key: '', ...extra }, ok, fail });
    const n = Object.keys(C.targets).length || 1;
    if (kind === 'chaos') { st('alc', 'none', 'next', 'next'); st('cha0', 'all', 'end', 'loop'); }
    if (kind === 'exalt') {
      st('tra2', 'count', 'next', 'restart'); st('aug2', 'none', 'next', 'next'); st('reg2', 'none', 'next', 'next');
      st('exa2', 'none', 'next', 'next'); st('exa2', 'none', 'next', 'next'); st('exa2', 'count', 'end', 'restart', { n });
    }
    if (kind === 'ess' && C.emotions.length) {   // Juwel: erst die anderen Ziele, dann die Emotion (ersetzt einen Mod)
      const e = C.emotions.findIndex((x) => x.alts.some((t) => C.targets[t.key]));
      st('alc', 'none', 'next', 'next');
      if (n > 1) st('cha0', 'count', 'next', 'loop', { n: n - 1 });
      st(`emo${Math.max(0, e)}`, 'all', 'end', 'restart');
    } else if (kind === 'ess') {
      const e = C.essences.findIndex((x) => !x.perfect && C.targets[x.tier.key] && x.tier.lvl <= C.ilvl);
      st('tra2', 'none', 'next', 'next'); st(e >= 0 ? `ess${e}` : 'reg2', 'none', 'next', 'next');
      st('exa2', 'none', 'next', 'next'); st('exa2', 'none', 'next', 'next'); st('exa2', 'count', 'end', 'restart', { n });
    }
    return steps;
  }

  /** Simulation in Häppchen (Oberfläche bleibt bedienbar) */
  function simStart() {
    const steps = C.sim.steps;
    if (!steps.length) { toast(L('Erst Schritte hinzufügen.', 'Add some steps first.')); return; }
    if (steps.some((s) => !actById(s.act))) { toast(L('Ein Schritt hat keine gültige Aktion.', 'A step has no valid action.')); return; }
    const want = Math.max(1, Math.min(100000, +C.sim.runs || 1000));
    const start = C.sim.from === 'item' ? calcState() : { r: 'normal', mods: [], q: !!C.catal };
    const R = { done: 0, bases: 1, actions: 0, aborted: 0, use: {}, step: steps.map(() => ({ run: 0, ok: 0, skip: 0 })),
      costs: [], items: [], dist: {}, t0: performance.now(), running: true, want };
    let cur = { ...start, mods: [...start.mods] }, at = 0, sinceBase = 0, spent = 0, basesNow = 1, tries = 0;
    const price = (a) => { const p = priceOf(a.cost); return p == null ? 0 : p; };
    const LIMIT = 2e6, PER_BASE = 10000;
    const restart = () => { cur = { ...start, mods: [...start.mods] }; at = 0; sinceBase = 0; R.bases++; basesNow++; };
    C.simRes = R;
    const chunk = () => {
      if (!R.running || C.simRes !== R || !C.data) return;   // gestoppt, verworfen oder andere Item-Klasse gewählt
      const until = performance.now() + 25;
      while (performance.now() < until && R.done < want && R.actions < LIMIT && tries < 5 * LIMIT) {
        for (let n = 0; n < 200 && R.done < want; n++) {
          const step = steps[at], a = actById(step.act), stat = R.step[at];
          stat.run++; tries++;
          const next = a.run(cur);
          sinceBase++;
          if (next) { R.actions++; R.use[a.id] = (R.use[a.id] || 0) + 1; spent += price(a); cur = next; } else stat.skip++;
          const ok = !!next && check(step.cond, cur);
          // nicht anwendbar ohne Bedingung → Schritt überspringen
          let to = ok ? step.ok : !next && step.cond.type === 'none' ? 'next' : step.fail;
          if (ok) stat.ok++;
          if (sinceBase > PER_BASE) { R.aborted++; to = 'restart'; }
          if (to === 'next' && at + 1 >= steps.length) to = ok ? 'end' : 'restart';
          if (to === 'end') {
            R.done++;
            R.costs.push({ cur: spent, bases: basesNow });
            if (R.items.length < 12) R.items.push([...cur.mods]);
            for (const i of cur.mods) R.dist[T(i).key] = (R.dist[T(i).key] || 0) + 1;
            spent = 0; basesNow = 0; restart();
          } else if (to === 'restart') restart();
          else if (to === 'next') at++;
          else if (to !== 'loop') at = Math.max(0, Math.min(steps.length - 1, +to));
          if (R.actions >= LIMIT) break;
        }
      }
      R.ms = performance.now() - R.t0;
      if (R.done >= want || R.actions >= LIMIT || tries >= 5 * LIMIT) R.running = false;   // tries: Ablauf, bei dem keine Aktion passt, liefe sonst ewig
      if (view.type === 'craft' && C.mode === 'sim' && el) {
        const box = $('#cr-simres', el);
        if (box && R.running) box.innerHTML = simResults(); else render();
      }
      if (R.running) setTimeout(chunk, 0);
    };
    render();
    setTimeout(chunk, 0);
  }

  const actOptions = (sel) => {
    const list = simActs(), groups = [
      [L('Normal → Magisch', 'Normal → Magic'), /^(tra)/], [L('Magisch', 'Magic'), /^(aug)/], [L('Magisch → Selten', 'Magic → Rare'), /^(reg|alc)/],
      [L('Selten: hinzufügen', 'Rare: add'), /^exa/], [L('Selten: umwürfeln / entfernen', 'Rare: reroll / remove'), /^(cha|ann)/], [L('Selten: Mod festmachen', 'Rare: lock a mod'), /^frac/], [L('Essenzen', 'Essences'), /^ess/], ['Liquid Emotions', /^emo/], [L('Genesis Tree (Normal → Selten)', 'Genesis Tree (Normal → Rare)'), /^gen/],
      [L('Desecrate (Knochen, dann aufdecken)', 'Desecrate (bones, then reveal)'), /^des/], [L('Bloodmark (Bloodvial)', 'Bloodmark (bloodvial)'), /^blood/], [L('Corrupt (zuletzt!)', 'Corrupt (last!)'), /^(vaal|sac)/]];
    return groups.filter(([, re]) => list.some((a) => re.test(a.id))).map(([label, re]) => `<optgroup label="${esc(label)}">${list.filter((a) => re.test(a.id)).map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</optgroup>`).join('');
  };
  function routeSelect(i, which, val) {
    const opts = which === 'ok'
      ? [['next', L('weiter', 'next step')], ['end', L('fertig (Erfolg)', 'done (success)')]]
      : [['restart', L('Neustart (neue Basis)', 'restart (new base)')], ['loop', L('Schritt wiederholen', 'repeat step')], ['next', L('trotzdem weiter', 'continue anyway')]];
    C.sim.steps.forEach((s, j) => opts.push([String(j), L(`zu Schritt ${j + 1}`, `go to step ${j + 1}`)]));
    return `<select class="select select-sm" data-change="craft-sim" data-i="${i}" data-f="${which}">${opts.map(([v, t]) => `<option value="${v}" ${String(val) === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  }

  function simView() {
    const targets = Object.entries(C.targets).map(([k]) => C.groups.find((g) => g.key === k)).filter(Boolean);
    const R = C.simRes;
    const steps = C.sim.steps.map((s, i) => {
      const st = R?.step[i], c = s.cond, arg = CONDS[c.type]?.[1];
      return `<div class="cr-sstep"><div class="cr-sstep-head"><span class="cr-snum">${i + 1}</span>
          <select class="select select-sm" data-change="craft-sim" data-i="${i}" data-f="act">${actOptions(s.act)}</select>
          <span class="spacer"></span>
          <button class="icon-btn" data-action="craft-sstep" data-op="up" data-i="${i}" title="${L('Nach oben', 'Move up')}">${icon('up')}</button>
          <button class="icon-btn" data-action="craft-sstep" data-op="copy" data-i="${i}" title="${L('Kopieren', 'Copy')}">${icon('copy')}</button>
          <button class="icon-btn" data-action="craft-sstep" data-op="del" data-i="${i}" title="${L('Löschen', 'Delete')}">${icon('x')}</button></div>
        <div class="cr-sstep-body"><label>${L('Danach prüfen', 'Then check')}
          <select class="select select-sm" data-change="craft-sim" data-i="${i}" data-f="type">${Object.entries(CONDS).map(([k, [t]]) => `<option value="${k}" ${c.type === k ? 'selected' : ''}>${esc(L(...t))}</option>`).join('')}</select>
          ${arg === 'n' ? `<input type="number" min="0" max="6" value="${c.n ?? 1}" class="cr-sn" data-change="craft-sim" data-i="${i}" data-f="n">` : ''}
          ${arg === 'key' ? `<select class="select select-sm" data-change="craft-sim" data-i="${i}" data-f="key"><option value="">–</option>${targets.map((g) => `<option value="${esc(g.key)}" ${c.key === g.key ? 'selected' : ''}>${esc(short(g.key.split('|').slice(2).join('|')))} (T${C.targets[g.key]}+)</option>`).join('')}</select>` : ''}</label>
          <label class="ok">${c.type === 'none' ? L('dann', 'then') : L('erfüllt', 'met')} → ${routeSelect(i, 'ok', s.ok)}</label>
          ${c.type !== 'none' ? `<label class="no">${L('nicht erfüllt', 'not met')} → ${routeSelect(i, 'fail', s.fail)}</label>` : ''}</div>
        ${st ? `<div class="cr-sstat">${L('ausgeführt', 'ran')} ${st.run.toLocaleString(LOCALE())}× · ${c.type === 'none' ? '' : `${L('erfüllt', 'met')} ${pct(st.ok / Math.max(1, st.run))}`}${st.skip ? ` · <span class="warn">${L('nicht anwendbar', 'not applicable')} ${st.skip.toLocaleString(LOCALE())}×</span>` : ''}</div>` : ''}
      </div>`;
    }).join(`<div class="cr-sarrow">${icon('caretDown')}</div>`);
    return `<div class="cr-grid cr-simgrid"><div>
        <section class="cr-card"><div class="cr-flowbar">${icon('hammer')}<b>${esc(flowById(C.flowId)?.name || L('Ungespeicherter Ablauf', 'Unsaved flow'))}</b><span class="spacer"></span>
          <button class="btn btn-sm" data-action="craft-fsave">${L('Speichern', 'Save')}</button>
          <button class="btn btn-sm" data-action="craft-flows">${L('Gespeicherte', 'Saved')} <span class="muted">${(D.crafts || []).length}</span></button>
          <button class="icon-btn" data-action="craft-fshare" title="${L('Als Code teilen', 'Share as code')}">${icon('share')}</button>
          <button class="icon-btn" data-action="craft-fimport" title="${L('Code einfügen', 'Paste code')}">${icon('download')}</button></div>
          <h3>${L('Ablauf', 'Simulator flow')}<span>
          <button class="btn btn-xs" data-action="craft-stpl" data-k="exalt">${L('Vorlage: Exalt', 'Template: exalt')}</button>
          <button class="btn btn-xs" data-action="craft-stpl" data-k="ess">${C.emotions.length ? L('Vorlage: Emotion', 'Template: emotion') : L('Vorlage: Essenz', 'Template: essence')}</button>
          <button class="btn btn-xs" data-action="craft-stpl" data-k="chaos">${L('Vorlage: Chaos', 'Template: chaos')}</button></span></h3>
          ${targets.length ? '' : `<p class="cr-issue">${L(`Noch keine Ziel-Mods: im Rechner Mods mit ${icon('target')} als Ziel markieren – die Bedingungen prüfen darauf.`, `No target mods yet: mark mods with ${icon('target')} in the calculator – the conditions check for them.`)}</p>`}
          <div class="cr-sflow">${steps || `<p class="muted small">${L('Noch keine Schritte. Füge einen hinzu oder nimm eine Vorlage.', 'No steps yet. Add one or use a template.')}</p>`}</div>
          <button class="btn btn-sm" data-action="craft-sstep" data-op="add">${icon('plus')}${L('Schritt hinzufügen', 'Add a step')}</button>
          <p class="muted small">${L('Passt eine Aktion nicht (z. B. Regal auf normalem Item, Exalted bei 6 Mods), kostet sie nichts: ohne Bedingung wird der Schritt übersprungen, sonst gilt er als „nicht erfüllt“. Nach dem letzten Schritt ist das Item fertig. Mehr als 10.000 Schritte an einer Basis → Neustart.', 'If an action doesn’t fit (e.g. Regal on a normal item, Exalted at 6 mods) it costs nothing: without a condition the step is skipped, otherwise it counts as “not met”. After the last step the item is done. More than 10,000 steps on one base → restart.')}</p>
        </section></div>
      <div class="cr-side">
        <section class="cr-card"><h3>${L('Einstellungen', 'Settings')}</h3>
          <div class="cr-sset"><label>${L('Start', 'Start')} <select class="select select-sm" data-change="craft-simset" data-f="from">
              <option value="base" ${C.sim.from !== 'item' ? 'selected' : ''}>${L('neue Basis (normal)', 'new base (normal)')}</option>
              <option value="item" ${C.sim.from === 'item' ? 'selected' : ''}>${L('aktuelles Item aus dem Rechner', 'current item from calculator')}</option></select></label>
            <label>${L('Erfolge bis Stopp', 'Successes until stop')} <input type="number" min="1" max="100000" value="${C.sim.runs}" data-change="craft-simset" data-f="runs"></label>
            <label>${L('Preis Basis (div)', 'Base cost (div)')} <input type="number" min="0" step="0.01" value="${C.sim.baseCost || 0}" data-change="craft-simset" data-f="baseCost"></label></div>
          <button class="btn btn-primary" data-action="craft-simrun">${R?.running ? L('Stopp', 'Stop') : L('Simulation starten', 'Run simulation')}</button>
        </section>
        <section class="cr-card" id="cr-simres">${simResults()}</section>
      </div></div>`;
  }

  function simResults() {
    const R = C.simRes;
    if (!R) return `<h3>${L('Ergebnis', 'Results')}</h3><p class="muted small">${L('Noch keine Simulation gelaufen.', 'No simulation run yet.')}</p>`;
    const n = R.done, bases = R.costs.reduce((s, c) => s + c.bases, 0), num = (x, d = 1) => x.toLocaleString(LOCALE(), { maximumFractionDigits: d });
    const head = `<h3>${L('Ergebnis', 'Results')}${R.running ? ` <span class="muted small"><span class="spinner"></span> ${num(n, 0)} / ${num(R.want, 0)}</span>` : ''}</h3>`;
    if (!n) return head + `<p class="muted small">${R.running ? L('Läuft …', 'Running …') : L(`Kein Erfolg in ${num(R.actions, 0)} Aktionen – Ablauf oder Ziel prüfen.`, `No success in ${num(R.actions, 0)} actions – check flow or targets.`)}</p>`;
    const rc = C.sim.from !== 'item' ? runeCost() : 0, base = (+C.sim.baseCost || 0) + rc;
    const tot = R.costs.map((c) => c.cur + c.bases * base).sort((a, b) => a - b);
    const avg = tot.reduce((s, x) => s + x, 0) / n, q = (f) => tot[Math.min(n - 1, Math.floor(f * n))];
    const uses = Object.entries(R.use).map(([id, c]) => ({ a: actById(id), c })).filter((x) => x.a).sort((a, b) => b.c - a.c);
    const known = uses.every((u) => priceOf(u.a.cost) != null);
    const dist = Object.entries(R.dist).map(([k, c]) => ({ g: C.groups.find((x) => x.key === k), c })).filter((x) => x.g).sort((a, b) => b.c - a.c).slice(0, 12);
    const modsHtml = (mods) => mods.map((i) => `<li class="${hits([i]).size ? 'good' : ''}"><span class="cr-side-tag">${sideTag(T(i))}</span><span>${esc(T(i).text)}</span><small>T${T(i).tier}</small></li>`).join('');
    return head + `<div class="cr-skpi">
        <div><b>${num(bases / n, 2)}</b><small>${L('Basen pro Erfolg', 'bases per success')}</small></div>
        <div><b>${num(R.actions / n, 1)}</b><small>${L('Aktionen pro Erfolg', 'actions per success')}</small></div>
        <div><b>${known ? fmtPrice(avg) : '–'}</b><small>${L('Ø Kosten pro Erfolg', 'avg cost per success')}</small></div></div>
      ${known ? `<p class="muted small">${L('Kosten', 'Cost')}: ${L('Hälfte unter', 'half below')} ${fmtPrice(q(0.5))} · 90 % ${L('unter', 'below')} ${fmtPrice(q(0.9))} · ${L('teuerster', 'most expensive')} ${fmtPrice(tot[n - 1])}${base - rc ? '' : ` · ${L('ohne Basis-Preis', 'without base cost')}`}</p>` : `<p class="muted small">${L('Nicht für alle Währungen gibt es einen Preis (poe.ninja).', 'Not every currency has a price (poe.ninja).')}</p>`}
      ${R.aborted ? `<p class="cr-issue">${L(`${num(R.aborted, 0)}× nach 10.000 Schritten an einer Basis neu gestartet (sehr seltenes Ziel oder Endlosschleife im Ablauf).`, `${num(R.aborted, 0)}× restarted after 10,000 steps on one base (very rare target or an endless loop in the flow).`)}</p>` : ''}
      <table class="cr-steps"><thead><tr><th>${L('Verbrauch pro Erfolg', 'Used per success')}</th><th class="num">Ø</th><th class="num">${L('Preis', 'Price')}</th></tr></thead><tbody>
        ${uses.map((u) => { const p = priceOf(u.a.cost); return `<tr><td>${esc(u.a.name)}</td><td class="num">${num(u.c / n, 2)}</td><td class="num muted">${p == null ? '–' : fmtPrice(p * u.c / n)}</td></tr>`; }).join('')}
        ${rc ? `<tr><td>${esc(RUNES[C.rune].name)} + Artificer's Orb</td><td class="num">${num(bases / n, 2)}</td><td class="num muted">${fmtPrice(rc * bases / n)}</td></tr>` : ''}
        ${base - rc ? `<tr><td>${L('Basen', 'Bases')}</td><td class="num">${num(bases / n, 2)}</td><td class="num muted">${fmtPrice((base - rc) * bases / n)}</td></tr>` : ''}</tbody></table>
      <h4 class="cr-h4">${L('Häufigste Mods auf fertigen Items', 'Most common mods on finished items')}</h4>
      <ul class="cr-list cr-dist">${dist.map((d) => `<li class="${C.targets[d.g.key] ? 'good' : ''}"><span class="cr-side-tag">${sideTag(d.g)}</span><span>${esc(short(d.g.key.split('|').slice(2).join('|')))}</span><small>${pct(d.c / n)}</small></li>`).join('')}</ul>
      <h4 class="cr-h4">${L('Beispiele', 'Examples')} (${R.items.length})</h4>
      ${R.items.slice(0, 4).map((m) => `<ul class="cr-list cr-ex">${modsHtml(m)}</ul>`).join('')}
      <p class="muted small">${num(R.actions, 0)} ${L('Aktionen in', 'actions in')} ${num(R.ms / 1000, 1)} s</p>`;
  }

  /* ---------------------------------------------------------- Planer
     Rechnet den günstigsten Weg exakt aus (Markov-Entscheidungsprozess statt Zufallsproben):
     Zustand = Seltenheit + je Ziel-Mod „fehlt / drauf / falsche Stufe“ + Anzahl unerwünschter Präfixe/Suffixe.
     Für jeden Zustand und jede Aktion (Währung + Omen, Essenz, neue Basis) sind die Übergangs-Wahrscheinlichkeiten
     aus den Gewichtungen bekannt; Wertiteration liefert die Ø-Kosten bis zum fertigen Item und die beste Aktion je Zustand.
     Vereinfachungen: Mod-Familien unerwünschter Mods werden nicht ausgeschlossen, Whittling über die Verteilung der Mod-Level.
     Desecrate: die 3 Optionen werden unabhängig gezogen; Vaal nur als letzter Schritt (Erfolg oder Neustart). */
  const PRICE_GUESS = 0.05;
  /** Preis einer Aktion; fehlt er bei poe.ninja, wird ein kleiner Schätzwert genommen (und gemerkt) */
  const planPrice = (id, miss) => {
    const a = actById(id);
    if (!a) return 0;
    let sum = 0;
    for (const n of a.cost) { const v = C.prices?.[n.toLowerCase()]; if (v == null) { sum += PRICE_GUESS; miss?.add(n); } else sum += v; }
    return sum;
  };
  const modName = (g) => short(g.key.split('|').slice(2).join('|'));

  function planModel(quick = false) {
    const clean = quick ? C.clean : [0, 0, 0];
    const G = Object.keys(C.targets).map((k) => C.groups.find((g) => g.key === k)).filter(Boolean);
    const CAP = C.cap, tab = {};
    // Gewichte je Mindest-Stufe: Ziel-Gruppen einzeln (ent), Rest als „unerwünscht“ je Seite (bad).
    // keep(g) = nur diese Gruppen (Homogenising), mult(g) = Faktor (Katalysator). lv = Ø-Mod-Level (für Whittling).
    function buildTab(ml, keep = null, mult = null, can = live) {
      const ent = [], bad = [0, 0, 0], lvB = [0, 0, 0];
      for (const g of C.groups) {
        if (keep && !keep(g)) continue;
        const m = mult ? mult(g) : 1;
        let all = 0, acc = 0, lvA = 0, lvW = 0;
        for (const t of g.tiers) if (t.w && can(t) && t.lvl <= C.ilvl && t.lvl >= ml) {
          const w = t.w * m;
          all += w;
          if (C.targets[g.key] && t.tier <= C.targets[g.key]) { acc += w; lvA += w * t.lvl; } else lvW += w * t.lvl;
        }
        if (!all) continue;
        const tj = G.indexOf(g), bj = tj < 0 ? G.findIndex((x) => x.gen === g.gen && x.fam.some((f) => g.fam.includes(f))) : -1;
        if (tj >= 0 || bj >= 0) ent.push({ gen: g.gen, all, acc, tj, bj, lvA: acc ? lvA / acc : 0, lvW: all > acc ? lvW / (all - acc) : 0 });
        else { bad[g.gen] += all; lvB[g.gen] += lvW + lvA; }
      }
      return { ent, bad, lvB: lvB.map((x, k) => (bad[k] ? x / bad[k] : 0)) };
    }
    for (const ml of [0, 35, 40, 44, 50, 70]) tab[ml] = buildTab(ml);
    // Zustand: {r: 0 normal|1 magisch|2 selten, st: [0 fehlt|1 drauf|2 falsche Stufe], b: [_, Präfixe, Suffixe],
    //          d: '' | 't' einer der fertigen Ziel-Mods kam per Desecrate | 'b<seite>' ein unerwünschter Mod dieser Seite ist der Desecrated-Mod,
    //          c: 1 = corrupted (dann nur noch „fertig“ G oder „verloren“ X)}
    // f: '' | 't' ein fertiger Ziel-Mod ist fractured | 'b<seite>' ein unerwünschter ist fractured; q: Katalysator-Qualität noch drauf
    // k: '' | 'j<n>' Ziel n ist der Crafted-Mod | 'b<seite>' ein unerwünschter (andere Fassung einer Emotion); f kann auch 'j<n>' sein (Contempt)
    const key = (s) => (s.c ? (s.st.every((v) => v === 1) ? 'G' : 'X') : s.r + '|' + s.st.join('') + '|' + s.b[1] + s.b[2] + '|' + s.d + '|' + (s.f || '') + (s.q ? 'q' : '') + (s.k ? 'k' + s.k : '') + (s.own ? '!' : ''));
    const occ = (s, gen) => s.b[gen] + s.st.reduce((n, v, j) => n + (v && G[j].gen === gen ? 1 : 0), 0);
    const total = (s) => occ(s, 1) + occ(s, 2);
    const withSt = (s, j, v, r) => { const st = [...s.st]; st[j] = v; return { r, st, b: s.b, d: s.d, f: s.f, q: s.q, k: s.k === 'j' + j ? '' : s.k }; };
    const withBad = (s, gen, d, r) => { const b = [...s.b]; b[gen] += d; return { r, st: s.st, b, d: s.d, f: s.f, q: s.q, k: s.k }; };
    const capOf = (s, gen) => CAP + (C.hasExtra && G.some((g, j) => s.st[j] === 1 && g.tiers[0].extra === gen) ? 1 : 0), capAll = (s) => capOf(s, 1) + capOf(s, 2);
    const Gx = G.map((g, j) => j).filter((j) => G[j].gen <= 2), JE = G.map((g, j) => j).filter((j) => G[j].gen > 2);
    const GOAL = { r: 2, st: G.map(() => 1), b: [0, 0, 0], d: '', c: 1 }, DEAD = { r: 2, st: G.map(() => 0), b: [0, 0, 0], d: '', c: 1 };
    const merge = (dist) => { const m = new Map(); for (const o of dist) { const k = key(o.s); const x = m.get(k); if (x) x.p += o.p; else m.set(k, { s: o.s, p: o.p }); } return [...m.values()]; };
    function add(dist, r2, ml, side, strict, tb = null) {
      const out = [], { ent, bad } = tb || tab[ml];
      for (const { s, p } of dist) {
        const room = (gen) => occ(s, gen) < (r2 === 2 ? capOf(s, gen) : r2);
        const items = [];
        let tot = 0;
        for (const e of ent) {
          if ((side && e.gen !== side) || !room(e.gen)) continue;
          const j = e.tj >= 0 ? e.tj : e.bj;
          if (s.st[j]) continue;
          tot += e.all;
          if (e.tj >= 0) { if (e.acc) items.push([withSt(s, j, 1, r2), e.acc]); if (e.all > e.acc) items.push([withSt(s, j, 2, r2), e.all - e.acc]); }
          else items.push([withSt(s, j, 2, r2), e.all]);
        }
        for (const gen of [1, 2]) if ((!side || side === gen) && room(gen) && bad[gen]) { tot += bad[gen]; items.push([withBad(s, gen, 1, r2), bad[gen]]); }
        if (!tot) { if (strict) return null; out.push({ s: { ...s, r: r2, own: undefined }, p }); continue; }
        for (const [s2, w] of items) out.push({ s: s2, p: p * w / tot });
      }
      return merge(out);
    }
    /** einzelne Mods, die eine Entfernung treffen kann: [{s, g, p}] – der Desecrated-Mod wird dabei mit entfernt.
        Welcher fertige Ziel-Mod der Desecrated-Mod ist, merkt sich der Planer nicht (weniger Zustände): jeder gleich wahrscheinlich. */
    function removals(s, side) {
      const items = [], h1 = s.st.filter((v, j) => v === 1 && G[j].gen <= 2).length;
      const fw = s.f === 't' && h1 ? 1 - 1 / h1 : 1;   // fractured Ziel-Mod (welcher, merkt sich der Planer nicht) bleibt
      s.st.forEach((v, j) => {
        if (!v || G[j].gen > 2 || (side && G[j].gen !== side)) return;
        const s2 = withSt(s, j, 0, s.r);
        if ((v === 1 && s.f === 't' && h1 === 1) || s.f === 'j' + j) return;
        if (s.d === 't' && v === 1) {
          items.push({ s: { ...s2, d: '' }, g: G[j].gen, w: fw / h1 });
          if (h1 > 1) items.push({ s: s2, g: G[j].gen, w: fw * (1 - 1 / h1) });
        } else items.push({ s: s2, g: G[j].gen, w: v === 1 ? fw : 1 });
      });
      for (const gen of [1, 2]) if (!side || side === gen) for (let k = 0; k < s.b[gen] - (s.f === 'b' + gen ? 1 : 0); k++) items.push({ s: { ...withBad(s, gen, -1, s.r), d: !k && s.d === 'b' + gen ? '' : s.d, k: s.k === 'b' + gen && k === (s.d === 'b' + gen ? 1 : 0) ? '' : s.k }, g: gen, w: 1 });
      const n = items.reduce((x, it) => x + it.w, 0);
      return items.map((x) => ({ s: x.s, g: x.g, p: x.w / n }));
    }
    function remove(dist, side) {
      const out = [];
      for (const { s, p } of dist) {
        const items = removals(s, side);
        if (!items.length) return null;
        for (const x of items) out.push({ s: x.s, p: p * x.p });
      }
      return merge(out);
    }
    // Desecrate: exklusive Mods je Seite; Optionen [exklusiv, alles, alles], gewählt wird ein fehlender Ziel-Mod
    // (bei mehreren der erste in der Ziel-Liste), sonst ein unerwünschter. Optionen unabhängig gezogen (Näherung).
    const kind = boneKind(), lords = lordsHere();
    const XS = { 1: [], 2: [] }, XO = { 1: [], 2: [] };   // XO: zusätzlich Otherworldly (Altered Collarbone)
    for (const t of C.tiers) if ((t.pool === 'desecrated' && t.lvl <= C.ilvl || t.pool === 'breach_otherworldly') && t.gen <= 2) {
      const j = G.indexOf(t.group), x = { j, ok: j >= 0 && t.tier <= C.targets[t.group.key], w: t.w, tags: t.tags };
      if (t.pool === 'desecrated') XS[t.gen].push(x);
      XO[t.gen].push(x);
    }
    function optDists(s, g, ml, lord, other) {
      const W = { tot: tab[ml].bad[g], acc: new Map() }, E = { tot: 0, acc: new Map() };
      const put = (o, j, w) => o.acc.set(j, (o.acc.get(j) || 0) + w);
      for (const e of tab[ml].ent) {
        if (e.gen !== g) continue;
        const j = e.tj >= 0 ? e.tj : e.bj;
        if (s.st[j]) continue;
        W.tot += e.all;
        if (e.tj >= 0 && e.acc) put(W, j, e.acc);
      }
      const xs = (other ? XO : XS)[g].filter((x) => !(x.j >= 0 && s.st[x.j]));
      for (const x of xs) { W.tot += x.w; if (x.ok) put(W, x.j, x.w); }
      const xl = lord && xs.some((x) => x.tags.includes(lord)) ? xs.filter((x) => x.tags.includes(lord)) : xs;
      for (const x of xl) { E.tot += x.w; if (x.ok) put(E, x.j, x.w); }
      return W.tot ? (E.tot ? [E, W, W] : [W, W, W]) : null;
    }
    function reveal(O, echoes) {
      const js = [...new Set(O.flatMap((o) => [...o.acc.keys()]))].sort((a, b) => a - b);
      const hitsJ = [], c = O.map(() => 0), none = () => O.reduce((x, o, k) => x * (1 - c[k]), 1);
      let before = 1;
      for (const j of js) { O.forEach((o, k) => { c[k] += (o.acc.get(j) || 0) / o.tot; }); const after = none(); hitsJ.push([j, before - after]); before = after; }
      if (echoes) { for (const h of hitsJ) h[1] *= 1 + before; before *= before; }
      return { hitsJ, miss: before };
    }
    function desecrate(s, ml, side, lord, echoes, other) {
      const full = (g) => occ(s, g) >= capOf(s, g);
      let starts;
      if (side) starts = full(side) ? removals(s, side) : [{ s, g: side, p: 1 }];
      else if (total(s) >= capAll(s)) starts = removals(s, 0);
      else if (!full(1) && !full(2)) starts = [{ s, g: 1, p: 0.5 }, { s, g: 2, p: 0.5 }];
      else starts = [{ s, g: full(1) ? 2 : 1, p: 1 }];
      if (!starts.length) return null;
      const out = [];
      for (const { s: s2, g, p } of starts) {
        const O = optDists(s2, g, ml, lord, other);
        if (!O) continue;
        const r = reveal(O, echoes);
        for (const [j, q] of r.hitsJ) if (q > 0) out.push({ s: { ...withSt(s2, j, 1, 2), d: 't' }, p: p * q });
        if (r.miss > 0) out.push({ s: { ...withBad(s2, g, 1, 2), d: 'b' + g }, p: p * r.miss });
      }
      const sum = out.reduce((x, o) => x + o.p, 0);
      return sum ? merge(out.map((o) => ({ s: o.s, p: o.p / sum }))) : null;
    }
    // Vaal Orb (nur sinnvoll, wenn alle Präfixe/Suffixe stimmen): Erfolg = Verzauberung passt bzw. nichts kaputt
    const ench = C.tiers.filter((t) => t.pool === 'corrupted' && t.lvl <= C.ilvl), ew = ench.reduce((x, t) => x + t.w, 0);
    const pe = JE.length ? ench.filter((t) => t.group === G[JE[0]] && t.tier <= C.targets[G[JE[0]].key]).reduce((x, t) => x + t.w, 0) / (ew || 1) : 1;
    const jewel = findCat(C.page)?.id === 'jewel';
    const comb = (a, b) => { let r = 1; for (let i = 0; i < b; i++) r *= (a - i) / (b - i); return r; };
    function vaal(s, change = false) {
      const n = total(s), h = Gx.length, k = Math.min(3, n), keep = k ? comb(n - h, k) / comb(n, k) : 1;
      const fourth = jewel ? 0.5 + 0.5 * (1 - h / Math.max(1, n)) : 1, plain = JE.length ? 0 : 1;
      const p = change ? (keep * plain + pe + fourth * plain) / 3 : 0.25 * plain + 0.25 * keep * plain + 0.25 * pe + 0.25 * fourth * plain;
      return [{ s: GOAL, p }, { s: DEAD, p: 1 - p }].filter((o) => o.p > 1e-12);
    }
    const ess = C.essences.map((e, n) => ({ e, n, j: G.indexOf(e.tier.group) })).filter((x) => x.j >= 0 && x.e.tier.lvl <= C.ilvl);
    const emos = C.emotions.map((e, n) => ({ e, id: `emo${n}`, alts: e.alts.filter((t) => t.lvl <= C.ilvl) })).filter((x) => x.alts.some((t) => C.targets[t.key] && t.tier <= C.targets[t.key]));
    /** Crafted-Mod (Emotion, Essence of the Breach): ein zufälliger Mod, der Platz macht, wird ersetzt. Falsche Fassung von Contempt = fractured → verloren */
    function crafted(s, e, alts, side) {
      if (s.k || (e.frac && s.f)) return null;
      const out = [];
      for (const o of removals(s, side)) {
        const opts = [];
        for (const t of alts) {
          if (occ(o.s, t.gen) >= capOf(o.s, t.gen)) continue;
          const j = G.indexOf(t.group), b = j < 0 ? G.findIndex((x) => x.gen <= 2 && x.fam.some((f) => t.fam.includes(f))) : -1;
          if (j >= 0) { if (!o.s.st[j]) opts.push({ ...withSt(o.s, j, t.tier <= C.targets[G[j].key] ? 1 : 2, 2), k: 'j' + j, f: e.frac ? 'j' + j : o.s.f }); continue; }
          if (b >= 0 && o.s.st[b]) continue;   // gleiche Mod-Familie schon drauf
          if (b >= 0 && e.frac) opts.push(DEAD);
          else if (b >= 0 && G[b].gen === t.gen) opts.push({ ...withSt(o.s, b, 2, 2), k: 'j' + b });
          else opts.push({ ...withBad(o.s, t.gen, 1, 2), k: 'b' + t.gen });
        }
        for (const x of opts) out.push({ s: x, p: o.p / opts.length });
      }
      const sum = out.reduce((x, o) => x + o.p, 0);
      return sum ? merge(out.map((o) => ({ s: o.s, p: o.p / sum }))) : null;
    }
    // Genesis Tree: Geburt = wie Orb of Alchemy, aber mit freigeschaltetem Pool und auf Wunsch garantierten Mods daraus
    const births = [];
    if (C.hasGenesis) for (const [way, pools] of GEN_WAYS) {
      if (!G.some((x) => pools.includes(x.pool))) continue;
      const all = buildTab(0, null, null, (t) => live(t) || pools.includes(t.pool)), own = buildTab(0, null, null, (t) => pools.includes(t.pool));
      for (const sure of way === 'b' ? [0] : [0, 1, 2]) if (actById(`gen${way}${sure}`)) births.push([`gen${way}${sure}`, all, own, sure]);
    }
    // Homogenising: nur Gruppen mit einem Tag der vorhandenen Ziel-Mods (nur ohne unerwünschte Mods – deren Tags kennt der Planer nicht)
    const homogTabs = new Map();
    const homogTab = (s) => {
      const tags = new Set(G.filter((g, j) => s.st[j] && g.gen <= 2).flatMap((g) => g.tags));
      if (!tags.size) return null;
      const k = [...tags].sort().join('|');
      if (!homogTabs.has(k)) homogTabs.set(k, buildTab(0, (g) => g.tags.some((t) => tags.has(t))));
      return homogTabs.get(k);
    };
    const catTab = C.catal ? buildTab(0, null, (g) => (catHit(g) ? CAT_MULT : 1)) : null;
    // Whittling entfernt den Mod mit dem niedrigsten Level. Der Zustand kennt die Level nicht → Verteilung je Sorte (fertiges Ziel, falsche Stufe,
    // unerwünscht je Seite; Letztere ab ml, weil sie meist vom vorigen Whittling-Chaos stammen). Beim eingetragenen Item (s.own) sind sie bekannt.
    const spread = (list) => { const m = new Map(); let n = 0; for (const [lv, w] of list) { m.set(lv, (m.get(lv) || 0) + w); n += w; } return n ? [...m].map(([lv, w]) => [lv, w / n]).sort((x, y) => x[0] - y[0]) : [[1, 1]]; };
    const can = (t) => t.w && live(t) && t.lvl <= C.ilvl;
    const lvGood = G.map((g) => spread(g.tiers.filter((t) => t.tier <= C.targets[g.key] && t.lvl <= C.ilvl).map((t) => [t.lvl, t.w || 1])));
    const lvPoor = G.map((g) => spread(g.tiers.filter((t) => can(t) && t.tier > C.targets[g.key]).map((t) => [t.lvl, t.w])));
    const lvBad = {}, badAt = (gen, ml) => (lvBad[gen + '|' + ml] ??= spread(C.groups.filter((g) => g.gen === gen && !G.includes(g)).flatMap((g) => g.tiers.filter((t) => can(t) && t.lvl >= ml).map((t) => [t.lvl, t.w]))));
    /** Chance, dass jeder der Mods den niedrigsten Level hat (gleiche Level: geteilt) */
    const lowest = (ds) => ds.map((d, x) => d.reduce((sum, [lv, p]) => sum + p * ds.reduce((q, e, y) => (y === x ? q : q * e.reduce((v, [l2, p2]) => v + (l2 > lv ? p2 : l2 === lv ? p2 / 2 : 0), 0)), 1), 0));
    function whittle(s, ml) {
      const h1 = s.st.filter((v, j) => v === 1 && G[j].gen <= 2).length, c = [];
      const gone = (j) => ({ ...withSt(s, j, 0, s.r), d: s.st[j] === 1 && s.d === 't' && h1 === 1 ? '' : s.d });
      const less = (gen) => ({ ...withBad(s, gen, -1, s.r), d: s.d === 'b' + gen && s.b[gen] === 1 ? '' : s.d, k: s.k === 'b' + gen && s.b[gen] === 1 ? '' : s.k });
      if (s.own) {
        const m = s.own.filter((x) => !x.fixed), lo = Math.min(...m.map((x) => x.lvl)), last = m.filter((x) => x.lvl === lo);
        return m.length ? merge(last.map((x) => ({ s: x.j >= 0 ? gone(x.j) : less(x.gen), p: 1 / last.length }))) : null;
      }
      s.st.forEach((v, j) => { if (v && G[j].gen <= 2 && !(v === 1 && s.f === 't' && h1 === 1) && s.f !== 'j' + j) c.push([v === 1 ? lvGood[j] : lvPoor[j], () => gone(j)]); });
      for (const gen of [1, 2]) for (let x = s.b[gen] - (s.f === 'b' + gen ? 1 : 0); x > 0; x--) c.push([badAt(gen, ml), () => less(gen)]);
      if (!c.length) return null;
      const p = lowest(c.map((x) => x[0])), n = p.reduce((x, y) => x + y, 0);
      return merge(c.map((x, i) => ({ s: x[1](), p: p[i] / n })).filter((o) => o.p > 1e-9));
    }
    // Putrefaction: Erfolgschance einmal per Simulation (alle Mods neu → nur vom leeren Item aus sinnvoll)
    const putr = {};
    const putrP = (id) => {
      if (putr[id] == null) {
        const a = actById(id), keys = Object.keys(C.targets).filter((k) => C.groups.find((g) => g.key === k)?.gen <= 2);
        let ok = 0;
        if (a) for (let k = 0; k < 2000; k++) { const r = a.run({ r: 'rare', mods: [] }); if (r && keys.every((x) => hits(r.mods).has(x))) ok++; }
        putr[id] = ok / 2000;
      }
      return putr[id];
    };
    /** alle anwendbaren Aktionen in Zustand s: [{id, out:[{s,p}]}] */
    function actionsOf(s) {
      if (s.c) return [];
      const one = [{ s, p: 1 }], A = [], push = (id, out) => { if (out && out.length) A.push({ id, out }); };
      const n = total(s);
      if (C.hasVaal && JE.length === 1 && !(clean[1] && s.b[1]) && !(clean[2] && s.b[2]) && Gx.every((j) => s.st[j] === 1)) { push('vaal', vaal(s)); push('vaalc', vaal(s, true)); }
      if (s.r === 2 && !s.d && kind) for (const [k, , lim] of BONES) {
        if ((kind === 'Cranium' && k !== 'p') || (lim.max && C.ilvl > lim.max)) continue;
        const ml = lim.min || 0;
        push(`des${k}`, desecrate(s, ml, 0, '', false));
        push(`des${k}s`, desecrate(s, ml, 1, '', false));
        push(`des${k}d`, desecrate(s, ml, 2, '', false));
        push(`des${k}e`, desecrate(s, ml, 0, '', true));
        for (const l of lords) push(`des${k}${l[0]}`, desecrate(s, ml, 0, l, false));
      }
      if (s.r === 2 && !s.d && kind === 'Collarbone' && actById('desx')) {
        push('desx', desecrate(s, 0, 0, '', false, true)); push('desxs', desecrate(s, 0, 1, '', false, true));
        push('desxd', desecrate(s, 0, 2, '', false, true)); push('desxe', desecrate(s, 0, 0, '', true, true));
      }
      // Putrefaction: ersetzt alle Mods → Ergebnis hängt nicht vom bisherigen Item ab: fertig oder verloren (corrupted)
      if (s.r === 2 && !s.d && !s.f && !JE.length && kind && !clean[1] && !clean[2]) for (const id of ['desgp', 'despp', 'desap', 'desxp']) {
        if (!actById(id)) continue;
        const p = putrP(id);
        if (p > 0) push(id, [{ s: GOAL, p }, ...(p < 1 ? [{ s: DEAD, p: 1 - p }] : [])]);
      }
      // Fracturing: ein Mod wird fest – fertiger Ziel-Mod (gut), falsche Stufe eines Ziels (Ziel unerreichbar) oder unerwünschter Mod
      if (s.r === 2 && !s.f && n >= 4) {
        const h2 = s.st.filter((v, j) => v === 2 && G[j].gen <= 2).length, out = [];
        // welcher Ziel-Mod fest ist, merkt sich der Planer nur bei wenigen Zielen (sonst zu viele Zustände)
        s.st.forEach((v, j) => { if (v === 1 && G[j].gen <= 2) out.push({ s: { ...s, own: undefined, f: G.length > 4 && !s.k ? 't' : 'j' + j }, p: 1 / n }); });
        if (h2) out.push({ s: DEAD, p: h2 / n });
        for (const gen of [1, 2]) if (s.b[gen]) out.push({ s: { ...s, own: undefined, f: 'b' + gen }, p: s.b[gen] / n });
        push('frac', merge(out));
      }
      if (s.r && s.d && s.d[0] === 'b') push('annl', [{ s: { ...withBad(s, +s.d[1], -1, s.r), d: '' }, p: 1 }]);
      if (s.r === 0) {
        for (const k of [0, 1, 2]) push(`tra${k}`, add(one, 1, LV.t[k], 0, true));
        const alch = (orders) => merge(orders.flatMap((o) => { let d = [{ s: { ...s, r: 2 }, p: 1 / orders.length }]; for (const side of o) d = add(d, 2, 0, side, false); return d; }));
        push('alc', alch([[0, 0, 0, 0]]));
        push('alcs', alch([[2, 1, 1, 1], [1, 2, 1, 1], [1, 1, 2, 1], [1, 1, 1, 2]]));
        for (const [id, all, own, sure] of births) { let d = [{ s: { ...s, r: 2 }, p: 1 }]; for (let i = 0; i < GEN_MODS; i++) d = add(d, 2, 0, 0, false, i < sure ? own : all); push(id, d); }
        push('alcd', alch([[1, 2, 2, 2], [2, 1, 2, 2], [2, 2, 1, 2], [2, 2, 2, 1]]));
      }
      if (s.r === 1) {
        if (n < 2) for (const k of [0, 1, 2]) push(`aug${k}`, add(one, 1, LV.t[k], 0, true));
        for (const k of [0, 1, 2]) push(`reg${k}`, add(one, 2, LV.r[k], 0, true));
        push('reg0s', add(one, 2, 0, 1, true)); push('reg0d', add(one, 2, 0, 2, true));
        if (n && !s.b[1] && !s.b[2]) { const tb = homogTab(s); if (tb) push('reg0h', add(one, 2, 0, 0, true, tb)); }
        for (const x of ess) if (!x.e.perfect && !s.st[x.j] && occ(s, G[x.j].gen) < capOf(s, G[x.j].gen))
          push(`ess${x.n}`, [{ s: withSt(s, x.j, x.e.tier.tier <= C.targets[G[x.j].key] ? 1 : 2, 2), p: 1 }]);
        if (n) push('ann', remove(one, 0));
      }
      if (s.r === 2) {
        for (const k of [0, 1, 2]) {
          if (n < capAll(s)) { push(`exa${k}`, add(one, 2, LV.r[k], 0, true)); push(`exa${k}s`, add(one, 2, LV.r[k], 1, true)); push(`exa${k}d`, add(one, 2, LV.r[k], 2, true)); }
          if (n < capAll(s) - 1) { const d = add(one, 2, LV.r[k], 0, true); push(`exa${k}g`, d && add(d, 2, LV.r[k], 0, false)); }
          if (n) for (const [suf, side] of [['', 0], ['s', 1], ['d', 2]]) { const d = remove(one, side); push(`cha${k}${suf}`, d && add(d, 2, LV.r[k], 0, true)); }   // true: rollt in dieser Stufe nichts (Juwelen), geht der Orb gar nicht
          if (n) { const d = whittle(s, LV.r[k]); push(`cha${k}w`, d && add(d, 2, LV.r[k], 0, true)); }
        }
        if (n && n < capAll(s) && !s.b[1] && !s.b[2]) { const tb = homogTab(s); if (tb) push('exa0h', add(one, 2, 0, 0, true, tb)); }
        if (n < capAll(s) && s.q && catTab) { const d = add(one, 2, 0, 0, true, catTab); push('exa0c', d && merge(d.map((o) => ({ s: { ...o.s, q: 0 }, p: o.p })))); }
        if (n) { push('ann', remove(one, 0)); push('anns', remove(one, 1)); push('annd', remove(one, 2)); }
        if (n >= 2) { const d = remove(one, 0); push('ann2', d && remove(d, 0)); }
        for (const x of ess) if (x.e.perfect && n) for (const [suf, side] of [['', 0], ['s', 1], ['d', 2]]) {   // s/d = Crystallisation-Omen
          if (x.e.crafted) { push(`ess${x.n}${suf}`, crafted(s, x.e, x.e.alts, side)); continue; }
          const d = remove(one, side);
          push(`ess${x.n}${suf}`, d && merge(d.map((o) => (!o.s.st[x.j] && occ(o.s, G[x.j].gen) < capOf(o.s, G[x.j].gen) ? { s: withSt(o.s, x.j, x.e.tier.tier <= C.targets[G[x.j].key] ? 1 : 2, 2), p: o.p } : o))));
        }
        if (n) for (const x of emos) push(x.id, crafted(s, x.e, x.alts, 0));
      }
      return A;
    }
    /** Zustand des eingetragenen Items */
    const fromItem = () => {
      if (C.corrupt) return DEAD;
      const st = G.map(() => 0), b = [0, 0, 0];
      let d = '', f = '', k = '';
      const mods = [];
      for (const i of C.mods) {
        const t = T(i), same = G.indexOf(t.group), j = same >= 0 ? same : G.findIndex((x) => x.gen === t.gen && x.fam.some((q) => q && t.fam.includes(q)));
        if (t.gen > 2) continue;
        const ok = same >= 0 && t.tier <= C.targets[t.group.key], own = j >= 0 && !st[j] && (ok || i !== C.des);
        if (own) st[j] = ok ? 1 : 2; else b[t.gen]++;
        mods.push({ lvl: t.lvl, gen: t.gen, j: own ? j : -1, fixed: i === C.frac });
        if (i === C.des) d = ok ? 't' : 'b' + t.gen;
        if (i === C.frac) { if (own && !ok) return DEAD; f = own ? 'j' + j : 'b' + t.gen; }
        if (i === C.crafted) k = own ? 'j' + j : 'b' + t.gen;
      }
      return { r: { normal: 0, magic: 1, rare: 2 }[C.rarity], st, b, d, f, q: C.catal ? 1 : 0, k, own: mods.length ? mods : undefined };
    };
    const goal = (s) => s.st.every((v) => v === 1) && !(clean[1] && s.b[1]) && !(clean[2] && s.b[2]);
    return { G, key, occ, actionsOf, fromItem, goal, start: { r: 0, st: G.map(() => 0), b: [0, 0, 0], d: '', f: '', q: C.catal ? 1 : 0, k: '' }, special: G.some((g, j) => g.gen > 2 || !tab[0].ent.some((e) => e.tj === j && e.acc)) };
  }

  /** Aufbau + Wertiteration in Häppchen; Ergebnis in C.plan. quick = für die einfache Ansicht (C.quick): zusätzlich ab dem eingetragenen Item,
      Klicks und neue Basen zählen beim Vergleichen als Aufwand (nicht in den Kosten), sonst rät der Plan zu tausend Versuchen für ein paar Exalted. */
  function planStart(quick = false) {
    const slot = quick === true ? 'quick' : 'plan', shown = () => view.type === 'craft' && el && (quick === true ? !C.adv : C.adv && C.mode === 'plan');
    quick = quick === true;
    const stop = (msg) => { if (quick) { C.quick = { error: msg, miss: new Set() }; render(); } else toast(msg); };
    if (!Object.keys(C.targets).length) { toast(L('Erst Ziel-Mods im Rechner festlegen.', 'Set target mods in the calculator first.')); return; }
    const f = feasibility();
    if (f && !f.ok) { toast(L('So ist das Ziel nicht möglich – siehe Hinweise.', 'The target is not possible like this – see notes.')); return; }
    if (Object.keys(C.targets).some((k) => C.groups.find((g) => g.key === k)?.pool === 'bloodmark')) { stop(L('Bloodmark-Ziele rechnen nur Rechner und Simulator, nicht der Planer.', 'Bloodmark targets are only handled by the calculator and simulator, not the planner.')); return; }
    if (Object.keys(C.targets).some((k) => C.groups.find((g) => g.key === k)?.gen === 6)) { stop(L('Verbesserte Verzauberungen (Orb of Sacrifice) rechnet nur der Rechner/Simulator, nicht der Planer.', 'Upgraded enchantments (Orb of Sacrifice) are only handled by the calculator/simulator, not the planner.')); return; }
    simActs();
    const M = planModel(quick), miss = new Set();
    const baseCost = (quick ? C.basePrice / exRate() : +C.sim.baseCost || 0) + runeCost();
    const P = C[slot] = { running: true, phase: 'build', miss, baseCost, sweeps: 0 };
    // Zustände per Breitensuche
    const idx = new Map(), S = [];
    const EFF = quick ? 0.5 / exRate() : 0, FETCH = quick ? 5 / exRate() : 0;
    const getIdx = (s) => { const k = M.key(s); let i = idx.get(k); if (i == null) { i = S.length; idx.set(k, i); S.push({ s, goal: M.goal(s), acts: null }); } return i; };
    getIdx(M.start);
    const mine = quick ? getIdx(M.fromItem()) : 0;
    const price = new Map(), priceId = (id) => { if (!price.has(id)) price.set(id, planPrice(id, miss)); return price.get(id); };
    let q = 0;
    const build = () => {
      if (C[slot] !== P || !P.running) return;
      const t0 = performance.now();
      while (q < S.length && performance.now() - t0 < 30) {
        const node = S[q], i = q++;
        if (node.goal) continue;
        node.acts = M.actionsOf(node.s).map((a) => {
          const out = [];
          let self = 0;
          for (const o of a.out) { const j = getIdx(o.s); if (j === i) self += o.p; else out.push(j, o.p); }
          return { id: a.id, c: priceId(a.id) + EFF, out, self };
        }).filter((a) => a.self < 0.999999);
        if (S.length > 60000) { P.running = false; P.error = L('Zu viele Zustände – weniger Ziel-Mods wählen.', 'Too many states – choose fewer target mods.'); break; }
      }
      P.states = S.length;
      if (q < S.length && P.running) { setTimeout(build, 0); return; }
      if (P.running) { P.phase = 'solve'; setTimeout(solve, 0); }
      if (shown()) render();
    };
    // Policy-Iteration: Strategie exakt bewerten,
    // dann in jedem Zustand die beste Aktion wählen – bis sich nichts mehr ändert.
    const LOST = 1000;   // Item verloren und von vorn nicht machbar: zählt so viel, dass der Plan zuerst die Erfolgschance sucht
    let rows = null, R = null, pol = null, sol = null;
    // Wert eines Zustands = Kosten bis fertig oder aufgegeben + Chance auf „aufgegeben“ × Kosten eines Neuanfangs (W)
    let W = 0;
    const Vof = (j) => (rows[j] >= 0 ? sol[rows[j]][0] + (1 - sol[rows[j]][1]) * W : 0);
    const weigh = () => { const z = sol[rows[0]], b = baseCost + FETCH; W = P.lost ? LOST : b + (z[0] + (1 - z[1]) * b) / z[1]; };
    const initial = (i) => {
      const acts = S[i].acts, want = [['alc', 'tra0'], ['reg0', 'aug0'], ['exa0', 'cha0']][S[i].s.r];
      for (const w of want) { const k = acts.findIndex((a) => a.id === w); if (k >= 0) return k; }
      return acts.length ? 0 : -1;
    };
    /** Gauß-Elimination mit Spaltenpivot: A·X = B, B wird zur Lösung */
    const gauss = (A, B) => {
      const n = A.length, k = B[0]?.length || 0;
      for (let c = 0; c < n; c++) {
        let pr = c;
        for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[pr][c])) pr = r;
        if (pr !== c) { [A[c], A[pr]] = [A[pr], A[c]]; [B[c], B[pr]] = [B[pr], B[c]]; }
        const pv = A[c][c];
        if (Math.abs(pv) < 1e-300) continue;
        const Ac = A[c], Bc = B[c], nz = [];
        for (let j = c; j < n; j++) if (Ac[j]) nz.push(j);   // Zeilen sind meist dünn besetzt
        for (let r = c + 1; r < n; r++) {
          const f = A[r][c] / pv;
          if (!f) continue;
          const Ar = A[r], Br = B[r];
          for (const j of nz) Ar[j] -= f * Ac[j];
          for (let j = 0; j < k; j++) Br[j] -= f * Bc[j];
        }
      }
      for (let c = n - 1; c >= 0; c--) {
        const Bc = B[c];
        for (let j = c + 1; j < n; j++) { const f = A[c][j]; if (f) for (let m = 0; m < k; m++) Bc[m] -= f * B[j][m]; }
        for (let m = 0; m < k; m++) Bc[m] /= A[c][c];
      }
      return B;
    };
    /** Strategie exakt bewerten. Pro Zeile: Spalte 0 = Kosten und 1 = Erfolgschance, bis das Item fertig ist oder aufgegeben wird, danach je Aktion der Verbrauch.
        Die Zustände zerfallen in Gruppen, die sich gegenseitig erreichen (Tarjan) – nur jede Gruppe für sich ist ein Gleichungssystem. */
    const evaluate = (extra = []) => {
      const n = R.length, k = 2 + extra.length, X = R.map(() => new Float64Array(k)), col = new Map(extra.map((id, e) => [id, 2 + e]));
      const act = R.map((i) => (pol[i] >= 0 ? S[i].acts[pol[i]] : null));
      const num = new Int32Array(n).fill(-1), low = new Int32Array(n), part = new Int32Array(n).fill(-1), loc = new Int32Array(n), pile = [], path = [], at = [];
      let count = 0, parts = 0;
      // große Gruppen: BiCGSTAB (nur die vorhandenen Übergänge, Gauß-Seidel als Vorstufe) statt voller Matrix; kommt es nicht an, rechnet gauss()
      const settle = (list) => {
        const m = list.length, at = new Int32Array(m + 1), to = [], val = [], diag = new Float64Array(m), rhs = Array.from({ length: k }, () => new Float64Array(m));
        list.forEach((q, i) => { loc[q] = i; });
        list.forEach((q, i) => {
          const a = act[q];
          diag[i] = a ? 1 - a.self : 1;
          if (a) {
            rhs[0][i] = a.c;
            if (col.has(a.id)) rhs[col.get(a.id)][i] = 1;
            for (let o = 0; o < a.out.length; o += 2) {
              const c = rows[a.out[o]], p = a.out[o + 1];
              if (c < 0) rhs[1][i] += p;
              else if (part[c] !== part[q]) for (let x = 0; x < k; x++) rhs[x][i] += p * X[c][x];
              else if (c === q) diag[i] -= p;
              else { to.push(loc[c]); val.push(p); }
            }
          }
          at[i + 1] = to.length;
        });
        const T2 = Int32Array.from(to), V2 = Float64Array.from(val);
        const mul = (x, y) => { for (let i = 0; i < m; i++) { let v = diag[i] * x[i]; for (let o = at[i]; o < at[i + 1]; o++) v -= V2[o] * x[T2[o]]; y[i] = v; } };
        const pre = (x, y) => { for (let i = 0; i < m; i++) { let v = x[i]; for (let o = at[i]; o < at[i + 1]; o++) if (T2[o] < i) v += V2[o] * y[T2[o]]; y[i] = v / diag[i]; } };
        const dot = (x, y) => { let v = 0; for (let i = 0; i < m; i++) v += x[i] * y[i]; return v; };
        const found = [];
        for (const b of rhs) {
          const x = new Float64Array(m), r = b.slice(), size = Math.sqrt(dot(b, b));
          if (!size) { found.push(x); continue; }
          let ok = false;
          // Neustart mit dem echten Rest, falls sich das Verfahren festläuft
          for (let turn = 0; turn < 12 && !ok; turn++) {
            const r0 = r.slice(), p = r.slice(), v = new Float64Array(m), t = new Float64Array(m), ph = new Float64Array(m), sh = new Float64Array(m);
            let rho = dot(r0, r);
            for (let n2 = 0; n2 < 400; n2++) {
              pre(p, ph); mul(ph, v);
              const al = rho / dot(r0, v);
              if (!Number.isFinite(al)) break;
              for (let i = 0; i < m; i++) r[i] -= al * v[i];
              pre(r, sh); mul(sh, t);
              const om = dot(t, r) / (dot(t, t) || 1);
              for (let i = 0; i < m; i++) { x[i] += al * ph[i] + om * sh[i]; r[i] -= om * t[i]; }
              if (Math.sqrt(dot(r, r)) < 1e-13 * size) break;
              const next = dot(r0, r), be = (next / rho) * (al / om);
              if (!Number.isFinite(be)) break;
              rho = next;
              for (let i = 0; i < m; i++) p[i] = r[i] + be * (p[i] - om * v[i]);
            }
            mul(x, r);
            for (let i = 0; i < m; i++) r[i] = b[i] - r[i];
            ok = Math.sqrt(dot(r, r)) < 1e-11 * size;
          }
          if (!ok || x.some((v) => !(v > -1e-6))) return false;
          found.push(x);
        }
        list.forEach((q, i) => { for (let x = 0; x < k; x++) X[q][x] = found[x][i]; });
        return true;
      };
      const close = (list) => {
        if (list.length > 300 && settle(list)) return;
        const A = list.map(() => new Float64Array(list.length)), B = list.map(() => new Float64Array(k));
        list.forEach((q, m) => { loc[q] = m; });
        list.forEach((q, m) => {
          const a = act[q];
          A[m][m] = 1;
          if (!a) return;
          A[m][m] -= a.self; B[m][0] = a.c;
          if (col.has(a.id)) B[m][col.get(a.id)] = 1;
          for (let o = 0; o < a.out.length; o += 2) {
            const c = rows[a.out[o]], p = a.out[o + 1];
            if (c < 0) B[m][1] += p;
            else if (part[c] === part[q]) A[m][loc[c]] -= p;
            else for (let x = 0; x < k; x++) B[m][x] += p * X[c][x];
          }
        });
        gauss(A, B);
        list.forEach((q, m) => { X[q] = B[m]; });
      };
      for (let root = 0; root < n; root++) {
        if (num[root] >= 0) continue;
        path.push(root); at.push(0); num[root] = low[root] = count++; pile.push(root);
        while (path.length) {
          const q = path[path.length - 1], out = act[q]?.out || [], o = at[at.length - 1];
          if (o < out.length) {
            at[at.length - 1] += 2;
            const c = rows[out[o]];
            if (c < 0) continue;
            if (num[c] < 0) { num[c] = low[c] = count++; pile.push(c); path.push(c); at.push(0); }
            else if (part[c] < 0) low[q] = Math.min(low[q], num[c]);
            continue;
          }
          path.pop(); at.pop();
          if (path.length) low[path[path.length - 1]] = Math.min(low[path[path.length - 1]], low[q]);
          if (low[q] === num[q]) {
            const list = [];
            let c;
            do { c = pile.pop(); part[c] = parts; list.push(c); } while (c !== q);
            parts++;
            close(list);
          }
        }
      }
      return X;
    };
    /** Verbrauch ab Zustand i bis zum fertigen Item (mit Neuanfängen; 'restart' = Zahl neuer Basen); once = nur bis fertig oder aufgegeben */
    const usesOf = (ids, i, once = false) => {
      const v = sol[rows[i]], z = sol[rows[0]], again = once ? 0 : (1 - v[1]) / z[1];
      return [...ids.map((id, e) => ({ id, n: v[2 + e] + again * z[2 + e] })), { id: 'restart', n: once ? 1 - v[1] : again }].filter((u) => u.n > 1e-9);
    };
    const solve = () => {
      if (C[slot] !== P || !P.running) return;
      if (!rows) {
        rows = new Int32Array(S.length).fill(-1); R = [];
        S.forEach((x, i) => { if (!x.goal) { rows[i] = R.length; R.push(i); } });
        pol = new Int32Array(S.length).fill(-1);
        if (M.special || quick) {
          // Ziele, die nicht zufällig rollen (Emotion, Geburt, Essenz, Desecrate, Vaal): Start-Strategie rückwärts vom Ziel aus – sie kommt sicher irgendwann an
          const back = S.map(() => []), dist = new Int32Array(S.length).fill(-1), queue = [];
          for (const i of R) S[i].acts.forEach((a, k) => { for (let o = 0; o < a.out.length; o += 2) back[a.out[o]].push(i, k); });
          S.forEach((x, i) => { if (x.goal) { dist[i] = 0; queue.push(i); } });
          for (let h = 0; h < queue.length; h++) {
            const j = queue[h], b = back[j];
            for (let o = 0; o < b.length; o += 2) if (dist[b[o]] < 0) { dist[b[o]] = dist[j] + 1; pol[b[o]] = b[o + 1]; queue.push(b[o]); }
          }
          // Anfang: nur dem kürzesten Weg folgen, überall sonst neu anfangen – das rechnet sich schnell und genau, verbessert wird danach
          const keep = new Set();
          for (const from of [0, mine]) for (let i = from; dist[i] > 0 && !keep.has(i);) {
            keep.add(i);
            const o = S[i].acts[pol[i]].out;
            for (let x = 0; x < o.length; x += 2) if (dist[o[x]] >= 0 && dist[o[x]] < dist[i]) { i = o[x]; break; }
          }
          for (const i of R) if (!keep.has(i)) pol[i] = -1;
          P.lost = quick && dist[0] < 0;
          if (quick ? dist[mine] < 0 : dist[0] < 0) { P.running = false; P.error = quick ? L('Mit diesem Item geht das nicht: Ein fester oder gesperrter Mod steht im Weg.', 'Not possible with this item: a fixed or locked mod is in the way.') : L('Dieses Ziel ist von einem neuen Item aus nicht erreichbar.', 'This target can’t be reached from a new item.'); render(); return; }
        } else for (const i of R) pol[i] = initial(i);
        P.sweeps = 0;
      }
      sol = evaluate(); weigh();
      P.sweeps++;
      let changed = false;
      for (const i of R) {
        const acts = S[i].acts, vi = Vof(i);
        const q = (a) => { let v = a.c + a.self * vi; for (let o = 0; o < a.out.length; o += 2) v += a.out[o + 1] * Vof(a.out[o]); return v; };
        const restartV = i || P.lost ? W : Infinity;
        let best = restartV, bp = -1;
        for (let a = 0; a < acts.length; a++) { const v = q(acts[a]); if (v < best) { best = v; bp = a; } }
        const cur = pol[i] >= 0 ? q(acts[pol[i]]) : restartV;
        if (best < cur * (1 - 1e-9) && bp !== pol[i]) { pol[i] = bp; changed = true; }
      }
      if (!changed || P.sweeps > 80 || !Number.isFinite(Vof(0))) { finish(); return; }
      if (shown()) render();
      setTimeout(solve, 0);
    };
    // Ergebnis: Ø-Kosten, Ø-Verbrauch je Aktion (gleiches Gleichungssystem), häufigste Zustände
    const finish = () => {
      const ids = [...new Set(R.filter((i) => pol[i] >= 0).map((i) => S[i].acts[pol[i]].id))];
      sol = evaluate(ids); weigh();
      if (quick) { quickDone(ids); return; }
      P.use = usesOf(ids, 0);
      P.cost = baseCost + Vof(0);
      P.bases = 1 + (P.use.find((v) => v.id === 'restart')?.n || 0);
      P.use = P.use.filter((v) => v.id !== 'restart');
      P.actions = P.use.reduce((x, v) => x + v.n, 0);
      // häufigste Zustände per kurzer Zufallsfahrt durch die Strategie
      const visits = new Float64Array(S.length);
      let i = 0;
      const t0 = performance.now();
      for (let k = 0; k < 400000 && performance.now() - t0 < 250; k++) {
        if (S[i].goal) { i = 0; continue; }
        visits[i]++;
        const a = pol[i] >= 0 ? S[i].acts[pol[i]] : null;
        if (!a) { i = 0; continue; }
        let x = Math.random();
        if (x < a.self) continue;
        x = (x - a.self) / (1 - a.self);
        let j = a.out[a.out.length - 2];
        for (let o = 0; o < a.out.length; o += 2) if ((x -= a.out[o + 1]) <= 0) { j = a.out[o]; break; }
        i = j;
      }
      P.rows = [...S.keys()].filter((x) => visits[x] > 0)
        .map((x) => ({ s: S[x].s, v: visits[x], id: pol[x] >= 0 ? S[x].acts[pol[x]].id : 'restart', cost: Vof(x) }))
        .sort((a, b) => b.v - a.v).slice(0, 14).sort((a, b) => a.s.r - b.s.r || b.v - a.v);
      P.G = M.G; P.running = false; P.phase = 'done';
      if (shown()) render();
    };
    /** Ergebnis der einfachen Ansicht: Kosten, Verbrauch und wahrscheinlichster Weg ab diesem Item und ab weißer Basis */
    const quickDone = (ids) => {
      const money = (use) => use.reduce((x, u) => x + u.n * (u.id === 'restart' ? baseCost : planPrice(u.id)), 0);
      const count = (use) => use.find((u) => u.id === 'restart')?.n || 0;
      const act = (i) => (S[i].goal ? 'done' : pol[i] >= 0 ? S[i].acts[pol[i]].id : 'restart');
      const walk = (i) => {
        const out = [], seen = new Set();
        while (!S[i].goal && out.length < 14 && !seen.has(i)) {
          seen.add(i);
          if (pol[i] < 0) { out.push({ id: 'restart', gains: [], miss: [], hit: 1 }); break; }
          const a = S[i].acts[pol[i]], s = S[i].s, to = [];
          for (let o = 0; o < a.out.length; o += 2) to.push({ j: a.out[o], p: a.out[o + 1] });
          let good = to.filter((x) => (S[x.j].goal || pol[x.j] >= 0) && Vof(x.j) < Vof(i) - 1e-12);
          if (!good.length) good = [to.reduce((x, y) => (y.p > x.p ? y : x))];
          const next = good.reduce((x, y) => (y.p > x.p ? y : x)), hit = good.reduce((x, y) => x + y.p, 0);
          const gains = M.G.map((g, j) => ({ j, p: s.st[j] === 1 ? 0 : to.reduce((x, y) => x + (S[y.j].s.st[j] === 1 ? y.p : 0), 0) })).filter((g) => g.p > 1e-9);
          const by = new Map();
          if (a.self > 1e-9) by.set(a.id, a.self);
          for (const x of to) if (!good.includes(x)) by.set(act(x.j), (by.get(act(x.j)) || 0) + x.p);
          const n = S[next.j].s, less = M.occ(n, 1) + M.occ(n, 2) - M.occ(s, 1) - M.occ(s, 2);
          const what = n.f && !s.f ? L('Macht einen Mod fest.', 'Locks a mod.') : less < 0 ? L('Entfernt einen Mod, den du nicht willst.', 'Removes a mod you don’t want.') : n.r > s.r ? (n.r === 1 ? L('Macht das Item magisch.', 'Makes the item magic.') : L('Macht das Item selten.', 'Makes the item rare.')) : L('Füllt einen Platz mit irgendeinem Mod.', 'Fills a slot with any mod.');
          out.push({ id: a.id, hit, gains, what, tries: 1 / Math.max(1e-12, 1 - (by.get(a.id) || 0)), miss: [...by].map(([id, p]) => ({ id, p })).sort((x, y) => y.p - x.p) });
          i = next.j;
        }
        return out;
      };
      if (!P.lost) { const use = usesOf(ids, 0); P.fresh = { use, cost: baseCost + money(use), bases: 1 + count(use), steps: walk(0) }; }
      if (mine) {
        const one = usesOf(ids, mine, true), use = P.lost ? one : usesOf(ids, mine);
        P.mine = { use, cost: money(P.lost ? use.filter((u) => u.id !== 'restart') : use), ok: 1 - count(one), once: money(one.filter((u) => u.id !== 'restart')), steps: walk(mine) };
      }
      P.G = M.G; P.running = false; P.phase = 'done';
      if (shown()) render();
    };
    render();
    setTimeout(build, 0);
  }

  /** Erklärungen zu besonderen Schritten */
  const useNotes = (use) => `${use.some((u) => /^des/.test(u.id)) ? `<p class="cr-guide-pre">${L('<b>Desecrate</b>: Knochen auf das Item, dann am <b>Well of Souls</b> aufdecken und den Ziel-Mod wählen, falls er angeboten wird – sonst irgendeine Option. Ein Item kann nur einen Desecrated-Mod haben; <b>Omen of Light</b> + Annulment entfernt genau diesen wieder.', '<b>Desecrate</b>: use the bone on the item, then reveal at the <b>Well of Souls</b> and pick the target mod if it is offered – otherwise any option. An item can only have one desecrated mod; <b>Omen of Light</b> + Annulment removes exactly that one.')}</p>` : ''}
          ${use.some((u) => /^emo/.test(u.id)) ? `<p class="cr-guide-pre">${L('<b>Liquid Emotion</b>: entfernt einen zufälligen Mod und fügt den garantierten Crafted-Mod hinzu. Ein Juwel kann nur einen Crafted-Mod haben.', '<b>Liquid Emotion</b>: removes a random mod and adds the guaranteed crafted mod. A jewel can only have one crafted mod.')}</p>` : ''}
          ${use.some((u) => /^gen/.test(u.id)) ? `<p class="cr-guide-pre">${L(`<b>Genesis Tree</b>: das Item kommt aus einem ${wombgift()}. „Neue Basis“ heißt hier: neuer Wombgift. Annahmen: ${GEN_MODS} Mods bei der Geburt, alle Stufen dieser Mods gleich wahrscheinlich.`, `<b>Genesis Tree</b>: the item comes from a ${wombgift()}. “New base” means a new wombgift here. Assumptions: ${GEN_MODS} mods at birth, all tiers of these mods equally likely.`)}</p>` : ''}
          ${use.some((u) => u.id === 'vaal') ? `<p class="cr-guide-pre">${L('<b>Vaal Orb</b> erst, wenn alles andere stimmt: nur 1 von 4 Ausgängen gibt eine Verzauberung, 1 von 4 würfelt bis zu 3 Mods neu – danach ist das Item unveränderbar. Ging es schief, neue Basis.', 'Use the <b>Vaal Orb</b> only once everything else is done: just 1 in 4 outcomes adds an enchantment, 1 in 4 rerolls up to 3 mods – afterwards the item can’t be changed. If it fails, take a new base.')}</p>` : ''}`;

  function planView() {
    const tg = Object.keys(C.targets).map((k) => C.groups.find((g) => g.key === k)).filter(Boolean);
    const f = feasibility(), P = C.plan;
    const num = (x, d = 1) => x.toLocaleString(LOCALE(), { maximumFractionDigits: d });
    const actName = (id) => (id === 'restart' ? L('Neue Basis nehmen', 'Take a new base') + (C.rune ? ` (+ ${RUNES[C.rune].name})` : '') : actById(id)?.name || id);
    const stDesc = (s) => {
      if (s.c) return `<b>${L('Ziel verfehlt', 'Target missed')}</b><small class="bad">${L('nicht mehr zu retten (corrupted oder falscher Mod fractured)', 'can’t be fixed (corrupted or wrong mod fractured)')}</small>`;
      const G = P.G, have = [], wrong = [], want = [];
      s.st.forEach((v, j) => (v === 1 ? have : v === 2 ? wrong : want).push(modName(G[j])));
      if (s.d === 't') have.push(L('einer davon Desecrated', 'one of them desecrated'));
      const db = (g) => (s.d === 'b' + g ? L(', davon 1 Desecrated', ', 1 of them desecrated') : '') + (s.k === 'b' + g ? L(', davon 1 Crafted', ', 1 of them crafted') : '');
      const bad = [s.b[1] && L(`${s.b[1]} unerwünschte(r) Präfix(e)`, `${s.b[1]} unwanted prefix(es)`) + db(1), s.b[2] && L(`${s.b[2]} unerwünschte(r) Suffix(e)`, `${s.b[2]} unwanted suffix(es)`) + db(2)].filter(Boolean);
      return `<b>${esc(L(...RAR[['normal', 'magic', 'rare'][s.r]]))}</b>${have.length ? `<small class="good">${L('drauf', 'has')}: ${esc(have.join(', '))}</small>` : ''}${wrong.length ? `<small class="warn">${L('falsche Stufe', 'wrong tier')}: ${esc(wrong.join(', '))}</small>` : ''}${bad.length ? `<small class="bad">${esc(bad.join(', '))}</small>` : ''}${!have.length && !wrong.length && !bad.length && s.r ? `<small class="muted">${L('nichts Brauchbares', 'nothing useful')}</small>` : ''}`;
    };
    let res = '';
    if (P) {
      if (P.running) res = `<section class="cr-card"><h3>${L('Rechne …', 'Calculating …')}</h3><p class="muted small"><span class="spinner"></span> ${P.phase === 'build' ? L(`Zustände aufbauen: ${num(P.states || 0, 0)}`, `Building states: ${num(P.states || 0, 0)}`) : L(`Optimieren: Durchgang ${num(P.sweeps, 0)} (${num(P.states, 0)} Zustände)`, `Optimising: pass ${num(P.sweeps, 0)} (${num(P.states, 0)} states)`)}</p></section>`;
      else if (P.error) res = `<section class="cr-card"><p class="cr-issue">${esc(P.error)}</p></section>`;
      else {
        const huge = P.cost > 1e6;
        res = `<section class="cr-card"><h3>${L('Ergebnis', 'Result')}</h3>
          <div class="cr-skpi"><div><b>${huge ? '> 1 Mio. div' : fmtPrice(P.cost)}</b><small>${L('Ø Kosten pro fertigem Item', 'avg cost per finished item')}</small></div>
            <div><b>${num(P.bases, P.bases < 10 ? 1 : 0)}</b><small>${L('Basen', 'bases')}</small></div><div><b>${num(P.actions, 0)}</b><small>${L('Aktionen', 'actions')}</small></div></div>
          ${P.cost > 5000 ? `<p class="cr-issue">${L('Sehr teuer: so ein Item lohnt sich eher zu kaufen. Mit weniger Ziel-Mods oder niedrigeren Stufen wird es oft drastisch billiger – einfach ein Ziel entfernen und neu rechnen.', 'Very expensive: buying such an item is usually better. Fewer target mods or lower tiers often make it drastically cheaper – remove a target and recalculate.')}</p>` : ''}
          ${!P.baseCost ? `<p class="muted small">${L('Basis-Preis ist 0: eine neue Basis gilt als kostenlos, deshalb wird oft neu angefangen. Trag links ein, was eine Basis kostet.', 'Base cost is 0: a new base counts as free, so the plan often starts over. Enter what a base costs on the left.')}</p>` : ''}
          <p class="muted small">${L('Exakt aus den Gewichtungen gerechnet (beste Aktion für jeden Zustand), Preise von poe.ninja', 'Calculated exactly from the weights (best action for every state), prices from poe.ninja')}${P.baseCost ? L(`, pro Basis ${fmtPrice(P.baseCost)}${C.rune ? ` inkl. ${RUNES[C.rune].name} + Artificer’s Orb` : ''}`, `, per base ${fmtPrice(P.baseCost)}${C.rune ? ` incl. ${RUNES[C.rune].name} + Artificer’s Orb` : ''}`) : ''}.${P.miss.size ? ' ' + L(`Ohne Preis (mit ${PRICE_GUESS} div gerechnet): ${[...P.miss].join(', ')}.`, `No price (counted as ${PRICE_GUESS} div): ${[...P.miss].join(', ')}.`) : ''}</p></section>
        <section class="cr-card"><h3>${L('So craftest du es', 'How to craft it')}</h3>
          ${C.rune ? `<p class="cr-guide-pre">${L(`Zuerst: mit einem <b>Artificer's Orb</b> einen Sockel hinzufügen und <b>${esc(RUNES[C.rune].name)}</b> einsetzen – nur dann rollen die ${RUNES[C.rune].pool}-Mods.`, `First: add a socket with an <b>Artificer's Orb</b> and insert <b>${esc(RUNES[C.rune].name)}</b> – only then do the ${RUNES[C.rune].pool} mods roll.`)}</p>` : ''}
          <p class="muted small">${L('Schau nach jedem Schritt, welche Zeile zu deinem Item passt, und mach das. Unerwünscht = kein Ziel-Mod; falsche Stufe = Ziel-Mod, aber zu niedrige Stufe.', 'After every step, find the row that matches your item and do that. Unwanted = not a target mod; wrong tier = target mod but too low a tier.')}</p>
          <div class="table-wrap"><table class="cr-steps cr-plan"><thead><tr><th>${L('Dein Item', 'Your item')}</th><th>${L('Mach das', 'Do this')}</th><th class="num" title="${L('Ø restliche Kosten bis fertig', 'avg remaining cost until done')}">${L('Rest', 'Left')}</th></tr></thead><tbody>
            ${P.rows.map((r) => `<tr><td>${stDesc(r.s)}</td><td><b>${esc(actName(r.id))}</b></td><td class="num muted">${r.cost > 1e6 ? '–' : fmtPrice(r.cost)}</td></tr>`).join('')}
          </tbody></table></div>
          <p class="muted small">${L('Die häufigsten Situationen; seltene Zustände nicht gezeigt. Fertig, sobald alle Ziel-Mods drauf sind.', 'The most common situations; rare states not shown. Done once all target mods are on it.')}</p>
          ${useNotes(P.use)}
          <table class="cr-steps"><thead><tr><th>${L('Verbrauch pro fertigem Item', 'Used per finished item')}</th><th class="num">Ø</th><th class="num">${L('Preis', 'Price')}</th></tr></thead><tbody>
            ${P.use.filter((u) => u.id !== 'restart').sort((a, b) => b.n - a.n).slice(0, 10).map((u) => `<tr><td>${esc(actName(u.id))}</td><td class="num">${num(u.n, u.n < 10 ? 2 : 0)}</td><td class="num muted">${fmtPrice(planPrice(u.id) * u.n)}</td></tr>`).join('')}
            ${P.baseCost ? `<tr><td>${L('Basen', 'Bases')}${C.rune ? ` + ${esc(RUNES[C.rune].name)} + Artificer's Orb` : ''}</td><td class="num">${num(P.bases, 2)}</td><td class="num muted">${fmtPrice(P.baseCost * P.bases)}</td></tr>` : ''}
          </tbody></table></section>`;
      }
    }
    return `<div class="cr-grid cr-simgrid"><div>
        <section class="cr-card"><h3>${L('Planer', 'Planner')}</h3>
          <p class="muted small">${L('Der Planer rechnet für jede mögliche Situation deines Items aus, welcher nächste Schritt (Währung, Omen, Essenz oder neue Basis) im Schnitt am günstigsten zum Ziel führt – und zeigt dir das als Wenn-dann-Tabelle.', 'The planner works out, for every possible state of your item, which next step (currency, omen, essence or a new base) is cheapest on average – and shows it as an if-then table.')}</p>
          ${tg.length ? `<ul class="cr-list">${tg.map((g) => `<li class="good"><span class="cr-side-tag">${sideTag(g)}</span><span>${esc(g.label)} <small>T${C.targets[g.key]}+</small></span></li>`).join('')}</ul>`
            : `<p class="cr-issue">${L(`Noch keine Ziel-Mods. Wechsle zum Rechner, klappe die gewünschten Mods auf und markiere die Mindest-Stufe mit ${icon('target')}.`, `No target mods yet. Switch to the calculator, expand the mods you want and mark the minimum tier with ${icon('target')}.`)}</p>`}
          ${f && !f.ok ? f.issues.map((i) => `<div class="cr-issue">${esc(i)}</div>`).join('') : ''}
          ${f ? f.notes.map((i) => `<p class="muted small">${esc(i)}</p>`).join('') : ''}
          ${runePicker()}
          <div class="cr-sset"><label>${L('Preis Basis (div)', 'Base cost (div)')} <input type="number" min="0" step="0.01" value="${C.sim.baseCost || 0}" data-change="craft-simset" data-f="baseCost"></label></div>
          <button class="btn btn-primary" data-action="craft-plan" ${tg.length ? '' : 'disabled'}>${P?.running ? L('Stopp', 'Stop') : L('Weg berechnen', 'Find the route')}</button>
        </section></div>
      <div class="cr-side">${res || `<section class="cr-card"><h3>${L('Ergebnis', 'Result')}</h3><p class="muted small">${L('Noch nicht berechnet.', 'Not calculated yet.')}</p></section>`}</div></div>`;
  }

  /* ---------------------------------------------------------- Abläufe speichern / teilen
     Gespeichert in D.crafts (companion.json). Mods als [Gruppen-Schlüssel, Stufe],
     damit sie unabhängig von der Reihenfolge der poe2db-Daten sind. Code: POE2S1:<base64url JSON>. */
  const toPairs = (mods) => mods.map((i) => [T(i).key, T(i).tier]);
  const fromPairs = (pairs) => (pairs || []).map(([k, n]) => C.groups.find((g) => g.key === k)?.tiers[n - 1]?.i).filter((i) => i != null);
  const ROUTE_OK = /^(next|end|\d+)$/, ROUTE_FAIL = /^(restart|loop|next|\d+)$/;
  function snapshot(name) {
    return { name, page: C.page, base: C.base, ilvl: C.ilvl, targets: { ...C.targets }, steps: JSON.parse(JSON.stringify(C.sim.steps)),
      runs: C.sim.runs, baseCost: C.sim.baseCost || 0, from: C.sim.from || 'base',
      item: { r: C.rarity, mods: toPairs(C.mods), ...(C.des != null ? { d: toPairs([C.des])[0] } : {}), ...(C.frac != null ? { f: toPairs([C.frac])[0] } : {}), ...(C.crafted != null ? { k: toPairs([C.crafted])[0] } : {}), ...(C.corrupt ? { c: 1 } : {}) }, ...(C.rune ? { rune: C.rune } : {}), ...(C.catal ? { catal: C.catal } : {}) };
  }
  /** Prüft einen Ablauf (aus Datei/Code) und gibt eine bereinigte Kopie zurück – oder null */
  function cleanFlow(f) {
    if (f && typeof f === 'object') f.page = newPage(f.page);
    if (!f || typeof f !== 'object' || !findClass(f.page)) return null;
    const steps = (Array.isArray(f.steps) ? f.steps : []).slice(0, 40).map((s) => ({
      act: String(s?.act || ''),
      cond: { type: CONDS[s?.cond?.type] ? s.cond.type : 'none', n: Math.max(0, Math.min(6, +s?.cond?.n || 0)), key: String(s?.cond?.key || '') },
      ok: ROUTE_OK.test(s?.ok) ? s.ok : 'next', fail: ROUTE_FAIL.test(s?.fail) ? s.fail : 'restart',
    }));
    const targets = Object.fromEntries(Object.entries(f.targets || {}).filter(([k, n]) => typeof k === 'string' && Number.isInteger(n) && n > 0).slice(0, 12));
    const item = { r: ['normal', 'magic', 'rare'].includes(f.item?.r) ? f.item.r : 'normal',
      mods: (Array.isArray(f.item?.mods) ? f.item.mods : []).filter((m) => Array.isArray(m) && typeof m[0] === 'string' && Number.isInteger(m[1])).slice(0, 7) };
    const d = f.item?.d;
    if (Array.isArray(d) && typeof d[0] === 'string' && Number.isInteger(d[1])) item.d = [d[0], d[1]];
    const fx = f.item?.f;
    if (Array.isArray(fx) && typeof fx[0] === 'string' && Number.isInteger(fx[1])) item.f = [fx[0], fx[1]];
    const kx = f.item?.k;
    if (Array.isArray(kx) && typeof kx[0] === 'string' && Number.isInteger(kx[1])) item.k = [kx[0], kx[1]];
    if (f.item?.c) item.c = 1;
    return { name: String(f.name || L('Ablauf', 'Flow')).slice(0, 80), page: f.page, base: typeof f.base === 'string' ? f.base : null,
      ilvl: Math.max(1, Math.min(100, +f.ilvl || 82)), targets, steps, runs: Math.max(1, Math.min(100000, +f.runs || 1000)),
      baseCost: Math.max(0, +f.baseCost || 0), from: f.from === 'item' ? 'item' : 'base', item, rune: RUNES[f.rune] ? f.rune : '', catal: CATALYSTS[f.catal] ? f.catal : '' };
  }
  function applyFlow(f, id = null) {
    C.flowId = id;
    f = { ...f, page: newPage(f.page) };
    if (!findCat(f.page)) { toast(L('Diese Item-Klasse gibt es nicht mehr', 'This item class no longer exists')); return; }
    C.cat = findCat(f.page).id; C.base = f.base; C.choose = !f.base; C.ilvl = f.ilvl; C.mode = 'sim';
    C.targets = { ...f.targets }; C.rarity = f.item.r; C.simRes = null; C.open.clear(); C.rune = f.rune || ''; C.catal = f.catal || ''; C.plan = null;
    C.sim = { steps: JSON.parse(JSON.stringify(f.steps)), runs: f.runs, baseCost: f.baseCost, from: f.from };
    C.corrupt = !!f.item.c;
    if (C.page === f.page && C.data) { C.mods = fromPairs(f.item.mods); C.des = f.item.d ? fromPairs([f.item.d])[0] ?? null : null; C.frac = f.item.f ? fromPairs([f.item.f])[0] ?? null : null; C.crafted = f.item.k ? fromPairs([f.item.k])[0] ?? null : null; for (const k of Object.keys(C.targets)) if (!C.groups.some((g) => g.key === k)) delete C.targets[k]; change(); }
    else { C.mods = []; C.des = null; C.frac = null; C.crafted = null; C.pendingCrafted = f.item.k || null; C.pendingMods = f.item.mods; C.pendingDes = f.item.d || null; C.pendingFrac = f.item.f || null; loadPage(f.page); }
    navPush();
  }
  const flowCode = (f) => 'POE2S1:' + btoa(unescape(encodeURIComponent(JSON.stringify({ ...f, v: 1 })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const parseFlowCode = (c) => cleanFlow(JSON.parse(decodeURIComponent(escape(atob(c.trim().replace(/^POE2S1:/, '').replace(/-/g, '+').replace(/_/g, '/'))))));
  const flowById = (id) => (D.crafts || []).find((f) => f.id === id);
  const flowInfo = (f) => {
    const cl = findClass(newPage(f.page)), b = f.base ? (ITEMDB?.bases || []).find((x) => x[0] === f.base) : null;
    return { cl, b, text: [f.base || (cl && L(cl.de, cl.en)), L(`${f.steps.length} Schritte`, `${f.steps.length} steps`), L(`${Object.keys(f.targets).length} Ziele`, `${Object.keys(f.targets).length} targets`)].filter(Boolean).join(' · ') };
  };
  function openFlows() {
    const list = [...(D.crafts || [])].sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
    const m = openModal(`${modalHead(L('Gespeicherte Abläufe', 'Saved flows'))}
      <div class="modal-body">${list.length ? `<ul class="cr-flows">${list.map((f) => { const inf = flowInfo(f); return `<li class="${f.id === C.flowId ? 'on' : ''}">
          ${inf.b ? `<img src="${artUrl(inf.b[2])}" alt="">` : '<span class="cr-flow-ph"></span>'}
          <div><b>${esc(f.name)}</b><small>${esc(inf.text)}${f.updated ? ' · ' + new Date(f.updated).toLocaleDateString(LOCALE()) : ''}</small></div>
          <button class="btn btn-sm btn-primary" data-flow-load="${f.id}">${L('Laden', 'Load')}</button>
          <button class="icon-btn" data-flow-share="${f.id}" title="${L('Als Code teilen', 'Share as code')}">${icon('share')}</button>
          <button class="icon-btn" data-flow-del="${f.id}" title="${L('Löschen', 'Delete')}">${icon('trash')}</button></li>`; }).join('')}</ul>`
        : `<p class="muted">${L('Noch nichts gespeichert. Baue einen Ablauf und klicke „Speichern“ – er liegt dann bei deinen Daten, mit Konto auch auf deinen anderen Geräten.', 'Nothing saved yet. Build a flow and click “Save” – it is stored with your data, and with an account on your other devices too.')}</p>`}</div>
      <div class="modal-foot"><button class="btn btn-ghost" data-flow-import="1">${icon('download')}${L('Code einfügen', 'Paste code')}</button><span class="spacer"></span>
        <button class="btn btn-ghost" data-action="close-modal">${L('Schließen', 'Close')}</button></div>`);
    m.onclick = (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      const f = flowById(b.dataset.flowLoad || b.dataset.flowShare || b.dataset.flowDel);
      if (b.dataset.flowLoad && f) { const c = cleanFlow(f); if (!c) { toast(L('Diese Item-Klasse gibt es nicht mehr.', 'This item class no longer exists.')); return; } closeModal(); applyFlow(c, f.id); toast(L(`„${f.name}“ geladen`, `“${f.name}” loaded`)); }
      if (b.dataset.flowShare && f) shareCode(flowCode(cleanFlow(f) || f));
      if (b.dataset.flowDel && f) { closeModal(); if (C.flowId === f.id) C.flowId = null; undoable(L(`„${f.name}“ gelöscht`, `“${f.name}” deleted`), () => { D.crafts = D.crafts.filter((x) => x.id !== f.id); }); }
      if (b.dataset.flowImport) importFlow();
    };
  }
  const shareCode = (c) => navigator.clipboard.writeText(c).then(() => toast(L('Ablauf-Code kopiert – schick ihn deinen Freunden.', 'Flow code copied – send it to your friends.')), () => toast(c));
  function saveFlow() {
    if (!C.page || !C.sim.steps.length) { toast(L('Erst einen Ablauf bauen.', 'Build a flow first.')); return; }
    const cur = flowById(C.flowId);
    const g = Object.keys(C.targets).map((k) => k.split('|').slice(2).join('|').replace(/[#%+]/g, '').trim().split(' ').slice(-2).join(' ')).slice(0, 2).join(', ');
    const suggest = cur?.name || [C.base, g].filter(Boolean).join(' – ') || L('Mein Ablauf', 'My flow');
    const m = openModal(`${modalHead(L('Ablauf speichern', 'Save flow'))}
      <div class="modal-body"><label class="field"><span>Name</span><input id="cr-fname" value="${esc(suggest)}" maxlength="80"></label>
        <p class="muted small">${L('Gespeichert werden Grundtyp, Item-Level, Ziel-Mods, Start-Item und alle Schritte.', 'Saves base, item level, target mods, starting item and all steps.')}</p></div>
      <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
        ${cur ? `<button class="btn" id="cr-fnew">${L('Als neuen speichern', 'Save as new')}</button>` : ''}
        <button class="btn btn-primary" id="cr-fsave">${cur ? L('Überschreiben', 'Overwrite') : L('Speichern', 'Save')}</button></div>`, { small: true, onKey: (ev) => { if (ev.key === 'Enter') store(!cur); } });
    const store = (asNew) => {
      const name = $('#cr-fname', m).value.trim() || suggest;
      const f = { ...snapshot(name), updated: now() };
      if (!Array.isArray(D.crafts)) D.crafts = [];
      if (asNew || !cur) { f.id = uid(); f.created = now(); D.crafts.push(f); C.flowId = f.id; }
      else Object.assign(cur, f);
      closeModal(); persist(); save(); render(); toast(L(`„${name}“ gespeichert`, `“${name}” saved`));
    };
    $('#cr-fsave', m).onclick = () => store(false);
    if (cur) $('#cr-fnew', m).onclick = () => store(true);
    autoFocus($('#cr-fname', m), true);
  }
  function importFlow() {
    const m = openModal(`${modalHead(L('Ablauf-Code einfügen', 'Paste flow code'))}
      <div class="modal-body"><label class="field"><span>Code</span><textarea id="cr-fcode" placeholder="POE2S1:…" spellcheck="false"></textarea></label></div>
      <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
        <button class="btn btn-primary" id="cr-fok">${L('Importieren', 'Import')}</button></div>`, { small: true });
    $('#cr-fok', m).onclick = () => {
      let f = null;
      try { f = parseFlowCode($('#cr-fcode', m).value); } catch { /* unten */ }
      if (!f) { toast(L('Das ist kein gültiger Ablauf-Code.', 'That is not a valid flow code.')); return; }
      if (!Array.isArray(D.crafts)) D.crafts = [];
      const saved = { ...f, id: uid(), created: now(), updated: now() };
      D.crafts.push(saved); persist(); closeModal(); applyFlow(f, saved.id);
      toast(L(`„${f.name}“ importiert und gespeichert`, `“${f.name}” imported and saved`));
    };
    autoFocus($('#cr-fcode', m));
  }

  /* ---------------------------------------------------------- Einfache Ansicht
     Wie „Craft it yourself“ in AffixSmith: Item einfügen, am Item anklicken, was anders sein soll, Schritte ablesen.
     Item und Ziel sind dieselben wie in der erweiterten Ansicht (C.mods, C.targets); behalten = Ziel-Mod, der schon drauf ist.
     C.clean[Seite] = dort darf am Ende kein unerwünschter Mod mehr sein. Gerechnet wird mit dem Planer (C.quick), von selbst nach jeder Änderung. */
  const ownBase = () => (ITEMDB?.bases || []).find((b) => b[0] === C.base);
  const goalMet = () => { const got = hits(C.mods); return Object.keys(C.targets).every((k) => got.has(k)) && [1, 2].every((g) => !C.clean[g] || !C.mods.some((i) => T(i).gen === g && !got.has(T(i).key))); };
  const goalFromItem = () => {
    C.targets = {}; C.clean = [0, 0, 0]; C.edited = false; C.sOpen = '';
    for (const i of C.mods) if (isEx(i)) C.targets[T(i).key] = T(i).tier;
  };
  /** Geht der Mod ohne Zufall? Günstigste Essenz/Emotion dafür */
  const sureWay = (g, min) => [...C.essences, ...C.emotions].filter((e) => e.alts.some((t) => t.group === g && t.tier <= min && t.lvl <= C.ilvl))
    .map((e) => ({ e, p: priceOf([e.name]) })).sort((a, b) => (a.p ?? 1e9) - (b.p ?? 1e9))[0];
  const howTo = (g) => (RUNES[g.pool] ? L(`mit ${RUNES[g.pool].name}`, `with ${RUNES[g.pool].name}`) : g.pool === 'desecrated' ? L('nur per Knochen (Desecrate)', 'only via bones (Desecrate)')
    : g.pool === 'breach_otherworldly' ? L('nur per Altered Collarbone', 'only via Altered Collarbone') : GENESIS[g.pool] ? L('nur am Genesis Tree', 'only from the Genesis Tree') : '');

  function simpleRun() {
    const sig = JSON.stringify([C.page, C.ilvl, C.rune, C.catal, C.targets, C.clean, C.rarity, C.mods, C.des, C.frac, C.crafted, C.corrupt, C.basePrice]);
    if (C.quickSig === sig) return;
    C.quickSig = sig; C.quick = null;
    clearTimeout(C.quickTimer);
    if (!Object.keys(C.targets).length || goalMet() || !feasibility()?.ok) return;
    C.quick = { running: true };
    C.quickTimer = setTimeout(() => prices().then(() => { if (C.quickSig === sig) planStart(true); }), 200);
  }

  function simpleView() {
    simpleRun();
    return `<div class="cs-grid"><div class="cs-left">${simpleItem()}</div><div class="cs-right">${simpleResult()}</div></div>`;
  }

  function simpleItem() {
    const got = hits(C.mods), empty = !C.mods.length;
    const tierPick = (g, min) => `<label class="cs-tier">${L('mindestens', 'at least')} <select class="select select-sm" data-change="cs-tier" data-key="${esc(g.key)}">
      ${g.tiers.filter((t) => t.lvl <= C.ilvl || t.tier === min).map((t) => `<option value="${t.tier}" ${t.tier === min ? 'selected' : ''}>T${t.tier} · ${esc(t.text)}</option>`).join('')}</select></label>`;
    const btn = (op, key, label, ic, cls = '') => `<button class="btn btn-sm ${cls}" data-action="cs-do" data-op="${op}" data-key="${esc(key)}">${icon(ic)}${label}</button>`;
    const row = (id, gen, cls, text, state, acts, extra = '') => `<li class="cs-mod ${cls} ${C.sOpen === id ? 'open' : ''}">
      <button class="cs-main" data-action="cs-open" data-id="${esc(id)}" aria-expanded="${C.sOpen === id}"><span class="cr-side-tag">${gen === 1 ? 'P' : 'S'}</span><span class="cs-t">${esc(text)}${extra}</span><span class="cs-s">${state}</span>${icon(C.sOpen === id ? 'caretDown' : 'right')}</button>
      ${C.sOpen === id ? `<div class="cs-acts">${acts}</div>` : ''}</li>`;
    const side = (gen) => {
      const wants = Object.keys(C.targets).map((k) => C.groups.find((g) => g.key === k)).filter((g) => g?.gen === gen);
      const cap = C.cap + (wants.length || C.mods.length ? [...Object.keys(C.targets).map((k) => C.groups.find((g) => g.key === k)?.tiers[0].extra), ...C.mods.map((i) => T(i).extra)].includes(gen) ? 1 : 0 : 0);
      const rows = C.mods.filter((i) => T(i).gen === gen).map((i) => {
        const t = T(i), g = t.group, min = C.targets[t.key], fixed = i === C.frac;
        const tags = (i === C.des ? ' <span class="cr-tag des">Desecrated</span>' : '') + (fixed ? ' <span class="cr-tag frac">Fractured</span>' : '') + (i === C.crafted ? ' <span class="cr-tag">Crafted</span>' : '');
        const swap = wants.length - (min ? 1 : 0) < cap ? btn('swap', g.key, L('Ersetzen', 'Replace'), 'refresh') : '';
        if (min && got.has(t.key)) return row('m' + i, gen, 'keep', C.texts?.[i] || t.text, `T${t.tier} · ${L('bleibt', 'keep')}`, fixed ? `<span class="muted small">${L('Fractured: dieser Mod lässt sich nicht ändern.', 'Fractured: this mod can’t be changed.')}</span>` : tierPick(g, min) + swap + btn('drop', g.key, L('Entfernen', 'Remove'), 'trash'), tags);
        if (min) return row('m' + i, gen, 'up', C.texts?.[i] || t.text, `T${t.tier} → T${min}${min > 1 ? '+' : ''}`, tierPick(g, min) + swap + btn('drop', g.key, L('Entfernen', 'Remove'), 'trash'), tags);
        return row('m' + i, gen, 'junk', C.texts?.[i] || t.text, C.clean[gen] ? L('muss weg', 'must go') : L('egal', 'not needed'), (fixed ? '' : btn(C.clean[gen] ? 'mess' : 'drop', g.key, C.clean[gen] ? L('Darf bleiben', 'May stay') : L('Muss weg', 'Must go'), C.clean[gen] ? 'check' : 'trash')) + (wants.length < cap && !Object.keys(C.targets).some((k) => clash([i], C.groups.find((x) => x.key === k) || t)) ? btn('keep', g.key, L('Behalten', 'Keep'), 'check') : ''), tags);
      });
      const news = wants.filter((g) => !C.mods.some((i) => T(i).key === g.key)).map((g) => {
        const min = C.targets[g.key], t = g.tiers[min - 1] || g.tiers[0];
        return row('g' + g.key, gen, 'new', t.text, `T${min}${min > 1 ? '+' : ''} · ${L('neu', 'new')}`, tierPick(g, min) + btn('undo', g.key, L('Doch nicht', 'Take out'), 'x'), howTo(g) ? ` <small>${esc(howTo(g))}</small>` : '');
      });
      const free = cap - wants.length;
      return `<h4>${gen === 1 ? L('Präfixe', 'Prefixes') : L('Suffixe', 'Suffixes')}</h4><ul class="cs-mods">${rows.join('')}${news.join('')}
        ${free > 0 ? `<li><button class="cs-add" data-action="cs-add" data-gen="${gen}">${icon('plus')}${gen === 1 ? L('Präfix dazu', 'Add prefix') : L('Suffix dazu', 'Add suffix')}<small>${L(`noch ${free} möglich`, `${free} more possible`)}</small></button></li>` : ''}</ul>`;
    };
    const other = Object.keys(C.targets).map((k) => C.groups.find((g) => g.key === k)).filter((g) => g?.gen > 2);
    return `<section class="cr-card cs-item"><h3>${empty ? L('Was soll drauf?', 'What do you want on it?') : L('Dein Item', 'Your item')}<span class="muted small">${esc(L(...RAR[C.rarity]))}</span></h3>
      <p class="muted small">${empty ? L('Weißes Item. Wähle die Mods, die du willst – oder füge ein Item aus dem Spiel ein.', 'White item. Choose the mods you want – or paste an item from the game.')
        : L('Klicke einen Mod an, um ihn zu ersetzen, zu entfernen oder zu verbessern. Alles andere bleibt.', 'Click a mod to replace, remove or improve it. Everything else stays.')}</p>
      ${side(1)}${side(2)}
      ${other.map((g) => `<div class="cs-other"><span class="cr-tag vaal">Vaal</span> ${esc(g.label)} ${btn('undo', g.key, L('Doch nicht', 'Take out'), 'x')}</div>`).join('')}
      ${C.unknown?.length ? `<div class="cr-issue">${L('Nicht erkannt', 'Not recognised')}: ${esc(C.unknown.join(' · '))}<br>${L('Diese Zeilen fehlen in der Rechnung.', 'These lines are missing from the calculation.')}</div>` : ''}
      ${C.pools?.length && C.rune ? `<p class="muted small">${L(`Im Sockel: ${RUNES[C.rune].name}`, `Socketed: ${RUNES[C.rune].name}`)}</p>` : ''}
      <div class="cs-foot"><label>${L('Neue weiße Basis kostet', 'A new white base costs')} <input type="number" min="0" step="any" value="${C.basePrice}" data-change="cs-base"> ex</label>
        <span class="spacer"></span>${C.edited && !empty ? `<button class="btn btn-sm btn-ghost" data-action="cs-reset">${icon('refresh')}${L('Ziel zurücksetzen', 'Reset goal')}</button>` : ''}
        ${!empty || Object.keys(C.targets).length ? `<button class="btn btn-sm btn-ghost" data-action="cs-white">${L('Leeren', 'Clear')}</button>` : ''}</div>
    </section>${weightHint()}`;
  }

  /** Exalted pro Divine (für Eingabe und Aufwand); ohne Preise ein grober Wert */
  const exRate = () => C.prices?.__data?.rates?.exalted || 300;

  function simpleResult() {
    const card = (h, t) => `<section class="cr-card"><h3>${h}</h3>${t}</section>`, P = C.quick, f = feasibility(), empty = !C.mods.length;
    if (!f) return card(L('So geht’s', 'How it works'), `<ol class="cs-how"><li>${L('Im Spiel über das Item fahren und <b>Strg+C</b> drücken, hier <b>Strg+V</b>.', 'Hover the item in the game and press <b>Ctrl+C</b>, then <b>Ctrl+V</b> here.')}</li><li>${L('Anklicken, was anders sein soll.', 'Click what should be different.')}</li><li>${L('Schritte ablesen, im Spiel ausführen und das Item danach neu einfügen.', 'Follow the steps in the game, then paste the item again.')}</li></ol>`);
    if (C.corrupt && !goalMet()) return card(L('Geht nicht mehr', 'Not possible any more'), `<p class="cr-issue">${L('Das Item ist corrupted und lässt sich nicht mehr verändern.', 'The item is corrupted and can no longer be changed.')}</p>`);
    if (goalMet()) return card(C.edited ? L('Fertig', 'Done') : L('Was soll anders sein?', 'What should be different?'), `<p class="${C.edited ? 'cs-done' : 'muted small'}">${C.edited ? icon('check') + L('Dein Item hat alles, was du wolltest.', 'Your item has everything you wanted.') : L('Klicke links einen Mod an oder füge auf einem freien Platz einen dazu. Dann stehen hier die Schritte und was sie kosten.', 'Click a mod on the left or add one to a free slot. The steps and what they cost then appear here.')}</p>`);
    if (!f.ok) return card(L('So nicht möglich', 'Not possible like this'), f.issues.map((i) => `<div class="cr-issue">${esc(i)}</div>`).join(''));
    if (P?.running || !P) return card(L('Rechne …', 'Calculating …'), `<p class="muted small"><span class="spinner"></span> ${P?.states ? L(`${fmtNum(P.states)} mögliche Zustände`, `${fmtNum(P.states)} possible states`) : L('Einen Moment', 'One moment')}</p>`);
    if (P.error) return card(L('Kein Weg gefunden', 'No way found'), `<p class="cr-issue">${esc(P.error)}</p>`);
    const num = (x, d = 1) => x.toLocaleString(LOCALE(), { maximumFractionDigits: d }), money = (x) => (x > 1e5 ? L('unbezahlbar', 'unaffordable') : '≈ ' + fmtPrice(x));
    const ways = [['mine', P.mine, L('Mit diesem Item', 'With this item')], ['fresh', P.fresh, L('Ab weißer Basis', 'From a white base')]].filter((w) => w[1]);
    const cur = ways.find((w) => w[0] === C.sWay) || ways[0], R = cur[1];
    const img = (n) => { const u = C.prices?.__img?.[n.toLowerCase()]; return u ? `<img src="${esc(u)}" alt="" title="${esc(n)}" loading="lazy">` : ''; };
    const nameOf = (id) => (id === 'restart' ? L('neue Basis nehmen', 'take a new base') : id === 'done' ? L('fertig', 'done') : actById(id)?.name || id);
    const step = (s, n) => {
      if (s.id === 'restart') return `<li class="cs-step"><span class="cs-n">${n + 1}</span><div><b>${L('Mit einer neuen weißen Basis anfangen', 'Start with a new white base')}</b><small>${L('Das ist im Schnitt günstiger, als dieses Item zu retten.', 'On average that is cheaper than saving this item.')}</small></div></li>`;
      const a = actById(s.id), gain = s.gains.map((g) => `${esc(short((P.G[g.j].tiers[(C.targets[P.G[g.j].key] || 1) - 1] || P.G[g.j].tiers[0]).text))} <b>${pct(g.p)}</b>`).join('<br>');
      const miss = s.miss.slice(0, 2).map((m) => `${pct(m.p)}: ${esc(m.id === s.id ? L('nochmal', 'do it again') : m.id === 'restart' && P.lost ? L('Item verloren', 'item is lost') : nameOf(m.id))}`).join(' · ');
      return `<li class="cs-step ${n ? '' : 'now'}"><span class="cs-n">${n + 1}</span><div>${n ? '' : `<em>${L('Jetzt', 'Now')}</em>`}
        <div class="cs-act">${a.cost.map(img).join('')}<b>${esc(a.name)}</b><span class="cs-price">${fmtPrice(planPrice(s.id))}</span></div>${a.note ? `<small>${esc(a.note)}</small>` : ''}
        ${gain ? `<p>${L('Bringt', 'Adds')}: ${gain}</p>` : `<p>${esc(s.what)}</p>`}
        ${s.hit < 0.995 ? `<small>${L('Klappt zu', 'Works')} <b>${pct(s.hit)}</b>${s.tries >= 1.5 ? L(`, im Schnitt ${num(s.tries, s.tries < 10 ? 1 : 0)} Versuche`, `, ${num(s.tries, s.tries < 10 ? 1 : 0)} tries on average`) : ''}${miss ? `. ${L('Sonst', 'Otherwise')} ${miss}` : ''}</small>` : ''}</div></li>`;
    };
    // Einkaufsliste: Verbrauch je Gegenstand
    const buy = new Map();
    for (const u of R.use) if (u.id !== 'restart') for (const n of actById(u.id).cost) buy.set(n, (buy.get(n) || 0) + u.n);
    const list = [...buy].map(([n, c]) => ({ n, c, v: (C.prices?.[n.toLowerCase()] ?? PRICE_GUESS) * c })).filter((x) => x.c >= 0.05).sort((a, b) => b.v - a.v).slice(0, 8);
    return `${ways.length > 1 ? `<div class="cs-ways">${ways.map(([k, r, label]) => `<button class="cs-way ${k === cur[0] ? 'on' : ''}" data-action="cs-way" data-k="${k}"><small>${label}</small><b>${money(r.cost)}</b>${r.cost * 1.05 < Math.max(...ways.map((w) => w[1].cost)) ? `<span class="cr-tag on">${L('günstiger', 'cheaper')}</span>` : ''}</button>`).join('')}</div>` : ''}
      <section class="cr-card"><h3>${ways.length > 1 ? L('Schritte', 'Steps') : `${cur[2]} ${money(R.cost)}`}</h3>
        ${cur[0] === 'mine' && R.steps[0]?.id !== 'restart' ? `<p class="small">${P.lost ? L(`Klappt zu <b>${pct(R.ok)}</b>. Sonst ist das Item verdorben: Von vorn lässt es sich so nicht machen.`, `Works <b>${pct(R.ok)}</b> of the time. Otherwise the item is ruined: it can’t be made like this from scratch.`)
          : R.ok < 0.995 ? L(`Zu <b>${pct(R.ok)}</b> klappt es mit diesem Item. Du gibst dafür im Schnitt ${fmtPrice(R.once)} aus. Klappt es nicht, fängst du mit einer weißen Basis neu an; das ist im Preis oben schon drin.`, `It works with this item <b>${pct(R.ok)}</b> of the time, and you spend ${fmtPrice(R.once)} on it on average. If it fails, you start over with a white base; the price above already includes that.`) : L('Das Item geht dabei nicht verloren.', 'You won’t lose the item doing this.')}</p>` : ''}
        ${cur[0] === 'fresh' && R.bases > 1.05 ? `<p class="small">${L(`Im Schnitt brauchst du ${num(R.bases, R.bases < 10 ? 1 : 0)} Basen.`, `You need ${num(R.bases, R.bases < 10 ? 1 : 0)} bases on average.`)}</p>` : ''}
        ${R.cost > 5000 ? `<p class="cr-issue">${L('Sehr teuer. So ein Item kaufst du besser – oder du nimmst niedrigere Stufen.', 'Very expensive. Better buy such an item – or accept lower tiers.')}</p>` : ''}
        <ol class="cs-steps">${R.steps.map(step).join('')}</ol>
        <p class="muted small">${L('Das ist der wahrscheinlichste Weg. Füge das Item nach jedem Schritt neu ein (Strg+C im Spiel, Strg+V hier), dann stimmt der nächste. Dein Ziel bleibt.', 'This is the most likely path. Paste the item again after every step (Ctrl+C in the game, Ctrl+V here) so the next one fits. Your goal is kept.')}</p>
        <button class="btn btn-primary" data-action="craft-paste">${icon('download')}${L('Item neu einfügen', 'Paste item again')}</button>
      </section>
      <section class="cr-card"><h3>${L('Das brauchst du im Schnitt', 'What you need on average')}</h3>
        <ul class="cs-buy">${list.map((x) => `<li>${img(x.n)}<b>${num(x.c, x.c < 10 ? 1 : 0)}×</b> <span>${esc(x.n)}</span><small>${C.prices?.[x.n.toLowerCase()] == null ? L('kein Preis', 'no price') : fmtPrice(x.v)}</small></li>`).join('')}</ul>
        ${[...P.miss].some((n) => buy.has(n)) ? `<p class="cr-issue">${L(`Ohne Preis bei poe.ninja, geschätzt mit ${fmtPrice(PRICE_GUESS)}`, `No price on poe.ninja, estimated at ${fmtPrice(PRICE_GUESS)}`)}: ${esc([...P.miss].filter((n) => buy.has(n)).join(', '))}</p>` : ''}
        ${useNotes(R.use)}${f.notes.map((i) => `<p class="muted small">${esc(i)}</p>`).join('')}
        <p class="muted small">${L('Chancen aus geschätzten Gewichtungen (poe2db), Preise von poe.ninja.', 'Chances from estimated weights (poe2db), prices from poe.ninja.')}</p></section>`;
  }

  /** Mod auswählen: dazu (gen) oder statt eines anderen (swap = Gruppen-Schlüssel) */
  function pickMod(gen, swap = '') {
    const m = openModal(`${modalHead(swap ? L('Ersetzen durch', 'Replace with') : gen === 1 ? L('Präfix dazu', 'Add prefix') : L('Suffix dazu', 'Add suffix'))}
      <div class="modal-body cs-pick"><label class="search inline-search">${icon('search')}<input id="cs-q" placeholder="${L('Suchen, z. B. life oder cold …', 'Search, e.g. life or cold …')}" autocomplete="off"></label><div class="cs-list"></div></div>`);
    let open = '';
    const others = Object.keys(C.targets).filter((k) => k !== swap).map((k) => C.groups.find((g) => g.key === k)).filter(Boolean);
    const all = C.groups.filter((g) => g.gen === gen && g.key !== swap && !C.targets[g.key] && g.pool !== 'bloodmark' && g.tiers.some((t) => t.lvl <= C.ilvl) && (g.w || sureWay(g, g.tiers.length)) && !others.some((o) => o.gen <= 2 && o.fam.some((f) => f && g.fam.includes(f))));
    const total = C.groups.filter((g) => g.gen === gen).reduce((s, g) => s + g.tiers.filter((t) => t.lvl <= C.ilvl && live(t)).reduce((x, t) => x + t.w, 0), 0);
    const draw = () => {
      const q = $('#cs-q', m).value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const gs = all.filter((g) => { const s = (g.tiers.map((t) => t.text).join(' ') + ' ' + g.tags.join(' ')).toLowerCase(); return q.every((w) => s.includes(w)); });
      $('.cs-list', m).innerHTML = gs.map((g) => {
        const ts = g.tiers.filter((t) => t.lvl <= C.ilvl), w = ts.reduce((s, t) => s + t.w, 0), sure = sureWay(g, g.tiers.length), how = howTo(g);
        return `<div class="cs-pm ${open === g.key ? 'open' : ''}"><button class="cs-main" data-key="${esc(g.key)}"><span class="cs-t">${esc(ts[0].text)}${how ? ` <small>${esc(how)}</small>` : ''}${sure ? ` <small class="good">${sure.e.emo ? L('auch per Liquid Emotion', 'liquid emotion possible') : L('auch per Essenz', 'essence possible')}</small>` : ''}</span>
          <span class="cs-s" title="${L('Anteil an allen Mods dieser Seite', 'Share of all mods on this side')}">${w && live(g) && total ? pct(w / total) : ''}</span>${icon(open === g.key ? 'caretDown' : 'right')}</button>
          ${open === g.key ? `<p class="muted small">${L('Wie gut muss er mindestens sein?', 'How good does it have to be at least?')}</p>${ts.map((t) => `<button class="cs-tr" data-key="${esc(g.key)}" data-tier="${t.tier}"><b>T${t.tier}</b><span>${esc(t.text)}</span>${((x) => (x ? `<small>${L('sicher mit', 'guaranteed with')} ${esc(x.e.name)}${x.p != null ? ` · ${fmtPrice(x.p)}` : ''}</small>` : ''))(sureWay(g, t.tier))}</button>`).join('')}` : ''}</div>`;
      }).join('') || `<p class="muted small">${L('Nichts gefunden', 'Nothing found')}</p>`;
    };
    $('#cs-q', m).addEventListener('input', draw);
    $('.cs-list', m).addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      const g = C.groups.find((x) => x.key === b.dataset.key), ts = g.tiers.filter((t) => t.lvl <= C.ilvl), tier = +b.dataset.tier || (ts.length === 1 ? ts[0].tier : 0);
      if (!tier) { open = open === g.key ? '' : g.key; draw(); return; }
      if (swap) delete C.targets[swap];
      C.targets[g.key] = tier;
      if (RUNES[g.pool] && C.rune !== g.pool) { C.rune = g.pool; toast(L(`${RUNES[g.pool].name} muss im Sockel sein, sonst kommt dieser Mod nicht.`, `${RUNES[g.pool].name} has to be socketed, otherwise this mod can’t appear.`)); }
      C.edited = true; C.sOpen = ''; C.plan = null;
      closeModal(); change();
    });
    draw(); autoFocus($('#cs-q', m));
  }

  /** Item-Text aus dem Spiel übernehmen; erkennt in der einfachen Ansicht auch Klasse und Grundtyp selbst. true = übernommen */
  async function takeText(text) {
    if (!ITEMDB) await loadItems();
    const item = parseItemText(text);
    if (!item) { toast(L('Das sieht nicht nach einem Item-Text aus.', 'That doesn’t look like item text.')); return false; }
    if (item.rarity === 'unique') { toast(L('Uniques lassen sich nicht craften.', 'Uniques can’t be crafted.')); return false; }
    const n = ((item.base || '') + ' ' + (item.name || '')).toLowerCase();
    const base = (ITEMDB?.bases || []).filter((b) => n.includes(b[0].toLowerCase()) && window.CRAFT_PAGE(b)).sort((a, b) => b[0].length - a[0].length)[0];
    if (!base) { toast(L('Diese Item-Art kennt das Crafting nicht (oder der Text ist nicht englisch).', 'Crafting doesn’t know this kind of item (or the text isn’t English).')); return false; }
    const page = window.CRAFT_PAGE(base), same = C.edited && C.base === base[0] && C.page === page && !!C.data, prev = C.mods;
    if (page !== C.page || !C.data) await choosePage(page);
    if (!C.data) return false;
    const r = matchText(text);
    if (!r) return false;
    // dasselbe Item nach einem Schritt? Dann hat es noch mindestens die Hälfte der Mods von vorher (oder eins von beiden ist leer)
    const again = same && prev.filter((i) => r.mods.includes(i)).length * 2 >= Math.min(prev.length, r.mods.length);
    C.cat = findCat(page).id; C.base = base[0]; C.choose = false;
    C.rarity = r.rarity; C.mods = r.mods; C.des = r.des; C.frac = r.frac; C.crafted = r.crafted; C.corrupt = r.corrupt; C.unknown = r.unknown; C.texts = r.texts; C.sOpen = '';
    if (r.ilvl) C.ilvl = r.ilvl;
    if (r.rune) C.rune = r.rune;
    if (!again) goalFromItem();
    C.sWay = 'mine';
    change(); navPush();
    toast(again ? L('Item aktualisiert, dein Ziel bleibt.', 'Item updated, your goal is kept.') : L(`${r.mods.length} Mods erkannt`, `${r.mods.length} mods recognised`));
    return true;
  }

  /* ---------------------------------------------------------- Einbinden */
  function ensureRestored() {
    if (C.restored) return;
    restore(); C.restored = true;
    C.sim = { steps: [], runs: 1000, baseCost: 0, from: 'base', ...(C.sim || {}) };
    if (C.page && !C.cat) C.cat = findCat(C.page)?.id || null;
  }
  // Zurück/Vorwärts: Auswahl-Schritte und Modus kommen in den Verlauf des Bereichs (siehe navPush in app.js)
  const navGet = () => (ensureRestored(), { cat: C.cat, page: C.page, base: C.base, choose: !!C.choose, mode: C.mode, adv: !!C.adv });
  // Startzustand des Bereichs: die Item-Auswahl (Gruppe → Klasse → Grundtyp), aktuelle Wahl markiert
  const navRoot = () => (navGet().base ? { ...navGet(), choose: true } : navGet());
  function navSet(st) {
    ensureRestored();
    C.cat = st.cat; C.base = st.base; C.choose = st.choose; C.mode = st.mode || 'calc'; C.adv = !!st.adv;
    if (st.page && st.page !== C.page) choosePage(st.page);
    else if (!st.page) C.page = null;
    save();
  }

  PAGES.craft = {
    async mount(e) {
      el = e;
      ensureRestored();
      render();
      if (!ITEMDB) loadItems().then(() => { if (view.type === 'craft') render(); });
      if (C.page && !C.data && !C.loading) loadPage(C.page);
      prices().then(() => { if (view.type === 'craft') render(); });
    },
    update: () => render(),
    unmount: () => { el = null; },
    navGet, navSet, navRoot,
  };

  const change = () => { save(); render(); };
  const choosePage = (page) => {
    if (page === C.page && (C.data || C.loading)) return;
    C.mods = []; C.des = null; C.frac = null; C.crafted = null; C.catal = ''; C.corrupt = false; C.targets = {}; C.rarity = 'normal'; C.open.clear(); C.simRes = null; C.sim.steps = []; C.flowId = null; C.plan = null; C.rune = ''; C.quick = null; C.clean = [0, 0, 0]; C.edited = false; C.unknown = []; C.texts = {}; C.sOpen = '';
    return loadPage(page);
  };
  Object.assign(ACTIONS, {
    'craft-retry': () => loadPage(C.page),
    'craft-view': (a) => { C.adv = a.dataset.v === '1'; change(); navPush(); },
    'cs-open': (a) => { C.sOpen = C.sOpen === a.dataset.id ? '' : a.dataset.id; render(); },
    'cs-add': (a) => pickMod(+a.dataset.gen),
    'cs-way': (a) => { C.sWay = a.dataset.k; render(); },
    'cs-reset': () => { goalFromItem(); change(); },
    'cs-white': () => { C.mods = []; C.des = null; C.frac = null; C.crafted = null; C.corrupt = false; C.rarity = 'normal'; C.unknown = []; C.texts = {}; goalFromItem(); change(); },
    'cs-do': (a) => {
      const k = a.dataset.key, g = C.groups.find((x) => x.key === k), on = C.mods.find((i) => T(i).key === k);
      if (!g) return;
      if (a.dataset.op === 'swap') { pickMod(g.gen, k); return; }
      if (a.dataset.op === 'drop') { delete C.targets[k]; C.clean[g.gen] = 1; }
      if (a.dataset.op === 'undo') delete C.targets[k];
      if (a.dataset.op === 'mess') C.clean[g.gen] = 0;
      if (a.dataset.op === 'keep' && on != null) C.targets[k] = T(on).tier;
      if (!C.mods.some((i) => T(i).gen === g.gen && !C.targets[T(i).key])) C.clean[g.gen] = 0;   // nichts mehr da, was weg muss
      C.edited = true; C.sOpen = ''; C.plan = null; change();
    },
    'craft-fsave': () => saveFlow(),
    'craft-flows': () => openFlows(),
    'craft-fimport': () => importFlow(),
    'craft-fshare': () => {
      if (!C.page || !C.sim.steps.length) { toast(L('Erst einen Ablauf bauen.', 'Build a flow first.')); return; }
      shareCode(flowCode(snapshot(flowById(C.flowId)?.name || C.base || L('Ablauf', 'Flow'))));
    },
    'craft-mode': (a) => { C.mode = a.dataset.m; change(); navPush(); },
    'craft-cat': (a) => { C.cat = a.dataset.id; C.choose = true; change(); navPush(); },
    'craft-cls': (a) => { C.choose = true; C.base = null; choosePage(a.dataset.page); save(); navPush(); },
    'craft-base': (a) => {
      C.base = a.dataset.name; C.choose = false;
      const b = (ITEMDB?.bases || []).find((x) => x[0] === C.base);
      if (b && C.ilvl < b[6]) C.ilvl = Math.max(b[6], 82);
      change(); navPush();
    },
    'craft-change': () => { C.choose = true; render(); navPush(); },
    'craft-stpl': (a) => {
      const go = () => { C.sim.steps = simTemplate(a.dataset.k); C.simRes = null; change(); };
      if (!C.sim.steps.length) { go(); return; }
      askConfirm({ title: L('Aktuellen Ablauf ersetzen?', 'Replace the current flow?'), ok: L('Ersetzen', 'Replace'), text: L('Die jetzigen Schritte gehen verloren, gespeicherte Abläufe bleiben.', 'The current steps are lost, saved flows stay.') }, go);
    },
    'craft-sstep': (a) => {
      const i = +a.dataset.i, st = C.sim.steps;
      if (a.dataset.op === 'add') st.push(newStep(st.length ? st[st.length - 1].act : (C.rarity === 'rare' ? 'exa0' : 'tra0')));
      if (a.dataset.op === 'del') st.splice(i, 1);
      if (a.dataset.op === 'copy') st.splice(i + 1, 0, JSON.parse(JSON.stringify(st[i])));
      if (a.dataset.op === 'up' && i > 0) [st[i - 1], st[i]] = [st[i], st[i - 1]];
      C.simRes = null; change();
    },
    'craft-simrun': () => {
      if (C.simRes?.running) { C.simRes.running = false; render(); return; }
      prices().then(simStart);
    },
    'craft-open': (a) => { const k = a.dataset.key; C.open.has(k) ? C.open.delete(k) : C.open.add(k); $('.cr-modlist', el).innerHTML = modSides(); },
    'craft-target': (a) => {
      const n = +a.dataset.tier, k = a.dataset.key;
      if (!n || C.targets[k] === n) delete C.targets[k]; else C.targets[k] = n;
      const g = C.groups.find((x) => x.key === k);
      if (C.targets[k] && RUNES[g?.pool] && C.rune !== g.pool) { C.rune = g.pool; toast(L(`${RUNES[g.pool].name} eingesetzt – nur damit rollt dieser Mod.`, `${RUNES[g.pool].name} socketed – this mod only rolls with it.`)); }
      C.plan = null; change();
    },
    'craft-rune': (a) => { C.rune = a.dataset.r; C.simRes = null; C.plan = null; change(); },
    'craft-addmod': (a) => {
      const t = T(+a.dataset.i);
      if (t.gen > 2) { C.mods = [...C.mods.filter(isEx), t.i]; C.corrupt = true; change(); return; }
      if (C.corrupt) { toast(L('Das Item ist corrupted – nimm erst den Haken weg.', 'The item is corrupted – untick it first.')); return; }
      if (t.pool === 'desecrated' && C.des != null) { toast(L('Nur ein Desecrated-Mod pro Item.', 'Only one desecrated mod per item.')); return; }
      if (t.pool === 'bloodmark' && C.mods.some(isBlood)) { toast(L('Nur ein Bloodmark pro Item.', 'Only one bloodmark per item.')); return; }
      if (clash(C.mods, t)) { toast(L('Ein Mod dieser Gruppe ist schon auf dem Item.', 'A mod of this group is already on the item.')); return; }
      if (C.rarity === 'normal') C.rarity = 'magic';
      const craft = craftedOnly(t.group, t.tier);
      if (craft && C.crafted != null) { toast(L('Nur ein Crafted-Mod pro Item.', 'Only one crafted mod per item.')); return; }
      if (sides(C.mods)[t.gen - 1] >= MAX[C.rarity][t.gen - 1] || craft || GENESIS[t.pool]) C.rarity = 'rare';
      const full = lim(C.mods)[t.gen - 1];
      if (sides(C.mods)[t.gen - 1] >= full) { toast(L(`Diese Seite ist schon voll (${full}).`, `This side is already full (${full}).`)); return; }
      if (craft) { C.crafted = t.i; if (t.extra && C.frac == null) C.frac = t.i; }
      if (t.pool === 'desecrated') { C.rarity = 'rare'; C.des = t.i; }
      C.mods.push(t.i); change();
    },
    'craft-delmod': (a) => {
      const i = +a.dataset.i;
      C.mods = C.mods.filter((x) => x !== i);
      if (C.des === i) C.des = null;
      if (C.frac === i) C.frac = null;
      if (C.crafted === i) C.crafted = null;
      if (T(i).gen > 2) C.corrupt = false;
      change();
    },
    'craft-frac': (a) => { const i = +a.dataset.i; C.frac = C.frac === i ? null : i; change(); },
    'craft-crafted': (a) => {
      const i = +a.dataset.i;
      if (C.crafted === i && craftedOnly(T(i).group, T(i).tier)) { toast(L('Diesen Mod gibt es nur als Crafted-Mod.', 'This mod only exists as a crafted mod.')); return; }
      C.crafted = C.crafted === i ? null : i; change();
    },
    'craft-des': (a) => {
      const i = +a.dataset.i;
      if (C.des != null && C.des !== i && T(C.des).pool === 'desecrated') { toast(L('Das Item hat schon einen Desecrated-Mod.', 'The item already has a desecrated mod.')); return; }
      C.des = C.des === i ? null : i; change();
    },
    'craft-clear': () => { C.mods = []; C.des = null; C.frac = null; C.crafted = null; C.corrupt = false; C.rarity = 'normal'; change(); },
    'craft-cleartargets': () => { C.targets = {}; change(); },
    'craft-rarity': (a) => {
      const r = a.dataset.r, [p, s] = sides(C.mods), max = lim(C.mods, r);
      if (p > max[0] || s > max[1]) { toast(L('Dafür hat das Item zu viele Mods.', 'The item has too many mods for that.')); return; }
      C.rarity = r; if (r !== 'rare') { C.frac = null; C.crafted = null; } change();
    },
    'craft-all': () => { C.all = !C.all; render(); },
    'craft-plan': () => {
      if (C.plan?.running) { C.plan.running = false; C.plan = null; render(); return; }
      prices().then(planStart);
    },
    'craft-paste': () => {
      if (C.adv && !C.data) { toast(L('Erst eine Item-Klasse wählen.', 'Choose an item class first.')); return; }
      const m = openModal(`${modalHead(L('Item-Text einfügen', 'Paste item text'))}
        <div class="modal-body"><p class="muted small">${L('Im Spiel über das Item fahren und Strg+C drücken, dann hier mit Strg+V einfügen. Erkannt werden englische Mod-Texte.', 'Hover the item in game and press Ctrl+C, then paste here with Ctrl+V. English mod texts are recognised.')}</p>
        <label class="field"><textarea id="cr-text" rows="12" spellcheck="false"></textarea></label></div>
        <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button>
        <button class="btn btn-primary" id="cr-ok">${L('Übernehmen', 'Apply')}</button></div>`);
      if (!C.adv) {   // einfache Ansicht: gleich nach dem Einfügen übernehmen
        const go = async () => { if (await takeText($('#cr-text', m).value)) closeModal(); };
        $('#cr-ok', m).onclick = go;
        $('#cr-text', m).addEventListener('paste', () => setTimeout(go));
        autoFocus($('#cr-text', m));
        return;
      }
      $('#cr-ok', m).onclick = () => {
        const r = matchText($('#cr-text', m).value);
        if (!r) { toast(L('Das sieht nicht nach einem Item-Text aus.', 'That doesn’t look like item text.')); return; }
        C.rarity = r.rarity; C.mods = r.mods; C.des = r.des; C.frac = r.frac; C.crafted = r.crafted; C.corrupt = r.corrupt; if (r.ilvl) C.ilvl = r.ilvl; if (r.rune) C.rune = r.rune;
        closeModal(); change();
        toast(r.unknown.length ? L(`${r.mods.length} Mods erkannt, ${r.unknown.length} nicht (andere Item-Klasse oder deutscher Text?)`, `${r.mods.length} mods recognised, ${r.unknown.length} not (other item class or non-English text?)`) : L(`${r.mods.length} Mods erkannt`, `${r.mods.length} mods recognised`));
      };
      autoFocus($('#cr-text', m));
    },
  });

  // Strg+V irgendwo auf der einfachen Seite = Item einfügen
  document.addEventListener('paste', (ev) => {
    if (view.type !== 'craft' || !el || C.adv || $('#modal-root').firstChild || ev.target.closest?.('input, textarea')) return;
    const t = ev.clipboardData?.getData('text/plain');
    if (/^\s*(Item Class|Rarity|Gegenstandsklasse|Seltenheit)\s*:/i.test(t || '')) { ev.preventDefault(); takeText(t); }
  });

  document.addEventListener('change', (ev) => {
    const k = ev.target.dataset?.change;
    if (k === 'cs-tier') { C.targets[ev.target.dataset.key] = +ev.target.value; C.edited = true; C.plan = null; change(); }
    if (k === 'cs-base') { C.basePrice = Math.max(0, +ev.target.value || 0); change(); }
    if (k === 'craft-sim') {
      const st = C.sim.steps[+ev.target.dataset.i], f = ev.target.dataset.f, v = ev.target.value;
      if (!st) return;
      if (f === 'act') st.act = v;
      else if (f === 'ok' || f === 'fail') st[f] = v;
      else if (f === 'n') st.cond.n = Math.max(0, Math.min(6, +v || 0));
      else st.cond[f] = v;
      if (f === 'type' && v === 'has' && !st.cond.key) st.cond.key = Object.keys(C.targets)[0] || '';
      C.simRes = null; change();
    }
    if (k === 'craft-simset') { const f = ev.target.dataset.f; C.sim[f] = f === 'from' ? ev.target.value : Math.max(0, +ev.target.value || 0); change(); }
    if (k === 'craft-corrupt') { C.corrupt = ev.target.checked; if (!C.corrupt) C.mods = C.mods.filter(isEx); change(); }
    if (k === 'craft-catal') { C.catal = ev.target.value; C.simRes = null; C.plan = null; change(); }
    if (k === 'craft-ilvl') { C.ilvl = Math.max(1, Math.min(100, +ev.target.value || 82)); change(); }
  });
})();
