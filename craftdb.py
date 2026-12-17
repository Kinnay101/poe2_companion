"""Mod-Daten fürs Crafting.

Die Spieldateien von PoE2 enthalten keine echten Gewichtungen (RePoE: überall 1).
poe2db zeigt pro Item-Klasse alle Mods mit Stufe, Item-Level und Gewichtung – die
Seite liefert sie als JSON im Skript (`new ModsView({...})`). Eine Seite wird erst
geladen, wenn sie gebraucht wird, und einen Tag zwischengespeichert.
"""

import html
import json
import re
import threading
import time
import urllib.request
from pathlib import Path
from statistics import median

URL = "https://poe2db.tw/us/{page}"
HEADERS = {"User-Agent": "PoE2-Companion/1.0 (private tool)"}
TTL = 24 * 3600
VERSION = 9
# Mod-Pools, die nur mit einer gesockelten Spezial-Rune rollen (poe2db: „Can roll … modifiers“): Katla's Gloom (decay),
# Kolr's Hunt (marksman), Medved's Tending (soul), Thrud's Might (destruction), Uhtred's Sidereus (chronomancy), Vorana's Carnage (berserking).
# poe2db hat dafür keine Gewichtung (überall 1) → Annahme 1000 pro Stufe (wie craftofexile).
RUNE_POOLS = ("decay", "marksman", "soul", "destruction", "chronomancy", "berserking")
RUNE_WEIGHT = 1000
# Desecrated (nur per Desecrate/Knochen, poe2db: keine Gewichtung → Annahme 1000 pro Stufe) und
# Corrupted (Vaal-Verzauberungen; im Spiel alle gleich wahrscheinlich, Feld 1 = 5 „Verzauberung“).
# corruption_upgrade = verbesserte Verzauberungen (nur per Orb of Sacrifice, Feld 1 = 6, Gewicht 0 = rollt nie zufällig),
# breach_otherworldly = Otherworldly-Mods (nur per Altered Collarbone beim Aufdecken, Gewichtung fehlt → 1000).
# bloodmark (1.0, Liga Conquerors of Wraeclast) = „of Blood“-Suffixe per Bloodvial (ersetzt einen Suffix nach Wahl), Gewichtung fehlt → 1000.
SPECIAL_POOLS = {"desecrated": 1000, "corrupted": 100, "corruption_upgrade": 0, "breach_otherworldly": 1000, "bloodmark": 1000}
# Genesis Tree (Breach, Wombgifts): Minion-/Caster-Mods, die nur auf dort „geborenen“ Ringen und Gürteln vorkommen – normale Währung
# würfelt sie nicht. poe2db hat keine Gewichtung (überall 1) → Annahme 1000 pro Stufe.
GENESIS_POOLS = {"breach_minion": 1000, "breach_caster": 1000}
# Für den Datencheck: Mod-Pools auf den poe2db-Seiten. USED = eingebaut, KNOWN = bekannt (Stand 1.0), aber nicht benutzt.
# Taucht nach einem Patch ein anderer Pool mit Inhalt auf, meldet der Datencheck ihn als neu.
USED_POOLS = {"normal", "essence", "perfect_essence", "liquid", *RUNE_POOLS, *SPECIAL_POOLS, *GENESIS_POOLS}
KNOWN_POOLS = {"socketable", "bonded"}
META_KEYS = {"baseitem", "config", "gen", "opt", "ids"}
INDEX_URL = "https://poe2db.tw/us/Modifiers"
INDEX_LINK = re.compile(r'href="/us/([A-Za-z0-9_\-]+)#ModifiersCalc"')

# Seiten von poe2db (Modifiers → „ModifiersCalc“), gruppiert für die Auswahl
PAGES = {
    "weapon": ["Claws", "Daggers", "Wands", "One_Hand_Swords", "One_Hand_Axes", "One_Hand_Maces", "Sceptres", "Spears",
               "Flails", "Bows", "Staves", "Two_Hand_Swords", "Two_Hand_Axes", "Two_Hand_Maces", "Quarterstaves",
               "Crossbows", "Traps", "Talismans"],
    "offhand": ["Quivers", "Tower_Shields", "Targes", "Crest_Shields", "Bucklers", "Foci"],   # Schilde seit 1.0 eigene Klassen (vorher Shields_str/_str_dex/_str_int)
    "armour": [f"{kind}_{attr}" for kind in ("Body_Armours", "Helmets", "Gloves", "Boots")
               for attr in ("str", "dex", "int", "str_dex", "str_int", "dex_int")] + ["Body_Armours_str_dex_int"],
    "jewellery": ["Amulets", "Rings", "Belts"],
    "jewel": ["Ruby", "Emerald", "Sapphire", "Diamond", "Time-Lost_Ruby", "Time-Lost_Emerald", "Time-Lost_Sapphire", "Time-Lost_Diamond"],
    "flask": ["Life_Flasks", "Mana_Flasks", "Charms"],
}
ALL_PAGES = {p for v in PAGES.values() for p in v}

# Fehlende Gewichtungen (poe2db: 1 statt z. B. 1000 – neue Klassen und neue/geänderte Mods seit 1.0) werden ergänzt, siehe fill_weights().
# REFS = verwandte Seiten, auf denen derselbe Mod oft eine Gewichtung hat (Gegenprobe: 77–100 % gleich); ANY_REFS = danach für alle.
_ONE, _TWO = ("One_Hand_Maces", "Spears"), ("Two_Hand_Maces", "Quarterstaves")
REFS = {
    **{p: _ONE for p in ("One_Hand_Swords", "One_Hand_Axes", "Claws", "Daggers", "Flails", "Traps")},
    **{p: _TWO for p in ("Two_Hand_Swords", "Two_Hand_Axes", "Talismans")},
    "Wands": ("Sceptres", "Foci"), "Staves": ("Sceptres", "Foci"),
    "Tower_Shields": ("Bucklers", "Body_Armours_str"), "Targes": ("Bucklers", "Body_Armours_str_dex"),
    "Crest_Shields": ("Bucklers", "Body_Armours_str_int"),
    "Body_Armours_str_dex_int": ("Body_Armours_str_int", "Body_Armours_str_dex", "Body_Armours_dex_int"),
}
ANY_REFS = ("Amulets", "Quivers")
DEFAULT_WEIGHT = 1000

# Schilde: poe2db mischt seit 1.0 die Attribut-Varianten (Evasion auf Crest Shields, niedrige Stufen fehlen). Welche Mods wirklich
# rollen, steht in den Spieldateien (RePoE: spawn_weights, der erste passende Tag des Grundtyps entscheidet) – an den vollständigen
# poe2db-Seiten geprüft: identische Listen.
REPOE_MODS = "https://repoe-fork.github.io/poe2/mods.json"
SHIELD_TAGS = {
    "Tower_Shields": {"str_armour", "str_shield", "shield", "armour", "default"},
    "Targes": {"str_dex_armour", "str_dex_shield", "shield", "armour", "default"},
    "Crest_Shields": {"str_int_armour", "str_int_shield", "shield", "armour", "default"},
}
SHIELD_TTL = 7 * 24 * 3600
TAGS = re.compile(r"<[^>]+>")
_lock = threading.Lock()


def _text(s: str) -> str:
    s = re.sub(r"<br\s*/?>", "\n", s or "", flags=re.I)  # Hybrid-Mods: Zeilen getrennt halten
    return html.unescape(TAGS.sub("", s)).replace("—", "–").strip()


def _tag(s: str) -> str:
    return html.unescape(TAGS.sub("", s or "")).strip()


def _int(v) -> int:
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return 0


def parse_page(body: str) -> dict:
    i = body.find("new ModsView(")
    if i < 0:
        raise ValueError("no mod data found on the page")
    data, _ = json.JSONDecoder().raw_decode(body, i + len("new ModsView("))
    if not isinstance(data, dict) or not data.get("normal"):
        raise ValueError("poe2db has no mod data for this item class (yet)")
    mods = []
    for m in data.get("normal") or []:
        gen = _int(m.get("ModGenerationTypeID"))
        if gen not in (1, 2):
            continue
        tags = [_tag(t) for t in m.get("mod_no") or []]
        mods.append([gen, _int(m.get("Level")), _int(m.get("DropChance")), "|".join(m.get("ModFamilyList") or []),
                     _text(m.get("str")).replace("\n", " / "), _text(m.get("Name")), tags])
    for pool in RUNE_POOLS:
        for m in data.get(pool) or []:
            gen = _int(m.get("ModGenerationTypeID"))
            if gen not in (1, 2):
                continue
            tags = [_tag(t) for t in m.get("mod_no") or []]
            w = _int(m.get("DropChance"))
            mods.append([gen, _int(m.get("Level")), w if w > 1 else RUNE_WEIGHT, "|".join(m.get("ModFamilyList") or []),
                         _text(m.get("str")).replace("\n", " / "), _text(m.get("Name")), tags, pool])
    for pool, default in SPECIAL_POOLS.items():
        for m in data.get(pool) or []:
            gen = _int(m.get("ModGenerationTypeID"))
            if pool == "corrupted":
                gen = 5
            elif pool == "corruption_upgrade":
                gen = 6
            elif gen not in (1, 2):
                continue
            tags = [_tag(t) for t in m.get("mod_no") or []]
            w = _int(m.get("DropChance"))
            mods.append([gen, _int(m.get("Level")), w if w > 1 and default else default, "|".join(m.get("ModFamilyList") or []),
                         _text(m.get("str")).replace("\n", " / "), _text(m.get("Name")), tags, pool])
    have = {(m[0], m[3], m[4]) for m in mods if len(m) < 8}
    for pool, default in GENESIS_POOLS.items():
        for m in data.get(pool) or []:
            gen = _int(m.get("ModGenerationTypeID"))
            row = [gen, _int(m.get("Level")), default, "|".join(m.get("ModFamilyList") or []),
                   _text(m.get("str")).replace("\n", " / "), _text(m.get("Name")), [_tag(t) for t in m.get("mod_no") or []], pool]
            if gen in (1, 2) and (gen, row[3], row[4]) not in have:   # manche rollen auf der Klasse auch normal → nicht doppelt
                mods.append(row)
    essences = []
    # 6. Feld: 1 = „entfernt zufälligen Mod, fügt garantierten hinzu“ (poe2db-Liste perfect_essence: Perfect, Corrupted Essences, Alloys)
    for p, lst in ((0, data.get("essence") or []), (1, data.get("perfect_essence") or [])):
        for m in lst:
            gen = _int(m.get("ModGenerationTypeID"))
            if gen in (1, 2):
                essences.append([gen, _int(m.get("Level")), "|".join(m.get("ModFamilyList") or []),
                                 _text(m.get("str")).replace("\n", " / "), _text(m.get("Name")),
                                 3 if _text(m.get("Name")) == "Essence of the Breach" else p])
    # Liquid Emotions (Juwelen): ersetzen einen zufälligen Mod durch einen garantierten Crafted-Mod (höchstens einer pro Item).
    # 2 = crafted, 3 = crafted + fractured (Contempt, ebenso Essence of the Breach). Eine Emotion kann zwei Fassungen haben (Präfix/Suffix).
    for m in data.get("liquid") or []:
        gen, name = _int(m.get("ModGenerationTypeID")), _text(m.get("Name"))
        if gen in (1, 2) and name:
            essences.append([gen, _int(m.get("Level")), "|".join(m.get("ModFamilyList") or []),
                             _text(m.get("str")).replace("\n", " / "), name, 3 if "Contempt" in name else 2])
    opt = data.get("opt") or {}
    pools = {k: len(v) for k, v in data.items() if k not in META_KEYS and isinstance(v, list) and v}
    return {"cls": opt.get("ItemClassesCode") or "", "mods": mods, "essences": essences, "pools": pools}


def spawnable(mods: dict, tags: set) -> list:
    """Präfixe/Suffixe aus RePoE mods.json, die auf einem Grundtyp mit diesen Tags rollen können (Form wie die poe2db-Zeilen)."""
    out = []
    for m in mods.values():
        if m.get("domain") != "item" or m.get("generation_type") not in ("prefix", "suffix") or m.get("is_essence_only"):
            continue
        if not next((w["weight"] for w in m.get("spawn_weights") or [] if w["tag"] in tags), 0):
            continue
        text = re.sub(r"\[(?:[^\]|]*\|)?([^\]]*)\]", r"\1", m.get("text") or "")
        text = re.sub(r"(?<=\d)-(?=\d)", "–", text).replace("\n", " / ")
        out.append([1 if m["generation_type"] == "prefix" else 2, m.get("required_level") or 1, 1, "|".join(m.get("groups") or []),
                    text, m.get("name") or "", [t.replace("_", " ").title() for t in m.get("implicit_tags") or []]])
    return out


_mod_id = lambda m: (m[0], m[1], m[3], m[5])   # derselbe Mod auf verschiedenen Seiten: Seite (Präfix/Suffix), Level, Familie, Name
_normal = lambda m: len(m) < 8 and m[0] in (1, 2)


def fill_weights(mods: list, refs: list) -> dict:
    """Ersetzt fehlende Gewichtungen (1). refs = Mod-Listen anderer Seiten (nur Zeilen mit echter Gewichtung).
    same = derselbe Mod auf einer verwandten Seite, fam = gleiche Mod-Familie und ähnliche Stufe, none = Annahme DEFAULT_WEIGHT.
    Gibt die Indizes der ergänzten Mods zurück. Gewicht 0 (Flasks/Charms) bleibt."""
    same, fam = {}, {}
    for r in [*refs, [m for m in mods if _normal(m) and m[2] > 1]]:
        for m in r:
            same.setdefault(_mod_id(m), m[2])
            fam.setdefault(m[3], []).append((m[1], m[2]))
    est = {"same": [], "fam": [], "none": []}
    for i, m in enumerate(mods):
        if not _normal(m) or m[2] != 1:
            continue
        near = fam.get(m[3])
        if _mod_id(m) in same:
            m[2], kind = same[_mod_id(m)], "same"
        elif near:
            lv = max((lv for lv, _ in near if lv <= m[1]), default=min(lv for lv, _ in near))
            m[2], kind = round(median(w for x, w in near if x == lv)), "fam"
        else:
            m[2], kind = DEFAULT_WEIGHT, "none"
        est[kind].append(i)
    return est


class CraftDB:
    def __init__(self, cache_dir: Path):
        self.dir = cache_dir
        self._refs = {}

    def _fetch(self, page: str) -> dict:
        req = urllib.request.Request(URL.format(page=page), headers=HEADERS)
        with urllib.request.urlopen(req, timeout=30) as resp:
            return parse_page(resp.read().decode("utf-8", "replace"))

    def _ref(self, page: str) -> list:
        """Mods einer anderen Seite mit echter Gewichtung – aus dem Cache, sonst einmal geladen; nicht erreichbar → leer."""
        if page not in self._refs:
            try:
                j = json.loads((self.dir / f"{page}.json").read_text(encoding="utf-8"))
                if j.get("v") != VERSION:
                    raise ValueError
            except (OSError, ValueError):
                try:
                    j = self._fetch(page)
                except Exception:
                    return []
            est = {i for v in (j.get("est") or {}).values() for i in v}
            self._refs[page] = [m for i, m in enumerate(j["mods"]) if _normal(m) and m[2] > 1 and i not in est]
        return self._refs[page]

    def _shield_mods(self, page: str) -> list | None:
        """Mod-Liste einer Schildart aus den Spieldateien (14 MB, höchstens einmal pro Woche; nur das Ergebnis wird gespeichert)."""
        file = self.dir / "_shields.json"
        try:
            j = json.loads(file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            j = {}
        if j.get("v") != VERSION or time.time() - j.get("checked", 0) > SHIELD_TTL:
            try:
                with urllib.request.urlopen(urllib.request.Request(REPOE_MODS, headers=HEADERS), timeout=60) as resp:
                    raw = json.loads(resp.read())
                new = {"v": VERSION, "checked": time.time(), "pages": {p: spawnable(raw, t) for p, t in SHIELD_TAGS.items()}}
                if all(new["pages"].values()):
                    j = new
                    self.dir.mkdir(parents=True, exist_ok=True)
                    file.write_text(json.dumps(j, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            except Exception:
                pass   # offline: alter Stand, sonst die Liste von poe2db
        return (j.get("pages") or {}).get(page)

    def _complete(self, page: str, out: dict):
        """Schild-Listen richtigstellen und fehlende Gewichtungen ergänzen."""
        refs = [self._ref(p) for p in (*REFS.get(page, ()), *ANY_REFS) if p != page]
        if page in SHIELD_TAGS:
            rows = self._shield_mods(page)
            out["fixed"] = bool(rows)
            if rows:
                known = {_mod_id(m): m for r in [*refs, [m for m in out["mods"] if _normal(m)]] for m in r}   # Text/Tags wie bei poe2db
                normal = [[*m[:4], *known.get(_mod_id(m), m)[4:7]] for m in rows]
                out["mods"] = normal + [m for m in out["mods"] if not _normal(m)]
        out["est"] = fill_weights(out["mods"], refs)

    def pages(self) -> dict:
        return {"groups": PAGES, "source": "poe2db.tw"}

    def mods(self, page: str, refresh=False) -> bytes:
        if page not in ALL_PAGES:
            raise KeyError(page)
        file = self.dir / f"{page}.json"
        with _lock:
            try:
                j = json.loads(file.read_text(encoding="utf-8"))
                if not refresh and j.get("v") == VERSION and time.time() - j.get("checked", 0) < TTL:
                    return file.read_bytes()
            except (OSError, ValueError):
                pass
            try:
                out = self._fetch(page)
                self._mark_empty(page, False)
                self._complete(page, out)
            except ValueError:
                self._mark_empty(page, True)   # Seite da, aber ohne Mods (1.0: Crest_Shields) → Datencheck meldet es
                if file.exists():
                    return file.read_bytes()
                raise
            except Exception:
                if file.exists():
                    return file.read_bytes()  # offline: alten Stand weiter benutzen
                raise
            out.update({"v": VERSION, "checked": time.time(), "page": page})
            self.dir.mkdir(parents=True, exist_ok=True)
            tmp = file.with_suffix(".tmp")
            tmp.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            tmp.replace(file)
            return file.read_bytes()

    def _mark_empty(self, page: str, empty: bool):
        """Merkt sich Seiten ohne Mod-Daten (für den Datencheck) in _empty.json."""
        file = self.dir / "_empty.json"
        try:
            j = json.loads(file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            j = {}
        if empty == (page in j):
            return
        if empty:
            j[page] = time.time()
        else:
            j.pop(page, None)
        self.dir.mkdir(parents=True, exist_ok=True)
        file.write_text(json.dumps(j), encoding="utf-8")

    def index(self) -> dict:
        """Seitenliste von poe2db (Modifiers → Links mit #ModifiersCalc), einmal am Tag. Offline: alter Stand."""
        file = self.dir / "_index.json"
        with _lock:
            try:
                j = json.loads(file.read_text(encoding="utf-8"))
                if time.time() - j.get("checked", 0) < TTL:
                    return j
            except (OSError, ValueError):
                j = None
            try:
                req = urllib.request.Request(INDEX_URL, headers=HEADERS)
                with urllib.request.urlopen(req, timeout=30) as resp:
                    pages = sorted(set(INDEX_LINK.findall(resp.read().decode("utf-8", "replace"))))
            except Exception as e:
                return dict(j or {}, error=f"poe2db nicht erreichbar: {e}")
            out = {"checked": time.time(), "pages": pages}
            if not pages:
                out["error"] = "Seitenliste auf poe2db nicht gefunden (Aufbau geändert?)"
            self.dir.mkdir(parents=True, exist_ok=True)
            file.write_text(json.dumps(out), encoding="utf-8")
            return out

    def _empty(self) -> dict:
        try:
            return json.loads((self.dir / "_empty.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}

    def check(self) -> dict:
        """Für den Datencheck: neue/weggefallene Seiten und Mod-Pools der zwischengespeicherten Seiten."""
        idx = self.index()
        listed = set(idx.get("pages") or [])
        pools, cached, scanned, oldest = {}, 0, 0, None
        for f in self.dir.glob("*.json"):
            if f.name.startswith("_"):
                continue
            try:
                j = json.loads(f.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                continue
            cached += 1
            oldest = min(oldest or j.get("checked", 0), j.get("checked", 0))
            scanned += "pools" in j
            for k in j.get("pools") or {}:
                pools.setdefault(k, []).append(j.get("page") or f.stem)
        return {
            "index": {"checked": idx.get("checked"), "count": len(listed), "error": idx.get("error"),
                      "new": sorted(listed - ALL_PAGES) if listed else [],
                      "gone": sorted(ALL_PAGES - listed) if listed else []},
            "cached": cached, "scanned": scanned, "oldest": oldest, "empty": sorted(self._empty()),
            "pools": {k: sorted(v) for k, v in sorted(pools.items())},
            "used": sorted(USED_POOLS), "known": sorted(KNOWN_POOLS),
        }
