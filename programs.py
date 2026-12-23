"""Programme starten, die man neben PoE2 braucht (Exiled Exchange 2, Mobalytics, Maus-Software …) – nur Windows.

- Auswahl aus den Verknüpfungen in Startmenü und Desktop (scan()), dazu eigene Pfade zu .exe/.lnk/.url auf diesem PC.
- Gestartet werden nur Einträge aus der gespeicherten Liste, so wie ein Doppelklick auf die Verknüpfung (os.startfile).
- Die Liste liegt in data/programs-<Rechner>.json und bewusst NICHT in companion.json: die geht übers Konto auf andere Geräte,
  und von dort soll niemand bestimmen können, welche Programme hier starten.
- Startet nur Programme. Nichts davon schickt Eingaben ans Spiel oder liest daraus (GGG-Regeln).
"""

import ctypes
import json
import os
import re
import socket
import subprocess
import threading
import time
from pathlib import Path

HOST = re.sub(r"[^A-Za-z0-9_-]", "_", socket.gethostname())
SUFFIXES = (".exe", ".lnk", ".url")
MAX = 30
ICON_NAME = re.compile(r"^[0-9a-f]{16}$")
# Einträge im Startmenü, die keine Programme zum Mitstarten sind
SKIP = re.compile(r"^PoE2 Companion$|uninst|deinstall|readme|license|lizenz|release notes|\bhelp\b|\bhilfe\b|handbuch|manual|website|homepage", re.I)
SKIP_TARGET = re.compile(r"\.(txt|chm|html?|pdf|rtf|md|msc|cpl|ini|bat|cmd|ps1)$|\\(unins[^\\]*|uninstall[^\\]*|msiexec)\.exe$", re.I)
# Spiele-Verknüpfungen (.url) zeigen auf den Launcher; normale Webseiten gehören in die Einträge
GAME_URL = re.compile(r"^(steam|com\.epicgames\.launcher|uplay|battlenet)://", re.I)

# Liest alle Verknüpfungen und legt ihre Symbole als PNG ab. Ordner kommen über Umgebungsvariablen, nichts wird in den Text eingesetzt.
SCAN = r"""
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Drawing
$icons = $env:POE2C_ICONS
$sh = New-Object -ComObject WScript.Shell
$md5 = [Security.Cryptography.MD5]::Create()
function Get-Id($p) { -join ($md5.ComputeHash([Text.Encoding]::UTF8.GetBytes($p.ToLowerInvariant()))[0..7] | ForEach-Object { $_.ToString('x2') }) }
$files = @()
if ($env:POE2C_FILE) { $files = @(Get-Item -LiteralPath $env:POE2C_FILE) }
else {
  foreach ($d in 'Programs','CommonPrograms','Desktop','CommonDesktopDirectory') {
    $dir = [Environment]::GetFolderPath($d)
    if ($dir) { $files += @(Get-ChildItem -LiteralPath $dir -Recurse -File | Where-Object { '.lnk','.url' -contains $_.Extension }) }
  }
}
$out = foreach ($f in $files) {
  $target = $f.FullName; $cmd = ''; $ico = ''
  if ($f.Extension -eq '.lnk') {
    $l = $sh.CreateShortcut($f.FullName); $target = $l.TargetPath; $cmd = $l.Arguments
    $ico = ($l.IconLocation -replace ',-?\d+$', '')
  } elseif ($f.Extension -eq '.url') {
    $t = Get-Content -LiteralPath $f.FullName
    $target = ($t | Where-Object { $_ -like 'URL=*' } | Select-Object -First 1) -replace '^URL=', ''
    $ico = ($t | Where-Object { $_ -like 'IconFile=*' } | Select-Object -First 1) -replace '^IconFile=', ''
  }
  $id = Get-Id $f.FullName
  $png = Join-Path $icons "$id.png"
  if (-not (Test-Path -LiteralPath $png)) {
    foreach ($src in $ico, $target) {
      if (-not $src) { continue }
      $src = [Environment]::ExpandEnvironmentVariables($src)
      if (-not (Test-Path -LiteralPath $src -PathType Leaf)) { continue }
      try {
        if ($src -like '*.ico') { $i = New-Object Drawing.Icon($src, 48, 48) } else { $i = [Drawing.Icon]::ExtractAssociatedIcon($src) }
        $b = $i.ToBitmap(); $b.Save($png, [Drawing.Imaging.ImageFormat]::Png); $b.Dispose(); $i.Dispose(); break
      } catch {}
    }
  }
  [pscustomobject]@{ id = $id; name = $f.BaseName; path = $f.FullName; target = "$target"; args = "$cmd"; folder = $f.Directory.Name; icon = (Test-Path -LiteralPath $png) }
}
ConvertTo-Json -Compress -InputObject @($out)
"""


class Programs:
    def __init__(self, data_dir: Path, icon_dir: Path):
        self.file = data_dir / f"programs-{HOST}.json"
        self.icons = icon_dir
        self.supported = os.name == "nt"
        self.lock = threading.Lock()
        self._scan, self._scanned = [], 0.0

    # ---------------------------------------------------------- Liste
    def load(self) -> list:
        try:
            items = json.loads(self.file.read_text(encoding="utf-8"))
            return [p for p in items if isinstance(p, dict) and p.get("id") and p.get("path")][:MAX]
        except (OSError, ValueError, TypeError):
            return []

    def status(self) -> dict:
        """Gewählte Programme mit „läuft schon“ (None = nicht erkennbar, z. B. Start über einen Launcher)."""
        if not self.supported:
            return {"supported": False, "list": []}
        names, paths = running()
        return {"supported": True, "list": [
            {"id": p["id"], "name": p["name"], "icon": self.icon_file(p["id"]) is not None,
             "missing": not os.path.exists(p["path"]), "running": is_running(p, names, paths)} for p in self.load()]}

    def save(self, wanted: list) -> dict:
        """wanted = [{id}] aus scan() oder der bisherigen Liste, bzw. [{path}] für eine eigene Datei; Reihenfolge = Startreihenfolge."""
        if not isinstance(wanted, list) or len(wanted) > MAX:
            raise ValueError(f"At most {MAX} programs")
        with self.lock:
            known = {p["id"]: p for p in self._scan}
            known.update({p["id"]: p for p in self.load()})
            out = []
            for w in wanted:
                p = self.own_file(w["path"]) if w.get("path") else known.get(w.get("id"))
                if not p:
                    raise ValueError("Unknown program")
                if all(p["id"] != o["id"] for o in out):
                    out.append({k: p.get(k, "") for k in ("id", "name", "path", "target", "args")})
            self.file.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.file.with_suffix(".tmp")
            tmp.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
            os.replace(tmp, self.file)
        return self.status()

    # ---------------------------------------------------------- Suchen
    def scan(self) -> list:
        """Verknüpfungen aus Startmenü und Desktop (1 Min. gemerkt)."""
        if not self.supported:
            return []
        with self.lock:
            if not self._scan or time.time() - self._scanned > 60:
                seen, out = set(), []
                for p in self._powershell(""):
                    key = (p["target"] or p["path"]).lower(), p["args"].strip().lower()
                    if key in seen or not self._useful(p):
                        continue
                    seen.add(key)
                    out.append(p)
                self._scan, self._scanned = sorted(out, key=lambda p: p["name"].lower()), time.time()
            return [{k: p[k] for k in ("id", "name", "folder", "icon")} for p in self._scan]

    def _useful(self, p: dict) -> bool:
        if SKIP.search(p["name"]) or SKIP_TARGET.search(p["target"]):
            return False
        if p["path"].lower().endswith(".url"):
            return bool(GAME_URL.match(p["target"]))
        return True

    def own_file(self, path: str) -> dict:
        path = str(path).strip().strip('"')
        if len(path) > 500 or not re.match(r"^[A-Za-z]:\\", path) or not path.lower().endswith(SUFFIXES):
            raise ValueError("Please enter the full path to an .exe, .lnk or .url file")
        if not os.path.isfile(path):
            raise ValueError("File not found")
        found = self._powershell(path)
        if not found:
            raise ValueError("File could not be read")
        return found[0]

    def _powershell(self, file: str) -> list:
        self.icons.mkdir(parents=True, exist_ok=True)
        env = {**os.environ, "POE2C_ICONS": str(self.icons), "POE2C_FILE": file}
        exe = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), r"System32\WindowsPowerShell\v1.0\powershell.exe")
        res = subprocess.run([exe, "-NoProfile", "-NonInteractive", "-Command", SCAN], env=env, stdin=subprocess.DEVNULL,
                             capture_output=True, timeout=60, creationflags=subprocess.CREATE_NO_WINDOW)
        data = json.loads(res.stdout.decode("utf-8-sig", errors="replace") or "[]")
        return [p for p in data if p.get("path")]

    def icon_file(self, pid: str):
        f = self.icons / f"{pid}.png"
        return f if ICON_NAME.match(pid) and f.is_file() else None

    # ---------------------------------------------------------- Starten
    def start(self, pid: str = "") -> dict:
        """Ein Programm (pid) oder alle aus der Liste. Bei „alle“ werden laufende ausgelassen; einzeln wird immer gestartet (holt es meist nach vorn)."""
        if not self.supported:
            raise ValueError("Only on Windows")
        items = [p for p in self.load() if not pid or p["id"] == pid]
        if not items:
            raise ValueError("Unknown program")
        names, paths = running()
        out = {"started": [], "running": [], "failed": []}
        for p in items:
            if not pid and is_running(p, names, paths):
                out["running"].append(p["name"])
                continue
            try:
                os.startfile(p["path"])
                out["started"].append(p["name"])
            except OSError:   # Verknüpfung weg oder Abfrage „Als Administrator“ abgelehnt
                out["failed"].append(p["name"])
        return out


def program_exe(p: dict) -> str:
    """Programm, an dem man „läuft schon“ erkennt, sonst ''. Updater-Starter (Discord u. a.): Update.exe --processStart Name.exe."""
    m = re.search(r'--processStart[ =]"?([^" ]+\.exe)', p.get("args", ""), re.I)
    if m:
        return m.group(1)
    target = os.path.expandvars(p.get("target", ""))
    # Starter für viele Apps (Overwolf, Chrome-Apps, Skripte): das laufende Programm sagt nichts über diese eine App
    if not target.lower().endswith(".exe") or re.search(r"\\(OverwolfLauncher|chrome_proxy|msedge_proxy|chrome|msedge|pythonw?|javaw?|cmd|explorer|rundll32)\.exe$", target, re.I):
        return ""
    return target


def is_running(p: dict, names: set, paths: set):
    exe = program_exe(p).lower()
    if not exe:
        return None
    if "\\" not in exe:
        return exe in names
    # Pfad ist bei manchen Programmen nicht lesbar (mit Admin-Rechten gestartet) → dann steht nur „?name“ in paths
    return exe in paths or "?" + exe.rsplit("\\", 1)[-1] in paths


def running() -> tuple:
    """(Programmnamen, volle Pfade) aller laufenden Programme, klein geschrieben."""
    from ctypes import wintypes

    class Entry(ctypes.Structure):
        _fields_ = [("dwSize", wintypes.DWORD), ("cntUsage", wintypes.DWORD), ("pid", wintypes.DWORD), ("heap", ctypes.c_size_t),
                    ("module", wintypes.DWORD), ("threads", wintypes.DWORD), ("parent", wintypes.DWORD), ("prio", wintypes.LONG),
                    ("flags", wintypes.DWORD), ("exe", wintypes.WCHAR * 260)]

    k = ctypes.WinDLL("kernel32", use_last_error=True)
    k.CreateToolhelp32Snapshot.restype = k.OpenProcess.restype = wintypes.HANDLE
    k.CreateToolhelp32Snapshot.argtypes = [wintypes.DWORD, wintypes.DWORD]
    k.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    k.Process32FirstW.argtypes = k.Process32NextW.argtypes = [wintypes.HANDLE, ctypes.POINTER(Entry)]
    k.QueryFullProcessImageNameW.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)]
    k.CloseHandle.argtypes = [wintypes.HANDLE]
    names, paths = set(), set()
    snap = k.CreateToolhelp32Snapshot(2, 0)
    if not snap or snap == wintypes.HANDLE(-1).value:
        return names, paths
    e = Entry()
    e.dwSize = ctypes.sizeof(Entry)
    ok = k.Process32FirstW(snap, ctypes.byref(e))
    while ok:
        name, path = e.exe.lower(), ""
        names.add(name)
        h = k.OpenProcess(0x1000, False, e.pid)   # PROCESS_QUERY_LIMITED_INFORMATION
        if h:
            buf, size = ctypes.create_unicode_buffer(1024), wintypes.DWORD(1024)
            if k.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(size)):
                path = buf.value.lower()
            k.CloseHandle(h)
        paths.add(path or "?" + name)
        ok = k.Process32NextW(snap, ctypes.byref(e))
    k.CloseHandle(snap)
    return names, paths
