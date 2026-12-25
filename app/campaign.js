/* PoE2 Companion – Seite „Kampagne“: alle dauerhaften Belohnungen der sechs Akte zum Abhaken, pro Charakter.
   Bücher (Waffenset-Punkte) hakt die Seite selbst ab: das Spiel schreibt „You have received 2 Weapon Set Passive Skill Points“ ins Log
   (logwatch.py → char.points / char.seen). Alle anderen Boni stehen seit 0.2 nicht mehr im Log → von Hand.
   Gespeichert (D.campaign) wird nur, was vom Log abweicht: done {Belohnung: 1|0}, pick {Belohnung: gewählte Option}.
   Stand der Liste: 1.0.1. Quellen: poe2wiki (Bücher, Gebiete), poe2db /us/Quest (Boni), Mobalytics; Bücher mit echten Logs verglichen (12 pro Charakter). */
const CAMPAIGN = (() => {
  const START = '2026-12-11';   // 1.0: vorher war die Kampagne anders (Interludes) → ältere Charaktere nicht anbieten
  const KEY = 'poe2c.campaign';
  const ACTS = [[1, 'Clearfell Encampment'], [2, 'The Ardura Caravan'], [3, 'Ziggurat Encampment'], [4, 'Kingsmarch'], [5, 'The Hideaway'], [6, 'All That Remains'], [7, '']];

  /* id, act, kind, area = Gebiets-ID, zone = Name im Spiel, r = Belohnung, how = was zu tun ist.
     town = hier löst man es ein (falls nicht im Gebiet selbst), opt = Auswahl, final = Auswahl endgültig, extra = zählt nicht zu 24 Punkten/100 Spirit,
     after = in der Stadt erst dran, wenn man in allen diesen Gebieten war */
  const WS = ['+2 Waffenset-Punkte', '+2 weapon set skill points'];
  const LIST = [
    { id: 'beira', act: 1, kind: 'res', area: 'G1_2', zone: 'Clearfell', r: ['+10 % Kältewiderstand', '+10% cold resistance'], how: ['Beira of the Rotten Pack töten.', 'Kill Beira of the Rotten Pack.'] },
    { id: 'crowbell', act: 1, kind: 'ws', area: 'G1_11', zone: 'Hunting Grounds', r: WS, how: ['The Crowbell töten, das Buch fällt dort.', 'Kill The Crowbell, the book drops there.'] },
    { id: 'mists', act: 1, kind: 'spirit', area: 'G1_12', zone: 'Freythorn', n: 30, r: ['+30 Spirit', '+30 Spirit'], how: ['Alle Ritual-Altäre abschließen, dann The King in the Mists töten.', 'Finish all Ritual altars, then kill The King in the Mists.'] },
    { id: 'lute', act: 1, kind: 'ws', area: 'G1_13_1', zone: 'Ogham Farmlands', town: 'G1_town', r: WS, how: ['Una’s Lute finden und Una im Lager bringen.', 'Find Una’s Lute and take it to Una in the encampment.'] },
    { id: 'tools', act: 1, kind: 'unlock', area: 'G1_13_2', zone: 'Ogham Village', town: 'G1_town', r: ['Salvage Bench', 'Salvage Bench'], how: ['Smithing Tools finden und Renly im Lager bringen.', 'Find the Smithing Tools and take them to Renly in the encampment.'] },
    { id: 'candlemass', act: 1, kind: 'life', area: 'G1_15', zone: 'Ogham Manor', r: ['+20 maximales Leben', '+20 maximum life'], how: ['Candlemass, the Living Rite töten.', 'Kill Candlemass, the Living Rite.'] },

    { id: 'kabala', act: 2, kind: 'ws', area: 'G2_4_1', zone: 'Keth', r: WS, how: ['Kabala, Constrictor Queen töten, das Buch fällt dort.', 'Kill Kabala, Constrictor Queen, the book drops there.'] },
    { id: 'relics', act: 2, kind: 'charm', area: 'G2_6', zone: 'Valley of the Titans', r: ['+1 Charm-Platz und eine Auswahl', '+1 charm slot and one choice'],
      how: ['Kabala Clan Relic (Gegner in Keth) und Sun Clan Relic (Gegner in The Bone Pits) in das Medaillon an der Titanen-Statue einsetzen.', 'Put the Kabala Clan Relic (enemies in Keth) and the Sun Clan Relic (enemies in The Bone Pits) into the medallion on the titan statue.'],
      opt: [['30 % erhöhte Charm-Ladungen', '30% charm charges gained'], ['30 % erhöhte Charm-Wirkungsdauer', '30% charm effect duration']] },
    { id: 'sekhemas', act: 2, kind: 'asc', area: 'G2_13', zone: 'Trial of the Sekhemas', r: ['Aszendenz: Punkte 1–2', 'Ascendancy: points 1–2'], how: ['Balbala in Traitor’s Passage besiegen, dann die Prüfung schaffen.', 'Defeat Balbala in Traitor’s Passage, then complete the trial.'] },
    { id: 'letter', act: 2, kind: 'ws', area: 'G2_8', zone: 'Deshar', town: 'G2_town', r: WS, how: ['Final Letter bei einer Leiche finden und Shambrin in der Karawane bringen.', 'Find the Final Letter on a corpse and take it to Shambrin in the caravan.'] },
    { id: 'garukhan', act: 2, kind: 'res', area: 'G2_9_2', zone: 'The Spires of Deshar', r: ['+10 % Blitzwiderstand', '+10% lightning resistance'], how: ['Schrein der Sisters of Garukhan benutzen. Kein Kampf, deshalb leicht zu übersehen.', 'Use the Sisters of Garukhan shrine. No fight, so it is easy to miss.'] },

    { id: 'silverfist', act: 3, kind: 'ws', area: 'G3_3', zone: 'Jungle Ruins', r: WS, how: ['Mighty Silverfist töten, das Buch fällt dort.', 'Kill Mighty Silverfist, the book drops there.'] },
    { id: 'venom', act: 3, kind: 'choice', area: 'G3_4', zone: 'The Venom Crypts', town: 'G3_town', r: ['Eine Auswahl', 'One choice'], how: ['Corpse-snake Venom bei einer Leiche finden und Servi im Lager bringen.', 'Find the Corpse-snake Venom on a corpse and take it to Servi in the encampment.'], final: true,
      opt: [['25 % Betäubungsschwelle', '25% stun threshold'], ['30 % Schwelle für Elementar-Leiden', '30% elemental ailment threshold'], ['25 % Manaregeneration', '25% mana regeneration']] },
    { id: 'chaos', act: 3, kind: 'asc', area: 'G3_10', zone: 'The Trial of Chaos', r: ['Aszendenz: Punkte 3–4', 'Ascendancy: points 3–4'], how: ['Xyclucian in Chimeral Wetlands töten, dann die Prüfung im Temple of Chaos schaffen.', 'Kill Xyclucian in Chimeral Wetlands, then complete the trial in the Temple of Chaos.'] },
    { id: 'blackjaw', act: 3, kind: 'res', area: 'G3_6_1', zone: 'Jiquani’s Machinarium', r: ['+10 % Feuerwiderstand', '+10% fire resistance'], how: ['Mit Small Soul Cores die Türen öffnen und Blackjaw, the Remnant töten.', 'Open the doors with Small Soul Cores and kill Blackjaw, the Remnant.'] },
    { id: 'ignagduk', act: 3, kind: 'spirit', area: 'G3_7', zone: 'The Azak Bog', n: 30, r: ['+30 Spirit', '+30 Spirit'], how: ['Ignagduk, the Bog Witch töten.', 'Kill Ignagduk, the Bog Witch.'] },
    { id: 'mektul', act: 3, kind: 'unlock', area: 'G3_9', zone: 'The Molten Vault', town: 'G3_town', r: ['Reforging Bench', 'Reforging Bench'], how: ['Mektul, the Forgemaster töten, dann im Lager mit Oswald sprechen.', 'Kill Mektul, the Forgemaster, then talk to Oswald in the encampment.'] },
    { id: 'heart', act: 3, kind: 'ws', area: 'G3_16', zone: 'Aggorat', r: WS, how: ['Sacrificial Heart von großen Gegnern in Utzaal oder Aggorat holen und am Altar in Aggorat opfern. Hier gibt es kein Buch, die Punkte kommen sofort.', 'Get a Sacrificial Heart from large enemies in Utzaal or Aggorat and sacrifice it at the altar in Aggorat. There is no book here, the points come at once.'] },

    { id: 'omniphobia', act: 4, kind: 'ws', area: 'G4_2_2', zone: 'Journey’s End', town: 'G4_town', r: WS, how: ['Quest „Dark Mists“: Captain Hartlin und danach Omniphobia, Fear Manifest töten, Buch in Kingsmarch abholen.', 'Quest “Dark Mists”: kill Captain Hartlin and then Omniphobia, Fear Manifest, collect the book in Kingsmarch.'] },
    { id: 'shark', act: 4, kind: 'choice', area: 'G4_3_1', zone: 'Whakapanu Island', town: 'G4_town', r: ['Eine Auswahl', 'One choice'], how: ['Great White One töten und die Shark Fin zu Kaimana in Kingsmarch bringen.', 'Kill Great White One and take the Shark Fin to Kaimana in Kingsmarch.'], final: true,
      opt: [['Kaom: 30 % Rüstung, Ausweichen, Energieschild', 'Kaom: 30% armour, evasion, energy shield'], ['Rakiata: 15 % Rüstung gegen Elementar, Ablenkung, schnellerer Energieschild', 'Rakiata: 15% armour vs elemental, deflection, faster energy shield']] },
    { id: 'justice', act: 4, kind: 'choice', area: 'G4_5_1', zone: 'Abandoned Prison', r: ['Eine Auswahl', 'One choice'], how: ['Chapel Key holen (fällt von den Spined Necromancers dort), Kapelle öffnen, Statue der Goddess of Justice benutzen.', 'Get the Chapel Key (dropped by the Spined Necromancers there), open the chapel, use the Goddess of Justice statue.'],
      opt: [['30 % Leben aus Flaschen', '30% life from flasks'], ['30 % Mana aus Flaschen', '30% mana from flasks']] },
    { id: 'silent', act: 4, kind: 'mana', area: 'G4_4_1', zone: 'Eye of Hinekora', r: ['5 % erhöhtes maximales Mana', '5% increased maximum mana'], how: ['In der Silent Hall die Ehre erweisen.', 'Pay your respects in the Silent Hall.'] },
    { id: 'tawhoa', act: 4, kind: 'choice', area: 'G4_4_2', zone: 'Halls of the Dead', r: ['Tattoo von Tawhoa', 'Tattoo of Tawhoa'], how: ['Tawhoas Prüfung schaffen, Tattoo am Totem einlösen.', 'Complete Tawhoa’s test, use the tattoo at the totem.'], final: true, opt: [['+5 Geschick', '+5 dexterity'], ['+5 % Blitzwiderstand', '+5% lightning resistance']] },
    { id: 'tasalio', act: 4, kind: 'choice', area: 'G4_4_2', zone: 'Halls of the Dead', r: ['Tattoo von Tasalio', 'Tattoo of Tasalio'], how: ['Tasalios Prüfung schaffen, Tattoo am Totem einlösen.', 'Complete Tasalio’s test, use the tattoo at the totem.'], final: true, opt: [['+5 Intelligenz', '+5 intelligence'], ['+5 % Kältewiderstand', '+5% cold resistance']] },
    { id: 'ngamahu', act: 4, kind: 'choice', area: 'G4_4_2', zone: 'Halls of the Dead', r: ['Tattoo von Ngamahu', 'Tattoo of Ngamahu'], how: ['Ngamahus Prüfung schaffen, Tattoo am Totem einlösen.', 'Complete Ngamahu’s test, use the tattoo at the totem.'], final: true, opt: [['+5 Stärke', '+5 strength'], ['+5 % Feuerwiderstand', '+5% fire resistance']] },
    { id: 'yama', act: 4, kind: 'ws', area: 'G4_4_3', zone: 'Trial of the Ancestors', r: WS, how: ['Yama the White besiegen, mit Hinekora sprechen und ihr Tattoo benutzen.', 'Defeat Yama the White, talk to Hinekora and use her tattoo.'] },

    { id: 'anvil', act: 4, kind: 'unlock', area: 'G4_13', zone: 'Plunder’s Point', town: 'G4_town', after: ['G4_1_1', 'G4_2_1', 'G4_3_1', 'G4_7'], r: ['Verisium Anvil (Runeforging)', 'Verisium Anvil (Runeforging)'], how: ['Die 4 Kartenstücke zu Dannig in Kingsmarch bringen und mit Makoru nach Plunder’s Point segeln. Sprengladungen legen und zünden, dann im Deserted Post Farrow rufen und den Verisium Anvil benutzen. Für die Expedition hast du nur einen Versuch.', 'Take the 4 map pieces to Dannig in Kingsmarch and sail to Plunder’s Point with Makoru. Place and detonate the explosives, then summon Farrow in the Deserted Post and use the Verisium Anvil. You only get one try at the expedition.'] },

    { id: 'water', act: 5, kind: 'life', area: 'G5_3_1', zone: 'The Cisterns', town: 'G5_town', r: ['5 % erhöhtes maximales Leben', '5% increased maximum life'], how: ['Quest von Elwynian: die Roach Nests am Wasserrad zerstören, zurück zu ihr und das Mysterious Vial trinken.', 'Quest from Elwynian: destroy the Roach Nests on the waterwheel, return to her and drink the Mysterious Vial.'] },
    { id: 'thrax', act: 5, kind: 'ws', area: 'G5_6', zone: 'The Grand Arena', town: 'G5_town', r: WS, how: ['Eingang in der Plaza of Patrons, dort Cedrus rufen. Thrax töten, „Veronica“ mitnehmen und in The Hideaway abgeben.', 'Entrance in the Plaza of Patrons, summon Cedrus there. Kill Thrax, pick up “Veronica” and hand it in at The Hideaway.'] },
    { id: 'blight', act: 5, kind: 'spirit', area: 'G5_8_2', zone: 'Blighted Crypt', n: 40, r: ['+40 Spirit', '+40 Spirit'], how: ['Eingang in The Hallowed Tombs. Heart of the Blight zerstören und den Gemcrust Skull benutzen.', 'Entrance in The Hallowed Tombs. Destroy the Heart of the Blight and use the Gemcrust Skull.'] },
    { id: 'armando', act: 5, kind: 'ws', area: 'G5_4', zone: 'Den of Pleasure', r: WS, how: ['Eingang in den Fallen Estates oder in The Undercroft. Armando, the Showman töten.', 'Entrance in the Fallen Estates or in The Undercroft. Kill Armando, the Showman.'] },

    { id: 'oriana', act: 6, kind: 'ws', area: 'G6_5', zone: 'Oriana’s Dream', r: WS, how: ['Oriana, the Fractured töten. Sie liegt auf dem Weg, das Buch musst du trotzdem benutzen.', 'Kill Oriana, the Fractured. She is on the way, but you still have to use the book.'] },
    { id: 'doryani', act: 6, kind: 'ws', area: 'G_Endgame_Town', zone: 'The Ziggurat Refuge', r: WS, how: ['Nach The Beast in der Endgame-Stadt mit Doryani sprechen. Beim Boss selbst fällt kein Buch.', 'After The Beast, talk to Doryani in the endgame town. No book drops at the boss itself.'] },

    { id: 'martyr', act: 7, kind: 'ws', area: 'MapUniqueReactor_04', zone: 'Site of the Chosen', extra: true, r: ['+1 Passivpunkt', '+1 passive skill point'], how: ['Kleines Gebiet am Origin Tower auf dem Atlas: das Licht des Märtyrers aufnehmen. Gibt es nur, wenn in der Liga schon jemand sein Level 100 geopfert hat.', 'Small area at the Origin Tower on the Atlas: take the martyr’s mote. Only there once somebody in the league has sacrificed their level 100 character.'] },
    { id: 'olroth', act: 7, kind: 'ws', zone: 'Expedition', extra: true, r: ['+1 Waffenset-Punkt', '+1 weapon set skill point'], how: ['Olroth’s Boon', 'Olroth’s Boon'] },
    { id: 'uhtred', act: 7, kind: 'spirit', zone: 'Expedition', extra: true, r: ['+10 Spirit', '+10 Spirit'], how: ['Uhtred’s Boon', 'Uhtred’s Boon'] },
    { id: 'vorana', act: 7, kind: 'res', zone: 'Expedition', extra: true, r: ['+5 % auf alle Elementar-Widerstände', '+5% to all elemental resistances'], how: ['Vorana’s Boon', 'Vorana’s Boon'] },
    { id: 'medved', act: 7, kind: 'life', zone: 'Expedition', extra: true, r: ['5 % erhöhtes maximales Leben und Mana', '5% increased maximum life and mana'], how: ['Medved’s Boon', 'Medved’s Boon'] },
  ];
  const BY = new Map(LIST.map((x) => [x.id, x])), inAct = (n) => LIST.filter((x) => x.act === n);
  const NOTES = {
    4: ['Die 4 Kartenstücke für den Verisium Anvil liegen auf Isle of Kin (toter Seemann am Wrecked Boat), Kedge Bay (Truhe im Smuggler’s Stash), Whakapanu Island (Petrified Pirate) und Shrike Island (Impaled Karui am Corpse Nest). Die Quest „The Runeseeker“ ist freiwillig, für die Story brauchst du sie nicht.', 'The 4 map pieces for the Verisium Anvil are on Isle of Kin (dead sailor at the Wrecked Boat), Kedge Bay (chest in the Smuggler’s Stash), Whakapanu Island (Petrified Pirate) and Shrike Island (Impaled Karui at the Corpse Nest). The quest “The Runeseeker” is optional, you do not need it for the story.'],
    5: ['MetaBot nennt in Akt 5 noch +1 Punkt für einen Fisch und +5 % Chaoswiderstand für ein Buch im Estate of the High Templar. Wiki, poe2db und Mobalytics kennen beides nicht, deshalb steht es nicht in der Liste.', 'MetaBot also lists +1 point for a fish and +5% chaos resistance for a book in the Estate of the High Templar in act 5. The wiki, poe2db and Mobalytics know neither, so they are not in the list.'],
    7: ['Die vier Boons gibt es bei Expedition-Remnants auf dem Atlas, bei bestimmten Runenfolgen aus 10 Zeichen.', 'The four boons come from Expedition Remnants on the Atlas, from certain 10-rune combinations.'],
  };

  /* ---------------------------------------------------------- Aus dem Log */
  /** Eingelöste Bücher den Belohnungen zuordnen → {on: Set, open: [Gebiet …] nicht eindeutig}. Ein Buch kann man auch woanders benutzen:
      erst zählt das Gebiet selbst, dann die Stadt, in der man es bekommt, sonst nur, wenn eine einzige offene Belohnung infrage kommt. */
  function fromLog(c) {
    const on = new Set(), rest = [], seen = c?.seen || {};
    for (const [t, area, kind] of c?.points || []) {
      if (kind === 'martyr') on.add('martyr');
      else if (kind === 'boon') on.add('olroth');
      else {
        const x = LIST.find((y) => y.kind === 'ws' && !y.extra && !on.has(y.id) && y.area === area);
        if (x) on.add(x.id); else rest.push({ t, area });
      }
    }
    const could = (b) => LIST.filter((y) => y.kind === 'ws' && !y.extra && !on.has(y.id) && seen[y.area] && seen[y.area] <= b.t);
    let left = rest;
    for (let again = true; again;) {
      again = false;
      for (const b of left) {
        const all = could(b), here = all.filter((y) => y.town === b.area);
        const pool = here.length && all.every((y) => y.act === here[0].act) ? all : here.length ? here : all;   // alte, liegen gebliebene Bücher sind unwahrscheinlicher als die Quest dieser Stadt
        const before = left.filter((o) => o.t <= b.t);
        if (!pool.length || pool.length > before.length) continue;   // noch mehrdeutig: mehr offene Belohnungen als benutzte Bücher
        pool.forEach((y) => on.add(y.id));
        const used = new Set([b, ...before.filter((o) => o !== b).slice(0, pool.length - 1)]);
        left = left.filter((o) => !used.has(o)); again = true; break;
      }
    }
    return { on, open: left.map((b) => ({ ...b, of: could(b) })) };
  }

  /* ---------------------------------------------------------- Charakter */
  let el = null, mode = 'all', chosen = null, sig = '';
  try { const s = JSON.parse(localStorage.getItem(KEY)) || {}; mode = s.mode || 'all'; chosen = s.name ?? null; } catch { /* Standard */ }
  const remember = () => { try { localStorage.setItem(KEY, JSON.stringify({ mode, name: chosen })); } catch { /* voll */ } };
  const idOf = (name) => `cp-${name.toLowerCase()}`;
  const own = (name) => D.campaign.find((x) => x.id === idOf(name));
  const live = () => (LOG.state?.character && LOG.state.lastLine && Date.now() - parseT(LOG.state.lastLine) < 30 * 60000 ? LOG.state.character : '');
  /** Charaktere aus dem Log (seit 1.0) und selbst angelegte, neueste zuerst */
  function chars() {
    const log = (LOG.chars || []).filter((c) => (c.acts?.[0]?.start || c.first || '') >= START).map((c) => c.name);
    return [...log, ...D.campaign.map((x) => x.name).filter((n) => !log.includes(n))];
  }
  /** Gewählter Charakter; wer gerade spielt, sieht den Charakter im Spiel, bis er selbst wechselt. */
  function current() {
    const all = chars(), now_ = live();
    if (chosen && all.includes(chosen)) return chosen;
    return all.includes(now_) ? now_ : all[0] || '';
  }
  function edit(name, fn) {
    let x = own(name);
    if (!x) { x = { id: idOf(name), name, done: {}, pick: {}, created: now(), updated: now() }; D.campaign.push(x); }
    fn(x); x.updated = now();
  }
  const isOn = (x, log, id) => (x?.done?.[id] ?? (log.on.has(id) ? 1 : 0)) === 1;
  function setDone(x, log, id, to) { if (to === log.on.has(id)) delete x.done[id]; else x.done[id] = to ? 1 : 0; }

  /* ---------------------------------------------------------- Zeichnen */
  const t2 = (p) => L(p[0], p[1]);
  function row(r, S) {
    const on = isOn(S.x, S.log, r.id), auto = S.log.on.has(r.id) && S.x?.done?.[r.id] == null, here = S.zone && (r.area === S.zone || (r.town === S.zone && S.seen[r.area]));
    const been = !on && !here && r.area && S.seen[r.area], pick = S.x?.pick?.[r.id];
    return `<div class="cp-row ${on ? 'done' : ''} ${here && !on ? 'here' : ''}">
      <button class="check" role="checkbox" aria-checked="${on}" aria-label="${esc(`${t2(r.r)}, ${r.zone}`)}" data-action="cp-tick" data-id="${r.id}">${icon('check')}</button>
      <div class="cp-main" data-action="cp-tick" data-id="${r.id}">
        <div class="cp-top"><b class="cp-r k-${r.kind}">${esc(t2(r.r))}</b><span class="cp-zone">${esc(r.zone)}</span>
          ${here && !on ? `<span class="cp-tag now">${L('Du bist hier', 'You are here')}</span>` : been ? `<span class="cp-tag warn">${L('Schon dort gewesen', 'Already been there')}</span>` : ''}
          ${auto ? `<span class="cp-tag">${L('Aus dem Spielprotokoll', 'From the game log')}</span>` : ''}</div>
        <div class="cp-how">${esc(t2(r.how))}</div></div>
      ${r.opt ? `<div class="cp-opts">${r.opt.map((o, i) => `<button class="filter-chip ${pick === i ? 'on' : ''}" aria-pressed="${pick === i}" data-action="cp-pick" data-id="${r.id}" data-i="${i}">${esc(t2(o))}</button>`).join('')}
        <small>${r.final ? L('Endgültig, lässt sich nicht mehr ändern', 'Final, cannot be changed later') : L('Lässt sich dort später ändern', 'Can be changed there later')}</small></div>` : ''}</div>`;
  }
  function state(name = current()) {
    const c = (LOG.chars || []).find((y) => y.name === name) || null, x = name ? own(name) : null, log = fromLog(c);
    return { name, c, x, log, seen: c?.seen || {}, zone: name && live() === name ? LOG.state.areaId : '' };
  }
  const shown = (r, S) => (mode === 'open' ? !isOn(S.x, S.log, r.id) : mode === 'ws' ? r.kind === 'ws' : true);

  /** Zähler oben und was man in schon besuchten Gebieten noch offen hat */
  function summary(S) {
    const on = (r) => isOn(S.x, S.log, r.id), camp = LIST.filter((r) => !r.extra);
    const ws = camp.filter((r) => r.kind === 'ws'), sp = camp.filter((r) => r.kind === 'spirit'), other = camp.filter((r) => r.kind !== 'ws' && r.kind !== 'spirit');
    const sum = (list) => list.reduce((a, r) => a + r.n, 0);
    const tile = (label, have, max) => `<div class="cp-tile ${have === max ? 'full' : ''}"><span>${label}</span><b>${have}<small> / ${max}</small></b><i style="--p:${(have / max) * 100}%"></i></div>`;
    return {
      tiles: `<div class="cp-tiles">${tile(L('Waffenset-Punkte', 'Weapon set points'), ws.filter(on).length * 2, ws.length * 2)}${tile('Spirit', sum(sp.filter(on)), sum(sp))}${tile(L('Weitere Boni', 'Other bonuses'), other.filter(on).length, other.length)}</div>`,
      missed: camp.filter((r) => !on(r) && r.area && S.seen[r.area] && r.area !== S.zone),
    };
  }
  /** Kasten „dort warst du schon“; name = Aufruf aus einem Build → Klick öffnet die Seite mit diesem Charakter */
  function missedBox(missed, show, name) {
    if (!missed.length) return '';
    const to = name ? `data-action="cp-open" data-name="${esc(name)}"` : '';
    return `<div class="cp-missed"><b>${L('Dort warst du schon, abgehakt ist es noch nicht', 'You have been there, but it is not ticked yet')}</b><div>${missed.slice(0, show).map((r) => `<button class="filter-chip" ${to || 'data-action="cp-goto"'} data-id="${r.id}">${esc(r.zone)} <span class="n">${esc(t2(r.r))}</span></button>`).join('')}${missed.length > show ? `<button class="btn btn-ghost btn-sm" ${to || 'data-action="cp-mode"'} data-id="${to ? '' : 'open'}">${L(`${missed.length - show} weitere`, `${missed.length - show} more`)}</button>` : ''}</div></div>`;
  }
  /** Reiter „Spielprotokoll“ im Build: Stand des Charakters (Charaktere vor 1.0 hatten eine andere Kampagne → nichts) */
  function buildBox(c) {
    if (!c || !chars().includes(c.name)) return '';
    const S = state(c.name), sum = summary(S);
    return `<h3>${L('Dauerhafte Boni der Kampagne', 'Permanent campaign bonuses')}</h3><div class="cp-page cp-in">${sum.tiles}${missedBox(sum.missed, 6, c.name)}
      <div><button class="btn btn-sm" data-action="cp-open" data-name="${esc(c.name)}">${icon('flag')}${L('Alle ansehen und abhaken', 'See and tick all')}</button></div></div>`;
  }

  function draw() {
    if (!el) return;
    loadChars();
    const S = state(), all = chars(), sum = summary(S), on = (r) => isOn(S.x, S.log, r.id);
    const show = el.clientWidth < 560 ? 4 : 8;   // am Handy nicht den halben Bildschirm füllen
    const old = S.c && !S.c.host && !S.c.points && !window.STATIC;
    const lost = S.log.open.length && [...new Set(S.log.open.flatMap((b) => b.of.map((r) => r.zone)))];
    const acts = ACTS.map(([n, town]) => {
      const list = inAct(n), vis = list.filter((r) => shown(r, S)), k = list.filter(on).length;
      if (!vis.length && mode === 'ws') return '';
      return `<section class="cp-act" id="cp-a${n}"><div class="cp-head"><h2>${n < 7 ? `${L('Akt', 'Act')} ${n}` : L('Nach der Kampagne', 'After the campaign')}</h2><span class="muted">${esc(town)}</span>
          <span class="cp-count ${k === list.length ? 'full' : ''}">${k} / ${list.length}</span>
          ${k < list.length ? `<button class="btn btn-ghost btn-sm" data-action="cp-act" data-n="${n}">${L('Alle abhaken', 'Tick all')}</button>` : ''}</div>
        ${vis.map((r) => row(r, S)).join('') || `<p class="muted cp-empty">${icon('check')}${L('Alles erledigt', 'All done')}</p>`}
        ${NOTES[n] && mode !== 'open' ? `<p class="muted small cp-note">${esc(t2(NOTES[n]))}</p>` : ''}</section>`;
    }).join('');
    const html = pageHead(L('Kampagne', 'Campaign'), L('Alle dauerhaften Boni der sechs Akte, mit Fundort. Zum Abhaken für jeden Charakter.', 'Every permanent bonus of the six acts and where to get it. Tick them off for each character.'),
      `${all.length ? `<select class="select" id="cp-char" aria-label="${L('Charakter', 'Character')}">${all.map((n) => { const c = (LOG.chars || []).find((y) => y.name === n); return `<option value="${esc(n)}" ${n === S.name ? 'selected' : ''}>${esc(n)}${c?.level ? ` · Lv ${c.level}` : ''}</option>`; }).join('')}</select>` : ''}
       <button class="btn btn-sm" data-action="cp-new">${icon('plus')}${L('Charakter', 'Character')}</button>
       ${S.x && !S.c ? `<button class="icon-btn" data-action="cp-del" title="${L('Charakter löschen', 'Delete character')}" aria-label="${L('Charakter löschen', 'Delete character')}">${icon('trash')}</button>` : ''}`)
      + `<div class="cp-page">
        ${sum.tiles}
        ${window.STATIC ? '' : `<p class="cp-tip">${icon('layers')}<span>${L('Der Guide zeigt dir im Spiel, was im Gebiet zu tun ist, welcher Bonus dort wartet und wohin es weitergeht.', 'The guide shows you in the game what to do in the area, which bonus waits there and where to go next.')}
          <button class="link-btn" data-action="go-open">${L('Guide im Spiel einstellen', 'Set up the in-game guide')}</button></span></p>`}
        <p class="cp-tip">${icon('note')}<span>${L('Bücher (Book of Specialisation) zählen erst, wenn du sie im Inventar benutzt (rechte Maustaste). Aufheben reicht nicht. Im Spiel zeigt der Chat-Befehl', 'Books (Book of Specialisation) only count once you use them in your inventory (right mouse button). Picking them up is not enough. In game, the chat command')}
          <button class="cp-cmd" data-action="copy-cmd" data-cmd="/passives">/passives ${icon('copy')}</button> ${L('deine Punkte aus Quests.', 'lists your points from quests.')}</span></p>
        ${old ? `<p class="cp-tip warn">${icon('refresh')}<span>${L('Starte den Companion einmal neu, dann hakt er benutzte Bücher von selbst ab.', 'Restart the companion once, then it ticks off used books by itself.')}</span></p>` : ''}
        ${lost ? `<p class="cp-tip warn">${icon('note')}<span>${L(`${S.log.open.length === 1 ? 'Ein benutztes Buch lässt' : `${S.log.open.length} benutzte Bücher lassen`} sich nicht eindeutig zuordnen. Bitte selbst abhaken${lost.length ? `, infrage kommen: ${esc(lost.join(', '))}` : ''}.`, `${S.log.open.length === 1 ? 'One used book' : `${S.log.open.length} used books`} cannot be matched for sure. Please tick it yourself${lost.length ? `, possible: ${esc(lost.join(', '))}` : ''}.`)}</span></p>` : ''}
        ${missedBox(sum.missed, show)}
        <div class="cp-bar"><div class="seg">${[['all', L('Alles', 'All')], ['open', L('Noch offen', 'Still open')], ['ws', L('Nur Bücher & Punkte', 'Books & points only')]].map(([id, t]) => `<button class="${mode === id ? 'on' : ''}" data-action="cp-mode" data-id="${id}">${t}</button>`).join('')}</div></div>
        <div class="cp-acts">${acts}</div>
        <p class="muted small cp-src">${L('Stand 1.0.1. Angaben von', 'As of 1.0.1. Details from')} <a href="https://www.poe2wiki.net/wiki/Book_of_Specialisation" target="_blank" rel="noopener">poe2wiki</a>, <a href="https://poe2db.tw/us/Quest" target="_blank" rel="noopener">poe2db</a> ${L('und', 'and')} <a href="https://mobalytics.gg/poe-2/guides/permanent-buff" target="_blank" rel="noopener">Mobalytics</a>. ${L('Benutzte Bücher stehen im Spielprotokoll und werden von selbst abgehakt, alle anderen Boni nicht.', 'Used books show up in the game log and are ticked off automatically, all other bonuses do not.')}</p></div>`;
    if (html === sig && el.querySelector('.cp-page')) return;   // nichts Neues → Auswahl und Fokus bleiben
    const top = el.scrollTop, f = document.activeElement, back = el.contains(f) && f.dataset?.action ? `[data-action="${f.dataset.action}"]${f.dataset.id ? `[data-id="${f.dataset.id}"]` : ''}${f.dataset.i ? `[data-i="${f.dataset.i}"]` : ''}` : '';
    sig = html; el.innerHTML = html; el.scrollTop = top;
    if (back) $(back, el)?.focus({ preventScroll: true });
  }

  /* ---------------------------------------------------------- Bedienung */
  function openNew(then) {
    const m = openModal(`${modalHead(L('Charakter anlegen', 'Add a character'))}<div class="modal-body"><label class="field"><span>${L('Name', 'Name')}</span><input id="cp-name" maxlength="40" spellcheck="false" autocomplete="off"></label>
        <p class="muted small">${L('Charaktere von deinem Spiele-PC erscheinen von selbst, sobald sie Level 2 sind.', 'Characters from your gaming PC show up by themselves once they reach level 2.')}</p></div>
      <div class="modal-foot"><span class="spacer"></span><button class="btn btn-ghost" data-action="close-modal">${L('Abbrechen', 'Cancel')}</button><button class="btn btn-primary" id="cp-ok">${L('Anlegen', 'Add')}</button></div>`,
    { small: true, dirty: () => !!$('#cp-name')?.value.trim(), onKey: (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } } });
    const go = () => {
      const name = $('#cp-name', m).value.trim();
      if (!name) { $('#cp-name', m).focus(); return; }
      const known = chars().find((n) => n.toLowerCase() === name.toLowerCase()) || name;
      closeModal();
      if (!chars().includes(known)) edit(known, () => {});
      chosen = known; remember();
      then?.(known); render(); persist();
    };
    $('#cp-ok', m).onclick = go;
    autoFocus($('#cp-name', m));
  }
  /** Ändern am gewählten Charakter; ohne Charakter erst einen anlegen */
  function change(fn) {
    const S = state();
    if (!S.name) { openNew((n) => edit(n, (x) => fn(x, fromLog(null)))); return; }
    edit(S.name, (x) => fn(x, S.log)); draw(); persist();
  }
  document.addEventListener('change', (ev) => { if (ev.target.id === 'cp-char' && el) { chosen = ev.target.value; remember(); draw(); } });
  Object.assign(ACTIONS, {
    'cp-tick': (a) => change((x, log) => { const to = !isOn(x, log, a.dataset.id); setDone(x, log, a.dataset.id, to); if (!to) delete x.pick[a.dataset.id]; }),
    'cp-pick': (a) => change((x, log) => { const id = a.dataset.id, i = +a.dataset.i; if (x.pick[id] === i) delete x.pick[id]; else { x.pick[id] = i; setDone(x, log, id, true); } }),
    'cp-act': (a) => {
      const S = state(), n = +a.dataset.n;
      if (!S.name) { openNew(); return; }
      undoable(n < 7 ? L(`Akt ${n} abgehakt`, `Act ${n} ticked off`) : L('Abgehakt', 'Ticked off'), () => edit(S.name, (x) => { for (const r of inAct(n)) setDone(x, S.log, r.id, true); }));
    },
    'cp-mode': (a) => { mode = a.dataset.id; remember(); draw(); },
    'cp-new': () => openNew(),
    'cp-del': () => { const n = current(); askConfirm({ title: L(`„${n}“ löschen?`, `Delete “${n}”?`), text: L('Die Häkchen dieses Charakters gehen verloren.', 'The ticks of this character are lost.'), ok: L('Löschen', 'Delete') }, () => { chosen = null; remember(); undoable(L('Charakter gelöscht', 'Character deleted'), () => { D.campaign = D.campaign.filter((x) => x.id !== idOf(n)); }); }); },
    'cp-open': (a) => {
      chosen = a.dataset.name; remember(); setView({ type: 'campaign' });
      if (a.dataset.id) requestAnimationFrame(() => ACTIONS['cp-goto'](a));
    },
    'cp-goto': (a) => {
      if (mode === 'ws' && BY.get(a.dataset.id).kind !== 'ws') { mode = 'all'; remember(); draw(); }
      const r = $(`.cp-main[data-id="${a.dataset.id}"]`, el)?.closest('.cp-row');
      r?.scrollIntoView({ block: 'center' }); r?.classList.add('flash'); setTimeout(() => r?.classList.remove('flash'), 1600);
    },
  });

  PAGES.campaign = {
    mount(e) { el = e; sig = ''; draw(); },
    update() { draw(); },
    unmount() { el = null; },
  };
  /** Für den Guide im Spiel (campaignoverlay.js): Stand eines Charakters {name, points, seen} aus dem Log, null = Charakter unbekannt */
  function progress(c) {
    const log = fromLog(c), x = c ? own(c.name) : null;
    return { on: (id) => isOn(x, log, id) };
  }
  function tick(c, id, to = true) {
    const log = fromLog(c);
    edit(c.name, (x) => setDone(x, log, id, to));
    draw(); persist();
  }
  return { LIST, t2, progress, tick, fromLog, buildBox, update: () => { if (el && document.activeElement?.id !== 'cp-char') draw(); } };
})();
