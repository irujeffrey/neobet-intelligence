CREATE TABLE IF NOT EXISTS model_lab_score_distributions (
  platform TEXT NOT NULL CHECK (platform IN ('NEOBET', 'KAIRO')),
  model_id TEXT NOT NULL,
  fixture_id TEXT NOT NULL,
  score_distribution_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (platform, model_id, fixture_id)
);

CREATE INDEX IF NOT EXISTS idx_model_lab_score_distributions_fixture
  ON model_lab_score_distributions (platform, fixture_id);
