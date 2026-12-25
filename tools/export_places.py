#!/usr/bin/env python3
"""Make this site's data files from the NYC Shot List page.
Usage: python3 -I tools/export_places.py <shot list index.html> <sheds.json> <out dir>
Only places and themed lists are exported. Personal records (what has been shot, notes, photos, own places)
live in the Claude page's private database and are never part of these files."""
import json, re, sys
src = open(sys.argv[1], encoding="utf-8").read(); out = sys.argv[3]
D = {k: json.loads(re.search(r"^const %s=(.*);$" % k, src, re.M).group(1).replace("<\\/", "</")) for k in ("HUNTS", "RAW", "NTAS", "SHAPES")}
raw = open(sys.argv[2], encoding="utf-8").read()
sheds = next(x.get("data", x) for x in (json.loads(l) for l in raw.splitlines() if l.strip().startswith("{")) if "ids" in x.get("data", x))

# wording meant for one reader, made neutral
SWAPS = [("Your yearly stop: try the stair", "Try the stair"), (" from the map you photographed", ""), (", mostly from the tree map you photographed", ""), ("City landmark, per the map", "City landmark"),
         ("I could not confirm", "Not confirmed:"),
         ("set Kind of subject to Apartments & hotels, and set Order to Walking route.", "tap Any kind and choose Apartments & hotels.")]
def clean(t):
    for a, b in SWAPS: t = t.replace(a, b)
    return t
KEEP = ("id", "n", "a", "b", "la", "lo", "t", "k", "g", "note", "when", "hunts", "hn", "hw", "credit", "yrs", "st", "dd", "lp", "nt", "lmx", "area")
places = []
for o in D["RAW"]:
    p = {k: o[k] for k in KEEP if o.get(k) not in (None, "", [], {})}
    for k in ("note", "when", "lmx"):
        if k in p: p[k] = clean(p[k])
    for k in ("hn", "hw"):
        if k in p: p[k] = {h: clean(v) for h, v in p[k].items()}
    s = sheds["ids"].get(o["id"])
    if s: p["shed"] = s
    places.append(p)

def rings(flats, scale):
    R = []
    for f in flats:
        x = y = 0; r = []
        for i in range(0, len(f), 2): x += f[i]; y += f[i + 1]; r.append([round(x / scale - 75, 5), round(y / scale + 40, 5)])
        if r[0] != r[-1]: r.append(r[0])
        R.append([r])
    return R
def fc(rows): return {"type": "FeatureCollection", "features": [{"type": "Feature", "properties": p, "geometry": {"type": "MultiPolygon", "coordinates": c}} for p, c in rows]}
areas = fc([({"id": s["id"]}, rings(s["r"], 1e5)) for s in D["SHAPES"]])
hoods = fc([({"c": n["c"], "n": n["n"], "x": n["x"], "y": n["y"], "p": n["p"]}, rings(n["r"], 1e4)) for n in D["NTAS"]])
def save(name, obj): open(f"{out}/{name}", "w", encoding="utf-8").write(json.dumps(obj, ensure_ascii=False, separators=(",", ":")))
save("places.json", {"shedsAsOf": sheds["asOf"], "hunts": [{"name": h["name"], "intro": clean(h["intro"])} for h in D["HUNTS"]], "hoods": {n["c"]: n["n"] for n in D["NTAS"]}, "places": places})
save("areas.json", areas); save("hoods.json", hoods)
print(len(places), "places,", len(D["HUNTS"]), "lists,", sum("shed" in p for p in places), "with scaffolding as of", sheds["asOf"])
left = [t for p in places for t in [p.get("note", "")] + list(p.get("hn", {}).values()) if re.search(r"your yearly|you photographed|\bAlbert\b", t, re.I)]
assert not left, left
