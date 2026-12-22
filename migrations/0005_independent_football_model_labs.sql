-- Independent football model labs. Existing predictions remain untouched and
-- keep the legacy platform marker; new lab rows identify their platform and
-- reproducible historical-data cutoff explicitly.
ALTER TABLE predictions ADD COLUMN platform TEXT NOT NULL DEFAULT 'legacy'
  CHECK (platform IN ('legacy', 'NEOBET', 'KAIRO'));
ALTER TABLE predictions ADD COLUMN input_snapshot_ref TEXT;

CREATE TABLE IF NOT EXISTS neobet_model_registry (
  id TEXT PRIMARY KEY,
  model_name TEXT NOT NULL UNIQUE,
  version TEXT NOT NULL,
  family TEXT NOT NULL,
  requirements TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'experimental'
    CHECK (status IN ('experimental', 'retired')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS kairo_model_registry (
  id TEXT PRIMARY KEY,
  model_name TEXT NOT NULL UNIQUE,
  version TEXT NOT NULL,
  family TEXT NOT NULL,
  requirements TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'experimental'
    CHECK (status IN ('experimental', 'retired')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_predictions_platform_created
  ON predictions (platform, created_at);
CREATE INDEX IF NOT EXISTS idx_predictions_platform_fixture
  ON predictions (platform, fixture_id, created_at);
