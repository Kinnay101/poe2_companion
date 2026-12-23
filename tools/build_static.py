"""Baut die Handy-/Web-Version (GitHub Pages): die App aus app/ plus fertige Spieldaten, die sonst der PC-Server liefert.

    python tools/build_static.py <ziel-ordner> [--no-craft]

- static/tree.json (neuester Passivbaum), static/tree-<linie>.json + tree-assets/<linie>/ (die letzten TREE_LINES Baum-Linien
  mit Bildern – Builds behalten den Baum ihrer Liga), static/tree-versions.json, static/items.json, static/atlas.json + atlas-art/ (alle Atlas-Bilder),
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
from patchnotes import PatchNotes  # noqa: E402
from searchdb import SearchDB  # noqa: E402
from skilltree import SkillTree, line_of, versions  # noqa: E402
import market  # noqa: E402
import version  # noqa: E402

TREE_LINES = 3   # so viele Baum-Linien (Ligen) kommen in die Web-Version


def stamp(page: Path, built: int) -> None:
    """Skripte und CSS bekommen „?v=<Zeit>“: sonst nimmt der Browser nach einem Update noch bis zu 10 Min. die alten Dateien."""
    html, n = re.subn(r'((?:src|href)="[^":?]+\.(?:js|css))"', rf'\1?v={built}"', page.read_text(encoding="utf-8"))
    if not n:
        sys.exit("index.html: keine Skripte gefunden")
    page.write_text(html, encoding="utf-8")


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

    # Passivbaum + Bilder: neuester Stand und ältere Linien (Builds aus früheren Ligen)
    tree = SkillTree(cache / "tree")
    (st / "tree.json").write_bytes(tree.data())
    current = line_of(tree.source().get("label", ""))
    included = []
    for v in versions(tree.versions_file)[:TREE_LINES]:
        t = tree if v["line"] == current else SkillTree(cache / f"tree-{v['line']}", line=v["line"], versions_file=tree.versions_file)
        try:
            body = t.data()
        except Exception as e:   # z. B. sehr altes Export-Format → diese Linie fehlt in der Web-Version
            print("Baum fehlt:", v["line"], e)
            continue
        (st / f"tree-{v['line']}.json").write_bytes(body)
        dest = out / "tree-assets" / v["line"]
        dest.mkdir(parents=True)
        for f in t.dir.iterdir():
            if f.is_file() and t.asset(f.name):
                shutil.copy2(f, dest / f.name)
        included.append({k: v[k] for k in ("line", "label", "date")})
        print("Baum", v["line"], ":", len(list(dest.iterdir())), "Bilder")
    (st / "tree-versions.json").write_text(json.dumps({"current": current, "lines": included}), encoding="utf-8")

    # Items und Gems
    (st / "items.json").write_bytes(ItemDB(cache / "items").data())

    (st / "search.json").write_bytes(SearchDB(cache / "items").data())   # Stash-Suche: Waystones, Tablets, Relikte

    try:
        (st / "patchnotes.json").write_bytes(PatchNotes(cache).data())   # Patch Notes des Spiels
    except Exception as e:   # deshalb soll nicht die ganze Handy-Version ausfallen
        print("Patch Notes fehlen:", e)

    # Atlas + alle Bilder (von poe2db, deren Server erlaubt keine Abrufe von fremden Seiten → hier mitliefern)
    atlas = AtlasTree(cache / "atlas")
    raw = atlas.data()
    (st / "atlas.json").write_bytes(raw)
    # ältere Atlas-Linien (Pläne aus früheren Ligen), wie beim Passivbaum die letzten TREE_LINES
    acur = json.loads(raw).get("line", "")
    alines, texts = [], [raw.decode("utf-8")]
    for v in atlas.versions()[:TREE_LINES]:
        if v["line"] != acur:
            try:
                body = AtlasTree(cache / f"atlas-{v['line']}", line=v["line"], versions_file=atlas.versions_file).data()
            except Exception as e:
                print("Atlas fehlt:", v["line"], e)
                continue
            (st / f"atlas-{v['line']}.json").write_bytes(body)
            texts.append(body.decode("utf-8"))
        alines.append({k: v[k] for k in ("line", "game", "date")})
    (st / "atlas-versions.json").write_text(json.dumps({"current": acur, "lines": alines}), encoding="utf-8")
    paths = sorted(set(re.findall(r'"(Art/[A-Za-z0-9_/.-]+)"', "".join(texts))))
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
    built = int(time.time())
    (st / "version.json").write_text(json.dumps({"current": version.VERSION, "built": built}), encoding="utf-8")
    stamp(out / "index.html", built)
    from tools.install_shortcut import _png   # App-Symbol fürs Handy (Startbildschirm)
    for size in (192, 512):
        (out / f"icon-{size}.png").write_bytes(_png(size))
    (out / "icon-maskable-512.png").write_bytes(_png(512, full=True))
    (out / ".nojekyll").write_text("", encoding="utf-8")
    print("Fertig:", out)


if __name__ == "__main__":
    main()
