CREATE TABLE IF NOT EXISTS godmode_confidence_assessments (
  id TEXT PRIMARY KEY,
  godmode_forecast_id TEXT NOT NULL UNIQUE REFERENCES godmode_forecasts(id) ON DELETE RESTRICT,
  generated_at TEXT NOT NULL,
  probability_confidence REAL NOT NULL CHECK (probability_confidence >= 0 AND probability_confidence <= 1),
  reliability_score REAL NOT NULL CHECK (reliability_score >= 0 AND reliability_score <= 1),
  uncertainty_score REAL NOT NULL CHECK (uncertainty_score >= 0 AND uncertainty_score <= 1),
  calibration_status TEXT NOT NULL CHECK (calibration_status IN ('insufficient_sample', 'evaluation_only', 'calibrated')),
  reliability_status TEXT NOT NULL CHECK (reliability_status IN ('provisional', 'supported', 'unsupported')),
  metrics_json TEXT NOT NULL,
  missing_information_json TEXT NOT NULL,
  report_status TEXT NOT NULL DEFAULT 'research' CHECK (report_status IN ('research', 'retired')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_godmode_confidence_forecast ON godmode_confidence_assessments (godmode_forecast_id, generated_at);

CREATE TRIGGER IF NOT EXISTS godmode_confidence_immutable_update
BEFORE UPDATE ON godmode_confidence_assessments
BEGIN
  SELECT RAISE(ABORT, 'godmode confidence assessments are immutable');
END;

CREATE TRIGGER IF NOT EXISTS godmode_confidence_immutable_delete
BEFORE DELETE ON godmode_confidence_assessments
BEGIN
  SELECT RAISE(ABORT, 'godmode confidence assessments are immutable');
END;
