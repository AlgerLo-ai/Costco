#!/usr/bin/env python3
"""Floor-plan grid for the「Layout」tab, derived from the page's rack geometry (web/layout.html).

Prints JSON: {v, xs, ys, cols: [px], rows: [px], slots: [[id, r1, c1, r2, c2]], fixed: [[kind, r1, c1, r2, c2, text]]}
(1-based sheet rows/columns, inclusive). Used to fill LAYOUT_GEO in apps-script/Code.gs:
  node <geo.js> | python3 scripts/layout_geo.py
"""
import hashlib, json, sys

g = json.load(sys.stdin)
xs, ys = set(), set()
for s in g["slots"]:
    xs |= {s["x"], s["x"] + s["w"]}; ys |= {s["y"], s["y"] + s["h"]}
for f in g["fixed"]:
    if f["k"] == "case":
        xs |= {f["x"], f["x"] + f["w"]}; ys |= {f["y"], f["y"] + f["h"]}

def snap(v):
    out = []
    for x in sorted(v):
        if out and x - out[-1] <= 3:
            continue
        out.append(x)
    return out

xs, ys = snap(xs), snap(ys)
near = lambda lines, v: min(range(len(lines)), key=lambda i: abs(lines[i] - v))
# sheet column 1 / row 1 = margin; after the last x line: a gap column and the 中央走道 column
COL0, ROW0 = 2, 2
def rect(x, y, w, h):
    c1, c2 = near(xs, x), near(xs, x + w); r1, r2 = near(ys, y), near(ys, y + h)
    return [ROW0 + r1, COL0 + c1, ROW0 + r2 - 1, COL0 + c2 - 1]

cols = [12] + [round((xs[i + 1] - xs[i]) * 1.1) for i in range(len(xs) - 1)] + [14, 36]
rows = [8] + [max(16, round(ys[i + 1] - ys[i])) for i in range(len(ys) - 1)]
slots = [[s["id"]] + rect(s["x"], s["y"], s["w"], s["h"]) for s in g["slots"]]
fixed = [["case"] + rect(f["x"], f["y"], f["w"], f["h"]) + [f["t"]] for f in g["fixed"] if f["k"] == "case"]
aisle_col = COL0 + len(xs)  # after gap column
fixed.append(["aisle", ROW0 + near(ys, 302), aisle_col, ROW0 + near(ys, 586) - 1, aisle_col, "中央走道"])
fixed.append(["lbl"] + rect(27, 705, 72, 92) + ["Fence拐角"])
out = {"xs": xs, "ys": ys, "cols": cols, "rows": rows, "slots": slots, "fixed": fixed}
out["v"] = hashlib.sha1(json.dumps(out, sort_keys=True).encode()).hexdigest()[:10]
print(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
