# NeoBet Correct Score Lab

## Purpose

Correct Score Lab is an independent, experimental football research module. It estimates a probability distribution over regulation-time scorelines; it does not guarantee an exact result and does not approve bets.

## Model v1

- Competition-specific historical results only.
- Strict pre-kickoff cutoff: rows on the target match date are excluded.
- Exponential time decay (180-day half-life by default).
- Venue-specific team attack and defence rates, shrunk toward league averages for sparse histories.
- Poisson goal marginals with a Dixon-Coles low-score dependence correction.
- Score matrix is normalized after truncation; the UI displays the five highest-probability scorelines.
- The initial rho prior is -0.04 until at least 40 training matches are available; then rho is selected by training-set likelihood over a bounded grid.

## Evaluation

The evaluator uses a fixed chronological holdout: the earliest 70% of eligible matches form the training set, and the later 30% form the untouched test set. Every test forecast uses only the earlier training period. It reports the number of actually evaluated matches, exact top-1 hit rate, Top-3 and Top-5 coverage, and mean negative log probability assigned to the actual exact score. Matches without enough prior history are excluded and remain NO BET. A future production decision must additionally require a sufficiently large prospective sample and probability calibration.

## Safeguards

- All output remains experimental and NO BET.
- No invented fixtures, scores, injuries, lineups, odds or team statistics.
- Missing/weak history fails closed.
- No public betting recommendation or automated approval.
- Historical backtests are not forward-performance guarantees.
