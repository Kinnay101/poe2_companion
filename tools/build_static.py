"""Baut die Handy-/Web-Version (GitHub Pages): die App aus app/ plus fertige Spieldaten, die sonst der PC-Server liefert.

    python tools/build_static.py <ziel-ordner> [--no-craft]

- static/tree.json, tree-assets/ (Passivbaum + Bilder), static/items.json, static/atlas.json + atlas-art/ (alle Atlas-Bilder),
  static/craft/index.json + static/craft/<Seite>.json (Mod-Daten von poe2db), static/market_types.json, static/version.json.
- Item-Bilder lädt die Handy-Version direkt von RePoE (erlaubt Abrufe von fremden Seiten), Preise und PoB-Codes
  über die Supabase-Funktion „poe2-proxy“ (poe.ninja erlaubt das nicht).
Läuft in .github/workflows/pages.yml (täglich + bei jedem Push). Benutzt den normalen cache/-Ordner (Tages-Caches gelten).
"""
import json
import re
import shutil
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from atlastree import AtlasTree  # noqa: E402
from craftdb import PAGES, CraftDB  # noqa: E402
from itemdb import ItemDB  # noqa: E402
from skilltree import SkillTree  # noqa: E402
import market  # noqa: E402
import version  # noqa: E402


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    out = Path(sys.argv[1]).resolve()
    craft = "--no-craft" not in sys.argv
    if out.exists():
        shutil.rmtree(out)
    shutil.copytree(ROOT / "app", out, ignore=shutil.ignore_patterns("*.ico"))
    st = out / "static"
    (st / "craft").mkdir(parents=True)
    cache = ROOT / "cache"

    # Passivbaum + Bilder
    tree = SkillTree(cache / "tree")
    (st / "tree.json").write_bytes(tree.data())
    (out / "tree-assets").mkdir()
    for f in (cache / "tree").iterdir():
        if f.is_file() and tree.asset(f.name):
            shutil.copy2(f, out / "tree-assets" / f.name)
    print("Baum:", len(list((out / "tree-assets").iterdir())), "Bilder")

    # Items und Gems
    (st / "items.json").write_bytes(ItemDB(cache / "items").data())

    # Atlas + alle Bilder (von poe2db, deren Server erlaubt keine Abrufe von fremden Seiten → hier mitliefern)
    atlas = AtlasTree(cache / "atlas")
    raw = atlas.data()
    (st / "atlas.json").write_bytes(raw)
    paths = sorted(set(re.findall(r'"(Art/[A-Za-z0-9_/.-]+)"', raw.decode("utf-8"))))
    n = 0
    for p in paths:
        name = p if p.endswith(".webp") else p + ".webp"
        body = atlas.art(name)
        if body:
            f = out / "atlas-art" / name
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_bytes(body)
            n += 1
    print("Atlas:", n, "von", len(paths), "Bildern")

    # Crafting: alle Seiten (einmal am Tag von poe2db, sonst aus dem Cache)
    db = CraftDB(cache / "craft")
    (st / "craft" / "index.json").write_text(json.dumps(db.pages()), encoding="utf-8")
    if craft:
        ok = 0
        for page in sorted({p for v in PAGES.values() for p in v}):
            try:
                (st / "craft" / f"{page}.json").write_bytes(db.mods(page))
                ok += 1
            except Exception as e:  # einzelne Seite fehlt → in der App „konnte nicht geladen werden“
                print("Crafting-Seite fehlt:", page, e)
            time.sleep(0.5)   # poe2db schonen
        print("Crafting:", ok, "Seiten")

    (st / "market_types.json").write_text(json.dumps(market.types()), encoding="utf-8")
    (st / "version.json").write_text(json.dumps({"current": version.VERSION, "built": int(time.time())}), encoding="utf-8")
    from tools.install_shortcut import _png   # App-Symbol fürs Handy (Startbildschirm)
    for size in (192, 512):
        (out / f"icon-{size}.png").write_bytes(_png(size))
    (out / ".nojekyll").write_text("", encoding="utf-8")
    print("Fertig:", out)


if __name__ == "__main__":
    main()
