"""Liest die Log-Datei von Path of Exile 2 (Client.txt) mit und erkennt Ereignisse.

Nur lesen, nichts ans Spiel senden (GGG erlaubt das Lesen der Logs, solange der
Nutzer weiß, was mit den Daten passiert).
"""

import json
import re
import socket
import threading
import time
from pathlib import Path

HOSTNAME = socket.gethostname()
HISTORY_BYTES = 30 * 1024 * 1024   # beim Start so viel vom Ende der Datei einlesen
MAX_EVENTS = 6000

LINE = re.compile(r"^(\d{4}/\d{2}/\d{2} \d{2}:\d{2}:\d{2}) \d+ \S+ \[(\w+) Client \d+\] ?(.*)$")
LOG_START = re.compile(r"^(\d{4}/\d{2}/\d{2} \d{2}:\d{2}:\d{2}) \*+ LOG START \*+")
P_GENERATING = re.compile(r'Generating level (\d+) area "([^"]+)"')
P_SCENE = re.compile(r"\[SCENE\] Set Source \[(.+?)\]")
P_ENTERED = re.compile(r"^: You have entered (.+?)\.$")
P_LEVEL = re.compile(r"^: (\S+) \(([^)]+)\) is now level (\d+)")
P_SLAIN = re.compile(r"^: (\S+) has been slain\.")
P_WHISPER = re.compile(r"^@(From|To) (?:<[^>]*> )?([^:]+): (.*)$")
P_JOINED = re.compile(r"^: (\S+) has joined the area\.")
P_TRADE_OK = re.compile(r"^: Trade (accepted|cancelled)\.")
P_BUY = re.compile(r'would like to buy your (.+?) listed for (.+?) in (.+?) \(stash tab "(.*?)"; position: left (\d+), top (\d+)\)')
P_BUY_NOPOS = re.compile(r"would like to buy your (.+?) listed for (.+?) in ([^.(]+)")
P_EXCHANGE = re.compile(r"I'd like to buy your (.+?) for my (.+?) in ([^.]+)")

IGNORED_SCENES = {"(null)", "(unknown)", ""}


def _ts(s: str) -> str:
    return s.replace("/", "-").replace(" ", "T")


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
    def __init__(self, data_file: Path):
        self.data_file = data_file
        self.lock = threading.Lock()
        self.path = None
        self.autodetected = False
        self.error = None
        self.events = []
        self.next_id = 1
        self.pos = 0
        self.buf = b""
        self.state = {}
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
                      "areaId": None, "zoneSince": None, "sessionStart": None, "lastLine": None}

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
            while not self._reload.wait(0.7):
                if self.path is None or not self.path.exists():
                    # Spiel evtl. später installiert → ab und zu neu suchen
                    if int(time.time()) % 30 == 0:
                        break
                    continue
                self._tail()

    def _initial_read(self):
        try:
            size = self.path.stat().st_size
            with open(self.path, "rb") as f:
                start = max(0, size - HISTORY_BYTES)
                f.seek(start)
                data = f.read()
            if start > 0:
                data = data[data.find(b"\n") + 1:]
            with self.lock:
                self.pos = size
                for line in data.decode("utf-8", errors="replace").splitlines():
                    self._parse(line)
        except OSError as e:
            self.error = f"Lesefehler: {e}"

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
                for line in lines:
                    self._parse(line.decode("utf-8", errors="replace").rstrip("\r"))
        except OSError as e:
            self.error = f"Lesefehler: {e}"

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
        ts, msg = _ts(m.group(1)), m.group(3)
        st = self.state
        st["lastLine"] = ts
        if st["sessionStart"] is None:
            st["sessionStart"] = ts

        if g := P_GENERATING.search(msg):
            self._pending_area = (int(g.group(1)), g.group(2))
            return
        zone = None
        if g := P_SCENE.search(msg):
            zone = g.group(1)
        elif g := P_ENTERED.match(msg):
            zone = g.group(1)
        if zone is not None:
            if zone in IGNORED_SCENES:
                return
            level, area_id = self._pending_area or (None, None)
            self._pending_area = None
            if zone == st["zone"] and (area_id is None or area_id == st["areaId"]):
                return  # doppelte Meldung (SCENE + "You have entered")
            st.update(zone=zone, areaLevel=level, areaId=area_id, zoneSince=ts)
            self._add(ts, "zone", zone=zone, areaLevel=level, areaId=area_id)
            return
        if g := P_LEVEL.match(msg):
            name, cls, lvl = g.group(1), g.group(2), int(g.group(3))
            st.update(character=name, **{"class": cls}, level=lvl)
            self._add(ts, "level", character=name, cls=cls, level=lvl)
            return
        if g := P_SLAIN.match(msg):
            if st["character"] in (None, g.group(1)):
                st["character"] = g.group(1)
                self._add(ts, "death", character=g.group(1), zone=st["zone"])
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
            self._add(ts, "joined", who=g.group(1), zone=st["zone"])
            return
        if g := P_TRADE_OK.match(msg):
            self._add(ts, "trade", result=g.group(1))

    # ------------------------------------------------------------- API ----
    def snapshot(self, since: int):
        with self.lock:
            events = [e for e in self.events if e["id"] > since] if since else self.events[-1500:]
            return {
                "status": {"host": HOSTNAME, "path": str(self.path) if self.path else None,
                           "found": bool(self.path and self.path.exists()), "autodetected": self.autodetected,
                           "error": self.error},
                "state": dict(self.state),
                "events": events,
                "lastId": self.next_id - 1,
            }
