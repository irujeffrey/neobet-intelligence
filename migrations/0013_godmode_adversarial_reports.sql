CREATE TABLE IF NOT EXISTS godmode_adversarial_reports (
  id TEXT PRIMARY KEY,
  godmode_forecast_id TEXT NOT NULL UNIQUE REFERENCES godmode_forecasts(id) ON DELETE RESTRICT,
  generated_at TEXT NOT NULL,
  supporting_evidence_json TEXT NOT NULL,
  contradictory_evidence_json TEXT NOT NULL,
  uncertainty_json TEXT NOT NULL,
  missing_information_json TEXT NOT NULL,
  report_status TEXT NOT NULL DEFAULT 'research' CHECK (report_status IN ('research', 'retired')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_godmode_adversarial_forecast ON godmode_adversarial_reports (godmode_forecast_id, generated_at);

CREATE TRIGGER IF NOT EXISTS godmode_adversarial_immutable_update
BEFORE UPDATE ON godmode_adversarial_reports
BEGIN
  SELECT RAISE(ABORT, 'godmode adversarial reports are immutable');
END;

CREATE TRIGGER IF NOT EXISTS godmode_adversarial_immutable_delete
BEFORE DELETE ON godmode_adversarial_reports
BEGIN
  SELECT RAISE(ABORT, 'godmode adversarial reports are immutable');
END;
