export const PLATFORM = "NEOBET";
export const EXISTING_MODEL = { id: "football-elo-poisson-dirichlet-shadow-0-2-0", name: "rolling-goal-rate-elo-poisson-dirichlet-shadow", version: "0.2.0", family: "preserved_existing", requirements: "scores, dates, teams", status: "preserved" };
export const NEOBET_MODELS = [
  { id: "neobet-xgboost-score-history-1-0-0", name: "neobet-xgboost-score-history", version: "1.0.0", family: "gradient_boosted_stumps", requirements: "scores, dates, teams" },
  { id: "neobet-lightgbm-score-history-1-0-0", name: "neobet-lightgbm-score-history", version: "1.0.0", family: "leafwise_binned_boosting", requirements: "scores, dates, teams" },
  { id: "neobet-catboost-ordered-history-1-0-0", name: "neobet-catboost-ordered-history", version: "1.0.0", family: "ordered_target_statistics", requirements: "scores, dates, teams" },
  { id: "neobet-random-forest-history-1-0-0", name: "neobet-random-forest-history", version: "1.0.0", family: "bagged_threshold_trees", requirements: "scores, dates, teams" },
  { id: "neobet-bayesian-hierarchical-strength-1-0-0", name: "neobet-bayesian-hierarchical-strength", version: "1.0.0", family: "shrinkage_strength_posterior", requirements: "scores, dates, teams" },
  { id: "neobet-tcn-form-history-1-0-0", name: "neobet-tcn-form-history", version: "1.0.0", family: "causal_temporal_convolution", requirements: "ordered scores, dates, teams" },
  { id: "neobet-lstm-form-history-1-0-0", name: "neobet-lstm-form-history", version: "1.0.0", family: "recurrent_form_state", requirements: "ordered scores, dates, teams" },
  { id: "neobet-transformer-form-history-1-0-0", name: "neobet-transformer-form-history", version: "1.0.0", family: "causal_attention", requirements: "ordered scores, dates, teams" },
  { id: "neobet-bivariate-poisson-scoreline-1-0-0", name: "neobet-bivariate-poisson-scoreline", version: "1.0.0", family: "correlated_scoreline", requirements: "scores, dates, teams" },
  { id: "neobet-oos-probability-ensemble-1-0-0", name: "neobet-oos-probability-ensemble", version: "1.0.0", family: "out_of_sample_weighted_ensemble", requirements: "scores, dates, teams, walk-forward base outputs" },
];
export const ALL_NEOBET_MODELS = [EXISTING_MODEL, ...NEOBET_MODELS];
