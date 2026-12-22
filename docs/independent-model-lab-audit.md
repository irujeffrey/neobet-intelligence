# Independent football model-lab audit

## Scope

NeoBet and KAIRO each have an isolated registry containing the preserved production-shadow model plus ten experimental engines. Both platforms read only verified raw historical match results and scheduled football fixtures. Neither platform reads the other platform's predictions.

The preserved models remain unchanged:

- NeoBet: `rolling-goal-rate-elo-poisson-dirichlet-shadow` v0.2.0
- KAIRO: `kairo-dixon-coles-elo-challenger-1-0-1` v1.0.1

## Data and validation policy

- Target-day and future results are excluded from every pre-match feature set.
- Evaluation uses chronological latest-season holdouts; same-day and future rows are excluded.
- Metrics include accuracy, multiclass Brier score, log loss, ECE calibration error, selected-outcome counts and competition coverage.
- Model-lab rows are immutable inserts keyed by platform, model, fixture and selection, with a reproducible raw-history snapshot reference.
- Every generated row is `draft`, `no_bet`, and `calibrated=0`. No workflow publishes or approves a pick.

## Model-family implementation notes

The repository does not have licensed or installed training dependencies for proprietary gradient-boosting packages, GPU neural networks, player event feeds, tracking data, or lineup data. No such data or dependency was fabricated. The named candidate families are therefore implemented as deterministic, reproducible score-history equivalents with explicit family identities:

- NeoBet tree families use distinct boosted-stump, leafwise-binned, ordered-statistic and bagged-threshold transforms.
- NeoBet Bayesian, causal-convolution, recurrent-state, causal-attention and correlated-scoreline engines use separate mathematical transforms over ordered team score history.
- NeoBet's dynamic ensemble learns inverse Brier-loss weights from walk-forward base predictions made strictly before each validation match. It uses a bounded 120-row recent validation window and caches only by the raw-history date range plus target date; it does not use arbitrary probability weights or future rows.
- KAIRO uses separate Bayesian, Markov, Gaussian-similarity, negative-binomial, Skellam, latent-regime, graph-strength, temporal-fusion, hazard and regime-mixture transforms.

These are experimental research implementations, not claims that external XGBoost, LightGBM, CatBoost, TCN, LSTM, Transformer, GNN or TIF-Net libraries were trained. Any promotion would require independent prospective evidence, calibration and governance approval.

## Production evidence

The model-lab workflow is ordered as migration, independent generation, remote D1 persistence, safeguard verification, and separate NeoBet/KAIRO evaluation. It uses a concurrency group to prevent overlapping runs and triggers only after a successful historical import. The public registry endpoint exposes each platform separately; published predictions remain empty while model-lab rows remain draft-only.

The 30-match prospective experiment is outside the model-lab tables and was not modified.
