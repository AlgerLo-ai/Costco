#!/usr/bin/env python3
"""Build the pages in docs/ from web/.

  docs/index.html   - 藥局專用, served by GitHub Pages (main branch, /docs): the tab bar and 密碼鎖 (web/shell.html), showing
                      the pages below in frames
  docs/mvm.html     - MVM (web/template.html), with the public part of the MVM tabs (data/raw/) as a copy for when it is offline
  docs/layout.html  - 預計排面, the work lists, Layout, Layout老闆, and 純補貨 for 匯出 on 貨架 (web/layout.html)
  docs/rack.html    - 貨架 (web/rack.html)

This repository and docs/ are public: no shelf positions, work lists, pallets or later specials may be written into
either. The pages read those from the Apps Script, which asks for a password.

Run:  npm ci && python3 scripts/build_data.py      (--readable: without making the files smaller)
"""
import hashlib
import json
import subprocess
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB, DOCS, RAW = ROOT / "web", ROOT / "docs", ROOT / "data" / "raw"


def main():
    subprocess.run(["node", str(ROOT / "scripts" / "public.js"), "check"], check=True)
    read = lambda name: (WEB / name).read_text(encoding="utf-8")
    small = "--readable" not in sys.argv

    # dateColors: "row,col" (0-based) -> font colour of that cell in the sheet.
    # Blue #0070c0 = DM 特價, purple #7030a0 = 臨時特價.
    sheets = {}
    for path in sorted(RAW.glob("FY* MVM.json")):
        raw = json.loads(path.read_text(encoding="utf-8"))
        sheets[path.stem] = {"values": raw["values"], "colors": raw.get("dateColors", {})}
    snap = json.dumps({"exportedAt": date.today().isoformat(), "sheets": sheets},
                      ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")

    # What a change in 排面 does to Layout (and back) is written once, in Code.gs, and used by the page too.
    gs = (ROOT / "apps-script" / "Code.gs").read_text(encoding="utf-8")
    boards = gs[gs.index("// ==== boards: start ===="):gs.index("// ==== boards: end ====")]
    # The red box that shows an error on the page is written in layout.html; the shell and 貨架 get the same one.
    lay = read("layout.html")
    bi = lay.index("<script>\n// If the page's code stops")
    banner = lay[bi:lay.index("</script>\n", bi) + len("</script>\n")]

    def page(name, out, **parts):
        text = read(name).replace("__ERRBANNER__\n", banner).replace("__LOCK__", read("lock.js")).replace("__ITEMS__", read("items.js")).replace("__ONCE__", read("once.js")).replace("__STICKMAN__", read("stickman.js")).replace("__BOOK__", read("book.js")).replace("__XLSX__", read("xlsx.js"))
        parts = {"LIVE_URL": read("live_url.txt").strip(), **parts}
        for key, value in parts.items():
            text = text.replace(f"__{key}__", value)
        for key in ("ERRBANNER", "LOCK", "ITEMS", "ONCE", "STICKMAN", "BOOK", "XLSX", "SNAPSHOT", "BOARDS", "MVM", "LAY", "RACK", *parts):
            assert f"__{key}__" not in text, f"{name}: __{key}__"
        path = DOCS / out
        path.write_text(text, encoding="utf-8")
        if small:
            subprocess.run(["node", str(ROOT / "scripts" / "minify.js"), str(path)], check=True)
        # ?v= changes with the page, so index.html never opens an older copy the browser kept
        return f"{out}?embed&v=" + hashlib.sha256(path.read_bytes()).hexdigest()[:10]

    DOCS.mkdir(exist_ok=True)
    (DOCS / ".nojekyll").touch()
    mvm = page("template.html", "mvm.html", SNAPSHOT=snap)
    layout = page("layout.html", "layout.html", BOARDS=boards)
    rack = page("rack.html", "rack.html")
    # the version an open page compares itself with
    ver = hashlib.sha256("".join([read("shell.html"), read("lock.js"), read("xlsx.js"), mvm, layout, rack]).encode()).hexdigest()[:10]
    page("shell.html", "index.html", MVM=mvm, LAY=layout, RACK=rack, VER=ver)
    for path in sorted(DOCS.glob("*.html")):
        print(f"{path.relative_to(ROOT)}  {path.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
