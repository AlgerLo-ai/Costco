#!/usr/bin/env python3
"""Floor-plan grid for the「Layout」tab, derived from the page's rack geometry (web/layout.html).

Prints JSON: {v, xs, ys, cols: [px], rows: [px], slots: [[id, r1, c1, r2, c2]], fixed: [[kind, r1, c1, r2, c2, text]],
 fence: {c: [sheet column of grid line k], r: [sheet row of grid line k]}}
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
AISLE = (1452, 302, 36, 284)  # 中央走道
xs |= {AISLE[0], AISLE[0] + AISLE[2]}
FENCE = (27, 455, 36, 12, 12)  # x, y, unit, cols, rows: the free-planning Fence grid
FX = [FENCE[0] + FENCE[2] * k for k in range(FENCE[3] + 1)]
FY = [FENCE[1] + FENCE[2] * k for k in range(FENCE[4] + 1)]
xs |= set(FX); ys |= set(FY)

def snap(v):
    out = []
    for x in sorted(v):
        if out and x - out[-1] <= 3:
            continue
        out.append(x)
    return out

xs, ys = snap(xs), snap(ys)
near = lambda lines, v: min(range(len(lines)), key=lambda i: abs(lines[i] - v))
# sheet column 1 / row 1 = margin
COL0, ROW0 = 2, 2
def rect(x, y, w, h):
    c1, c2 = near(xs, x), near(xs, x + w); r1, r2 = near(ys, y), near(ys, y + h)
    return [ROW0 + r1, COL0 + c1, ROW0 + r2 - 1, COL0 + c2 - 1]

cols = [12] + [max(8, round((xs[i + 1] - xs[i]) * 1.1)) for i in range(len(xs) - 1)]
rows = [8] + [max(16, round(ys[i + 1] - ys[i])) for i in range(len(ys) - 1)]
slots = [[s["id"]] + rect(s["x"], s["y"], s["w"], s["h"]) for s in g["slots"]]
fixed = [["case"] + rect(f["x"], f["y"], f["w"], f["h"]) + [f["t"]] for f in g["fixed"] if f["k"] == "case"]
fixed.append(["aisle"] + rect(*AISLE) + ["中央走道"])
fence = {"c": [COL0 + near(xs, x) for x in FX], "r": [ROW0 + near(ys, y) for y in FY]}
assert len(set(fence["c"])) == len(FX) and len(set(fence["r"])) == len(FY)
out = {"xs": xs, "ys": ys, "cols": cols, "rows": rows, "slots": slots, "fixed": fixed, "fence": fence}
out["v"] = hashlib.sha1(json.dumps(out, sort_keys=True).encode()).hexdigest()[:10]
print(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
