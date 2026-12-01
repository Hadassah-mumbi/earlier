"""Refugee model v3 -- built only from the supplied data (2000-2025).
Files in data/: refugees_history.csv, asylum_seekers_history.csv (UNHCR), conflict_yearly.csv (ACLED), climate_yearly.csv (World Bank CRU).
Idea: predict how fast each ORIGIN country's refugee total (across the 12 host countries) grows, from last year's drivers,
then apply that growth to every origin->host pair, starting from the pair's last real value."""
from pathlib import Path
import numpy as np, pandas as pd
from sklearn.linear_model import RidgeCV
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

D = Path(__file__).resolve().parent / "data"
FIRST, LAST = 2000, 2025          # 2026 is a part-year in UNHCR/ACLED, so it is not used
FEATURES = ["mom", "c_ev", "c_fat", "c_chg", "lseek", "seek_ratio"]
CLIMATE = ["rain_z", "temp_anom"]  # tested, but they did not help (see model_report.json), so not in FEATURES
CLIP = 0.4                         # max yearly change in log terms (about +-49%)


def load_inputs():
    r = pd.read_csv(D / "refugees_history.csv"); s = pd.read_csv(D / "asylum_seekers_history.csv")
    p = r.merge(s, how="outer", on=["origin", "asylum", "year"]).fillna(0)
    p = p[(p.origin != p.asylum) & p.year.between(FIRST, LAST)]
    ever = p.groupby(["origin", "asylum"]).refugees.max()
    ever = ever[ever > 0].index.tolist()
    grid = pd.DataFrame(
        [(origin, asylum, year) for origin, asylum in ever for year in range(FIRST, LAST + 1)],
        columns=["origin", "asylum", "year"],
    )
    pair = grid.merge(p, how="left", on=["origin", "asylum", "year"]).fillna(0)
    c = pd.read_csv(D / "conflict_yearly.csv").sort_values(["country", "year"])
    c["lev"], c["lfat"] = np.log1p(c.events), np.log1p(c.fatalities)
    cl = pd.read_csv(D / "climate_yearly.csv")
    cl["rain_z"] = cl.groupby("country").rainfall_mm.transform(lambda x: (x - x.mean()) / x.std())
    cl["temp_anom"] = cl.groupby("country").avg_temp_c.transform(lambda x: x - x.mean())
    return pair, c, cl


def origin_panel(pair, c, cl):
    o = pair.groupby(["origin", "year"], as_index=False)[["refugees", "asylum_seekers"]].sum().sort_values(["origin", "year"])
    g = o.groupby("origin")
    o["lo"] = np.log1p(o.refugees); o["g"] = g.lo.diff(); o["mom"] = o.groupby("origin").g.shift(1)
    o["lseek"] = np.log1p(g.asylum_seekers.shift(1))
    o["seek_ratio"] = (g.asylum_seekers.shift(1) / (g.refugees.shift(1) + 1)).clip(0, 5)
    cc = c.rename(columns={"country": "origin"}).sort_values(["origin", "year"]).copy()
    cc["c_chg"] = cc.groupby("origin").lev.diff()
    cc = cc.rename(columns={"lev": "c_ev", "lfat": "c_fat"})[["origin", "year", "c_ev", "c_fat", "c_chg"]]
    cc["year"] += 1                                   # drivers known at end of the year before
    o = o.merge(cc, on=["origin", "year"], how="left")
    k = cl.rename(columns={"country": "origin"})[["origin", "year", "rain_z", "temp_anom"]].assign(year=lambda x: x.year + 1)
    return o.merge(k, on=["origin", "year"], how="left")


def make_model():
    return make_pipeline(StandardScaler(), RidgeCV(alphas=np.logspace(0, 4, 25)))


def load_by_type():
    return pd.read_csv(D / "conflict_by_type_yearly.csv")


def scenario_overrides(bt, c, event_type, level):
    """What-if for ONE conflict type. level is 0-100 (Low~25, Mid~50, High~90): the position inside that origin's own
    1-in-100 history of that type, for events AND for deaths, so intensity is unique to each type and country.
    Other types stay as today. Returns {origin: (total_events, total_deaths, details)}."""
    out = {}
    for og, cg in c.groupby("country"):
        g = bt[(bt.country == og) & (bt.event_type == event_type)].set_index("year")
        years = range(int(cg.year.min()), LAST + 1)
        ev = np.array([g.events.get(y, 0.0) for y in years]); ft = np.array([g.fatalities.get(y, 0.0) for y in years])
        ev_s, ft_s = float(np.quantile(ev, level / 100)), float(np.quantile(ft, level / 100))
        ev_t, ft_t = float(g.events.get(LAST, 0.0)), float(g.fatalities.get(LAST, 0.0))
        today = cg[cg.year == LAST]
        ev_all = float(today.events.iloc[0]) if len(today) else 0.0; ft_all = float(today.fatalities.iloc[0]) if len(today) else 0.0
        out[og] = (max(0.0, ev_all - ev_t + ev_s), max(0.0, ft_all - ft_t + ft_s),
                   {"type_events_today": round(ev_t), "type_events_scenario": round(ev_s),
                    "type_deaths_today": round(ft_t), "type_deaths_scenario": round(ft_s)})
    return out


def origin_state(pair, c, overrides=None):
    """Latest (2025) driver values per origin country, in the model's input form. overrides = what-if conflict totals."""
    origins = sorted(pair.origin.unique())
    o = origin_panel(pair, c, pd.read_csv(D / "climate_yearly.csv").assign(rain_z=0.0, temp_anom=0.0)).set_index(["origin", "year"])
    tot = pair[pair.year == LAST].groupby("origin")[["refugees", "asylum_seekers"]].sum()
    cy = c.set_index(["country", "year"])
    state = {}
    for og in origins:
        ev, ft = (cy.loc[(og, LAST), "events"], cy.loc[(og, LAST), "fatalities"]) if (og, LAST) in cy.index else (0.0, 0.0)
        prev = cy.loc[(og, LAST - 1), "events"] if (og, LAST - 1) in cy.index else ev
        if overrides and og in overrides:
            ev, ft = overrides[og][0], overrides[og][1]
        lev = np.log1p(ev)
        state[og] = {"mom": o.loc[(og, LAST), "g"], "c_ev": lev, "c_fat": np.log1p(ft), "c_chg": lev - np.log1p(prev),
                     "lseek": np.log1p(tot.loc[og, "asylum_seekers"]), "seek_ratio": min(5, tot.loc[og, "asylum_seekers"] / (tot.loc[og, "refugees"] + 1))}
    return state, origins


def forecast_pairs(model, pair, c, years, overrides=None):
    """Return {year: DataFrame(origin, asylum, last_observed, predicted)} starting after LAST.
    overrides = {origin: (total_events, total_deaths, ...)} replaces today's conflict inputs (what-if)."""
    last = pair[pair.year == LAST].set_index(["origin", "asylum"])
    state, origins = origin_state(pair, c, overrides)
    cum = {og: 0.0 for og in origins}; out = {}
    for y in range(LAST + 1, LAST + 1 + years):
        X = pd.DataFrame([state[og] for og in origins], index=origins)[FEATURES]
        gpred = np.clip(model.predict(X), -CLIP, CLIP)
        for og, gv in zip(origins, gpred):
            cum[og] += gv; state[og]["mom"] = gv; state[og]["c_chg"] = 0.0
        f = last.reset_index()[["origin", "asylum", "refugees"]].rename(columns={"refugees": "last_observed"})
        f["predicted"] = f.last_observed * np.exp(f.origin.map(cum))
        out[y] = f
    return out


# ---------------- surge-risk model (pair level) ----------------
SURGE_FEATURES = ["mom_p", "lref_1", "c_ev", "c_fat", "c_chg", "lseek", "seek_ratio"]
SURGE_MIN_BASE = 1000      # pairs with at least this many refugees the year before
SURGE_PCT, SURGE_ABS = 1.25, 5000   # a surge = up at least 25% AND at least 5,000 people in one year


def surge_panel(pair, c, cl):
    from sklearn.linear_model import LogisticRegression  # noqa: F401
    o = origin_panel(pair, c, cl).drop(columns=["refugees", "asylum_seekers"])
    p = pair.sort_values(["origin", "asylum", "year"]).copy(); gp = p.groupby(["origin", "asylum"])
    p["ref_1"] = gp.refugees.shift(1); p["mom_p"] = np.log1p(p.ref_1) - np.log1p(gp.refugees.shift(2)); p["lref_1"] = np.log1p(p.ref_1)
    pp = p.merge(o, on=["origin", "year"], how="inner").dropna(subset=["ref_1", "mom_p"] + SURGE_FEATURES)
    pp = pp[pp.ref_1 >= SURGE_MIN_BASE].copy()
    pp["y"] = ((pp.refugees >= SURGE_PCT * pp.ref_1) & (pp.refugees - pp.ref_1 >= SURGE_ABS)).astype(int)
    return pp


def make_surge_model():
    from sklearn.linear_model import LogisticRegression
    return make_pipeline(StandardScaler(), LogisticRegression(C=0.3, max_iter=1000))


def surge_risk(bundle, pair, c, overrides=None):
    """Risk tier for each origin->host pair for the year after LAST."""
    state, _ = origin_state(pair, c, overrides)
    last = pair[pair.year == LAST]; prev = pair[pair.year == LAST - 1].set_index(["origin", "asylum"]).refugees
    rows = []
    for r in last.itertuples():
        if r.refugees < SURGE_MIN_BASE: continue
        s = state[r.origin]
        rows.append({"origin": r.origin, "asylum": r.asylum, "last_observed": r.refugees,
                     "mom_p": np.log1p(r.refugees) - np.log1p(prev.get((r.origin, r.asylum), 0.0)), "lref_1": np.log1p(r.refugees),
                     **{k: s[k] for k in ("c_ev", "c_fat", "c_chg", "lseek", "seek_ratio")}})
    df = pd.DataFrame(rows)
    df["p"] = bundle["model"].predict_proba(df[SURGE_FEATURES])[:, 1]
    lo, hi = bundle["t_low"], bundle["t_high"]
    df["tier"] = np.where(df.p >= hi, "High", np.where(df.p >= lo, "Medium", "Low"))
    return df


def total_conflict_overrides(c, intensity):
    """Homepage what-if: intensity 1-10 = position inside each origin's own 2000-2025 history of TOTAL events and deaths
    (1 = quietest year on record, 10 = worst). Returns {origin: (events, deaths)} in the form forecast_pairs/surge_risk expect."""
    q = (float(intensity) - 1.0) / 9.0
    out = {}
    for og, cg in c[c.year <= LAST].groupby("country"):
        out[og] = (float(np.quantile(cg.events, q)), float(np.quantile(cg.fatalities, q)))
    return out


def today_intensity(c, origin):
    """Where 2025 sits in the origin's own history, on the same 1-10 scale."""
    cg = c[(c.country == origin) & (c.year <= LAST)]
    now = cg.loc[cg.year == LAST, "events"]
    if cg.empty or now.empty:
        return None
    return float(1 + 9 * (cg.events < now.iloc[0]).mean())
