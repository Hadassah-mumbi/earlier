"""Cleans the two extra downloads into small yearly files.
Usage: python scripts/build_extra_data.py idp.csv ipcFipe_data.csv   -> data/idp_yearly.csv, data/food_insecurity_yearly.csv"""
import sys
import pandas as pd
AL = {"Dem. Rep. of the Congo": "DRC", "Democratic Republic of the Congo": "DRC", "Congo, The Democratic Republic of the": "DRC",
      "United Rep. of Tanzania": "Tanzania", "United Republic of Tanzania": "Tanzania"}
idp = pd.read_csv(sys.argv[1]); idp["country"] = idp["Country of Origin"].replace(AL)
idp = idp.groupby(["country", "Year"], as_index=False).Total.sum().rename(columns={"Year": "year", "Total": "idp_total"})
idp.to_csv("data/idp_yearly.csv", index=False)
f = pd.read_csv(sys.argv[2], low_memory=False)
f = f[f.scenario_name == "Current Situation"].copy()           # keep today's situation, not projections
f["country"] = f.country.replace(AL)
f["year"] = pd.to_datetime(f.projection_start, errors="coerce").dt.year.fillna(pd.to_datetime(f.reporting_date, errors="coerce").dt.year)
f["mid"] = (f.low_value + f.high_value) / 2                    # people in IPC Phase 3 or worse: midpoint of the range
fy = f.groupby(["country", "year"], as_index=False).agg(people_phase3plus=("mid", "mean"), low=("low_value", "mean"), high=("high_value", "mean"), reports=("mid", "size"))
fy.round(0).astype({"year": int}).to_csv("data/food_insecurity_yearly.csv", index=False)
print(len(idp), "idp rows;", len(fy), "food rows")
