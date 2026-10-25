-- Version 2. Fictional cabinet state; derived profiles/problems remain domain rules.
-- Existing v1 countries acquire vacant cabinets without changing their campaign values.
CREATE TABLE cabinet_meta (
    country_code TEXT PRIMARY KEY REFERENCES countries(code),
    revision TEXT NOT NULL
) STRICT;

CREATE TABLE cabinet_appointments (
    country_code TEXT NOT NULL REFERENCES countries(code),
    ministry INTEGER NOT NULL CHECK (ministry BETWEEN 0 AND 8),
    candidate_id TEXT NOT NULL CHECK (length(candidate_id) > 0),
    appointed_month TEXT NOT NULL,
    PRIMARY KEY(country_code, ministry)
) STRICT;

INSERT INTO cabinet_meta(country_code, revision) SELECT code, '0' FROM countries;
PRAGMA user_version = 2;
