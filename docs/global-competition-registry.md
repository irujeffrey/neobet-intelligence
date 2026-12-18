# NeoBet dynamic global competition registry

## Purpose

The football evaluation pipeline discovers competitions from the historical-results table instead of maintaining a five-code allowlist. Every distinct non-empty OpenFootball competition code returned by the data source enters its own evaluation pass.

## Registry lifecycle

1. **Discovery:** `scripts/evaluate-football-competitions.mjs` groups historical results by `competition_code` and retains the provider's competition name.
2. **Competition-specific evaluation:** each competition is evaluated independently using its own completed seasons, chronological date ordering, calibration seasons, and untouched latest complete-season test.
3. **Insufficient history:** competitions remain visible in the evaluation report with an explicit skipped status. They are not silently dropped or treated as approved.
4. **Shadow registration:** `/api/shadow-lab` discovers football model-version/competition pairs from persisted draft, NO BET, uncalibrated 1X2 predictions. No hardcoded league names or model IDs are required.
5. **Fixture coverage:** competitions with fixtures but no persisted eligible shadow forecast remain in the response with null probabilities and an explicit NO BET reason.
6. **Publication gate:** this change does not approve any model for betting or public picks. Existing data-quality, freshness, calibration, licensing, and approval safeguards remain in force.

## Data-source boundary

This registry expands across competitions actually present in the configured OpenFootball historical-results feed. It does not claim worldwide coverage. Other providers can be added only after their competition identifiers, historical coverage, data quality, and public-use rights are verified.

## Model identity

The API treats `model_version_id` as the model identity and associates it with the fixture's canonical competition record. Model versions remain independently auditable; the registry does not merge metrics across competitions or model versions.
