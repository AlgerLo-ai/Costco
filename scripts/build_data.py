#!/usr/bin/env python3
"""Turn the raw Google Sheets exports in data/raw/ into app-friendly files.

Outputs:
  data/csv/<sheet>.csv   - one CSV per sheet, same cells as the spreadsheet
  data/mvm.json          - normalized MVM promotions (FY26 + FY27)
  data/items.json        - item number -> product names as written in the sheets
                           (use these exact names when adding new specials)
  web/index.html         - the web page, with a snapshot of the MVM sheets embedded
  docs/index.html        - same page, served by GitHub Pages (main branch, /docs)
  docs/index2.html       - 藥局排面 (shelf layout) from web/layout.html + data/raw/排面.json

Run:  python3 scripts/build_data.py
"""
import csv
import json
import re
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
CSV_DIR = ROOT / "data" / "csv"

# MVM sheets lay promotions out in side-by-side blocks of 7 columns:
# date | item | name+discount | limit | regular price | sale price | (blank)
BLOCK_STARTS = [1, 8, 15, 22]
PERIOD_RE = re.compile(r"^P(\d+)W([\d]+(?:W\d+)*)$")
DATE_RE = re.compile(r"^(\d{1,2})/(\d{1,2})-(?:(\d{1,2})/)?(\d{1,2})")


def cell(row, i):
    return row[i].strip() if i < len(row) and row[i] is not None else ""


def to_int(s):
    s = s.replace(",", "").strip()
    return int(s) if s.isdigit() else None


def parse_dates(text, fy):
    """'8/31-9/27' -> ('2026-08-31', '2026-09-27') for FY27.

    Costco's fiscal year starts around 1 September: dates from late August
    (day >= 25) through December belong to the calendar year FY-1.
    """
    m = DATE_RE.match(text)
    if not m:
        return None, None
    sm, sd = int(m.group(1)), int(m.group(2))
    em = int(m.group(3)) if m.group(3) else sm
    ed = int(m.group(4))
    first_half = sm >= 9 or (sm == 8 and sd >= 25)
    sy = 2000 + fy - 1 if first_half else 2000 + fy
    ey = sy + 1 if em < sm else sy
    return f"{sy:04d}-{sm:02d}-{sd:02d}", f"{ey:04d}-{em:02d}-{ed:02d}"


def parse_name(text):
    """'大麥若葉 -200' -> ('大麥若葉', 200, False); '合利他命EX 專案價' -> (..., None, True)."""
    special = "專案價" in text
    discount = None
    m = re.search(r"-\s*(\d+)", text)
    if m:
        discount = int(m.group(1))
    name = re.sub(r"\s*-\s*\d+.*$", "", text)
    name = re.sub(r"\s*-?\s*專案價.*$", "", name).strip(" -")
    tags = [t for t in ("F/E",) if t in text]
    if "售完" in text:
        tags.append("售完")
    return name, discount, special, tags


def parse_mvm(rows, fy):
    promos, periods = [], []
    for start in BLOCK_STARTS:
        period = None
        for r, row in enumerate(rows, start=1):
            a, b = cell(row, start), cell(row, start + 1)
            if not a and not b:
                continue
            pm = PERIOD_RE.match(a)
            if pm:
                period = a
                paid = b.replace("付費", "").split()
                periods.append({"fiscal_year": f"FY{fy}", "period": a,
                                "paid_placement": paid, "row": r})
                continue
            if b and to_int(b) is not None:
                name, discount, special, tags = parse_name(cell(row, start + 2))
                limit = cell(row, start + 3)
                start_date, end_date = parse_dates(a, fy)
                promos.append({
                    "fiscal_year": f"FY{fy}",
                    "period": period,
                    "date_text": a,
                    "start": start_date,
                    "end": end_date,
                    "weekday_only": a == "平日限定",
                    "item": b,
                    "name": name,
                    "label": cell(row, start + 2),
                    "discount": discount,
                    "special_price": special,
                    "limit": to_int(limit.replace("限", "")) if limit else None,
                    "regular_price": to_int(cell(row, start + 4)),
                    "sale_price": to_int(cell(row, start + 5)),
                    "tags": tags,
                    "row": r,
                })
            else:
                note = " ".join(x for x in (a, b) if x)
                note = re.sub(r"\s+", " ", note).strip()
                periods.append({"fiscal_year": f"FY{fy}", "period": period,
                                "note": note, "row": r})
    return promos, periods


def ios15_page(page):
    """The page plus the dialog polyfill (docs/dialog-polyfill.js, BSD licence): Safari 15.0-15.3 has no <dialog>."""
    poly_css = (ROOT / "web" / "dialog-polyfill.css").read_text(encoding="utf-8")
    out = (page.replace("</style>", poly_css + "\n</style>", 1)
           .replace('<script id="snap"',
                    '<script src="dialog-polyfill.js"></script>\n<script>if(!window.HTMLDialogElement||!HTMLDialogElement.prototype.showModal)'
                    'document.querySelectorAll("dialog").forEach(function(d){dialogPolyfill.registerDialog(d)})</script>\n'
                    '<script id="snap"', 1))
    assert out.count("dialog-polyfill.js") == 1
    return out


def main():
    CSV_DIR.mkdir(parents=True, exist_ok=True)
    all_promos, all_notes = [], []
    for path in sorted(RAW.glob("*.json")):
        sheet = path.stem
        rows = json.loads(path.read_text(encoding="utf-8"))["values"]
        width = max((len(r) for r in rows), default=0)
        with (CSV_DIR / f"{sheet}.csv").open("w", encoding="utf-8-sig", newline="") as f:
            w = csv.writer(f)
            for row in rows:
                w.writerow(list(row) + [""] * (width - len(row)))
        m = re.match(r"FY(\d+) MVM", sheet)
        if m:
            promos, notes = parse_mvm(rows, int(m.group(1)))
            all_promos += promos
            all_notes += notes

    out = {
        "source": "Google Sheets「MVM&表單」",
        "promotions": all_promos,
        "periods_and_notes": all_notes,
    }
    (ROOT / "data" / "mvm.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")

    # Item catalog: FY26 first (it is the full reference list), then FY27.
    items = {}
    for p in sorted(all_promos, key=lambda x: x["fiscal_year"]):
        names = items.setdefault(p["item"], [])
        if p["name"] not in names:
            names.append(p["name"])
    (ROOT / "data" / "items.json").write_text(
        json.dumps(dict(sorted(items.items(), key=lambda kv: kv[1][0])),
                   ensure_ascii=False, indent=1), encoding="utf-8")

    sheets = {}
    for path in sorted(RAW.glob("FY* MVM.json")):
        raw = json.loads(path.read_text(encoding="utf-8"))
        # dateColors: "row,col" (0-based) -> font colour of that cell in the sheet.
        # Blue #0070c0 = DM 特價, purple #7030a0 = 臨時特價.
        sheets[path.stem] = {"values": raw["values"], "colors": raw.get("dateColors", {})}
    snap = json.dumps({"exportedAt": date.today().isoformat(), "sheets": sheets},
                      ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
    tpl = (ROOT / "web" / "template.html").read_text(encoding="utf-8")
    live = (ROOT / "web" / "live_url.txt")
    live_url = live.read_text(encoding="utf-8").strip() if live.exists() else ""
    page = tpl.replace("__SNAPSHOT__", snap).replace("__LIVE_URL__", live_url)
    (ROOT / "web" / "index.html").write_text(page, encoding="utf-8")
    docs = ROOT / "docs"
    docs.mkdir(exist_ok=True)
    (docs / "index.html").write_text(page, encoding="utf-8")
    (docs / "index-ios15.html").write_text(ios15_page(page), encoding="utf-8")
    (docs / ".nojekyll").touch()

    # 藥局排面 (docs/index2.html): floor plan + the「排面」tab, names from the MVM sheets.
    ec_path = RAW / "端架.json"
    endcap_json = (json.dumps(json.loads(ec_path.read_text(encoding="utf-8")), ensure_ascii=False,
                              separators=(",", ":")).replace("<", "\\u003c")
                   if ec_path.exists() else "{}")
    lay_path = RAW / "排面.json"
    lay = json.loads(lay_path.read_text(encoding="utf-8")) if lay_path.exists() else {"values": []}
    lay_json = json.dumps({"values": lay["values"]}, ensure_ascii=False,
                          separators=(",", ":")).replace("<", "\\u003c")
    tpl2 = (ROOT / "web" / "layout.html").read_text(encoding="utf-8")
    page2 = (tpl2.replace("__SNAPSHOT__", snap).replace("__LAYOUT__", lay_json)
                 .replace("__ENDCAP__", endcap_json)
             .replace("__LIVE_URL__", live_url))
    (docs / "index2.html").write_text(page2, encoding="utf-8")
    # iOS 15 (Safari 15.0–15.3 has no <dialog>): the same page plus the dialog polyfill (docs/dialog-polyfill.js,
    # BSD licence, docs/dialog-polyfill.LICENSE). Built from the same template, so it never falls behind.
    (docs / "index2-ios15.html").write_text(ios15_page(page2), encoding="utf-8")
    print(f"{len(all_promos)} promotions, {len(all_notes)} period/notes rows")


if __name__ == "__main__":
    main()
