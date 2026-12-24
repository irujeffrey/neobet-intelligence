# Deep mathematical audit — status after verified correction batches

Audit date: 2026-12-23. This document records the mathematical audit, correction batches, and live-production verification. No 30-match prospective-experiment records were changed.

## Classification key

- **A — genuine algorithm implementation:** the advertised mathematical structure is present in code and has a reproducible estimation/prediction path.
- **B — simplified approximation:** the model has a defensible related calculation but is not the advertised algorithm.
- **C — heuristic inspired by the name:** deterministic features produce probabilities, but the named training/estimation algorithm is absent.
- **D — incomplete/nonfunctional:** required output or execution path is absent or invalid.

## NeoBet inventory

| Model | Version | Baseline class | Actual implementation | Inputs / training | Calibration | Key limitation |
|---|---:|:---:|---|---|---|---|
| rolling-goal-rate-elo-poisson-dirichlet-shadow | 0.2.0 | A* | Rolling recency-weighted goal rates, Elo, Poisson scoreline and regularized Dirichlet/temperature evaluation exist in the preserved pipeline. | Scores, dates, teams; chronological date cutoffs. | Evaluation pipeline fits calibration; public shadow rows remain uncalibrated. | Fixed configuration and preserved legacy path; not counted as a fully fitted production ML model. |
| neobet-xgboost-score-history | 1.0.0 | B | Deterministic multiclass residual-fitting gradient-boosted stump classifier with chronological samples; not the full XGBoost objective/library. | Scores, dates, teams; bounded walk-forward training window. | None. | Explicitly labelled approximation in the live registry; no XGBoost second-order objective or external library. |
| neobet-lightgbm-score-history | 1.0.0 | B | Deterministic leaf-wise residual tree learner over bounded chronological samples; not full LightGBM histogram/GOSS machinery. | Scores, dates, teams; bounded walk-forward training window. | None. | Explicitly labelled approximation in the live registry. |
| neobet-catboost-ordered-history | 1.0.0 | B | Ordered team outcome encodings are built strictly from prior rows and fitted with a bounded multiclass classifier; not full CatBoost ordered boosting. | Scores, dates, teams; bounded walk-forward training window. | None. | Explicitly labelled approximation in the live registry. |
| neobet-random-forest-history | 1.0.0 | A | Deterministic bootstrap ensemble of fitted Gini-split classification trees with random feature candidates and Laplace-smoothed leaf probabilities. | Scores, dates, teams; strict pre-target rolling feature window. | None. | Genuine forest structure, but bounded sample/window and no probability calibration. |
| neobet-bayesian-hierarchical-strength | 1.0.0 | B | Chronological team-level normal-normal shrinkage posterior with shared league hypermean/variance and pre-target team observations. | Scores, dates, teams; strict pre-target cutoff. | None. | Defensible hierarchical approximation; no MCMC/variational fit or calibrated posterior probabilities. |
| neobet-tcn-form-history | 1.0.0 | C | Causal dilated convolution over a bounded pre-target team sequence with fixed kernel weights. | Ordered scores; fixed kernels. | None. | Architecture is present, but kernels are not trained and it is not a production TCN library implementation. |
| neobet-lstm-form-history | 1.0.0 | C | Causal recurrent sequence with input/forget/output gates and cell state over pre-target team history. | Ordered scores; fixed gate weights. | None. | Architecture is present, but weights are not trained and probabilities are uncalibrated. |
| neobet-transformer-form-history | 1.0.0 | C | Causal scaled attention with query-like context, softmax weights and feed-forward projection over pre-target history. | Ordered scores; fixed attention weights. | None. | Architecture is present, but no learned multi-head parameterization or calibration. |
| neobet-bivariate-poisson-scoreline | 1.0.0 | B | Joint bivariate-Poisson scoreline with a shared latent component and finite-grid normalization; dependence is configured, not estimated. | Scores, dates, teams; fixed shared-rate clamp. | None. | Mathematically related implementation, but not a fitted bivariate-Poisson model. |
| neobet-oos-probability-ensemble | 1.0.0 | B | Inverse walk-forward Brier-loss weighting is computed from raw rows before the target date; constituent engines are the fixed approximations above. | Scores, dates, teams; bounded 120-row walk-forward window. | None. | Weighting is genuinely out-of-sample, but its constituents are not genuine advertised algorithms. |

## KAIRO inventory

| Model | Version | Baseline class | Actual implementation | Inputs / training | Calibration | Key limitation |
|---|---:|:---:|---|---|---|---|
| kairo-dixon-coles-elo-challenger-1-0-1 | 1.0.1 | A* | Dixon-Coles low-score correction, recency-weighted rates, shrinkage and time-ordered Elo blend are implemented. | Scores, dates, teams; strict pre-target cutoff. | Uncalibrated challenger by design. | Fixed rho and fixed blend are model configuration rather than fitted parameters; preserved unchanged. |
| kairo-bayesian-dynamic-strength | 1.0.0 | B | Chronological state-space update of team strength means and variances with process noise, observation variance, and uncertainty-aware output. | Scores, dates, teams; strict pre-target cutoff. | None. | Defensible dynamic Bayesian approximation, not full hierarchical estimation or calibrated posterior probabilities. |
| kairo-markov-outcome-chain | 1.0.0 | B | Chronological first-order transition matrix over home/draw/away outcome states with Laplace smoothing. | Ordered scores, dates, teams; strict pre-target cutoff. | None. | Defensible Markov approximation; no higher-order states or fitted covariates. |
| kairo-gaussian-process-team-similarity | 1.0.0 | B | RBF-kernel weighted historical outcome posterior over pre-target score-pattern observations with an effective-sample uncertainty diagnostic. | Scores, dates, teams; strict pre-target cutoff. | None. | GP-inspired kernel regression, not full GP classification with a fitted covariance posterior. |
| kairo-negative-binomial-goals | 1.0.0 | B | Independent negative-binomial goal PMFs with a finite joint score grid and normalized 1X2 aggregation; dispersion is configured from sample size, not estimated. | Scores, dates, teams; deterministic dispersion. | None. | Mathematically related implementation, but not a fitted negative-binomial model. |
| kairo-skellam-goal-difference | 1.0.0 | B | 1X2 is derived from a normalized two-Poisson score grid, whose goal difference is Skellam-distributed; rates are configured from history. | Scores, dates, teams; strict pre-target cutoff. | None. | No explicit fitted Skellam likelihood or uncertainty estimate. |
| kairo-hidden-markov-scoring-regime | 1.0.0 | B | Two-state forward filter with Laplace-smoothed transitions, low/high score emissions and posterior regime mixing, using only pre-target rows. | Ordered scores; strict pre-target cutoff. | None. | HMM approximation with fixed transition/emission priors; no fitted latent-state likelihood or calibration. |
| kairo-graph-team-strength | 1.0.0 | C | Causal pre-target Elo propagation supplies team-node strength for the match edge. | Scores, dates, teams; strict pre-target cutoff. | None. | Graph-inspired, but no explicit graph/message-passing model or learned parameters. |
| kairo-temporal-fusion-history | 1.0.0 | C | Chronological exponentially decayed form signal is fused with sample-size and team-rate features. | Ordered scores; strict pre-target cutoff. | None. | Temporal-fusion approximation with fixed gate; no learned variable-selection network or calibration. |
| kairo-survival-match-hazard | 1.0.0 | C | Competing-risk-style conversion maps home/away hazards and no-event survival mass into normalized 1X2 probabilities. | Scores, dates, teams; deterministic hazards. | None. | Hazard rates are hand-built from rates; no fitted event-time model or calibration. |
| kairo-regime-switching-probability | 1.0.0 | C | Pre-target mean/variance of total goals controls a low/high Poisson mixture and exposes the mixture weight. | Scores, dates, teams; strict pre-target cutoff. | None. | Regime approximation; no learned transition matrix or latent-state estimation. |

## Confirmed numerical and validation findings

1. All current model-lab engines return finite normalized 1X2 values on the existing unit fixtures, and the current 20-test engine suite passes.
2. The original `poisson1x2` truncation defect was corrected in commit `8f2103b`: the finite scoreline grid is renormalized and its aggregation is the returned 1X2 distribution. Regression tests cover normalization, aggregation, and extreme rates.
3. The model-lab evaluators use chronological latest-season holdouts and exclude same-day/future rows, but they do not fit calibration for the 20 new model-lab engines. Their `calibrated` field is correctly false.
4. The independent model-lab workflow is ordered migration → generation → remote D1 persistence → safeguard verification → separate NeoBet evaluation → separate KAIRO evaluation. It has non-overlapping concurrency.
5. Live production currently reports database connected/schema ready, separate 11-model registries, model-lab rows as draft/NO BET/uncalibrated, and zero published predictions.
6. The preserved 30-match prospective experiment is stored and evaluated by separate existing paths; this audit has not modified it.

## Correction batches completed

1. `8f2103b` — normalized the shared Poisson scoreline grid; 59/59 full contract tests passed; GitHub validation/deployment passed; live model-lab run `51246974137` passed.
2. `87244c7` — implemented the KAIRO negative-binomial PMF and scoreline; 60/60 full tests passed; GitHub validation/deployment passed; live run `51247822263` passed; populated D1 rows were safe.
3. `3d005a5` — implemented the NeoBet bivariate-Poisson joint scoreline; 61/61 full tests passed; GitHub validation/deployment passed; live run `51248484500` passed. Existing populated immutable rows were not overwritten, so their pre-correction score grids remain historical snapshots.
4. `7243893` — derived KAIRO Skellam output from a normalized Poisson score grid; 62/62 full tests passed; GitHub validation/deployment passed; live run `51249278198` passed; representative D1 scorelines summed to 1 and remained draft/NO BET/uncalibrated.
5. `97cf3c5`, `92bffe1`, `4b019d4`, and `bd7df9b` — replaced the NeoBet Random Forest vote heuristic with fitted bootstrap trees, then bounded and cached its training path after live performance checks; full suites passed 63/63; final live run `51253629544` passed.
6. `997aa52` and `1f6c88c` — replaced the NeoBet boosted score transform with residual-fitting gradient-boosted stumps and bounded its training path; full suites passed 64/64; final live run `51256520710` passed.
7. `dcf4a50` and `c33ccba` — made audit classifications machine-readable and exposed them through the production model registry API; GitHub validation/deployment passed and live API verification showed A/B/C statuses.
8. `4133a66` — replaced the NeoBet leafwise transform with a fitted leaf-wise residual-tree learner; 65/65 full tests passed; GitHub validation/deployment passed; live run `51258633264` passed and representative rows remained safe.
9. Local CatBoost correction batch — replaced the fixed ordered transform with ordered target encodings and a fitted multiclass classifier; 67/67 full tests passed. Live D1 verification is pending the Cloudflare free-tier row-read reset.
10. Current KAIRO Bayesian Dynamic Strength batch — replaced pseudo-count outcome rates with chronological state-space updates and uncertainty output; 69/69 full tests passed locally. Live verification will follow the next successful deployment/model-lab run.
11. Current KAIRO Markov batch — replaced outcome counts with a chronological transition matrix and pre-target state prediction; local mathematical tests added.
12. Commit `e8e1c9c` — made KAIRO HMM filtering and graph/Elo inputs strictly pre-target; 18/18 engine tests passed; GitHub validation/deployment passed.
13. Commit `51841fb` — implemented KAIRO kernel similarity, temporal decay, competing-risk hazard conversion, and history-inferred regime mixing; 19/19 then 20/20 engine tests passed; GitHub validation/deployment passed.
14. Current NeoBet Bayesian batch — replaced fixed pseudo-counts with chronological team-level normal-normal shrinkage; 20/20 engine tests passed locally; GitHub validation/deployment and independent model-lab run `51576639280` passed; live rows remained draft/NO BET/uncalibrated.

The remaining named TCN, LSTM, Transformer, Bayesian-hierarchical, Markov, GP, HMM, GNN, temporal-fusion, survival, and regime-switching engines remain explicitly classified as approximations above where their full advertised training algorithms are not present. XGBoost, LightGBM, CatBoost, bivariate Poisson, Bayesian hierarchical strength, GP kernel regression, and HMM filtering are implemented related approximations; Random Forest is classified as a genuine fitted forest. No model was silently represented as a genuine algorithm without evidence.
