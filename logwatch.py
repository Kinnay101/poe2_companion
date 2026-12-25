"""Liest die Log-Datei von Path of Exile 2 (Client.txt) mit und erkennt Ereignisse.

Nur lesen, nichts ans Spiel senden (GGG erlaubt das Lesen der Logs, solange der
Nutzer weiß, was mit den Daten passiert).
"""

import datetime
import json
import re
import socket
import threading
import time
from pathlib import Path

HOSTNAME = socket.gethostname()
HISTORY_BYTES = 30 * 1024 * 1024   # beim Start so viel vom Ende der Datei einlesen (erster Start ohne Charakter-Cache: ganze Datei)
CHUNK_BYTES = 8 * 1024 * 1024
MAX_EVENTS = 6000
CHARS_VERSION = 3                  # erhöhen, wenn sich die Charakter-Auswertung ändert → ganze Datei wird neu gelesen
CHARS_OLDEST = 2                   # ab dieser Fassung bleibt Gespeichertes erhalten und wird nur ergänzt (das Log könnte inzwischen gekürzt sein)
SEG_GAP = 3600                     # länger keine Zeile (gleicher Spielstart) → Spielzeit-Abschnitt endet
NEW_CHAR_WINDOW = 2 * 3600         # „Generating level 1 area G1_1“ höchstens so lange vor dem ersten Level-Up = Start eines neuen Charakters

# Zeile: Datum Uhrzeit, Millisekunden seit Rechnerstart, Kennung, [Stufe Client <Prozess-ID>] Text.
# Seit 1.0 gibt es keine „LOG START“-Zeile mehr → neue Prozess-ID = neuer Spielstart (Sitzung).
LINE = re.compile(r"^(\d{4}/\d{2}/\d{2} \d{2}:\d{2}:\d{2}) \d+ \S+ \[(\w+) Client (\d+)\] ?(.*)$")
ACT_AREA = re.compile(r"^G(\d+)_")                  # Kampagne: G1_1, G2_town, G4_11_1a …
ENDGAME_AREA = re.compile(r"^(?:G_Endgame|Map)")   # Kampagne geschafft: Endgame-Stadt oder erste Karte
LOG_START = re.compile(r"^(\d{4}/\d{2}/\d{2} \d{2}:\d{2}:\d{2}) \*+ LOG START \*+")
P_GENERATING = re.compile(r'Generating level (\d+) area "([^"]+)"')
P_SCENE = re.compile(r"\[SCENE\] Set Source \[(.+?)\]")
P_ENTERED = re.compile(r"^: You have entered (.+?)\.$")
P_LEVEL = re.compile(r"^: (\S+) \(([^)]+)\) is now level (\d+)")
P_SLAIN = re.compile(r"^: (\S+) has been slain\.")
P_WHISPER = re.compile(r"^@(From|To) (?:<[^>]*> )?([^:]+): (.*)$")
P_JOINED = re.compile(r"^: (\S+) has joined the area\.")
P_LEFT = re.compile(r"^: (\S+) has left the area\.")
# Mitspieler: nur andere Spieler „betreten/verlassen das Gebiet“, der eigene Charakter nie → so erkennt man fremde Level-Ups/Tode
P_OTHER = re.compile(rb": (\S+) has (?:joined|left) the area\.")
# Bücher in der Kampagne: „2 Weapon Set …“, Olroth's Boon: „a Weapon Set …“, Martyr-Punkt in „Site of the Chosen“: „a Passive …“
P_POINTS = re.compile(r"^: You have received (\d+|a) (Weapon Set )?Passive Skill Points?\.")
P_LOGIN = re.compile(r"^Async connecting to \S*login")   # Anmeldung und Charakterauswahl: man ist gerade in keinem Gebiet
MARTYR_AREA = "MapUniqueReactor_04"
P_TRADE_OK = re.compile(r"^: Trade (accepted|cancelled)\.")
P_BUY = re.compile(r'would like to buy your (.+?) listed for (.+?) in (.+?) \(stash tab "(.*?)"; position: left (\d+), top (\d+)\)')
P_BUY_NOPOS = re.compile(r"would like to buy your (.+?) listed for (.+?) in ([^.(]+)")
P_EXCHANGE = re.compile(r"I'd like to buy your (.+?) for my (.+?) in ([^.]+)")

IGNORED_SCENES = {"(null)", "(unknown)", ""}


def _ts(s: str) -> str:
    return s.replace("/", "-").replace(" ", "T")


_EP_CACHE = ["", 0.0]


def _ep(ts: str) -> float:
    """'YYYY-MM-DDTHH:MM:SS' (Ortszeit) → Sekunden; die letzte Umrechnung wird gemerkt (viele Zeilen pro Sekunde)."""
    if ts != _EP_CACHE[0]:
        _EP_CACHE[0] = ts
        _EP_CACHE[1] = datetime.datetime(int(ts[0:4]), int(ts[5:7]), int(ts[8:10]),
                                         int(ts[11:13]), int(ts[14:16]), int(ts[17:19])).timestamp()
    return _EP_CACHE[1]


def _iso(ep: float) -> str:
    return datetime.datetime.fromtimestamp(ep).strftime("%Y-%m-%dT%H:%M:%S")


def _add_seg(segs: list, a: float, b: float):
    """Zeitabschnitt [a, b] in die sortierte Liste einfügen und Überschneidungen zusammenlegen (mehrfaches Einlesen schadet nicht)."""
    if b <= a:
        return
    segs.append([a, b])
    segs.sort()
    out = [segs[0]]
    for x, y in segs[1:]:
        if x <= out[-1][1] + 1:
            out[-1][1] = max(out[-1][1], y)
        else:
            out.append([x, y])
    segs[:] = out


def find_client_txt():
    """Sucht die Client.txt in üblichen Steam-/Standalone-Pfaden."""
    roots = []
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Valve\Steam") as key:
            steam = Path(winreg.QueryValueEx(key, "SteamPath")[0])
        roots.append(steam / "steamapps/common")
        vdf = steam / "steamapps/libraryfolders.vdf"
        if vdf.exists():
            for m in re.finditer(r'"path"\s+"([^"]+)"', vdf.read_text(encoding="utf-8", errors="replace")):
                roots.append(Path(m.group(1).replace("\\\\", "\\")) / "steamapps/common")
    except OSError:
        pass
    for drive in "CDEFGH":
        base = Path(f"{drive}:/")
        if not base.exists():
            continue
        roots += [base / "Program Files (x86)/Grinding Gear Games", base / "Program Files/Grinding Gear Games",
                  base / "Program Files (x86)/Steam/steamapps/common", base / "SteamLibrary/steamapps/common",
                  base / "Steam/steamapps/common", base / "Games", base / "Grinding Gear Games"]
    for root in roots:
        p = root / "Path of Exile 2" / "logs" / "Client.txt"
        if p.exists():
            return p
    return None


class LogWatcher:
    def __init__(self, data_file: Path, cache_dir: Path = None):
        self.data_file = data_file
        host = self.host = re.sub(r"[^A-Za-z0-9_-]", "_", HOSTNAME)
        self.chars_file = (cache_dir / f"logchars-{host}.json") if cache_dir else None
        self.lock = threading.Lock()
        self.on_change = None     # wird gerufen, wenn sich Gebiet, Level oder Punkte geändert haben (Kampagnen-Guide im Spiel)
        self._away = False        # Charakterauswahl
        self.path = None
        self.autodetected = False
        self.error = None
        self.events = []
        self.next_id = 1
        self.pos = 0
        self.buf = b""
        self.state = {}
        self.chars = {}
        self._foreign = {}        # Cache-Dateien anderer Rechner: Name → (Änderungszeit, Zusammenfassung)
        self._pending_area = None
        self._reset_state()
        self._reload = threading.Event()
        threading.Thread(target=self._run, daemon=True).start()

    # ------------------------------------------------------------ Konfig --
    def configured_path(self):
        try:
            data = json.loads(self.data_file.read_text(encoding="utf-8"))
            p = (data.get("settings", {}).get("logPaths") or {}).get(HOSTNAME)
            return Path(p) if p else None
        except (OSError, ValueError):
            return None

    def reload(self):
        self._reload.set()

    def _reset_state(self):
        self.events, self.next_id, self.pos, self.buf = [], 1, 0, b""
        self.state = {"character": None, "class": None, "level": None, "zone": None, "areaLevel": None,
                      "areaId": None, "zoneSince": None, "sessionStart": None, "lastLine": None, "pid": None}
        self._seg = None          # offener Spielzeit-Abschnitt [Charakter, Prozess-ID, von, bis]
        self._g1 = None           # (ts, Sekunden) des letzten „G1_1“ mit Gebietsstufe 1 = neuer Charakter
        self._dirty = False
        self._zone_ids = {}       # Gebietsname → (Gebietsstufe, Gebiets-ID)
        self._reread = False      # gespeicherte Charaktere aus einer älteren Fassung → einmal die ganze Datei lesen
        self._recent = []         # zuletzt aktive Charaktere (neueste zuletzt) – falls sich einer als Mitspieler entpuppt
        self.chars, self.others = self._load_chars()

    # ------------------------------------------------------- Charaktere --
    # Pro Charakter (dauerhaft in cache/logchars-<Rechner>.json, weil vom Log nur das Ende gelesen wird):
    # cls, level, levels {Level: ts}, deaths {ts}, acts {Akt: ts erstes Betreten}, done (ts Endgame), segs [[von, bis]] Spielzeit,
    # points {ts: [Gebiets-ID, "book"|"boon"|"martyr"]} eingelöste Punkte, seen {Gebiets-ID: ts} erstes Betreten (Kampagne, Endgame-Stadt).
    # Alles so zusammengeführt, dass mehrfaches Einlesen derselben Zeilen nichts verdoppelt.
    def _load_chars(self, file=None):
        try:
            raw = json.loads((file or self.chars_file).read_text(encoding="utf-8"))
            v = raw.get("version") or 0
            if not CHARS_OLDEST <= v <= CHARS_VERSION:
                return {}, set()
            if file is None and v < CHARS_VERSION:
                self._reread = True
            chars = raw.get("chars") or {}
            for c in chars.values():
                c["deaths"] = set(c.get("deaths") or [])
                c.setdefault("levels", {}); c.setdefault("acts", {}); c.setdefault("segs", [])
                c.setdefault("points", {}); c.setdefault("seen", {})
            return chars, set(raw.get("others") or [])
        except (OSError, ValueError, AttributeError, TypeError):
            return {}, set()

    def _save_chars(self):
        if not self.chars_file:
            return
        with self.lock:
            out = {n: {**c, "deaths": sorted(c["deaths"])} for n, c in self.chars.items() if n not in self.others}
            if self._seg and self._seg[0] in out:   # laufenden Abschnitt mitschreiben (andere Rechner lesen diese Datei)
                segs = [list(x) for x in out[self._seg[0]]["segs"]]
                _add_seg(segs, self._seg[2], self._seg[3])
                out[self._seg[0]]["segs"] = segs
            others = sorted(self.others)
            self._dirty = False
        try:
            self.chars_file.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.chars_file.with_suffix(".tmp")
            tmp.write_text(json.dumps({"version": CHARS_OLDEST if self._reread else CHARS_VERSION, "chars": out, "others": others}, ensure_ascii=False), encoding="utf-8")
            tmp.replace(self.chars_file)
        except OSError:
            pass

    def _char(self, name, cls=None):
        c = self.chars.get(name)
        if c is None:
            c = self.chars[name] = {"cls": cls, "level": None, "levels": {}, "deaths": set(), "acts": {}, "done": None, "segs": [], "points": {}, "seen": {}}
        if cls:
            c["cls"] = cls
        self._dirty = True
        return c

    def _close_seg(self):
        s = self._seg
        if s and s[0] in self.chars:
            _add_seg(self.chars[s[0]]["segs"], s[2], s[3])
            self._dirty = True
        self._seg = None

    def _track(self, ts, pid):
        """Spielzeit: solange dasselbe Spiel läuft und derselbe Charakter aktiv ist, zählt die Zeit zwischen den Zeilen."""
        e, ch, s = _ep(ts), self.state["character"], self._seg
        if s and s[0] == ch and s[1] == pid and e - s[3] <= SEG_GAP:
            s[3] = e
            return
        self._close_seg()
        if ch:
            self._seg = [ch, pid, e, e]

    # ------------------------------------------------------------ Thread --
    def _run(self):
        while True:
            self._reload.clear()
            with self.lock:
                self._reset_state()
                configured = self.configured_path()
                self.path = configured or find_client_txt()
                self.autodetected = configured is None and self.path is not None
                self.error = None
                if self.path is None:
                    self.error = "Client.txt nicht gefunden"
                elif not self.path.exists():
                    self.error = "Datei existiert nicht"
            if self.path is not None and self.path.exists():
                self._initial_read()
                self._save_chars()
                self._changed()
            saved = time.time()
            while not self._reload.wait(0.7):
                if self.path is None or not self.path.exists():
                    # Spiel evtl. später installiert → ab und zu neu suchen
                    if int(time.time()) % 30 == 0:
                        break
                    continue
                self._tail()
                if self._dirty and time.time() - saved > 60:
                    self._save_chars()
                    saved = time.time()
            if self._dirty:
                self._save_chars()

    def _initial_read(self):
        """Ende der Datei einlesen; ohne gespeicherte Charaktere (erster Start, neue Auswertung) die ganze Datei – in Stücken,
        damit nicht hunderte MB auf einmal im Speicher liegen und die Oberfläche zwischendurch Antworten bekommt."""
        try:
            size = self.path.stat().st_size
            start = max(0, size - HISTORY_BYTES) if self.chars and not self._reread else 0
            if start == 0:
                self._scan_others()
            with open(self.path, "rb") as f:
                f.seek(start)
                rest = b""
                first = start > 0
                while True:
                    chunk = f.read(CHUNK_BYTES)
                    if not chunk:
                        break
                    data = rest + chunk
                    cut = data.rfind(b"\n")
                    if cut < 0:
                        rest = data
                        continue
                    rest = data[cut + 1:]
                    lines = data[:cut].decode("utf-8", errors="replace").splitlines()
                    if first:
                        lines, first = lines[1:], False   # angeschnittene erste Zeile
                    with self.lock:
                        for line in lines:
                            self._parse(line)
                    if self._reload.is_set():
                        return
                with self.lock:
                    self.pos, self.buf = f.tell(), rest   # unvollständige letzte Zeile → _tail() macht sie fertig
                    self._reread = False
        except OSError as e:
            self.error = f"Lesefehler: {e}"

    def _scan_others(self):
        """Vor dem Einlesen der ganzen Datei: alle Mitspieler-Namen sammeln (deren Level-Up kann vor dem ersten
        „has joined the area“ stehen – ohne Vorab-Suche würde ihre Spielzeit kurz als eigene zählen)."""
        found = set()
        with open(self.path, "rb") as f:
            rest = b""
            while chunk := f.read(CHUNK_BYTES):
                data = rest + chunk
                cut = data.rfind(b"\n")
                rest = data[cut + 1:] if cut >= 0 else data
                found.update(m.group(1).decode("utf-8", "replace") for m in P_OTHER.finditer(data[:cut + 1] if cut >= 0 else b""))
                if self._reload.is_set():
                    return
        with self.lock:
            self.others |= found

    def _mark_other(self, name):
        """Name gehört einem Mitspieler: aus den eigenen Charakteren entfernen; war er gerade „aktiv“, zurück zum letzten eigenen."""
        if name in self.others:
            return
        self.others.add(name)
        self.chars.pop(name, None)
        self._dirty = True
        if self.state["character"] == name:
            own = next((n for n in reversed(self._recent) if n not in self.others), None)
            if self._seg and self._seg[0] == name:
                self._seg = None
            c = self.chars.get(own)
            self.state.update(character=own, **{"class": c["cls"] if c else None}, level=c["level"] if c else None)

    def _tail(self):
        try:
            size = self.path.stat().st_size
            if size < self.pos:  # Datei wurde geleert
                self.pos, self.buf = 0, b""
            if size == self.pos:
                return
            with open(self.path, "rb") as f:
                f.seek(self.pos)
                chunk = f.read(size - self.pos)
            with self.lock:
                self.pos = size
                data = self.buf + chunk
                lines = data.split(b"\n")
                self.buf = lines.pop()
                before = self._mark()
                for line in lines:
                    self._parse(line.decode("utf-8", errors="replace").rstrip("\r"))
                changed = before != self._mark()
            if changed:
                self._changed()
        except OSError as e:
            self.error = f"Lesefehler: {e}"

    def _changed(self):
        if self.on_change:
            self.on_change()

    def _mark(self):
        st = self.state
        c = self.chars.get(st["character"])
        return self._away, st["zone"], st["areaId"], st["character"], st["level"], len(c["points"]) if c else 0

    def guide(self) -> dict:
        """Was der Kampagnen-Guide braucht: Gebiet und der aktive Charakter mit besuchten Gebieten und eingelösten Büchern."""
        with self.lock:
            st = self.state
            c = self.chars.get(st["character"])
            return {"areaId": None if self._away else st["areaId"], "zone": st["zone"], "areaLevel": st["areaLevel"], "level": st["level"],
                    "char": {"name": st["character"], "points": [[t, *p] for t, p in sorted(c["points"].items())], "seen": dict(c["seen"])} if c else None}

    # ------------------------------------------------------------ Parsen --
    def _add(self, ts, kind, **data):
        ev = {"id": self.next_id, "t": ts, "type": kind, **data}
        self.next_id += 1
        self.events.append(ev)
        if len(self.events) > MAX_EVENTS:
            del self.events[: len(self.events) - MAX_EVENTS]

    def _parse(self, line: str):
        m = LOG_START.match(line)
        if m:
            ts = _ts(m.group(1))
            self.state["sessionStart"] = ts
            self._add(ts, "session")
            return
        m = LINE.match(line)
        if not m:
            return
        ts, pid, msg = _ts(m.group(1)), m.group(3), m.group(4)
        st = self.state
        st["lastLine"] = ts
        if pid != st["pid"]:   # neuer Spielstart (seit 1.0 ohne „LOG START“-Zeile)
            if st["pid"] is not None:
                self._add(ts, "session")
            st.update(pid=pid, sessionStart=ts)
        self._track(ts, pid)

        if g := P_GENERATING.search(msg):
            self._pending_area = (int(g.group(1)), g.group(2))
            return
        if P_LOGIN.match(msg):
            self._away = True
            return
        zone = None
        if g := P_SCENE.search(msg):
            zone = g.group(1)
        elif g := P_ENTERED.match(msg):
            zone = g.group(1)
        if zone is not None:
            if zone in IGNORED_SCENES:
                return
            self._away = False
            level, area_id = self._pending_area or (None, None)
            self._pending_area = None
            fresh = area_id is not None
            if fresh:
                self._zone_ids[zone] = (level, area_id)
            else:   # Rückkehr in eine noch offene Instanz: dafür schreibt das Spiel keine „Generating level“-Zeile
                level, area_id = self._zone_ids.get(zone, (None, None))
            if zone == st["zone"] and (area_id is None or area_id == st["areaId"]):
                return  # doppelte Meldung (SCENE + "You have entered")
            st.update(zone=zone, areaLevel=level, areaId=area_id, zoneSince=ts)
            self._add(ts, "zone", zone=zone, areaLevel=level, areaId=area_id)
            self._zone_progress(ts, level, area_id, fresh)
            return
        if g := P_LEVEL.match(msg):
            name, cls, lvl = g.group(1), g.group(2), int(g.group(3))
            if name in self.others:   # Mitspieler
                self._add(ts, "level", character=name, cls=cls, level=lvl, other=True)
                return
            self._level_up(ts, name, cls, lvl)
            st.update(character=name, **{"class": cls}, level=lvl)
            if not self._recent or self._recent[-1] != name:
                self._recent = (self._recent + [name])[-10:]
            self._add(ts, "level", character=name, cls=cls, level=lvl)
            return
        if g := P_SLAIN.match(msg):
            name = g.group(1)
            if name in self.others:
                return
            if name == st["character"] or name in self.chars:   # eigene Charaktere (keine Gruppenmitglieder)
                self._char(name)["deaths"].add(ts)
            if st["character"] in (None, name):
                st["character"] = name
                self._add(ts, "death", character=name, zone=st["zone"])
            return
        if g := P_WHISPER.match(msg):
            direction, who, text = g.groups()
            ev = {"dir": "in" if direction == "From" else "out", "who": who.strip(), "text": text}
            if b := P_BUY.search(text):
                ev.update(trade=True, item=b.group(1), price=b.group(2), league=b.group(3),
                          tab=b.group(4), left=int(b.group(5)), top=int(b.group(6)))
            elif b := P_BUY_NOPOS.search(text):
                ev.update(trade=True, item=b.group(1), price=b.group(2), league=b.group(3).strip())
            elif b := P_EXCHANGE.search(text):
                ev.update(trade=True, item=b.group(1), price=b.group(2), league=b.group(3).strip())
            self._add(ts, "whisper", **ev)
            return
        if g := P_JOINED.match(msg):
            self._mark_other(g.group(1))
            self._add(ts, "joined", who=g.group(1), zone=st["zone"])
            return
        if g := P_LEFT.match(msg):
            self._mark_other(g.group(1))
            return
        if g := P_POINTS.match(msg):
            kind = ("boon" if g.group(1) == "a" else "book") if g.group(2) else "martyr" if g.group(1) == "a" and st["areaId"] == MARTYR_AREA else None
            c = self.chars.get(st["character"])
            if kind:
                if c is not None:
                    c["points"][ts] = [st["areaId"] or "", kind]
                    self._dirty = True
                self._add(ts, "points", what=kind, zone=st["zone"])
            return
        if g := P_TRADE_OK.match(msg):
            self._add(ts, "trade", result=g.group(1))

    def _level_up(self, ts, name, cls, lvl):
        new = name not in self.chars
        c = self._char(name, cls)
        old = c["levels"].get(str(lvl))
        if old is None or ts < old:
            c["levels"][str(lvl)] = ts
        c["level"] = max(c["level"] or 0, lvl)
        e = _ep(ts)
        if new and lvl <= 5 and self._g1 and 0 <= e - self._g1[1] <= NEW_CHAR_WINDOW:
            # Neuer Charakter: Start = Betreten von G1_1 (davor stand noch kein Name im Log)
            c["acts"].setdefault("1", self._g1[0])
            _add_seg(c["segs"], self._g1[1], e)
        if name != self.state["character"]:
            self._close_seg()
            self._seg = [name, self.state["pid"], e, e]

    def _zone_progress(self, ts, level, area_id, fresh=True):
        """Kampagnen-Fortschritt des aktiven Charakters: erstes Betreten eines Akts, Endgame erreicht."""
        if not area_id:
            return
        if area_id == "G1_1" and level == 1 and fresh:
            self._g1 = (ts, _ep(ts))
        c = self.chars.get(self.state["character"])
        if not c:
            return
        if (area_id.startswith("G_Endgame") or ACT_AREA.match(area_id)) and area_id not in c["seen"]:
            lv = self.state["level"]   # passt die Gebietsstufe gar nicht, ist es eher ein anderer Charakter (Wechsel steht nicht im Log)
            if c.get("done") or level is None or lv is None or abs(level - lv) <= (20 if area_id.lower().endswith("town") else 12):
                c["seen"][area_id] = ts
                self._dirty = True
        if c.get("done"):
            return
        if a := ACT_AREA.match(area_id):
            n = int(a.group(1))
            if str(n) in c["acts"] or (n > 1 and str(n - 1) not in c["acts"]):
                return   # schon da, oder Akt übersprungen (dann eher ein anderer Charakter im selben Spiel)
            tol = 20 if area_id.endswith("_town") else 12   # Städte haben eine höhere Gebietsstufe
            if level is None or c["level"] is None or abs(level - c["level"]) <= tol:
                c["acts"][str(n)] = ts
                self._dirty = True
        elif ENDGAME_AREA.match(area_id) and c["acts"]:
            c["done"] = ts
            self._dirty = True

    def characters(self):
        """Zusammenfassung pro Charakter: Spielzeit, Tode, Level, Akte (Start, Ende, Spielzeit, Tode, Level von–bis)."""
        with self.lock:
            return self._summary(self.chars, self.others, self._seg)

    def other_hosts(self):
        """Charaktere anderer Rechner, deren Cache-Datei hier liegt (Projektordner in OneDrive) → {Rechner: [Charakter …]}."""
        out = {}
        if not self.chars_file:
            return out
        for f in sorted(self.chars_file.parent.glob("logchars-*.json")):
            if f.name == self.chars_file.name:
                continue
            try:
                stamp = f.stat().st_mtime_ns
            except OSError:
                continue
            hit = self._foreign.get(f.name)
            if not hit or hit[0] != stamp:
                with self.lock:   # _ep() merkt sich die letzte Umrechnung, der Log-Thread benutzt sie auch
                    hit = self._foreign[f.name] = (stamp, self._summary(*self._load_chars(f)))
            if hit[1]:
                out[f.stem[len("logchars-"):]] = hit[1]
        return out

    @staticmethod
    def _summary(chars, others, seg=None):
        out = []
        for name, c in chars.items():
            if name in others:
                continue
            segs = [list(s) for s in c["segs"]]
            if seg and seg[0] == name:
                _add_seg(segs, seg[2], seg[3])
            play = lambda a, b: sum(max(0.0, min(b, y) - max(a, x)) for x, y in segs)
            lvls = sorted((_ep(t), int(lv)) for lv, t in c["levels"].items())
            lv_at = lambda e: max([lv for t, lv in lvls if t <= e], default=1)
            deaths = sorted(_ep(t) for t in c["deaths"])
            last = max([segs[-1][1]] if segs else [0], [lvls[-1][0]] if lvls else [0])[0]
            acts = sorted(c["acts"].items(), key=lambda kv: int(kv[0]))
            rows = []
            for i, (n, t) in enumerate(acts):
                a = _ep(t)
                end = acts[i + 1][1] if i + 1 < len(acts) else c.get("done")
                b = _ep(end) if end else max(last, a)
                rows.append({"act": int(n), "start": t, "end": end, "played": round(play(a, b)),
                             "deaths": sum(1 for d in deaths if a <= d < b), "lv": [lv_at(a), lv_at(b)]})
            starts = ([segs[0][0]] if segs else []) + ([lvls[0][0]] if lvls else [])
            first = min(starts) if starts else 0
            out.append({"name": name, "cls": c.get("cls"), "level": c.get("level"), "deaths": len(deaths),
                        "played": round(sum(y - x for x, y in segs)), "first": _iso(first) if first else None,
                        "last": _iso(last) if last else None, "done": c.get("done"), "acts": rows,
                        "points": [[t, *p] for t, p in sorted(c["points"].items())], "seen": dict(c["seen"]),
                        "levels": sorted([t, int(lv)] for lv, t in c["levels"].items()),
                        "campaign": round(play(_ep(acts[0][1]), _ep(c["done"]))) if acts and c.get("done") else None})
        out.sort(key=lambda x: x["last"] or "", reverse=True)
        return out

    # ------------------------------------------------------------- API ----
    def snapshot(self, since: int):
        with self.lock:
            events = [e for e in self.events if e["id"] > since] if since else self.events[-1500:]
            state = dict(self.state)
            c, s0 = self.chars.get(state["character"]), state["sessionStart"]
            if c and s0:   # aktueller Charakter seit dem letzten Spielstart (unabhängig davon, wie viele Ereignisse die Oberfläche hat)
                state["session"] = {"levels": sum(1 for t in c["levels"].values() if t >= s0),
                                    "deaths": sum(1 for t in c["deaths"] if t >= s0)}
            return {
                "status": {"host": HOSTNAME, "path": str(self.path) if self.path else None,
                           "found": bool(self.path and self.path.exists()), "autodetected": self.autodetected,
                           "error": self.error},
                "state": state,
                "events": events,
                "lastId": self.next_id - 1,
            }
