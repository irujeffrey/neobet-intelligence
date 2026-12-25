import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const generatorFiles = ["scripts/generate-godmode-football.mjs", "scripts/generate-godmode-basketball.mjs"];
const migration = fs.readFileSync("migrations/0012_godmode_blind_challenges.sql", "utf8");
const comparator = fs.readFileSync("scripts/compare-godmode-challengers.mjs", "utf8");

test("GODMODE blind forecast generation does not read challenger predictions", () => {
  for (const file of generatorFiles) {
    const source = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(source, /FROM predictions|model_lab|NEOBET|KAIRO/);
    assert.match(source, /godmode_forecasts/);
  }
});

test("GODMODE challenger comparisons are isolated and ordered after forecasts", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS godmode_blind_challenges/);
  assert.match(migration, /godmode_challenges_immutable_update/);
  assert.match(migration, /godmode_challenges_immutable_delete/);
  assert.match(comparator, /blind_order/);
  assert.match(comparator, /godmode_prediction_timestamp/);
  assert.match(comparator, /compared_system/);
});
