"""Mods von Waystones, Tablets und Relikten für die Stash-Suche (Seite „Stash search“).

poe2db hat dafür keine einheitliche Seite, deshalb direkt aus den Spieldateien (RePoE mods.json): alle Präfixe/Suffixe
der drei Bereiche, die laut spawn_weights wirklich rollen. Die Mods der Ausrüstung liefert craftdb.py.
Einmal am Tag nach cache/items/search.json; offline gilt der alte Stand.
"""

import gzip
import json
import re
import threading
import time
import urllib.request
from pathlib import Path

URL = "https://repoe-fork.github.io/poe2/mods.json"
HEADERS = {"User-Agent": "PoE2-Companion/1.0 (private tool)", "Accept-Encoding": "gzip"}
TTL = 24 * 3600
VERSION = 1   # erhöhen, wenn sich das Format ändert
DOMAINS = {"area": "waystone", "tablet": "tablet", "sanctum_relic": "relic"}
MARKUP = re.compile(r"\[(?:[^|\]]+\|)?([^\]]+)\]")
_lock = threading.Lock()


def rows(mods: dict) -> dict:
    """{waystone|tablet|relic: [[1 Präfix/2 Suffix, Text, Name, [Tags, auf denen er rollt]]]}"""
    out = {k: [] for k in DOMAINS.values()}
    for m in mods.values():
        kind, side = DOMAINS.get(m.get("domain")), {"prefix": 1, "suffix": 2}.get(m.get("generation_type"))
        tags = [w["tag"] for w in m.get("spawn_weights") or [] if w.get("weight")]
        if not kind or not side or not tags or not m.get("text"):
            continue
        row = [side, MARKUP.sub(r"\1", m["text"]), m.get("name") or "", tags]
        if row not in out[kind]:
            out[kind].append(row)
    return out


class SearchDB:
    def __init__(self, cache_dir: Path):
        self.file = cache_dir / "search.json"

    def data(self) -> bytes:
        with _lock:
            try:
                j = json.loads(self.file.read_text(encoding="utf-8"))
                if j.get("v") == VERSION and time.time() - j.get("checked", 0) < TTL:
                    return self.file.read_bytes()
            except (OSError, ValueError):
                j = None
            try:
                with urllib.request.urlopen(urllib.request.Request(URL, headers=HEADERS), timeout=60) as resp:
                    raw = resp.read()
                    if resp.headers.get("Content-Encoding") == "gzip":
                        raw = gzip.decompress(raw)
                out = {"v": VERSION, "checked": time.time(), **rows(json.loads(raw))}
                if not all(out[k] for k in DOMAINS.values()):
                    raise ValueError("no mods found")
            except Exception:
                if j and j.get("v") == VERSION:
                    return self.file.read_bytes()   # offline: alten Stand weiter benutzen
                raise
            self.file.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.file.with_suffix(".tmp")
            tmp.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            tmp.replace(self.file)
            return self.file.read_bytes()
