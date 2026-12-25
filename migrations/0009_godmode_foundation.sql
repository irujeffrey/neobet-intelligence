CREATE TABLE IF NOT EXISTS godmode_model_registry (
  id TEXT PRIMARY KEY,
  sport TEXT NOT NULL CHECK (sport IN ('football', 'basketball')),
  model_name TEXT NOT NULL,
  version TEXT NOT NULL,
  family TEXT NOT NULL,
  implementation_status TEXT NOT NULL CHECK (implementation_status IN ('planned', 'experimental', 'retired')),
  calibration_status TEXT NOT NULL CHECK (calibration_status IN ('uncalibrated', 'calibrated', 'retired')),
  status TEXT NOT NULL DEFAULT 'experimental' CHECK (status IN ('experimental', 'retired')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (sport, model_name, version)
);

CREATE TABLE IF NOT EXISTS godmode_runs (
  id TEXT PRIMARY KEY,
  run_type TEXT NOT NULL CHECK (run_type IN ('forecast', 'evaluation', 'monitor', 'audit')),
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL CHECK (status IN ('running', 'succeeded', 'failed', 'skipped')),
  details_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS godmode_forecasts (
  id TEXT PRIMARY KEY,
  fixture_id TEXT NOT NULL,
  sport TEXT NOT NULL CHECK (sport IN ('football', 'basketball')),
  competition TEXT,
  model_id TEXT NOT NULL REFERENCES godmode_model_registry(id),
  prediction_timestamp TEXT NOT NULL,
  kickoff_timestamp TEXT NOT NULL,
  data_snapshot_ref TEXT NOT NULL,
  probabilities_json TEXT NOT NULL,
  uncertainty_json TEXT,
  decision TEXT NOT NULL DEFAULT 'NO BET' CHECK (decision = 'NO BET'),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status = 'draft'),
  calibrated INTEGER NOT NULL DEFAULT 0 CHECK (calibrated = 0),
  evaluation_status TEXT NOT NULL DEFAULT 'pending' CHECK (evaluation_status IN ('pending', 'settled', 'void')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_godmode_forecasts_fixture ON godmode_forecasts (fixture_id, prediction_timestamp);
CREATE INDEX IF NOT EXISTS idx_godmode_forecasts_sport_kickoff ON godmode_forecasts (sport, kickoff_timestamp);
CREATE INDEX IF NOT EXISTS idx_godmode_runs_type_time ON godmode_runs (run_type, started_at);

CREATE TRIGGER IF NOT EXISTS godmode_forecasts_immutable_update
BEFORE UPDATE ON godmode_forecasts
BEGIN
  SELECT RAISE(ABORT, 'godmode forecasts are immutable');
END;

CREATE TRIGGER IF NOT EXISTS godmode_forecasts_immutable_delete
BEFORE DELETE ON godmode_forecasts
BEGIN
  SELECT RAISE(ABORT, 'godmode forecasts are immutable');
END;
