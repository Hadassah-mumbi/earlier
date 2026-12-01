"""Builds the static files the homepage map reads (frontend/public/data/). Run from the repo root:
    python scripts/build_homepage_data.py
Inputs: data/refugees_history.csv, data/conflict_by_type_yearly.csv, data/conflict_yearly.csv, a Natural Earth 110m admin-0 GeoJSON
Outputs: flows.json, features.json, countries.geojson"""
import json, sys
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "frontend" / "public" / "data"; OUT.mkdir(parents=True, exist_ok=True)
CANON = {"BDI": "Burundi", "COD": "DRC", "DJI": "Djibouti", "ERI": "Eritrea", "ETH": "Ethiopia", "KEN": "Kenya", "RWA": "Rwanda",
         "SOM": "Somalia", "SDS": "South Sudan", "SDN": "Sudan", "TZA": "Tanzania", "UGA": "Uganda", "SOL": "Somalia"}  # SOL = Somaliland polygon
ALIAS = {"Dem. Rep. of the Congo": "DRC", "United Rep. of Tanzania": "Tanzania", "Democratic Republic of the Congo": "DRC",
         "Democratic Republic of Congo": "DRC", "United Republic of Tanzania": "Tanzania"}
names = set(CANON.values())

r = pd.read_csv(ROOT / "data" / "refugees_history.csv")
for c in ("origin", "asylum"):
    r[c] = r[c].replace(ALIAS)
bad = (set(r.origin) | set(r.asylum)) - names
if bad:
    sys.exit(f"Unmapped country names: {sorted(bad)}")
r = r[(r.refugees > 0) & (r.origin != r.asylum)].sort_values(["year", "origin", "asylum"])
flows = [{"year": int(y), "origin": o, "asylum": a, "refugees": int(n)} for y, o, a, n in r[["year", "origin", "asylum", "refugees"]].itertuples(index=False)]
json.dump(flows, open(OUT / "flows.json", "w"), separators=(",", ":"))

bt = pd.read_csv(ROOT / "data" / "conflict_by_type_yearly.csv")
wide = bt.pivot_table(index=["country", "year"], columns="event_type", values="events", aggfunc="sum").fillna(0)
fat = pd.read_csv(ROOT / "data" / "conflict_yearly.csv").set_index(["country", "year"]).fatalities
feat = []
for (country, year), row in wide.iterrows():
    feat.append({"year": int(year), "country": country, "battles_events": int(row.get("Battles", 0)),
                 "explosions_remote_events": int(row.get("Explosions/Remote violence", 0)),
                 "violence_civilians_events": int(row.get("Violence against civilians", 0)),
                 "fatalities_total": int(fat.get((country, year), 0))})
json.dump(feat, open(OUT / "features.json", "w"), separators=(",", ":"))

src = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("/tmp/ne110.geojson")
g = json.load(open(src))
def rnd(c):
    return [round(c[0], 2), round(c[1], 2)] if isinstance(c[0], (int, float)) else [rnd(x) for x in c]
feats = []
for f in g["features"]:
    p = f["properties"]
    canon = CANON.get(p.get("ADM0_A3"))
    feats.append({"type": "Feature", "properties": {"name": canon or p["NAME"], "tracked": bool(canon)},
                  "geometry": {"type": f["geometry"]["type"], "coordinates": rnd(f["geometry"]["coordinates"])}})
json.dump({"type": "FeatureCollection", "features": feats}, open(OUT / "countries.geojson", "w"), separators=(",", ":"))
print(len(flows), "flows;", len(feat), "feature rows;", len(feats), "countries; years", r.year.min(), "-", r.year.max())
