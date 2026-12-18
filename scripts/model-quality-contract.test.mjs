import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const generator = fs.readFileSync("scripts/generate-football-shadow-predictions.mjs", "utf8");
const evaluator = fs.readFileSync("scripts/evaluate-football-competitions.mjs", "utf8");

test("score-only model uses a versioned Poisson plus time-ordered Elo ensemble", () => {
  assert.match(generator, /MODEL_VERSION = "0\.2\.0"/);
  assert.match(generator, /MODEL_NAME = "rolling-goal-rate-elo-poisson-dirichlet-shadow"/);
  assert.match(generator, /ELO_BLEND = 0\.35/);
  assert.match(generator, /sort\(\(left, right\) => left\.match_date\.localeCompare\(right\.match_date\)\)/);
  assert.match(evaluator, /ELO_BLEND = 0\.35/);
  assert.match(evaluator, /65%.*35%.*Elo/);
});
