import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync("scripts/generate-football-shadow-predictions.mjs", "utf8");

test("every football competition receives a fallback shadow model", () => {
  assert.match(source, /SELECT name FROM competitions WHERE sport = 'football'/);
  assert.match(source, /const fallback = \(reason\) =>/);
  assert.match(source, /available: true, fallback: true/);
  assert.match(source, /Fallback league prior; uncalibrated shadow-only/);
  assert.match(source, /model_mode: profile\.fallback \? "fallback_shadow"/);
  assert.match(source, /function canonicalCompetition\(name\)/);
  assert.doesNotMatch(source, /competition\.name IN \(\$\{profiles\.map/);
  assert.match(source, /canonicalCompetition\(entry\.name\) === canonicalCompetition\(fixture\.competition\)/);
  assert.match(source, /profile\.calibrationPredictions\?\.length \|\| 0/);
});
