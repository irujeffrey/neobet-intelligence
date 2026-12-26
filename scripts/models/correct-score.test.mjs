import test from "node:test";
import assert from "node:assert/strict";
import { dixonColesTau, evaluateCorrectScore, fitCorrectScoreModel, poissonPmf, predictCorrectScore } from "./correct-score.mjs";

const history = [];
for (let day = 1; day <= 120; day += 1) {
  const date = new Date(Date.UTC(2024, 0, day)).toISOString().slice(0, 10);
  history.push({ match_date: date, home_team: day % 2 ? "Alpha" : "Beta", away_team: day % 2 ? "Beta" : "Alpha", home_goals: day % 3 ? 2 : 1, away_goals: day % 4 ? 1 : 0 });
}

test("Poisson probabilities are valid", () => {
  assert.ok(poissonPmf(0, 1.4) > 0);
  assert.equal(poissonPmf(-1, 1.4), 0);
});

test("Dixon-Coles only adjusts the four low scorelines", () => {
  assert.notEqual(dixonColesTau(0, 0, 1.3, 0.9, -0.05), 1);
  assert.equal(dixonColesTau(2, 1, 1.3, 0.9, -0.05), 1);
});

test("forecast is normalized, ranked and uses only prior matches", () => {
  const model = fitCorrectScoreModel(history, "2024-04-15");
  assert.ok(model.history.every((row) => row.match_date < "2024-04-15"));
  const result = predictCorrectScore(model, "Alpha", "Beta");
  assert.equal(result.scorelines.length, 5);
  assert.ok(Math.abs(result.distribution.reduce((sum, row) => sum + row.probability, 0) - 1) < 1e-9);
  assert.ok(result.scorelines[0].probability >= result.scorelines[1].probability);
});

test("invalid or identical teams fail closed", () => {
  const model = fitCorrectScoreModel(history, "2024-04-15");
  assert.equal(predictCorrectScore(model, "Alpha", "Alpha").status, "NO_BET");
});

test("chronological evaluation reports its actual denominator", () => {
  const result = evaluateCorrectScore(history, { minimumTraining: 60 });
  assert.ok(result.evaluated >= 0);
  assert.equal(typeof result.evaluationMethod, "string");
});

test("insufficient history withholds the score prediction", () => {
  const model = fitCorrectScoreModel(history.slice(0, 10), "2024-01-20");
  const result = predictCorrectScore(model, "Alpha", "Beta");
  assert.equal(result.status, "NO_BET");
  assert.equal(result.scorelines.length, 0);
  assert.equal(result.distribution.length, 0);
});
