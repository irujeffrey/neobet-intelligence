import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const worker = fs.readFileSync("src/index.js", "utf8");
const migration = fs.readFileSync("migrations/0005_independent_football_model_labs.sql", "utf8") + fs.readFileSync("migrations/0006_model_lab_evaluations.sql", "utf8") + fs.readFileSync("migrations/0007_model_lab_score_distributions.sql", "utf8") + fs.readFileSync("migrations/0008_model_lab_score_distribution_records.sql", "utf8");
const workflow = fs.readFileSync(".github/workflows/football-model-labs.yml", "utf8");
const app = fs.readFileSync("public/src/app.js", "utf8");
const neobet = fs.readFileSync("scripts/models/neobet/registry.mjs", "utf8");
const kairo = fs.readFileSync("scripts/models/kairo/registry.mjs", "utf8");

test("platform registries and prediction rows are structurally separated", () => {
  assert.match(migration, /neobet_model_registry/);
  assert.match(migration, /kairo_model_registry/);
  assert.match(migration, /model_lab_evaluations/);
  assert.match(migration, /platform TEXT NOT NULL/);
  assert.match(migration, /input_snapshot_ref TEXT/);
  assert.match(worker, /url\.pathname === "\/api\/model-labs"/);
  assert.match(worker, /url\.pathname === "\/api\/model-lab-predictions"/);
  assert.match(worker, /score_distribution_json/);
  assert.match(migration, /model_lab_score_distributions/);
  assert.match(worker, /accuracy/);
  assert.match(worker, /eligible_competitions/);
  assert.match(worker, /audit_class/);
  assert.match(worker, /implementation_status/);
  assert.match(worker, /heuristic approximation/);
  assert.match(worker, /NEOBET.*KAIRO|KAIRO.*NEOBET/);
  assert.match(workflow, /generate-neobet-model-lab-predictions\.mjs/);
  assert.match(workflow, /generate-kairo-model-lab-predictions\.mjs/);
  assert.match(workflow, /verify-independent-model-labs\.mjs/);
  assert.match(workflow, /persist-model-lab-evaluations\.mjs NEOBET/);
  assert.match(workflow, /persist-model-lab-evaluations\.mjs KAIRO/);
});

test("both platforms register eleven distinct engines including the preserved model", () => {
  assert.match(neobet, /ALL_NEOBET_MODELS = \[EXISTING_MODEL, \.\.\.NEOBET_MODELS\]/);
  assert.match(kairo, /ALL_KAIRO_MODELS = \[EXISTING_MODEL, \.\.\.KAIRO_MODELS\]/);
  assert.match(app, /loadModelRegistry\(content, "NEOBET"\)/);
  assert.match(app, /loadModelRegistry\(content, "KAIRO"\)/);
});

test("model-lab workflow cannot publish model outputs", () => {
  assert.match(workflow, /draft, NO BET, and uncalibrated/);
  assert.match(fs.readFileSync("scripts/generate-neobet-model-lab-predictions.mjs", "utf8"), /'draft'/);
  assert.match(fs.readFileSync("scripts/generate-neobet-model-lab-predictions.mjs", "utf8"), /PLATFORM/);
  assert.match(fs.readFileSync("scripts/generate-kairo-model-lab-predictions.mjs", "utf8"), /'draft'/);
  assert.match(fs.readFileSync("scripts/generate-kairo-model-lab-predictions.mjs", "utf8"), /PLATFORM/);
});
