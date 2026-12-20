import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const evaluator = fs.readFileSync("scripts/evaluate-kairo-football.mjs", "utf8");

test("KAIRO football evaluation excludes incomplete multi-stage Austrian season data", () => {
  assert.match(evaluator, /"at\.1": "Austrian Bundesliga uses a post-regular-season split/);\n  assert.match(evaluator, /"be\.1": "Belgian First Division A has a post-regular-season playoff\/split phase/);\n  assert.match(evaluator, /"co\.1": "Colombia Primera A uses Apertura\/Clausura tournaments and playoffs/);\n  assert.match(evaluator, /"cz\.1": "Czech First League has a post-regular-season split phase/);
  assert.match(evaluator, /EXCLUDED_MULTI_STAGE_OR_PARTIAL_COVERAGE/);
  assert.match(evaluator, /known multi-stage formats with incomplete imported phases are explicitly excluded/);
});
