CREATE TABLE IF NOT EXISTS godmode_prediction_autopsies (
  id TEXT PRIMARY KEY,
  godmode_forecast_id TEXT NOT NULL UNIQUE REFERENCES godmode_forecasts(id) ON DELETE RESTRICT,
  evaluation_id TEXT NOT NULL UNIQUE REFERENCES godmode_forecast_evaluations(id) ON DELETE RESTRICT,
  generated_at TEXT NOT NULL,
  outcome_assessment TEXT NOT NULL CHECK (outcome_assessment IN ('correct', 'incorrect')),
  evidence_json TEXT NOT NULL,
  possible_error_sources_json TEXT NOT NULL,
  unresolved_questions_json TEXT NOT NULL,
  uncertainty_consistency TEXT NOT NULL CHECK (uncertainty_consistency IN ('consistent', 'not_assessed')),
  report_status TEXT NOT NULL DEFAULT 'research' CHECK (report_status IN ('research', 'retired')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_godmode_autopsies_forecast ON godmode_prediction_autopsies (godmode_forecast_id, generated_at);

CREATE TRIGGER IF NOT EXISTS godmode_autopsies_immutable_update
BEFORE UPDATE ON godmode_prediction_autopsies
BEGIN
  SELECT RAISE(ABORT, 'godmode autopsies are immutable');
END;

CREATE TRIGGER IF NOT EXISTS godmode_autopsies_immutable_delete
BEFORE DELETE ON godmode_prediction_autopsies
BEGIN
  SELECT RAISE(ABORT, 'godmode autopsies are immutable');
END;
