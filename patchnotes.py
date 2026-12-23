"""Patch Notes von Path of Exile 2 zum Durchsuchen (GET /api/patchnotes).

Quelle: die Versionsseiten von poe2db.tw (Text von GGG, dort unter CC BY-NC-SA 3.0). Das Forum auf pathofexile2.com liefert die
Texte nur über eine interne Schnittstelle, und die schließt GGG für fremde Programme aus (developer/docs, „Available Resources“) →
nicht benutzen. Welche Versionen es gibt, steht auf der Startseite von poe2db (nur die laufende Liga) und in KNOWN.

Antwort: {checked, next, patches: [{v, title, date, seen?, url, blocks: [...]}]} neueste zuerst. date = Tag oder UTC-Zeitpunkt, auch in der
Zukunft; next = [{v, date}] angekündigte Patches, zu denen es noch keine Patch Notes gibt. blocks in Reihenfolge der Seite:
  ["h", Stufe 1–2, Text] · ["p", HTML] · ["i", Tiefe ab 0, HTML]. HTML = hier selbst erzeugt, nur <a>/<b>/<em>, alles andere maskiert.
"""

import html
import json
import re
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from pathlib import Path

BASE = "https://poe2db.tw/us/"
HEADERS = {"User-Agent": "Mozilla/5.0 PoE2-Companion/1.0 (private tool)"}
VERSION = 2              # erhöhen, wenn sich das Format ändert
CHECK = 6 * 3600         # so oft nach neuen Versionen sehen
AGAIN = 24 * 3600        # die neuesten Seiten werden noch ergänzt (Hotfixes) → täglich neu holen
RECENT = 3
# Wann der Patch erschienen ist (nicht, wann GGG die Patch Notes gepostet hat – bei großen Updates liegt eine Woche dazwischen). Neuere:
# Startseite von poe2db, dort stehen der laufende und der nächste Patch mit Uhrzeit; sonst `seen` = wann der Companion ihn zuerst sah.
KNOWN = {"0.1.0": "2024-12-06", "0.1.1": "2025-01-17", "0.2.0": "2025-04-04", "0.2.1": "2025-06-06", "0.3.0": "2025-08-29", "0.3.1": "2025-10-01",
         "0.4.0": "2025-12-12", "0.5.0": "2026-05-29T20:00Z", "0.5.1": "2026-06-05", "0.5.2": "2026-06-12", "0.5.3": "2026-06-19", "0.5.4": "2026-06-25",
         "0.5.5": "2026-09-04T20:00Z", "1.0.0": "2026-12-11T19:00Z", "1.0.0B": "2026-12-14T20:35Z", "1.0.0C": "2026-12-17T00:06Z", "1.0.1": "2026-12-23T21:00Z"}
NAME = re.compile(r"^\d+\.\d+\.\d+[A-Za-z]?$")
KINDS = (("Unique", "u"), ("gem", "g"), ("PassiveSkill", "p"))   # Link-Klasse bei poe2db → wovon die Zeile handelt


def order(v: str):
    m = re.match(r"(\d+)\.(\d+)\.(\d+)([A-Z]?)", v)
    return int(m[1]), int(m[2]), int(m[3]), m[4]


class Notes(HTMLParser):
    """Liest nur den Kasten id="markContent"."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.blocks, self.title = [], ""
        self.div = 0            # offene <div> im Kasten, 0 = außerhalb
        self.lists = 0
        self.kind = None        # was gerade gesammelt wird: h1–h4, p, li
        self.out, self.stack = [], []
        self.skip = 0           # Countdown-Zahlen
        self.strong = 0         # Zeichen, die fett stehen: ein ganz fetter Absatz ist eine Überschrift

    def flush(self):
        text = re.sub(r"\s+", " ", "".join(self.out)).strip()
        for t in reversed(self.stack):
            text += f"</{t}>"
        text = re.sub(r"<(a|b|em)\b[^>]*>\s*</\1>", "", text).strip()
        kind, self.out, self.stack = self.kind, [], []
        plain = html.unescape(re.sub(r"<[^>]+>", "", text)).strip()
        strong, self.strong = self.strong, 0
        if not plain:
            return
        if kind == "h1":
            self.title = self.title or plain
        elif kind and kind[0] == "h":
            self.blocks.append(["h", int(kind[1]), plain.rstrip(":")])   # Stufe hier noch wie im HTML, parse() macht 1–2 daraus
        elif kind == "li":
            self.blocks.append(["i", max(0, self.lists - 1), text])
        elif len(plain) < 70 and (strong >= len(plain) - 1 or not re.search(r"[.!?)]$", plain)):
            self.blocks.append(["h", 9, plain.rstrip(":")])
        elif not re.search(r"goes live (today|tomorrow)", plain):   # stimmt am nächsten Tag nicht mehr, das Datum steht im Kopf
            self.blocks.append(["p", text])

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if not self.div:
            if tag == "div" and a.get("id") == "markContent":
                self.div = 1
            return
        if tag == "div":
            self.flush()
            self.div += 1
            self.kind = "p"
        elif tag in ("h1", "h2", "h3", "h4", "p", "li"):
            if tag == "p" and self.kind == "li":   # Absatz im Listenpunkt
                self.out.append(" ")
                return
            self.flush()
            self.kind = tag
        elif tag in ("ul", "ol"):
            self.flush()
            self.lists += 1
            self.kind = None
        elif tag == "br":
            self.out.append(" ")
        elif tag == "span" and "data-countdown" in a:
            self.skip = 1
        elif tag == "a" and a.get("href") and not a["href"].startswith("#"):
            href = a["href"]
            if not re.match(r"https?://", href):
                href = "https://poe2db.tw" + href if href.startswith("/") else BASE + href
            k = next((k for word, k in KINDS if word in (a.get("class") or "")), "")
            self.out.append(f'<a href="{html.escape(href)}"{f""" class="gp-{k}" """.rstrip() if k else ""} target="_blank" rel="noopener">')
            self.stack.append("a")
        elif tag in ("strong", "b", "em", "i"):
            t = "b" if tag in ("strong", "b") else "em"
            self.out.append(f"<{t}>")
            self.stack.append(t)

    def handle_endtag(self, tag):
        if not self.div:
            return
        if tag == "div":
            self.flush()
            self.div -= 1
        elif tag in ("h1", "h2", "h3", "h4", "li") or (tag == "p" and self.kind == "p"):
            self.flush()
            self.kind = None
        elif tag in ("ul", "ol"):
            self.flush()
            self.lists -= 1
            self.kind = None
        elif tag == "span":
            self.skip = 0
        else:
            t = {"strong": "b", "b": "b", "em": "em", "i": "em", "a": "a"}.get(tag)
            if t and self.stack and self.stack[-1] == t:
                self.stack.pop()
                self.out.append(f"</{t}>")

    def handle_data(self, data):
        if self.div and not self.skip and (self.kind or data.strip()):
            self.kind = self.kind or "p"
            self.out.append(html.escape(data, quote=False))
            if "b" in self.stack:
                self.strong += len(data.strip())


def parse(page: str) -> dict:
    n = Notes()
    n.feed(page)
    n.close()
    b = n.blocks
    main = min((x[1] for x in b if x[0] == "h"), default=9)   # manche Seiten benutzen nur <h3> oder nur fette Absätze
    for x in b:
        if x[0] == "h":
            x[1] = 1 if x[1] == main or x[2].startswith("Update") else 2
    # Überschriften ohne Inhalt darunter weglassen (z. B. der wiederholte Titel ganz oben)
    keep = [x for i, x in enumerate(b) if x[0] != "h" or (i + 1 < len(b) and (b[i + 1][0] != "h" or b[i + 1][1] > x[1]))]
    return {"title": n.title, "blocks": keep}


def fetch(path: str) -> str:
    with urllib.request.urlopen(urllib.request.Request(BASE + path, headers=HEADERS), timeout=30) as resp:
        return resp.read().decode("utf-8", "replace")


class PatchNotes:
    def __init__(self, cache_dir: Path):
        self.file = cache_dir / "patchnotes.json"
        self.lock = threading.Lock()

    def data(self, refresh=False) -> bytes:
        with self.lock:
            try:
                old = json.loads(self.file.read_text(encoding="utf-8"))
                if old.get("format") != VERSION:
                    old = None
            except (OSError, ValueError):
                old = None
            now = time.time()
            if old and now - old["checked"] < (600 if refresh else CHECK):
                return self.file.read_bytes()
            have = {p["v"]: p for p in (old or {}).get("patches", [])}
            try:
                front = fetch("")
                found = set(re.findall(r'href="(?:/us/)?Version_([\w.]+)"', front))
            except Exception:
                if old:
                    return self.file.read_bytes()   # offline: alten Stand weiter benutzen
                raise
            dates = {v.upper(): time.strftime("%Y-%m-%dT%H:%MZ", time.gmtime(int(t))) for t, v in
                     re.findall(r"""data-displaytime=['"](\d+)['"]></div>\s*<div><a[^>]*href="(?:/us/)?Version_([\w.]+)\"""", front) if NAME.match(v)}
            names = sorted({v.upper() for v in found if NAME.match(v)} | set(KNOWN) | set(have), key=order, reverse=True)
            want = [v for i, v in enumerate(names) if v not in have or (i < RECENT and (refresh or now - have[v]["at"] > AGAIN))]

            def one(v):
                try:
                    p = parse(fetch("Version_" + v))
                    return {"v": v, "title": p["title"], "url": BASE + "Version_" + v, "at": now, "blocks": p["blocks"]} if p["blocks"] else None
                except Exception:
                    return None   # beim nächsten Nachsehen wieder

            with ThreadPoolExecutor(4) as pool:
                for p in pool.map(one, want):
                    if p:
                        was = have.get(p["v"])
                        have[p["v"]] = {**p, "date": (was or {}).get("date", ""), "seen": was.get("seen", "") if was else time.strftime("%Y-%m-%d") if old else ""}
            for v, p in have.items():
                p["date"] = dates.get(v) or KNOWN.get(v) or p["date"]
            if not have:
                raise ValueError("no patch notes found")
            out = {"format": VERSION, "checked": now, "next": [{"v": v, "date": d} for v, d in dates.items() if v not in have], "patches": [have[v] for v in names if v in have]}
            self.file.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.file.with_suffix(".tmp")
            tmp.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
            tmp.replace(self.file)
            return self.file.read_bytes()
