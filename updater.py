"""Updates für installierte Kopien: neueste Version (Git-Tag vX.Y.Z) von GitHub laden und Programmdateien ersetzen.

- Fragt höchstens einmal pro Stunde https://api.github.com/repos/<REPO>/tags (ohne persönliche Daten, ohne Konto).
- Lädt den Quellcode des Tags als ZIP (`/zipball/<tag>`); „Was ist neu“ = Commit-Text der Version.
- Die Entwickler-Kopie (CLAUDE.md oder .git im Ordner) aktualisiert sich nie selbst.
- Ersetzt nur Programmdateien (app/, tools/, *.py, README.md, Install.bat). data/ und cache/ bleiben unberührt.
- Ablauf: ZIP laden und prüfen → nach update.new/ entpacken → alte Dateien nach update.old/ → neue rein.
  Geht beim Tauschen etwas schief, wird update.old/ zurückgelegt.
"""

import json
import os
import re
import shutil
import threading
import time
import urllib.request
import zipfile
from io import BytesIO
from pathlib import Path

import version

API = os.environ.get("POE2C_UPDATE_API", "https://api.github.com").rstrip("/")  # zum Testen umbiegbar
HEADERS = {"User-Agent": "PoE2-Companion/1.0 (private tool)", "Accept": "application/vnd.github+json"}
CHECK_EVERY = 3600  # 2 Anfragen pro Prüfung; GitHub erlaubt ohne Konto 60 pro Stunde und Anschluss
MAX_ZIP = 50 * 1024 * 1024
TAG = re.compile(r"^v?(\d+)\.(\d+)\.(\d+)$")
TOP_FILES = re.compile(r"^([A-Za-z0-9_]+\.py|README\.md|Install\.bat|LICENSE)$")
TOP_DIRS = ("app", "tools")


def parse(tag: str):
    m = TAG.match(tag or "")
    return tuple(int(x) for x in m.groups()) if m else None


def safe(name: str) -> bool:
    """Kein absoluter Pfad, kein „..“, keine Laufwerksangabe."""
    if not name or name.startswith(("/", "\\")) or "\\" in name or ":" in name:
        return False
    parts = name.split("/")
    return not any(p in ("", ".", "..") for p in parts)


def allowed(name: str) -> bool:
    """Nur Programmdateien übernehmen – nichts in data/ oder cache/, keine .gitignore o. Ä."""
    parts = name.split("/")
    if len(parts) == 1:
        return bool(TOP_FILES.match(parts[0]))
    return parts[0] in TOP_DIRS and "__pycache__" not in parts


class Updater:
    def __init__(self, root: Path):
        self.root = root
        self.state_file = root / "cache" / "update.json"
        self.dev = (root / "CLAUDE.md").exists() or (root / ".git").exists()
        self.lock = threading.Lock()
        try:
            self.state = json.loads(self.state_file.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            self.state = {}

    @property
    def enabled(self) -> bool:
        return bool(version.REPO) and not self.dev

    def _get(self, url: str, limit: int, timeout=30) -> bytes:
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read(limit + 1)
        if len(body) > limit:
            raise ValueError("Download too large")
        return body

    def _check(self):
        tags = json.loads(self._get(f"{API}/repos/{version.REPO}/tags?per_page=100", 2 * 1024 * 1024))
        tags = [t for t in tags if parse(t.get("name", ""))]
        top = max(tags, key=lambda t: parse(t["name"]), default=None)
        best, notes = (top["name"] if top else ""), ""
        if top:
            try:  # Was ist neu: Commit-Text der Version ohne die erste Zeile (tools/release.py schreibt ihn)
                msg = json.loads(self._get(f"{API}/repos/{version.REPO}/commits/{top['commit']['sha']}", 1024 * 1024))["commit"]["message"]
                notes = re.sub(r"(?im)^co-authored-by:.*$", "", msg.split("\n", 1)[1]).strip() if "\n" in msg else ""
            except Exception:
                pass
        self.state = {
            "checked": time.time(), "tag": best, "notes": notes[:4000],
            "page": f"https://github.com/{version.REPO}/commits/{best}" if best else "",
            "zip": f"{API}/repos/{version.REPO}/zipball/{best}" if best else "",
        }
        self.state_file.parent.mkdir(parents=True, exist_ok=True)
        self.state_file.write_text(json.dumps(self.state), encoding="utf-8")

    def status(self, force=False) -> dict:
        info = {"current": version.VERSION, "dev": self.dev, "enabled": self.enabled}
        if not self.enabled:
            return info
        with self.lock:
            if force or time.time() - self.state.get("checked", 0) > CHECK_EVERY:
                try:
                    self._check()
                except Exception as e:  # offline oder GitHub-Limit: alten Stand zeigen
                    info["error"] = str(e)
        latest, cur = parse(self.state.get("tag", "")), parse(version.VERSION)
        info.update(latest=self.state.get("tag", ""), notes=self.state.get("notes", ""), page=self.state.get("page", ""),
                    checked=self.state.get("checked", 0),
                    available=bool(latest and cur and latest > cur and self.state.get("zip")))
        return info

    def install(self) -> dict:
        info = self.status(force=True)
        if not info.get("available"):
            raise ValueError(info.get("error") or "Kein Update verfügbar")
        with self.lock:
            data = self._get(self.state["zip"], MAX_ZIP, timeout=120)
            files = self._read_zip(data)
            new, old = self.root / "update.new", self.root / "update.old"
            for d in (new, old):
                shutil.rmtree(d, ignore_errors=True)
            for name, body in files.items():
                p = new / name
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(body)
            self._swap(new, old)
            shutil.rmtree(new, ignore_errors=True)
        return {"ok": True, "version": info["latest"]}

    def _read_zip(self, data: bytes) -> dict:
        with zipfile.ZipFile(BytesIO(data)) as z:
            names = [i.filename for i in z.infolist() if not i.is_dir()]
            # Ein gemeinsamer oberster Ordner (z. B. „PoE2-Companion/“) wird weggelassen
            tops = {n.split("/", 1)[0] for n in names}
            strip = len(tops) == 1 and all("/" in n for n in names)
            out, total = {}, 0
            for info in z.infolist():
                if info.is_dir():
                    continue
                name = info.filename.split("/", 1)[1] if strip else info.filename
                if not safe(name):
                    raise ValueError(f"Invalid path in the update: {info.filename}")
                if not allowed(name):
                    continue  # z. B. .gitignore – wird nicht installiert
                total += info.file_size
                if total > 4 * MAX_ZIP:
                    raise ValueError("Unpacked update too large")
                out[name] = z.read(info)
        if "server.py" not in out or "app/index.html" not in out or "version.py" not in out:
            raise ValueError("Update incomplete")
        return out

    def _program_paths(self):
        for d in TOP_DIRS:
            if (self.root / d).exists():
                yield self.root / d
        for p in self.root.iterdir():
            if p.is_file() and TOP_FILES.match(p.name):
                yield p

    def _swap(self, new: Path, old: Path):
        old.mkdir()
        moved, placed = [], []
        try:
            for p in list(self._program_paths()):
                p.rename(old / p.name)
                moved.append(p.name)
            for p in list(new.iterdir()):
                p.rename(self.root / p.name)
                placed.append(p.name)
        except OSError:
            # zurückrollen: neu hingelegte Dateien weg, alte wieder an ihren Platz
            for name in placed:
                t = self.root / name
                shutil.rmtree(t, ignore_errors=True) if t.is_dir() else t.unlink(missing_ok=True)
            for name in moved:
                (old / name).rename(self.root / name)
            raise
