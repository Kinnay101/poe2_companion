# PoE2 Companion

A small, private companion app for **Path of Exile 2** that runs on your own PC:
a link and notes collection, game log (whispers, trade requests, deaths), currency prices,
skill tree and atlas tree planner, build planner files for the in-game Build Planner and a crafting
calculator / planner / simulator.

> This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
> Path of Exile and all game content belong to Grinding Gear Games.

The app never sends anything to the game and never automates inputs. It only reads the game log
(`Client.txt`) and writes `.build` files to the official Build Planner folder.

## Install (Windows)

1. Install **Python 3.10 or newer** from [python.org](https://www.python.org/downloads/)
   and tick **"Add python.exe to PATH"** in the installer.
2. [Download the app as ZIP](https://github.com/Kinnay101/poe2_companion/archive/refs/heads/main.zip)
   and unzip it to a folder of your choice (e.g. `Documents\PoE2 Companion`).
3. Double-click **`Install.bat`**. It creates a "PoE2 Companion" shortcut on your desktop and in the
   Start menu and starts the app.

The app opens in its own window (Edge or Chrome app mode). The language can be changed in
**Settings** (English / Deutsch).

## Updates

The app checks GitHub for a new version once an hour. If there is one, a small window appears when
you open the app: **Update now** installs it and restarts the app, **✕** keeps the current version.
Later you can still update with the small download button next to the app name, or under
**Settings → Updates** (also "Check now"). Updates only replace the program files; your data stays
untouched. All changes are listed on the **Patch notes** page.

## Your data

Everything you enter is stored locally in the `data` folder next to the app (`data/companion.json`,
images in `data/images`, a daily backup in `data/backups`). Downloaded game data (skill tree, items,
prices) is cached in `cache` and can be deleted at any time.

Builds, atlas plans and crafting flows can be shared with friends as codes (`POE2C2:…`, `POE2A1:…`,
`POE2S1:…`) – just paste them into the app.

## What the app connects to

Only public data, without any personal information: poe.ninja (prices), poe2db.tw (crafting mods,
atlas details), RePoE (item data and images), GitHub (official skill tree export, app updates) and
YouTube (video titles for saved links).

## Uninstall

Delete the app folder and the "PoE2 Companion" shortcuts. Keep `data` if you want to keep your entries.
