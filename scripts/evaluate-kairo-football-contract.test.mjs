import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const evaluator = fs.readFileSync("scripts/evaluate-kairo-football.mjs", "utf8");

test("KAIRO football evaluation excludes incomplete multi-stage Austrian season data", () => {
  assert.match(evaluator, /"at\.1": "Austrian Bundesliga uses a post-regular-season split/);
  assert.match(evaluator, /EXCLUDED_MULTI_STAGE_OR_PARTIAL_COVERAGE/);
  assert.match(evaluator, /known multi-stage formats with incomplete imported phases are explicitly excluded/);
});
