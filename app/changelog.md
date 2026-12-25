# Patch notes

<!-- Neue Versionen trägt tools/release.py hier oben ein (## X.Y.Z – JJJJ-MM-TT, darunter Punkte mit „- “). -->

## 1.0.5 – 2026-12-25

- Campaign: new page with every permanent bonus of all six acts and where to get it, to tick off for each character. Used books are ticked off automatically from the game log
- Campaign guide: new overlay that shows in the game what to do in your area and which bonus waits there. F10 opens a large card with all acts to click on. Turn it on under Overlay
- Overlay: list of your stash tab, inventory or all saved tabs sorted by price, right next to the stash
- Overlay: drag the guide and the price list to where you want them, right in the game
- Stash value: click an item to see its price history
- Builds: the Game log tab shows the campaign bonuses of your character
- Builds: names of poe.ninja builds follow the character's ascendancy and level
- Stash value and overlay: reading a tab is about twice as fast
- Overlay: the default key for prices is now F2 instead of F9 (only for new users)
- Fixed: from the second key press on, showing prices could take 10 to 15 seconds

## 1.0.4 – 2026-12-23

- Stash value: new page that reads a stash tab with one key press in the game (F7) and shows what everything in it is worth
- Stash value: tabs stay saved with their sub-tabs, so you can look at them without the game, and with an account also on your phone
- Stash value: "All tabs" lists everything you own and lets you search for an item
- Overlay: new page to show prices right in the game with a key press (F9) for Remnants, stash, inventory and Ritual, with settings and a preview (test version)
- Stash search: new page that builds search texts for the in-game search field, for waystones, tablets, relics and gear
- Crafting: new simple view - paste your item, pick the mods you want and get the steps with chance and cost. The old tools are under "Advanced"
- Game patches: new page with the Path of Exile 2 patch notes, with search, topics and release dates
- Overview: start all your programs for the game with one click
- Atlas tree: the masters are now next to the tree, with their points arranged as in the game
- Sidebar: drag categories to reorder them
- Prices: refreshed every 10 minutes instead of 15
- Fixed: the crafting planner calculated Greater and Perfect Chaos Orbs on jewels incorrectly
- Fixed: the window could open outside the screen after it was minimised

## 1.0.3 – 2026-12-19

- Builds: "Open character" now opens the poe.ninja profile page instead of sometimes ending in "Not Found"
- Builds: after "Refresh character" on poe.ninja, the build updates by itself as soon as you come back to the Companion
- Fixed: refreshing a build from poe.ninja could still load the old state for a few minutes

## 1.0.2 – 2026-12-18

- Guides: Mobalytics guides with several variants (e.g. lvl 65, lvl 75, lvl 90) become one guide - switch between the variants at the top of the guide and in the Guide tab of your build
- Import: drop the ZIP from Mobalytics, the unzipped folder or several .build files at once - also into the New guide window
- Guides: delete a single variant or the whole guide

## 1.0.1 – 2026-12-17

- Guides: "Builds" is now "Builds & Guides", with a switch between your own builds and guides you follow
- Guides: link a guide to your build and see what is still missing: passives, gems, supports and gear, with item values compared in colour
- Guides: load a new version of a guide without losing your own name, notes and tags
- Builds: view only until you press "Edit character", so nothing changes by accident
- Builds: weapon set passives in red and green, with their own point limits
- Builds: character stats from Path of Building and poe.ninja (damage, defences, resistances)
- Builds: item view with base values, requirements, mod tiers and possible rolls
- Builds: runes are shown on the items and can be socketed yourself
- Builds: trade button on items, opens the trade site with a ready-made search
- Builds: league filter, and drag to reorder the list
- Import: poe.ninja links in other languages now work, Mobalytics files bring item pictures and mods, characters without an ascendancy are imported correctly
- Prices: price history for every item with chart, volume and table
- Prices: look up past leagues and compare how an item developed on the same league day
- Prices: favourites, and item descriptions when you hover over the picture or name
- Crafting: liquid emotions for jewels, Genesis Tree mods for rings and belts, bloodvial prices
- Crafting: the planner now handles desecrated and essence mods correctly
- Game log: play time, deaths and acts of your characters also show up on your other devices
- Phone: back gesture, landscape mode, offline start, full screen trees and bigger buttons
- Phone: tapping a passive shows its info first instead of allocating it right away
- Phone: reorder tasks by dragging, swipe through images
- Overview: default links for trade, poe.ninja, PoE2DB, poe2.re and FilterBlade, drag tiles to reorder
- Settings: new layout with sections, and the current league is picked automatically
- Account: sign in or create an account with the new button at the top right
- Feedback: new page to report bugs and ideas, also without an account
- Saving: changes are kept when you are offline or saving fails, and the app asks before discarding what you typed
- App: no longer stops after standby, and can be restarted from the app if it does
- Fixed: undo could also remove later changes
- Fixed: account sync could lose a change made at the same moment
- Fixed: crafting could crash when switching items, and some simulations never ended
- Fixed: traps are now listed under two-handed weapons in crafting, with better estimated chances
- Fixed: many layout problems on small and very large screens

## 1.0.0 – 2026-12-13

- First release
- Links and notes collection with categories, tags (filter bar), favourites, images and tasks; atlas plans can be attached to entries
- Account & sync: sign in once and your entries, builds and atlas plans are the same on all your devices; the PC app keeps working offline
- Phone version (kinnay101.github.io/poe2_companion): scan the QR code in Settings, sign in, add it to your home screen
- Game log: zones, level-ups, deaths, whispers and trade requests (read-only, nothing is sent to the game); per character play time, deaths and time per campaign act; party members are recognised and left out
- Currency prices from poe.ninja with item pictures, sorting (value, name, 7-day change, volume), search across all categories and an option to hide rarely traded items
- Skill tree and atlas tree pages to explore freely (pick version, class and ascendancy, click nodes); atlas areas with points used / maximum, atlas masters; share plans as codes
- Builds keep the skill tree and atlas tree of their league (e.g. 0.5 next to 1.0) and can be switched to the newest one with one click
- Builds: import from Path of Building codes, pobb.in or a poe.ninja character or profile link (live state, refreshes automatically), open the character in Path of Building to compare items, in-game Build Planner files, gear with runes, gems as cards like Mobalytics with tooltips (up to 5 supports per skill), overview with gear, gems and notes on one page, passive tree, atlas tree and game log tabs, card menu (duplicate, share, move, delete with confirmation)
- Crafting: calculator, planner and simulator with essences, omens, runes, catalysts, fracturing, desecrated and corrupted mods (incl. Orb of Sacrifice, Altered Collarbone, Putrefaction); updated for 1.0: tower shields, targes and crest shields, bloodvials with bloodmark mods
- Patch notes with version menu, in-app updates, the window remembers its size and full screen; opening the app again brings the open window to the front
