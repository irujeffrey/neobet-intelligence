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
