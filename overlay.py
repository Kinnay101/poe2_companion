"""Fenster über dem Spiel (nur Windows, nur Python-Standardbibliothek): Preisschilder (Overlay) und Kampagnen-Guide (Card).

Preise: Ein durchsichtiges Fenster über PoE2, durch das jeder Klick hindurchgeht. Es zeigt nur ein fertiges Bild, das die Oberfläche
(app/overlay.js) nach einem Tastendruck schickt. Regeln:
- es kommt nur nach einem Tastendruck (stashshot.py) und liest selbst nichts vom Bildschirm
- ans Spiel geht nichts; das Fenster bekommt nie den Fokus
- es verschwindet beim nächsten Klick, Mausrad oder Esc, wenn das Spiel nicht mehr vorn ist und spätestens nach STAY Sekunden.
  Dafür wird nur gefragt, OB geklickt wurde, und nur solange die Preise zu sehen sind.
Kampagnen-Guide: ein zweites Fenster derselben Art, das stehen bleibt, solange das Spiel vorn ist (app/campaignoverlay.js zeichnet
es nach dem Spielprotokoll). Es liest nichts vom Bildschirm und fragt keine Tasten ab. Klicks gehen auch dort hindurch, nur über den
Kästchen liegt ein drittes, unsichtbares Fenster (Boxes), das sie annimmt.
Alles außer put() läuft in dem Thread, der auch die Taste anmeldet (ein Fenster gehört immer seinem Thread).
"""

import ctypes
import threading
import time
from ctypes import wintypes

STAY = 60
WM_INPUT = 0x00FF
P = ctypes.c_void_p
WNDPROC = ctypes.WINFUNCTYPE(ctypes.c_ssize_t, P, wintypes.UINT, ctypes.c_size_t, ctypes.c_ssize_t)
MOUSE_DOWN = 0x0001 | 0x0004 | 0x0010 | 0x0040 | 0x0100 | 0x0400 | 0x0800   # fünf Maustasten und beide Räder
AWAY_KEYS = [0x1B, 0x20, 0x25, 0x26, 0x27, 0x28, ord("I"), ord("W"), ord("A"), ord("S"), ord("D")]   # Esc, Leertaste, Pfeile, Inventar, Laufen


class WNDCLASS(ctypes.Structure):
    _fields_ = [("style", wintypes.UINT), ("lpfnWndProc", WNDPROC), ("cbClsExtra", ctypes.c_int), ("cbWndExtra", ctypes.c_int), ("hInstance", P),
                ("hIcon", P), ("hCursor", P), ("hbrBackground", P), ("lpszMenuName", wintypes.LPCWSTR), ("lpszClassName", wintypes.LPCWSTR)]


class RAWDEVICE(ctypes.Structure):
    _fields_ = [("page", wintypes.USHORT), ("usage", wintypes.USHORT), ("flags", wintypes.DWORD), ("hwnd", P)]


class BLEND(ctypes.Structure):
    _fields_ = [("op", ctypes.c_ubyte), ("flags", ctypes.c_ubyte), ("alpha", ctypes.c_ubyte), ("format", ctypes.c_ubyte)]


def _apis():
    u, g, k = ctypes.WinDLL("user32"), ctypes.WinDLL("gdi32"), ctypes.WinDLL("kernel32")
    I, U, D = ctypes.c_int, wintypes.UINT, wintypes.DWORD
    for f, res, args in (
        (k.GetModuleHandleW, P, [wintypes.LPCWSTR]), (u.RegisterClassW, wintypes.ATOM, [P]),
        (u.CreateWindowExW, P, [D, wintypes.LPCWSTR, wintypes.LPCWSTR, D, I, I, I, I, P, P, P, P]), (u.DestroyWindow, I, [P]),
        (u.LoadCursorW, P, [P, P]), (u.GetCursorPos, I, [P]), (u.SetCapture, P, [P]), (u.ReleaseCapture, I, []), (u.DefWindowProcW, ctypes.c_ssize_t, [P, U, ctypes.c_size_t, ctypes.c_ssize_t]), (u.ShowWindow, I, [P, I]),
        (u.SetWindowPos, I, [P, P, I, I, I, I, U]), (u.RegisterRawInputDevices, I, [P, U, U]), (u.GetRawInputData, U, [P, U, P, P, U]),
        (u.UpdateLayeredWindow, I, [P, P, P, P, P, P, D, P, D]), (u.GetDC, P, [P]), (u.ReleaseDC, I, [P, P]), (u.GetAsyncKeyState, ctypes.c_short, [I]),
        (g.CreateCompatibleDC, P, [P]), (g.CreateDIBSection, P, [P, P, U, P, P, D]), (g.SelectObject, P, [P, P]), (g.DeleteObject, I, [P]), (g.DeleteDC, I, [P]),
    ):
        f.restype, f.argtypes = res, args
    return u, g, k


def away(u) -> bool:
    """Hat der Spieler eine Taste gedrückt, die im Spiel Fenster schließt oder ihn laufen lässt?"""
    ctrl = u.GetAsyncKeyState(0x11) < 0 or u.GetAsyncKeyState(0x12) < 0   # Strg+D usw. sind Tasten anderer Programme
    return not ctrl and any(u.GetAsyncKeyState(v) < 0 for v in AWAY_KEYS)


class Layer:
    """Durchsichtiges Fenster, das nie den Fokus bekommt und jeden Klick durchlässt."""
    CLASS = TITLE = ""
    STYLE = 0x80000 | 0x20 | 0x8 | 0x80 | 0x08000000   # LAYERED | TRANSPARENT (Klicks gehen durch) | TOPMOST | TOOLWINDOW (nicht in der Taskleiste) | NOACTIVATE
    CURSOR = 0

    def __init__(self):
        self.lock = threading.Lock()
        self.hwnd = None
        self.shown = False

    def open(self):
        if self.hwnd:
            return
        self.u, self.g, k = _apis()
        inst = k.GetModuleHandleW(None)
        self.cname = f"{self.CLASS}{id(self)}"   # eigener Name pro Fenster: die Klasse legt fest, wer die Klicks bekommt
        self.proc = WNDPROC(self._message)   # festhalten, sonst räumt Python die Funktion weg
        self.cls = WNDCLASS(0, self.proc, 0, 0, inst, None, self.u.LoadCursorW(None, P(self.CURSOR)) if self.CURSOR else None, None, None, self.cname)
        self.u.RegisterClassW(ctypes.byref(self.cls))
        self.hwnd = self.u.CreateWindowExW(self.STYLE, self.cname, self.TITLE, 0x80000000, 0, 0, 1, 1, None, None, inst, None)
        if not self.hwnd:
            raise OSError("no overlay window")

    def close(self):
        self.hide()
        if self.hwnd:
            self.u.DestroyWindow(self.hwnd)
            self.u.UnregisterClassW(self.cname, None)
            self.hwnd = None

    def hide(self):
        if self.shown:
            self.u.ShowWindow(self.hwnd, 0)
            self.shown = False

    def _message(self, hwnd, msg, wp, lp):
        return self.u.DefWindowProcW(hwnd, msg, wp, lp)

    def _draw(self, x, y, w, h, data):
        """Bild (vormultipliziertes BGRA) an dieser Stelle des Bildschirms zeigen."""
        u, g = self.u, self.g
        head = (ctypes.c_uint32 * 10)(40, w, (-h) & 0xFFFFFFFF, 1 | 32 << 16, 0, 0, 0, 0, 0, 0)
        bits, screen = P(), u.GetDC(None)
        mem = bmp = None
        try:
            mem = g.CreateCompatibleDC(screen)
            bmp = g.CreateDIBSection(screen, ctypes.byref(head), 0, ctypes.byref(bits), None, 0)
            if not mem or not bmp:
                return
            ctypes.memmove(bits, data, len(data))
            old = g.SelectObject(mem, bmp)
            at, size, zero = wintypes.POINT(x, y), wintypes.SIZE(w, h), wintypes.POINT(0, 0)
            ok = u.UpdateLayeredWindow(self.hwnd, screen, ctypes.byref(at), ctypes.byref(size), mem, ctypes.byref(zero), 0, ctypes.byref(BLEND(0, 0, 255, 1)), 2)
            g.SelectObject(mem, old)
            if ok:
                u.SetWindowPos(self.hwnd, P(-1), 0, 0, 0, 0, 0x1 | 0x2 | 0x10 | 0x40)   # nach ganz oben, zeigen, ohne Fokus
                self.shown = True
        finally:
            if bmp:
                g.DeleteObject(bmp)
            if mem:
                g.DeleteDC(mem)
            u.ReleaseDC(None, screen)


class Overlay(Layer):
    CLASS, TITLE = "PoE2CompanionOverlay", "PoE2 Companion prices"

    def __init__(self):
        super().__init__()
        self.nr = 0             # Bild, zu dem Preise gezeigt werden dürfen; 0 = keins (weggeklickt)
        self.new = None         # wartet auf den Fenster-Thread: (x, y, w, h, Pixel) oder "hide"
        self.spare = lambda: False   # Klicks, die nicht dem Spiel gelten (in die Preisliste)
        self.corner = (0, 0)    # linke obere Ecke des Spiels auf dem Bildschirm
        self.until = 0

    # ---------------------------------------------------------------- aus jedem Thread
    def put(self, nr: int, x: int, y: int, w: int, h: int, data: bytes) -> bool:
        """Bild (vormultipliziertes BGRA) für das Foto `nr`. w = 0: ausblenden. False = nicht mehr erwünscht."""
        if w and (not 0 < w <= 7680 or not 0 < h <= 4320 or len(data) != w * h * 4 or not (0 <= x < 7680 and 0 <= y < 4320)):
            raise ValueError("bad picture")
        with self.lock:
            if not nr or nr != self.nr:
                return False
            self.new = (x, y, w, h, data) if w else "hide"
        return True

    # ---------------------------------------------------------------- im Fenster-Thread
    def begin(self, nr: int, corner):
        """Taste gedrückt, Bild gemacht: ab jetzt dürfen Preise dazu kommen."""
        with self.lock:
            self.nr, self.new = nr, None
        self.corner, self.until = corner, time.time() + STAY
        self._mouse(True)

    def hide(self):
        """Weg damit, auch wenn noch gelesen wird: nach einem Klick kann im Spiel etwas anderes stehen."""
        with self.lock:
            on, self.nr, self.new = bool(self.nr), 0, None
        if on and self.hwnd:
            self._mouse(False)
        super().hide()

    def active(self) -> bool:
        return bool(self.nr)

    def tick(self, corner):
        """Mehrmals pro Sekunde, solange active(). corner: wo das Spiel gerade liegt, None = nicht vorn."""
        if corner != self.corner or time.time() > self.until or away(self.u):
            self.hide()
            return
        with self.lock:
            new, self.new = self.new, None
        if new == "hide":
            self.hide()
        elif new:
            x, y, w, h, data = new
            self._draw(self.corner[0] + x, self.corner[1] + y, w, h, data)

    def _mouse(self, on: bool):
        dev = RAWDEVICE(1, 2, 0x100 if on else 0x1, self.hwnd if on else None)   # INPUTSINK / REMOVE
        self.u.RegisterRawInputDevices(ctypes.byref(dev), 1, ctypes.sizeof(dev))

    def _message(self, hwnd, msg, wp, lp):
        if msg == WM_INPUT and self.nr:
            buf, size = ctypes.create_string_buffer(64), wintypes.UINT(64)
            got = self.u.GetRawInputData(P(lp), 0x10000003, buf, ctypes.byref(size), 24)
            if got != 0xFFFFFFFF and got >= 32 and int.from_bytes(buf.raw[28:30], "little") & MOUSE_DOWN and not self.spare():
                self.hide()
        return self.u.DefWindowProcW(hwnd, msg, wp, lp)


class Boxes(Layer):
    """Unsichtbares Fenster über den Kästchen des Guides. Windows gibt Klicks nur dort an ein solches Fenster, wo das Bild nicht ganz durchsichtig ist.
    Festhalten und ziehen verschiebt die Karte (überall, wo sie Klicks annimmt; dafür gibt es immer den Griff „grip“)."""
    CLASS, TITLE = "PoE2CompanionGuideBoxes", "PoE2 Companion guide boxes"
    STYLE = Layer.STYLE & ~0x20
    CURSOR = 32649   # Hand

    def __init__(self, on_click, card):
        super().__init__()
        self.on_click, self.card = on_click, card
        self.hits = []          # [(Name, x, y, b, h)] im Bild
        self.down = None        # gedrückt: (Name, x, y im Bild)
        self.moved = False

    def show(self, x, y, w, h, hits):
        self.hits = hits
        if not hits:
            self.hide()
            return
        self.open()
        data = bytearray(w * h * 4)
        for _, a, b, c, d in hits:
            for j in range(max(0, b), min(h, b + d)):
                i, n = (j * w + max(0, a)) * 4, min(w, a + c) - max(0, a)
                if n > 0:
                    data[i:i + n * 4] = b"\0\0\0\1" * n
        self._draw(x, y, w, h, bytes(data))

    def _message(self, hwnd, msg, wp, lp):
        if msg == 0x21:                      # WM_MOUSEACTIVATE: das Spiel bleibt vorn
            return 3
        if msg == 0x20A:                     # Mausrad: blättern (kommt auch ohne Fokus an, wenn der Zeiger darüber steht)
            if self.hits[-1:] and self.hits[-1][0] == "none":
                self.on_click("p-down" if wp >> 16 & 0x8000 else "p-up")
            return 0
        x, y = ctypes.c_short(lp & 0xFFFF).value, ctypes.c_short(lp >> 16 & 0xFFFF).value
        if msg in (0x201, 0x203):            # linke Taste gedrückt (auch Doppelklick); gezählt wird beim Loslassen
            self.down, self.moved = next(((name, x, y) for name, a, b, c, d in self.hits if a <= x < a + c and b <= y < b + d), None), False
            if self.down:
                self.u.SetCapture(hwnd)
            return 0
        if msg == 0x200 and self.down:       # Maus bewegt
            dx, dy = x - self.down[1], y - self.down[2]
            if wp & 1 and (self.moved or abs(dx) + abs(dy) > 6):
                self.moved = True
                self.card.move(dx, dy)
            return 0
        if msg == 0x202 and self.down:       # losgelassen
            name, moved, self.down = self.down[0], self.moved, None
            self.u.ReleaseCapture()
            if moved:
                self.on_click(self.card.place())
            elif name not in ("none", "grip"):
                self.on_click(name)
            return 0
        if msg == 0x215 and self.down:       # ein anderes Fenster hat die Maus übernommen
            self.down, moved = None, self.moved
            if moved:
                self.on_click(self.card.place())
            return 0
        return super()._message(hwnd, msg, wp, lp)


class Card(Layer):
    """Kampagnen-Guide: ein Bild an fester Stelle im Spielfenster, bis ein neues kommt."""
    CLASS, TITLE = "PoE2CompanionGuide", "PoE2 Companion guide"

    def __init__(self, on_click, tag=""):
        super().__init__()
        self.boxes = Boxes(on_click, self)
        self.tag = tag          # steht vor der Meldung „verschoben“
        self.card = None        # (Lage x, y, w, h, Pixel, Klickstellen, Lage in Pixeln statt Prozent?)
        self.new = False
        self.corner = None
        self.rect = None        # wo es gerade auf dem Bildschirm steht

    def move(self, dx: int, dy: int):
        """Beim Ziehen: um dx, dy verschieben, aber nicht aus dem Spielfenster hinaus."""
        if not self.corner or not self.rect:
            return
        (l, t, r, b), (cx, cy, cw, ch) = self.rect, self.corner
        x, y = max(cx, min(cx + cw - (r - l), l + dx)), max(cy, min(cy + ch - (b - t), t + dy))
        self.rect = (x, y, x + r - l, y + b - t)
        for h in (self.hwnd, self.boxes.hwnd):
            self.u.SetWindowPos(h, None, x, y, 0, 0, 0x15)   # nur Lage, Fokus bleibt

    def place(self) -> str:
        """Meldung an die Oberfläche: linke obere Ecke im Spielfenster und Größe der Karte."""
        l, t, r, b = self.rect
        return f"{self.tag}m-{l - self.corner[0]}-{t - self.corner[1]}-{r - l}-{b - t}"

    def under_mouse(self) -> bool:
        at = wintypes.POINT()
        return bool(self.shown and self.rect and self.u.GetCursorPos(ctypes.byref(at)) and self.rect[0] <= at.x < self.rect[2] and self.rect[1] <= at.y < self.rect[3])

    def put(self, x: int, y: int, w: int, h: int, data: bytes, hits=(), exact=False):
        """x, y: 0 = ganz links/oben, 100 = ganz rechts/unten; exact = Pixel im Spielfenster. w = 0: nichts zeigen."""
        if w and (not 0 < w <= 3840 or not 0 < h <= 4320 or len(data) != w * h * 4 or not (0 <= x <= (7680 if exact else 100) and 0 <= y <= (4320 if exact else 100))):
            raise ValueError("bad picture")
        with self.lock:
            self.card, self.new = (x, y, w, h, data, list(hits), exact) if w else None, True

    def hide(self):
        self.boxes.down = None
        self.boxes.hide()
        super().hide()

    def close(self):
        self.boxes.close()
        super().close()

    def tick(self, corner):
        """corner: Lage des Spielfensters (x, y, Breite, Höhe); None = gerade nicht zeigen."""
        if corner and self.boxes.down:       # wird gerade gezogen
            return
        with self.lock:
            card, new, self.new = self.card, self.new, False
        if not corner or not card:
            self.hide()
            self.new = self.new or new
        elif new or not self.shown or corner != self.corner:
            self.open()
            x, y, w, h, data, hits, exact = card
            self.corner = corner
            wide, high = max(0, corner[2] - w), max(0, corner[3] - h)
            x, y = corner[0] + int(min(x, wide) if exact else wide * x / 100), corner[1] + int(min(y, high) if exact else high * y / 100)
            self.rect = (x, y, x + w, y + h)
            self._draw(x, y, w, h, data)
            self.boxes.show(x, y, w, h, hits)
