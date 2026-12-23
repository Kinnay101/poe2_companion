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

## Account and phone

Optional: in **Settings → Account & sync** you can create an account. Your entries, builds and atlas
plans are then synced between your PCs and your phone. The PC app keeps working offline and keeps
its local file. Everyone has their own account; nobody else sees your data.

The phone version runs in the browser: scan the QR code in **Settings → Account & sync** (or open
[kinnay101.github.io/poe2_companion](https://kinnay101.github.io/poe2_companion/)), sign in and use
"Add to Home screen". It has everything except the live game log and
Build Planner files; the characters from your PC's game log (play time, deaths, acts) show up there too.

## Updates

The app checks GitHub for a new version once an hour. If there is one, a small window appears when
you open the app: **Update now** installs it and restarts the app, the **X** keeps the current version.
Later you can still update with the small download button next to the app name, or under
**Settings → Updates** (also "Check now"). Updates only replace the program files; your data stays
untouched. All changes are listed on the **Patch notes** page.

## Your data

Without an account, everything you enter is stored only locally in the `data` folder next to the app (`data/companion.json`,
images in `data/images`, a daily backup in `data/backups`). Downloaded game data (skill tree, items,
prices) is cached in `cache` and can be deleted at any time.

Builds, atlas plans and crafting flows can be shared with friends as codes (`POE2C2:…`, `POE2A1:…`,
`POE2S1:…`) – just paste them into the app.

## What the app connects to

Only public data, without any personal information: poe.ninja (prices), poe2db.tw (crafting mods,
atlas details, the game's patch notes), RePoE (item data and images), GitHub (official skill tree export, app updates) and
YouTube (video titles for saved links). With an account: Supabase (stores your synced data and
images, only for you). Feedback you send from the **Feedback** page also goes there: your text, the optional name,
app version, the page you came from and the window size.

The **Stash value** page has two keys, both off until you switch them on. One press takes one picture of the game window and reads it
on your PC. One key keeps the part with the stash tab, so you can look at your tabs later (with an account also in your account).
The other key only shows the prices in the game and keeps nothing (set up on the **Overlay** page). Nothing is sent to the game. The recognition comes from
[AffixSmith](https://github.com/ThirstyFishX/affixsmith) (MIT, see `app/stashscan/LICENSE.txt`).

## Uninstall

Delete the app folder and the "PoE2 Companion" shortcuts. Keep `data` if you want to keep your entries.
The app also registers a small `poe2-companion:` link for your Windows user (it lets the "Restart companion" button start
the app again). To remove it, delete the key `HKEY_CURRENT_USER\Software\Classes\poe2-companion`.
