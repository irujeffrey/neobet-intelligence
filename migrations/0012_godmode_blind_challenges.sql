CREATE TABLE IF NOT EXISTS godmode_blind_challenges (
  id TEXT PRIMARY KEY,
  godmode_forecast_id TEXT NOT NULL REFERENCES godmode_forecasts(id) ON DELETE RESTRICT,
  fixture_id TEXT NOT NULL,
  sport TEXT NOT NULL CHECK (sport IN ('football', 'basketball')),
  compared_system TEXT NOT NULL CHECK (compared_system IN ('NEOBET', 'KAIRO')),
  compared_model_id TEXT NOT NULL,
  comparison_timestamp TEXT NOT NULL,
  godmode_prediction_timestamp TEXT NOT NULL,
  compared_probability REAL CHECK (compared_probability IS NULL OR (compared_probability >= 0 AND compared_probability <= 1)),
  godmode_probability REAL CHECK (godmode_probability IS NULL OR (godmode_probability >= 0 AND godmode_probability <= 1)),
  selection TEXT NOT NULL,
  disagreement REAL,
  report_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (godmode_forecast_id, compared_system, compared_model_id, selection)
);

CREATE INDEX IF NOT EXISTS idx_godmode_challenges_fixture ON godmode_blind_challenges (fixture_id, comparison_timestamp);
CREATE INDEX IF NOT EXISTS idx_godmode_challenges_system ON godmode_blind_challenges (compared_system, compared_model_id);

CREATE TRIGGER IF NOT EXISTS godmode_challenges_immutable_update
BEFORE UPDATE ON godmode_blind_challenges
BEGIN
  SELECT RAISE(ABORT, 'godmode blind challenge records are immutable');
END;

CREATE TRIGGER IF NOT EXISTS godmode_challenges_immutable_delete
BEFORE DELETE ON godmode_blind_challenges
BEGIN
  SELECT RAISE(ABORT, 'godmode blind challenge records are immutable');
END;
