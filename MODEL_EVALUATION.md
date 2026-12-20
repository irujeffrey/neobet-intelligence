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
- **Coverage:** 50,933 valid historical result rows across 21 discovered competitions. Twenty-four competitions were discovered: twelve had enough complete double round-robin seasons to evaluate, three were reported as insufficient, and nine known multi-stage or unverified formats were explicitly excluded rather than forcing partial phases into a test.
- **Protocol:** The latest complete season available for each eligible competition was held out. Every fixture date was predicted using only results dated strictly before that date. Same-day results were excluded from all forecasts.
- **Models:** KAIRO Dixon-Coles/Poisson plus Elo challenger v1.0.1 versus NeoBet Model Labs v0.2.0 raw 65% Poisson/35% Elo output, before its separate calibration stage. A rolling competition outcome-frequency baseline was also scored.
- **Calibration:** Neither model was calibrated in this comparison. No forecast was published.

### Weighted results across 4,262 held-out matches

| Metric | KAIRO | NeoBet Model Labs raw | Better result |
|---|---:|---:|---|
| Accuracy | 50.49% | 50.35% | KAIRO, narrowly |
| Multiclass Brier | 0.60121 | 0.60111 | NeoBet, narrowly |
| Log loss | 1.00553 | 1.00573 | KAIRO, narrowly |
| Mean ECE | 2.66% | 2.74% | KAIRO, narrowly |

KAIRO had the better Brier score in 7 of 12 competitions, better log loss in 8 of 12, better mean ECE in 6 of 12, and better accuracy in 6 of 12. The weighted aggregate differences are very small: this is evidence of broadly comparable raw performance, not proof that KAIRO is superior.


### Competition-level football results

| Competition | Held-out season | Matches | KAIRO Brier | NeoBet raw Brier | KAIRO log loss | NeoBet raw log loss |
|---|---:|---:|---:|---:|---:|---:|
| Austrian Bundesliga | 2023-24 | 132 | 0.5910 | 0.5934 | 0.9931 | 0.9978 |
| Campeonato Brasileiro Série A | 2025 | 380 | 0.6092 | 0.6080 | 1.0157 | 1.0147 |
| Bundesliga | 2025-26 | 306 | 0.5761 | 0.5772 | 0.9723 | 0.9745 |
| Premier League | 2025-26 | 380 | 0.6173 | 0.6179 | 1.0278 | 1.0291 |
| Championship | 2025-26 | 552 | 0.6461 | 0.6439 | 1.0689 | 1.0655 |
| La Liga | 2025-26 | 380 | 0.5806 | 0.5818 | 0.9793 | 0.9814 |
| Ligue 1 | 2024-25 | 306 | 0.5763 | 0.5784 | 0.9690 | 0.9726 |
| Serie A | 2025-26 | 380 | 0.5996 | 0.5997 | 1.0032 | 1.0036 |
| J1 League | 2020 | 306 | 0.6211 | 0.6204 | 1.0354 | 1.0339 |
| Eredivisie | 2024-25 | 306 | 0.5678 | 0.5676 | 0.9555 | 0.9563 |
| Primeira Liga | 2025-26 | 306 | 0.5534 | 0.5553 | 0.9344 | 0.9383 |
| Russian Premier League | 2020-21 | 240 | 0.6006 | 0.5958 | 1.0062 | 0.9989 |
| Süper Lig | 2020-21 | 420 | 0.6220 | 0.6229 | 1.0358 | 1.0373 |

### Historical coverage caveat

The held-out season is not equally recent in every competition. Available complete test seasons ranged from 2020-21 for some leagues to 2025-26 for others. J1 League, Russian Premier League, and Süper Lig were evaluated on 2020/21; Ligue 1 and Eredivisie on 2024-25; the remaining evaluated competitions mainly on 2025-26. The Austrian, Australian, Belgian, Swiss, Colombian, Czech, Greek, Hungarian, and Argentine competitions are excluded by a documented format/coverage registry until their full season structures are verified. For example, the imported Austrian 2023-24 rows cover only the regular double round-robin phase and omit the post-split championship/relegation phase. Older holdouts must not be presented as current-season performance.

KAIRO remains an uncalibrated research challenger and **NO BET**. Forward monitoring, recent data coverage, calibration on separate validation periods, and additional untouched tests are required before any publication decision.


## Prospective KAIRO football shadow comparison

The daily football-history workflow now generates two independent draft forecast streams over the same eligible upcoming fixture set:

- **NeoBet Model Labs:** the existing rolling goal-rate Poisson + Elo + Dirichlet shadow model.
- **KAIRO:** the Dixon–Coles Poisson + chronological Elo challenger in `scripts/kairo-hybrid-models.mjs`.

KAIRO records use separate competition-specific model-version IDs. The generator only uses completed historical results dated strictly before the fixture's calendar date. Same-day results are excluded. Each forecast is stored as three 1X2 probability rows with `decision=no_bet`, `calibrated=0`, `status=draft`, and no publication timestamp. The public Model Labs profile query remains scoped to the NeoBet model-name family; KAIRO is not added to the public predictions feed.

After forecast generation, the workflow verifies both model families' draft/NO BET/uncalibrated invariants. It also runs `scripts/evaluate-kairo-neobet-prospective.mjs`, which evaluates only completed fixtures with forecasts created before scheduled kickoff, and compares the two engines on the same paired fixtures. It reports accuracy, multiclass Brier score, and log loss overall and by competition. The JSON report is retained as a 90-day GitHub Actions artifact.

This is prospective research monitoring, not production approval. KAIRO remains uncalibrated and must not be exposed as a public pick or used to relax the NO BET gate. If no paired completed fixtures are available, the report explicitly says that no performance conclusion is available.


### KAIRO operational status

**Operational status: OPERATIONAL — shadow-only research challenger.** The 20 December 2026 production D1 run successfully generated and persisted 135 KAIRO football 1X2 probability rows across 45 upcoming fixtures in one eligible competition, and the combined verifier confirmed every NeoBet and KAIRO row remained `draft`, `no_bet`, and `calibrated=0`. The prospective comparison workflow also completed and uploaded its report. At that run, zero completed fixtures had valid paired pre-kickoff forecasts, so live prospective performance remains unmeasured. Operational status means the KAIRO research pipeline runs and stores protected shadow forecasts; it does **not** mean calibrated, production-approved, or eligible to publish picks.
