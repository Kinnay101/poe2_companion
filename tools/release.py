"""Neue Version für Freunde veröffentlichen: Version setzen, Commit + Tag, nach GitHub pushen.

    python tools/release.py 1.0.1 "Was ist neu (eine Zeile pro Punkt, mit ; trennen)"
    python tools/release.py 1.0.1 "…" --no-push     # nur lokal (Commit + Tag), Push später von Hand

Die installierten Kopien finden die neue Version über den Tag vX.Y.Z (siehe updater.py).
Die Punkte landen im Commit-Text („Was ist neu“ im Update-Fenster) und oben in app/changelog.md (Seite „Patch notes“).
Ins Repo kommt nur, was .gitignore nicht ausschließt (keine data/, cache/, CLAUDE.md, PROJEKTSTAND.md).
Nur hierüber pushen, dann ist main immer gleich der neuesten Version (README verlinkt main.zip).
"""

import datetime
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PRIVATE = ("data/", "cache/", "CLAUDE.md", "PROJEKTSTAND.md", ".claude/")


def git(*args, check=True) -> str:
    out = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
    if check and out.returncode:
        sys.exit(f"git {' '.join(args)} failed:\n{out.stderr or out.stdout}")
    return out.stdout.strip()


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    push = "--no-push" not in sys.argv
    if not args or not re.fullmatch(r"\d+\.\d+\.\d+", args[0]):
        sys.exit(__doc__)
    new = args[0]
    notes = [n.strip() for n in (args[1] if len(args) > 1 else "").split(";") if n.strip()]
    if not (ROOT / ".git").exists():
        sys.exit("No git repository in this folder.")

    vfile = ROOT / "version.py"
    text = vfile.read_text(encoding="utf-8")
    cur = re.search(r'VERSION = "([\d.]+)"', text).group(1)
    if tuple(map(int, new.split("."))) <= tuple(map(int, cur.split("."))):
        sys.exit(f"New version {new} must be higher than {cur}.")
    if git("tag", "-l", f"v{new}"):
        sys.exit(f"Tag v{new} already exists.")

    vfile.write_text(text.replace(f'VERSION = "{cur}"', f'VERSION = "{new}"'), encoding="utf-8")
    cfile = ROOT / "app" / "changelog.md"
    ctext = cfile.read_text(encoding="utf-8") if cfile.exists() else "# Patch notes\n"
    entry = f"## {new} – {datetime.date.today().isoformat()}\n\n" + "\n".join(f"- {n}" for n in (notes or ["Small fixes and improvements"])) + "\n\n"
    m = re.search(r"^## ", ctext, re.M)  # vor der bisher neuesten Version einfügen
    cfile.write_text(ctext[:m.start()] + entry + ctext[m.start():] if m else ctext.rstrip("\n") + "\n\n" + entry, encoding="utf-8")
    git("add", "-A")
    staged = git("diff", "--cached", "--name-only").splitlines()
    leak = [f for f in staged if f.startswith(PRIVATE)]
    if leak:
        git("reset", "-q")
        vfile.write_text(text, encoding="utf-8")
        cfile.write_text(ctext, encoding="utf-8")
        sys.exit("Private files would be committed - aborted:\n  " + "\n  ".join(leak))
    message = f"v{new}" + ("\n\n" + "\n".join(f"- {n}" for n in notes) if notes else "")
    git("commit", "-q", "-m", message)
    git("tag", f"v{new}")
    print(f"Version {new}: commit and tag v{new} created ({len(staged)} files changed).")
    if push:
        branch = git("rev-parse", "--abbrev-ref", "HEAD")
        git("push", "-q", "origin", branch)
        git("push", "-q", "origin", f"v{new}")
        print("Pushed to GitHub. Installed apps show the update within an hour (or right away with 'Check now').")
    else:
        print(f"Not pushed yet. Later: git push origin HEAD && git push origin v{new}")


if __name__ == "__main__":
    main()
