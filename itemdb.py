"""Item-Liste und Item-Bilder für die Ausrüstung der Builds.

Quelle: RePoE (repoe-fork.github.io/poe2) – Daten und Bilder, die aus den Spieldateien von PoE2
ausgelesen werden (so machen es auch Mobalytics, poe.ninja, poe2db & Co.). Die Listen werden einmal
am Tag aktualisiert, Bilder einmal geladen und in cache/item-art/ aufgehoben.

Gems: [Name, Item-Bild, Art a/s/m, Farbe r/g/b/w, Tags, Beschreibung, Skill-Symbol, sichtbar 0/1/2 (2 = Lineage), Werte, empfohlene Supports,
Typen: Skill → [Skill-Typen inkl. Diener-Typen], Support → {"a": erlaubt, "x": ausgeschlossen} (Postfix-Ausdrücke mit AND/OR/NOT)].
Beschreibung/Werte stehen in skills.json (≈ 14 MB) – das wird nur geladen, wenn sich die Spielversion ändert (cache/items/gems.json).
"""

import html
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
VERSION = 14   # erhöhen, wenn sich items.json ändert
ART_PATH = re.compile(r"^Art/2D(Items|Art/SkillIcons)/[A-Za-z0-9_/\-]+$")

# Item-Klassen, die man ausrüsten kann (inkl. Fläschchen/Talismane) – Rest (Währung, Quest, Heist …) bleibt draußen
EQUIP = {
    "Body Armour", "Helmet", "Gloves", "Boots", "Shield", "CrestShield", "Targe", "TowerShield", "Buckler", "Focus", "Quiver", "Ring", "Amulet", "Belt",
    "One Hand Mace", "Two Hand Mace", "Warstaff", "Spear", "Bow", "Crossbow", "Talisman", "One Hand Sword",
    "Two Hand Sword", "One Hand Axe", "Two Hand Axe", "Flail", "Dagger", "Claw", "Staff", "Wand", "Sceptre",
    "LifeFlask", "ManaFlask", "UtilityFlask", "Jewel", "TrapTool",
}
# Uniques haben bei RePoE teils eigene Klassen-Namen → unsere (Waffen-Slots prüfen nur auf „Mace“/„Sword“)
UNIQUE_CLASS = {"Charm": "UtilityFlask", "Flask": "LifeFlask ManaFlask", "Focii": "Focus", "Mace": "Mace", "Sword": "Sword"}
GEMS = {"Active Skill Gem": "a", "Support Skill Gem": "s", "Meta Skill Gem": "m"}

_lock = threading.Lock()


def _shown(g: dict) -> int:
    """0 = nicht in der Suche (Platzhalter, nicht veröffentlicht, von Uniques/Aszendenz/Waffe), 1 = normal, 2 = Lineage-Support."""
    b = g.get("base_item") or {}
    name = str(b.get("display_name", ""))
    if b.get("release_state") != "released" or name.startswith("[") or name == "Coming Soon":
        return 0
    if re.search(r"Unique|Ascendancy|PlayerDefault|Unknown", str(b.get("id", ""))):
        return 0   # kommt von Uniques/Aszendenz/Waffe, nicht als Gem zu finden
    return 2 if g.get("is_lineage") else 1


def _clean(text: str) -> str:
    """Spiel-Markup entfernen: „[Hazard|Hazards]“ → „Hazards“, „[Physical]“ → „Physical“."""
    text = re.sub(r"\[[^\]|]*\|([^\]]*)\]", r"\1", str(text))
    return re.sub(r"\[([^\]]*)\]", r"\1", text).replace("\r", "").strip()
NUM = re.compile(r"-?\d+(?:\.\d+)?")


def _n(v) -> str:
    v = round(float(v), 2)
    return str(int(v)) if v == int(v) else f"{v:g}"


def _rng(a, b) -> str:
    """Wert-Spanne wie im Spiel-Tooltip: 7 oder (6.6-7.4); beide negativ → -(49-41)"""
    a, b = float(a), float(b)
    if a == b:
        return _n(a)
    if a < 0 and b < 0:
        return f"-({_n(-a)}-{_n(-b)})"
    return f"({_n(a)}-{_n(b)})"


def _merge(t0, t1):
    """Zwei Texte (niedrigste/höchste Stufe) zu einem mit Spannen zusammenführen."""
    if not t0 or not t1:
        return t0 or t1
    n0, n1 = NUM.findall(t0), NUM.findall(t1)
    if len(n0) != len(n1) or NUM.split(t0) != NUM.split(t1):
        return t1
    parts = NUM.split(t0)
    return "".join(parts[i] + (_rng(n0[i], n1[i]) if i < len(n0) else "") for i in range(len(parts)))


def _levels(per_level: dict, lo: int, hi: int):
    return sorted(int(k) for k in (per_level or {}) if k.isdigit() and lo <= int(k) <= hi)


def _skill_info(sk: dict, lo: int, kind: str):
    try:
        return _skill_info_raw(sk, lo, kind)
    except Exception:   # ungewöhnliche Daten bei einem Gem → ohne Details, die anderen trotzdem
        return [], {"p": [], "q": []}


def _skill_info_raw(sk: dict, lo: int, kind: str):
    """Werte wie im Gem-Tooltip: Eigenschaften [[Schlüssel, Wert]], Werte-Zeilen (Spannen Stufe lo–20), Qualität."""
    pl = sk.get("per_level") or {}
    levels = _levels(pl, lo, 20) or _levels(pl, 1, 40)
    a, b = (str(levels[0]), str(levels[-1])) if levels else ("1", "1")
    st, props = sk.get("static") or {}, []
    if kind != "s" and levels:
        props.append(["level", _rng(int(a), int(b))])
    sets = sk.get("stat_sets") or [{}]
    s0 = sets[0] or {}
    s0s, s0l = s0.get("static") or {}, s0.get("per_level") or {}
    types = set((sk.get("active_skill") or {}).get("types") or [])
    if kind != "s":
        if "Attack" in types:
            if st.get("attack_speed_multiplier") is not None:
                props.append(["aspd", _n(100 + st["attack_speed_multiplier"]) + "%"])
        elif sk.get("cast_time"):
            props.append(["cast", _n(sk["cast_time"] / 1000) + " s"])
    dm0, dm1, dms = (s0l.get(a) or {}).get("damage_multiplier"), (s0l.get(b) or {}).get("damage_multiplier"), s0s.get("damage_multiplier")
    if dm0 or dm1 or dms:
        props.append(["dmg", _rng(dm0 or dms or dm1, dm1 or dms or dm0) + "%"])
    if s0s.get("crit_chance"):
        props.append(["crit", _n(s0s["crit_chance"] / 100) + "%"])
    c0 = {**(st.get("costs") or {}), **((pl.get(a) or {}).get("costs") or {})}
    c1 = {**(st.get("costs") or {}), **((pl.get(b) or {}).get("costs") or {})}
    for k in c1 or c0:
        props.append(["cost", f"{_rng(c0.get(k, c1.get(k)), c1.get(k, c0.get(k)))} {re.sub(r'PerMinute$', '/min', k)}"])
    r0 = {**(st.get("reservations") or {}), **((pl.get(a) or {}).get("reservations") or {})}
    r1 = {**(st.get("reservations") or {}), **((pl.get(b) or {}).get("reservations") or {})}
    for k in r1 or r0:
        props.append(["reserve", f"{_rng(r0.get(k, r1.get(k)), r1.get(k, r0.get(k)))} {k.replace('_', ' ').title()}"])
    cd0 = (pl.get(a) or {}).get("cooldown") or st.get("cooldown")
    cd1 = (pl.get(b) or {}).get("cooldown") or st.get("cooldown")
    if cd0 or cd1:
        props.append(["cooldown", _rng((cd0 or cd1) / 1000, (cd1 or cd0) / 1000) + " s"])
    uses = (pl.get(b) or {}).get("stored_uses") or st.get("stored_uses")
    if uses and uses > 1:
        props.append(["uses", _n(uses)])
    cm = (pl.get(b) or {}).get("cost_multiplier") or st.get("cost_multiplier")
    if kind == "s" and cm and cm != 100:
        props.append(["costmul", _n(cm) + "%"])
    # Werte-Zeilen: feste zuerst, dann die pro Stufe (Spanne niedrigste – höchste Stufe, in der die Zeile vorkommt)
    lines = [t for t in (s0s.get("stat_text") or {}).values() if t]
    first, last = {}, {}
    for lv in _levels(s0l, int(a), int(b)) or _levels(s0l, 1, 40)[:1]:
        for k, t in ((s0l.get(str(lv)) or {}).get("stat_text") or {}).items():
            if t:
                first.setdefault(k, t)
                last[k] = t
    lines += [_merge(first[k], last[k]) for k in first]
    lines = [_clean(t).replace("\n", " ") for t in lines][:14]
    qual = []
    for q in s0s.get("quality_stats") or []:
        t = q.get("stat") or ""
        for k, v in (q.get("stats") or {}).items():
            t = t.replace("{" + k + "}", _rng(0, v * 20 / 1000))
        if t and "{" not in t:
            qual.append(_clean(t))
    return lines, {"p": props, "q": qual}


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


# --- Trade-Links: Mod-Text → Kennung auf der Trade-Seite („explicit.stat_<Zahl>“). Die Zahl ist ein Prüfwert (MurmurHash2)
# der internen Stat-Namen, wie ihn auch Path of Building berechnet → kein Abruf bei GGG nötig, nur RePoE-Daten.
TRADE_DOMAINS = {"item", "misc", "flask", "desecrated"}


def _murmur2(data: bytes, seed: int) -> int:
    m, n, mask = 0x5BD1E995, len(data), 0xFFFFFFFF
    h, i = (seed ^ n) & mask, 0
    while n - i >= 4:
        k = int.from_bytes(data[i:i + 4], "little") * m & mask
        k = (k ^ k >> 24) * m & mask
        h = (h * m & mask) ^ k
        i += 4
    if n - i:
        h = (h ^ int.from_bytes(data[i:], "little")) * m & mask
    h = (h ^ h >> 13) * m & mask
    return h ^ h >> 15


def trade_hash(stat_ids) -> int:
    return _murmur2(b"".join(_murmur2(s.encode(), 0xC58F1A7B).to_bytes(4, "little") for s in stat_ids), 0x02312233)


def _mod_key(text: str) -> str:
    """„+(10-19) to maximum Life“ → „+# to maximum life“ (dieselbe Regel steht in builds.js, modKey())"""
    text = re.sub(r"\[(?:[^\]|]*\|)?([^\]]*)\]", r"\1", text)
    text = re.sub(r"\(-?[\d.]+[-–—]-?[\d.]+\)", "#", text)
    return re.sub(r"\d+(?:\.\d+)?", "#", text).strip().lower()


def trade_map(mods: dict, descriptions: list) -> dict:
    """{Mod-Text: [Kennung global, Kennung „(Local)“]} – 0 = gibt es nicht"""
    group, found, rest = {}, {}, []
    for d in descriptions:
        for s in d.get("ids") or []:
            group.setdefault(s, tuple(d["ids"]))

    def add(text, ids):
        c = found.setdefault(text, {})
        c[ids] = c.get(ids, 0) + 1

    for m in mods.values():
        if m.get("domain") not in TRADE_DOMAINS:
            continue
        ids = list(dict.fromkeys(group.get(s["id"], (s["id"],)) for s in m.get("stats") or []))
        lines = [_mod_key(x) for x in (m.get("text") or "").split("\n") if x.strip()]
        if len(lines) == 1 and len(ids) == 1:
            add(lines[0], ids[0])
        elif lines and ids:
            rest.append((lines, ids))
    for lines, ids in rest:   # Mods mit mehreren Zeilen: bekannte Zeilen abziehen, bleibt genau eine übrig → zuordnen
        known = {x: g for x in lines for g in ids if g in found.get(x, {})}
        lines, ids = [x for x in lines if x not in known], [g for g in ids if g not in known.values()]
        if len(lines) == 1 and len(ids) == 1:
            add(lines[0], ids[0])
    out = {}
    for text, c in found.items():
        if "#" not in text and len(text) > 120:
            continue
        pair = [0, 0]
        for ids, _ in sorted(c.items(), key=lambda x: x[1]):   # häufigste zuletzt = gewinnt
            pair["local_" in ids[0]] = trade_hash(ids)
        out[text] = pair
    return out


# --- Beschreibungen für die Preise-Seite (Währung, Omen, Essenzen, Fragmente …), Schlüssel = englischer Name wie bei poe.ninja
CURRENCY_PAGE = "https://poe2db.tw/us/Stackable_Currency"
SKIP_INFO = {"QuestItem", "SoulCore", "Microtransaction", "PinnacleKey_OLD"}   # SoulCore = Runen usw., stehen mit Wirkung in „runes“
VAULT_KEY = "Open a Reliquary portal by using this item at The Reliquary Vault. Can only be used once."   # fehlt bei RePoE


def currency_details(page: str) -> dict:
    """poe2db-Liste aller Währungen → {Name: [kleinste Mod-Stufe, ["Helmet: +1 to …"]]}; nur Items, zu denen es etwas davon gibt."""
    out = {}
    for m in re.finditer(r'<a [^>]*><img [^>]*>([^<]{3,80})</a><div>(.*?)(?=<div class="col"|$)', page, re.S):
        lv = re.search(r"Minimum Modifier Level</a>:\s*<span[^>]*>(\d+)", m[2])
        lines = []
        for x in re.findall(r'<div class="explicitMod">(.*?)</div>', m[2], re.S)[1:]:   # die erste Zeile ist die Beschreibung (kommt von RePoE)
            t = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", re.sub(r"<br ?/?>", " / ", x)))).strip()
            if re.match(r"[A-Z][A-Za-z, \-]+: ", t):   # „Item-Art: Mod“
                lines.append(t.replace("—", "-"))
        if lv or lines:
            out[html.unescape(m[1]).strip()] = [int(lv[1]) if lv else 0, lines]
    return out


def item_info(bases: dict, details: dict) -> dict:
    """{Name: [Beschreibung, Anwendung, Stapelgröße, kleinste Mod-Stufe, [Mods je Item-Art]]}"""
    out = {}
    for b in bases.values():
        p, name, cls = b.get("properties") or {}, b.get("name"), b.get("item_class")
        if not name or cls in EQUIP or cls in GEMS or cls in SKIP_INFO or b.get("release_state") != "released":
            continue
        text = _clean(p.get("description") or "")
        use = _clean(p.get("directions") or "") or (VAULT_KEY if cls == "VaultKey" else "")
        stack = p.get("stack_size") or 1
        if (text or use) and (name not in out or stack > out[name][2]):   # gleicher Name mehrfach: die Quest-Fassung ist nicht stapelbar
            out[name] = [text, use, stack, *details.get(name, [0, []])]
    return out


def _implicits(ids, mods: dict):
    """Implicits eines Grundtyps → (Texte, {Element: % des Grundschadens}). „…ImplicitDisplay<Skill>1“ hat keinen Text = gewährter Skill."""
    lines, conv = [], {}
    for i in ids or []:
        m = mods.get(i) or {}
        skill = re.search(r"ImplicitDisplay(?:OffHand)?([A-Z]\w*?)\d*$", i)
        if m.get("text"):
            lines += [_clean(x) for x in m["text"].split("\n") if x.strip()]
        elif skill:
            lines.append("Grants Skill: " + re.sub(r"(?<=[a-z])(?=[A-Z])", " ", skill.group(1)))
        for s in m.get("stats") or []:
            d = re.match(r"local_weapon_implicit_hidden_%_base_damage_is_(\w+)$", s.get("id", ""))
            if d:
                conv[d.group(1)] = s.get("max") or 0
    return lines, conv


class ItemDB:
    def __init__(self, cache_dir: Path):
        self.dir = cache_dir
        self.file = cache_dir / "items.json"
        self.names_file = cache_dir / "names-art.json"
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

    def names_art(self) -> bytes:
        """{Name: Bild} aller Items, die man stapeln oder handeln kann (Währung, Runen, Omen, Gems …) – für die Stash-Bewertung."""
        self.data()
        if not self.names_file.exists():
            self.data(refresh=True)
        return self.names_file.read_bytes()

    def _update(self):
        self.dir.mkdir(parents=True, exist_ok=True)   # vor allem anderen: die Teil-Caches (Gems, Trade, Währung) schreiben auch hierhin
        version = ""
        try:
            m = re.search(rb"PoE2 version ([0-9.]+)", _fetch(BASE_URL, timeout=15)[:4000])
            version = m.group(1).decode() if m else ""
        except Exception:
            pass
        bases_raw = json.loads(_fetch(BASE_URL + "base_items.min.json"))
        uniques_raw = json.loads(_fetch(BASE_URL + "uniques.min.json"))
        trade, implicits = self._trade(version, {i for b in bases_raw.values() for i in b.get("implicits") or []})
        bases, gems, runes, seen = [], {}, {}, set()
        try:
            augments = json.loads(_fetch(BASE_URL + "augments.min.json"))
        except Exception:
            augments = {}   # dann nur Namen und Bilder der Runen
        for mid, b in bases_raw.items():
            cls, art = b.get("item_class"), _art(b.get("visual_identity"))
            if not art or not b.get("name"):
                continue
            if cls in GEMS:
                gems[mid] = [b["name"], art, GEMS[cls]]
            elif cls == "SoulCore" and b.get("release_state") == "released":   # Runen, Soul Cores, Idole … für die Sockel
                cats = (augments.get(mid) or {}).get("categories") or {}
                # [Bild, {Item-Art: [Wirkung …]}, benötigtes Level]
                runes[b["name"]] = [art, {k: [_clean(x) for t in v.get("stat_text") or [] for x in t.split("\n") if x.strip()] for k, v in cats.items()},
                                    (augments.get(mid) or {}).get("required_level") or 1]
            elif cls in EQUIP and b.get("release_state") == "released" and (b["name"], cls) not in seen:
                seen.add((b["name"], cls))
                req = b.get("requirements") or {}
                imp = _implicits(b.get("implicits"), implicits)
                # [Name, Klasse, Bild, Breite, Höhe, Attribut, Drop-Level, Werte, benötigtes Level, [STR, DEX, INT], Implicits, {Element: % Grundschaden}]
                bases.append([b["name"], cls, art, b.get("inventory_width", 1), b.get("inventory_height", 1),
                              _attr(b.get("tags") or []), b.get("drop_level", 1), _props(b.get("properties")), req.get("level", 1),
                              [req.get(k) or 0 for k in ("strength", "dexterity", "intelligence")], imp[0], imp[1]])
        uniques = []
        for u in (uniques_raw.values() if isinstance(uniques_raw, dict) else uniques_raw):
            art = _art(u.get("visual_identity"))
            cls = u.get("item_class")
            if art and u.get("name") and not u.get("is_alternate_art") and (cls in EQUIP or cls in UNIQUE_CLASS):
                uniques.append([u["name"], UNIQUE_CLASS.get(cls, cls), art, u.get("inventory_width", 1), u.get("inventory_height", 1)])
        try:
            self._gem_details(gems, version)
        except Exception:
            pass   # ohne Beschreibungen – Namen und Bilder reichen zur Not
        out = {"v": VERSION, "checked": time.time(), "game": version, "bases": bases, "uniques": uniques, "gems": gems, "runes": runes, "trade": trade,
               "info": item_info(bases_raw, self._currency())}
        names = {b["name"]: _art(b.get("visual_identity")) for b in bases_raw.values()
                 if b.get("name") and b.get("item_class") not in EQUIP and b.get("item_class") not in ("Active Skill Gem", "Meta Skill Gem", "HiddenItem")}
        tmp = self.names_file.with_suffix(".tmp")
        tmp.write_text(json.dumps({n: a for n, a in names.items() if ART_PATH.match(a)}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        tmp.replace(self.names_file)
        tmp = self.file.with_suffix(".tmp")
        tmp.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        tmp.replace(self.file)

    def _currency(self) -> dict:
        """Mods von Essenzen, Emotions, Alloys und die kleinste Mod-Stufe der Orbs (poe2db, eine Seite). Nicht erreichbar → letzter Stand."""
        cache = self.dir / "currency.json"
        try:
            data = currency_details(_fetch(CURRENCY_PAGE).decode("utf-8", "ignore"))
            if len(data) > 50:   # sonst hat sich der Aufbau der Seite geändert
                cache.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
                return data
        except Exception:
            pass
        try:
            return json.loads(cache.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}

    def _trade(self, version: str, need: set):
        """(Trade-Kennungen, Implicit-Mods der Grundtypen) aus mods.json. Nur neu laden (≈ 10 MB), wenn sich die Spielversion ändert. Fehler = leer, dann sucht der Trade-Link nur nach Name/Grundtyp."""
        cache = self.dir / "trade.json"
        try:
            old = json.loads(cache.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            old = None
        if old and old.get("v") == VERSION and (old.get("game") == version or not version):
            return old["data"], old.get("imp") or {}
        try:
            mods = json.loads(_fetch(BASE_URL + "mods.min.json", timeout=120))
            imp = {i: {"text": mods[i].get("text"), "stats": mods[i].get("stats")} for i in need if i in mods}
            data = trade_map(mods, json.loads(_fetch(BASE_URL + "stat_translations/stat_descriptions.min.json", timeout=60)))
            cache.write_text(json.dumps({"v": VERSION, "game": version, "data": data, "imp": imp}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            return data, imp
        except Exception:
            return (old or {}).get("data") or {}, (old or {}).get("imp") or {}

    def _gem_details(self, gems: dict, version: str):
        """Farbe, Tags, Beschreibung, Symbol und Werte an die Gems hängen (skill_gems.json + skills.json von RePoE)."""
        cache = self.dir / "gems.json"
        try:
            old = json.loads(cache.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            old = None
        if old and old.get("v") == VERSION and (old.get("game") == version or not version):
            extra = old["data"]
        else:
            sg = json.loads(_fetch(BASE_URL + "skill_gems.min.json"))
            names = {}
            try:
                names = {k: v for k, v in json.loads(_fetch(BASE_URL + "gem_tags.min.json")).items()}
            except Exception:
                pass
            skills = json.loads(_fetch(BASE_URL + "skills.min.json", timeout=120))
            extra = {}
            for mid, g in sg.items():
                sk = skills.get((g.get("grants_skills") or [""])[0]) or {}
                more = []    # Typen der Teil-Skills (Falle wirft nur, der ausgelöste Teil trifft): Supports dürfen auch dazu passen
                tags = []
                for t in g.get("tags") or []:
                    disp = names.get(t, t.replace("_", " ").title())
                    if disp:
                        tags.append(_clean(disp))
                if g.get("gem_type") == "support":
                    sgd = sk.get("support_gem") or {}
                    types = {"a": sgd.get("allowed_types") or [], "x": sgd.get("excluded_types") or []}
                    text = g.get("support_text") or ""
                    stats, info = _skill_info(sk, 1, "s")
                else:
                    act = sk.get("active_skill") or {}
                    text = act.get("description") or ""
                    stats, info = _skill_info(sk, g.get("crafting_level") or 1, "a")
                    types = sorted(set(act.get("types") or []) | set(act.get("minion_types") or []))
                    for other in (g.get("grants_skills") or [])[1:]:
                        oa = (skills.get(other) or {}).get("active_skill") or {}
                        ot = sorted(set(oa.get("types") or []) | set(oa.get("minion_types") or []))
                        if ot and ot != types and ot not in more:
                            more.append(ot)
                icon = re.sub(r"\.dds$", "", g.get("icon_dds_file") or "")
                extra[mid] = [g.get("color") or "w", tags, _clean(text), icon if ART_PATH.match(icon) else "",
                              _shown(g),
                              stats, g.get("recommended_supports") or [], types, info, more]
            tmp = cache.with_suffix(".tmp")
            tmp.write_text(json.dumps({"v": VERSION, "game": version, "data": extra}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            tmp.replace(cache)
        for mid, g in gems.items():
            if mid in extra:
                g.extend(extra[mid])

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
