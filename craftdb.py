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

URL = "https://poe2db.tw/us/{page}"
HEADERS = {"User-Agent": "PoE2-Companion/1.0 (private tool)"}
TTL = 24 * 3600
VERSION = 7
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
# Für den Datencheck: Mod-Pools auf den poe2db-Seiten. USED = eingebaut, KNOWN = bekannt (Stand 1.0), aber nicht benutzt.
# Taucht nach einem Patch ein anderer Pool mit Inhalt auf, meldet der Datencheck ihn als neu.
USED_POOLS = {"normal", "essence", "perfect_essence", *RUNE_POOLS, *SPECIAL_POOLS}
KNOWN_POOLS = {"socketable", "bonded", "breach_minion", "breach_caster", "liquid"}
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
        raise ValueError("keine Mod-Daten auf der Seite gefunden")
    data, _ = json.JSONDecoder().raw_decode(body, i + len("new ModsView("))
    if not isinstance(data, dict) or not data.get("normal"):
        raise ValueError("poe2db hat für diese Item-Klasse (noch) keine Mod-Daten")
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
    essences = []
    # 6. Feld: 1 = „entfernt zufälligen Mod, fügt garantierten hinzu“ (poe2db-Liste perfect_essence: Perfect, Corrupted Essences, Alloys)
    for p, lst in ((0, data.get("essence") or []), (1, data.get("perfect_essence") or [])):
        for m in lst:
            gen = _int(m.get("ModGenerationTypeID"))
            if gen in (1, 2):
                essences.append([gen, _int(m.get("Level")), "|".join(m.get("ModFamilyList") or []),
                                 _text(m.get("str")).replace("\n", " / "), _text(m.get("Name")), p])
    opt = data.get("opt") or {}
    pools = {k: len(v) for k, v in data.items() if k not in META_KEYS and isinstance(v, list) and v}
    return {"cls": opt.get("ItemClassesCode") or "", "mods": mods, "essences": essences, "pools": pools}


class CraftDB:
    def __init__(self, cache_dir: Path):
        self.dir = cache_dir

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
                req = urllib.request.Request(URL.format(page=page), headers=HEADERS)
                with urllib.request.urlopen(req, timeout=30) as resp:
                    out = parse_page(resp.read().decode("utf-8", "replace"))
                self._mark_empty(page, False)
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
