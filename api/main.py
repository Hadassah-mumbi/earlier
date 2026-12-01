from __future__ import annotations

from collections import defaultdict, deque
from functools import lru_cache
from datetime import date
from email.message import EmailMessage
import logging
import os
from pathlib import Path
import smtplib
import ssl
import threading
import time
from typing import Literal
import unicodedata

import joblib
import numpy as np
import sys
import pandas as pd
from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Query, Request
from pydantic import BaseModel, Field, field_validator
from fastapi.middleware.cors import CORSMiddleware
from psycopg.types.json import Jsonb

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
MODEL_PATH = ROOT / "model.joblib"
sys.path.insert(0, str(ROOT))
from .auth import EMAIL_RE, admin_user, current_user, hash_password, make_token, verify_password  # noqa: E402
from .db import get_conn, lookup_id  # noqa: E402
from refugee_model import LAST, forecast_pairs, load_by_type, load_inputs, scenario_overrides, surge_risk, today_intensity, total_conflict_overrides  # noqa: E402

logger = logging.getLogger(__name__)
CONTACT_RATE_LIMIT = 5
CONTACT_RATE_WINDOW_SECONDS = 60 * 60
MAX_FORECAST_YEAR = 2035
_contact_attempts: dict[str, deque[float]] = defaultdict(deque)
_contact_attempts_lock = threading.Lock()

# Country names are canonicalized to make labels and model features consistent.
COUNTRY_ALIASES = {
    "United Rep. of Tanzania": "Tanzania",
    "United Republic of Tanzania": "Tanzania",
    "DR Congo": "Democratic Republic of the Congo",
    "Democratic Republic of Congo": "Democratic Republic of the Congo",
}

app = FastAPI(
    title="Refugee Flow Forecast API",
    description="Historical refugee totals and origin-to-host model projections.",
    version="2.0.0",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["*"],
)


def normalize_country(value: object) -> str:
    name = str(value).strip()
    return COUNTRY_ALIASES.get(name, name)


@lru_cache(maxsize=1)
def load_history() -> pd.DataFrame:
    path = DATA_DIR / "refugees_history.csv"
    if not path.exists():
        raise RuntimeError(f"Historical dataset not found: {path}")
    frame = pd.read_csv(path)
    required = {"year", "asylum", "origin", "refugees"}
    missing = required.difference(frame.columns)
    if missing:
        raise RuntimeError(f"Historical dataset is missing columns: {sorted(missing)}")
    frame = frame.rename(columns={"year": "Year", "asylum": "Country of Asylum", "origin": "Country of Origin", "refugees": "Total"})
    frame["Year"] = pd.to_numeric(frame["Year"], errors="coerce")
    frame["Total"] = pd.to_numeric(frame["Total"], errors="coerce").fillna(0)
    frame = frame.dropna(subset=["Year", "Country of Asylum", "Country of Origin"])
    frame["Year"] = frame["Year"].astype(int)
    frame["origin"] = frame["Country of Origin"].map(normalize_country)
    frame["asylum"] = frame["Country of Asylum"].map(normalize_country)
    return frame


@lru_cache(maxsize=1)
def load_overview() -> pd.DataFrame:
    path = DATA_DIR / "origin_year_overview.csv"
    if not path.exists():
        raise RuntimeError(f"Country and year dataset not found: {path}")
    frame = pd.read_csv(path)
    if not {"country", "year"}.issubset(frame.columns):
        raise RuntimeError("Country and year dataset is missing required columns.")
    frame["year"] = pd.to_numeric(frame["year"], errors="coerce")
    frame = frame.dropna(subset=["country", "year"])
    frame["year"] = frame["year"].astype(int)
    return frame


@lru_cache(maxsize=1)
def load_pair_overview() -> pd.DataFrame:
    keys = ["origin", "asylum", "year"]
    refugees = pd.read_csv(DATA_DIR / "refugees_history.csv").groupby(keys, as_index=False)["refugees"].sum()
    asylum_seekers = pd.read_csv(DATA_DIR / "asylum_seekers_history.csv").groupby(keys, as_index=False)["asylum_seekers"].sum()
    return refugees.merge(asylum_seekers, on=keys, how="outer").sort_values(["year", "origin", "asylum"], ascending=[False, True, True])


def json_records(frame: pd.DataFrame) -> list[dict]:
    records = []
    for row in frame.to_dict("records"):
        records.append({key: (value.item() if hasattr(value, "item") else value) if pd.notna(value) else None for key, value in row.items()})
    return records


@app.get("/api/health")
def health():
    return {"status": "ok", "historical_years": sorted(load_history()["Year"].unique().tolist())}


@app.get("/api/years")
def years():
    history = load_history()
    return {
        "years": sorted(history["Year"].unique().tolist()),
        "min_year": int(history["Year"].min()),
        "max_year": int(history["Year"].max()),
        "source": "data/refugees_history.csv",
        "population_type": "Refugees",
    }


@app.get("/api/data")
def dashboard_data(
    country: str | None = None,
    year_from: int | None = Query(default=None, ge=1900, le=2100),
    year_to: int | None = Query(default=None, ge=1900, le=2100),
    user: dict = Depends(current_user),
):
    frame = load_overview()
    countries = sorted(frame["country"].astype(str).unique().tolist())
    if country:
        frame = frame.loc[frame["country"].str.casefold().eq(country.strip().casefold())]
    if year_from is not None:
        frame = frame.loc[frame["year"].ge(year_from)]
    if year_to is not None:
        frame = frame.loc[frame["year"].le(year_to)]
    records = json_records(frame.sort_values(["year", "country"], ascending=[False, True]))
    flows = load_pair_overview()
    if country:
        selected = country.strip().casefold()
        flows = flows.loc[flows["origin"].str.casefold().eq(selected) | flows["asylum"].str.casefold().eq(selected)]
    if year_from is not None:
        flows = flows.loc[flows["year"].ge(year_from)]
    if year_to is not None:
        flows = flows.loc[flows["year"].le(year_to)]
    if not country and year_from is None and year_to is None:
        flows = flows.iloc[0:0]
    return {
        "countries": countries,
        "years": sorted(load_overview()["year"].unique().tolist(), reverse=True),
        "records": records,
        "flows": json_records(flows),
        "fields": list(load_overview().columns),
    }


@app.get("/api/map")
def map_data(
    year: int = Query(..., ge=1900, le=2100),
    mode: Literal["origin", "asylum"] = "origin",
    country: str | None = None,
):
    history = load_history()
    rows = history.loc[history["Year"].eq(year)]
    if rows.empty:
        raise HTTPException(status_code=404, detail=f"No refugee records for {year}.")

    country = normalize_country(country) if country else None
    flows = rows.groupby(["origin", "asylum"], as_index=False)["Total"].sum()
    if country and mode == "origin":
        flows = flows.loc[flows["origin"].eq(country)]
    elif country and mode == "asylum":
        flows = flows.loc[flows["asylum"].eq(country)]

    aggregate_key = "origin" if mode == "origin" else "asylum"
    totals = rows.groupby(aggregate_key, as_index=False)["Total"].sum()
    countries = [
        {"name": str(row[aggregate_key]), "total": int(row["Total"])}
        for _, row in totals.iterrows()
    ]
    flow_records = [
        {"origin": row.origin, "asylum": row.asylum, "total": int(row.Total)}
        for row in flows.itertuples(index=False)
    ]
    return {
        "year": year,
        "mode": mode,
        "selected_country": country,
        "population_type": "Refugees",
        "total_refugees": int(rows["Total"].sum()),
        "countries": countries,
        "flows": flow_records,
        "source": "UNHCR persons of concern extract supplied with this project (refugees only)",
        "note": "Counts are recorded totals; map coordinates are country-level reference points, not individual locations or verified travel routes.",
    }


@app.get("/api/country/{country_name}")
def country_detail(
    country_name: str,
    mode: Literal["origin", "asylum"] = "origin",
    year: int | None = Query(default=None, ge=1900, le=2100),
):
    name = normalize_country(country_name)
    history = load_history()
    key = "origin" if mode == "origin" else "asylum"
    rows = history.loc[history[key].eq(name)]
    if rows.empty:
        raise HTTPException(status_code=404, detail=f"No refugee records found for {name}.")
    annual = rows.groupby("Year", as_index=False)["Total"].sum().sort_values("Year")
    route_key = "asylum" if mode == "origin" else "origin"
    routes = rows.loc[rows["Year"].eq(year)] if year is not None else rows
    top_routes = routes.groupby(route_key, as_index=False)["Total"].sum().nlargest(5, "Total")
    return {
        "country": name,
        "mode": mode,
        "year": year,
        "total_refugees": int(rows.loc[rows["Year"].eq(year), "Total"].sum()) if year is not None else int(rows["Total"].sum()),
        "annual": [{"year": int(row.Year), "total": int(row.Total)} for row in annual.itertuples(index=False)],
        "top_routes": [{"country": str(row[route_key]), "total": int(row["Total"])} for _, row in top_routes.iterrows()],
        "source": "data/refugees_history.csv",
    }


@lru_cache(maxsize=1)
def load_bundle():
    if not MODEL_PATH.exists():
        raise RuntimeError(f"Trained model not found: {MODEL_PATH}. Run: python train_model.py")
    pair, conf, _ = load_inputs()
    return {"model": joblib.load(MODEL_PATH)["model"], "pair": pair, "conf": conf, "bytype": load_by_type(), "surge": joblib.load(ROOT / "surge_model.joblib"),
            "hosts": sorted(pair.loc[pair.year.eq(LAST) & pair.refugees.gt(0), "asylum"].unique().tolist())}


def compute_forecast(country: str, start_year: int, years: int, conflict_type: str | None, conflict_level: float) -> dict:
    country = normalize_country(country)
    country = {"Democratic Republic of the Congo": "DRC", "Dem. Rep. of the Congo": "DRC"}.get(country, country)
    try:
        st = load_bundle()
    except (RuntimeError, FileNotFoundError, KeyError, ValueError) as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    if country not in st["hosts"]:
        raise HTTPException(status_code=404, detail=f"No forecast available for {country}. Modeled hosts: {', '.join(st['hosts'])}.")
    overrides = None
    if conflict_type:
        known = sorted(st["bytype"]["event_type"].unique())
        if conflict_type not in known:
            raise HTTPException(status_code=400, detail=f"Unknown conflict_type. Choose one of: {', '.join(known)}.")
        overrides = scenario_overrides(st["bytype"], st["conf"], conflict_type, conflict_level)
    results = forecast_pairs(st["model"], st["pair"], st["conf"], start_year - LAST - 1 + years, overrides)
    predictions, by_origin = [], []
    for year, frame in results.items():
        if year < start_year:
            continue
        sub = frame.loc[frame["asylum"].eq(country)]
        predictions.append({"year": year, "total": int(round(sub["predicted"].sum())), "kind": "prediction"})
        if not by_origin:
            by_origin = [{"origin": r.origin, "total": int(round(r.predicted)), "last_observed": int(r.last_observed)}
                         for r in sub[sub.last_observed.gt(0)].sort_values("predicted", ascending=False).itertuples()]
    sr = surge_risk(st["surge"], st["pair"], st["conf"], overrides)
    sr = sr[sr.asylum.eq(country)].sort_values("p", ascending=False)
    order = {"Low": 0, "Medium": 1, "High": 2}
    hist = st["surge"]["tier_history"]
    host_tier = max(sr.tier, key=order.get) if len(sr) else None
    surge_block = {
        "year": LAST + 1, "host_tier": host_tier,
        "by_origin": [{"origin": r.origin, "tier": r.tier} for r in sr.itertuples()],
        "note": (f"A pair counts as surging if it grows 25%+ and 5,000+ people in a year. In past tests, pairs rated {host_tier} surged "
                 f"{hist[host_tier]['surge_rate_pct']:g}% of the time (average pair: about 8%).") if host_tier else "No pair here is big enough to rate.",
    }
    last_total = int(st["pair"].loc[st["pair"].year.eq(LAST) & st["pair"].asylum.eq(country), "refugees"].sum())
    return {
        "country": country,
        "modeled_population": "refugees living in the host country (from the 11 other project countries), by origin",
        "input_basis": (f"{LAST} conflict and asylum-seeker data" if not conflict_type else
                        f"{LAST} data with {conflict_type} set to level {conflict_level:g}/100 of each origin country's own history"),
        "observed_through": LAST,
        "last_observed_total": last_total,
        "scenario": None if not overrides else {"type": conflict_type, "level": conflict_level, "origins": {o["origin"]: overrides[o["origin"]][2] for o in by_origin[:5] if o["origin"] in overrides}},
        "predictions": predictions,
        "surge_risk": surge_block,
        "by_origin": by_origin,
        "source": "model.joblib trained on UNHCR and ACLED data, 2000-2025",
        "caveat": "Scenario estimate from past patterns, not an observed count. Backtests show it only matches 'same as last year'; conflict types are not predictive on their own.",
    }


def first_future_year() -> int:
    return max(LAST + 1, date.today().year + 1)


def compute_origin_prediction(body: OriginScenarioIn) -> dict:
    start_year = body.start_year or first_future_year()
    if start_year < first_future_year():
        raise HTTPException(status_code=400, detail=f"Choose a future year starting from {first_future_year()}.")
    if start_year + body.years - 1 > MAX_FORECAST_YEAR:
        raise HTTPException(status_code=400, detail=f"The projection cannot extend beyond {MAX_FORECAST_YEAR}.")

    origin = normalize_country(body.origin)
    origin = {"Democratic Republic of the Congo": "DRC", "Dem. Rep. of the Congo": "DRC"}.get(origin, origin)
    if body.destinations is not None and body.destination:
        raise HTTPException(status_code=400, detail="Choose either destinations or the legacy destination field, not both.")
    requested_destinations = body.destinations if body.destinations is not None else ([body.destination] if body.destination else None)
    try:
        bundle = load_bundle()
    except (RuntimeError, FileNotFoundError, KeyError, ValueError) as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    if origin not in set(bundle["pair"].origin):
        raise HTTPException(status_code=404, detail=f"No model for origin {origin}.")
    all_destinations = requested_destinations is None
    available_hosts = set(bundle["hosts"])
    if all_destinations:
        selected_destinations = sorted(available_hosts)
    else:
        aliases = {"Democratic Republic of the Congo": "DRC", "Dem. Rep. of the Congo": "DRC"}
        selected_destinations = list(dict.fromkeys(
            aliases.get(normalize_country(country), normalize_country(country))
            for country in requested_destinations
        ))
        unknown = [country for country in selected_destinations if country not in available_hosts]
        if unknown:
            raise HTTPException(status_code=404, detail=f"No forecast available for destination(s): {', '.join(unknown)}.")
    destination_set = set(selected_destinations)

    overrides = total_conflict_overrides(bundle["conf"], body.conflict_intensity)
    selected_override = {origin: overrides[origin]} if origin in overrides else None
    projection_steps = start_year - LAST - 1 + body.years
    forecasts = forecast_pairs(bundle["model"], bundle["pair"], bundle["conf"], projection_steps, selected_override)
    annual = []
    for year in range(start_year, start_year + body.years):
        frame = forecasts[year]
        origin_rows = frame.loc[
            frame["origin"].eq(origin) & frame["asylum"].isin(destination_set)
        ].sort_values("predicted", ascending=False)
        destinations = [
            {"country": row.asylum, "total": int(round(row.predicted)), "last_observed": int(round(row.last_observed))}
            for row in origin_rows.itertuples(index=False)
        ]
        result = {
            "year": year,
            "origin_total": int(round(origin_rows["predicted"].sum())),
            "destinations": destinations,
            "host_outlooks": [],
        }
        for destination in selected_destinations:
            host_rows = frame.loc[frame["asylum"].eq(destination)].sort_values("predicted", ascending=False)
            route = host_rows.loc[host_rows["origin"].eq(origin)]
            host_outlook = {
                "country": destination,
                "destination_total": int(round(host_rows["predicted"].sum())),
                "selected_flow": int(round(route["predicted"].sum())),
                "destination_origins": [
                    {"country": row.origin, "total": int(round(row.predicted))}
                    for row in host_rows.head(5).itertuples(index=False)
                ],
            }
            result["host_outlooks"].append(host_outlook)
        if len(selected_destinations) == 1:
            result.update({key: value for key, value in result["host_outlooks"][0].items() if key != "country"})
        annual.append(result)

    return {
        "origin": origin,
        "destination": selected_destinations[0] if len(selected_destinations) == 1 and not all_destinations else None,
        "selected_destinations": selected_destinations,
        "all_destinations": all_destinations,
        "start_year": start_year,
        "years": body.years,
        "conflict_intensity": body.conflict_intensity,
        "trained_through": LAST,
        "projection_note": (
            f"The model uses data through {LAST}. Forecasts start in {start_year}; "
            "any intervening year is modeled internally and is not shown as observed data."
        ),
        "annual": annual,
    }


# ---------------------------------------------------------------- accounts, forecast (login needed), saved searches
class RegisterIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=80)
    email: str = Field(max_length=200)
    password: str = Field(min_length=8, max_length=72)
    confirm_password: str = Field(min_length=8, max_length=72)


class LoginIn(BaseModel):
    email: str
    password: str


class SearchIn(BaseModel):
    country: str
    conflict_type: str | None = None
    conflict_level: float = Field(50.0, ge=0, le=100)
    cost_per_person_usd: float = Field(350.0, ge=0, le=1_000_000)
    people_per_unit: int = Field(20000, ge=1, le=100_000_000)
    title: str | None = Field(None, max_length=120)


class OriginScenarioIn(BaseModel):
    origin: str = Field(min_length=1, max_length=100)
    destination: str | None = Field(None, max_length=100)
    destinations: list[str] | None = Field(None, min_length=1, max_length=12)
    start_year: int | None = Field(None, ge=LAST + 1, le=MAX_FORECAST_YEAR)
    years: int = Field(3, ge=1, le=10)
    conflict_intensity: int = Field(5, ge=1, le=10)
    ipc_phase: int = Field(3, ge=1, le=5)
    title: str | None = Field(None, max_length=120)


class ContactIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=1, max_length=200)
    subject: str = Field(min_length=1, max_length=120)
    message: str = Field(min_length=1, max_length=4000)
    website: str = ""

    @field_validator("name", "email", "subject", "message", "website", mode="before")
    @classmethod
    def remove_control_characters(cls, value):
        if isinstance(value, str):
            return "".join(char for char in value if unicodedata.category(char) != "Cc").strip()
        return value

    @field_validator("email")
    @classmethod
    def valid_email(cls, value: str) -> str:
        if not EMAIL_RE.fullmatch(value):
            raise ValueError("Enter a valid email address.")
        return value


def _take_contact_slot(client_ip: str) -> bool:
    now = time.monotonic()
    with _contact_attempts_lock:
        attempts = _contact_attempts[client_ip]
        while attempts and now - attempts[0] >= CONTACT_RATE_WINDOW_SECONDS:
            attempts.popleft()
        if len(attempts) >= CONTACT_RATE_LIMIT:
            return False
        attempts.append(now)
        return True


def _send_contact_email(contact: ContactIn) -> None:
    host = os.environ.get("SMTP_HOST")
    port = os.environ.get("SMTP_PORT")
    username = os.environ.get("SMTP_USER")
    password = os.environ.get("SMTP_PASSWORD")
    recipient = os.environ.get("CONTACT_TO_EMAIL")
    if not all((host, port, username, password, recipient)):
        return

    try:
        email = EmailMessage()
        email["Subject"] = f"EARLIER contact: {contact.subject}"
        email["From"] = username
        email["To"] = recipient
        email["Reply-To"] = contact.email
        email.set_content(
            f"Name: {contact.name}\nEmail: {contact.email}\n\n{contact.message}"
        )
        with smtplib.SMTP(host, int(port), timeout=10) as smtp:
            smtp.ehlo()
            smtp.starttls(context=ssl.create_default_context())
            smtp.ehlo()
            smtp.login(username, password)
            smtp.send_message(email)
    except Exception:
        logger.exception("Could not send contact notification email")


@app.post("/api/contact", status_code=201)
def submit_contact(body: ContactIn, request: Request, background_tasks: BackgroundTasks):
    if body.website:
        return {"ok": True}

    client_ip = request.client.host if request.client else "unknown"
    if not _take_contact_slot(client_ip):
        raise HTTPException(
            status_code=429,
            detail="Too many messages from your connection. Please try again in an hour.",
        )

    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """INSERT INTO contact_messages (name, email, subject, message)
               VALUES (%s, %s, %s, %s)""",
            (body.name, body.email, body.subject, body.message),
        )

    if all(os.environ.get(key) for key in ("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "CONTACT_TO_EMAIL")):
        background_tasks.add_task(_send_contact_email, body)
    return {"ok": True}


def session_for(user: dict) -> dict:
    return {"token": make_token(user["user_id"]), "user": {"name": user["full_name"], "email": user["email"], "role": user.get("role", "user")}}


@app.post("/api/auth/register", status_code=201)
def register(body: RegisterIn):
    email = body.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=422, detail="Enter a valid email address.")
    full_name = body.full_name.strip()
    if not full_name:
        raise HTTPException(status_code=422, detail="Enter your full name.")
    if body.password != body.confirm_password:
        raise HTTPException(status_code=422, detail="Passwords do not match.")
    if len(body.password.encode("utf-8")) > 72:
        raise HTTPException(status_code=422, detail="Password must be no more than 72 bytes when encoded as UTF-8.")
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """INSERT INTO users (email, full_name, password_hash)
               VALUES (%s, %s, %s)
               ON CONFLICT (email) DO NOTHING
               RETURNING user_id, email, full_name""",
            (email, full_name, hash_password(body.password)),
        )
        user = cur.fetchone()
        if not user:
            raise HTTPException(status_code=409, detail="An account with that email already exists. Try logging in.")
        return session_for(user)


@app.post("/api/auth/login")
def login(body: LoginIn):
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("SELECT user_id, email, full_name, password_hash, role, is_active FROM users WHERE email = %s", (body.email.strip().lower(),))
        user = cur.fetchone()
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if not user["is_active"]:
        raise HTTPException(status_code=403, detail="This account is currently disabled. Contact an administrator.")
    return session_for(user)


@app.get("/api/auth/me")
def me(user: dict = Depends(current_user)):
    return {"name": user["full_name"], "email": user["email"], "role": user["role"], "user_id": user["user_id"]}


class ProfileUpdateIn(BaseModel):
    full_name: str = Field(min_length=1, max_length=80)


class PasswordUpdateIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=72)
    new_password: str = Field(min_length=8, max_length=72)


class AdminUserUpdateIn(BaseModel):
    role: Literal["user", "admin"] | None = None
    is_active: bool | None = None


@app.patch("/api/auth/profile")
def update_profile(body: ProfileUpdateIn, user: dict = Depends(current_user)):
    full_name = body.full_name.strip()
    if not full_name:
        raise HTTPException(status_code=422, detail="Enter your name.")
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("UPDATE users SET full_name = %s WHERE user_id = %s RETURNING full_name, email, role, user_id",
                    (full_name, user["user_id"]))
        updated = cur.fetchone()
    return {"name": updated["full_name"], "email": updated["email"], "role": updated["role"], "user_id": updated["user_id"]}


@app.post("/api/auth/password")
def update_password(body: PasswordUpdateIn, user: dict = Depends(current_user)):
    if len(body.new_password.encode("utf-8")) > 72:
        raise HTTPException(status_code=422, detail="Password must be no more than 72 bytes when encoded as UTF-8.")
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("SELECT password_hash FROM users WHERE user_id = %s", (user["user_id"],))
        saved = cur.fetchone()
        if not saved or not verify_password(body.current_password, saved["password_hash"]):
            raise HTTPException(status_code=400, detail="Current password is incorrect.")
        cur.execute("UPDATE users SET password_hash = %s WHERE user_id = %s", (hash_password(body.new_password), user["user_id"]))
    return {"ok": True}


@app.get("/api/admin/users")
def admin_list_users(user: dict = Depends(admin_user)):
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("""SELECT user_id, email, full_name, role, is_active, created_at
                       FROM users ORDER BY created_at DESC, user_id DESC""")
        users = [{**row, "created_at": row["created_at"].isoformat()} for row in cur.fetchall()]
    return {
        "users": users,
        "total": len(users),
        "active": sum(1 for row in users if row["is_active"]),
        "admins": sum(1 for row in users if row["role"] == "admin"),
    }


@app.patch("/api/admin/users/{target_user_id}")
def admin_update_user(target_user_id: int, body: AdminUserUpdateIn, user: dict = Depends(admin_user)):
    if body.role is None and body.is_active is None:
        raise HTTPException(status_code=422, detail="Provide a role or active-status change.")
    if target_user_id == user["user_id"] and (body.role == "user" or body.is_active is False):
        raise HTTPException(status_code=400, detail="You cannot remove your own administrator access or disable your account.")
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("SELECT user_id, role, is_active FROM users WHERE user_id = %s FOR UPDATE", (target_user_id,))
        target = cur.fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="User not found.")
        demotes_last_active_admin = (
            target["role"] == "admin" and target["is_active"]
            and (body.role == "user" or body.is_active is False)
        )
        if demotes_last_active_admin:
            cur.execute("SELECT count(*) AS count FROM users WHERE role = 'admin' AND is_active = TRUE")
            if cur.fetchone()["count"] <= 1:
                raise HTTPException(status_code=400, detail="The last active administrator cannot be demoted or disabled.")
        role = body.role if body.role is not None else target["role"]
        is_active = body.is_active if body.is_active is not None else target["is_active"]
        cur.execute("""UPDATE users SET role = %s, is_active = %s
                       WHERE user_id = %s
                       RETURNING user_id, email, full_name, role, is_active, created_at""",
                    (role, is_active, target_user_id))
        updated = cur.fetchone()
    updated["created_at"] = updated["created_at"].isoformat()
    return updated


@app.get("/api/forecast")
def forecast(
    country: str,
    start_year: int = Query(LAST + 1, ge=LAST + 1, le=2035),
    years: int = Query(3, ge=1, le=10),
    conflict_type: str | None = Query(None),
    conflict_level: float = Query(50.0, ge=0.0, le=100.0),
    user: dict = Depends(current_user),
):
    return compute_forecast(country, start_year, years, conflict_type, conflict_level)


@app.get("/api/prediction-options")
def prediction_options(user: dict = Depends(current_user)):
    try:
        bundle = load_bundle()
    except (RuntimeError, FileNotFoundError, KeyError, ValueError) as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return {
        "origins": sorted(set(bundle["pair"].origin)),
        "destinations": bundle["hosts"],
        "first_future_year": first_future_year(),
        "max_forecast_year": MAX_FORECAST_YEAR,
        "trained_through": LAST,
    }


@app.post("/api/predictions")
def run_unified_prediction(body: OriginScenarioIn, user: dict = Depends(current_user)):
    return compute_origin_prediction(body)


@app.post("/api/searches", status_code=201)
def save_search(body: SearchIn, user: dict = Depends(current_user)):
    # The server re-runs the forecast, so what is saved is what the model really produced.
    f = compute_forecast(body.country, LAST + 1, 3, body.conflict_type or None, body.conflict_level)
    tiers = {s["origin"]: s["tier"] for s in f["surge_risk"]["by_origin"]}
    title = (body.title or "").strip() or f"{f['country']} · {f['predictions'][0]['year']}-{f['predictions'][-1]['year']}"
    with get_conn() as conn, conn.cursor() as cur:
        host_id = lookup_id(cur, "countries", "country_id", f["country"])
        type_id = lookup_id(cur, "conflict_types", "conflict_type_id", body.conflict_type) if body.conflict_type else None
        cur.execute(
            """INSERT INTO saved_searches (user_id, host_country_id, conflict_type_id, conflict_level, cost_per_person_usd,
                   people_per_unit, title, data_year) VALUES (%s,%s,%s,%s,%s,%s,%s,%s) RETURNING search_id""",
            (user["user_id"], host_id, type_id, round(body.conflict_level) if type_id else None, body.cost_per_person_usd,
             body.people_per_unit, title, f["observed_through"]))
        sid = cur.fetchone()["search_id"]
        for p in f["predictions"]:
            cur.execute("INSERT INTO search_forecast_years VALUES (%s,%s,%s)", (sid, p["year"], p["total"]))
        for o in f["by_origin"]:
            oid = lookup_id(cur, "countries", "country_id", o["origin"])
            cur.execute("INSERT INTO search_origin_results VALUES (%s,%s,%s,%s,%s)",
                        (sid, oid, o["total"], o["last_observed"], tiers.get(o["origin"])))
    return {"search_id": sid, "title": title}


@app.get("/api/searches")
def list_searches(user: dict = Depends(current_user)):
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """SELECT s.search_id, s.title, h.name AS host, t.name AS conflict_type, s.conflict_level, s.created_at,
                      (SELECT predicted_total FROM search_forecast_years y WHERE y.search_id = s.search_id ORDER BY forecast_year LIMIT 1) AS first_year_total
               FROM saved_searches s JOIN countries h ON h.country_id = s.host_country_id
               LEFT JOIN conflict_types t ON t.conflict_type_id = s.conflict_type_id
               WHERE s.user_id = %s ORDER BY s.created_at DESC""", (user["user_id"],))
        return {"searches": [{**r, "created_at": r["created_at"].isoformat()} for r in cur.fetchall()]}


@app.get("/api/searches/{search_id}")
def get_search(search_id: int, user: dict = Depends(current_user)):
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """SELECT s.*, h.name AS host, t.name AS conflict_type FROM saved_searches s
               JOIN countries h ON h.country_id = s.host_country_id
               LEFT JOIN conflict_types t ON t.conflict_type_id = s.conflict_type_id
               WHERE s.search_id = %s AND s.user_id = %s""", (search_id, user["user_id"]))
        s = cur.fetchone()
        if not s:
            raise HTTPException(status_code=404, detail="Saved search not found.")
        cur.execute("SELECT forecast_year AS year, predicted_total AS total FROM search_forecast_years WHERE search_id = %s ORDER BY forecast_year", (search_id,))
        years = cur.fetchall()
        cur.execute(
            """SELECT c.name AS origin, r.predicted_total AS total, r.last_observed, r.surge_tier AS tier
               FROM search_origin_results r JOIN countries c ON c.country_id = r.origin_country_id
               WHERE r.search_id = %s ORDER BY r.predicted_total DESC""", (search_id,))
        origins = cur.fetchall()
    order = {"Low": 0, "Medium": 1, "High": 2}
    rated = [o["tier"] for o in origins if o["tier"]]
    host_tier = max(rated, key=order.get) if rated else None
    hist = load_bundle()["surge"]["tier_history"]
    cost, per = float(s["cost_per_person_usd"]), s["people_per_unit"]
    return {
        "search_id": s["search_id"], "title": s["title"], "host": s["host"], "created_at": s["created_at"].isoformat(),
        "data_year": s["data_year"], "last_observed_total": sum(o["last_observed"] for o in origins),
        "conflict_type": s["conflict_type"], "conflict_level": s["conflict_level"],
        "cost_per_person_usd": cost, "people_per_unit": per,
        "years": [{**y, "cost_usd": round(y["total"] * cost), "capacity_units": -(-y["total"] // per)} for y in years],
        "origins": origins, "host_tier": host_tier,
        "host_tier_note": (f"Pairs rated {host_tier} surged {hist[host_tier]['surge_rate_pct']:g}% of the time in past tests (average pair: about 8%)." if host_tier else None),
        "caveat": "Scenario estimate from past patterns, not an observed count. Exact totals are about as accurate as 'same as last year'; the surge rating is better than guessing but is a warning, not a promise.",
        "sources": "UNHCR (refugees, asylum-seekers), ACLED (conflict), 2000-2025",
    }


@app.delete("/api/searches/{search_id}", status_code=204)
def delete_search(search_id: int, user: dict = Depends(current_user)):
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM saved_searches WHERE search_id = %s AND user_id = %s", (search_id, user["user_id"]))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Saved search not found.")


@app.post("/api/origin-scenarios", status_code=201)
def save_origin_scenario(body: OriginScenarioIn, user: dict = Depends(current_user)):
    report = compute_origin_prediction(body)
    if report["all_destinations"]:
        destination_label = "all destinations"
    elif len(report["selected_destinations"]) == 1:
        destination_label = report["selected_destinations"][0]
    else:
        destination_label = f"{len(report['selected_destinations'])} destinations"
    title = (body.title or "").strip() or (
        f"{report['origin']} to {destination_label} · "
        f"{report['start_year']}-{report['annual'][-1]['year']}"
    )
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """INSERT INTO saved_origin_scenarios
                   (user_id, origin_country, conflict_intensity, ipc_phase, title, report)
               VALUES (%s, %s, %s, %s, %s, %s)
               RETURNING scenario_id, created_at""",
            (user["user_id"], report["origin"], body.conflict_intensity, body.ipc_phase, title, Jsonb(report)),
        )
        saved = cur.fetchone()
    return {"scenario_id": saved["scenario_id"], "title": title, "created_at": saved["created_at"].isoformat()}


@app.get("/api/origin-scenarios")
def list_origin_scenarios(user: dict = Depends(current_user)):
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """SELECT scenario_id, origin_country, conflict_intensity, ipc_phase, title, report, created_at
               FROM saved_origin_scenarios WHERE user_id = %s
               ORDER BY created_at DESC""",
            (user["user_id"],),
        )
        rows = cur.fetchall()
    return {
        "scenarios": [
            {
                "scenario_id": row["scenario_id"],
                "origin": row["origin_country"],
                "conflict_intensity": row["conflict_intensity"],
                "ipc_phase": row["ipc_phase"],
                "title": row["title"],
                "destination": row["report"].get("destination"),
                "selected_destinations": row["report"].get(
                    "selected_destinations",
                    [row["report"]["destination"]] if row["report"].get("destination") else [],
                ),
                "all_destinations": row["report"].get("all_destinations", not row["report"].get("destination")),
                "start_year": row["report"].get("start_year", row["report"].get("year")),
                "first_year_total": (row["report"].get("annual") or [{"origin_total": row["report"].get("arrivals_mid", 0)}])[0]["origin_total"],
                "created_at": row["created_at"].isoformat(),
            }
            for row in rows
        ]
    }


@app.get("/api/origin-scenarios/{scenario_id}")
def get_origin_scenario(scenario_id: int, user: dict = Depends(current_user)):
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute(
            """SELECT scenario_id, origin_country, conflict_intensity, ipc_phase, title, report, created_at
               FROM saved_origin_scenarios WHERE scenario_id = %s AND user_id = %s""",
            (scenario_id, user["user_id"]),
        )
        row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Saved origin scenario not found.")
    return {
        "scenario_id": row["scenario_id"],
        "origin": row["origin_country"],
        "conflict_intensity": row["conflict_intensity"],
        "ipc_phase": row["ipc_phase"],
        "title": row["title"],
        "report": row["report"],
        "created_at": row["created_at"].isoformat(),
    }


@app.delete("/api/origin-scenarios/{scenario_id}", status_code=204)
def delete_origin_scenario(scenario_id: int, user: dict = Depends(current_user)):
    with get_conn() as conn, conn.cursor() as cur:
        cur.execute("DELETE FROM saved_origin_scenarios WHERE scenario_id = %s AND user_id = %s", (scenario_id, user["user_id"]))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Saved origin scenario not found.")


# ---------------------------------------------------------------- homepage "Our Data" what-if (public, no login)
import json  # noqa: E402
import math  # noqa: E402


class PredictIn(BaseModel):
    origin: str
    conflict_intensity: int = Field(5, ge=1, le=10)
    ipc_phase: int = Field(3, ge=1, le=5)   # accepted so the UI contract is stable; the current model does not use food insecurity


def wilson(k: int, n: int, z: float = 1.0) -> tuple[float, float]:
    """~68% Wilson interval for a historical rate k/n."""
    if n == 0:
        return 0.0, 1.0
    p = k / n
    d = 1 + z * z / n
    centre = (p + z * z / (2 * n)) / d
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return max(0.0, centre - half), min(1.0, centre + half)


@lru_cache(maxsize=256)
def _predict_cached(origin: str, intensity: int) -> str:
    st = load_bundle()
    pair, conf = st["pair"], st["conf"]
    band = json.load(open(ROOT / "model_report.json"))["error_log_total"]["FINAL (momentum + conflict + asylum-seekers)"]
    lo_f, hi_f = math.exp(-band), math.exp(band)
    order = {"Low": 0, "Medium": 1, "High": 2}
    hist = st["surge"]["tier_history"]

    def run(overrides):
        fc = forecast_pairs(st["model"], pair, conf, 1, overrides)[LAST + 1]
        fc = fc[(fc.origin == origin) & (fc.last_observed > 0)].sort_values("predicted", ascending=False)
        sr = surge_risk(st["surge"], pair, conf, overrides)
        sr = sr[sr.origin == origin]
        tier = max(sr.tier, key=order.get) if len(sr) else None
        return fc, sr, tier

    ov = {origin: total_conflict_overrides(conf, intensity)[origin]}
    fc, sr, tier = run(ov)
    base_fc, _, base_tier = run(None)

    def prob(t):
        if t is None:
            return None, None, None
        h = hist[t]
        lo, hi = wilson(h["surges"], h["pairs"])
        return h["surge_rate_pct"] / 100, lo, hi

    p, plo, phi = prob(tier)
    bp, _, _ = prob(base_tier)
    tiers = {r.asylum: r.tier for r in sr.itertuples()}
    mid = float(fc.predicted.sum())
    last_total = float(fc.last_observed.sum())
    split = [{"asylum": r.asylum, "share": float(r.predicted / mid) if mid else 0.0, "low": round(r.predicted * lo_f),
              "mid": round(r.predicted), "high": round(r.predicted * hi_f), "last_observed": round(r.last_observed),
              "tier": tiers.get(r.asylum)} for r in fc.itertuples()]
    return json.dumps({
        "origin": origin, "year": LAST + 1, "conflict_intensity": intensity,
        "today_intensity": today_intensity(conf, origin),
        "surge_tier": tier, "surge_prob": p, "surge_prob_low": plo, "surge_prob_high": phi,
        "arrivals_low": round(mid * lo_f), "arrivals_mid": round(mid), "arrivals_high": round(mid * hi_f),
        "last_observed_total": round(last_total), "host_split": split,
        "baseline": {"arrivals_mid": round(float(base_fc.predicted.sum())), "surge_tier": base_tier, "surge_prob": bp},
        "inputs_used": {"conflict_intensity": True, "ipc_phase": False},
        "semantics": {
            "arrivals_*": "refugees hosted next year (a running total), not new arrivals; low/high is the typical error band from backtests (about 1 standard error)",
            "surge_prob": "how often pairs with this rating surged (25%+ and 5,000+ people in a year) in past tests; the range is a 68% interval on that rate",
        },
    })


@app.post("/api/predict")
def predict(body: PredictIn):
    origin = normalize_country(body.origin)
    origin = {"Democratic Republic of the Congo": "DRC", "Dem. Rep. of the Congo": "DRC"}.get(origin, origin)
    try:
        st = load_bundle()
    except (RuntimeError, FileNotFoundError, KeyError, ValueError) as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    if origin not in set(st["pair"].origin):
        raise HTTPException(status_code=404, detail=f"No model for origin {origin}. Choose one of: {', '.join(sorted(set(st['pair'].origin)))}.")
    return json.loads(_predict_cached(origin, body.conflict_intensity))
