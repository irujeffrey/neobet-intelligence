-- One immutable Picks of the Day snapshot per Africa/Lagos calendar date.
CREATE TABLE IF NOT EXISTS daily_picks (
  pick_date TEXT PRIMARY KEY,
  sport TEXT NOT NULL CHECK (sport IN ('football', 'basketball')),
  fixture_id TEXT REFERENCES fixtures(id) ON DELETE RESTRICT,
  market TEXT NOT NULL,
  selection TEXT,
  selection_label TEXT,
  probability REAL CHECK (probability IS NULL OR (probability >= 0 AND probability <= 1)),
  margin REAL CHECK (margin IS NULL OR (margin >= 0 AND margin <= 1)),
  competition TEXT,
  home_team TEXT,
  away_team TEXT,
  scheduled_at TEXT,
  model_name TEXT,
  model_version TEXT,
  prediction_created_at TEXT,
  status TEXT NOT NULL CHECK (status IN ('pick', 'no_pick')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (
    (status = 'no_pick' AND fixture_id IS NULL AND selection IS NULL) OR
    (status = 'pick' AND fixture_id IS NOT NULL AND selection IS NOT NULL AND selection_label IS NOT NULL)
  )
);
CREATE INDEX IF NOT EXISTS idx_daily_picks_fixture ON daily_picks(fixture_id);

CREATE TRIGGER IF NOT EXISTS daily_picks_are_immutable
BEFORE UPDATE ON daily_picks
BEGIN
  SELECT RAISE(ABORT, 'Daily Picks of the Day are immutable');
END;
CREATE TRIGGER IF NOT EXISTS daily_picks_cannot_be_deleted
BEFORE DELETE ON daily_picks
BEGIN
  SELECT RAISE(ABORT, 'Daily Picks of the Day cannot be deleted');
END;
