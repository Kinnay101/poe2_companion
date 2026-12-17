"""Atlas-Passivbaum von PoE2.

GGG veröffentlicht für PoE2 keinen Atlas-Export. Die Daten kommen von RePoE
(repoe-fork.github.io/poe2/passive_skill_trees/Atlas.json, aus den Spieldateien),
Symbole und Rahmen von poe2db (cdn.poe2db.tw). Positionen werden wie im Spiel aus
Gruppe + Orbit berechnet (gegen GGGs Skill-Tree-Export geprüft).

Von poe2db (Inhalt CC BY-NC-SA) kommen zusätzlich:
- die Auswahlmöglichkeiten der Knoten mit mehreren Optionen (Atlas-Planer-JSON, `variantEffects`),
- die Atlas-Meister (Seite „Atlas_Masters“: je Meister 12 Knoten in 4 Reihen, 4 gleichzeitig wählbar).
Beides ist optional: schlägt es fehl, gibt es den Baum ohne.

Atlas-Linien (wie beim Passivbaum): eine Linie = Hauptversion = eine Liga („0.5“, „1.0“). Builds aus einer
früheren Liga behalten ihren Atlas. Ältere Stände stehen im Verlauf des RePoE-Repos (github.com/repoe-fork/poe2,
`data/passive_skill_trees/Atlas.json`, Commit-Text „Export 4.5.5.1.5“ = Spielversion 0.5.5.1.5); `versions()` liest
die Commit-Liste einmal am Tag, `AtlasTree(dir, line=…)` hält eine ältere Linie in `cache/atlas-<linie>/`.
"""

import html
import json
import math
import re
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

DATA_URL = "https://repoe-fork.github.io/poe2/passive_skill_trees/Atlas.min.json"
COMMITS_URL = "https://api.github.com/repos/repoe-fork/poe2/commits?path=data/passive_skill_trees/Atlas.json&per_page=100"
RAW_URL = "https://raw.githubusercontent.com/repoe-fork/poe2/{sha}/data/passive_skill_trees/Atlas.json"
LINE = re.compile(r"^\d+\.\d+$")
INDEX_URL = "https://repoe-fork.github.io/poe2/"
ART_URL = "https://cdn.poe2db.tw/image/{path}.webp"
HEADERS = {"User-Agent": "PoE2-Companion/1.0 (private tool)"}
TTL = 24 * 3600
VERSION = 4
POE2DB = "https://poe2db.tw"
MASTER_ITEM = re.compile(r'<div class="col">.*?<img[^>]*src="https://cdn\.poe2db\.tw/image/(Art/2DArt/[^"]+)\.webp".*?'
                         r'justify-content-between">\s*(.*?)\s*<span>(.*?)\s+T(\d)</span></div>\s*<div class="magicitem">(.*?)</div>', re.S)
ART_PATH = re.compile(r"^Art/2DArt/[A-Za-z0-9_/\-]+$")
MARKUP = re.compile(r"\[(?:[^|\]]+\|)?([^\]]+)\]")

_lock = threading.Lock()
_missing: dict = {}


def _fetch(url: str, timeout=60) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def _strip(path: str) -> str:
    return path[:-4] if path and path.endswith(".dds") else (path or "")


def _html_text(s: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", s)).strip()


def _opt_text(t: str) -> str:
    """Optionstext von poe2db säubern: interne Stat-IDs (<span class="secondary">map ritual … 20</span>) weg, <br> → Leerzeichen, HTML raus."""
    t = re.sub(r"<span[^>]*class=[\"']secondary[\"'][^>]*>.*?</span>", "", t, flags=re.S)
    t = re.sub(r"<br\s*/?>", " ", t)
    return re.sub(r"\s+", " ", _html_text(MARKUP.sub(r"\1", t))).strip()


def fetch_variants(ver: str = None) -> dict:
    """Optionen der Auswahl-Knoten aus dem Atlas-Planer von poe2db: {hash: [text, …]} (ver = Linie, sonst die aktuelle)"""
    if not ver:
        page = _fetch(POE2DB + "/us/atlas-skill-tree/", timeout=20).decode("utf-8", "replace")
        js = re.search(r'src="(https://cdn\.poe2db\.tw/js/passive-skill-tree-canvas\.[0-9a-f]+\.js)"', page)
        ver = "1.0"
        if js:
            m = re.search(rb'poe2version:"([0-9.]+)"', _fetch(js.group(1), timeout=20))
            ver = m.group(1).decode() if m else ver
    data = json.loads(_fetch(f"{POE2DB}/data/atlas-skill-tree/{ver}/data_us.json"))
    out = {}
    for h, n in (data.get("nodes") or {}).items():
        if isinstance(n, dict) and n.get("variantEffects"):
            out[str(h)] = [" / ".join(x for x in (_opt_text(t) for t in v.get("stats", [])) if x) for v in n["variantEffects"]]
    return out


def fetch_masters() -> list:
    """Atlas-Meister von poe2db: [{name, tier, node, icon, stats}]"""
    page = _fetch(POE2DB + "/us/Atlas_Masters", timeout=20).decode("utf-8", "replace")
    out = []
    for icon, node, master, tier, stats in MASTER_ITEM.findall(page):
        out.append({"master": _html_text(master), "tier": int(tier), "name": _html_text(node), "icon": icon,
                    "s": [t for t in (_html_text(x) for x in re.split(r"<br\s*/?>", stats)) if t]})
    return out


def game_of(message: str) -> str:
    """Spielversion aus dem RePoE-Commit-Text: „Export 4.5.5.1.5“ → „0.5.5.1.5“ (interne Nummer 4.x = PoE2 0.x)."""
    m = re.search(r"(\d+(?:\.\d+)+)", message or "")
    if not m:
        return ""
    v = m.group(1)
    return "0." + v[2:] if v.startswith("4.") else v


def line_of(game: str) -> str:
    parts = (game or "").split(".")
    return ".".join(parts[:2]) if len(parts) >= 2 else ""


def versions(file: Path, refresh=False) -> list:
    """Neuester Atlas-Stand pro Linie, neueste Linie zuerst: [{line, sha, game, date}] (einmal am Tag von GitHub)."""
    try:
        j = json.loads(file.read_text(encoding="utf-8"))
        if not refresh and time.time() - j.get("checked", 0) < TTL:
            return j["lines"]
    except (OSError, ValueError, KeyError):
        j = None
    try:
        commits = json.loads(_fetch(COMMITS_URL, timeout=20))
        lines, seen = [], set()
        for c in commits:   # neueste zuerst
            game = game_of(c.get("commit", {}).get("message", ""))
            line = line_of(game)
            if not LINE.match(line) or line in seen:
                continue
            seen.add(line)
            lines.append({"line": line, "sha": c["sha"], "game": game, "date": c.get("commit", {}).get("committer", {}).get("date")})
        lines.sort(key=lambda x: [int(p) for p in x["line"].split(".")], reverse=True)
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(json.dumps({"checked": time.time(), "lines": lines}), encoding="utf-8")
        return lines
    except Exception:
        return j["lines"] if j else []


def build_compact(raw: dict, game: str = "") -> dict:
    radii, per_orbit = raw["orbit_radii"], raw["skills_per_orbit"]
    passives = raw["passives"]
    pos, conns = {}, []
    for g in raw["groups"]:
        for p in g["passives"]:
            n = per_orbit[p["radius"]] or 1
            a = 2 * math.pi * p["position_clockwise"] / n
            r = radii[p["radius"]]
            pos[p["hash"]] = (g["x"] + r * math.sin(a), g["y"] - r * math.cos(a))
            for c, s in zip(p.get("connections", []), p.get("splines", [])):
                conns.append((p["hash"], c, s))

    roots = set(raw.get("roots", []))
    nodes, subtrees = {}, {}
    for h, (x, y) in pos.items():
        p = passives.get(str(h))
        if not p:
            continue
        sub = (p.get("atlas_subtree") or {})
        if sub.get("id") and sub["id"] not in subtrees:
            subtrees[sub["id"]] = {"id": sub["id"], "bg": _strip(sub.get("background")), "image": _strip(sub.get("image")),
                                   "illus": sub.get("illustration") or {}, "counter": sub.get("counter") or {}}
        kind = ("root" if h in roots or p.get("is_atlas_root") else "deco" if p.get("is_icon_only")
                else "keystone" if p.get("is_keystone") else "notable" if p.get("is_notable")
                else "jewel" if p.get("is_jewel_socket") else "normal")
        node = {"x": round(x, 1), "y": round(y, 1), "k": kind, "n": MARKUP.sub(r"\1", p.get("name") or ""),
                "s": [MARKUP.sub(r"\1", t) for t in p.get("stat_text", [])], "i": _strip(p.get("icon"))}
        if sub.get("id"):
            node["sub"] = sub["id"]
        if p.get("id"):
            node["sid"] = p["id"]
        if p.get("flavour_text"):
            node["f"] = MARKUP.sub(r"\1", p["flavour_text"])
        nodes[str(h)] = node
    for sid, st in subtrees.items():
        st["root"] = next((k for k, n in nodes.items() if n["k"] == "root" and n.get("sub") == sid), None)

    edges, seen = [], set()
    for a, b, s in conns:
        if str(a) not in nodes or str(b) not in nodes or a == b:
            continue
        key = (min(a, b), max(a, b))
        if key in seen:
            continue
        seen.add(key)
        edge = [str(a), str(b)]
        if s:
            # Bogen: Radius aus dem Orbit, Mittelpunkt auf der Seite, die das Vorzeichen angibt
            (ax, ay), (bx, by) = pos[a], pos[b]
            d = math.hypot(bx - ax, by - ay)
            rr = radii[abs(s)] if abs(s) < len(radii) else 0
            if d and rr * 2 >= d:
                h = math.sqrt(rr * rr - d * d / 4)
                nx, ny = -(by - ay) / d, (bx - ax) / d
                sign = 1 if s > 0 else -1
                edge += [round((ax + bx) / 2 - sign * nx * h, 1), round((ay + by) / 2 - sign * ny * h, 1)]
        edges.append(edge)

    art = raw.get("art") or {}
    frames = {k: {s: _strip(v.get(s)) for s in ("unallocated", "allocated", "allocatable")}
              for k, v in art.items() if k.endswith("_frame") and isinstance(v, dict)}
    return {"v": VERSION, "checked": time.time(), "game": game, "line": line_of(game), "nodes": nodes, "edges": edges,
            "subtrees": list(subtrees.values()), "frames": frames}


class AtlasTree:
    """line=None: aktueller Atlas (RePoE-Seite, einmal am Tag). line="0.5": älterer Stand aus dem RePoE-Verlauf (neuester Commit
    dieser Linie, nur neu gebaut, wenn sich der Commit ändert)."""
    def __init__(self, cache_dir: Path, line: str = None, versions_file: Path = None):
        self.dir = cache_dir
        self.line = line
        self.file = cache_dir / "atlas.json"
        self.art_dir = cache_dir.parent / "atlas-art"
        self.versions_file = versions_file or cache_dir / "versions.json"

    def versions(self, refresh=False) -> list:
        return versions(self.versions_file, refresh)

    def data(self, refresh=False) -> bytes:
        with _lock:
            fresh, j = False, {}
            try:
                j = json.loads(self.file.read_text(encoding="utf-8"))
                fresh = j.get("v") == VERSION and time.time() - j.get("checked", 0) < TTL
            except (OSError, ValueError):
                pass
            if refresh or not fresh:
                try:
                    self._update(j)
                except Exception:
                    if not self.file.exists():
                        raise
            return self.file.read_bytes()

    def _update(self, old: dict):
        if self.line:
            v = next((x for x in self.versions() if x["line"] == self.line), None)
            if not v:
                raise ValueError(f"Atlas {self.line} does not exist")
            if old.get("v") == VERSION and old.get("sha") == v["sha"]:   # Stand unverändert → nur Prüfzeit setzen
                old["checked"] = time.time()
                self._write(old)
                return
            out = build_compact(json.loads(_fetch(RAW_URL.format(sha=v["sha"]))), v["game"])
            out["sha"] = v["sha"]
        else:
            game = ""
            try:
                m = re.search(rb"PoE2 version ([0-9.]+)", _fetch(INDEX_URL, timeout=15)[:4000])
                game = m.group(1).decode() if m else ""
            except Exception:
                pass
            out = build_compact(json.loads(_fetch(DATA_URL)), game)
        try:
            for h, opts in fetch_variants(out["line"] if self.line else None).items():
                if h in out["nodes"]:
                    out["nodes"][h]["o"] = opts
        except Exception:
            pass  # ohne Optionen weiter
        try:
            out["masters"] = fetch_masters()   # poe2db hat nur den aktuellen Stand – auch für ältere Linien
        except Exception:
            out["masters"] = []
        self._write(out)

    def _write(self, out: dict):
        self.dir.mkdir(parents=True, exist_ok=True)
        tmp = self.file.with_suffix(".tmp")
        tmp.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        tmp.replace(self.file)

    def art(self, path: str):
        """Symbol/Rahmen/Hintergrund (WebP) von poe2db – einmal laden, dann aus dem Cache."""
        if not path.endswith(".webp") or not ART_PATH.match(path[:-5]):
            return None
        file = self.art_dir / path
        if file.is_file():
            return file.read_bytes()
        if time.time() - _missing.get(path, 0) < 3600:
            return None
        try:
            body = _fetch(ART_URL.format(path=path[:-5]), timeout=20)
        except urllib.error.HTTPError:
            _missing[path] = time.time()
            return None
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(body)
        return body
