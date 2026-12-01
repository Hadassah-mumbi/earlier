"""Shrinks + cleans big downloads into small files you can upload.
Usage:  python prepare_data.py <conflict|refugees|climate> <big_file.csv> [more files...]
Output: a small *_clean.csv next to the script (usually < 1 MB). Upload that file instead of the big one."""
import sys, re
import pandas as pd

COUNTRIES = ["Kenya", "Uganda", "Ethiopia", "Somalia", "South Sudan", "Tanzania", "Djibouti", "Eritrea",
             "Burundi", "Rwanda", "DRC", "Sudan"]
ALIAS = {"united republic of tanzania": "Tanzania", "united rep. of tanzania": "Tanzania", "tanzania, united republic of": "Tanzania",
         "democratic republic of the congo": "DRC", "democratic republic of congo": "DRC", "dr congo": "DRC",
         "congo, the democratic republic of the": "DRC", "congo, dem. rep.": "DRC", "drc": "DRC"}

def clean_country(s):
    s = str(s).strip()
    return ALIAS.get(s.lower(), s)

def find(cols, *words, avoid=()):
    for c in cols:
        l = c.lower()
        if all(w in l for w in words) and not any(a in l for a in avoid):
            return c
    return None

def read_all(files, **kw):
    for f in files:
        for chunk in pd.read_csv(f, chunksize=200_000, low_memory=False, encoding_errors="replace", **kw):
            yield chunk

def conflict(files):
    parts = []
    for ch in read_all(files):
        cols = list(ch.columns)
        c_country = find(cols, "country"); c_fat = find(cols, "fatalit")
        c_year = find(cols, "year"); c_date = find(cols, "date") or find(cols, "week")
        c_ev = next((c for c in cols if c.lower() == "events"), None)
        c_lat = find(cols, "latitude") or find(cols, "lat", avoid=("exposure", "population")); c_lon = find(cols, "longitude") or find(cols, "lon", avoid=("exposure",))
        if not (c_country and c_fat):
            sys.exit(f"Could not find country/fatalities columns. Columns are: {cols}")
        ch["country"] = ch[c_country].map(clean_country)
        ch = ch[ch["country"].isin(COUNTRIES)].copy()
        ch["year"] = ch[c_year] if c_year else pd.to_datetime(ch[c_date], errors="coerce").dt.year
        ch["events"] = ch[c_ev] if c_ev else 1
        ch["fatalities"] = pd.to_numeric(ch[c_fat], errors="coerce").fillna(0)
        ch["lat"] = pd.to_numeric(ch[c_lat], errors="coerce") if c_lat else float("nan")
        ch["lon"] = pd.to_numeric(ch[c_lon], errors="coerce") if c_lon else float("nan")
        ch["lat_w"], ch["lon_w"], ch["n"] = ch["lat"] * ch["events"], ch["lon"] * ch["events"], ch["events"]
        parts.append(ch.groupby(["country", "year"])[["events", "fatalities", "lat_w", "lon_w", "n"]].sum())
    out = pd.concat(parts).groupby(level=[0, 1]).sum().reset_index()
    out["centroid_lat"], out["centroid_lon"] = out.lat_w / out.n, out.lon_w / out.n
    return out[["country", "year", "events", "fatalities", "centroid_lat", "centroid_lon"]].round(4)

def refugees(files):
    parts = []
    for ch in read_all(files):
        cols = list(ch.columns)
        c_year = find(cols, "year") or find(cols, "time_period")
        c_org = find(cols, "origin", avoid=("iso", "code")) or find(cols, "origin")
        c_asy = find(cols, "asylum", avoid=("iso", "code")) or find(cols, "asylum")
        c_typ = find(cols, "population", "type") or find(cols, "pop_type") or find(cols, "population_type")
        c_val = find(cols, "total") or find(cols, "obs_value") or find(cols, "value")
        if not all([c_year, c_org, c_asy, c_val]):
            sys.exit(f"Could not map columns (year/origin/asylum/total). Columns are: {cols}")
        if c_typ:
            ch = ch[ch[c_typ].astype(str).str.contains("refugee", case=False)]
        d = pd.DataFrame({"Year": ch[c_year], "Country of Origin": ch[c_org].map(clean_country),
                          "Country of Asylum": ch[c_asy].map(clean_country),
                          "Total": pd.to_numeric(ch[c_val], errors="coerce")})
        d = d[d["Country of Origin"].isin(COUNTRIES) | d["Country of Asylum"].isin(COUNTRIES)]
        parts.append(d)
    out = pd.concat(parts).dropna(subset=["Total"])
    out = out.groupby(["Year", "Country of Origin", "Country of Asylum"], as_index=False)["Total"].sum()
    out["Population type"] = "Refugees"
    return out

def climate(files):
    df = pd.concat(read_all(files))
    cols = list(df.columns)
    c_country = find(cols, "country") or find(cols, "name")
    df["country"] = df[c_country].map(clean_country)
    return df[df["country"].isin(COUNTRIES)]

if __name__ == "__main__":
    if len(sys.argv) < 3 or sys.argv[1] not in ("conflict", "refugees", "climate"):
        sys.exit(__doc__)
    kind, files = sys.argv[1], sys.argv[2:]
    out = {"conflict": conflict, "refugees": refugees, "climate": climate}[kind](files)
    name = f"{kind}_clean.csv"
    out.to_csv(name, index=False)
    print(f"Saved {name}: {len(out)} rows, {len(out.columns)} columns")
    print(out.head(3).to_string(index=False))
