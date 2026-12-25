/* PoE2 Companion – Weg durch die Kampagne für den Guide im Spiel (campaignoverlay.js). Stand: 1.0.1, nach einem Patch hier nachziehen.
   Reihenfolge der Gebiete und Hinweise nach AffixSmith (MIT, Lizenztext: stashscan/LICENSE.txt), dort nach Exile UI von Lailloken (MIT)
   und dem PoE2 leveling guide von domistae (MIT); Texte neu geschrieben.
   Copyright (c) 2026 ThirstyFishX and the Affixsmith contributors · (c) 2022 Lailloken · (c) 2026 domistae. Die dauerhaften Boni stehen in campaign.js (LIST), nicht hier. */
const ROUTE = (() => {
  const NAMES = {
    G1_1: 'The Riverbank', G1_town: 'Clearfell Encampment', G1_2: 'Clearfell', G1_3: 'Mud Burrow', G1_4: 'The Grelwood', G1_5: 'The Red Vale', G1_6: 'The Grim Tangle', G1_7: 'Cemetery of the Eternals',
    G1_8: 'Mausoleum of the Praetor', G1_9: 'Tomb of the Consort', G1_11: 'Hunting Grounds', G1_12: 'Freythorn', G1_13_1: 'Ogham Farmlands', G1_13_2: 'Ogham Village', G1_14: 'The Manor Ramparts', G1_15: 'Ogham Manor',
    G2_1: 'Vastiri Outskirts', G2_town: 'The Ardura Caravan', G2_10_1: 'Mawdun Quarry', G2_10_2: 'Mawdun Mine', G2_2: 'Traitor’s Passage', G2_3: 'The Halani Gates', G2_4_1: 'Keth', G2_4_2: 'The Lost City', G2_4_3: 'Buried Shrines',
    G2_5_1: 'Mastodon Badlands', G2_5_2: 'The Bone Pits', G2_6: 'Valley of the Titans', G2_7: 'The Titan Grotto', G2_8: 'Deshar', G2_9_1: 'Path of Mourning', G2_9_2: 'The Spires of Deshar', G2_12: 'Dreadnought', G2_13: 'Trial of the Sekhemas',
    Abyss_Intro: 'Lightless Passage', Abyss_Hub: 'The Well of Souls',
    G3_1: 'Sandswept Marsh', G3_town: 'Ziggurat Encampment', G3_2_1: 'Infested Barrens', G3_2_2: 'The Matlan Waterways', G3_3: 'Jungle Ruins', G3_4: 'The Venom Crypts', G3_5: 'Chimeral Wetlands', G3_6_1: 'Jiquani’s Machinarium',
    G3_6_2: 'Jiquani’s Sanctum', G3_7: 'The Azak Bog', G3_8: 'The Drowned City', G3_9: 'The Molten Vault', G3_10: 'The Trial of Chaos', G3_10_Airlock: 'The Temple of Chaos', G3_11: 'Apex of Filth', G3_12: 'Temple of Kopec',
    G3_14: 'Utzaal', G3_16: 'Aggorat', G3_17: 'The Black Chambers',
    G4_town: 'Kingsmarch', G4_1_1: 'Isle of Kin', G4_1_2: 'Volcanic Warrens', G4_2_1: 'Kedge Bay', G4_2_2: 'Journey’s End', G4_3_1: 'Whakapanu Island', G4_3_2: 'Singing Caverns', G4_4_1: 'Eye of Hinekora', G4_4_2: 'Halls of the Dead',
    G4_4_3: 'Trial of the Ancestors', G4_5_1: 'Abandoned Prison', G4_5_2: 'Solitary Confinement', G4_7: 'Shrike Island', G4_8a: 'Arastas', G4_8b: 'Arastas', G4_10: 'The Excavation', G4_11_1a: 'Ngakanu', G4_11_1b: 'Ngakanu',
    G4_11_2: 'Heart of the Tribe', G4_13: 'Plunder’s Point',
    G5_1: 'Oriath Harbour', G5_town: 'The Hideaway', G5_2: 'Slums of Theopolis', G5_3_1: 'The Cisterns', G5_4: 'Den of Pleasure', G5_5: 'Plaza of Patrons', G5_6: 'The Grand Arena', G5_7: 'Eternal Pantheon', G5_8_1: 'The Hallowed Tombs',
    G5_8_2: 'Blighted Crypt', G5_9: 'Gardens of Cecilia', G5_10: 'Fallen Estates', G5_11: 'Estate of the High Templar', G5_12: 'The Undercroft', G5_13: 'Cradle of the Nine', G5_14: 'The Procession Hall', G5_15: 'Noble Terraces', G5_16: 'Square of the Saviour',
    G6_town: 'All That Remains', G6_1: 'Corrupted Expanse', G6_2: 'Asala’s Dream', G6_3: 'Doryani’s Dream', G6_4: 'Tavakai’s Dream', G6_5: 'Oriana’s Dream', G6_6_1: 'Domain of the Beast', G6_6_2: 'Nexus of Nightmare', G_Endgame_Town: 'The Ziggurat Refuge',
  };
  /** Andere Fassungen desselben Gebiets während einer Quest */
  const SAME = { G2_3a: 'G2_3', G2_3s: 'G2_3', G2_8a: 'G2_8' };
  /** Stopps in der Reihenfolge des ersten Besuchs (ohne Städte: dorthin schicken die Schritte) */
  const ORDER = ['G1_1', 'G1_2', 'G1_4', 'G1_5', 'G1_6', 'G1_7', 'G1_9', 'G1_8', 'G1_11', 'G1_13_1', 'G1_12', 'G1_13_2', 'G1_14', 'G1_15',
    'G2_1', 'G2_10_1', 'G2_10_2', 'G2_2', 'G2_3', 'G2_5_1', 'G2_5_2', 'G2_4_1', 'G2_4_2', 'G2_4_3', 'G2_6', 'G2_7', 'G2_8', 'G2_9_1', 'G2_9_2', 'G2_12',
    'G3_1', 'G3_3', 'G3_4', 'G3_2_1', 'G3_5', 'G3_10_Airlock', 'G3_6_1', 'G3_6_2', 'G3_2_2', 'G3_7', 'G3_8', 'G3_11', 'G3_12', 'G3_14', 'G3_16', 'G3_17',
    'G4_1_1', 'G4_1_2', 'G4_2_1', 'G4_2_2', 'G4_3_1', 'G4_3_2', 'G4_5_1', 'G4_5_2', 'G4_7', 'G4_4_1', 'G4_4_2', 'G4_4_3', 'G4_8b', 'G4_10', 'G4_11_1b', 'G4_11_2',
    'G5_1', 'G5_2', 'G5_3_1', 'G5_5', 'G5_7', 'G5_8_1', 'G5_6', 'G5_9', 'G5_10', 'G5_11', 'G5_8_2', 'G5_12', 'G5_4', 'G5_13', 'G5_14', 'G5_15', 'G5_16',
    'G6_1', 'G6_2', 'G6_3', 'G6_4', 'G6_5', 'G6_6_1', 'G6_6_2', 'G_Endgame_Town'];
  /** Innerhalb dieser Abschnitte [erster, letzter Stopp] ist die Reihenfolge frei: hier gilt nichts als ausgelassen, bis man weiter ist */
  const FREE = [['G1_5', 'G1_6'], ['G1_9', 'G1_8'], ['G1_13_1', 'G1_12'], ['G2_5_1', 'G2_7'], ['G3_2_1', 'G3_7'], ['G4_1_1', 'G4_4_3'], ['G5_7', 'G5_8_2'], ['G6_2', 'G6_4']].map((p) => p.map((id) => ORDER.indexOf(id)));
  /** Nur im Vorbeigehen nötig (Wegpunkt): fällt weg, sobald man weiter ist */
  const SOFT = new Set(['G3_10_Airlock']);
  /** Abschnitt eines Stopps (Nummer in ORDER); alles außerhalb von FREE ist sein eigener */
  const part = (i) => FREE.find(([a, b]) => i >= a && i <= b)?.[0] ?? i;

  /* Schritte: [Deutsch, English, {need: erst, wenn man dort war, till: nur, bis man dort war, b: nur, solange dieser Bonus offen ist}] */
  const PORTAL = ['Portal zurück ins Lager.', 'Portal back to town.'];
  const STEPS = {
    G1_1: [['Am Ende The Bloated Miller töten, dahinter liegt das Lager.', 'Kill The Bloated Miller at the end, the camp is right behind.']],
    G1_town: [
      ['Renly: Gem abholen.', 'Renly: take the gem.', { till: 'G1_4' }],
      ['Renly: Runed Spikes anfertigen lassen, dann per Wegpunkt zurück nach The Grelwood.', 'Renly: have the Runed Spikes made, then take the waypoint back to The Grelwood.', { need: 'G1_5', till: 'G1_6' }],
      ['Finn: einen Charm aussuchen.', 'Finn: pick a charm.', { need: 'G1_12', till: 'G2_1' }],
      ['Leitis: Gem abholen.', 'Leitis: take the gem.', { need: 'G1_15', till: 'G2_1' }],
      ['The Hooded One ansprechen, dann weiter in Akt 2.', 'Talk to The Hooded One, then on to act 2.', { need: 'G1_15', till: 'G2_1' }]],
    G1_2: [['Truhe im Mysterious Campsite: ein Gem.', 'Stash in the Mysterious Campsite: a gem.', { till: 'G1_4' }]],
    G1_3: [['Freiwillig: The Devourer töten, danach gibt Renly eine Belohnung.', 'Optional: kill The Devourer, Renly has a reward for it.']],
    G1_4: [
      ['Den leuchtenden Wurzeln zum Tree of Souls folgen und mit Una sprechen.', 'Follow the glowing roots to the Tree of Souls and talk to Una.', { till: 'G1_5' }],
      ['Flussaufwärts liegt The Red Vale.', 'The Red Vale is upstream along the river.', { till: 'G1_5' }],
      ['Am Baum die 3 Runic Seals zerstören.', 'Break the 3 Runic Seals at the tree.', { need: 'G1_5', till: 'G1_7' }],
      ['Den Pilzen nach The Grim Tangle folgen.', 'Follow the mushrooms to The Grim Tangle.', { need: 'G1_5', till: 'G1_6' }]],
    G1_5: [['Die 3 Obelisken benutzen, beim letzten kommt The Rust King.', 'Use the 3 obelisks, The Rust King comes at the last one.'], ['Danach ins Lager zu Renly.', 'Then go to Renly in town.']],
    G1_6: [['Una öffnet den zugewachsenen Weg.', 'Una clears the roots that block the way.'], ['Den Särgen zum Cemetery of the Eternals folgen.', 'Follow the caskets to the Cemetery of the Eternals.']],
    G1_7: [
      ['Schlüsselteile aus Tomb of the Consort und Mausoleum of the Praetor holen.', 'Get the key pieces from the Tomb of the Consort and the Mausoleum of the Praetor.', { till: 'G1_11' }],
      ['Mit beiden Teilen das Tor öffnen und Lachlann töten.', 'With both pieces open the gate and kill Lachlann.', { till: 'G1_11' }]],
    G1_8: [['Draven töten und das Schlüsselteil mitnehmen, dann zurück zum Friedhof.', 'Kill Draven and take the key piece, then back to the cemetery.']],
    G1_9: [['Asinia töten und das Schlüsselteil mitnehmen, dann zurück zum Friedhof.', 'Kill Asinia and take the key piece, then back to the cemetery.']],
    G1_11: [['Die Blutspuren führen zu The Crowbell.', 'The blood trails lead to The Crowbell.', { b: 'crowbell' }], ['Von hier geht es nach Freythorn (am Rand) und in die Ogham Farmlands.', 'From here you reach Freythorn (along the edge) and the Ogham Farmlands.']],
    G1_12: [PORTAL],
    G1_13_1: [['Unas Haus suchen, danach weiter ins Ogham Village.', 'Find Una’s home, then go on to Ogham Village.']],
    G1_13_2: [['The Executioner töten und Leitis befreien.', 'Kill The Executioner and free Leitis.'], ['Die gepflasterte Straße führt zur Werkstatt mit den Smithing Tools.', 'The paved road leads to the workshop with the Smithing Tools.', { b: 'tools' }]],
    G1_14: [['Weiter nach Ogham Manor.', 'Go on to Ogham Manor.']],
    G1_15: [['Candlemass ist im 1. Stockwerk.', 'Candlemass is on floor 1.', { b: 'candlemass' }], ['Im 3. Stockwerk Count Geonor töten, dann Portal ins Lager.', 'Kill Count Geonor on floor 3, then portal to town.']],

    G2_1: [['Rathbreaker töten, dann weiter zur Karawane.', 'Kill Rathbreaker, then go on to the caravan.'], ['Zarka am Anfang gibt dir ein Gem.', 'Zarka at the start has a gem for you.']],
    G2_town: [
      ['Mit Asala sprechen, dann auf der Desert Map nach Mawdun Quarry.', 'Talk to Asala, then take the Desert Map to Mawdun Quarry.', { till: 'G2_10_1' }],
      ['Mit Risu sprechen, dann nach Traitor’s Passage.', 'Talk to Risu, then go to Traitor’s Passage.', { need: 'G2_10_2', till: 'G2_2' }],
      ['Zarka: Gem abholen.', 'Zarka: take the gem.', { need: 'G2_3', till: 'G2_5_1' }],
      ['Zarka: Stoßzähne aus den Bone Pits abgeben.', 'Zarka: hand in the tusks from The Bone Pits.', { need: 'G2_5_2', till: 'G2_6' }],
      ['Zarka: Essence of Water aus den Buried Shrines abgeben.', 'Zarka: hand in the Essence of Water from the Buried Shrines.', { need: 'G2_4_3', till: 'G2_7' }],
      ['Zarka: Rubin abgeben, das Horn nehmen. Dann auf der Karte nach Traitor’s Passage und vorn das Horn blasen.', 'Zarka: hand in the ruby, take the horn. Then go to Traitor’s Passage on the map and sound the horn at the front.', { need: 'G2_7', till: 'G2_8' }],
      ['Trial of the Sekhemas, sobald du den Schlüssel von Balbala hast.', 'Trial of the Sekhemas, once you have the key from Balbala.', { need: 'G2_2', b: 'sekhemas' }],
      ['Dreadnought betreten.', 'Board the Dreadnought.', { need: 'G2_9_2', till: 'G2_12' }],
      ['Vorn mit The Hooded One sprechen, dann bringt dich Asala nach Sandswept Marsh.', 'Talk to The Hooded One at the front, then Asala takes you to Sandswept Marsh.', { need: 'G2_12', till: 'G3_1' }]],
    G2_10_1: [['Weiter zur Mawdun Mine.', 'Go on to the Mawdun Mine.']],
    G2_10_2: [['Den Schienen folgen und Rudja töten.', 'Follow the rails and kill Rudja.'], ['Risu aus dem Käfig befreien, dann Portal ins Lager.', 'Free Risu from the cage, then portal to town.']],
    G2_2: [
      ['An der Gabelung führt die Seite ohne Pergament zu The Halani Gates.', 'At the fork, the side without parchment leads to The Halani Gates.', { till: 'G2_3' }],
      ['Die Seite mit Pergament führt zu Balbala, dem Schlüssel für die Prüfung.', 'The side with parchment leads to Balbala, who has the key for the trial.', { b: 'sekhemas' }],
      ['Vorn auf der Karawane das Horn blasen, dann mit Asala sprechen.', 'Sound the horn at the front of the caravan, then talk to Asala.', { need: 'G2_7', till: 'G2_8' }]],
    G2_3: [['Asala öffnet die Tore. Jamanra besiegen.', 'Asala opens the gates. Defeat Jamanra.'], ['Die Treppe hinunter bis zum Checkpoint, dann Portal ins Lager.', 'Down the stairs to the checkpoint, then portal to town.']],
    G2_5_1: [['Weiter zu The Bone Pits.', 'Go on to The Bone Pits.']],
    G2_5_2: [['Hyänen töten, bis das Sun Clan Relic fällt (für das Valley of the Titans).', 'Kill hyenas until the Sun Clan Relic drops (for the Valley of the Titans).', { b: 'relics' }], ['Ekbab und Iktab töten, Stoßzähne mitnehmen, dann Portal ins Lager.', 'Kill Ekbab and Iktab, take the tusks, then portal to town.']],
    G2_4_1: [['Schlangen töten, bis das Kabala Clan Relic fällt (für das Valley of the Titans).', 'Kill snakes until the Kabala Clan Relic drops (for the Valley of the Titans).', { b: 'relics' }], ['Weiter zu The Lost City.', 'Go on to The Lost City.']],
    G2_4_2: [['Weiter zu den Buried Shrines.', 'Go on to the Buried Shrines.']],
    G2_4_3: [['Im Heart of Keth Azarian töten.', 'Kill Azarian in the Heart of Keth.'], ['Bei der Wassergöttin erst die Glut, dann die Essence of Water nehmen. Portal ins Lager.', 'At the Water Goddess take the cinders, then the Essence of Water. Portal to town.']],
    G2_6: [['Das Siegel am Ende jeder der 3 Schluchten benutzen, dann zu The Titan Grotto.', 'Use the seal at the end of each of the 3 canyons, then go to The Titan Grotto.', { till: 'G2_7' }]],
    G2_7: [['Zalmarath töten und den Rubin mitnehmen, dann Portal ins Lager.', 'Kill Zalmarath and take the ruby, then portal to town.']],
    G2_8: [['Der Final Letter liegt bei einem toten Dekhara nahe den Türmen.', 'The Final Letter is at a dead dekhara near the towers.', { b: 'letter' }], ['Weiter zum Path of Mourning.', 'Go on to the Path of Mourning.']],
    G2_9_1: [['Weiter zu The Spires of Deshar.', 'Go on to The Spires of Deshar.']],
    G2_9_2: [['Ganz hinten Tor Gul töten, dann Portal ins Lager.', 'Kill Tor Gul at the far end, then portal to town.']],
    G2_12: [['Jamanra, the Abomination besiegen, mit Asala sprechen, dann Portal ins Lager.', 'Defeat Jamanra, the Abomination, talk to Asala, then portal to town.']],
    G2_13: [],
    Abyss_Intro: [['Führt zu The Well of Souls. Für die Kampagne nicht nötig.', 'Leads to The Well of Souls. Not needed for the campaign.']],
    Abyss_Hub: [['Hier deckst du Desecrated-Mods auf. Du kannst jederzeit wiederkommen.', 'Desecrated modifiers are revealed here. You can come back any time.']],

    G3_1: [['Weiter zum Ziggurat Encampment.', 'Go on to the Ziggurat Encampment.']],
    G3_town: [
      ['Oben hinaus zu den Jungle Ruins.', 'Take the top exit to the Jungle Ruins.', { till: 'G3_3' }],
      ['The Trial of Chaos, sobald du das Inscribed Ultimatum hast. Geht auch später.', 'The Trial of Chaos, once you have the Inscribed Ultimatum. It can wait.', { need: 'G3_5', b: 'chaos' }],
      ['Servi: den Speer abgeben.', 'Servi: hand in the spear.', { need: 'G3_7', till: 'G3_12' }],
      ['Die Treppe hinunter zu Alva: The Drowned City.', 'Down the stairs to Alva: The Drowned City.', { need: 'G3_7', till: 'G3_8' }],
      ['Die Treppe hinunter, durch die Tür hinter Alva: Temple of Kopec.', 'Down the stairs, through the door behind Alva: Temple of Kopec.', { need: 'G3_11', till: 'G3_12' }],
      ['Durch das Portal, dann die Treppe hinunter: Utzaal.', 'Through the gateway, then down the stairs: Utzaal.', { need: 'G3_12', till: 'G3_14' }],
      ['Mit Doryani, dann mit Alva sprechen: weiter nach Kingsmarch.', 'Talk to Doryani, then Alva: on to Kingsmarch.', { need: 'G3_17', till: 'G4_town' }]],
    G3_3: [
      ['Die Schlangen zeigen den Weg zu The Venom Crypts.', 'The snakes show the way to The Venom Crypts.', { till: 'G3_4' }],
      ['Weiter zu den Infested Barrens.', 'Go on to the Infested Barrens.', { till: 'G3_2_1' }],
      ['Large Soul Core auf den Stone Altar legen, dann zu The Matlan Waterways.', 'Put the Large Soul Core on the Stone Altar, then go to The Matlan Waterways.', { need: 'G3_6_2', till: 'G3_2_2' }]],
    G3_4: [['Zurück durch den Ausgang in die Jungle Ruins.', 'Leave through the exit, back to the Jungle Ruins.']],
    G3_2_1: [['Weiter zu den Chimeral Wetlands.', 'Go on to the Chimeral Wetlands.']],
    G3_5: [['Den Wegpunkt in The Temple of Chaos holen.', 'Touch the waypoint in The Temple of Chaos.', { till: 'G3_10_Airlock' }], ['Xyclucian (Chimera) töten: das Inscribed Ultimatum ist der Schlüssel zur Prüfung.', 'Kill Xyclucian (the Chimera): the Inscribed Ultimatum is the key to the trial.', { b: 'chaos' }], ['Weiter zu Jiquani’s Machinarium.', 'Go on to Jiquani’s Machinarium.', { till: 'G3_6_1' }]],
    G3_10_Airlock: [['Mit dem Inscribed Ultimatum startest du hier die Prüfung. Geht auch später.', 'With the Inscribed Ultimatum you start the trial here. It can wait.', { b: 'chaos' }]],
    G3_10: [],
    G3_6_1: [['Mit Soul Cores den Ausgang zu Jiquani’s Sanctum öffnen.', 'Open the exit to Jiquani’s Sanctum with Soul Cores.']],
    G3_6_2: [['In beide Generatoren einen Soul Core einsetzen.', 'Put a Soul Core into each of the 2 generators.'], ['Am Anfang Zicoatl töten und den Large Soul Core nehmen, dann per Wegpunkt in die Jungle Ruins.', 'Back at the start kill Zicoatl and take the Large Soul Core, then waypoint to the Jungle Ruins.']],
    G3_2_2: [['Ganz am Ende den Mechanismus benutzen, dann zu The Azak Bog.', 'Use the mechanism at the very end, then go to The Azak Bog.']],
    G3_7: [PORTAL],
    G3_8: [['Weiter zum Apex of Filth.', 'Go on to the Apex of Filth.'], ['The Molten Vault ist auch hier (Reforging Bench).', 'The Molten Vault is here too (Reforging Bench).', { b: 'mektul' }]],
    G3_9: [],
    G3_11: [['The Queen of Filth töten und das Idol mitnehmen, dann Portal ins Lager.', 'Kill The Queen of Filth and take the idol, then portal to town.']],
    G3_12: [['Der Weg nach oben liegt in einer Ecke. Oben Ketzuli töten.', 'The way up is in a corner. Kill Ketzuli at the top.'], ['Mit Alva sprechen, dann zurück ins Lager.', 'Talk to Alva, then back to town.']],
    G3_14: [['Vaal Goliaths töten, bis das Sacrificial Heart fällt (für den Altar in Aggorat).', 'Kill Vaal Goliaths until the Sacrificial Heart drops (for the altar in Aggorat).', { b: 'heart' }], ['Der gepflasterten Straße folgen, Viper töten, dann nach Aggorat.', 'Follow the paved road, kill Viper, then go to Aggorat.']],
    G3_16: [['Weiter zu The Black Chambers.', 'Go on to The Black Chambers.']],
    G3_17: [['Doryani besiegen, dann Portal ins Lager.', 'Defeat Doryani, then portal to town.']],

    G4_town: [
      ['Mit Doryani, Alva und Rog sprechen und die Boat Charter nehmen.', 'Talk to Doryani, Alva and Rog and take the Boat Charter.', { till: 'G4_1_1' }],
      ['Makoru fährt dich zu den Inseln. Die Reihenfolge ist frei.', 'Makoru sails you to the islands, in any order you like.', { till: 'G4_8b' }],
      ['Dannig: Verisium Spikes anfertigen lassen, dann zurück nach Journey’s End.', 'Dannig: have the Verisium Spikes made, then back to Journey’s End.', { need: 'G4_2_2', b: 'omniphobia', till: 'G4_8b' }],
      ['Mit allen Waffenteilen zu The Hooded One, dann nach Arastas.', 'With all weapon pieces talk to The Hooded One, then go to Arastas.', { need: 'G4_4_3', till: 'G4_8b' }],
      ['Weiter nach Ngakanu.', 'Go on to Ngakanu.', { need: 'G4_10', till: 'G4_11_1b' }],
      ['Mit The Hooded One, dann mit Makoru sprechen: weiter nach Oriath.', 'Talk to The Hooded One, then Makoru: on to Oriath.', { need: 'G4_11_2', till: 'G5_1' }]],
    // Kartenstücke: freiwillige Quest „The Runeseeker“ → Verisium Anvil. Bewusst Schritte ohne Kästchen, zum Abhaken sind nur dauerhafte Boni
    G4_1_1: [['Kartenstück holen: toter Seemann am Wrecked Boat (freiwillig).', 'Get the map piece: dead sailor at the Wrecked Boat (optional).', { b: 'anvil' }], ['Weiter zu den Volcanic Warrens.', 'Go on to the Volcanic Warrens.']],
    G4_1_2: [['Der Lava aufwärts folgen und Krutog töten.', 'Follow the lava upstream and kill Krutog.'], ['Matiki aus dem Käfig befreien, dann ist der Weg zum Eye of Hinekora frei.', 'Free Matiki from the cage, that opens the way to the Eye of Hinekora.', { till: 'G4_4_1' }]],
    G4_2_1: [['Kartenstück holen: Dead Man’s Chest im Smuggler’s Stash (freiwillig).', 'Get the map piece: Dead Man’s Chest in the Smuggler’s Stash (optional).', { b: 'anvil' }], ['Am Strand entlang nach Journey’s End.', 'Follow the beach to Journey’s End.']],
    G4_2_2: [['Mit Tujen sprechen, Captain Hartlin töten, Verisium mitnehmen. Dannig in Kingsmarch macht daraus Verisium Spikes.', 'Talk to Tujen, kill Captain Hartlin, take the Verisium. Dannig in Kingsmarch turns it into Verisium Spikes.', { b: 'omniphobia' }], ['Zurück hier mit Freya sprechen und die Spikes in die Totems stecken.', 'Back here talk to Freya and drive the spikes into the totems.', { b: 'omniphobia' }]],
    G4_3_1: [['Kartenstück holen: Petrified Pirate anklicken (freiwillig).', 'Get the map piece: click the Petrified Pirate (optional).', { b: 'anvil' }], ['Weiter zu den Singing Caverns.', 'Go on to the Singing Caverns.']],
    G4_3_2: [['Dem Gesang folgen und Diamora töten.', 'Follow the singing and kill Diamora.']],
    G4_5_1: [['Weiter zu Solitary Confinement.', 'Go on to Solitary Confinement.']],
    G4_5_2: [['An der Meerseite entlang, dann The Prisoner töten.', 'Follow the sea side, then kill The Prisoner.']],
    G4_7: [['Kartenstück holen: Impaled Karui am Corpse Nest (freiwillig).', 'Get the map piece: Impaled Karui at the Corpse Nest (optional).', { b: 'anvil' }], ['Die Insel ist eine Spirale. Am Ende Scourge of the Skies töten.', 'The island is a spiral. Kill Scourge of the Skies at the end.']],
    G4_4_1: [['Matiki am Brunnen ansprechen, dann die 3 Prüfungen schaffen.', 'Talk to Matiki at the well, then pass the 3 tests.'], ['Die Silent Hall liegt am Rand.', 'The Silent Hall is at the edge.', { b: 'silent' }]],
    G4_4_2: [['Die 3 Prüfungen schaffen, dann gegen Yama the White.', 'Pass the 3 tests, then face Yama the White.']],
    G4_4_3: [PORTAL],
    G4_8a: [['Hier gibt es noch nichts zu tun. Die Geschichte führt dich nach den Inseln wieder her.', 'Nothing to do here yet. The story brings you back after the islands.']],
    G4_8b: [['Lorandis folgen und den Schild zerstören, dann Torvian töten.', 'Follow Lorandis and destroy the shield, then kill Torvian.']],
    G4_10: [['Benedictus töten und die Grabungsstätte betreten, dann Portal ins Lager.', 'Kill Benedictus and enter the site, then portal to town.']],
    G4_11_1a: [['Kaimana nimmt hier die Shark Fin an.', 'Kaimana takes the Shark Fin here.', { need: 'G4_3_1', b: 'shark' }]],
    G4_11_1b: [['Weiter zu Heart of the Tribe.', 'Go on to the Heart of the Tribe.']],
    G4_11_2: [['Tavakai besiegen und mit ihm sprechen, dann Portal ins Lager.', 'Defeat Tavakai and talk to him, then portal to town.']],
    G4_13: [['Freiwillig, für die Story nicht nötig.', 'Optional, not needed for the story.']],

    G5_1: [['Den Stranded Man befreien und mit ihm sprechen.', 'Free the Stranded Man and talk to him.'], ['Dem Wasser folgen, Odyg töten, dann nach The Hideaway.', 'Follow the water, kill Odyg, then go to The Hideaway.']],
    G5_town: [
      ['Elwynian nach dem Brunnen fragen, dann in die Slums of Theopolis.', 'Ask Elwynian about the well, then go to the Slums of Theopolis.', { till: 'G5_3_1' }],
      ['Per Wegpunkt weiter zu den Gardens of Cecilia.', 'Take the waypoint to the Gardens of Cecilia.', { need: 'G5_6', till: 'G5_10' }],
      ['Elwynian: Gem für die Blighted Crypt abholen.', 'Elwynian: take the gem for the Blighted Crypt.', { need: 'G5_8_2', till: 'G5_13' }]],
    G5_2: [['The Cisterns liegen am Rand.', 'The Cisterns are at the edge.']],
    G5_3_1: [['Ganz hinten The Vermin Lord töten, dann zur Plaza of Patrons.', 'Kill The Vermin Lord at the far end, then go to the Plaza of Patrons.']],
    G5_5: [['Cedrus rufen und mit ihm sprechen.', 'Summon Cedrus and talk to him.', { till: 'G5_7' }], ['Die Statuen führen zu The Grand Arena: Wegpunkt holen.', 'The statues lead to The Grand Arena: touch the waypoint.', { till: 'G5_6' }], ['Weiter zum Eternal Pantheon.', 'Go on to the Eternal Pantheon.', { till: 'G5_7' }]],
    G5_6: [['Das Gebiet ist eine Spirale, Thrax wartet am Ende.', 'The zone is a spiral, Thrax waits at the end.', { b: 'thrax' }], PORTAL],
    G5_7: [['Am Tor in der hinteren Ecke Innocence befreien, dann zu The Hallowed Tombs.', 'Free Innocence at the gate in the far corner, then go to The Hallowed Tombs.']],
    G5_8_1: [['Die Wegpunkte in der Blighted Crypt und den Gardens of Cecilia holen.', 'Touch the waypoints in the Blighted Crypt and the Gardens of Cecilia.'], ['Dann per Wegpunkt zu The Grand Arena.', 'Then take the waypoint to The Grand Arena.', { b: 'thrax' }]],
    G5_8_2: [['Der Plagued Core liegt am Rand: Schwärme besiegen, dann den Boss.', 'The Plagued Core is at the edge: clear the swarms, then the boss.', { b: 'blight' }]],
    G5_9: [['Die Fallen Estates liegen am Rand.', 'The Fallen Estates are at the edge.']],
    G5_10: [['Bis zum Tor gehen und mit Cedrus sprechen, dann ins Estate of the High Templar.', 'Reach the gate and talk to Cedrus, then go to the Estate of the High Templar.']],
    G5_11: [['Die 4 Büsten finden, 2 pro Stockwerk.', 'Find the 4 busts, 2 on each floor.'], ['In der Dining Hall aufstellen, Siro töten, dann zu The Undercroft.', 'Put them up in the Dining Hall, kill Siro, then go to The Undercroft.']],
    G5_12: [['Die Klappe nahe dem Anfang führt zum Den of Pleasure.', 'The panel near the start leads to the Den of Pleasure.', { b: 'armando' }], ['Weiter zu Cradle of the Nine.', 'Go on to the Cradle of the Nine.']],
    G5_4: [['Armando ist am Rand. Danach denselben Weg zurück.', 'Armando is at the edge. Then go back the way you came.']],
    G5_13: [['Die Zeremonie ansehen, hinuntergehen und mit Essie sprechen.', 'Watch the ceremony, go down and talk to Essie.'], ['Paulius töten, den Sarkophag ansehen, mit Innocence sprechen.', 'Kill Paulius, look at the sarcophagus, talk to Innocence.']],
    G5_14: [['Nero töten, dann zu den Noble Terraces.', 'Kill Nero, then go to the Noble Terraces.']],
    G5_15: [['Magnus töten und den Hebel benutzen.', 'Kill Magnus and use the lever.']],
    G5_16: [['Lumerius töten, dann weiter in Akt 6.', 'Kill Lumerius, then on to act 6.']],

    G6_town: [['Die Beute von Lumerius nehmen und mit The Hooded One sprechen.', 'Take the loot of Lumerius and talk to The Hooded One.', { till: 'G6_1' }], ['Weiter zur Corrupted Expanse.', 'Go on to the Corrupted Expanse.']],
    G6_1: [['Asala, Doryani und Tavakai aus ihren Träumen befreien, Reihenfolge frei.', 'Free Asala, Doryani and Tavakai from their dreams, in any order.', { till: 'G6_5' }], ['Sind alle drei frei: mit The Hooded One zu Oriana’s Dream.', 'With all three free: The Hooded One, then Oriana’s Dream.', { till: 'G6_5' }]],
    G6_2: [['Asala besiegen, den Kokon öffnen und mit ihr sprechen, dann zurück.', 'Defeat Asala, open the cocoon and talk to her, then go back.']],
    G6_3: [['Doryani besiegen, den Kokon öffnen und mit ihm sprechen, dann zurück.', 'Defeat Doryani, open the cocoon and talk to him, then go back.']],
    G6_4: [['Tavakai besiegen, den Kokon öffnen und mit ihm sprechen, dann zurück.', 'Defeat Tavakai, open the cocoon and talk to him, then go back.']],
    G6_5: [['Weiter zu Domain of the Beast.', 'Go on to the Domain of the Beast.']],
    G6_6_1: [['Weiter zu Nexus of Nightmare.', 'Go on to the Nexus of Nightmare.']],
    G6_6_2: [['The Beast töten, dann bringt dich Doryani nach The Ziggurat Refuge.', 'Kill The Beast, then Doryani takes you to The Ziggurat Refuge.']],
    G_Endgame_Town: [['Mit Doryani sprechen, bis die Quest fertig ist, und das Buch benutzen.', 'Talk to Doryani until the quest is done and use the book.', { b: 'doryani' }]],
  };
  const real = (id) => SAME[id] || id;
  const act = (id) => (id === 'G_Endgame_Town' ? 6 : id.startsWith('Abyss_') ? 2 : +(/^G(\d+)_/.exec(id)?.[1] || 0));
  return { NAMES, ORDER, SOFT, part, STEPS, real, act, town: (id) => /town$/i.test(id) };
})();
