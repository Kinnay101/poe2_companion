"""Stash-Bewertung: auf Tastendruck EIN Bild vom Spielfenster (nur Windows, nur Python-Standardbibliothek).

Regeln von GGG (pathofexile.com/developer/docs): den Bildschirm nur einmal pro Tastendruck lesen, der Nutzer muss es wissen,
nichts ans Spiel schicken. Deshalb:
- aus, bis man es auf der Seite „Stash value“ einschaltet; die Taste gilt nur, solange das Fenster von PoE2 vorn ist
- zwei Tasten, jede für sich an/aus: `key` liest den Tab in die App ein, `okey` zeigt nur Preise über dem Spiel (nichts wird gespeichert)
- ein Druck = ein Bild. Kein Zeitplan, keine Wiederholung (MOD_NOREPEAT)
- das Bild bleibt im Arbeitsspeicher (immer nur das letzte) und geht nur an die eigene Oberfläche; nie auf die Platte, nie ins Netz
- vom Spiel wird nur der Fenstertitel und die Lage des Fensters bei Windows erfragt, der Prozess wird nicht angefasst
Erkannt wird das Bild in der Oberfläche (app/stashscan/). Die Preise zeigt auf Wunsch overlay.py über dem Spiel.

Derselbe Thread zeigt auch den Kampagnen-Guide (guide, eigene Tasten: gkey = groß/klein, tkey = Bonus abhaken). Der liest nur das
Spielprotokoll (logwatch.py), macht kein Bild vom Bildschirm und wird für die Bilder der anderen Tasten kurz ausgeblendet.
Neben den Preisen kann außerdem eine Liste nach Wert stehen (list, app/stashvalue.js): erst ein Knopf, ein zweiter Druck auf die Preis-Taste
oder ein Klick öffnet sie, ein dritter schließt alles. Klicks auf diese Karten bekommt die Oberfläche über guide_wait (todo).
"""

import json
import os
import re
import threading
import time
from pathlib import Path

if os.name == "nt":
    from overlay import Card, Overlay, away
else:
    Card = Overlay = away = None

GAME_TITLE = "Path of Exile 2"
NOT_GAME = {"CabinetWClass", "Chrome_WidgetWin_1", "MozillaWindowClass", "ConsoleWindowClass", "CASCADIA_HOSTING_WINDOW_CLASS"}   # Ordner, Browser …
# on/key = in die App einlesen; overlay/okey = Preise über dem Spiel (F8 = Screenshot in PoE2, F3/F4/F6 = Poe Ancients Price Helper, F5/F9 = Exiled Exchange 2: Hideout/Charakterauswahl); front None = nur bei einem einzigen Bildschirm
DEFAULT = {"on": False, "key": "F7", "front": None, "overlay": False, "okey": "F2", "guide": False, "gkey": "F10", "tkey": "Ctrl+F10"}
MODS = {"Ctrl": 2, "Alt": 1, "Shift": 4}
NOREPEAT = 0x4000
KEY = re.compile(r"^((?:Ctrl\+)?(?:Alt\+)?(?:Shift\+)?)(F(?:[1-9]|1[0-9]|2[0-4])|[A-Z0-9])$")
WM_HOTKEY, WM_WAKE = 0x0312, 0x8001
READ, SHOW, HIDE, TICK = 1, 2, 3, 4          # Nummern der Tasten bei Windows
KEYS = {READ: ("on", "key", "error"), SHOW: ("overlay", "okey", "oerror"), HIDE: ("guide", "gkey", "gerror"), TICK: ("guide", "tkey", "terror")}   # Schalter, Taste, Fehler
GUIDE_ALIVE = 70           # meldet sich die Oberfläche so lange nicht (Fenster zu), verschwindet der Guide
KEEP_SECONDS = 10 * 60   # so lange bleibt das letzte Bild höchstens im Speicher


def parse_key(text: str):
    """„Ctrl+Alt+S“ → (Zusatztasten, Tastencode). Buchstaben/Ziffern nur mit Strg oder Alt, sonst fehlte die Taste im Spiel."""
    m = KEY.match(text or "")
    if not m:
        raise ValueError("unknown key")
    mods = sum(v for k, v in MODS.items() if k + "+" in m.group(1))
    name = m.group(2)
    if len(name) == 1:
        if not mods & 3:
            raise ValueError("letters need Ctrl or Alt")
        return mods, ord(name)
    return mods, 0x6F + int(name[1:])


class StashShot:
    def __init__(self, cache_dir: Path, focus=None):
        self.file = cache_dir / "stashkey.json"
        self.focus = focus             # holt das App-Fenster nach vorn
        self.supported = os.name == "nt"
        self.cond = threading.Condition()
        self.cfg = dict(DEFAULT)
        try:
            saved = json.loads(self.file.read_text(encoding="utf-8"))
            self.cfg["overlay"] = bool(saved.get("on"))   # Datei von vor dem Overlay: gleich mit einschalten
            self.cfg.update({k: v for k, v in saved.items() if k in DEFAULT})
            used = set()
            for k in ("key", "okey", "gkey", "tkey"):   # neue Standard-Taste schon vergeben → nächste freie
                if parse_key(self.cfg[k]) in used:
                    self.cfg[k] = next(n for n in (DEFAULT[k], "F7", "F2", "F10", "Ctrl+F10", "F11", "Ctrl+F11") if parse_key(n) not in used)
                used.add(parse_key(self.cfg[k]))
        except (OSError, ValueError, TypeError, AttributeError):
            self.cfg = dict(DEFAULT)
        self.shot = None               # {id, w, h, data (BGRX), at}
        self.id = int(time.time() * 1000)   # nach einem Neustart höher als alles vorher
        self.show = False              # gehört das letzte Bild zur Overlay-Taste?
        self.oerror = ""               # "key" = dasselbe für die Overlay-Taste
        self.error = ""                # "key" = Taste gehört schon einem anderen Programm, "capture" = Bild ging nicht
        self.thread = None
        self.thread_id = 0
        self.overlay = Overlay() if Overlay else None
        self.gerror = self.terror = ""
        self.card = Card(self._click) if Card else None
        self.view = "small"            # Guide: small | big
        self.list = Card(self._click, "l-") if Card else None
        self.list_nr = 0               # Bild, zu dem die Preisliste gehört; 0 = keine (mehr)
        self.list_open = False         # nur der Knopf oder die ganze Liste
        self.list_corner = None
        if self.overlay:
            self.overlay.spare = lambda: self.list.under_mouse()
        self.rev = self.id             # zählt hoch, wenn die Oberfläche den Guide neu zeichnen soll
        self.presses = 0               # wie oft abgehakt wurde (Taste oder Klick auf ein Kästchen)
        self.todo = []                 # die letzten davon: [Nummer, angeklickter Bonus oder '' für die Taste]
        self.claimed = 0               # bis hierhin hat ein Fenster das Abhaken übernommen
        self.game = None               # Größe des Spielfensters [b, h]
        self.asked = 0                 # letzte Meldung der Oberfläche
        if self.supported and self._active():
            self._start()

    def _active(self) -> bool:
        return bool(self._shots() or self.cfg["guide"])

    def _shots(self) -> bool:
        return bool(self.cfg["on"] or self.cfg["overlay"])

    # ---------------------------------------------------------------- für den Server
    def status(self) -> dict:
        with self.cond:
            s = self.shot
            return {"supported": self.supported, "on": bool(self.cfg["on"]), "key": self.cfg["key"], "front": self._front(), "overlay": bool(self.cfg["overlay"]),
                    "okey": self.cfg["okey"], "error": self.error, "oerror": self.oerror, "show": self.show,
                    "guide": bool(self.cfg["guide"]), "gkey": self.cfg["gkey"], "tkey": self.cfg["tkey"], "gerror": self.gerror, "terror": self.terror,
                    "id": self.id, "shot": {"id": s["id"], "w": s["w"], "h": s["h"], "at": s["at"]} if s else None}

    def save(self, body: dict) -> dict:
        new = dict(self.cfg)
        for k in ("key", "okey", "gkey", "tkey"):
            if k in body:
                parse_key(body[k])
                new[k] = body[k]
        if len({parse_key(new[k]) for k in ("key", "okey", "gkey", "tkey")}) < 4:
            raise ValueError("same key")
        for k in ("on", "front", "overlay", "guide"):
            if k in body:
                new[k] = bool(body[k])
        self.file.parent.mkdir(parents=True, exist_ok=True)
        self.file.write_text(json.dumps(new), encoding="utf-8")
        with self.cond:
            if self.cfg["overlay"] and not new["overlay"] and self.overlay:
                self.overlay.until = 0   # abgeschaltet: Preise gleich weg
            if new["guide"] and not self.cfg["guide"]:
                self.view = "small"
            self.cfg = new
            self.error = self.oerror = self.gerror = self.terror = ""
            if not self._shots():
                self.shot = None
        if self.supported and self._active():
            self._start()
        self._wake()
        self.poke()
        return self.status()

    def wait(self, since: int, seconds=25) -> dict:
        """Antwortet, sobald ein neues Bild da ist, spätestens nach `seconds`."""
        with self.cond:
            self.cond.wait_for(lambda: self.id != since or not self._shots(), seconds)
        return self.status()

    def picture(self, nr: int):
        with self.cond:
            return self.shot["data"] if self.shot and self.shot["id"] == nr else None

    def labels(self, nr: int, x: int, y: int, w: int, h: int, data: bytes) -> bool:
        """Fertig gezeichnete Preise für das Bild `nr` über dem Spiel zeigen."""
        ok = bool(self.overlay) and self.overlay.put(nr, x, y, w, h, data)
        self._wake()
        return ok

    # ---------------------------------------------------------------- Kampagnen-Guide
    def poke(self):
        """Etwas hat sich geändert (Spielprotokoll, Taste, Fenstergröße): Oberfläche zeichnet den Guide neu."""
        with self.cond:
            self.rev += 1
            self.cond.notify_all()

    def guide_wait(self, since: int, seconds=25) -> dict:
        with self.cond:
            self.asked = time.time()
            self.cond.wait_for(lambda: self.rev != since or not (self.cfg["guide"] or self.cfg["overlay"]), seconds)
            self.asked = time.time()
            return {"rev": self.rev, "on": bool(self.cfg["guide"]), "view": self.view, "presses": self.presses, "todo": self.todo, "game": self.game, "gkey": self.cfg["gkey"], "tkey": self.cfg["tkey"],
                    "gerror": self.gerror, "terror": self.terror}

    def _click(self, name: str):
        """Klick auf eine Karte (oder "" = Abhaken-Taste). Groß/klein und Schließen geht hier, den Rest macht die Oberfläche."""
        if name in ("v-big", "v-small"):
            self.view = name[2:]
            self.poke()
        elif name == "l-close":
            self._list_off()
        else:
            if self.list_nr and self.list.shown and name.startswith("p-"):   # Mausrad über der Preisliste
                name = "l-" + name[2:]
            with self.cond:
                self.presses += 1
                self.todo = [*self.todo[-19:], [self.presses, name]]
            self.poke()

    def _list_off(self):
        with self.cond:
            self.list_nr, self.list_open = 0, False
            self.list.put(0, 0, 0, 0, b"")   # sonst stünde beim nächsten Druck kurz die alte Liste da
        self.list.hide()

    def list_card(self, nr: int, x: int, y: int, w: int, h: int, data: bytes, hits, opened: bool) -> bool:
        """Preisliste (oder erst ihr Knopf) zum Bild `nr`; False = schon wieder zu."""
        with self.cond:
            if not self.list or not nr or nr != self.list_nr:
                return False
            self.list.put(x, y, w, h, data, hits, True)
            self.list_open = opened
        self._wake()
        return True

    def claim(self, press: int) -> bool:
        """Mehrere Fenster offen: nur eins hakt ab."""
        with self.cond:
            if not self.claimed < press <= self.presses:
                return False
            self.claimed = press
            return True

    def guide_card(self, x: int, y: int, w: int, h: int, data: bytes, hits=()) -> bool:
        if not self.card or not self.cfg["guide"]:
            return False
        self.card.put(x, y, w, h, data, hits)
        self._wake()
        return True

    # ---------------------------------------------------------------- Taste und Bild
    def _front(self) -> bool:
        if self.cfg["front"] is not None:
            return self.cfg["front"]
        if not self.supported:
            return False
        import ctypes
        return ctypes.windll.user32.GetSystemMetrics(80) < 2   # SM_CMONITORS: bei nur einem Bildschirm sieht man die Werte sonst nicht

    def _start(self):
        if self.thread and self.thread.is_alive():
            return
        self.thread = threading.Thread(target=self._loop, daemon=True)
        self.thread.start()

    def _wake(self):
        if self.thread_id:
            import ctypes
            ctypes.windll.user32.PostThreadMessageW(self.thread_id, WM_WAKE, 0, 0)

    def _loop(self):
        import ctypes
        from ctypes import wintypes
        user32, kernel32 = ctypes.WinDLL("user32"), ctypes.WinDLL("kernel32")
        try:   # echte Pixel statt der von Windows skalierten
            user32.SetThreadDpiAwarenessContext.argtypes = [ctypes.c_void_p]
            user32.SetThreadDpiAwarenessContext(ctypes.c_void_p(-4))
        except (AttributeError, OSError):
            pass
        user32.GetForegroundWindow.restype = wintypes.HWND
        self.thread_id = kernel32.GetCurrentThreadId()
        msg, held = wintypes.MSG(), {}   # held = angemeldete Tasten {Nummer: Taste}
        while self._active():
            hwnd = self._game(user32)
            cfg = self.cfg
            want = {n: cfg[k] for n, (on, k, _) in KEYS.items() if hwnd and cfg[on]}
            for n in [n for n in held if held[n] != want.get(n)]:   # erst alle abmelden: beim Tauschen wäre die Taste sonst noch belegt
                user32.UnregisterHotKey(None, n)
                del held[n]
            for n in [n for n in want if n not in held]:
                mods, vk = parse_key(want[n])
                ok = bool(user32.RegisterHotKey(None, n, mods | NOREPEAT, vk))
                if ok:
                    held[n] = want[n]
                bad = "" if ok else "key"
                if getattr(self, KEYS[n][2]) != bad:
                    setattr(self, KEYS[n][2], bad)
                    if n in (HIDE, TICK):
                        self.poke()
            # auf die Taste warten, zweimal pro Sekunde nachsehen, ob das Spiel noch vorn ist
            user32.MsgWaitForMultipleObjects(0, None, False, 60 if self.overlay.active() or self.list_nr else 250 if self.card.shown else 500, 0x04FF)
            while user32.PeekMessageW(ctypes.byref(msg), None, 0, 0, 1):
                if msg.message == WM_HOTKEY and msg.wParam in (HIDE, TICK):
                    if self.overlay.active() or self.list_nr:   # Guide ist unter den Preisen gerade weg
                        continue
                    if msg.wParam == HIDE:
                        self.view = "small" if self.view == "big" else "big"
                        self.poke()
                    elif self.card.shown:   # nur abhaken, was man sieht
                        self._click("")
                elif msg.message == WM_HOTKEY:
                    self._press(user32, msg.wParam == SHOW)
                elif msg.hWnd:
                    user32.DispatchMessageW(ctypes.byref(msg))
            if self.overlay.active():
                now = self._game(user32)
                self.overlay.tick(corner_of(now) if now else None)
            if self.list_nr:
                self._prices(user32)
            self._guide(user32)
            with self.cond:
                if self.shot and time.time() - self.shot["at"] > KEEP_SECONDS:
                    self.shot = None
        for n in held:
            user32.UnregisterHotKey(None, n)
        self.overlay.close()
        self.card.close()
        self._list_off()
        self.list.close()
        self.thread_id = 0
        if self._active():   # zwischen dem letzten Nachsehen und dem Ende wieder eingeschaltet
            self.thread = None
            self._start()

    def _prices(self, user32):
        """Preisliste: bleibt nach einem Klick ins Spiel stehen (zum Heraussuchen), geht mit Esc, Laufen, der Taste oder ihrem Knopf weg."""
        now = self._game(user32)
        corner = corner_of(now) if now else None
        if not self.cfg["overlay"] or corner != self.list_corner or away(self.overlay.u) or not (self.list_open or self.overlay.active()):
            self._list_off()
            return
        try:
            self.list.tick(corner)
        except OSError:
            pass

    def _guide(self, user32):
        """Guide zeigen, solange das Spiel vorn ist; unter den Preisen bleibt er weg."""
        hwnd = self._game(user32) if self.cfg["guide"] else None
        corner = corner_of(hwnd) if hwnd else None
        if corner and corner[3] >= 480 and self.game != [corner[2], corner[3]]:
            self.game = [corner[2], corner[3]]
            self.poke()
        off = self.overlay.active() or self.list_nr or time.time() - self.asked > GUIDE_ALIVE
        try:
            self.card.tick(None if off else corner)
        except OSError:
            pass

    @staticmethod
    def _game(user32):
        """Fenster von PoE2, wenn es vorn ist, sonst None."""
        import ctypes
        hwnd = user32.GetForegroundWindow()
        if not hwnd:
            return None
        buf = ctypes.create_unicode_buffer(256)
        user32.GetWindowTextW(ctypes.c_void_p(hwnd), buf, 256)
        if buf.value != GAME_TITLE:
            return None
        user32.GetClassNameW(ctypes.c_void_p(hwnd), buf, 256)
        return None if buf.value in NOT_GAME else hwnd

    def _press(self, user32, show: bool):
        import ctypes
        hwnd = self._game(user32)
        if not hwnd:
            return
        if show and self.list_nr and self.list.shown and (self.list_open or self.overlay.active()):   # zweiter Druck: Liste auf, dritter: alles zu
            if self.list_open:
                self.overlay.hide()
                self._list_off()
            else:
                self._click("l-open")
            return
        if self.overlay.shown or self.card.shown or self.list.shown:    # alte Preise und der Guide dürfen nicht mit aufs Bild
            self.overlay.hide()
            self._list_off()
            self.card.hide()
            ctypes.WinDLL("dwmapi").DwmFlush()
            ctypes.WinDLL("dwmapi").DwmFlush()
        try:
            w, h, data = grab(hwnd)
            error = ""
        except OSError:
            w, h, data, error = 0, 0, None, "capture"
        if show and data:
            try:
                self.overlay.open()
                self.list_corner = corner_of(hwnd)
                self.overlay.begin(self.id + 1, self.list_corner)
                self.list_nr = self.id + 1
            except OSError:
                pass
        with self.cond:
            self.id += 1
            self.show = show
            self.error = error
            self.shot = {"id": self.id, "w": w, "h": h, "data": data, "at": time.time()} if data else None
            self.cond.notify_all()
        if not show and self._front() and self.focus:   # das Spiel muss vorn bleiben, sonst verschwinden die Preise
            self.focus()


def corner_of(hwnd):
    """Linke obere Ecke und Größe des Fensterinhalts auf dem Bildschirm."""
    import ctypes
    from ctypes import wintypes
    user32, rect, at, h = ctypes.WinDLL("user32"), wintypes.RECT(), wintypes.POINT(0, 0), ctypes.c_void_p(hwnd)
    user32.GetClientRect(h, ctypes.byref(rect))
    user32.ClientToScreen(h, ctypes.byref(at))
    return at.x, at.y, rect.right, rect.bottom


def grab(hwnd):
    """Ein Bild vom Inhalt des Fensters, so wie es auf dem Bildschirm steht: (Breite, Höhe, Pixel als BGRX von oben nach unten)."""
    import ctypes
    from ctypes import wintypes
    user32, gdi32 = ctypes.WinDLL("user32"), ctypes.WinDLL("gdi32")
    H = ctypes.c_void_p
    for f in (user32.GetDC, gdi32.CreateCompatibleDC, gdi32.CreateCompatibleBitmap, gdi32.SelectObject):
        f.restype = H
    user32.GetDC.argtypes = [H]
    user32.ReleaseDC.argtypes = [H, H]
    gdi32.CreateCompatibleDC.argtypes = gdi32.DeleteDC.argtypes = gdi32.DeleteObject.argtypes = [H]
    gdi32.CreateCompatibleBitmap.argtypes = [H, ctypes.c_int, ctypes.c_int]
    gdi32.SelectObject.argtypes = [H, H]
    gdi32.BitBlt.argtypes = [H, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, H, ctypes.c_int, ctypes.c_int, wintypes.DWORD]
    gdi32.GetDIBits.argtypes = [H, H, wintypes.UINT, wintypes.UINT, ctypes.c_void_p, ctypes.c_void_p, wintypes.UINT]

    rect, corner = wintypes.RECT(), wintypes.POINT(0, 0)
    if not user32.GetClientRect(H(hwnd), ctypes.byref(rect)) or not user32.ClientToScreen(H(hwnd), ctypes.byref(corner)):
        raise OSError("no window")
    w, h = rect.right, rect.bottom
    if w < 640 or h < 480 or w * h > 7680 * 4320:
        raise OSError("window size")
    screen = user32.GetDC(None)
    if not screen:
        raise OSError("no screen")
    mem = bmp = None
    try:
        mem = gdi32.CreateCompatibleDC(screen)
        bmp = gdi32.CreateCompatibleBitmap(screen, w, h)
        if not mem or not bmp:
            raise OSError("no memory")
        old = gdi32.SelectObject(mem, bmp)
        ok = gdi32.BitBlt(mem, 0, 0, w, h, screen, corner.x, corner.y, 0x00CC0020)   # SRCCOPY
        gdi32.SelectObject(mem, old)
        head = (ctypes.c_uint32 * 10)(40, w, (-h) & 0xFFFFFFFF, 1 | 32 << 16, 0, 0, 0, 0, 0, 0)   # BITMAPINFOHEADER, negative Höhe = von oben
        data = ctypes.create_string_buffer(w * h * 4)
        if not ok or gdi32.GetDIBits(screen, bmp, 0, h, data, ctypes.byref(head), 0) != h:
            raise OSError("no picture")
        return w, h, data.raw
    finally:
        if bmp:
            gdi32.DeleteObject(bmp)
        if mem:
            gdi32.DeleteDC(mem)
        user32.ReleaseDC(None, screen)
