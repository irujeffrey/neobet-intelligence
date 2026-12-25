CREATE TABLE IF NOT EXISTS godmode_match_intelligence (
  id TEXT PRIMARY KEY,
  godmode_forecast_id TEXT NOT NULL UNIQUE REFERENCES godmode_forecasts(id) ON DELETE RESTRICT,
  fixture_id TEXT NOT NULL,
  generated_at TEXT NOT NULL,
  verified_facts_json TEXT NOT NULL,
  statistical_estimates_json TEXT NOT NULL,
  model_assumptions_json TEXT NOT NULL,
  missing_information_json TEXT NOT NULL,
  data_quality TEXT NOT NULL CHECK (data_quality IN ('good', 'fair', 'poor', 'unavailable')),
  report_status TEXT NOT NULL DEFAULT 'research' CHECK (report_status IN ('research', 'retired')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_godmode_intelligence_fixture ON godmode_match_intelligence (fixture_id, generated_at);

CREATE TRIGGER IF NOT EXISTS godmode_intelligence_immutable_update
BEFORE UPDATE ON godmode_match_intelligence
BEGIN
  SELECT RAISE(ABORT, 'godmode match intelligence is immutable');
END;

CREATE TRIGGER IF NOT EXISTS godmode_intelligence_immutable_delete
BEFORE DELETE ON godmode_match_intelligence
BEGIN
  SELECT RAISE(ABORT, 'godmode match intelligence is immutable');
END;
