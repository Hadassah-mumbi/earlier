"""Creates the tables. Usage: set DATABASE_URL, create the empty database once (createdb refugee_app), then:
    python scripts/init_db.py"""
import os
import sys
from pathlib import Path
import psycopg

url = os.environ.get("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/refugee_app")
sql = (Path(__file__).resolve().parents[1] / "db" / "schema.sql").read_text()
try:
    with psycopg.connect(url, connect_timeout=5) as conn:
        conn.execute(sql)
except psycopg.OperationalError as exc:
    sys.exit(f"Could not connect: {exc}\nCheck DATABASE_URL, and create the database first:  createdb refugee_app")
print("Database ready: users, roles, countries, conflict_types, saved_searches, saved_origin_scenarios, search_forecast_years, search_origin_results, contact_messages")
