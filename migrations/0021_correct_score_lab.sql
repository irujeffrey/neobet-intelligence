-- Isolated correct-score research records. Existing prediction tables and approvals remain untouched.
CREATE TABLE IF NOT EXISTS correct_score_forecasts (
  id TEXT PRIMARY KEY,
  fixture_id TEXT NOT NULL REFERENCES fixtures(id) ON DELETE CASCADE,
  model_version TEXT NOT NULL,
  expected_home_goals REAL,
  expected_away_goals REAL,
  rho REAL,
  training_rows INTEGER NOT NULL DEFAULT 0,
  score_distribution_json TEXT NOT NULL,
  top_scorelines_json TEXT NOT NULL,
  decision TEXT NOT NULL DEFAULT 'no_bet' CHECK (decision = 'no_bet'),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status = 'draft'),
  input_cutoff TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (fixture_id, model_version)
);
CREATE INDEX IF NOT EXISTS idx_correct_score_forecasts_fixture
  ON correct_score_forecasts (fixture_id, created_at);
