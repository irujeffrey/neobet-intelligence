CREATE TABLE IF NOT EXISTS godmode_scenario_simulations (
  id TEXT PRIMARY KEY,
  godmode_forecast_id TEXT NOT NULL UNIQUE REFERENCES godmode_forecasts(id) ON DELETE RESTRICT,
  generated_at TEXT NOT NULL,
  simulation_count INTEGER NOT NULL CHECK (simulation_count > 0),
  random_seed TEXT NOT NULL,
  outcome_distribution_json TEXT NOT NULL,
  sensitivity_json TEXT NOT NULL,
  favourite_flip_conditions_json TEXT NOT NULL,
  report_status TEXT NOT NULL DEFAULT 'research' CHECK (report_status IN ('research', 'retired')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_godmode_simulations_forecast ON godmode_scenario_simulations (godmode_forecast_id, generated_at);

CREATE TRIGGER IF NOT EXISTS godmode_simulations_immutable_update
BEFORE UPDATE ON godmode_scenario_simulations
BEGIN
  SELECT RAISE(ABORT, 'godmode simulations are immutable');
END;

CREATE TRIGGER IF NOT EXISTS godmode_simulations_immutable_delete
BEFORE DELETE ON godmode_scenario_simulations
BEGIN
  SELECT RAISE(ABORT, 'godmode simulations are immutable');
END;
