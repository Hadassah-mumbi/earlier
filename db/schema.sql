-- Refugee Flow Atlas: PostgreSQL schema (3NF). Run with: python scripts/init_db.py
-- Every non-key column depends on its table's key only; countries and conflict types are lookup tables,
-- and anything that can be computed (host totals, risk tier, cost, capacity units) is NOT stored.

CREATE TABLE IF NOT EXISTS users (
    user_id        SERIAL PRIMARY KEY,
    email          TEXT        NOT NULL UNIQUE,
    full_name      TEXT        NOT NULL,
    password_hash  TEXT        NOT NULL,
    role           TEXT        NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
    is_active      BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
DO $$ BEGIN
    ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('user', 'admin'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS countries (
    country_id  SERIAL PRIMARY KEY,
    name        TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS conflict_types (
    conflict_type_id  SERIAL PRIMARY KEY,
    name              TEXT NOT NULL UNIQUE
);

-- One saved forecast: who ran it, for which host country, with which what-if and cost assumptions.
CREATE TABLE IF NOT EXISTS saved_searches (
    search_id            SERIAL PRIMARY KEY,
    user_id              INTEGER  NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    host_country_id      INTEGER  NOT NULL REFERENCES countries(country_id),
    conflict_type_id     INTEGER  REFERENCES conflict_types(conflict_type_id),   -- NULL = conflict as today
    conflict_level       SMALLINT CHECK (conflict_level BETWEEN 0 AND 100),
    cost_per_person_usd  NUMERIC(10,2) NOT NULL CHECK (cost_per_person_usd >= 0),
    people_per_unit      INTEGER  NOT NULL CHECK (people_per_unit > 0),
    title                TEXT     NOT NULL,
    data_year            SMALLINT NOT NULL,              -- last year of real data the forecast started from
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((conflict_type_id IS NULL) = (conflict_level IS NULL))
);
CREATE INDEX IF NOT EXISTS idx_saved_searches_user ON saved_searches(user_id, created_at DESC);

-- Origin-led what-if scenarios from the homepage model, saved with their complete report.
CREATE TABLE IF NOT EXISTS saved_origin_scenarios (
    scenario_id        SERIAL PRIMARY KEY,
    user_id            INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    origin_country     TEXT NOT NULL,
    conflict_intensity SMALLINT NOT NULL CHECK (conflict_intensity BETWEEN 1 AND 10),
    ipc_phase          SMALLINT NOT NULL CHECK (ipc_phase BETWEEN 1 AND 5),
    title              TEXT NOT NULL,
    report             JSONB NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_origin_scenarios_user ON saved_origin_scenarios(user_id, created_at DESC);

-- Forecast total for the host country, per forecast year.
CREATE TABLE IF NOT EXISTS search_forecast_years (
    search_id        INTEGER  NOT NULL REFERENCES saved_searches(search_id) ON DELETE CASCADE,
    forecast_year    SMALLINT NOT NULL,
    predicted_total  BIGINT   NOT NULL,
    PRIMARY KEY (search_id, forecast_year)
);

-- First-forecast-year result for each origin country (with its surge-risk tier where one is rated).
CREATE TABLE IF NOT EXISTS search_origin_results (
    search_id         INTEGER NOT NULL REFERENCES saved_searches(search_id) ON DELETE CASCADE,
    origin_country_id INTEGER NOT NULL REFERENCES countries(country_id),
    predicted_total   BIGINT  NOT NULL,
    last_observed     BIGINT  NOT NULL,
    surge_tier        TEXT CHECK (surge_tier IN ('Low', 'Medium', 'High')),
    PRIMARY KEY (search_id, origin_country_id)
);

CREATE TABLE IF NOT EXISTS contact_messages (
    message_id SERIAL PRIMARY KEY,
    name       TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
    email      TEXT NOT NULL CHECK (char_length(email) <= 200),
    subject    TEXT NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 120),
    message    TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 4000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
