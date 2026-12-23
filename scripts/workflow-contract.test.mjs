import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const workflow = fs.readFileSync(".github/workflows/import-football-history.yml", "utf8");
const generatorWorkflow = fs.readFileSync(".github/workflows/generate-football-shadow-predictions.yml", "utf8");
const historyVerifier = fs.readFileSync("scripts/verify-football-history.mjs", "utf8");
const historyImporter = fs.readFileSync("scripts/import-football-history.mjs", "utf8");
const deployWorkflow = fs.readFileSync(".github/workflows/deploy.yml", "utf8");
const indexOf = (text) => workflow.indexOf(text);

test("historical workflow runs at 00:00 Africa/Lagos and does not overlap", () => {
  assert.match(workflow, /cron:\s*["']?0 23 \* \* \*["']?/);
  assert.match(workflow, /cancel-in-progress:\s*false/);
  assert.match(workflow, /group:\s*neobet-football-pipeline/);
  assert.match(workflow, /scripts\/import-football-history\.mjs/);
});

test("historical workflow has the safe import-to-training order", () => {
  const steps = ["node scripts/import-football-history.mjs", "neobet-football-history.sql", "node scripts/verify-football-history.mjs", "node scripts/evaluate-football-competitions.mjs", "node scripts/generate-football-shadow-predictions.mjs", "neobet-football-shadow-predictions.sql", "node scripts/verify-football-shadow-predictions.mjs"];
  for (let index = 1; index < steps.length; index += 1) assert.ok(indexOf(steps[index - 1]) < indexOf(steps[index]), `${steps[index - 1]} must precede ${steps[index]}`);
});

test("daily football generation has one authoritative workflow path", () => {
  assert.doesNotMatch(generatorWorkflow, /workflow_run:/);
  assert.match(generatorWorkflow, /workflow_dispatch:/);
});

test("history verification retries transient remote D1 visibility failures", () => {
  assert.match(historyVerifier, /async function queryWithRetry\(sql\)/);
  assert.match(historyVerifier, /for \(let attempt = 1; attempt <= 5; attempt \+= 1\)/);
  assert.match(historyVerifier, /Remote D1 history verification attempt/);
  assert.match(historyVerifier, /if \(!rows\.length \|\| total === 0\)/);
  assert.match(historyVerifier, /total < Number\(expected\.total_completed_matches \|\| 0\)/);
});

test("historical workflow writes a final failure-aware pipeline summary", () => {
  assert.match(workflow, /Summarize pipeline outcome and failures/);
  assert.match(workflow, /\$\{\{ job\.status \}\}/);
  assert.match(workflow, /draft, NO BET, and uncalibrated/);
});

test("historical imports avoid the high-read upsert path", () => {
  assert.match(historyImporter, /INSERT OR IGNORE INTO historical_match_results/);
  assert.doesNotMatch(historyImporter, /ON CONFLICT\(id\) DO UPDATE/);
  assert.match(historyImporter, /IMPORT_MODE = process\.env\.IMPORT_MODE === "full" \? "full" : "incremental"/);
  assert.match(historyImporter, /currentYear - 1/);
  assert.match(workflow, /full_history:/);
  assert.match(workflow, /IMPORT_MODE:/);
});

test("code-only deployments skip the remote migration read while manual dispatch can apply migrations", () => {
  assert.match(deployWorkflow, /name: Detect migration changes/);
  assert.match(deployWorkflow, /git diff --quiet.*migrations/);
  assert.match(deployWorkflow, /fetch-depth:\s*0/);
  assert.match(deployWorkflow, /if: steps\.migrations\.outputs\.changed == 'true'/);
  assert.match(deployWorkflow, /github\.event_name.*workflow_dispatch/);
});
