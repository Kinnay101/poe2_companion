"""Stash-Bewertung: auf Tastendruck EIN Bild vom Spielfenster (nur Windows, nur Python-Standardbibliothek).

Regeln von GGG (pathofexile.com/developer/docs): den Bildschirm nur einmal pro Tastendruck lesen, der Nutzer muss es wissen,
nichts ans Spiel schicken. Deshalb:
- aus, bis man es auf der Seite „Stash value“ einschaltet; die Taste gilt nur, solange das Fenster von PoE2 vorn ist
- zwei Tasten, jede für sich an/aus: `key` liest den Tab in die App ein, `okey` zeigt nur Preise über dem Spiel (nichts wird gespeichert)
- ein Druck = ein Bild. Kein Zeitplan, keine Wiederholung (MOD_NOREPEAT)
- das Bild bleibt im Arbeitsspeicher (immer nur das letzte) und geht nur an die eigene Oberfläche; nie auf die Platte, nie ins Netz
- vom Spiel wird nur der Fenstertitel und die Lage des Fensters bei Windows erfragt, der Prozess wird nicht angefasst
Erkannt wird das Bild in der Oberfläche (app/stashscan/). Die Preise zeigt auf Wunsch overlay.py über dem Spiel.
"""

import json
import os
import re
import threading
import time
from pathlib import Path

if os.name == "nt":
    from overlay import Overlay
else:
    Overlay = None

GAME_TITLE = "Path of Exile 2"
NOT_GAME = {"CabinetWClass", "Chrome_WidgetWin_1", "MozillaWindowClass", "ConsoleWindowClass", "CASCADIA_HOSTING_WINDOW_CLASS"}   # Ordner, Browser …
# on/key = in die App einlesen; overlay/okey = Preise über dem Spiel (F8 = Screenshot in PoE2, F3/F4/F6 = Poe Ancients Price Helper); front None = nur bei einem einzigen Bildschirm
DEFAULT = {"on": False, "key": "F7", "front": None, "overlay": False, "okey": "F9"}
MODS = {"Ctrl": 2, "Alt": 1, "Shift": 4}
NOREPEAT = 0x4000
KEY = re.compile(r"^((?:Ctrl\+)?(?:Alt\+)?(?:Shift\+)?)(F(?:[1-9]|1[0-9]|2[0-4])|[A-Z0-9])$")
WM_HOTKEY, WM_WAKE = 0x0312, 0x8001
READ, SHOW = 1, 2          # Nummern der beiden Tasten bei Windows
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
            if parse_key(self.cfg["key"]) == parse_key(self.cfg["okey"]):
                self.cfg["okey"] = "F9" if self.cfg["key"] != "F9" else "F7"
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
        if self.supported and self._active():
            self._start()

    def _active(self) -> bool:
        return bool(self.cfg["on"] or self.cfg["overlay"])

    # ---------------------------------------------------------------- für den Server
    def status(self) -> dict:
        with self.cond:
            s = self.shot
            return {"supported": self.supported, "on": bool(self.cfg["on"]), "key": self.cfg["key"], "front": self._front(), "overlay": bool(self.cfg["overlay"]),
                    "okey": self.cfg["okey"], "error": self.error, "oerror": self.oerror, "show": self.show,
                    "id": self.id, "shot": {"id": s["id"], "w": s["w"], "h": s["h"], "at": s["at"]} if s else None}

    def save(self, body: dict) -> dict:
        new = dict(self.cfg)
        for k in ("key", "okey"):
            if k in body:
                parse_key(body[k])
                new[k] = body[k]
        if parse_key(new["key"]) == parse_key(new["okey"]):
            raise ValueError("same key")
        for k in ("on", "front", "overlay"):
            if k in body:
                new[k] = bool(body[k])
        self.file.parent.mkdir(parents=True, exist_ok=True)
        self.file.write_text(json.dumps(new), encoding="utf-8")
        with self.cond:
            self.cfg = new
            self.error = self.oerror = ""
            if not self._active():
                self.shot = None
        if self.supported and self._active():
            self._start()
        self._wake()
        return self.status()

    def wait(self, since: int, seconds=25) -> dict:
        """Antwortet, sobald ein neues Bild da ist, spätestens nach `seconds`."""
        with self.cond:
            self.cond.wait_for(lambda: self.id != since or not self._active(), seconds)
        return self.status()

    def picture(self, nr: int):
        with self.cond:
            return self.shot["data"] if self.shot and self.shot["id"] == nr else None

    def labels(self, nr: int, x: int, y: int, w: int, h: int, data: bytes) -> bool:
        """Fertig gezeichnete Preise für das Bild `nr` über dem Spiel zeigen."""
        ok = bool(self.overlay) and self.overlay.put(nr, x, y, w, h, data)
        self._wake()
        return ok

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
            want = {n: cfg[k] for n, on, k in ((READ, "on", "key"), (SHOW, "overlay", "okey")) if hwnd and cfg[on]}
            for n in [n for n in held if held[n] != want.get(n)]:   # erst alle abmelden: beim Tauschen wäre die Taste sonst noch belegt
                user32.UnregisterHotKey(None, n)
                del held[n]
            for n in [n for n in want if n not in held]:
                mods, vk = parse_key(want[n])
                ok = bool(user32.RegisterHotKey(None, n, mods | NOREPEAT, vk))
                if ok:
                    held[n] = want[n]
                setattr(self, "error" if n == READ else "oerror", "" if ok else "key")
            # auf die Taste warten, zweimal pro Sekunde nachsehen, ob das Spiel noch vorn ist
            user32.MsgWaitForMultipleObjects(0, None, False, 60 if self.overlay.active() else 500, 0x04FF)
            while user32.PeekMessageW(ctypes.byref(msg), None, 0, 0, 1):
                if msg.message == WM_HOTKEY:
                    self._press(user32, msg.wParam == SHOW)
                elif msg.hWnd:
                    user32.DispatchMessageW(ctypes.byref(msg))
            if self.overlay.active():
                now = self._game(user32)
                self.overlay.tick(corner_of(now) if now else None)
            with self.cond:
                if self.shot and time.time() - self.shot["at"] > KEEP_SECONDS:
                    self.shot = None
        for n in held:
            user32.UnregisterHotKey(None, n)
        self.overlay.close()
        self.thread_id = 0
        if self._active():   # zwischen dem letzten Nachsehen und dem Ende wieder eingeschaltet
            self.thread = None
            self._start()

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
        if self.overlay.shown:                       # alte Preise dürfen nicht mit aufs Bild
            self.overlay.hide()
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
                self.overlay.begin(self.id + 1, corner_of(hwnd))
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
