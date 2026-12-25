import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const migration = fs.readFileSync("migrations/0014_godmode_match_intelligence.sql", "utf8");
const generator = fs.readFileSync("scripts/generate-godmode-match-intelligence.mjs", "utf8");

test("GODMODE match intelligence is immutable and separates facts from estimates", () => {
  assert.match(migration, /CREATE TABLE IF NOT EXISTS godmode_match_intelligence/);
  assert.match(migration, /godmode_intelligence_immutable_update/);
  assert.match(migration, /godmode_intelligence_immutable_delete/);
  for (const field of ["verified_facts_json", "statistical_estimates_json", "model_assumptions_json", "missing_information_json"]) assert.match(migration, new RegExp(field));
  assert.match(generator, /verified source fields only|verified_source_fields_only/i);
  assert.match(generator, /Missing verified lineups|Verified injuries and suspensions/);
  assert.match(generator, /rest_days_proxy/);
});
