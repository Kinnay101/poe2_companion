"""Offizieller PoE2-Passivbaum von GGG (github.com/grindinggear/poe2-skilltree-export).

Lädt die Daten beim ersten Bedarf herunter, speichert sie in cache/tree/ und baut daraus eine
kompakte Fassung für die Oberfläche. Prüft regelmäßig, ob GGG einen neuen Stand veröffentlicht
hat (z. B. zum 1.0-Release), und lädt ihn dann automatisch.
"""

import json
import re
import shutil
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

REPO = "grindinggear/poe2-skilltree-export"
LATEST_URL = f"https://api.github.com/repos/{REPO}/commits/main"
COMMITS_URL = f"https://api.github.com/repos/{REPO}/commits?per_page=100"
RAW_URL = f"https://raw.githubusercontent.com/{REPO}/{{ref}}/{{path}}"
BASE_ASSETS = ["skills.json", "skills.webp", "skills-disabled.json", "skills-disabled.webp", "frame.json", "frame.webp",
               "group-background.json", "group-background.webp"]
# Schmuck (Hintergrund, Mastery-Muster, Juwelen-Radius) – fehlt eins, geht der Baum trotzdem
EXTRA_ASSETS = ["background", "mastery-effect-active", "mastery-effect-disabled", "jewel-radius"]
ASSET_NAME = re.compile(r"^[a-z0-9-]+\.(json|webp)$")
CHECK_EVERY = 6 * 3600   # so oft wird bei GitHub nach einem neuen Stand gefragt
BUILD_VERSION = 10       # erhöhen, wenn sich compact.json ändert
HEADERS = {"User-Agent": "PoE2-Companion/1.0 (private tool)"}
MARKUP = re.compile(r"\[(?:[^|\]]+\|)?([^\]]+)\]")
TAGS = re.compile(r"<[a-zA-Z]+>\{([^}]*)\}")   # GGG-Formatierung, z. B. "<underline>{Virtuous Barrier}", "<i>{barya}"


def clean(s):
    """Texte aus dem Export ohne Verweise ([Ziel|Text] → Text) und ohne Formatierung (<tag>{Text} → Text)."""
    return TAGS.sub(r"\1", MARKUP.sub(r"\1", s))

_lock = threading.Lock()


def art_sheet(class_name: str) -> str:
    """Dateiname des Klassenbildes, z. B. Witch → background-witch"""
    return "background-" + re.sub(r"[^a-z0-9]", "", class_name.lower())


def _fetch(url: str, timeout=60) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def line_of(label: str):
    """Baum-Linie aus dem Commit-Text: „0.5.5h“ → „0.5“, „1.0.0 preview“ → „1.0“ (eine Linie = eine Liga/Spielversion)."""
    m = re.match(r"\s*(\d+)\.(\d+)", label or "")
    return f"{int(m.group(1))}.{int(m.group(2))}" if m else None


LINE = re.compile(r"^\d{1,2}\.\d{1,2}$")
_versions_lock = threading.Lock()


def versions(cache_file: Path, max_age=CHECK_EVERY) -> list:
    """Alle Baum-Linien des Exports, neueste zuerst: [{line, sha, label, date}] – pro Linie der neueste Commit.
    Einmal pro max_age bei GitHub nachfragen, sonst (und offline) der gespeicherte Stand."""
    with _versions_lock:
        try:
            cached = json.loads(cache_file.read_text(encoding="utf-8"))
        except Exception:
            cached = {"checked": 0, "lines": []}
        if time.time() - cached.get("checked", 0) < max_age and cached.get("lines"):
            return cached["lines"]
        try:
            commits = json.loads(_fetch(COMMITS_URL, timeout=15))
        except Exception:
            return cached.get("lines", [])
        lines, seen = [], set()
        for c in commits:   # GitHub liefert neueste zuerst
            label = c["commit"]["message"].splitlines()[0][:40]
            line = line_of(label)
            if not line or line in seen:
                continue
            seen.add(line)
            lines.append({"line": line, "sha": c["sha"], "label": label, "date": c["commit"]["committer"]["date"][:10]})
        if lines:
            cache_file.parent.mkdir(parents=True, exist_ok=True)
            cache_file.write_text(json.dumps({"checked": time.time(), "lines": lines}), encoding="utf-8")
            return lines
        return cached.get("lines", [])


def _real_asc(a: dict) -> bool:
    """Echte Aszendenz: hat einen Namen und ist kein Platzhalter (0.4-Export: „[DNT-UNUSED] Bait Fisher“ bei den PoE1-Klassen)."""
    return bool(a.get("name")) and not a["name"].startswith("[DNT")


def _edges(raw: dict) -> list:
    """Verbindungen als [{from, to, orbitX?, orbitY?}]. Bis 0.5: eigene Liste „edges“. Ab 1.0 (Export 12/2026) stehen sie an
    den Knoten: „out“ = gerade Verbindungen, „connections“ = [{to, orbit, orbitX, orbitY}] = Bögen (Kreismittelpunkt)."""
    if "edges" in raw:
        return raw["edges"]
    found = {}
    for nid, n in raw["nodes"].items():
        arcs = {str(c["to"]): c for c in n.get("connections", []) if "to" in c}
        for to in [str(t) for t in n.get("out", [])] + list(arcs):
            key = frozenset((nid, to))
            c = arcs.get(to)
            if key in found and ("orbitX" in found[key] or not (c and "orbitX" in c)):
                continue
            e = {"from": nid, "to": to}
            if c and "orbitX" in c:
                e.update(orbitX=c["orbitX"], orbitY=c["orbitY"])
            found[key] = e
    return list(found.values())


class SkillTree:
    """line=None: immer der neueste Stand (cache/tree). line="0.5": fest diese Linie (für Builds aus älteren Ligen),
    folgt nur noch deren Hotfixes."""
    def __init__(self, cache_dir: Path, line=None, versions_file: Path = None):
        self.dir = cache_dir
        self.line = line
        self.versions_file = versions_file or (cache_dir / "versions.json")
        self.compact = self.dir / "compact.json"
        self.source_file = self.dir / "source.json"
        self._checked = False

    # ---------------------------------------------------------------- Zugriff
    def asset(self, name: str):
        p = self.dir / name
        return p if ASSET_NAME.match(name) and name != "data.json" and p.exists() else None

    def source(self) -> dict:
        try:
            return json.loads(self.source_file.read_text(encoding="utf-8"))
        except Exception:
            return {}

    def data(self, refresh=False) -> bytes:
        with _lock:
            if refresh:
                self._update(force=True)
            elif not self.compact.exists():
                self._update(force=True)
            elif not self._checked:
                # ältere Cache-Stände ohne Bilder/Version: neu laden bzw. neu aufbauen
                if not self.source() or not (self.dir / "group-background.webp").exists()                         or not (self.dir / "background.json").exists():
                    self._update(force=True)
                elif json.loads(self.compact.read_text(encoding="utf-8")).get("v") != BUILD_VERSION:
                    self._build(self.dir, self.source())
                if self.line:   # ältere Linie: Hotfixes dieser Liga mitnehmen (höchstens alle 6 Std. nachfragen)
                    try:
                        src = self.source()
                        if time.time() - src.get("checked", 0) >= CHECK_EVERY:
                            self._update(force=False)
                    except Exception:
                        pass
            self._checked = True
            return self.compact.read_bytes()

    # ---------------------------------------------------------- Aktualisieren
    def check_for_update(self) -> bool:
        """Fragt GitHub nach dem neuesten Stand; lädt ihn, wenn er neu ist. True = aktualisiert."""
        with _lock:
            src = self.source()
            if time.time() - src.get("checked", 0) < CHECK_EVERY and self.compact.exists():
                return False
            return self._update(force=False)

    def start_background_checks(self):
        def loop():
            while True:
                try:
                    if self.check_for_update():
                        print("Skill Tree aktualisiert:", self.source().get("label"))
                except Exception as err:  # offline o. Ä. – beim nächsten Mal wieder versuchen
                    print("Skill-Tree-Prüfung fehlgeschlagen:", err)
                time.sleep(CHECK_EVERY)
        threading.Thread(target=loop, daemon=True).start()

    def _latest(self):
        if self.line:
            v = next((v for v in versions(self.versions_file) if v["line"] == self.line), None)
            return {k: v[k] for k in ("sha", "label", "date")} if v else None
        try:
            j = json.loads(_fetch(LATEST_URL, timeout=15))
            return {"sha": j["sha"], "label": j["commit"]["message"].splitlines()[0][:40],
                    "date": j["commit"]["committer"]["date"][:10]}
        except Exception:
            return None

    def _update(self, force: bool) -> bool:
        src = self.source()
        latest = self._latest()
        if latest is None:
            if self.line:
                raise RuntimeError(f"Baum {self.line} ist bei GitHub nicht zu finden (oder offline)")
            if not force:
                raise RuntimeError("GitHub nicht erreichbar")
            latest = {"sha": "main", "label": "", "date": time.strftime("%Y-%m-%d")}
        if not force and latest["sha"] == src.get("sha") and self.compact.exists():
            self._save_source({**src, "checked": time.time()})
            return False
        self._download(latest)
        self._save_source({**latest, "checked": time.time(), "fetched": time.strftime("%Y-%m-%d")})
        return latest["sha"] != src.get("sha")

    def _save_source(self, src: dict):
        self.dir.mkdir(parents=True, exist_ok=True)
        self.source_file.write_text(json.dumps(src), encoding="utf-8")

    def _download(self, latest: dict):
        """Lädt einen Stand komplett in einen Zwischenordner und übernimmt ihn erst, wenn alles geklappt hat."""
        ref = latest["sha"]
        stage = self.dir.parent / (self.dir.name + ".new")
        shutil.rmtree(stage, ignore_errors=True)
        # Ordner lässt sich manchmal nicht löschen (OneDrive hält ihn fest) → weiterbenutzen, alte Dateien darin werden überschrieben
        stage.mkdir(parents=True, exist_ok=True)
        for old in stage.iterdir():
            if old.is_file():
                old.unlink(missing_ok=True)
        (stage / "data.json").write_bytes(_fetch(RAW_URL.format(ref=ref, path="data.json")))
        for name in BASE_ASSETS:
            (stage / name).write_bytes(_fetch(RAW_URL.format(ref=ref, path="assets/" + name)))
        for base in EXTRA_ASSETS:
            for ext in ("json", "webp"):
                try:
                    (stage / f"{base}.{ext}").write_bytes(_fetch(RAW_URL.format(ref=ref, path=f"assets/{base}.{ext}")))
                except urllib.error.HTTPError:
                    break
        # Klassenbilder für jede Klasse, die es im Baum gibt – auch für neue Klassen
        raw = json.loads((stage / "data.json").read_text(encoding="utf-8"))
        for c in raw["classes"]:
            if not any(_real_asc(a) for a in c.get("ascendancies", [])):
                continue
            for ext in ("json", "webp"):
                name = f"{art_sheet(c['name'])}.{ext}"
                try:
                    (stage / name).write_bytes(_fetch(RAW_URL.format(ref=ref, path="assets/" + name)))
                except urllib.error.HTTPError:
                    break  # kein Bild für diese Klasse – der Baum geht auch ohne
        self._build(stage, latest)
        self.dir.mkdir(parents=True, exist_ok=True)
        for f in stage.iterdir():
            f.replace(self.dir / f.name)
        shutil.rmtree(stage, ignore_errors=True)

    def _build(self, folder: Path, src: dict):
        """Baut compact.json aus dem Export (Verbindungen: altes Format „edges“, ab 1.0 an den Knoten, siehe _edges)."""
        raw = json.loads((folder / "data.json").read_text(encoding="utf-8"))
        classes, valid_asc = [], set()
        for idx, c in enumerate(raw["classes"]):
            # Bilder: background-<klasse> enthält Class0 = Grundklasse, Class<n> = n-te Aszendenz (Lücken mitgezählt)
            sheet = art_sheet(c["name"])
            key, has_art = "", False
            try:
                frames = json.loads((folder / f"{sheet}.json").read_text(encoding="utf-8"))["frames"]
                key = next(k for k in frames if k.endswith(":Class0"))[:-1]   # z. B. "classWitch:Class"
                has_art = (folder / f"{sheet}.webp").exists()
            except (OSError, ValueError, KeyError, StopIteration):
                pass
            asc = [{"id": a["id"], "name": a["name"], **({"art": f"{key}{i + 1}"} if has_art else {})}
                   for i, a in enumerate(c.get("ascendancies", [])) if _real_asc(a)]
            if not asc:
                continue  # PoE1-Klassen ohne PoE2-Aszendenzen
            valid_asc.update(a["id"] for a in asc)
            cls = {"idx": idx, "name": c["name"], "asc": asc}
            if has_art:
                cls["art"] = {"sheet": sheet, "base": f"{key}0"}
            classes.append(cls)

        nodes, masteries = {}, []
        groups = raw.get("groups", {})
        if isinstance(groups, list):
            groups = {str(i): g for i, g in enumerate(groups) if g}
        for nid, n in raw["nodes"].items():
            if nid == "root" or "x" not in n or n.get("isMultipleChoiceOption"):
                continue
            asc = n.get("ascendancyId")
            if asc and asc not in valid_asc:
                continue
            if n.get("isMastery") and not n.get("stats"):
                # nur Hintergrund-Muster der Gruppe: leuchtet, sobald ein Knoten der Gruppe geskillt ist
                if n.get("activeEffectImage") and not asc:
                    m = [round(n["x"], 1), round(n["y"], 1), n["activeEffectImage"],
                         sorted({str(x) for x in groups.get(str(n.get("group")), {}).get("nodes", []) + n.get("in", []) + n.get("out", [])} - {nid})]
                    lock = (n.get("unlockConstraint") or {}).get("ascendancy")
                    if lock:
                        m.append(lock)   # nur mit dieser Aszendenz sichtbar
                    masteries.append(m)
                continue
            if n.get("classStartIndex") is not None:
                kind = "start"
            elif n.get("isAscendancyStart"):
                kind = "ascStart"
            elif n.get("isKeystone"):
                kind = "keystone"
            elif n.get("isJewelSocket"):
                kind = "jewel"
            elif n.get("isNotable"):
                kind = "notable"
            else:
                kind = "normal"
            node = {"x": round(n["x"], 1), "y": round(n["y"], 1), "k": kind, "n": clean(n.get("name") or ""),
                    "s": [clean(s) for s in n.get("stats", [])], "i": n.get("icon") or ""}
            if n.get("id"):
                node["sid"] = n["id"]   # Name im Spiel (PassiveSkills-Tabelle), z. B. "strength89" – für Build-Dateien
            if asc:
                node["a"] = asc
            if n.get("classStartIndex") is not None:
                node["c"] = n["classStartIndex"]
            if n.get("isGenericAttribute"):
                node["attr"] = 1
            if n.get("flavourText"):
                ft = n["flavourText"]
                node["f"] = clean("\n".join(ft) if isinstance(ft, list) else ft)
            if n.get("isMultipleChoice"):
                opts = [o for o in raw["nodes"].values() if str(o.get("multipleChoiceParent")) == nid]
                node["opt"] = [{"n": o.get("name"), "s": [clean(s) for s in o.get("stats", [])]} for o in opts]
            nodes[nid] = node

        # Aszendenzen ohne eigene Knoten (z. B. Abyssal Lich: nur Abwandlung der Lich, Ersatzknoten fehlen im Export)
        used = {n["a"] for n in nodes.values() if "a" in n}
        for c in classes:
            c["asc"] = [a for a in c["asc"] if a["id"] in used]

        edges = []
        for e in _edges(raw):
            a, b = str(e["from"]), str(e["to"])
            if a not in nodes or b not in nodes:
                continue
            if bool(nodes[a].get("a")) != bool(nodes[b].get("a")):
                continue  # keine Verbindung zwischen Hauptbaum und Aszendenz
            edge = [a, b]
            if "orbitX" in e:
                edge += [round(e["orbitX"], 1), round(e["orbitY"], 1)]
            edges.append(edge)

        out = {"v": BUILD_VERSION, "line": self.line or line_of(src.get("label", "")), "fetched": src.get("fetched") or time.strftime("%Y-%m-%d"), "src": src.get("label", ""),
               "srcDate": src.get("date", ""), "classes": classes, "nodes": nodes, "edges": edges,
               "masteries": masteries}
        (folder / "compact.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
