-- Prospective results are recorded only after a fixture is marked finished with a complete score.
CREATE TABLE IF NOT EXISTS correct_score_performance (
  forecast_id TEXT PRIMARY KEY REFERENCES correct_score_forecasts(id) ON DELETE CASCADE,
  fixture_id TEXT NOT NULL REFERENCES fixtures(id) ON DELETE CASCADE,
  model_version TEXT NOT NULL,
  actual_home_goals INTEGER NOT NULL CHECK (actual_home_goals >= 0),
  actual_away_goals INTEGER NOT NULL CHECK (actual_away_goals >= 0),
  top1_hit INTEGER NOT NULL CHECK (top1_hit IN (0, 1)),
  top3_hit INTEGER NOT NULL CHECK (top3_hit IN (0, 1)),
  top5_hit INTEGER NOT NULL CHECK (top5_hit IN (0, 1)),
  settled_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (fixture_id, model_version)
);
CREATE INDEX IF NOT EXISTS idx_correct_score_performance_settled
  ON correct_score_performance (settled_at, model_version);
