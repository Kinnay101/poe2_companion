"""Preisschilder über dem Spiel (nur Windows, nur Python-Standardbibliothek).

Ein durchsichtiges Fenster über PoE2, durch das jeder Klick hindurchgeht. Es zeigt nur ein fertiges Bild, das die Oberfläche
(app/overlay.js) nach einem Tastendruck schickt. Regeln:
- es kommt nur nach einem Tastendruck (stashshot.py) und liest selbst nichts vom Bildschirm
- ans Spiel geht nichts; das Fenster bekommt nie den Fokus
- es verschwindet beim nächsten Klick, Mausrad oder Esc, wenn das Spiel nicht mehr vorn ist und spätestens nach STAY Sekunden.
  Dafür wird nur gefragt, OB geklickt wurde, und nur solange die Preise zu sehen sind.
Alles außer put() läuft in dem Thread, der auch die Taste anmeldet (ein Fenster gehört immer seinem Thread).
"""

import ctypes
import threading
import time
from ctypes import wintypes

STAY = 60
CLASS, TITLE = "PoE2CompanionOverlay", "PoE2 Companion prices"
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
        (u.DefWindowProcW, ctypes.c_ssize_t, [P, U, ctypes.c_size_t, ctypes.c_ssize_t]), (u.ShowWindow, I, [P, I]),
        (u.SetWindowPos, I, [P, P, I, I, I, I, U]), (u.RegisterRawInputDevices, I, [P, U, U]), (u.GetRawInputData, U, [P, U, P, P, U]),
        (u.UpdateLayeredWindow, I, [P, P, P, P, P, P, D, P, D]), (u.GetDC, P, [P]), (u.ReleaseDC, I, [P, P]), (u.GetAsyncKeyState, ctypes.c_short, [I]),
        (g.CreateCompatibleDC, P, [P]), (g.CreateDIBSection, P, [P, P, U, P, P, D]), (g.SelectObject, P, [P, P]), (g.DeleteObject, I, [P]), (g.DeleteDC, I, [P]),
    ):
        f.restype, f.argtypes = res, args
    return u, g, k


class Overlay:
    def __init__(self):
        self.lock = threading.Lock()
        self.nr = 0             # Bild, zu dem Preise gezeigt werden dürfen; 0 = keins (weggeklickt)
        self.new = None         # wartet auf den Fenster-Thread: (x, y, w, h, Pixel) oder "hide"
        self.shown = False
        self.hwnd = None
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
    def open(self):
        if self.hwnd:
            return
        self.u, self.g, k = _apis()
        inst = k.GetModuleHandleW(None)
        self.proc = WNDPROC(self._message)   # festhalten, sonst räumt Python die Funktion weg
        self.cls = WNDCLASS(0, self.proc, 0, 0, inst, None, None, None, None, CLASS)
        self.u.RegisterClassW(ctypes.byref(self.cls))
        # LAYERED | TRANSPARENT (Klicks gehen durch) | TOPMOST | TOOLWINDOW (nicht in der Taskleiste) | NOACTIVATE
        self.hwnd = self.u.CreateWindowExW(0x80000 | 0x20 | 0x8 | 0x80 | 0x08000000, CLASS, TITLE, 0x80000000, 0, 0, 1, 1, None, None, inst, None)
        if not self.hwnd:
            raise OSError("no overlay window")

    def close(self):
        self.hide()
        if self.hwnd:
            self.u.DestroyWindow(self.hwnd)
            self.u.UnregisterClassW(CLASS, None)
            self.hwnd = None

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
        if self.shown:
            self.u.ShowWindow(self.hwnd, 0)
            self.shown = False

    def active(self) -> bool:
        return bool(self.nr)

    def tick(self, corner):
        """Mehrmals pro Sekunde, solange active(). corner: wo das Spiel gerade liegt, None = nicht vorn."""
        ctrl = self.u.GetAsyncKeyState(0x11) < 0 or self.u.GetAsyncKeyState(0x12) < 0   # Strg+D usw. sind Tasten anderer Programme
        if corner != self.corner or time.time() > self.until or (not ctrl and any(self.u.GetAsyncKeyState(v) < 0 for v in AWAY_KEYS)):
            self.hide()
            return
        with self.lock:
            new, self.new = self.new, None
        if new == "hide":
            self.hide()
        elif new:
            self._draw(*new)

    def _mouse(self, on: bool):
        dev = RAWDEVICE(1, 2, 0x100 if on else 0x1, self.hwnd if on else None)   # INPUTSINK / REMOVE
        self.u.RegisterRawInputDevices(ctypes.byref(dev), 1, ctypes.sizeof(dev))

    def _message(self, hwnd, msg, wp, lp):
        if msg == WM_INPUT and self.nr:
            buf, size = ctypes.create_string_buffer(64), wintypes.UINT(64)
            got = self.u.GetRawInputData(P(lp), 0x10000003, buf, ctypes.byref(size), 24)
            if got != 0xFFFFFFFF and got >= 32 and int.from_bytes(buf.raw[28:30], "little") & MOUSE_DOWN:
                self.hide()
        return self.u.DefWindowProcW(hwnd, msg, wp, lp)

    def _draw(self, x, y, w, h, data):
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
            at, size, zero = wintypes.POINT(self.corner[0] + x, self.corner[1] + y), wintypes.SIZE(w, h), wintypes.POINT(0, 0)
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
