import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const workflow = fs.readFileSync(".github/workflows/import-football-history.yml", "utf8");
const generatorWorkflow = fs.readFileSync(".github/workflows/generate-football-shadow-predictions.yml", "utf8");
const indexOf = (text) => workflow.indexOf(text);

test("historical workflow runs at 05:00 Africa/Lagos and does not overlap", () => {
  assert.match(workflow, /cron:\s*["']?0 4 \* \* \*["']?/);
  assert.match(workflow, /cancel-in-progress:\s*false/);
  assert.match(workflow, /group:\s*neobet-football-pipeline/);
});

test("historical workflow has the safe import-to-training order", () => {
  const steps = ["node scripts/import-football-history.mjs", "neobet-football-history.sql", "node scripts/verify-football-history.mjs", "node scripts/evaluate-football-competitions.mjs", "node scripts/generate-football-shadow-predictions.mjs", "neobet-football-shadow-predictions.sql", "node scripts/verify-football-shadow-predictions.mjs"];
  for (let index = 1; index < steps.length; index += 1) assert.ok(indexOf(steps[index - 1]) < indexOf(steps[index]), `${steps[index - 1]} must precede ${steps[index]}`);
});

test("daily football generation has one authoritative workflow path", () => {
  assert.doesNotMatch(generatorWorkflow, /workflow_run:/);
  assert.match(generatorWorkflow, /workflow_dispatch:/);
});
