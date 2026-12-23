/* PoE2 Companion – Seite „Stash-Suche“ (Vorbild poe2.re): Mods anklicken → fertiger Text fürs Suchfeld von Truhe und Händler.
   Regeln des Suchfelds: höchstens 250 Zeichen; jeder Text in "…" muss passen, darin a|b = eins davon, !a|b = keins davon;
   Groß/klein egal, reguläre Ausdrücke gehen (\d, [2-9], .*, ^, $), gesucht wird zeilenweise in der ausführlichen Beschreibung
   (wie Strg+Alt+C). Dort steht hinter einem gewürfelten Wert sein Bereich: „17(15-19)% …“.
   Für jeden Mod sucht wish() das kürzeste Textstück, das auf dieser Item-Art in keiner anderen Zeile vorkommt.
   Mods: Waystones/Tablets/Relikte aus GET /api/search, Ausrüstung aus den Crafting-Daten (GET /api/craft?page=).
   Nur für die englische Spielversion (die Mod-Texte sind englisch). Gespeicherte Suchen: D.searches. */
(() => {
  const LIMIT = 250, STORE = 'poe2c-stash';
  const TABS = [
    { id: 'waystone', de: 'Waystones', en: 'Waystones' }, { id: 'tablet', de: 'Tablets', en: 'Tablets' }, { id: 'relic', de: 'Relikte', en: 'Relics' },
    { id: 'item', de: 'Items', en: 'Items' }, { id: 'vendor', de: 'Händler', en: 'Vendor' },
  ];
  /* Item-Klassen: [Name im Spiel („Item Class: …“), deutsch, Crafting-Seiten]. Juwelen: Diamond kann alles, trotzdem alle vier (eigene Mods) */
  const ATTR = ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'], byAttr = (p, more = []) => [...ATTR, ...more].map((a) => `${p}_${a}`);
  const CLASSES = [
    ['Body Armours', 'Körperrüstungen', byAttr('Body_Armours', ['str_dex_int'])], ['Helmets', 'Helme', byAttr('Helmets')], ['Gloves', 'Handschuhe', byAttr('Gloves')], ['Boots', 'Stiefel', byAttr('Boots')],
    ['Tower Shields', 'Turmschilde', ['Tower_Shields']], ['Targes', 'Tartschen', ['Targes']], ['Crest Shields', 'Wappenschilde', ['Crest_Shields']], ['Bucklers', 'Buckler', ['Bucklers']], ['Foci', 'Fokusse', ['Foci']], ['Quivers', 'Köcher', ['Quivers']],
    ['Claws', 'Klauen', ['Claws']], ['Daggers', 'Dolche', ['Daggers']], ['Wands', 'Zauberstäbe', ['Wands']], ['One Hand Swords', 'Einhandschwerter', ['One_Hand_Swords']], ['One Hand Axes', 'Einhandäxte', ['One_Hand_Axes']], ['One Hand Maces', 'Einhandkeulen', ['One_Hand_Maces']],
    ['Sceptres', 'Zepter', ['Sceptres']], ['Spears', 'Speere', ['Spears']], ['Flails', 'Flegel', ['Flails']],
    ['Bows', 'Bögen', ['Bows']], ['Crossbows', 'Armbrüste', ['Crossbows']], ['Staves', 'Stäbe', ['Staves']], ['Quarterstaves', 'Kampfstäbe', ['Quarterstaves']], ['Two Hand Swords', 'Zweihandschwerter', ['Two_Hand_Swords']], ['Two Hand Axes', 'Zweihandäxte', ['Two_Hand_Axes']],
    ['Two Hand Maces', 'Zweihandkeulen', ['Two_Hand_Maces']], ['Traps', 'Fallen', ['Traps']], ['Talismans', 'Talismane', ['Talismans']],
    ['Amulets', 'Amulette', ['Amulets']], ['Rings', 'Ringe', ['Rings']], ['Belts', 'Gürtel', ['Belts']],
    ['Jewels', 'Juwelen', ['Ruby', 'Emerald', 'Sapphire', 'Diamond']], ['Time-Lost Jewels', 'Time-Lost-Juwelen', ['Time-Lost_Ruby', 'Time-Lost_Emerald', 'Time-Lost_Sapphire', 'Time-Lost_Diamond']],
    ['Life Flasks', 'Lebensfläschchen', ['Life_Flasks']], ['Mana Flasks', 'Manafläschchen', ['Mana_Flasks']], ['Charms', 'Charms', ['Charms']],
  ];
  const clsGroups = () => [[L('Rüstung', 'Armour'), 0, 4], [L('Nebenhand', 'Offhand'), 4, 10], [L('Einhandwaffen', 'One-handed weapons'), 10, 19], [L('Zweihandwaffen', 'Two-handed weapons'), 19, 28], [L('Schmuck', 'Jewellery'), 28, 31], [L('Sonstiges', 'Other'), 31, CLASSES.length]];
  const clsName = (c) => L(c[1], c[0]);
  /* Tablet-Arten: [Name, Tag in den Spieldaten]; „default“ rollt auf allen */
  const TABLETS = [['Breach', 'tower_augment_breach'], ['Expedition', 'tower_augment_expedition'], ['Delirium', 'tower_augment_delirium'], ['Ritual', 'tower_augment_ritual'], ['Irradiated', 'tower_augment_generic'],
    ['Overseer', 'tower_augment_map_boss'], ['Abyss', 'tower_augment_abyss'], ['Temple', 'tower_augment_incursion']];
  /* Werte oben auf dem Waystone: [id, Name, Anfang der Zeile fürs Suchfeld (das „+“ davor zählt mit)] */
  const HEAD = [['rar', 'Item Rarity', 'm rarity: .'], ['pack', 'Pack Size', 'k size: .'], ['mrar', 'Monster Rarity', 'r rarity: .'], ['eff', 'Monster Effectiveness', 'effectiveness: .'], ['drop', 'Waystone Drop Chance', 'drop chance: .']];
  /* Händler: grobe Werte, die auf vielen Item-Arten stehen: [id, Gruppe, deutsch, englisch, Suchtext, höchster Wert (0 = ohne „mind.“)] */
  const VENDOR = [
    ['move', 0, 'Lauftempo', 'Movement speed', 'increased movement speed', 35], ['life', 0, 'Maximales Leben', 'Maximum life', 'to maximum life', 250], ['mana', 0, 'Maximales Mana', 'Maximum mana', 'to maximum mana', 250],
    ['es', 0, 'Energieschild', 'Energy shield', '(to|increased) .*energy shield$', 0], ['spirit', 0, 'Spirit', 'Spirit', 'to spirit', 100], ['rarity', 0, 'Item-Seltenheit', 'Item rarity', 'rarity of items found', 60],
    ['fire', 1, 'Feuer-Resistenz', 'Fire resistance', 'to .*fire.*resistance', 50], ['cold', 1, 'Kälte-Resistenz', 'Cold resistance', 'to .*cold.*resistance', 50], ['light', 1, 'Blitz-Resistenz', 'Lightning resistance', 'to .*lightning.*resistance', 50],
    ['chaos', 1, 'Chaos-Resistenz', 'Chaos resistance', 'to .*chaos.*resistance', 50], ['allres', 1, 'Alle Elementar-Resistenzen', 'All elemental resistances', 'to all elemental res', 30], ['anyres', 1, 'Irgendeine Resistenz', 'Any resistance', 'to .*resistance', 50],
    ['str', 1, 'Stärke', 'Strength', 'to .*strength', 50], ['dex', 1, 'Geschick', 'Dexterity', 'to .*dexterity', 50], ['int', 1, 'Intelligenz', 'Intelligence', 'to .*intelligence', 50], ['attr', 1, 'Alle Attribute', 'All attributes', 'to all attributes', 30],
    ['physp', 2, 'Physischer Schaden in %', '% physical damage', 'increased physical damage', 200], ['phys', 2, 'Zusätzlicher physischer Schaden', 'Added physical damage', 'adds .*physical damage', 0], ['ele', 2, 'Zusätzlicher Elementarschaden', 'Added elemental damage', 'adds .*(fire|cold|lightning)', 0],
    ['afire', 2, 'Zusätzlicher Feuerschaden', 'Added fire damage', 'adds .*fire damage', 0], ['acold', 2, 'Zusätzlicher Kälteschaden', 'Added cold damage', 'adds .*cold damage', 0], ['alight', 2, 'Zusätzlicher Blitzschaden', 'Added lightning damage', 'adds .*lightning damage', 0],
    ['spell', 2, 'Zauberschaden', 'Spell damage', 'increased spell damage', 200], ['as', 2, 'Angriffstempo', 'Attack speed', 'increased attack speed', 40], ['cs', 2, 'Zaubertempo', 'Cast speed', 'increased cast speed', 60],
    ['crit', 2, 'Kritische Trefferchance', 'Critical hit chance', '(to|increased) critical hit', 0], ['critd', 2, 'Kritischer Schadensbonus', 'Critical damage bonus', 'critical damage bonus', 60],
    ['sk', 3, 'Irgendwelche Skills', 'Any skills', 'to level of all', 10], ...[['spell', 'Zauber', 'Spell'], ['melee', 'Nahkampf', 'Melee'], ['projectile', 'Projektile', 'Projectile'], ['minion', 'Diener', 'Minion'], ['trap', 'Fallen', 'Trap'], ['fire', 'Feuer', 'Fire'], ['cold', 'Kälte', 'Cold'],
      ['lightning', 'Blitz', 'Lightning'], ['chaos', 'Chaos', 'Chaos'], ['physical', 'Physisch', 'Physical']].map(([k, de, en]) => ['sk-' + k, 3, de, en, `level of all ${k}`, 10]),
  ];
  const vendorGroups = () => [L('Allgemein', 'General'), L('Resistenzen und Attribute', 'Resistances and attributes'), L('Schaden', 'Damage'), L('+ Level auf Skills', '+ Level of skills')];

  /* ================================================================ Suchtexte (reine Funktionen, zum Testen unter window.STASHTEXT) */
  const NUM = /\(-?\d+(?:\.\d+)?[-–]-?\d+(?:\.\d+)?\)|\d+(?:\.\d+)?/g;
  const hash = (s) => s.replace(NUM, '#');
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const cls = (a, b) => (a === b ? `${a}` : a === 0 && b === 9 ? '\\d' : `[${a}-${b}]`);
  /** Zahl ≥ n; davor darf nichts stehen, was die Zahl kürzen würde (Aufrufer hängt den Anfang der Zeile oder „.*“ davor) */
  function atLeast(n) {
    const d = String(Math.max(1, Math.floor(n))).split('').map(Number), out = [];
    let i = d.length - 1;
    while (i > 0 && d[i] === 0) i--;   // 120 → ab der 2: [2-9]\d
    out.push(d.slice(0, i).join('') + cls(d[i], 9) + '\\d'.repeat(d.length - 1 - i));
    for (i--; i >= 0; i--) if (d[i] < 9) out.push(d.slice(0, i).join('') + cls(d[i] + 1, 9) + '\\d'.repeat(d.length - 1 - i));
    out.push(d.length === 1 ? '\\d\\d+' : `\\d{${d.length + 1},}`);
    return `(${out.join('|')})`;
  }
  /** Zahl von a bis b (0–99); davor und danach muss etwas anderes als eine Ziffer stehen */
  function between(a, b) {
    const out = [];
    if (a <= 9) out.push(cls(a, Math.min(b, 9)));
    let lo = Math.max(a, 10);
    if (lo <= b && lo % 10) { const e = Math.min(b, lo - lo % 10 + 9); out.push(Math.floor(lo / 10) + cls(lo % 10, e % 10)); lo = e + 1; }
    if (lo <= b) {
      const t = Math.floor(lo / 10), full = b % 10 === 9 ? Math.floor(b / 10) : Math.floor(b / 10) - 1;
      if (t <= full) out.push(cls(t, full) + '\\d');
      if (b % 10 !== 9) out.push(Math.floor(b / 10) + cls(0, b % 10));
    }
    return out.length > 1 ? `(${out.join('|')})` : out[0];
  }

  /* Was sonst noch auf Items steht: darin darf kein Suchstück vorkommen (Namen der Mods und Grundtypen kommen je Item-Art dazu) */
  const AROUND = ['Prefix Modifier', 'Suffix Modifier', 'Implicit Modifier', 'Unique Modifier', 'Desecrated Prefix Modifier', 'Desecrated Suffix Modifier', 'Fractured Prefix Modifier', 'Fractured Suffix Modifier', 'Crafted Prefix Modifier', 'Crafted Suffix Modifier', 'Corruption Enhancement',
    'Item Class:', 'Rarity: Normal', 'Rarity: Magic', 'Rarity: Rare', 'Rarity: Unique', 'Item Level:', 'Corrupted', 'Mirrored', 'Unidentified', 'Sanctified', 'Fractured Item', 'augmented', 'implicit', 'fractured', 'desecrated', 'crafted', 'Unscalable Value',
    'Quality:', 'Sockets:', 'Grants Skill: Level', 'Requires: Level', 'Requirements:', 'Armour:', 'Evasion Rating:', 'Energy Shield:', 'Runic Ward:', 'Block chance:', 'Physical Damage:', 'Elemental Damage:', 'Fire Damage:', 'Cold Damage:', 'Lightning Damage:', 'Chaos Damage:', 'Critical Hit Chance:', 'Attacks per Second:', 'Reload Time:', 'Weapon Range:', 'Spirit:', 'Charm Slots:', 'Limited to:', 'Radius:', 'Note: ~price', 'Note: ~b/o exalted divine chaos'];
  const EXTRA = {
    waystone: ['Waystone Tier:', 'Revives Available:', 'Item Rarity:', 'Pack Size:', 'Monster Rarity:', 'Monster Effectiveness:', 'Waystone Drop Chance:', 'Can be used in a Map Device, allowing you to enter a Map. Waystones can only be used once.', 'Players in Area are Delirious', 'Superior Waystone (Tier 15)', 'Waystones'],
    tablet: ['uses remaining', 'Can be used in a personal Map Device to add modifiers to a Map.', 'Place into an allocated Tablet Socket', 'Adds Ritual Altars to a Map', 'Adds Vaal Beacons to a Map', 'Adds Irradiated to a Map', 'Adds a Mirror of Delirium to a Map', 'Adds an Expedition to a Map', 'Adds Abysses to a Map', 'Adds a Hiveborn Breach to a Map', 'Empowers the Map Boss of a Map', ...TABLETS.map(([n]) => `${n} Tablet`)],
    relic: ['This item can be placed on the Relic Altar at the start of a Trial of the Sekhemas', 'Relics', ...['Urn', 'Amphora', 'Vase', 'Seal', 'Coffer', 'Tapestry', 'Incense'].map((n) => `${n} Relic`)],
    item: ['Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.', 'Place into an allocated Jewel Socket on the Passive Skill Tree', 'Right click to drink. Can only hold charges while in belt. Refill at Wells or by killing monsters.', 'Used automatically when condition is met. Can only hold charges while in belt. Refill at Wells or by killing monsters.', 'Can only be equipped if you are wielding a Bow.', 'Recovers Life over Seconds', 'Recovers Mana over Seconds', 'Consumes of Charges on use', 'Currently has Charges', 'Lasts Seconds'],
  };
  /** Zeilen, die jeder Waystone-Mod als Belohnung mitbringt; das Spiel zählt sie oben zusammen */
  const PAID = /^(?:#% (?:more|increased) (?:Waystones found|Pack size|Rarity of Items found in this|Magic and Rare Monsters)|Monsters have #% more Effectiveness|Rare Monsters have #% more chance of Monster Modifiers|#% increased number of Rare)/i;

  /** Kürzeste Stücke aus Buchstaben zuerst; mitten im Wort anfangen kostet etwas, damit der Text lesbar bleibt */
  function pieces(line) {
    const out = [], low = line.toLowerCase();
    low.split('#').forEach((frag, f, all) => {
      for (const m of frag.matchAll(/[a-z][a-z ,'-]*[a-z]/g)) {
        const run = m[0], end = f === all.length - 1 && m.index + run.length === frag.length;
        for (let a = 0; a < run.length; a++) {
          if (!/[a-z]/.test(run[a])) continue;
          for (let b = a + 6; b <= Math.min(run.length, a + 48); b++) {
            if (!/[a-z]/.test(run[b - 1])) continue;
            const cost = b - a + (a && /[a-z]/.test(run[a - 1]) ? 1.5 : 0) + (b < run.length && /[a-z]/.test(run[b]) ? .5 : 0) + (run.slice(a, b).includes(' ') ? 0 : 1);
            out.push({ s: run.slice(a, b), f, cost });
            if (!f && !m.index && !a) out.push({ s: '^' + run.slice(0, b), f, cost: cost + 2 });   // nur am Zeilenanfang („Monsters take …“, nicht „Rare Monsters take …“)
            if (end && b === run.length) out.push({ s: run.slice(a, b) + '$', f, cost: cost + 3 });   // nur am Zeilenende (Notlösung)
          }
        }
      }
    });
    return out.sort((x, y) => x.cost - y.cost);
  }

  /** rows: [{side: 1|2|0, text, name, tags?}] → Wünsche [{id, side, text, find, also, lo, hi, num}]; perLine: jede Zeile eines Mods einzeln */
  function wishes(rows, extra = [], perLine = false) {
    const map = new Map(), paid = [];
    for (const r of rows) {
      const all = r.text.split('\n');
      if (!perLine) paid.push(...all.filter((l) => PAID.test(hash(l))));
      for (const lines of perLine ? all.map((l) => [l]) : [all.filter((l) => !PAID.test(hash(l)))]) {
        if (!lines.length) continue;
        const text = lines.map(hash).join('\n'), key = text.toLowerCase().replace(/\b(\w{4,})s\b/g, '$1');   // „additional Shrine(s)“ ist ein Wunsch
        let w = map.get(key);
        if (!w) map.set(key, w = { id: key, sides: new Set(), tags: new Set(), ways: [], lo: [], hi: [], dec: [] });
        w.sides.add(r.side); (r.tags || []).forEach((t) => w.tags.add(t));
        if (!w.ways.includes(text)) w.ways.push(text);
        let i = 0;
        for (const m of lines.join('\n').matchAll(NUM)) {
          const n = (m[0].match(/\d+(?:\.\d+)?/g) || []).map(Number);
          w.lo[i] = Math.min(w.lo[i] ?? Infinity, ...n); w.hi[i] = Math.max(w.hi[i] ?? 0, ...n); w.dec[i] ||= n.some((x) => !Number.isInteger(x)); i++;
        }
      }
    }
    const list = [...map.values()];
    // Alles in je einem langen Text mit \n an jeder Zeile: ^x wird zu „\nx“, x$ zu „x\n“ → ein indexOf statt tausender Vergleiche
    const around = '\n' + [...new Set([...AROUND, ...extra, ...paid, ...rows.map((r) => r.name)].filter(Boolean).map((s) => s.toLowerCase()))].join('\n') + '\n';
    const starts = []; let all = '\n';
    for (const w of list) { starts.push(all.length - 1); all += w.ways.join('\n').toLowerCase() + '\n'; }
    starts.push(all.length - 1);
    const owner = (pos) => { let a = 0, b = list.length; while (b - a > 1) { const m = (a + b) >> 1; if (starts[m] <= pos) a = m; else b = m; } return a; };
    const raw = (s) => s.replace('^', '\n').replace('$', '\n');
    /* Kein Stück ist eindeutig („… increased Critical Damage Bonus“ gibt es auch mit „Minions have“ davor): zusätzlich festlegen, wie die
       Zeile anfängt bzw. was direkt vor der Zahl steht. any = ohne Mindestwert, pre = Anfang, auf den der Mindestwert folgt */
    const lines = list.flatMap((w, i) => w.ways.flatMap((t) => t.toLowerCase().split('\n').map((l) => [i, l])));
    function withHead(w, at) {
      let res = null;
      if (w.ways.length > 1) return null;
      w.ways[0].split('\n').forEach((line, li) => {
        const low = line.toLowerCase(), first = low.split('#')[0], words = first.trim().split(' '), heads = [];
        const m = low.match(/^([+-]?)#/);
        if (m) heads.push({ any: `^${m[1] === '+' ? '\\+' : m[1] || '\\d'}`, pre: `^${m[1] === '+' ? '\\+' : m[1]}`, test: (l) => l.startsWith(m[0]) });
        else if (first && first !== low) {
          const tail = first.slice(-6).replace(/^\S* /, (x) => (x.length > 5 ? x : '')).trimStart();
          heads.push({ any: '^' + words[0], pre: low.startsWith(words[0] + ' #') ? `^${words[0]} ` : `^${words[0]}.*`, test: (l) => l.startsWith(words[0]) });
          heads.push({ any: tail + '\\d', pre: tail, test: (l) => l.includes(tail + '#') });
        }
        for (const h of heads) {
          const rival = lines.filter(([i, l]) => i !== at && h.test(l));
          for (const p of pieces(line)) {
            if (p.s[0] === '^' || (!p.f && !m) || (res && p.cost + h.any.length >= res.cost)) continue;
            const end = p.s.endsWith('$'), t = end ? p.s.slice(0, -1) : p.s;
            if (rival.some(([, l]) => (end ? l.endsWith(t) : l.includes(t)))) continue;
            res = { ...p, s: `${h.any}.*${p.s}`, piece: p.s, head: h.pre, cost: p.cost + h.any.length, li, also: [] };
          }
        }
      });
      return res;
    }
    return list.map((w, at) => {
      let best = null;
      w.ways[0].split('\n').forEach((line, li) => {
        if (best && !best.also.length) return;
        for (const p of pieces(line)) {
          if (best && !best.also.length) break;
          const s = raw(p.s), also = [];
          for (let pos = all.indexOf(s); pos >= 0;) {   // in welchen anderen Mods kommt das Stück vor?
            const o = owner(pos);
            if (o !== at) { also.push(o); if (best && also.length >= best.also.length) break; }
            pos = all.indexOf(s, Math.max(pos + 1, starts[o + 1]));
          }
          if (best && also.length >= best.also.length) continue;
          if (around.includes(s) || !w.ways.every((t) => `\n${t.toLowerCase()}\n`.includes(s))) continue;
          best = { ...p, li, also };
        }
      });
      if (best?.also.length) best = withHead(w, at) || best;
      const out = { id: w.id, side: w.sides.has(1) && w.sides.has(2) ? 3 : [1, 2].find((s) => w.sides.has(s)) || 0, tags: w.tags, find: best?.s || '', also: (best?.also || []).map((i) => list[i].ways[0].replace(/\n/g, ' / ')) };
      // Anzeige mit den Wertebereichen über alle Stufen
      let i = 0;
      out.text = w.ways[0].replace(/#/g, () => { const a = w.lo[i], b = w.hi[i]; i++; return a === b ? a : `(${a}–${b})`; });
      if (best) {
        const lines = w.ways[0].split('\n'), line = lines[best.li], n0 = lines.slice(0, best.li).join('').split('#').length - 1, frags = line.split('#');
        const dec = w.dec[n0], lo = Math.ceil(w.lo[n0]), hi = Math.floor(w.hi[n0]), many = frags.length > 2 || dec;
        if (hi > lo && lo > 0 && (best.head != null || best.f > 0 || !many)) {
          // mehrere Zahlen in der Zeile oder Kommazahlen: die erste über die Zeichen davor festnageln („adds 12(10-15) to 25(20-28)“, „29.1(…“)
          const pre = best.head ?? (many ? (frags[0] ? reEsc(frags[0].slice(-3).toLowerCase()) : '^') : '');
          out.num = { lo, hi, after: best.head != null || best.f > 0, pre, piece: best.piece, dec: dec && pre !== '' };
          if (dec && !pre) out.num = null;
        }
      }
      return out;
    });
  }
  /** Suchstück eines Wunsches, wahlweise mit Mindestwert */
  function term(w, min, round) {
    if (!min || !w.num) return w.find;
    const n = round && min >= 10 ? Math.floor(min / 10) * 10 : min, num = `${w.num.pre}${atLeast(n)}[${w.num.dec ? '.' : ''}(% ]`;
    return w.num.after ? `${num}.*${w.num.piece || w.find}` : `${w.find}.*${num}`;
  }

  const RAR = { r: 'rare', m: 'magic', n: 'normal' };
  /** Zustand einer Seite → Text fürs Suchfeld */
  function build(tab, s, list, c) {
    const out = [], get = (id) => list.find((w) => w.id === id && w.find);
    const rar = Object.keys(RAR).filter((k) => s.rar?.includes(k)).map((k) => RAR[k]);
    if (rar.length === 1) out.push(`y: ${rar[0]}`); else if (rar.length === 2) out.push(`y: (${rar.join('|')})`);
    if (tab === 'item' && c && s.only !== false) out.push(c[0].startsWith('Time-Lost') ? 'time-lost' : `s: ${c[0].toLowerCase()}`);
    if (tab === 'vendor' && s.cls?.length) { const l = s.cls.map((x) => x.toLowerCase()); out.push(l.length > 1 ? `s: (${l.join('|')})` : `s: ${l[0]}`); }
    if (tab === 'tablet' && s.type?.length) { const l = s.type.map((x) => x.toLowerCase()); out.push(l.length > 1 ? `(${l.join('|')}) tablet` : `${l[0]} tablet`); }
    const range = (a, b, lo, hi, f) => { const x = Math.max(lo, a || lo), y = Math.min(hi, b || hi); if ((a > lo || (b && b < hi)) && x <= y) out.push(f(between(x, y))); };
    if (tab === 'waystone') {
      range(s.t1, s.t2, 1, 16, (r) => `tier ${r}\\)`);
      if (s.rev === 'six') out.push('available: 0'); else if (s.rev > 0) out.push(`available: [${s.rev}-9]`);
      for (const [id, , pre] of HEAD) if (s.head?.[id] > 0) out.push(pre + atLeast(s.round && s.head[id] >= 10 ? Math.floor(s.head[id] / 10) * 10 : s.head[id]));
      if (s.delir) out.push('delirious');
    }
    if (tab === 'tablet' && s.uses > 1) out.push(`${between(Math.min(s.uses, 99), 99)} uses`);
    if (tab === 'item' || tab === 'vendor') {
      range(s.il1, s.il2, 1, 99, (r) => `item level: ${r}$`);
      range(s.cl1, s.cl2, 1, 99, (r) => `s: level ${r}\\b`);
    }
    if (tab === 'vendor') { if (s.qual) out.push('quality: '); if (s.sock) out.push(s.sock > 1 ? 'sockets: s s' : 'sockets: s'); }
    const terms = (o) => Object.entries(o || {}).flatMap(([id, v]) => { const w = get(id); return w ? [term(w, v, s.round)] : []; });
    const want = [...new Set(terms(s.want))], not = [...new Set(terms(s.not))];
    if (want.length) out.push(...(s.all ? want : [want.join('|')]));
    if (s.corr === 1) out.push('corrupted$'); else if (s.corr === 0) not.push('corrupted$');   // $: nicht „Corrupted Blood“
    if (not.length) out.push('!' + not.join('|'));
    return [...out.map((x) => `"${x}"`), (s.custom || '').trim()].filter(Boolean).join(' ');
  }
  window.STASHTEXT = { atLeast, between, wishes, term, build, hash, CLASSES, HEAD, VENDOR, EXTRA };

  /* ================================================================ Zustand */
  const S = { tab: 'waystone', cls: 'Rings', st: {}, auto: false, id: null };
  let el = null, wrap = null, raw = null, lists = {}, loading = null, error = '', q = '';
  let restored = false;
  function restore() { if (restored) return; restored = true; try { Object.assign(S, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* egal */ } if (!TABS.some((t) => t.id === S.tab)) S.tab = 'waystone'; if (!curCls()) S.cls = 'Rings'; }
  const store = () => localStorage.setItem(STORE, JSON.stringify(S));
  const curCls = () => CLASSES.find((c) => c[0] === S.cls);
  const listKey = () => (S.tab === 'item' ? 'item:' + S.cls : S.tab);
  const st = () => (S.st[listKey()] ||= {});
  const list = () => lists[listKey()] || [];
  const text = () => build(S.tab, st(), list(), curCls());

  const vendorList = () => VENDOR.map(([id, g, de, en, find, hi]) => ({ id, group: g, text: L(de, en), find, also: [], num: hi ? { lo: 1, hi, after: true, pre: '' } : null, tags: new Set() }));
  async function load() {
    const key = listKey(), [tab, c] = [S.tab, curCls()];
    if (lists[key] || loading === key) return;
    if (tab === 'vendor') { lists.vendor = vendorList(); return; }
    loading = key; error = '';
    try {
      const get = async (u) => { const r = await fetch(u), j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j; };
      if (tab === 'item') {
        const rows = [], seen = new Set();
        if (!ITEMDB) await loadItems();   // Namen der Grundtypen: darin darf kein Suchstück vorkommen
        for (const p of await Promise.all(c[2].map((p) => get(`api/craft?page=${encodeURIComponent(p)}`)))) {
          for (const m of p.mods) {
            const k = `${m[0]}|${m[4]}|${m[7] || ''}`;
            if (seen.has(k)) continue;
            seen.add(k);
            rows.push({ side: m[7] || m[0] > 2 ? 0 : m[0], text: m[4].replace(/ \/ /g, '\n'), name: m[5] });
            for (const t of m[6] || []) if (!seen.has('t' + t)) { seen.add('t' + t); rows.tags = [...(rows.tags || []), t]; }
          }
        }
        lists[key] = wishes(rows, [...EXTRA.item, ...(rows.tags || []), c[0], ...(ITEMDB?.bases || []).map((b) => b[0])], true);
      } else {
        raw ||= await get('api/search');
        lists[tab] = wishes(raw[tab].map(([side, t, name, tags]) => ({ side, text: t, name, tags })), EXTRA[tab]);
      }
      lists[key].sort((a, b) => a.text.replace(/^[^a-z]*/i, '').localeCompare(b.text.replace(/^[^a-z]*/i, '')));
    } catch (err) { error = err.message; }
    if (loading === key) loading = null;
    if (wrap && listKey() === key) draw();
  }

  /* ================================================================ Oberfläche */
  const seg = (name, val, opts) => `<div class="seg" role="group">${opts.map(([v, t]) => `<button class="${v === val ? 'on' : ''}" data-action="stash-set" data-k="${name}" data-v="${v}">${t}</button>`).join('')}</div>`;
  const chip = (k, v, label, on) => `<button class="chip ${on ? 'on' : ''}" aria-pressed="${on}" data-action="stash-chip" data-k="${k}" data-v="${esc(v)}">${label}</button>`;
  const numIn = (k, label, val, max) => `<label class="st-num"><span>${label}</span><input type="number" inputmode="numeric" min="0" max="${max}" data-n="${k}" value="${val || ''}" placeholder="${L('egal', 'any')}"></label>`;
  const rarity = (s) => `<div class="st-opt"><span>${L('Seltenheit', 'Rarity')}</span><div class="st-chips">${[['r', 'Rare'], ['m', 'Magic'], ['n', 'Normal']].map(([k, t]) => chip('rar', k, t, !!s.rar?.includes(k))).join('')}</div></div>`;
  const corrupt = (s) => `<div class="st-opt"><span>Corrupted</span>${seg('corr', s.corr ?? 'x', [['x', L('Egal', 'Any')], [1, L('Nur', 'Only')], [0, L('Ohne', 'Without')]])}</div>`;

  function options(s) {
    const box = (title, body) => `<section class="st-box"><h3>${title}</h3>${body}</section>`;
    if (S.tab === 'waystone') {
      return box(L('Waystone', 'Waystone'), `<div class="st-nums">${numIn('t1', L('Tier von', 'Tier from'), s.t1, 16)}${numIn('t2', L('Tier bis', 'Tier to'), s.t2, 16)}</div>
          ${rarity(s)}${corrupt(s)}
          <div class="st-opt"><span>${L('Wiederbelebungen', 'Revives')}</span>${seg('rev', s.rev ?? 0, [[0, L('Egal', 'Any')], [1, '1+'], [2, '2+'], ['six', L('0 (6 Mods)', '0 (6 mods)')]])}</div>
          <div class="st-chips">${chip('delir', '1', L('Nur mit Delirium', 'Delirious only'), !!s.delir)}</div>`)
        + box(L('Mindestens … %', 'At least … %'), `<div class="st-nums">${HEAD.map(([id, n]) => numIn('head.' + id, n, s.head?.[id], 999)).join('')}</div>`);
    }
    if (S.tab === 'tablet') return box(L('Tablet-Art', 'Tablet type'), `<div class="st-chips">${TABLETS.map(([n]) => chip('type', n, n, !!s.type?.includes(n))).join('')}</div>`) + box(L('Eigenschaften', 'Properties'), `${rarity(s)}<div class="st-nums">${numIn('uses', L('Mind. Benutzungen übrig', 'Min. uses remaining'), s.uses, 99)}</div>`);
    if (S.tab === 'relic') return '';
    const levels = `<div class="st-nums two">${numIn('il1', L('Item-Level von', 'Item level from'), s.il1, 99)}${numIn('il2', L('bis', 'to'), s.il2, 99)}${numIn('cl1', L('Nötiges Level von', 'Required level from'), s.cl1, 99)}${numIn('cl2', L('bis', 'to'), s.cl2, 99)}</div>`;
    if (S.tab === 'item') {
      return box(L('Item-Art', 'Item type'), `<select class="select" data-n="cls" aria-label="${L('Item-Art', 'Item type')}">${clsGroups().map(([g, a, b]) => `<optgroup label="${g}">${CLASSES.slice(a, b).map((c) => `<option value="${c[0]}" ${c[0] === S.cls ? 'selected' : ''}>${esc(clsName(c))}</option>`).join('')}</optgroup>`).join('')}</select>
          <div class="st-chips">${chip('only', '1', L(`Nur ${clsName(curCls())} suchen`, `Only search ${clsName(curCls())}`), s.only !== false)}</div>`)
        + box(L('Eigenschaften', 'Properties'), `${rarity(s)}${corrupt(s)}${levels}`);
    }
    return box(L('Item-Arten', 'Item types'), clsGroups().map(([g, a, b]) => `<div class="st-sub">${g}</div><div class="st-chips">${CLASSES.slice(a, b).filter((c) => !/Time-Lost/.test(c[0])).map((c) => chip('cls', c[0], esc(clsName(c)), !!s.cls?.includes(c[0]))).join('')}</div>`).join(''))
      + box(L('Eigenschaften', 'Properties'), `${rarity(s)}<div class="st-opt"><span>${L('Sockel', 'Sockets')}</span>${seg('sock', s.sock ?? 0, [[0, L('Egal', 'Any')], [1, '1+'], [2, '2+']])}</div><div class="st-chips">${chip('qual', '1', L('Hat Qualität', 'Has quality'), !!s.qual)}</div>${levels}`);
  }

  function row(w, s) {
    const want = w.id in (s.want || {}), not = w.id in (s.not || {}), v = (s.want || {})[w.id] || (s.not || {})[w.id] || '';
    return `<div class="st-row ${want ? 'want' : not ? 'not' : ''} ${w.find ? '' : 'none'}" data-id="${esc(w.id)}">
      <button class="st-text" data-action="stash-want" ${w.find ? '' : 'disabled'}>${esc(w.text).replace(/\n/g, '<br>')}${w.also.length ? `<small>${L('Findet auch: ', 'Also finds: ')}${esc(w.also.slice(0, 2).join('; '))}${w.also.length > 2 ? L(` und ${w.also.length - 2} weitere`, ` and ${w.also.length - 2} more`) : ''}</small>` : ''}${w.find ? '' : `<small>${L('Lässt sich nicht eindeutig suchen', 'Cannot be searched for on its own')}</small>`}</button>
      ${w.num ? `<label class="st-min"><span>${L('mind.', 'min.')}</span><input type="number" inputmode="numeric" min="0" max="999" data-min value="${v}" placeholder="${L('egal', 'any')}"></label>` : ''}
      ${w.find ? `<button class="icon-btn st-yes" data-action="stash-want" aria-pressed="${want}" title="${L('Will ich', 'I want this')}">${icon('check')}</button><button class="icon-btn st-no" data-action="stash-not" aria-pressed="${not}" title="${L('Will ich nicht', 'I do not want this')}">${icon('x')}</button>` : ''}</div>`;
  }

  function mods(s) {
    if (error) return `<div class="empty"><strong>${L('Mods konnten nicht geladen werden', 'Could not load the mods')}</strong>${esc(error)}<br><button class="btn" data-action="stash-retry">${icon('refresh')}${L('Erneut versuchen', 'Try again')}</button></div>`;
    if (!lists[listKey()]) return `<div class="empty"><p>${L('Lade Mods …', 'Loading mods …')}</p></div>`;
    let l = list();
    if (S.tab === 'tablet' && s.type?.length) { const tags = new Set(['default', ...TABLETS.filter(([n]) => s.type.includes(n)).map((t) => t[1])]); l = l.filter((w) => [...w.tags].some((t) => tags.has(t)) || w.id in (s.want || {}) || w.id in (s.not || {})); }
    const groups = S.tab === 'vendor' ? vendorGroups().map((g, i) => [g, l.filter((w) => w.group === i)])
      : [[L('Präfixe', 'Prefixes'), l.filter((w) => w.side === 1)], [L('Suffixe', 'Suffixes'), l.filter((w) => w.side === 2)], [L('Präfix oder Suffix', 'Prefix or suffix'), l.filter((w) => w.side === 3)], [L('Besondere (Desecrated, Corrupted, Runen …)', 'Special (desecrated, corrupted, runes …)'), l.filter((w) => !w.side)]];
    return `<div class="st-tools"><label class="search st-find"><span class="search-icon">${icon('search')}</span><input type="search" data-q value="${esc(q)}" placeholder="${L('Mods filtern …', 'Filter mods …')}" autocomplete="off" spellcheck="false"></label>
        <div class="st-opt"><span>${L('Gewünschte Mods', 'Mods I want')}</span>${seg('all', s.all ? 1 : 0, [[0, L('Eins reicht', 'Any of them')], [1, L('Alle nötig', 'All of them')]])}</div>
        ${chip('round', '1', L('Werte auf 10er abrunden (kürzer)', 'Round values down to 10s (shorter)'), !!s.round)}</div>
      <div class="st-groups">${groups.filter(([, g]) => g.length).map(([t, g]) => `<section class="st-group"><h3>${t}</h3>${g.map((w) => row(w, s)).join('')}</section>`).join('')}</div>
      <p class="muted st-nohit" hidden>${L('Kein Mod passt zu diesem Filter.', 'No mod matches this filter.')}</p>`;
  }

  function outHtml() {
    const s = st(), t = text(), long = t.length > LIMIT, cur = saved(), dirty = cur && cur.text !== t;
    const picked = [...Object.keys(s.want || {}).map((id) => [id, 'want']), ...Object.keys(s.not || {}).map((id) => [id, 'not'])].map(([id, k]) => [list().find((w) => w.id === id), k]).filter(([w]) => w);
    return `<div class="st-res ${t ? '' : 'is-empty'}" translate="no">${t ? esc(t) : L('Wähle unten etwas aus, dann steht hier der Suchtext.', 'Pick something below and the search text appears here.')}</div>
      <div class="st-acts"><button class="btn btn-primary" data-action="stash-copy" ${t ? '' : 'disabled'}>${icon('copy')}${L('Kopieren', 'Copy')}</button>
        <button class="btn" data-action="stash-save" ${t && (!cur || dirty) ? '' : 'disabled'}>${icon('star')}${cur ? (dirty ? L('Änderung speichern', 'Save change') : L('Gespeichert', 'Saved')) : L('Speichern', 'Save')}</button>
        <button class="btn btn-ghost" data-action="stash-reset" ${t || Object.keys(s).length ? '' : 'disabled'}>${icon('refresh')}${L('Zurücksetzen', 'Reset')}</button>
        <span class="st-len ${long ? 'bad' : ''}">${t.length} / ${LIMIT}</span></div>
      ${long ? `<p class="st-warn">${L(`Zu lang: Das Suchfeld im Spiel nimmt nur ${LIMIT} Zeichen. Nimm ein paar Mods oder Mindestwerte heraus.`, `Too long: the search box in the game only takes ${LIMIT} characters. Remove a few mods or minimum values.`)}</p>` : ''}
      ${picked.length ? `<div class="st-picked">${picked.map(([w, k]) => `<button class="st-pick ${k}" data-action="stash-drop" data-id="${esc(w.id)}" title="${L('Entfernen', 'Remove')}"><span>${esc(w.text.split('\n')[0])}</span>${s[k][w.id] && w.num ? `<b>≥ ${s[k][w.id]}</b>` : ''}${icon('x')}</button>`).join('')}</div>` : ''}`;
  }
  const saved = () => (S.id && D.searches.find((x) => x.id === S.id && x.tab === S.tab && (S.tab !== 'item' || x.cls === S.cls))) || null;
  const savedHtml = () => (D.searches.length ? `<div class="st-saved"><span class="fb-label">${icon('star')}${L('Gespeichert', 'Saved')}</span>${D.searches.map((x) => `<span class="st-fav ${x === saved() ? 'on' : ''}" data-id="${esc(x.id)}"><button data-action="stash-open" title="${L('Öffnen', 'Open')}: ${esc(x.text)}">${esc(x.name)}</button><button data-action="stash-copyfav" title="${L('Suchtext kopieren', 'Copy search text')}">${icon('copy')}</button><button data-action="stash-edit" title="${L('Umbenennen oder löschen', 'Rename or delete')}">${icon('dots')}</button></span>`).join('')}</div>` : '');

  function draw() {
    if (!el) return;
    const s = st(), focus = document.activeElement?.closest?.('.st-page') ? document.activeElement : null, key = focus?.dataset.n || (focus?.hasAttribute('data-q') ? 'q' : '');
    el.innerHTML = `<div class="st-page">${pageHead(L('Stash-Suche', 'Stash search'), L('Klicke an, was du suchst. Den fertigen Text fügst du im Spiel ins Suchfeld der Truhe oder des Händlers ein (Strg+V). Nur für die englische Spielversion.', 'Pick what you are looking for, then paste the text into the search box of your stash or a vendor in the game (Ctrl+V). Works with the English version of the game only.'))}
      <div class="seg st-tabs">${TABS.map((t) => `<button class="${t.id === S.tab ? 'on' : ''}" data-action="stash-tab" data-id="${t.id}">${L(t.de, t.en)}</button>`).join('')}</div>
      <div id="st-saved">${savedHtml()}</div>
      <div class="st-out" id="st-out">${outHtml()}</div>
      <div class="st-opts">${options(s)}</div>
      ${mods(s)}
      <div class="st-more"><label class="field"><span>${L('Eigener Text (wird hinten angehängt)', 'Custom text (added at the end)')}</span><input type="text" data-custom value="${esc(s.custom || '')}" autocomplete="off" spellcheck="false" placeholder='"!unidentified"'></label>
        <div class="st-chips">${`<button class="chip ${S.auto ? 'on' : ''}" aria-pressed="${S.auto}" data-action="stash-auto">${L('Bei jeder Änderung automatisch kopieren', 'Copy automatically after every change')}</button>`}</div></div></div>`;
    wrap = el.querySelector('.st-page');
    wrap.addEventListener('input', onInput);
    wrap.addEventListener('change', (ev) => { if (ev.target.dataset.n === 'cls') { S.cls = ev.target.value; S.id = null; q = ''; store(); draw(); navPush(); load(); } });
    filter();
    if (key) wrap.querySelector(key === 'q' ? '[data-q]' : `[data-n="${key}"]`)?.focus();
  }
  function filter() {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    let any = false;
    for (const g of wrap.querySelectorAll('.st-group')) {
      let n = 0;
      for (const r of g.querySelectorAll('.st-row')) { const hit = words.every((x) => r.querySelector('.st-text').textContent.toLowerCase().includes(x)); r.hidden = !hit; n += hit; }
      g.hidden = !n; any ||= !!n;
    }
    const no = wrap.querySelector('.st-nohit');
    if (no) no.hidden = any;
  }
  /** Nur Ergebnis und gespeicherte Suchen neu zeichnen – die Liste bleibt stehen (Eingabefelder behalten den Cursor) */
  function changed() {
    store();
    wrap.querySelector('#st-out').innerHTML = outHtml();
    wrap.querySelector('#st-saved').innerHTML = savedHtml();
    const t = text();
    if (S.auto && t && t.length <= LIMIT) navigator.clipboard.writeText(t).catch(() => {});
  }
  function onInput(ev) {
    const i = ev.target, s = st();
    if (i.hasAttribute('data-q')) { q = i.value; filter(); return; }
    if (i.hasAttribute('data-custom')) { s.custom = i.value; if (!s.custom) delete s.custom; changed(); return; }
    if (i.dataset.n === 'cls') return;
    const v = Math.max(0, Math.min(999, Math.floor(Number(i.value)) || 0));
    if (i.hasAttribute('data-min')) {
      const r = i.closest('.st-row'), id = r.dataset.id;
      if (s.not && id in s.not) s.not[id] = v; else { (s.want ||= {})[id] = v; mark(r); }   // Wert eintippen = will ich
    } else if (i.dataset.n) {
      const [a, b] = i.dataset.n.split('.'), o = b ? (s[a] ||= {}) : s;
      if (v) o[b || a] = v; else delete o[b || a];
    }
    changed();
  }
  function mark(r) {
    const s = st(), id = r.dataset.id, want = id in (s.want || {}), not = id in (s.not || {});
    r.classList.toggle('want', want); r.classList.toggle('not', not);
    r.querySelector('.st-yes')?.setAttribute('aria-pressed', want); r.querySelector('.st-no')?.setAttribute('aria-pressed', not);
  }
  function vote(r, as) {
    const s = st(), id = r.dataset.id, other = as === 'want' ? 'not' : 'want', v = Number(r.querySelector('[data-min]')?.value) || 0;
    s.want ||= {}; s.not ||= {};
    if (id in s[as]) delete s[as][id]; else { s[as][id] = v; delete s[other][id]; }
    mark(r); changed();
  }
  const copy = async (t) => {
    try { await navigator.clipboard.writeText(t); toast(L('Suchtext kopiert – im Spiel ins Suchfeld klicken und Strg+V drücken', 'Search text copied – click the search box in the game and press Ctrl+V')); }
    catch { toast(t); }
  };

  function nameDialog(x, title) {
    const m = openModal(`${modalHead(title)}<div class="modal-body"><label class="field"><span>${L('Name', 'Name')}</span><input id="sts-name" maxlength="60" value="${esc(x.name || '')}" placeholder="${L('z. B. Waystones für meinen Build', 'e.g. Waystones for my build')}"></label></div>
      <div class="modal-foot">${x.id ? `<button class="btn btn-danger" id="sts-del">${icon('trash')}${L('Löschen', 'Delete')}</button>` : ''}<span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button><button class="btn btn-primary" id="sts-ok">${L('Speichern', 'Save')}</button></div>`,
    { small: true, onKey: (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); ok(); } } });
    const input = $('#sts-name', m);
    const ok = () => {
      const name = input.value.trim() || L('Suche', 'Search');
      closeModal();
      if (x.id) { const cur = D.searches.find((y) => y.id === x.id); if (cur) { cur.name = name; cur.updated = now(); } }
      else { const n = { ...x, id: uid(), name, created: now(), updated: now() }; D.searches.push(n); S.id = n.id; store(); }
      persist(); if (wrap) changed();
    };
    $('#sts-ok', m).onclick = ok;
    if (x.id) $('#sts-del', m).onclick = () => { closeModal(); undoable(L(`„${x.name}“ gelöscht`, `“${x.name}” deleted`), () => { D.searches = D.searches.filter((y) => y.id !== x.id); }); };
    autoFocus(input, true);
  }
  const favOf = (a) => D.searches.find((x) => x.id === a.closest('[data-id]').dataset.id);

  Object.assign(ACTIONS, {
    'stash-tab': (a) => { if (S.tab === a.dataset.id) return; S.tab = a.dataset.id; S.id = null; q = ''; store(); draw(); navPush(); load(); if (!loading) draw(); },
    'stash-set': (a) => { const s = st(), v = a.dataset.v, k = a.dataset.k; if (v === 'x' || v === '0' && k !== 'corr') delete s[k]; else s[k] = /^\d+$/.test(v) ? Number(v) : v; for (const b of a.parentElement.children) b.classList.toggle('on', b === a); changed(); },
    'stash-chip': (a) => {
      const s = st(), { k, v } = a.dataset, on = !a.classList.contains('on');
      if (['rar', 'type', 'cls'].includes(k)) { const l = (s[k] || []).filter((x) => x !== v); if (on) l.push(v); if (l.length) s[k] = l; else delete s[k]; }
      else if (k === 'only') s.only = on; else if (on) s[k] = 1; else delete s[k];
      a.classList.toggle('on', on); a.setAttribute('aria-pressed', on);
      if (k === 'type') { store(); draw(); }
      changed();
    },
    'stash-want': (a) => vote(a.closest('.st-row'), 'want'),
    'stash-not': (a) => vote(a.closest('.st-row'), 'not'),
    'stash-drop': (a) => { const s = st(), id = a.dataset.id; delete s.want?.[id]; delete s.not?.[id]; const r = [...wrap.querySelectorAll('.st-row')].find((x) => x.dataset.id === id); if (r) { const i = r.querySelector('[data-min]'); if (i) i.value = ''; mark(r); } changed(); },
    'stash-copy': () => copy(text()),
    'stash-copyfav': (a) => copy(favOf(a).text),
    'stash-reset': () => { const k = listKey(), before = S.st[k], id = S.id; S.st[k] = {}; S.id = null; store(); draw(); toast(L('Suche zurückgesetzt', 'Search reset'), { label: L('Rückgängig', 'Undo'), fn: () => { S.st[k] = before; S.id = id; store(); if (wrap) draw(); } }); },
    'stash-auto': (a) => { S.auto = !S.auto; a.classList.toggle('on', S.auto); a.setAttribute('aria-pressed', S.auto); changed(); },
    'stash-retry': () => { error = ''; draw(); load(); },
    'stash-save': () => {
      const cur = saved(), x = { tab: S.tab, ...(S.tab === 'item' ? { cls: S.cls } : {}), st: clone(st()), text: text() };
      if (cur) { Object.assign(cur, x, { updated: now() }); persist(); changed(); toast(L(`„${cur.name}“ gespeichert`, `“${cur.name}” saved`)); } else nameDialog(x, L('Suche speichern', 'Save search'));
    },
    'stash-open': (a) => { const x = favOf(a); S.tab = x.tab; if (x.cls) S.cls = x.cls; S.st[listKey()] = clone(x.st); S.id = x.id; q = ''; store(); draw(); navPush(); load(); if (!loading) draw(); },
    'stash-edit': (a) => nameDialog(favOf(a), L('Gespeicherte Suche', 'Saved search')),
  });

  PAGES.stash = {
    mount(e) { el = e; restore(); draw(); load(); if (!loading) draw(); },
    update() { if (lists.vendor) lists.vendor = vendorList(); draw(); },
    unmount() { el = wrap = null; },
    navGet: () => { restore(); return { tab: S.tab, cls: S.tab === 'item' ? S.cls : '' }; },
    navSet: (x) => { restore(); S.tab = x.tab; if (x.cls) S.cls = x.cls; S.id = null; q = ''; store(); if (el) { draw(); load(); } },
  };
})();
