import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const evaluator = fs.readFileSync("scripts/evaluate-kairo-neobet-prospective.mjs", "utf8");
const workflow = fs.readFileSync(".github/workflows/import-football-history.yml", "utf8");

test("prospective evaluation only uses finished fixtures and forecasts created before kickoff", () => {
  assert.match(evaluator, /f\.status = 'finished'/);
  assert.match(evaluator, /p\.created_at < f\.scheduled_at/);
});

test("comparison is paired across both independent engines", () => {
  assert.match(evaluator, /fixture\.KAIRO && fixture\["NeoBet Model Labs"\]/);
  assert.match(evaluator, /multiclass_brier/);
  assert.match(evaluator, /log_loss/);
});

test("prospective evaluation is wired into the daily workflow", () => {
  assert.match(workflow, /node scripts\/evaluate-kairo-neobet-prospective\.mjs/);
  assert.match(workflow, /kairo-neobet-prospective-comparison\.json/);
});

\ntest("operational report requires persisted KAIRO shadow forecasts and labels the engine shadow-only", () => {
  assert.match(evaluator, /KAIRO operational check failed/);
  assert.match(evaluator, /OPERATIONAL_SHADOW_ONLY/);
  assert.match(evaluator, /persisted_kairo_forecast_fixtures/);
});
