import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const generator = fs.readFileSync("scripts/generate-kairo-football-shadow-predictions.mjs", "utf8");
const workflow = fs.readFileSync(".github/workflows/import-football-history.yml", "utf8");
const verifier = fs.readFileSync("scripts/verify-football-shadow-predictions.mjs", "utf8");

test("KAIRO prospective football forecasts use the independent challenger model", () => {
  assert.match(generator, /predictFootball1X2/);
  assert.match(generator, /KAIRO_FOOTBALL_MODEL_ID/);
  assert.match(generator, /competitionHistory/);
  assert.match(generator, /scheduled_at: targetDate/);
});

test("KAIRO rows are always draft NO BET and uncalibrated", () => {
  assert.match(generator, /'no_bet'.*toFixed/);
  assert.match(generator, /'draft', NULL/);
  assert.match(generator, /KAIRO is an uncalibrated research challenger/);
  assert.match(generator, /same_day_results_excluded: true/);
});

test("KAIRO generates independently across imported competitions and is persisted and verified", () => {
  const primary = workflow.indexOf("node scripts/generate-football-shadow-predictions.mjs");
  const kairo = workflow.indexOf("node scripts/generate-kairo-football-shadow-predictions.mjs");
  const persist = workflow.indexOf("kairo-football-shadow-predictions.sql");
  const verify = workflow.lastIndexOf("node scripts/verify-football-shadow-predictions.mjs");
  assert.ok(primary >= 0 && kairo > primary && persist > kairo && verify > persist);
  assert.ok(generator.includes("const competitions = [...new Set(validHistory.map((row) => row.competition_name))].sort();"));
  assert.ok(generator.includes('/^\\d{4}-\\d{2}-\\d{2}$/'));
  assert.match(generator, /function canonicalCompetition\(name\)/);
  assert.match(generator, /competition\.name IS NOT NULL/);
  assert.match(generator, /canonicalCompetition\(row\.competition\) === canonicalCompetition\(competition\)/);
  assert.doesNotMatch(generator, /if \(!competitionFixtures\.length\) continue/);
  assert.ok(!generator.includes("[...competitions.keys()]"));
  assert.doesNotMatch(generator, /No eligible NeoBet football shadow profiles found/);
});

test("the combined verifier checks both model families and rejects unsafe rows", () => {
  assert.match(verifier, /kairo-dixon-coles-elo-challenger-/);
  assert.match(verifier, /row\.status !== "draft"/);
  assert.match(verifier, /row\.decision !== "no_bet"/);
  assert.match(verifier, /Number\(row\.calibrated\) !== 0/);
});
