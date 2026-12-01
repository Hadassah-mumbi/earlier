"""Train + backtest model v3.  Run: python train_model.py  ->  model.joblib, model_report.json"""
import json, warnings
import joblib, numpy as np
from refugee_model import CLIMATE, FEATURES, SURGE_FEATURES, load_inputs, make_model, make_surge_model, origin_panel, surge_panel
warnings.filterwarnings("ignore")
rm = lambda a, b: float(np.sqrt(np.mean((np.asarray(a) - np.asarray(b)) ** 2)))

pair, c, cl = load_inputs()
o = origin_panel(pair, c, cl).dropna(subset=["mom", "c_ev"]).copy()
YEARS = list(range(2014, 2026))                    # each test year is predicted by a model trained only on earlier years

def backtest(feats):
    e, ep = [], []
    for T in YEARS:
        tr, te = o[o.year < T].dropna(subset=feats), o[o.year == T].dropna(subset=feats)
        base = te.lo - te.g
        if feats:
            pred = make_model().fit(tr[feats], tr.g).predict(te[feats])
        else:
            pred = np.zeros(len(te))
        e.append(rm(te.lo, base + pred))
    return round(float(np.mean(e)), 3)

def drift():
    return round(float(np.mean([rm(o[o.year == T].lo, (o[o.year == T].lo - o[o.year == T].g) + o[o.year < T].g.mean()) for T in YEARS])), 3)

tests = {"same as last year": backtest([]), "last year + average growth": drift(),
         "momentum only": backtest(["mom"]), "conflict only": backtest(["c_ev", "c_fat", "c_chg"]),
         "climate only": backtest(CLIMATE), "asylum-seekers only": backtest(["lseek", "seek_ratio"]),
         "FINAL (momentum + conflict + asylum-seekers)": backtest(FEATURES), "everything incl. climate": backtest(FEATURES + CLIMATE)}
for k, v in tests.items(): print(f"{k:48s} {v}")
tr = o.dropna(subset=FEATURES)
# ---- extra data test (IDPs, food insecurity): same backtest, rows from 2010 so IDP data exists; missing = 0
import pandas as pd
from refugee_model import D
idp = pd.read_csv(D / "idp_yearly.csv").sort_values(["country", "year"]); idp["lidp"] = np.log1p(idp.idp_total)
idp["idp_chg"] = idp.groupby("country").lidp.diff(); idp["year"] += 1
fd = pd.read_csv(D / "food_insecurity_yearly.csv").sort_values(["country", "year"]); fd["lfood"] = np.log1p(fd.people_phase3plus)
fd["food_chg"] = fd.groupby("country").lfood.diff(); fd["year"] += 1
o2 = o.merge(idp.rename(columns={"country": "origin"})[["origin", "year", "lidp", "idp_chg"]], on=["origin", "year"], how="left") \
      .merge(fd.rename(columns={"country": "origin"})[["origin", "year", "lfood", "food_chg"]], on=["origin", "year"], how="left")
for k in ("lidp", "idp_chg", "lfood", "food_chg"): o2[k] = o2[k].fillna(0)
o2 = o2.dropna(subset=FEATURES); o2 = o2[o2.year >= 2010]
def bt2(feats):
    e = []
    for T in YEARS:
        tr, te = o2[o2.year < T], o2[o2.year == T]
        e.append(rm(te.lo, (te.lo - te.g) + make_model().fit(tr[feats], tr.g).predict(te[feats])))
    return round(float(np.mean(e)), 3)
I, F = ["lidp", "idp_chg"], ["lfood", "food_chg"]
extra = {"same as last year": round(float(np.mean([rm(o2[o2.year == T].lo, o2[o2.year == T].lo - o2[o2.year == T].g) for T in YEARS])), 3),
         "final model": bt2(FEATURES), "final + displaced people (IDPs)": bt2(FEATURES + I), "final + food insecurity": bt2(FEATURES + F),
         "final + IDPs + food": bt2(FEATURES + I + F), "IDPs + momentum only": bt2(["mom"] + I)}
print("extra-data test (rows from 2010):", extra)

# ---- one readable table with everything, by origin country and year (same-year values, for checking/plotting)
def overview():
    pr, c_, cl_ = load_inputs()
    ov = pr.groupby(["origin", "year"], as_index=False)[["refugees", "asylum_seekers"]].sum().rename(columns={"origin": "country"})
    ov = ov.merge(c_[["country", "year", "events", "fatalities"]].rename(columns={"events": "conflict_events", "fatalities": "conflict_fatalities"}), on=["country", "year"], how="left")
    bt = pd.read_csv(D / "conflict_by_type_yearly.csv")
    for col, pre in (("events", "events_"), ("fatalities", "deaths_")):
        w = bt.pivot_table(index=["country", "year"], columns="event_type", values=col, aggfunc="sum").add_prefix(pre).reset_index()
        w.columns = [str(x).replace(" ", "_").replace("/", "_") for x in w.columns]; ov = ov.merge(w, on=["country", "year"], how="left")
    ov = ov.merge(cl_[["country", "year", "rainfall_mm", "avg_temp_c"]], on=["country", "year"], how="left")
    ov = ov.merge(pd.read_csv(D / "idp_yearly.csv"), on=["country", "year"], how="left")
    ov = ov.merge(pd.read_csv(D / "food_insecurity_yearly.csv")[["country", "year", "people_phase3plus"]], on=["country", "year"], how="left")
    return ov
overview().to_csv(D / "origin_year_overview.csv", index=False)

# ---- surge-risk model: will a pair jump by >=25% and >=5,000 people next year?  (pooled out-of-sample, 2012-2025)
from sklearn.metrics import roc_auc_score
pp = surge_panel(pair, c, cl)
def pooled(feats):
    rows = []
    for T in range(2012, 2026):
        a, b = pp[pp.year < T], pp[pp.year == T]
        if a.y.sum() < 5 or len(b) == 0: continue
        rows.append(b[["origin", "asylum", "year", "y"]].assign(p=make_surge_model().fit(a[feats], a.y).predict_proba(b[feats])[:, 1]))
    return pd.concat(rows)
sm, s0 = pooled(SURGE_FEATURES), pooled(["mom_p", "lref_1"])
t_low, t_high = float(sm.p.quantile(0.4)), float(sm.p.quantile(0.8))
sm["tier"] = np.where(sm.p >= t_high, "High", np.where(sm.p >= t_low, "Medium", "Low"))
rates = {k: {"surge_rate_pct": round(100 * float(g.y.mean()), 1), "pairs": int(len(g)), "surges": int(g.y.sum())} for k, g in sm.groupby("tier")}
surge = {"definition": "pair up >=25% and >=5,000 people in one year (pairs with >=1,000 refugees the year before)",
         "tested_pair_years": int(len(sm)), "surges": int(sm.y.sum()), "base_rate_pct": round(100 * float(sm.y.mean()), 1),
         "auc_momentum_only": round(float(roc_auc_score(s0.y, s0.p)), 3), "auc_final": round(float(roc_auc_score(sm.y, sm.p)), 3),
         "tier_history": rates, "t_low": round(t_low, 4), "t_high": round(t_high, 4)}
print("SURGE:", surge)
sfinal = make_surge_model().fit(pp[SURGE_FEATURES], pp.y)
joblib.dump({"model": sfinal, "t_low": t_low, "t_high": t_high, "tier_history": rates}, "surge_model.joblib")

final = make_model().fit(tr[FEATURES], tr.g)
coef = dict(zip(FEATURES, map(lambda x: round(float(x), 3), final[-1].coef_)))
joblib.dump({"model": final, "features": FEATURES}, "model.joblib")
json.dump({"level": "origin-country growth, applied to each origin->host pair", "years_tested": YEARS, "error_log_total": tests,
           "coefficients_per_std": coef, "surge_risk_model": surge, "extra_data_test_from_2010": extra, "rows": int(len(tr)), "last_year_used": 2025}, open("model_report.json", "w"), indent=2)
print("coef", coef, "rows", len(tr))
