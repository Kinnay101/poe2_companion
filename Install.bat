@echo off
setlocal
cd /d "%~dp0"
title PoE2 Companion - Install

rem Python 3.10+ suchen: erst den Python-Launcher (py), dann python im PATH
set "PY="
py -3 -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1 && set "PY=py -3"
if not defined PY python -c "import sys; sys.exit(sys.version_info < (3, 10))" >nul 2>&1 && set "PY=python"
if not defined PY (
  echo.
  echo  Python 3.10 or newer was not found.
  echo  Please install it from https://www.python.org/downloads/
  echo  ^(tick "Add python.exe to PATH" in the installer^), then run Install.bat again.
  echo.
  start "" "https://www.python.org/downloads/"
  pause
  exit /b 1
)

%PY% tools\install_shortcut.py
if errorlevel 1 (
  echo.
  echo  Creating the shortcut failed.
  pause
  exit /b 1
)

echo.
echo  Done! Start "PoE2 Companion" from your desktop or the Start menu.
echo  Starting it now ...
if "%PY%"=="py -3" (start "" pyw -3 server.py) else (start "" pythonw server.py)
timeout /t 3 >nul
