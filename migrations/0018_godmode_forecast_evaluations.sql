CREATE TABLE IF NOT EXISTS godmode_forecast_evaluations (
  id TEXT PRIMARY KEY,
  godmode_forecast_id TEXT NOT NULL UNIQUE REFERENCES godmode_forecasts(id) ON DELETE RESTRICT,
  evaluated_at TEXT NOT NULL,
  result_source TEXT NOT NULL,
  actual_outcome TEXT NOT NULL,
  predicted_outcome TEXT NOT NULL,
  accuracy INTEGER NOT NULL CHECK (accuracy IN (0, 1)),
  brier_score REAL NOT NULL CHECK (brier_score >= 0),
  log_loss REAL NOT NULL CHECK (log_loss >= 0),
  sample_population TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_godmode_evaluations_forecast ON godmode_forecast_evaluations (godmode_forecast_id, evaluated_at);

CREATE TRIGGER IF NOT EXISTS godmode_evaluations_immutable_update
BEFORE UPDATE ON godmode_forecast_evaluations
BEGIN
  SELECT RAISE(ABORT, 'godmode evaluations are immutable');
END;

CREATE TRIGGER IF NOT EXISTS godmode_evaluations_immutable_delete
BEFORE DELETE ON godmode_forecast_evaluations
BEGIN
  SELECT RAISE(ABORT, 'godmode evaluations are immutable');
END;
