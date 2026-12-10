"""Item-Liste und Item-Bilder für die Ausrüstung der Builds.

Quelle: RePoE (repoe-fork.github.io/poe2) – Daten und Bilder, die aus den Spieldateien von PoE2
ausgelesen werden (so machen es auch Mobalytics, poe.ninja, poe2db & Co.). Die Listen werden einmal
am Tag aktualisiert, Bilder einmal geladen und in cache/item-art/ aufgehoben.
"""

import json
import re
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

BASE_URL = "https://repoe-fork.github.io/poe2/"
HEADERS = {"User-Agent": "PoE2-Companion/1.0 (private tool)"}
TTL = 24 * 3600
VERSION = 2   # erhöhen, wenn sich items.json ändert
ART_PATH = re.compile(r"^Art/2DItems/[A-Za-z0-9_/\-]+$")

# Item-Klassen, die man ausrüsten kann (inkl. Fläschchen/Talismane) – Rest (Währung, Quest, Heist …) bleibt draußen
EQUIP = {
    "Body Armour", "Helmet", "Gloves", "Boots", "Shield", "Buckler", "Focus", "Quiver", "Ring", "Amulet", "Belt",
    "One Hand Mace", "Two Hand Mace", "Warstaff", "Spear", "Bow", "Crossbow", "Talisman", "One Hand Sword",
    "Two Hand Sword", "One Hand Axe", "Two Hand Axe", "Flail", "Dagger", "Claw", "Staff", "Wand", "Sceptre",
    "LifeFlask", "ManaFlask", "UtilityFlask", "Jewel", "TrapTool",
}
GEMS = {"Active Skill Gem": "a", "Support Skill Gem": "s", "Meta Skill Gem": "m"}

_lock = threading.Lock()
_missing: dict = {}   # Bilder, die es nicht gibt → nicht ständig neu fragen


def _fetch(url: str, timeout=60) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


ATTRS = ("str_dex_int", "str_dex", "str_int", "dex_int", "str", "dex", "int")


def _attr(tags) -> str:
    """Attribut-Typ eines Grundtyps aus den Tags (z. B. str_dex_armour → str_dex)"""
    for a in ATTRS:
        if f"{a}_armour" in tags or f"{a}_shield" in tags:
            return a
    return ""


def _props(p) -> dict:
    out = {}
    for k, v in (p or {}).items():
        if isinstance(v, dict) and "max" in v:
            out[k] = v["max"]
        elif isinstance(v, (int, float)):
            out[k] = v
    return out


def _art(vi) -> str:
    f = (vi or {}).get("dds_file") or ""
    return f[:-4] if f.endswith(".dds") else f


class ItemDB:
    def __init__(self, cache_dir: Path):
        self.dir = cache_dir
        self.file = cache_dir / "items.json"
        self.art_dir = cache_dir.parent / "item-art"

    def data(self, refresh=False) -> bytes:
        with _lock:
            fresh = False
            try:
                j = json.loads(self.file.read_text(encoding="utf-8"))
                fresh = j.get("v") == VERSION and time.time() - j.get("checked", 0) < TTL
            except (OSError, ValueError):
                pass
            if refresh or not fresh:
                try:
                    self._update()
                except Exception:
                    if not self.file.exists():
                        raise   # ohne alte Liste geht es nicht
                    # offline: alte Liste weiter benutzen, beim nächsten Mal wieder versuchen
            return self.file.read_bytes()

    def _update(self):
        version = ""
        try:
            m = re.search(rb"PoE2 version ([0-9.]+)", _fetch(BASE_URL, timeout=15)[:4000])
            version = m.group(1).decode() if m else ""
        except Exception:
            pass
        bases_raw = json.loads(_fetch(BASE_URL + "base_items.min.json"))
        uniques_raw = json.loads(_fetch(BASE_URL + "uniques.min.json"))
        bases, gems, seen = [], {}, set()
        for mid, b in bases_raw.items():
            cls, art = b.get("item_class"), _art(b.get("visual_identity"))
            if not art or not b.get("name"):
                continue
            if cls in GEMS:
                gems[mid] = [b["name"], art, GEMS[cls]]
            elif cls in EQUIP and b.get("release_state") == "released" and (b["name"], cls) not in seen:
                seen.add((b["name"], cls))
                req = b.get("requirements") or {}
                # [Name, Klasse, Bild, Breite, Höhe, Attribut, Drop-Level, Werte, benötigtes Level]
                bases.append([b["name"], cls, art, b.get("inventory_width", 1), b.get("inventory_height", 1),
                              _attr(b.get("tags") or []), b.get("drop_level", 1), _props(b.get("properties")), req.get("level", 1)])
        uniques = []
        for u in (uniques_raw.values() if isinstance(uniques_raw, dict) else uniques_raw):
            art = _art(u.get("visual_identity"))
            if art and u.get("name") and not u.get("is_alternate_art") and u.get("item_class") in EQUIP:
                uniques.append([u["name"], u["item_class"], art, u.get("inventory_width", 1), u.get("inventory_height", 1)])
        out = {"v": VERSION, "checked": time.time(), "game": version, "bases": bases, "uniques": uniques, "gems": gems}
        self.dir.mkdir(parents=True, exist_ok=True)
        tmp = self.file.with_suffix(".tmp")
        tmp.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        tmp.replace(self.file)

    def art(self, path: str):
        """Bild eines Items (WebP) – beim ersten Mal von RePoE laden, danach aus dem Cache."""
        if not path.endswith(".webp") or not ART_PATH.match(path[:-5]):
            return None
        file = self.art_dir / path
        if file.is_file():
            return file.read_bytes()
        if time.time() - _missing.get(path, 0) < 3600:
            return None
        try:
            body = _fetch(BASE_URL + path, timeout=20)
        except urllib.error.HTTPError:
            _missing[path] = time.time()
            return None
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(body)
        return body
