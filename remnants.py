"""Welche Belohnungen es bei Remnants gibt („Runeshape Combinations“): Name und mögliche Anzahl, von poe2db.

Damit erkennt die Oberfläche verlesene Zeilen (app/stashscan/remnants.js). Einmal pro Woche nach cache/items/remnants.json;
offline gilt der alte Stand, ganz ohne Liste zählen die Namen mit Preis.
"""

import html
import json
import re
import threading
import time
import urllib.request
from pathlib import Path

URL = "https://poe2db.tw/us/Runeshape_Combinations"
HEADERS = {"User-Agent": "Mozilla/5.0 PoE2-Companion/1.0 (private tool)"}
TTL = 7 * 24 * 3600
RETRY = 3600
VERSION = 1
HEAD = re.compile(r'justify-content-between"><div>(.*?)</div>', re.S)
ROW = re.compile(r"^(.*?)(?: x(\d+))? Lv\d+(?:-\d+|\+)$")
_lock = threading.Lock()


def rows(page: str) -> list:
    """[[Name, [Anzahlen], 1 = Quest-Item (unverkäuflich)]]"""
    start = page.find('id="RuneshapeCombinations"')
    if start < 0:
        return []
    end = page.find('class="tab-pane', start + 60)
    out = {}
    for block in page[start:end if end > 0 else None].split('<div class="col">')[1:]:
        head = HEAD.search(block)
        m = head and ROW.match(re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", head[1]))).strip())
        if not m:
            continue
        one = out.setdefault(m[1], [m[1], [], 0])
        n = int(m[2] or 1)
        if n not in one[1]:
            one[1].append(n)
        if "QuestItem" in head[1]:
            one[2] = 1
    return list(out.values())


class Remnants:
    def __init__(self, cache_dir: Path):
        self.file = cache_dir / "remnants.json"
        self.failed = 0

    def data(self) -> bytes:
        with _lock:
            old = None
            try:
                old = json.loads(self.file.read_text(encoding="utf-8"))
                if old.get("v") != VERSION:
                    old = None
            except (OSError, ValueError):
                pass
            if (old and time.time() - old["checked"] < TTL) or time.time() - self.failed < RETRY:
                return json.dumps(old or {"list": []}).encode()
            try:
                with urllib.request.urlopen(urllib.request.Request(URL, headers=HEADERS), timeout=20) as r:
                    found = rows(r.read().decode("utf-8", "replace"))
                if len(found) < 50:
                    raise ValueError("list not found")
                old = {"v": VERSION, "checked": time.time(), "list": found}
                self.file.parent.mkdir(parents=True, exist_ok=True)
                self.file.write_text(json.dumps(old, ensure_ascii=False), encoding="utf-8")
            except (OSError, ValueError):
                self.failed = time.time()
            return json.dumps(old or {"list": []}).encode()
