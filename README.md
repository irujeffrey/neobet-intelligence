# NeoBet Intelligence

Responsive, zero-dependency website foundation for transparent football and basketball analysis. Provider sync is prepared for football-data.org and API Ninjas. The Best Picks page shows current football model forecasts as unverified output with NO BET labels. They are not approved betting picks; the public predictions API remains limited to approved, published records.

## GitHub-based validation

No local preview or test command is required. GitHub Actions checks JavaScript syntax and confirms the homepage, stylesheet, and JavaScript asset respond. Provider sync and remote D1 import also run on GitHub-hosted runners.

The historical football-results workflow refreshes OpenFootball results daily at 05:00 Lagos time (04:00 UTC). One guarded GitHub Actions pipeline imports and verifies remote D1 history, evaluates every discovered competition, generates shadow forecasts, persists them, and verifies that every resulting row is draft, NO BET, and uncalibrated. Evaluation remains private and never publishes picks or removes NO BET safeguards.

## Basketball cross-season evaluation

The **Evaluate NeoBet NBA cross-season model** workflow downloads BoxScore Lab NBA team-game CSVs on the GitHub runner, pairs each game's two team rows, and evaluates an Elo probability baseline across complete seasons. It uses 2022-23 as a warm-up, selects Elo settings using only 2023-24, fits a single probability temperature on 2024-25, then reports tuned and fixed-reference Elo plus a home-win-rate baseline on the untouched 2025-26 season. Ratings update only after all games on a date and regress toward the league mean between seasons. The ongoing 2026-27 season is excluded. The workflow summary includes Brier score, log loss, accuracy, and ECE; a 90-day JSON artifact contains detailed calibration bins and the tuning record.

The source CSVs are published by [BoxScore Lab](https://www.boxscorelab.com/downloads/) under CC BY 4.0. Reports include attribution and retrieval date. The evaluation is NBA-only, score-history-only, and not evidence of betting value or approval for public picks. WNBA and public basketball selections remain NO BET.

The **Monitor NeoBet NBA shadow forecasts** workflow runs after the daily sports sync. It stores only draft, uncalibrated, NO BET rows for eligible same-day NBA fixtures, then reports prospective settled-game metrics in GitHub Actions. It uses the fixed Elo reference as the benchmark because the tuned settings did not improve the 2025-26 held-out scores. The current-season shadow starts teams at 1500, uses earlier finished 2026-27 results only, excludes same-date results from that date's ratings, and requires good-quality fixtures with recent source updates. The Basketball page keeps its public fixture feed and daily experimental-pick board hidden by default; all public API Ninjas-derived basketball output is gated until the active plan or written permission allows third-party display: current [API Ninjas terms](https://api-ninjas.com/tos) prohibit sharing Free-plan output with third parties. Set `BASKETBALL_PUBLIC_EXPERIMENT_LICENSE` to `approved` in `wrangler.jsonc` and redeploy only when the active plan or written permission expressly allows public display. The board always labels displayed results experimental and NO BET; it reports prospective calibration metrics separately from uncalibrated probabilities.

## Independent KAIRO challenger models

The KAIRO Hybrid Model Lab contains separate football 1X2 and basketball moneyline challenger engines. These deterministic models use only completed results dated before each target fixture and are tested for same-day/future-data leakage. They are independent challengers for offline comparison only: they are uncalibrated, do not publish predictions, do not create picks, and remain NO BET. They must pass chronological out-of-sample evaluation and provider/licensing checks before any public integration.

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
- `API_USAGE.md` — usage and request accounting plan.
- `DEPLOYMENT_GUIDE.md` — initial Cloudflare publishing notes.
