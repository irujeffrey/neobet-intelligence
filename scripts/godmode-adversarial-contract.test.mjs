import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const migration = fs.readFileSync("migrations/0013_godmode_adversarial_reports.sql", "utf8");
const generator = fs.readFileSync("scripts/generate-godmode-adversarial-reports.mjs", "utf8");

test("GODMODE adversarial reports are immutable and evidence-based", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS godmode_adversarial_reports/);
  assert.match(migration, /godmode_adversarial_immutable_update/);
  assert.match(migration, /godmode_adversarial_immutable_delete/);
  for (const field of ["supporting_evidence_json", "contradictory_evidence_json", "uncertainty_json", "missing_information_json"]) assert.match(migration, new RegExp(field));
  assert.match(generator, /Missing stored|No stored NeoBet or KAIRO challenger row/);
  assert.match(generator, /fabricated|fabricate/);
  assert.match(generator, /Verified lineup, injury, suspension, odds, and tactical information are not included/);
});
