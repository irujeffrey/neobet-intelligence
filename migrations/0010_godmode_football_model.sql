INSERT OR IGNORE INTO godmode_model_registry (
  id, sport, model_name, version, family, implementation_status, calibration_status
) VALUES (
  'godmode-football-eb-poisson-1-0-0', 'football',
  'godmode-football-empirical-bayes-poisson', '1.0.0',
  'time_weighted_competition_shrunk_poisson', 'experimental', 'uncalibrated'
);
