-- Version 1. Numbers are a snapshot of the domain, not authoritative country data.
-- Unsigned 64-bit quantities use decimal TEXT so seeds above INT64_MAX survive.
CREATE TABLE save_meta (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    seed TEXT NOT NULL,
    month TEXT NOT NULL
) STRICT;

CREATE TABLE countries (
    ordinal INTEGER PRIMARY KEY CHECK (ordinal >= 0),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    profile INTEGER NOT NULL CHECK (profile BETWEEN 0 AND 3),
    population TEXT NOT NULL,
    treasury REAL NOT NULL CHECK (treasury >= 0),
    economic_stability REAL NOT NULL CHECK (economic_stability BETWEEN 0 AND 100),
    fiscal_sustainability REAL NOT NULL CHECK (fiscal_sustainability BETWEEN 0 AND 100),
    living_conditions REAL NOT NULL CHECK (living_conditions BETWEEN 0 AND 100),
    public_health REAL NOT NULL CHECK (public_health BETWEEN 0 AND 100),
    public_safety REAL NOT NULL CHECK (public_safety BETWEEN 0 AND 100),
    social_cohesion REAL NOT NULL CHECK (social_cohesion BETWEEN 0 AND 100),
    governability REAL NOT NULL CHECK (governability BETWEEN 0 AND 100),
    workforce_basic REAL NOT NULL CHECK (workforce_basic BETWEEN 0 AND 1),
    workforce_technical REAL NOT NULL CHECK (workforce_technical BETWEEN 0 AND 1),
    workforce_higher REAL NOT NULL CHECK (workforce_higher BETWEEN 0 AND 1)
) STRICT;

CREATE TABLE diplomatic_memory (
    ordinal INTEGER PRIMARY KEY CHECK (ordinal >= 0),
    event_id TEXT NOT NULL UNIQUE,
    actor TEXT NOT NULL,
    target TEXT NOT NULL,
    scope TEXT NOT NULL CHECK (scope IN ('state', 'government', 'leader')),
    kind TEXT NOT NULL,
    month TEXT NOT NULL,
    severity INTEGER NOT NULL CHECK (severity BETWEEN -100 AND 100),
    ongoing INTEGER NOT NULL CHECK (ongoing IN (0, 1)),
    leader_id TEXT NOT NULL
) STRICT;

PRAGMA application_id = 1095715121; -- ASCII AOI1
PRAGMA user_version = 1;
