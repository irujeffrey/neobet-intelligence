import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const migration = fs.readFileSync("migrations/0017_godmode_confidence_assessments.sql", "utf8");
const generator = fs.readFileSync("scripts/generate-godmode-confidence.mjs", "utf8");

test("GODMODE confidence separates probability, reliability and calibration", () => {
  for (const field of ["probability_confidence", "reliability_score", "uncertainty_score", "calibration_status", "reliability_status", "missing_information_json"]) assert.match(migration, new RegExp(field));
  assert.match(migration, /godmode_confidence_immutable_update/);
  assert.match(generator, /insufficient_sample/);
  assert.match(generator, /Reliability is not inferred from a single high probability/);
  assert.match(generator, /mean_challenger_disagreement/);
});
