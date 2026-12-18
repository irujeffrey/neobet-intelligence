# NeoBet dynamic global competition registry

## Purpose

The football evaluation pipeline discovers competitions from the historical-results table instead of maintaining a five-code allowlist. Every distinct non-empty OpenFootball competition code returned by the data source enters its own evaluation pass.

## Registry lifecycle

1. **Discovery:** `scripts/evaluate-football-competitions.mjs` groups historical results by `competition_code` and retains the provider's competition name.
2. **Competition-specific evaluation:** each competition is evaluated independently using its own completed seasons, chronological date ordering, calibration seasons, and untouched latest complete-season test.
3. **Shadow generation:** `scripts/generate-football-shadow-predictions.mjs` reads all distinct competition codes and names from the same OpenFootball historical-results table, creates a deterministic model identity per code, calibrates each competition independently, and only prepares draft NO BET rows for competitions meeting the existing minimum-history gates.
4. **Insufficient history:** competitions remain visible in the evaluation report and generator summary with an explicit skipped/unavailable status. They are not silently treated as approved.
5. **Shadow registration:** `/api/shadow-lab` discovers football model-version/competition pairs from persisted draft, NO BET, uncalibrated 1X2 predictions. No hardcoded league names or model IDs are required.
6. **Fixture coverage:** competitions with fixtures but no persisted eligible shadow forecast remain in the response with null probabilities and an explicit NO BET reason.
7. **Publication gate:** this change does not approve any model for betting or public picks. Existing data-quality, freshness, calibration, licensing, and approval safeguards remain in force.

## Data-source boundary

This registry expands across competitions actually present in the configured OpenFootball historical-results table. The current history-import script still has a five-competition source allowlist, so the generator is dynamic over imported data but the upstream importer must also be expanded before additional competitions can appear. It does not claim worldwide coverage. Other providers can be added only after their competition identifiers, historical coverage, data quality, and public-use rights are verified.

## Model identity

The API treats `model_version_id` as the model identity and associates it with the fixture's canonical competition record. Model versions remain independently auditable; the registry does not merge metrics across competitions or model versions.
