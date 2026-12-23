"""Text in einem kleinen Bild lesen mit der Texterkennung, die in Windows steckt (Windows.Media.Ocr), ohne pip.

Gebraucht für die Remnant-Belohnungen (app/stashscan/remnants.js). Das Bild bleibt im Arbeitsspeicher, nichts geht ins Netz.
Aufgerufen werden die COM-Schnittstellen direkt über ctypes; die Zahlen sind ihre Plätze in der jeweiligen Tabelle.
"""

import ctypes
import queue
import threading
import time
import uuid

P = ctypes.c_void_p
IID = {k: ctypes.create_string_buffer(uuid.UUID(v).bytes_le, 16) for k, v in {
    "engines": "5bffa85a-3384-3540-9940-699120d428a8", "languages": "9b0252ac-0c27-44f8-b792-9793fb66c63e",
    "bitmaps": "df0385db-672f-4a9d-806e-c2442f343e86", "buffers": "71af914d-c10f-484b-bc50-14bc623b3a27",
    "bytes": "905a0fef-bc53-11df-8c49-001e4fc686da", "async": "00000036-0000-0000-c000-000000000046"}.items()}
GRAY8 = 62


def _call(obj, slot, *args):
    """Methode Nr. `slot` aufrufen; args = (Typ, Wert) …"""
    table = ctypes.cast(obj, ctypes.POINTER(ctypes.POINTER(P)))[0]
    hr = ctypes.WINFUNCTYPE(ctypes.c_long, P, *[t for t, _ in args])(table[slot])(obj, *[v for _, v in args])
    if hr < 0:
        raise OSError(f"text reader: {hr & 0xFFFFFFFF:08x}")


def _get(obj, slot, *args):
    out = P()
    _call(obj, slot, *args, (P, ctypes.byref(out)))
    return out


def _free(*objs):
    for o in objs:
        if o:
            table = ctypes.cast(o, ctypes.POINTER(ctypes.POINTER(P)))[0]
            ctypes.WINFUNCTYPE(ctypes.c_ulong, P)(table[2])(o)


class Reader:
    """Ein eigener Thread, weil die Schnittstellen dort angemeldet sein müssen; wird beim ersten Lesen gestartet."""

    def __init__(self):
        self.jobs = queue.Queue()
        self.lock = threading.Lock()
        self.thread = None

    def read(self, w: int, h: int, gray: bytes) -> str:
        """Graustufen-Bild (ein Byte pro Punkt) → Text, Zeilen mit \\n. LookupError = Windows fehlt die englische Texterkennung."""
        if not (40 <= w <= 2600 and 40 <= h <= 2600) or len(gray) != w * h:
            raise ValueError("bad picture")
        with self.lock:
            if not (self.thread and self.thread.is_alive()):
                self.thread = threading.Thread(target=self._loop, daemon=True)
                self.thread.start()
        back = queue.Queue()
        self.jobs.put((w, h, gray, back))
        got = back.get(timeout=15)
        if isinstance(got, Exception):
            raise got
        return got

    # ---------------------------------------------------------------- im eigenen Thread
    def _loop(self):
        engine = error = None
        try:
            self.rt = ctypes.WinDLL("combase")
            self.rt.RoInitialize(1)
            self.rt.WindowsGetStringRawBuffer.restype = ctypes.c_wchar_p
            self.rt.WindowsGetStringRawBuffer.argtypes = [P, P]
            self.rt.WindowsDeleteString.argtypes = [P]
            self.bitmaps, self.buffers = self._factory("Windows.Graphics.Imaging.SoftwareBitmap", "bitmaps"), self._factory("Windows.Storage.Streams.Buffer", "buffers")
            engines, languages = self._factory("Windows.Media.Ocr.OcrEngine", "engines"), self._factory("Windows.Globalization.Language", "languages")
            for tag in ("en-US", "en-GB", "en"):
                s = self._string(tag)
                language = _get(languages, 6, (P, s))
                self.rt.WindowsDeleteString(s)
                engine = _get(engines, 9, (P, language))   # leer, wenn diese Sprache nicht installiert ist
                _free(language)
                if engine:
                    break
            if not engine:
                error = LookupError("no English text reader")
        except (OSError, AttributeError) as e:
            error = e
        while True:
            w, h, gray, back = self.jobs.get()
            try:
                back.put(error or self._read(engine, w, h, gray))
            except Exception as e:
                back.put(e)
            if error:
                return   # beim nächsten Mal neu versuchen: vielleicht wurde die Sprache inzwischen installiert

    def _string(self, text):
        s = P()
        self.rt.WindowsCreateString(ctypes.c_wchar_p(text), len(text), ctypes.byref(s))
        return s

    def _factory(self, name, iid):
        s, out = self._string(name), P()
        hr = self.rt.RoGetActivationFactory(s, IID[iid], ctypes.byref(out))
        self.rt.WindowsDeleteString(s)
        if hr < 0:
            raise OSError(f"{name}: {hr & 0xFFFFFFFF:08x}")
        return out

    def _read(self, engine, w, h, gray):
        buf = raw = bitmap = job = info = result = lines = None
        try:
            buf = _get(self.buffers, 6, (ctypes.c_uint32, len(gray)))
            _call(buf, 8, (ctypes.c_uint32, len(gray)))
            raw = _get(buf, 0, (P, ctypes.cast(IID["bytes"], P)))
            ctypes.memmove(_get(raw, 3), gray, len(gray))
            bitmap = _get(self.bitmaps, 9, (P, buf), (ctypes.c_int, GRAY8), (ctypes.c_int, w), (ctypes.c_int, h))
            job = _get(engine, 6, (P, bitmap))
            info = _get(job, 0, (P, ctypes.cast(IID["async"], P)))
            state, until = ctypes.c_int(0), time.time() + 10
            while True:
                _call(info, 7, (P, ctypes.byref(state)))
                if state.value or time.time() > until:
                    break
                time.sleep(0.002)
            if state.value != 1:
                raise OSError("text reader stopped")
            result = _get(job, 8)
            lines, n = _get(result, 6), ctypes.c_uint32()
            _call(lines, 7, (P, ctypes.byref(n)))
            out = []
            for i in range(n.value):
                line = _get(lines, 6, (ctypes.c_uint32, i))
                s = _get(line, 7)
                out.append(self.rt.WindowsGetStringRawBuffer(s, None) or "")
                self.rt.WindowsDeleteString(s)
                _free(line)
            return "\n".join(out)
        finally:
            _free(lines, result, info, job, bitmap, raw, buf)
