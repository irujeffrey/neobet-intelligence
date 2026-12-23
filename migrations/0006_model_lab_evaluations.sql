CREATE TABLE IF NOT EXISTS model_lab_evaluations (
  platform TEXT NOT NULL CHECK (platform IN ('NEOBET', 'KAIRO')),
  model_id TEXT NOT NULL,
  model_name TEXT NOT NULL,
  version TEXT NOT NULL,
  sample_size INTEGER NOT NULL DEFAULT 0,
  accuracy REAL,
  brier REAL,
  log_loss REAL,
  ece REAL,
  eligible_competitions INTEGER NOT NULL DEFAULT 0,
  skipped_competitions INTEGER NOT NULL DEFAULT 0,
  by_outcome_json TEXT NOT NULL DEFAULT '{}',
  generated_at TEXT NOT NULL,
  PRIMARY KEY (platform, model_id, generated_at)
);

CREATE INDEX IF NOT EXISTS idx_model_lab_evaluations_latest
  ON model_lab_evaluations (platform, model_id, generated_at DESC);
