"""Legt eine Verknüpfung „PoE2 Companion“ auf dem Desktop und im Startmenü an.

Einmal pro Rechner ausführen:
    python tools/install_shortcut.py
"""
import os
import struct
import subprocess
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ICON = ROOT / "app" / "icon.ico"


# ------------------------------------------------------------ Icon (.ico) --
def _png(size: int, full: bool = False) -> bytes:
    """Zeichnet das Companion-Icon (Raute auf dunklem Quadrat) als PNG. full = ohne runde Ecken (Android schneidet selbst zu)."""
    ss = 4  # Supersampling für weiche Kanten
    gold_a, gold_b = (0xF3, 0xD0, 0x8A), (0xB9, 0x83, 0x2C)
    bg = (0x15, 0x18, 0x1E)
    rows = []
    for py in range(size):
        row = bytearray([0])
        for px in range(size):
            acc = [0.0, 0.0, 0.0, 0.0]
            for sy in range(ss):
                for sx in range(ss):
                    x = (px + (sx + .5) / ss) / size * 64
                    y = (py + (sy + .5) / ss) / size * 64
                    # abgerundetes Quadrat (Radius 14)
                    cx, cy = min(max(x, 14), 50), min(max(y, 14), 50)
                    if not full and (x - cx) ** 2 + (y - cy) ** 2 > 14 ** 2:
                        continue
                    outer = abs(x - 32) / 19 + abs(y - 32) / 23
                    inner = abs(x - 32) / 9 + abs(y - 32) / 11
                    if inner <= 1 or 0.9 <= outer <= 1.1:
                        t = (x + y) / 128
                        col = [a + (b - a) * t for a, b in zip(gold_a, gold_b)]
                    else:
                        col = bg
                    acc[0] += col[0]; acc[1] += col[1]; acc[2] += col[2]; acc[3] += 255
            n = ss * ss
            row += bytes(int(v / n) for v in acc)
        rows.append(bytes(row))

    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(b"".join(rows), 9)) + chunk(b"IEND", b"")


def make_icon():
    sizes = [256, 48, 32, 16]
    images = [_png(s) for s in sizes]
    header = struct.pack("<HHH", 0, 1, len(sizes))
    offset = 6 + 16 * len(sizes)
    entries = b""
    for s, img in zip(sizes, images):
        entries += struct.pack("<BBBBHHII", s % 256, s % 256, 0, 0, 1, 32, len(img), offset)
        offset += len(img)
    ICON.write_bytes(header + entries + b"".join(images))


# ------------------------------------------------------------ Verknüpfung --
def create_shortcut(folder: str):
    pythonw = Path(sys.executable).with_name("pythonw.exe")
    if not pythonw.exists():
        pythonw = Path(sys.executable)
    lnk = Path(folder) / "PoE2 Companion.lnk"
    ps = (
        "$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:LNK);"
        "$s.TargetPath=$env:TARGET; $s.Arguments=$env:ARGS; $s.WorkingDirectory=$env:WD;"
        "$s.IconLocation=$env:ICON; $s.Description='PoE2 Companion'; $s.Save()"
    )
    env = dict(os.environ, LNK=str(lnk), TARGET=str(pythonw), ARGS=f'"{ROOT / "server.py"}"',
               WD=str(ROOT), ICON=str(ICON))
    subprocess.run(["powershell", "-NoProfile", "-Command", ps], env=env, check=True)
    print("Shortcut created:", lnk)


def folder(name: str) -> str:
    return subprocess.run(["powershell", "-NoProfile", "-Command", f"[Environment]::GetFolderPath('{name}')"],
                          capture_output=True, text=True, check=True).stdout.strip()


if __name__ == "__main__":
    if not ICON.exists():
        make_icon()
        print("Icon created:", ICON)
    targets = sys.argv[1:] or ["Desktop", "Programs"]
    for name in targets:
        create_shortcut(folder(name))
