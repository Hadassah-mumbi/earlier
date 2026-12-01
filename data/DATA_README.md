# Data guide

Countries: Burundi, DRC, Djibouti, Eritrea, Ethiopia, Kenya, Rwanda, Somalia, South Sudan, Sudan, Tanzania, Uganda. The historical map includes 2000-2026; 2026 is a part-year. The forecast model uses data through 2025.

## Used by the forecast model
| File | Source | One row is | Columns | Used for |
|---|---|---|---|---|
| `refugees_history.csv` | UNHCR Refugee Data Finder | origin -> host, year | origin, asylum, year, refugees | what is predicted |
| `asylum_seekers_history.csv` | UNHCR Refugee Data Finder | origin -> host, year | origin, asylum, year, asylum_seekers | model input |
| `conflict_yearly.csv` | ACLED | country, year | country, year, events, fatalities, centroid_lat, centroid_lon | model input |
| `conflict_by_type_yearly.csv` | ACLED | country, year, event type | country, year, event_type, events, fatalities | what-if control (type + intensity) |

## Tested, not used in the model (no improvement in the backtest, see README)
| File | Source | Columns | Notes |
|---|---|---|---|
| `climate_yearly.csv` | World Bank CCKP, CRU TS 4.10 | country, year, rainfall_mm, avg_temp_c | 2025 looks provisional |
| `idp_yearly.csv` | UNHCR (IDPs) | country, year, idp_total | Eritrea only to 2014; Rwanda, Tanzania, Djibouti have no rows |
| `food_insecurity_yearly.csv` | FEWS NET (IPC Phase 3+) | country, year, people_phase3plus, low, high, reports | only 2019+; no Eritrea (FEWS NET does not cover it), Djibouti and Tanzania almost none |

## Overview table
`origin_year_overview.csv` (rebuilt by `python train_model.py`): one row per origin country and year with refugees, asylum-seekers, conflict totals and by type, climate, IDPs and food insecurity side by side. Handy for charts and checking.

## Older files (not used by the current app)
Some earlier project copies used `persons_of_concern.csv` (to 2024), `East_Africa_conflicts.csv`, `Climate_data.csv`, and `Host_capacity.csv`. The current map and history API use `refugees_history.csv`; the older files are not included in this workspace copy.

## Rebuild
`python scripts/prepare_data.py conflict <ACLED file>` (and `refugees`, `climate`) shrinks big downloads. `python scripts/build_extra_data.py idp.csv ipcFipe_data.csv` cleans the IDP and food files. `python train_model.py` retrains and writes `model.joblib` and `model_report.json`.
