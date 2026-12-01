"""PostgreSQL access. Set DATABASE_URL (see .env.example)."""
import os
from contextlib import contextmanager

import psycopg
from fastapi import HTTPException
from psycopg.rows import dict_row

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://postgres:postgres@localhost:5432/refugee_app")


@contextmanager
def get_conn():
    try:
        conn = psycopg.connect(DATABASE_URL, row_factory=dict_row, connect_timeout=5)
    except psycopg.OperationalError as exc:
        raise HTTPException(status_code=503, detail="Database unavailable. Check DATABASE_URL and that PostgreSQL is running.") from exc
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def lookup_id(cur, table: str, id_col: str, name: str) -> int:
    """Return the id of a lookup row, creating it if it is new."""
    cur.execute(f"INSERT INTO {table} (name) VALUES (%s) ON CONFLICT (name) DO NOTHING", (name,))
    cur.execute(f"SELECT {id_col} FROM {table} WHERE name = %s", (name,))
    return cur.fetchone()[id_col]
