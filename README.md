# NeoBet Intelligence

Responsive, zero-dependency website foundation for transparent football and basketball analysis. Provider sync is prepared for football-data.org and API Ninjas. The Best Picks page shows current football model forecasts as unverified output with NO BET labels. They are not approved betting picks; the public predictions API remains limited to approved, published records.

## GitHub-based validation

No local preview or test command is required. GitHub Actions checks JavaScript syntax and confirms the homepage, stylesheet, and JavaScript asset respond. Provider sync and remote D1 import also run on GitHub-hosted runners.

The historical football-results workflow refreshes OpenFootball results daily at 00:00 Lagos time (23:00 UTC on the previous day). One guarded GitHub Actions pipeline imports and verifies remote D1 history, evaluates every discovered competition, generates shadow forecasts, persists them, and verifies that every resulting row is draft, NO BET, and uncalibrated. Evaluation remains private and never publishes picks or removes NO BET safeguards.

## Basketball cross-season evaluation

The **Evaluate NeoBet KAIRO challengers** workflow also runs the NBA cross-season comparison. It downloads BoxScore Lab NBA team-game CSVs on the GitHub runner, pairs each game's two team rows, uses 2022-23 as a warm-up, selects NeoBet Elo settings only on 2023-24, fits separate NeoBet and KAIRO temperature scalers only on 2024-25, and scores both on the untouched 2025-26 season. KAIRO margin-adjusted Elo is compared with tuned/fixed NeoBet Elo and a pre-test home-win-rate baseline. Ratings update only after all games on a date; the ongoing 2026-27 season is excluded. Reports include Brier score, log loss, accuracy, ECE, calibration bins, and the tuning record. This is an offline evaluation only; it never creates or publishes picks.

The source CSVs are published by [BoxScore Lab](https://www.boxscorelab.com/downloads/) under CC BY 4.0. Reports include attribution and retrieval date. The evaluation is NBA-only, score-history-only, and not evidence of betting value or approval for public picks. WNBA and public basketball selections remain NO BET.

The **Monitor NeoBet NBA shadow forecasts** workflow runs after the daily sports sync. It stores only draft, uncalibrated, NO BET rows for eligible same-day NBA fixtures, then reports prospective settled-game metrics in GitHub Actions. It uses the fixed Elo reference as the benchmark because the tuned settings did not improve the 2025-26 held-out scores. The current-season shadow starts teams at 1500, uses earlier finished 2026-27 results only, excludes same-date results from that date's ratings, and requires good-quality fixtures with recent source updates. The Basketball page keeps its public fixture feed and daily experimental-pick board hidden by default; all public API Ninjas-derived basketball output is gated until the active plan or written permission allows third-party display: current [API Ninjas terms](https://api-ninjas.com/tos) prohibit sharing Free-plan output with third parties. Set `BASKETBALL_PUBLIC_EXPERIMENT_LICENSE` to `approved` in `wrangler.jsonc` and redeploy only when the active plan or written permission expressly allows public display. The board always labels displayed results experimental and NO BET; it reports prospective calibration metrics separately from uncalibrated probabilities.

## Independent KAIRO challenger models

The KAIRO Hybrid Model Lab contains separate football 1X2 and basketball moneyline challenger engines. Version 1.0.1 validates calendar dates, rejects invalid/identical team identities, and guards against sparse-goal numerical failures. The manual **Evaluate NeoBet KAIRO challengers** workflow runs a latest-complete-season chronological football holdout per competition and a licensed BoxScore Lab CC BY 4.0 NBA cross-season comparison. Reports compare KAIRO with explicit statistical/Elo baselines using accuracy, Brier score, log loss, and calibration error where available. Same-day results are excluded from each forecast. KAIRO remains uncalibrated, does not publish predictions or create picks, and remains NO BET; evaluation alone cannot approve public integration.

## Certainty system

The shared `window.NeoBet.getCertainty(prediction)` function in `public/src/app.js` uses calibrated model probability and a common set of bands for both sports. It returns grey `NO BET` when probability is missing or invalid, calibration is absent, data quality is not good, required odds are stale, or model uncertainty is over the current 0.20 threshold. Probability is never treated as model confidence or betting value.

## Deployment foundation

`wrangler.jsonc` points Cloudflare Workers Static Assets at `public/` and binds the existing D1 database. Provider keys belong only in the GitHub Actions secrets `API_NINJAS_API_KEY` and `FOOTBALL_DATA_TOKEN`. The current provider approval is for a no-ad site; never place credentials in frontend files.

Main-branch changes deploy automatically after the **Validate NeoBet website** workflow succeeds. The **Deploy NeoBet to Cloudflare** workflow can also be started manually.

## Database setup

The D1 schema is versioned in `migrations/`. The GitHub-hosted **Sync NeoBet sports data** workflow fetches licensed provider records and imports them into D1. The public API exposes fixtures and sync status. Its predictions endpoint returns only approved, published records; the Best Picks page separately displays unverified football forecasts, all marked NO BET.

The current football shadow model is version `0.2.0`: a 65% recency-weighted goal-rate Poisson model blended with a 35% time-ordered Elo signal, followed by regularized Dirichlet recalibration. It uses only completed scores available before each target match; lineups, injuries, odds, and post-kickoff information are deliberately excluded. The model remains draft-only, uncalibrated for publication, and NO BET.

Every football competition now receives a shadow model profile. Competitions with insufficient history use a clearly labelled fallback league-prior model; they remain unverified and NO BET until their own history supports calibration.

## Project notes

- `DEVELOPMENT_STATUS.md` — current implementation status and next stage.
- `DECISIONS.md` — architecture decisions.
- `PROVIDER_LICENSING.md` — provider permission register.
- `MODEL_EVALUATION.md` — chronological model evaluation results and publication gates.
- `API_USAGE.md` — usage and request accounting plan.
- `DEPLOYMENT_GUIDE.md` — initial Cloudflare publishing notes.
