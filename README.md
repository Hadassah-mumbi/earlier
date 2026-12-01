# Refugee Flow Forecasting and Resource Allocation System

The active application is a React + Vite single-page frontend with a FastAPI backend and PostgreSQL database. The original trained model, training script, and CSV inputs remain in the repository root and are loaded by the API in place.

## Current implementation

- Historical origin/asylum country pair counts from `data/refugees_history.csv` (2000–2026 in the supplied extract).
- Interactive schematic flow map with clickable country markers and country-to-country connections derived from recorded origin/asylum pairs. The layout is illustrative, not a geographic map or verified journey paths.
- Play/pause year timeline, draggable year slider, origin/asylum modes, country filtering, country selection, and historical country charts.
- FastAPI endpoints for historical map data, country details, existing-model scenarios, and the last observed host-capacity values.
- The registered-user Predictions page lets users choose an origin and all or selected host countries, a future-year range, and conflict intensity. After a forecast runs, the map shows only the selected origin-to-host projected routes and markers, with a year selector for multi-year reports.
- Unified origin-to-host projections are available for future years only. The selectable first year is later than the current year, with projections capped at 2035. The model is trained through 2025 and may model intervening years internally; those years are not presented as observed data.

## Project structure

- `frontend/` — React, Vite, Recharts, and the schematic SVG flow map.
- `api/` — FastAPI application and data/model API.
- `data/` — original conflict, climate, host-capacity, and persons-of-concern CSVs (preserved).
- `model.joblib`, `train_model.py` — original trained artifact and training/preprocessing script (preserved).
- `refugee-forecast-app/` — pre-existing nested duplicate project copy; not used by the new root React application.

## Run locally

Requirements: Python 3.10+ and Node.js 20+. The shipped model artifacts were produced with scikit-learn 1.9.1; `requirements.txt` pins that version for compatible inference.

### Windows PowerShell

#### Quick start (Windows)

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python train_model.py

# Create the database once, then set your own connection string and signing secret.
createdb refugee_app
$env:DATABASE_URL = "postgresql://postgres:YOUR_PASSWORD@localhost:5432/refugee_app"
$env:JWT_SECRET = "YOUR_LONG_RANDOM_SECRET"
python scripts/init_db.py

Push-Location frontend
npm install
Pop-Location
.\scripts\dev.ps1
```

The script opens the API and frontend in separate PowerShell windows and prints their URLs. Open `http://localhost:5173/` for the homepage or `http://localhost:5173/app` for the application; API docs are at `http://localhost:8000/docs`. Fill in your own values; do not commit credentials. Optional email notifications require all of `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `CONTACT_TO_EMAIL`. Contact messages are stored in PostgreSQL even if email notifications are not configured.

The map's what-if panel calls `POST /api/predict`, so the API must be running while using it.

The Vite development server proxies `/api` requests to `http://127.0.0.1:8000`. The Windows script assumes Node.js/npm and PostgreSQL are installed and that `createdb` is available on `PATH`.

### macOS / Linux

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python train_model.py
createdb refugee_app
# Set DATABASE_URL and JWT_SECRET in this shell before initializing the database.
python scripts/init_db.py
cd frontend
npm install
cd ..
bash scripts/dev.sh
```

## Data and model notes (model v3)

**Data (2000-2025, 12 East/Central African countries)** in `data/`: `refugees_history.csv` and `asylum_seekers_history.csv` (UNHCR, origin to host, by year), `conflict_yearly.csv` (ACLED events and fatalities per country-year), `climate_yearly.csv` (World Bank CRU TS 4.10 annual rainfall and temperature). 2026 is a part-year in UNHCR and ACLED, so it is not used. 2025 climate looks provisional.

**How it predicts:** a ridge model predicts the yearly growth of each origin country's total refugees from last year's momentum, conflict level and change, and asylum-seekers waiting. That growth is applied to every origin-to-host pair, starting from the pair's last real number (2025). In the registered-user workspace, the forecast begins after the current year; if the selected year is later than 2026, the model recursively estimates any intervening years internally. Those intermediate estimates are not shown as observed data. This remains a scenario model, not a guaranteed prediction.

**Honest accuracy** (rolling backtest 2014-2025, error in log of origin totals; lower is better):

| Approach | Error |
|---|---|
| Same as last year | 0.272 |
| Last year + average growth | 0.277 |
| Climate only | 0.289 |
| Conflict only | 0.268 |
| **Final model (momentum + conflict + asylum-seekers)** | **0.267** |
| Everything including climate | 0.271 |

The final model only matches "same as last year". Refugee totals change slowly and are shaped by reporting and policy as much as by conflict or weather. Climate did not help, so it is analysed but left out of the model. Conflict and asylum-seekers add a small, real signal; the conflict slider therefore moves forecasts only a few percent. Treat forecasts as scenarios, not predictions of an observed count.

Rebuild with `python train_model.py` (writes `model.joblib` and `model_report.json`). `scripts/prepare_data.py` shrinks big ACLED/UNHCR downloads. Older files (`Climate_data.csv`, `Host_capacity.csv`) are not used: they do not match real UNHCR numbers.

### Conflict types and the what-if control
`data/conflict_by_type_yearly.csv` splits ACLED events and deaths per country-year into 6 types. I tested adding each type to the model (rolling backtest 2014-2025): none improved on the total (final 0.267; with Battles 0.268, Explosions 0.268, Violence against civilians 0.267, Riots 0.268, Protests 0.269, Strategic developments 0.267; all violent types 0.269; all types 0.270). So the model reacts to the **total events and deaths**, and a type matters through how much it adds to them.

The what-if control picks a type and an intensity from 0 to 100 (Low about 25, Mid about 50, High about 90). Intensity is the position inside **that country's own 2000-2025 history of that type**, for events and for deaths, so it is different for every type and country. Other types stay at today's level. Example (Kenya's host forecast, 2026): Battles at 0 gives about 642k, at 100 about 661k; Protests only moves it 658k to 661k, because protests add events but almost no deaths.

### Extra data tested: displaced people (IDPs) and food insecurity
Same rolling backtest (2014-2025, rows from 2010 so IDP data exists; countries or years without data are set to zero):

| Approach | Error |
|---|---|
| Same as last year | 0.272 |
| Final model | 0.276 |
| Final + displaced people (IDPs) | 0.276 |
| Final + food insecurity | 0.278 |
| Final + both | 0.277 |
| IDPs + momentum only | 0.271 |

Neither helps, so both stay out of the forecast model. Food insecurity (FEWS NET) only starts in 2019, has no Eritrea (FEWS NET does not cover it) and almost nothing for Djibouti and Tanzania, so there is too little history to learn from. See `data/DATA_README.md` for what every file is.

### Surge-risk model (the part where the data does show signal)
Exact totals barely move year to year, so instead of a number this model asks: **will a pair of countries jump by 25%+ and at least 5,000 people next year?** (pairs with 1,000+ refugees the year before). It is a logistic model on each pair's last growth and size plus the origin's conflict, conflict change, and asylum-seekers waiting. Climate, IDPs, food insecurity and conflict types were tested and are not used (they did not add anything reliable; 2025 climate also looks provisional).

Rolling backtest 2012-2025 (a model trained only on earlier years predicts each year; 513 pair-years, 40 surges, about 8% base rate):

| | Result |
|---|---|
| Ranking quality (AUC; 0.5 = guessing) | 0.71, vs 0.65 using each pair's own history alone |
| Pairs rated High risk | surged 17.5% of the time (about 2x average) |
| Pairs rated Medium | 8.3% |
| Pairs rated Low | 2.4% |

Be honest about its limits: 40 surges is a small sample, the gain over history alone has a wide margin of error (roughly +0.00 to +0.14 AUC in a bootstrap), and it is a warning system, not an alarm: most High-risk pairs do not surge. The app shows the tier, and the what-if conflict control changes it. Retrain with `python train_model.py` (writes `surge_model.joblib`).

## Accounts, saved searches and the database (PostgreSQL)
- **Accounts:** sign up with a name, email, password and password confirmation. Passwords must be at least 8 characters; email addresses are normalized and unique. Passwords are stored as bcrypt hashes, and signed sessions last 7 days. Registered users get the predictions workspace, saved searches, country data browser, profile/password settings, and theme/language preferences.
- **Roles:** public registration always creates a regular user. To promote the initial administrator after database setup, connect to PostgreSQL and run `UPDATE users SET role = 'admin' WHERE email = 'your-admin-email@example.org';`. Administrators can then manage roles and account access in the User Management dashboard. Admin APIs are role-protected; at least one active admin is always retained.
- **Saved searches:** *My Searches* contains prior host-country forecasts and origin-led flow projections. New origin projections store the selected source and destinations (or all host countries), future period, conflict intensity, and complete report in PostgreSQL after the user runs the model. PDF export is not part of this workspace. Each user only sees their own reports.
- **Tables (see `db/schema.sql`):** `users`, `countries`, `conflict_types`, `saved_searches`, `saved_origin_scenarios`, `search_forecast_years`, `search_origin_results`, and `contact_messages`.

### Setup
1. `createdb refugee_app` (or create it in pgAdmin).
2. Set `DATABASE_URL` and `JWT_SECRET` (see `.env.example`), e.g. `DATABASE_URL=postgresql://postgres:YOURPASSWORD@localhost:5432/refugee_app`.
3. `pip install -r requirements.txt`, then `python scripts/init_db.py`.
4. Start both servers with `scripts/dev.ps1` on Windows or `bash scripts/dev.sh` on macOS/Linux.
Google sign-in is not built yet (it needs a Google OAuth client ID).

## Homepage (EARLIER)
`/` is the public EARLIER homepage (hero, About Us, Our Data map, Contact) and `/app` is the registered-user workspace. Admins see User Management in addition to the prediction, saved-search, data and settings areas. Details, decisions and test notes: `docs/HOMEPAGE_NOTES.md`. Screenshots: `docs/screenshots/`.
- Run both servers as above and open http://localhost:5173/ (homepage) or /app (application). The map's what-if panel calls `POST /api/predict`, so the API must be running.
- Regenerate the map data: `python scripts/build_homepage_data.py <natural_earth_110m_admin_0_countries.geojson>`.
- Contact messages are saved by `POST /api/contact` in PostgreSQL. Optional email notifications need `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `CONTACT_TO_EMAIL`; provide your own values in the environment. The frontend mock adapter is opt-in with `VITE_CONTACT_MOCK=1`; the map demo adapter is opt-in with `VITE_USE_MOCK=1`.
