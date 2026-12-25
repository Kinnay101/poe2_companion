"""PoE2 Companion – kleiner lokaler Server (nur Python-Standardbibliothek).

Startet einen Webserver auf 127.0.0.1, liefert die Oberfläche aus app/ aus
und speichert alle Daten in data/companion.json (liegt in OneDrive → Sync
zwischen PC und Laptop). Öffnet die Oberfläche als eigenes App-Fenster (Edge/Chrome).

Aufruf:
    pythonw server.py            # Server starten (falls nötig) + Fenster öffnen
    python  server.py --no-window  # nur Server, kein Fenster (zum Entwickeln)
    (--restart: intern nach einem Update – kein neues Fenster, Leerlauf-Ende bleibt)
    (--wake: Knopf „Companion neu starten“ im offenen Fenster, über den Link poe2-companion: – ebenfalls ohne neues Fenster)
"""

import json
import mimetypes
import os
import re
import secrets
import shutil
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import buildplanner
import datacheck
from itemdb import ItemDB
from atlastree import AtlasTree, LINE as ATLAS_LINE
from craftdb import CraftDB
from patchnotes import PatchNotes
from searchdb import SearchDB
import market
from logwatch import LogWatcher
from programs import Programs
from remnants import Remnants
from skilltree import LINE, SkillTree, line_of, versions as tree_versions
from stashshot import StashShot
from updater import Updater
from winocr import Reader

ROOT = Path(__file__).resolve().parent
APP_DIR = ROOT / "app"
DATA_DIR = ROOT / "data"
DATA_FILE = DATA_DIR / "companion.json"
BACKUP_DIR = DATA_DIR / "backups"
IMAGE_DIR = DATA_DIR / "images"
IMAGE_TYPES = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif"}
IMAGE_NAME = re.compile(r"^[a-z0-9]+\.(png|jpg|webp|gif)$")
MAX_IMAGE_BYTES = 25 * 1024 * 1024
ORPHAN_DAYS = 14  # nicht mehr benutzte Bilder werden erst nach 14 Tagen gelöscht

HOST = "127.0.0.1"
PORT = 8765
URL = f"http://{HOST}:{PORT}/"
ALLOWED_HOSTS = {f"{HOST}:{PORT}", f"localhost:{PORT}"}
IDLE_EXIT_SECONDS = 30 * 60  # Server beendet sich, wenn 30 Min. kein Fenster mehr offen ist
WAKE_SCHEME = "poe2-companion"  # eigener Link, mit dem das offene Fenster den beendeten Server wieder starten kann
WAKE_READY = False
BACKUPS_TO_KEEP = 14

_last_request = time.time()
_write_lock = threading.Lock()
LOG = None  # LogWatcher, wird in main() gestartet
SHOT = None  # StashShot (Stash-Bewertung), wird in main() gestartet
TREE = SkillTree(ROOT / "cache" / "tree")
TREE_LINES = {}   # ältere Baum-Linien (z. B. "0.5") für Builds aus früheren Ligen → cache/tree-<linie>/


def tree_for(line: str):
    """Baum einer Linie: leer oder aktuelle Linie = Haupt-Baum, sonst eigener Ordner (erst bei Bedarf geladen)."""
    if not line:
        return TREE
    if not LINE.match(line):
        raise ValueError("unknown tree version")
    if line_of(TREE.source().get("label", "")) == line:
        return TREE
    if line not in TREE_LINES:
        TREE_LINES[line] = SkillTree(ROOT / "cache" / f"tree-{line}", line=line, versions_file=TREE.versions_file)
    return TREE_LINES[line]
ITEMS = ItemDB(ROOT / "cache" / "items")
ATLAS = AtlasTree(ROOT / "cache" / "atlas")
ATLAS_LINES = {}   # ältere Atlas-Linien (Builds aus früheren Ligen) → cache/atlas-<linie>/


def atlas_line() -> str:
    """Linie des aktuellen Atlas (aus dem Cache, sonst aus der Versionsliste)."""
    try:
        line = json.loads(ATLAS.file.read_text(encoding="utf-8")).get("line")
        if line:
            return line
    except (OSError, ValueError):
        pass
    vs = ATLAS.versions()
    return vs[0]["line"] if vs else ""


def atlas_for(line: str):
    """Atlas einer Linie: leer oder aktuelle Linie = Haupt-Atlas, sonst eigener Ordner (erst bei Bedarf geladen)."""
    if not line or line == atlas_line():
        return ATLAS
    if not ATLAS_LINE.match(line):
        raise ValueError("unknown atlas version")
    if line not in ATLAS_LINES:
        ATLAS_LINES[line] = AtlasTree(ROOT / "cache" / f"atlas-{line}", line=line, versions_file=ATLAS.versions_file)
    return ATLAS_LINES[line]
CRAFT = CraftDB(ROOT / "cache" / "craft")
SEARCH = SearchDB(ROOT / "cache" / "items")
PATCHES = PatchNotes(ROOT / "cache")  # Patch Notes des Spiels
REMNANTS = Remnants(ROOT / "cache" / "items")
READER = Reader()  # Texterkennung von Windows (Remnant-Belohnungen)
UPDATER = Updater(ROOT)
PROGRAMS = Programs(DATA_DIR, ROOT / "cache" / "program-icons")
ThreadingHTTPServer.request_queue_size = 64   # Standard 5: bei vielen Bildern auf einmal lehnt Windows sonst Verbindungen ab
SERVER = None  # ThreadingHTTPServer, für den Neustart nach einem Update


# ---------------------------------------------------------------- Daten ----

def file_version() -> str:
    return str(DATA_FILE.stat().st_mtime_ns) if DATA_FILE.exists() else "0"


def L(de: str, en: str) -> str:
    """Fehlertexte in der Sprache der App (wie L() in app.js: Englisch, außer Deutsch ist eingestellt)."""
    try:
        return de if (read_data() or {}).get("settings", {}).get("lang") == "de" else en
    except Exception:
        return en


def read_data():
    if not DATA_FILE.exists():
        return None
    with open(DATA_FILE, encoding="utf-8") as f:
        return json.load(f)


def daily_backup():
    """Vor dem ersten Speichern des Tages eine Kopie ablegen, alte aufräumen."""
    if not DATA_FILE.exists():
        return
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    target = BACKUP_DIR / f"companion-{time.strftime('%Y-%m-%d')}.json"
    if not target.exists():
        shutil.copy2(DATA_FILE, target)
    for old in sorted(BACKUP_DIR.glob("companion-*.json"))[:-BACKUPS_TO_KEEP]:
        old.unlink(missing_ok=True)


def write_data(data) -> str:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    daily_backup()
    tmp = DATA_FILE.with_suffix(".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    # OneDrive hält die Datei beim Sync manchmal kurz fest → ein paar Versuche
    for attempt in range(10):
        try:
            os.replace(tmp, DATA_FILE)
            break
        except PermissionError:
            if attempt == 9:
                raise
            time.sleep(0.2)
    return file_version()


def save_image(body: bytes, content_type: str) -> str:
    ext = IMAGE_TYPES[content_type]
    IMAGE_DIR.mkdir(parents=True, exist_ok=True)
    name = f"{time.strftime('%Y%m%d')}{secrets.token_hex(5)}.{ext}"
    (IMAGE_DIR / name).write_bytes(body)
    return name


def cleanup_images():
    """Bilder löschen, die in keinem Eintrag mehr vorkommen und älter als ORPHAN_DAYS sind."""
    if not IMAGE_DIR.exists():
        return
    try:
        text = DATA_FILE.read_text(encoding="utf-8")
    except OSError:
        return  # ohne Datendatei lieber nichts löschen
    limit = time.time() - ORPHAN_DAYS * 86400
    for f in IMAGE_DIR.iterdir():
        if IMAGE_NAME.match(f.name) and f.name not in text and f.stat().st_mtime < limit:
            f.unlink(missing_ok=True)


def youtube_title(url: str):
    host = (urllib.parse.urlparse(url).hostname or "").lower()
    if not (host.endswith("youtube.com") or host == "youtu.be"):
        return None
    api = "https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(url, safe="")
    req = urllib.request.Request(api, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=6) as resp:
        info = json.load(resp)
    return {"title": info.get("title"), "author": info.get("author_name")}


# --------------------------------------------------------------- Server ----

class Handler(SimpleHTTPRequestHandler):
    # .js immer als JavaScript ausliefern (Windows hat dafür manchmal „text/plain“ eingetragen, dann starten Module nicht)
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript"}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(APP_DIR), **kwargs)

    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _host_ok(self) -> bool:
        # Schutz gegen DNS-Rebinding: nur Anfragen an unsere eigene Adresse
        return self.headers.get("Host", "") in ALLOWED_HOSTS

    def _json(self, status: int, payload):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        global _last_request
        _last_request = time.time()
        if not self._host_ok():
            return self._json(403, {"error": "forbidden"})
        path = urllib.parse.urlparse(self.path)
        if path.path == "/api/ping":
            return self._json(200, {"ok": True, "version": file_version(), "wake": WAKE_READY})
        if path.path == "/api/data":
            try:
                return self._json(200, {"data": read_data(), "version": file_version(),
                                        "file": str(DATA_FILE)})
            except (OSError, ValueError) as e:
                return self._json(500, {"error": L(f"Datei konnte nicht gelesen werden: {e}", f"Could not read the data file: {e}")})
        if path.path == "/api/oembed":
            url = urllib.parse.parse_qs(path.query).get("url", [""])[0]
            try:
                return self._json(200, youtube_title(url) or {})
            except Exception:
                return self._json(200, {})
        if path.path.startswith("/images/"):
            return self._send_image(path.path[len("/images/"):])
        query = urllib.parse.parse_qs(path.query)
        arg = lambda k, d="": query.get(k, [d])[0]
        if path.path == "/api/programs":
            return self._json(200, PROGRAMS.status())
        if path.path == "/api/stash":
            return self._json(200, SHOT.status())
        if path.path == "/api/stash/wait":
            since = arg("since")
            return self._json(200, SHOT.wait(int(since) if since.isdigit() else 0))
        if path.path == "/api/guide/wait":
            # Kampagnen-Guide im Spiel: antwortet, sobald sich Gebiet, Level, Punkte oder Tasten geändert haben
            since = arg("since")
            return self._json(200, {**SHOT.guide_wait(int(since) if since.isdigit() else 0), **LOG.guide()})
        if path.path == "/api/stash/picture":
            # letztes Bild vom Spielfenster (BGRX), nur aus dem Arbeitsspeicher
            nr = arg("id")
            body = SHOT.picture(int(nr)) if nr.isdigit() else None
            return self._bytes(body, "application/octet-stream") if body else self._json(404, {"error": "not found"})
        if path.path == "/api/stash/remnants":
            return self._bytes(REMNANTS.data(), "application/json; charset=utf-8")
        if path.path == "/api/stash/art":
            try:
                return self._bytes(ITEMS.names_art(), "application/json; charset=utf-8")
            except Exception as e:
                return self._json(502, {"error": str(e)})
        if path.path == "/api/programs/available":
            try:
                return self._json(200, {"list": PROGRAMS.scan()})
            except Exception as e:
                return self._json(500, {"error": str(e)})
        if path.path.startswith("/program-icon/"):
            f = PROGRAMS.icon_file(path.path[len("/program-icon/"):])
            if not f:
                return self._json(404, {"error": "not found"})
            body = f.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "image/png")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if path.path == "/api/log":
            return self._json(200, LOG.snapshot(int(arg("since", "0") or 0)))
        if path.path == "/api/log/chars":
            return self._json(200, {"host": LOG.host, "chars": LOG.characters(), "others": LOG.other_hosts()})
        if path.path == "/api/pob":
            # Path-of-Building-Code von einer Teil-Seite holen (pobb.in, pastebin) – nur die Rohdaten, nur feste Adressen
            try:
                return self._json(200, {"code": fetch_pob(arg("url"))})
            except ValueError as e:
                return self._json(400, {"error": str(e)})
            except Exception as e:
                return self._json(502, {"error": L(f"Code konnte nicht geladen werden: {e}", f"Could not load the code: {e}")})
        if path.path == "/api/update":
            return self._json(200, UPDATER.status(force=arg("refresh") == "1"))
        if path.path == "/api/market/leagues":
            try:
                if arg("all") == "1":   # Einstellungen: Liga-Auswahl (ohne Preis-Kategorien)
                    return self._json(200, {"leagues": market.leagues(), "old": market.leagues(old=True)})
                return self._json(200, {"leagues": market.leagues(), "types": market.types()})
            except Exception as e:
                return self._json(502, {"error": L(f"poe.ninja nicht erreichbar: {e}", f"Could not reach poe.ninja: {e}")})
        if path.path == "/api/market/history":
            try:
                return self._json(200, market.history(arg("league", "Standard"), arg("type", "Currency"), arg("id")))
            except ValueError as e:
                return self._json(400, {"error": str(e)})
            except market.NoHistory:
                return self._json(404, {"error": "kein Verlauf", "none": True})
            except Exception as e:
                return self._json(502, {"error": L(f"poe.ninja nicht erreichbar: {e}", f"Could not reach poe.ninja: {e}")})
        if path.path == "/api/market":
            try:
                return self._json(200, market.prices(arg("league", "Standard"), arg("type", "Currency")))
            except ValueError as e:
                return self._json(400, {"error": str(e)})
            except Exception as e:
                return self._json(502, {"error": L(f"poe.ninja nicht erreichbar: {e}", f"Could not reach poe.ninja: {e}")})
        if path.path == "/api/tree/versions":
            cur = line_of(TREE.source().get("label", ""))
            return self._json(200, {"current": cur, "lines": [{k: v[k] for k in ("line", "label", "date")} for v in tree_versions(TREE.versions_file)]})
        if path.path == "/api/tree":
            try:
                return self._bytes(tree_for(arg("v", "")).data(refresh=arg("refresh") == "1"), "application/json; charset=utf-8")
            except ValueError as e:
                return self._json(400, {"error": str(e)})
            except Exception as e:
                return self._json(502, {"error": L(f"Baum-Daten konnten nicht geladen werden: {e}", f"Could not load the tree data: {e}")})
        if path.path == "/api/items":
            try:
                return self._bytes(ITEMS.data(refresh=arg("refresh") == "1"), "application/json; charset=utf-8")
            except Exception as e:
                return self._json(502, {"error": L(f"Item-Liste konnte nicht geladen werden: {e}", f"Could not load the item list: {e}")})
        if path.path.startswith("/item-art/"):
            try:
                body = ITEMS.art(urllib.parse.unquote(path.path[len("/item-art/"):]))
            except Exception:
                body = None
            if not body:
                return self._json(404, {"error": "not found"})
            return self._bytes(body, "image/webp")
        if path.path == "/api/craft":
            if not arg("page"):
                return self._json(200, CRAFT.pages())
            try:
                return self._bytes(CRAFT.mods(arg("page"), refresh=arg("refresh") == "1"), "application/json; charset=utf-8")
            except KeyError:
                return self._json(400, {"error": L("unbekannte Item-Klasse", "Unknown item class")})
            except Exception as e:
                return self._json(502, {"error": L(f"Mod-Daten konnten nicht geladen werden: {e}", f"Could not load the mod data: {e}")})
        if path.path == "/api/patchnotes":
            try:
                return self._bytes(PATCHES.data(refresh=arg("refresh") == "1"), "application/json; charset=utf-8")
            except Exception as e:
                return self._json(502, {"error": L(f"Patch Notes konnten nicht geladen werden: {e}", f"Could not load the patch notes: {e}")})
        if path.path == "/api/search":
            try:
                return self._bytes(SEARCH.data(), "application/json; charset=utf-8")
            except Exception as e:
                return self._json(502, {"error": L(f"Mod-Daten konnten nicht geladen werden: {e}", f"Could not load the mod data: {e}")})
        if path.path == "/api/atlas/versions":
            cur = atlas_line()
            return self._json(200, {"current": cur, "lines": [{k: v[k] for k in ("line", "game", "date")} for v in ATLAS.versions()]})
        if path.path == "/api/atlas":
            try:
                return self._bytes(atlas_for(arg("v")).data(refresh=arg("refresh") == "1"), "application/json; charset=utf-8")
            except ValueError as e:
                return self._json(400, {"error": str(e)})
            except Exception as e:
                return self._json(502, {"error": L(f"Atlas-Baum konnte nicht geladen werden: {e}", f"Could not load the atlas tree: {e}")})
        if path.path.startswith("/atlas-art/"):
            try:
                body = ATLAS.art(urllib.parse.unquote(path.path[len("/atlas-art/"):]))
            except Exception:
                body = None
            if not body:
                return self._json(404, {"error": "not found"})
            return self._bytes(body, "image/webp")
        if path.path == "/api/datacheck":
            return self._json(200, datacheck.report(TREE, ITEMS, ATLAS, CRAFT, LOG))
        if path.path == "/api/builds":
            return self._json(200, buildplanner.listing())
        if path.path == "/api/builds/file":
            try:
                return self._bytes(buildplanner.read(arg("name")), "application/json; charset=utf-8")
            except (ValueError, OSError):
                return self._json(404, {"error": L("Datei nicht gefunden", "File not found")})
        if path.path.startswith("/tree-assets/"):
            rest = path.path[len("/tree-assets/"):]
            line, _, name = rest.rpartition("/")   # tree-assets/<linie>/<datei> oder tree-assets/<datei> (aktuell)
            try:
                file = tree_for(line).asset(name)
            except ValueError:
                file = None
            if not file:
                return self._json(404, {"error": "not found"})
            return self._bytes(file.read_bytes(), mimetypes.guess_type(file.name)[0] or "application/octet-stream")
        return super().do_GET()

    def _bytes(self, body: bytes, ctype: str):
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_image(self, name: str):
        file = IMAGE_DIR / name
        if not IMAGE_NAME.match(name) or not file.is_file():
            return self._json(404, {"error": "Bild nicht gefunden"})
        body = file.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(name)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        global _last_request
        _last_request = time.time()
        if not self._host_ok():
            return self._json(403, {"error": "forbidden"})
        if self.path == "/api/log/reload":
            LOG.reload()
            return self._json(200, {"ok": True})
        if self.path == "/api/update/install":
            try:
                result = UPDATER.install()
            except Exception as e:
                return self._json(500, {"error": str(e)})
            self._json(200, result)
            restart_later()
            return
        if self.path != "/api/images":
            return self._json(404, {"error": "not found"})
        ctype = self.headers.get("Content-Type", "").split(";")[0].strip().lower()
        length = int(self.headers.get("Content-Length", 0))
        if ctype not in IMAGE_TYPES:
            return self._json(415, {"error": L("Nur PNG, JPG, WebP oder GIF", "Only PNG, JPG, WebP or GIF")})
        if not 0 < length <= MAX_IMAGE_BYTES:
            return self._json(413, {"error": L("Bild ist zu groß (max. 25 MB)", "Image too large (max. 25 MB)")})
        try:
            return self._json(200, {"file": save_image(self.rfile.read(length), ctype)})
        except OSError as e:
            return self._json(500, {"error": L(f"Bild konnte nicht gespeichert werden: {e}", f"Could not save the image: {e}")})

    def do_PUT(self):
        global _last_request
        _last_request = time.time()
        if not self._host_ok():
            return self._json(403, {"error": "forbidden"})
        if self.path == "/api/open":
            # Link im Standardbrowser des PCs öffnen (das App-Fenster ist Edge im App-Modus).
            # PUT + JSON → fremde Webseiten können das nicht auslösen (CORS-Preflight, kein Allow-Header).
            try:
                length = int(self.headers.get("Content-Length", 0))
                url = json.loads(self.rfile.read(min(length, 8192)).decode("utf-8"))["url"]
                return self._json(200, {"ok": open_external(url)})
            except (ValueError, KeyError, TypeError, OSError) as e:
                return self._json(400, {"error": str(e)})
        if self.path == "/api/pob/open":
            # Path of Building mit dem poe.ninja-Charakter eines Builds öffnen (pob2://poeninja/…), z. B. um Items zu vergleichen
            try:
                length = int(self.headers.get("Content-Length", 0))
                url = json.loads(self.rfile.read(min(length, 8192)).decode("utf-8"))["url"]
                return self._json(200, {"ok": open_pob(url)})
            except (ValueError, KeyError, TypeError) as e:
                return self._json(400, {"error": str(e)})
        if self.path == "/api/stash":
            # Stash-Bewertung: an/aus, Taste, Fenster nach vorn (cache/stashkey.json, gilt nur für diesen PC)
            try:
                length = int(self.headers.get("Content-Length", 0))
                return self._json(200, SHOT.save(dict(json.loads(self.rfile.read(min(length, 2048)).decode("utf-8")))))
            except (ValueError, KeyError, TypeError, OSError) as e:
                return self._json(400, {"error": str(e)})
        if self.path.startswith(("/api/stash/text?", "/api/stash/labels?")):
            # text: Graustufen-Bild einer Belohnungsliste → gelesener Text · labels: fertig gezeichnete Preise über dem Spiel zeigen
            path = urllib.parse.urlparse(self.path)
            try:
                q = {k: int(v[0]) for k, v in urllib.parse.parse_qs(path.query).items()}
                length = int(self.headers.get("Content-Length", 0))
                if length != q["w"] * q["h"] * (1 if path.path == "/api/stash/text" else 4) or length > 7680 * 4320 * 4:
                    raise ValueError("bad picture")
                body = self.rfile.read(length)
                if path.path == "/api/stash/text":
                    return self._json(200, {"text": READER.read(q["w"], q["h"], body)})
                return self._json(200, {"ok": SHOT.labels(q["id"], q["x"], q["y"], q["w"], q["h"], body)})
            except LookupError as e:
                return self._json(501, {"error": str(e)})
            except Exception as e:
                return self._json(400, {"error": str(e)})
        if self.path.startswith(("/api/guide/card?", "/api/guide/claim?", "/api/stash/list?")):
            # card: fertig gezeichneter Kampagnen-Guide · list: Preisliste zum Bild id · claim: dieses Fenster hakt den Bonus ab
            path = urllib.parse.urlparse(self.path)
            try:
                raw = {k: v[0] for k, v in urllib.parse.parse_qs(path.query).items()}
                boxes = raw.pop("hit", "")   # anklickbare Kästchen: Name:x:y:b:h,…
                q = {k: float(v) if k in ("x", "y") else int(v) for k, v in raw.items()}
                length = int(self.headers.get("Content-Length", 0))
                if path.path == "/api/guide/claim":
                    return self._json(200, {"ok": SHOT.claim(q["press"])})
                if length != q["w"] * q["h"] * 4 or length > 3840 * 4320 * 4:
                    raise ValueError("bad picture")
                hits = [(m[1], *map(int, m.groups()[1:])) for m in re.finditer(r"([a-z0-9_-]{1,40}):(\d{1,4}):(\d{1,4}):(\d{1,4}):(\d{1,4})", boxes)][:60]
                if path.path == "/api/stash/list":
                    return self._json(200, {"ok": SHOT.list_card(q["id"], q["x"], q["y"], q["w"], q["h"], self.rfile.read(length), hits, bool(q["open"]))})
                return self._json(200, {"ok": SHOT.guide_card(q["x"], q["y"], q["w"], q["h"], self.rfile.read(length), hits)})
            except (ValueError, KeyError, TypeError) as e:
                return self._json(400, {"error": str(e)})
        if self.path in ("/api/programs", "/api/programs/start"):
            # Programme neben dem Spiel: Liste speichern bzw. starten (nur Einträge der Liste; PUT + JSON wie bei /api/open)
            try:
                length = int(self.headers.get("Content-Length", 0))
                body = json.loads(self.rfile.read(min(length, 65536)).decode("utf-8"))
                return self._json(200, PROGRAMS.start(str(body.get("id") or "")) if self.path.endswith("/start") else PROGRAMS.save(body["list"]))
            except (ValueError, KeyError, TypeError, AttributeError, OSError, subprocess.SubprocessError) as e:
                return self._json(400, {"error": str(e)})
        if self.path == "/api/window":
            # Fenstergröße/-zustand merken → beim nächsten Start so öffnen (cache/window.json, pro Rechner)
            try:
                length = int(self.headers.get("Content-Length", 0))
                save_window(json.loads(self.rfile.read(min(length, 2048)).decode("utf-8")))
                return self._json(200, {"ok": True})
            except (ValueError, KeyError, TypeError, OSError) as e:
                return self._json(400, {"error": str(e)})
        if self.path.startswith("/api/builds/file?"):
            # Build-Datei in den BuildPlanner-Ordner des Spiels schreiben (PUT → Browser schickt das nie von fremden Seiten)
            name = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("name", [""])[0]
            length = int(self.headers.get("Content-Length", 0))
            try:
                return self._json(200, {"file": buildplanner.write(name, self.rfile.read(length))})
            except FileNotFoundError as e:
                return self._json(409, {"error": str(e)})
            except (ValueError, OSError) as e:
                return self._json(400, {"error": str(e)})
        if self.path != "/api/data":
            return self._json(404, {"error": "not found"})
        try:
            length = int(self.headers.get("Content-Length", 0))
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            data, base = payload["data"], payload.get("base")
        except (ValueError, KeyError):
            return self._json(400, {"error": L("ungültige Daten", "Invalid data")})
        with _write_lock:
            current = file_version()
            if base is not None and base != current and not payload.get("force"):
                # Datei wurde inzwischen von außen geändert (z. B. OneDrive-Sync vom Laptop)
                return self._json(409, {"error": "conflict", "version": current})
            try:
                return self._json(200, {"version": write_data(data)})
            except OSError as e:
                return self._json(500, {"error": L(f"Speichern fehlgeschlagen: {e}", f"Saving failed: {e}")})


POB_SITES = [
    (re.compile(r"^https?://(?:www\.)?pobb\.in/(?:u/[A-Za-z0-9_-]+/)?([A-Za-z0-9_-]{4,40})/?$"), "https://pobb.in/{}/raw"),
    (re.compile(r"^https?://(?:www\.)?pastebin\.com/(?:raw/)?([A-Za-z0-9]{4,20})/?$"), "https://pastebin.com/raw/{}"),
    (re.compile(r"^https?://(?:www\.)?poe\.ninja/poe2/pob/([A-Za-z0-9_-]{3,40})/?$"), "https://poe.ninja/poe2/pob/raw/{}"),
]
# poe.ninja-Charakter: dieselbe Adresse, die Path of Building nimmt (pob2://poeninja/… → poe.ninja/poe2/pob/raw/overview/code?…)
NINJA_CHAR = re.compile(r"^https?://(?:www\.)?poe\.ninja/poe2/builds/([^/?#]{1,60})/character/([^/?#]{1,400})/([^/?#]{1,400})")
NINJA_URI = re.compile(r"^pob2:/*poeninja/+overview/code\?(.+)$")
# PoB-Knopf der Profil-Seite: pob2://poeninja/profile/code/<account>/<liga>/<name>
NINJA_URI_PROFILE = re.compile(r"^pob2:/*poeninja/+profile/code/([^/?#]{1,400})/([^/?#]{1,60})/([^/?#]{1,400})")
# Andere Seitensprachen: poe.ninja/de/poe2/…, /pt-br/poe2/… → Sprache weglassen
NINJA_LANG = re.compile(r"^(https?://(?:www\.)?poe\.ninja)/[a-z]{2}(?:-[a-z]{2,4})?/(?=poe2/)", re.I)
# Profil-Seite (seit 1.0): poe.ninja/poe2/profile/<account>/<liga>/character/<name>
NINJA_PROFILE = re.compile(r"^https?://(?:www\.)?poe\.ninja/poe2/profile/([^/?#]{1,400})/([^/?#]{1,60})/character/([^/?#]{1,400})")


def ninja_parts(url: str):
    """poe.ninja-Charakter (Charakterseite, Profilseite oder pob2://poeninja-Link) → (liga, account, name) oder None."""
    url = NINJA_LANG.sub(r"\1/", (url or "").strip())
    m = NINJA_CHAR.match(url)
    if m:
        league, account, name = (urllib.parse.unquote(x) for x in m.groups())
    elif (m := NINJA_PROFILE.match(url) or NINJA_URI_PROFILE.match(url)):
        account, league, name = (urllib.parse.unquote(x) for x in m.groups())
    elif (m := NINJA_URI.match(url)):
        q = urllib.parse.parse_qs(m.group(1))
        league, account, name = (q.get(k, [""])[0] for k in ("overview", "account", "name"))
    else:
        return None
    if not (league and account and name) or any(ord(c) < 32 for c in league + account + name):
        raise ValueError("Incomplete poe.ninja link")
    return league, account, name


UA = {"User-Agent": "PoE2-Companion/1.0 (private tool)"}


def ninja_overview(league_url: str) -> str:
    """Seiten-Name der Liga („runesofaldur“) → Name für die PoB-Adresse („runes-of-aldur“), aus poe.ninjas Liga-Liste."""
    req = urllib.request.Request("https://poe.ninja/poe2/api/data/build-index-state", headers=UA)
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read(4 * 1024 * 1024).decode("utf-8"))
    for lg in data.get("leagueBuilds", []):
        if lg.get("leagueUrl") == league_url:
            return re.sub(r"[^a-z0-9]+", "-", lg.get("leagueName", "").lower()).strip("-")
    return ""


def ninja_code_url(url: str):
    """poe.ninja-Charakterlink oder pob2://poeninja-Link → Adresse des PoB-Codes (oder None).
    Das ist der Stand der Build-Übersicht (Ladder-Schnappschuss, hinkt hinterher) – erst ninja_profile_url() versuchen."""
    parts = ninja_parts(url)
    if not parts:
        return None
    league, account, name = parts
    return "https://poe.ninja/poe2/pob/raw/overview/code?" + urllib.parse.urlencode({"account": account, "name": name, "overview": league})


def ninja_profile_url(url: str):
    """Profil-Code (seit 1.0, „Live“ – derselbe wie im Feld „Import Code for Path of Building“ auf der Profilseite):
    poe.ninja/poe2/pob/raw/profile/code/<account>/<liga-seitenname>/<name>. Liga mit Bindestrichen (pob2-Übersichtslink) → None."""
    parts = ninja_parts(url)
    if not parts or "-" in parts[0]:
        return None
    league, account, name = (urllib.parse.quote(x, safe="") for x in parts)
    return f"https://poe.ninja/poe2/pob/raw/profile/code/{account}/{league}/{name}"


def pob_link(url: str) -> str:
    """poe.ninja-Charakter → pob2://poeninja-Link, mit dem Path of Building den Charakter direkt lädt (wie der PoB-Knopf auf poe.ninja).
    Liga als Seiten-Name („conquerorsofwraeclast“) → Profil-Link (Live-Stand, wie auf der Profilseite seit 1.0);
    Liga mit Bindestrichen (aus einem pob2-Übersichtslink) → Übersichts-Link (Ladder-Schnappschuss)."""
    parts = ninja_parts(url)
    if not parts:
        raise ValueError("Only poe.ninja character links")
    league, account, name = parts
    if "-" not in league:
        return "pob2://poeninja/profile/code/" + "/".join(urllib.parse.quote(x, safe="") for x in (account, league, name))
    return "pob2://poeninja/overview/code?" + urllib.parse.urlencode({"account": account, "name": name, "overview": league})


def open_pob(url: str) -> bool:
    """Path of Building (PoE2) mit dem poe.ninja-Charakter öffnen – nur feste pob2://poeninja-Adressen."""
    link = pob_link(url)
    if not hasattr(os, "startfile"):
        raise ValueError("Only on Windows")
    try:
        os.startfile(link)
    except OSError as e:
        raise ValueError("Path of Building (PoE2) is not installed") from e
    return True


def fetch_pob(url: str) -> str:
    """Rohen PoB-Code laden – nur von festen Adressen (pobb.in, pastebin, poe.ninja), max. 2 MB."""
    raw = ninja_code_url(url)
    if raw:
        live = ninja_profile_url(url)
        if live:
            try:
                return _get_text(f"{live}?t={int(time.time()) // 10}")   # sonst liefert Cloudflare noch minutenlang den alten Stand
            except urllib.error.HTTPError as e:
                if e.code != 404:
                    raise
        try:
            return _get_text(raw)
        except urllib.error.HTTPError as e:
            league = urllib.parse.parse_qs(urllib.parse.urlsplit(raw).query).get("overview", [""])[0]
            alt = e.code == 404 and ninja_overview(league)
            if not alt or alt == league:
                raise ValueError("poe.ninja doesn't know this character (any more)") from e
            return _get_text(raw.replace("overview=" + urllib.parse.quote_plus(league), "overview=" + urllib.parse.quote_plus(alt)))
    if not raw:
        for rx, tpl in POB_SITES:
            m = rx.match(NINJA_LANG.sub(r"\1/", (url or "").strip()))
            if m:
                raw = tpl.format(m.group(1))
                break
    if not raw:
        raise ValueError("Only links from pobb.in, pastebin.com or poe.ninja")
    return _get_text(raw)


def _get_text(url: str) -> str:
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=20) as resp:
        return resp.read(2 * 1024 * 1024).decode("utf-8", errors="replace").strip()


def open_external(url: str) -> bool:
    """Nur http(s)-Adressen, ohne Steuerzeichen – im Standardbrowser öffnen."""
    if not isinstance(url, str) or len(url) > 4000 or any(ord(c) < 32 for c in url):
        raise ValueError("Invalid address")
    parts = urllib.parse.urlsplit(url)
    if parts.scheme not in ("http", "https") or not parts.netloc:
        raise ValueError("Only http and https links")
    if hasattr(os, "startfile"):
        os.startfile(url)   # Windows: Standardbrowser (z. B. Chrome)
        return True
    return webbrowser.open(url)


def server_running() -> bool:
    try:
        with urllib.request.urlopen(URL + "api/ping", timeout=1) as resp:
            return resp.status == 200
    except Exception:
        return False


WINDOW_FILE = ROOT / "cache" / "window.json"


def save_window(d: dict):
    if int(d.get("x", 0)) <= -20000 or int(d.get("y", 0)) <= -20000:
        return   # minimiert: Windows meldet dann -32000 und 160 × 28 → letzte echte Größe behalten
    mode = d.get("mode") if d.get("mode") in ("normal", "max", "full") else "normal"
    clamp = lambda v, lo, hi: max(lo, min(hi, int(v)))
    out = {"mode": mode, "w": clamp(d.get("w", 1440), 480, 10000), "h": clamp(d.get("h", 900), 360, 10000),
           "x": clamp(d.get("x", 0), -10000, 10000), "y": clamp(d.get("y", 0), -10000, 10000)}
    WINDOW_FILE.parent.mkdir(exist_ok=True)
    WINDOW_FILE.write_text(json.dumps(out), encoding="utf-8")


def on_screen(x: int, y: int, w: int) -> bool:
    """Liegt die Titelleiste eines Fensters auf einem angeschlossenen Bildschirm?"""
    if os.name != "nt":
        return True
    try:
        import ctypes
        from ctypes import wintypes
        at = ctypes.windll.user32.MonitorFromPoint
        at.argtypes, at.restype = [wintypes.POINT, wintypes.DWORD], wintypes.HANDLE
        return bool(at(wintypes.POINT(x + w // 2, y + 15), 0))   # 0 = kein Bildschirm → NULL
    except Exception:
        return True


def middle() -> tuple:
    """(x, y, b, h) in der Mitte des Hauptbildschirms."""
    try:
        import ctypes
        sw, sh = ctypes.windll.user32.GetSystemMetrics(0), ctypes.windll.user32.GetSystemMetrics(1)
    except Exception:
        sw, sh = 0, 0
    if sw < 600 or sh < 400:
        return 0, 0, 1440, 900
    w, h = min(1440, sw), min(900, sh - 60)
    return (sw - w) // 2, max(0, (sh - 60 - h) // 2), w, h


def window_args() -> list:
    """Startgröße wie beim letzten Schließen: maximiert, Vollbild oder Größe + Position."""
    try:
        w = json.loads(WINDOW_FILE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        w = {}
    if w.get("mode") == "max":
        return ["--start-maximized"]
    if w.get("mode") == "full":
        return ["--start-fullscreen"]
    try:
        x, y, b, h = (int(w[k]) for k in "xywh")
    except (KeyError, TypeError, ValueError):
        x, y, b, h = middle()
    if not on_screen(x, y, b):   # z. B. zweiter Bildschirm nicht mehr da
        x, y, b, h = middle()
    return [f"--window-size={b},{h}", f"--window-position={x},{y}"]


APP_TITLE = "PoE2 Companion"   # <title> in app/index.html = Titel des App-Fensters (Edge/Chrome im App-Modus)


def find_window():
    """Fenster-Nummer des offenen App-Fensters oder None: sichtbares Edge/Chrome-Fenster mit genau dem App-Titel
    (normale Browser-Tabs heißen „… – Microsoft Edge“). Auch minimierte Fenster zählen."""
    if os.name != "nt":
        return None
    try:
        import ctypes
        from ctypes import wintypes
        user32 = ctypes.windll.user32
        found = []

        @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
        def each(hwnd, _):
            if not user32.IsWindowVisible(hwnd):
                return True
            buf = ctypes.create_unicode_buffer(256)
            user32.GetClassNameW(hwnd, buf, 256)
            if buf.value != "Chrome_WidgetWin_1":
                return True
            user32.GetWindowTextW(hwnd, buf, 256)
            if buf.value == APP_TITLE:
                found.append(hwnd)
                return False
            return True

        user32.EnumWindows(each, 0)
        return found[0] if found else None
    except Exception:
        return None


def focus_window() -> bool:
    """Ist das App-Fenster schon offen, nach vorn holen statt ein zweites zu öffnen. True = gefunden.
    Schickt keine Tastendrücke o. Ä. – nur Fenster wiederherstellen und nach vorn (Windows erlaubt das, weil die
    Verknüpfung uns gerade gestartet hat; sonst blinkt der Eintrag in der Taskleiste)."""
    hwnd = find_window()
    if not hwnd:
        return False
    try:
        import ctypes
        user32 = ctypes.windll.user32
        if user32.IsIconic(hwnd):
            user32.ShowWindow(hwnd, 9)   # SW_RESTORE: aus der Taskleiste zurückholen (maximiert bleibt maximiert)
        user32.MonitorFromWindow.restype = ctypes.c_void_p
        if not user32.MonitorFromWindow(ctypes.c_void_p(hwnd), 0):   # liegt neben allen Bildschirmen → in die Mitte holen
            user32.SetWindowPos(ctypes.c_void_p(hwnd), None, *middle(), 0x0004)   # SWP_NOZORDER
        user32.SetForegroundWindow(hwnd)
        return True
    except Exception:
        return False


def open_window():
    candidates = []
    for base in (os.environ.get("ProgramFiles(x86)"), os.environ.get("ProgramFiles"),
                 os.environ.get("LOCALAPPDATA")):
        if base:
            candidates.append(Path(base) / "Microsoft/Edge/Application/msedge.exe")
            candidates.append(Path(base) / "Google/Chrome/Application/chrome.exe")
    for exe in candidates:
        if exe.exists():
            subprocess.Popen([str(exe), f"--app={URL}?win=1", *window_args()])   # ?win=1: nur das App-Fenster merkt sich seine Größe
            return
    webbrowser.open(URL)


def restart_later():
    """Nach einem Update: Server beenden und neu starten. Das offene Fenster lädt sich selbst neu."""
    def go():
        time.sleep(0.5)
        SERVER.shutdown()
        SERVER.server_close()
        args = [a for a in sys.argv[1:] if a not in ("--restart", "--wake")]
        if "--no-window" not in args:
            args.append("--restart")  # kein zweites Fenster, aber Leerlauf-Ende wie gewohnt
        # Eigener Prozess ohne geerbte Konsole: sonst stirbt der neue Server beim ersten print(),
        # sobald die Ausgabe des alten geschlossen ist. Ausgaben/Fehler landen in cache/server.log.
        log_file = ROOT / "cache" / "server.log"
        log_file.parent.mkdir(parents=True, exist_ok=True)
        flags = getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)
        with open(log_file, "a", encoding="utf-8") as log:
            subprocess.Popen([sys.executable, str(ROOT / "server.py"), *args], cwd=str(ROOT), creationflags=flags,
                             stdin=subprocess.DEVNULL, stdout=log, stderr=log, close_fds=True)
        os._exit(0)
    # Kein Daemon-Thread: shutdown() beendet die Hauptschleife, Python muss trotzdem auf den Neustart warten
    threading.Thread(target=go, daemon=False).start()


def bind_server():
    """Port kann nach einem Neustart noch kurz belegt sein → ein paar Sekunden lang erneut versuchen."""
    for attempt in range(20):
        try:
            return ThreadingHTTPServer((HOST, PORT), Handler)
        except OSError:
            if attempt == 19:
                raise
            time.sleep(0.5)


def idle_watchdog(server, step=60):
    """Beendet den Server, wenn 30 Min. lang keine Anfrage kam und kein App-Fenster mehr offen ist.
    Gezählt wird nur die Zeit, in der der Rechner wach ist – sonst wäre der Server nach jedem Standby sofort weg."""
    idle, seen = 0, _last_request
    while True:
        time.sleep(step)
        if _last_request != seen:
            idle, seen = 0, _last_request
            continue
        idle += step
        if idle < IDLE_EXIT_SECONDS:
            continue
        if find_window():   # Fenster offen, der Browser hat es nur schlafen gelegt (z. B. minimiert)
            idle = 0
            continue
        server.shutdown()
        return


def register_wake():
    """Link poe2-companion: für diesen Windows-Benutzer anmelden (HKCU, keine Admin-Rechte). Startet immer nur genau diesen
    Server – der Inhalt des Links wird nicht übergeben, eine fremde Seite könnte also höchstens den Companion starten."""
    global WAKE_READY
    if os.name != "nt":
        return
    try:
        import winreg
        exe = Path(sys.executable).with_name("pythonw.exe")
        if not exe.exists():
            exe = Path(sys.executable)
        base = rf"Software\Classes\{WAKE_SCHEME}"
        for key, name, value in ((base, "", "URL:PoE2 Companion"), (base, "URL Protocol", ""),
                                 (base + r"\Application", "ApplicationName", "PoE2 Companion"),
                                 (base + r"\shell\open\command", "", f'"{exe}" "{ROOT / "server.py"}" --wake')):
            with winreg.CreateKey(winreg.HKEY_CURRENT_USER, key) as k:
                winreg.SetValueEx(k, name, 0, winreg.REG_SZ, value)
        WAKE_READY = True
    except OSError:
        pass   # dann bleibt es beim Hinweis auf die Verknüpfung


def main():
    no_window = any(a in sys.argv for a in ("--no-window", "--restart", "--wake"))
    if "--restart" not in sys.argv and server_running():
        if not no_window and not focus_window():   # schon offen → nur nach vorn holen
            open_window()
        return
    global LOG, SHOT
    cleanup_images()
    mimetypes.add_type("image/webp", ".webp")
    LOG = LogWatcher(DATA_FILE, ROOT / "cache")
    SHOT = StashShot(ROOT / "cache", focus_window)
    LOG.on_change = SHOT.poke
    TREE.start_background_checks()  # neuer Baum von GGG (z. B. zu 1.0) wird automatisch geladen
    global SERVER
    server = SERVER = bind_server()
    print(f"PoE2 Companion läuft auf {URL}  (Daten: {DATA_FILE})")
    if not no_window:
        threading.Timer(0.3, open_window).start()
    if "--no-window" not in sys.argv:
        threading.Thread(target=idle_watchdog, args=(server,), daemon=True).start()
        register_wake()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
