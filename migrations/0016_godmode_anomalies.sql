CREATE TABLE IF NOT EXISTS godmode_anomalies (
  id TEXT PRIMARY KEY,
  godmode_forecast_id TEXT NOT NULL UNIQUE REFERENCES godmode_forecasts(id) ON DELETE RESTRICT,
  generated_at TEXT NOT NULL,
  flags_json TEXT NOT NULL,
  evidence_json TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('none', 'info', 'warning', 'critical')),
  suspicious INTEGER NOT NULL DEFAULT 0 CHECK (suspicious = 0),
  report_status TEXT NOT NULL DEFAULT 'research' CHECK (report_status IN ('research', 'retired')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_godmode_anomalies_forecast ON godmode_anomalies (godmode_forecast_id, generated_at);

CREATE TRIGGER IF NOT EXISTS godmode_anomalies_immutable_update
BEFORE UPDATE ON godmode_anomalies
BEGIN
  SELECT RAISE(ABORT, 'godmode anomalies are immutable');
END;

CREATE TRIGGER IF NOT EXISTS godmode_anomalies_immutable_delete
BEFORE DELETE ON godmode_anomalies
BEGIN
  SELECT RAISE(ABORT, 'godmode anomalies are immutable');
END;
