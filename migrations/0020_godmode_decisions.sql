CREATE TABLE IF NOT EXISTS godmode_decisions (
  id TEXT PRIMARY KEY,
  godmode_forecast_id TEXT NOT NULL UNIQUE REFERENCES godmode_forecasts(id) ON DELETE RESTRICT,
  generated_at TEXT NOT NULL,
  decision_label TEXT NOT NULL CHECK (decision_label = 'NO BET'),
  status TEXT NOT NULL CHECK (status = 'draft'),
  calibrated INTEGER NOT NULL DEFAULT 0 CHECK (calibrated = 0),
  decision_score REAL NOT NULL CHECK (decision_score >= 0 AND decision_score <= 1),
  confidence_tier TEXT NOT NULL CHECK (confidence_tier IN ('research_only', 'insufficient_evidence')),
  evidence_json TEXT NOT NULL,
  blockers_json TEXT NOT NULL,
  report_status TEXT NOT NULL DEFAULT 'research' CHECK (report_status IN ('research', 'retired')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_godmode_decisions_forecast ON godmode_decisions (godmode_forecast_id, generated_at);

CREATE TRIGGER IF NOT EXISTS godmode_decisions_immutable_update
BEFORE UPDATE ON godmode_decisions
BEGIN
  SELECT RAISE(ABORT, 'godmode decisions are immutable');
END;

CREATE TRIGGER IF NOT EXISTS godmode_decisions_immutable_delete
BEFORE DELETE ON godmode_decisions
BEGIN
  SELECT RAISE(ABORT, 'godmode decisions are immutable');
END;
