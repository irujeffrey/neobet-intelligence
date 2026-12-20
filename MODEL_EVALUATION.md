# NeoBet model evaluation record

## KAIRO NBA challenger — first cross-season holdout

- **Report generated:** 2026-12-20
- **Data source:** BoxScore Lab NBA team-game results, CC BY 4.0. Attribution: BoxScore Lab, boxscorelab.com; statistics originate from NBA Stats. BoxScore Lab is not affiliated with the NBA.
- **Coverage:** Four complete NBA seasons, 2022-23 through 2025-26; 1,230 paired games per season.
- **Protocol:** 2022-23 warm-up; parameter selection on 2023-24; temperature calibration on 2024-25; untouched chronological test on 2025-26. Each date's results update ratings only for later dates.
- **KAIRO version:** 1.0.1, margin-adjusted Elo challenger. Temperature 1.4045 was fitted only on the 2024-25 validation season.
- **Scope:** NBA only. WNBA is not included. Score-history-only model; no lineups, injuries, player availability, odds, or market-value estimates.

### Untouched 2025-26 test metrics

| Model | Accuracy | Brier (lower better) | Log loss (lower better) | ECE (lower better) |
|---|---:|---:|---:|---:|
| KAIRO raw | 68.46% | 0.20716 | 0.60389 | 3.93% |
| KAIRO temperature-scaled | 68.46% | 0.20564 | 0.59797 | 3.11% |
| NeoBet tuned Elo, temperature-scaled | 67.80% | 0.21189 | 0.61296 | 3.32% |
| Fixed Elo reference, raw | 67.89% | 0.20981 | 0.60832 | 2.77% |
| Pre-test home-win-rate baseline | 55.45% | 0.24704 | 0.68721 | 0.16% |

### Interpretation

KAIRO's temperature-scaled challenger scored better than the tuned temperature-scaled NeoBet Elo on accuracy, Brier score, and log loss in this one untouched NBA season. Its ECE was also lower than the tuned temperature-scaled Elo, but higher than the fixed Elo reference. Accuracy did not change after temperature scaling, as expected for a monotonic transformation of probabilities.

This is encouraging evidence for further testing, not proof of durable superiority or betting value. The comparison contains one final held-out season; calibration and reliability can shift across seasons. The model remains experimental and **NO BET**. No KAIRO basketball forecast is approved for public display or betting use.

## Evaluation rules

- Never fit calibration, select parameters, or choose thresholds on the final test season.
- Keep same-date games together; their results must not influence predictions for other games on that date.
- Report sample sizes, source/license, season boundaries, calibration method, and limitations alongside every score.
- A better historical score does not by itself authorise public predictions. Forward monitoring, fresh-source checks, calibration review, provider permissions, and separate publication approval remain mandatory.

## KAIRO football challenger — latest-complete-season comparison

- **Report generated:** 2026-12-20
- **Source:** OpenFootball historical match results stored in remote D1; source license CC0.
- **Coverage:** 50,933 valid historical result rows across 21 discovered competitions. Thirteen competitions had enough complete double round-robin seasons to evaluate; eight were reported as insufficient rather than forced into a test.
- **Protocol:** The latest complete season available for each eligible competition was held out. Every fixture date was predicted using only results dated strictly before that date. Same-day results were excluded from all forecasts.
- **Models:** KAIRO Dixon-Coles/Poisson plus Elo challenger v1.0.1 versus NeoBet Model Labs v0.2.0 raw 65% Poisson/35% Elo output, before its separate calibration stage. A rolling competition outcome-frequency baseline was also scored.
- **Calibration:** Neither model was calibrated in this comparison. No forecast was published.

### Weighted results across 4,394 held-out matches

| Metric | KAIRO | NeoBet Model Labs raw | Better result |
|---|---:|---:|---|
| Accuracy | 50.50% | 50.36% | KAIRO, narrowly |
| Multiclass Brier | 0.60091 | 0.60087 | NeoBet, narrowly |
| Log loss | 1.00516 | 1.00549 | KAIRO, narrowly |
| Mean ECE | 2.75% | 2.82% | KAIRO, narrowly |

KAIRO had the better Brier score in 8 of 13 competitions, better log loss in 9 of 13, better mean ECE in 7 of 13, and better accuracy in 6 of 13. The weighted aggregate differences are very small: this is evidence of broadly comparable raw performance, not proof that KAIRO is superior.

### Historical coverage caveat

The held-out season is not equally recent in every competition. Available complete test seasons ranged from 2020-21 for some leagues to 2025-26 for others. J1 League, Russian Premier League, and Süper Lig were evaluated on 2020/21; Austrian Bundesliga on 2023-24; Ligue 1 and Eredivisie on 2024-25; the remaining evaluated competitions mainly on 2025-26. Older holdouts must not be presented as current-season performance.

KAIRO remains an uncalibrated research challenger and **NO BET**. Forward monitoring, recent data coverage, calibration on separate validation periods, and additional untouched tests are required before any publication decision.
