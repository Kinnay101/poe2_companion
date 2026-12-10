"""Datencheck: Stand jeder Datenquelle und Dinge, die die App noch nicht kennt (z. B. nach einem großen Patch).

Liest nur, was ohnehin im Cache liegt. Einzige Netzanfrage: die Seitenliste von poe2db (einmal am Tag, über CraftDB).
Die Oberfläche vergleicht zusätzlich die Item-Klassen mit ihren eigenen Listen (Crafting, Ausrüstungs-Slots).
"""

import json
from pathlib import Path

import market


def _load(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def report(tree, items, atlas, craft, log) -> dict:
    src = tree.source() or {}
    it = _load(items.dir / "items.json") or {}
    at = _load(atlas.dir / "atlas.json") or {}
    nodes = at.get("nodes") or {}
    nodes = nodes.values() if isinstance(nodes, dict) else nodes
    types = _load(market.TYPES_FILE) or {}
    status = log.snapshot(0)["status"] if log else {}
    try:
        cr = craft.check()
    except Exception as e:  # Datencheck darf nie den Server stören
        cr = {"error": str(e)}
    return {
        "tree": {"label": src.get("label"), "date": src.get("date"), "fetched": src.get("fetched"),
                 "checked": src.get("checked")} if src else None,
        "items": {"game": it.get("game"), "checked": it.get("checked"), "bases": len(it.get("bases") or []),
                  "uniques": len(it.get("uniques") or []), "gems": len(it.get("gems") or {})} if it else None,
        "atlas": {"game": at.get("game"), "checked": at.get("checked"),
                  "subtrees": sorted({n.get("sub") for n in nodes if n.get("sub")}),
                  "options": sum(1 for n in nodes if "o" in n), "masters": len(at.get("masters") or [])} if at else None,
        "craft": cr,
        "market": {"at": types.get("at"), "count": len(types.get("types") or []),
                   "fallback": not types, "fallbackCount": len(market.FALLBACK_TYPES)},
        "log": {"found": status.get("found"), "path": status.get("path"), "error": status.get("error")},
    }
