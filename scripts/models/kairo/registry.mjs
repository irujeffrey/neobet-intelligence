export const PLATFORM = "KAIRO";
export const EXISTING_MODEL = { id: "kairo-dixon-coles-elo-challenger-1-0-1", name: "kairo-dixon-coles-elo-challenger-1-0-1", version: "1.0.1", family: "preserved_existing", requirements: "scores, dates, teams", status: "preserved" };
export const KAIRO_MODELS = [
  { id: "kairo-bayesian-dynamic-strength-1-0-0", name: "kairo-bayesian-dynamic-strength", version: "1.0.0", family: "dynamic_bayesian_update", requirements: "scores, dates, teams" },
  { id: "kairo-markov-outcome-chain-1-0-0", name: "kairo-markov-outcome-chain", version: "1.0.0", family: "outcome_transition_chain", requirements: "ordered outcomes, dates, teams" },
  { id: "kairo-gaussian-process-team-similarity-1-0-0", name: "kairo-gaussian-process-team-similarity", version: "1.0.0", family: "rbf_team_similarity", requirements: "scores, dates, teams" },
  { id: "kairo-negative-binomial-goals-1-0-0", name: "kairo-negative-binomial-goals", version: "1.0.0", family: "overdispersed_goals", requirements: "scores, dates, teams" },
  { id: "kairo-skellam-goal-difference-1-0-0", name: "kairo-skellam-goal-difference", version: "1.0.0", family: "goal_difference_distribution", requirements: "scores, dates, teams" },
  { id: "kairo-hidden-markov-scoring-regime-1-0-0", name: "kairo-hidden-markov-scoring-regime", version: "1.0.0", family: "latent_scoring_regimes", requirements: "ordered scores, dates, teams" },
  { id: "kairo-graph-team-strength-1-0-0", name: "kairo-graph-team-strength", version: "1.0.0", family: "match_graph_propagation", requirements: "scores, dates, teams" },
  { id: "kairo-temporal-fusion-history-1-0-0", name: "kairo-temporal-fusion-history", version: "1.0.0", family: "gated_temporal_fusion", requirements: "ordered scores, dates, teams" },
  { id: "kairo-survival-match-hazard-1-0-0", name: "kairo-survival-match-hazard", version: "1.0.0", family: "outcome_hazard", requirements: "scores, dates, teams" },
  { id: "kairo-regime-switching-probability-1-0-0", name: "kairo-regime-switching-probability", version: "1.0.0", family: "mixture_regimes", requirements: "scores, dates, teams" },
];
export const ALL_KAIRO_MODELS = [EXISTING_MODEL, ...KAIRO_MODELS];
