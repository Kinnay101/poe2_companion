"""Build-Planner-Ordner von PoE2 (Dokumente/My Games/Path of Exile 2/BuildPlanner).

Das Spiel liest dort *.build-Dateien (JSON, Format siehe pathofexile.com/developer/docs/game)
und zeigt den Build im Spiel an. Der Companion listet die Dateien, liest sie und kann eigene
Pläne dorthin schreiben. Er schreibt nur in diesen einen Ordner.
"""

import json
import re
from pathlib import Path

NAME = re.compile(r'^[^\\/:*?"<>|\x00-\x1f]{1,100}\.build$')
MAX_BYTES = 2 * 1024 * 1024


def documents_dir() -> Path:
    """Echter Dokumente-Ordner (kann per OneDrive umgeleitet sein)."""
    try:
        import ctypes
        from ctypes import wintypes

        class GUID(ctypes.Structure):
            _fields_ = [("d1", wintypes.DWORD), ("d2", wintypes.WORD), ("d3", wintypes.WORD), ("d4", ctypes.c_ubyte * 8)]

        # FOLDERID_Documents {FDD39AD0-238F-46AF-ADB4-6C85480369C7}
        fid = GUID(0xFDD39AD0, 0x238F, 0x46AF, (ctypes.c_ubyte * 8)(0xAD, 0xB4, 0x6C, 0x85, 0x48, 0x03, 0x69, 0xC7))
        out = ctypes.c_wchar_p()
        if ctypes.windll.shell32.SHGetKnownFolderPath(ctypes.byref(fid), 0, None, ctypes.byref(out)) == 0:
            path = Path(out.value)
            ctypes.windll.ole32.CoTaskMemFree(out)
            return path
    except Exception:
        pass
    return Path.home() / "Documents"


def game_dir() -> Path:
    return documents_dir() / "My Games" / "Path of Exile 2"


def planner_dir() -> Path:
    return game_dir() / "BuildPlanner"


def listing() -> dict:
    d = planner_dir()
    files = []
    if d.is_dir():
        for f in sorted(d.glob("*.build"), key=lambda f: f.stat().st_mtime, reverse=True):
            files.append({"name": f.name, "size": f.stat().st_size, "mtime": int(f.stat().st_mtime)})
    return {"dir": str(d), "game": game_dir().is_dir(), "exists": d.is_dir(), "files": files}


def _file(name: str) -> Path:
    if not NAME.match(name) or ".." in name:
        raise ValueError("Ungültiger Dateiname")
    return planner_dir() / name


def read(name: str) -> bytes:
    f = _file(name)
    if not f.is_file():
        raise FileNotFoundError(name)
    return f.read_bytes()


def write(name: str, body: bytes) -> str:
    if len(body) > MAX_BYTES:
        raise ValueError("Datei zu groß")
    build = json.loads(body.decode("utf-8"))
    if not isinstance(build, dict) or not isinstance(build.get("name"), str):
        raise ValueError("Keine gültige Build-Datei")
    f = _file(name)
    if not game_dir().is_dir():
        raise FileNotFoundError("PoE2-Ordner nicht gefunden – ist das Spiel auf diesem Rechner installiert?")
    f.parent.mkdir(exist_ok=True)
    tmp = f.with_suffix(".tmp")
    tmp.write_text(json.dumps(build, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(f)
    return str(f)
