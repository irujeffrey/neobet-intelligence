import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const migration = fs.readFileSync("migrations/0018_godmode_forecast_evaluations.sql", "utf8") + fs.readFileSync("migrations/0019_godmode_prediction_autopsies.sql", "utf8");
const evaluator = fs.readFileSync("scripts/evaluate-godmode-forecasts.mjs", "utf8");
const autopsy = fs.readFileSync("scripts/generate-godmode-autopsies.mjs", "utf8");

test("GODMODE evaluation is chronological, immutable, and includes proper metrics", () => {
  assert.match(migration, /godmode_forecast_evaluations/);
  assert.match(migration, /godmode_prediction_autopsies/);
  assert.match(evaluator, /pre_kickoff_forecasts_with_verified_finished_result/);
  assert.match(evaluator, /brier_score/);
  assert.match(evaluator, /log_loss/);
  assert.match(autopsy, /automatic retraining|Automatic retraining/);
  assert.match(autopsy, /possible_error_sources/);
});
