"""Währungs- und Item-Preise von poe.ninja (PoE2), mit kurzem Zwischenspeicher."""

import json
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE = "https://poe.ninja/poe2/api"
IMAGE_BASE = "https://web.poecdn.com"
HEADERS = {"User-Agent": "PoE2-Companion/1.0 (private tool)", "Accept": "application/json"}
PRICE_TTL = 10 * 60          # so lange dürfen die Antworten laut poe.ninja (max-age=600) weiterverwendet werden
LEAGUE_TTL = 60 * 60

TYPES_TTL = 24 * 3600
TYPES_FILE = Path(__file__).resolve().parent / "cache" / "market_types.json"

# Ersatzliste, falls die Kategorien nicht von poe.ninja gelesen werden können (API-Name, Englisch)
FALLBACK_TYPES = [
    ("Currency", "Currency"), ("Fragments", "Fragments"), ("Abyss", "Abyssal Bones"), ("UncutGems", "Uncut Gems"),
    ("LineageSupportGems", "Lineage Gems"), ("Essences", "Essences"), ("SoulCores", "Soul Cores"), ("Idols", "Idols"),
    ("Runes", "Runes"), ("Ritual", "Omens"), ("Expedition", "Expedition"), ("Delirium", "Liquid Emotions"),
    ("Breach", "Catalysts"), ("Verisium", "Verisium"), ("Forgemarks", "Forgemarks & Bloodmarks"),
]
# Deutsche Namen für bekannte Kategorien; neue Kategorien erscheinen mit ihrem englischen Namen
GERMAN = {
    "Currency": "Währung", "Fragments": "Fragmente", "Abyss": "Abyssal-Knochen", "UncutGems": "Ungeschliffene Gems",
    "LineageSupportGems": "Lineage-Gems", "Essences": "Essenzen", "SoulCores": "Seelenkerne", "Idols": "Idole",
    "Runes": "Runen", "Ritual": "Omen", "Expedition": "Expedition", "Delirium": "Flüssige Emotionen",
    "Breach": "Katalysatoren", "Verisium": "Verisium",
}
# Eintrag im Menü-Skript von poe.ninja: {availableViews:[`exchange`],hideFromSidebar:!1,icon:`…`,…,title:{…,message:`Currency`},type:`Currency`,url:`currency`}
CATEGORY = re.compile(r"\{availableViews:\[([^\]]*)\],hideFromSidebar:(!0|!1),icon:`[^`]*`,landingPage:(?:!0|!1),"
                      r"title:\{id:`[^`]*`,message:`([^`]*)`\},type:`([A-Za-z]+)`,url:`[^`]*`\}")

_cache = {}
_lock = threading.Lock()


def _get(url: str, ttl: int):
    with _lock:
        hit = _cache.get(url)
        if hit and time.time() - hit[0] < ttl:
            return hit[1]
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=12) as resp:
        data = json.load(resp)
    with _lock:
        _cache[url] = (time.time(), data)
    return data


def _text(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": HEADERS["User-Agent"]})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return resp.read().decode("utf-8", "ignore")


def _discover_types():
    """Liest die Kategorien aus dem Menü von poe.ninja (steht nur in deren Skripten, eine API dafür gibt es nicht)."""
    page = _text("https://poe.ninja/poe2/economy/standard/currency")
    todo = re.findall(r'component-url="(https://assets\.poe\.ninja/_astro/[^"]+\.mjs)"', page)
    seen = set()
    while todo and len(seen) < 80:
        url = todo.pop(0)
        if url in seen:
            continue
        seen.add(url)
        try:
            js = _text(url)
        except Exception:
            continue
        found = [(m.group(4), m.group(3)) for m in CATEGORY.finditer(js)
                 if "exchange" in m.group(1) and m.group(2) == "!1"]
        if found:
            return found
        base = url.rsplit("/", 1)[0] + "/"
        todo += [base + f for f in re.findall(r'"\./([^"]+\.mjs)"', js) if base + f not in seen]
    return None


_types = {"at": 0, "list": None}


def types():
    """Kategorien [{type, de, en}] – einmal am Tag von poe.ninja gelesen, sonst aus dem Zwischenspeicher bzw. Ersatzliste."""
    with _lock:
        if _types["list"] and time.time() - _types["at"] < TYPES_TTL:
            return _types["list"]
    found, at = None, 0
    try:
        saved = json.loads(TYPES_FILE.read_text(encoding="utf-8"))
        if time.time() - saved["at"] < TYPES_TTL:
            found, at = [tuple(t) for t in saved["types"]], saved["at"]
    except Exception:
        pass
    if not found:
        try:
            found = _discover_types()
        except Exception:
            found = None
        if found:
            at = time.time()
            TYPES_FILE.parent.mkdir(parents=True, exist_ok=True)
            TYPES_FILE.write_text(json.dumps({"at": at, "types": found}), encoding="utf-8")
    if not found:  # poe.ninja nicht erreichbar oder Aufbau geändert → Ersatzliste, in einer Stunde neu versuchen
        found, at = FALLBACK_TYPES, time.time() - TYPES_TTL + 3600
    result = [{"type": t, "de": GERMAN.get(t, en), "en": en} for t, en in found]
    with _lock:
        _types.update(at=at, list=result)
    return result


def leagues(old=False):
    """Aktuelle Ligen (mit Preisen bei poe.ninja); old=True: frühere öffentliche Ligen."""
    data = _get(f"{BASE}/data/index-state", LEAGUE_TTL)
    return [{"name": l["name"], "hardcore": l.get("hardcore", False)}
            for l in data.get("oldEconomyLeagues" if old else "economyLeagues", []) if not l.get("isPrivate")]


def _image(path):
    """poe.ninja liefert seit 1.0 volle Adressen (assets.poe.ninja), vorher Pfade auf web.poecdn.com."""
    if not path:
        return None
    return path if path.startswith("http") else IMAGE_BASE + path


def prices(league: str, kind: str):
    if kind not in {t["type"] for t in types()}:
        raise ValueError("unknown category")
    q = urllib.parse.urlencode({"league": league, "type": kind})
    url = f"{BASE}/economy/exchange/current/overview?{q}"
    data = _get(url, PRICE_TTL)
    with _lock:
        fetched = _cache[url][0]                            # wann wirklich geholt, nicht wann beantwortet
    meta = {i["id"]: i for i in data.get("items", [])}
    meta.update({i["id"]: i for i in data.get("core", {}).get("items", [])})
    items = []
    for line in data.get("lines", []):
        info = meta.get(line["id"], {})
        spark = line.get("sparkline") or {}
        items.append({
            "id": line["id"],
            "name": info.get("name", line["id"]),
            "slug": info.get("detailsId"),              # Kennung für den Preisverlauf
            "image": _image(info.get("image")),
            "value": line.get("primaryValue"),          # in Divine Orbs
            "volume": line.get("volumePrimaryValue"),
            "change": spark.get("totalChange"),
            "spark": spark.get("data") or [],
        })
    core = data.get("core", {})
    return {"league": league, "type": kind, "items": items, "rates": core.get("rates", {}),
            "primary": core.get("primary"), "fetched": int(fetched)}


class NoHistory(Exception):
    """poe.ninja hat zu diesem Item (in dieser Liga) keinen Verlauf."""


def history(league: str, kind: str, slug: str):
    """Preisverlauf eines Items, ein Wert pro Tag und Handelswährung: pairs [{id, history: [[Tag, Kurs, Volumen in Divine]]}]."""
    if not re.fullmatch(r"[a-z0-9:-]{1,100}", slug) or kind not in {t["type"] for t in types()}:
        raise ValueError("unknown item")
    q = urllib.parse.urlencode({"league": league, "type": kind, "id": slug})
    try:
        data = _get(f"{BASE}/economy/exchange/current/details?{q}", PRICE_TTL)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            raise NoHistory() from e
        raise
    pairs = [{"id": p["id"], "volume": p.get("volumePrimaryValue") or 0,
              "history": [[h["timestamp"][:10], h["rate"], h.get("volumePrimaryValue") or 0]
                          for h in reversed(p.get("history") or []) if h.get("rate")]} for p in data.get("pairs", [])]
    return {"id": data.get("item", {}).get("id"), "pairs": pairs, "fetched": int(time.time())}
