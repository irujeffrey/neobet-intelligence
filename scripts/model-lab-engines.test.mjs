import assert from "node:assert/strict";
import test from "node:test";
import { ALL_NEOBET_MODELS, NEOBET_MODELS } from "./models/neobet/registry.mjs";
import { predictNeoBet } from "./models/neobet/engines.mjs";
import { OOS_VALIDATION_WINDOW } from "./models/neobet/engines.mjs";
import { ALL_KAIRO_MODELS, KAIRO_MODELS } from "./models/kairo/registry.mjs";
import { predictKairo } from "./models/kairo/engines.mjs";

const rows = [
  { match_date: "2024-01-01", home_team: "A", away_team: "B", home_goals: 2, away_goals: 0 },
  { match_date: "2024-01-08", home_team: "B", away_team: "C", home_goals: 1, away_goals: 1 },
  { match_date: "2024-01-15", home_team: "C", away_team: "A", home_goals: 0, away_goals: 2 },
  { match_date: "2024-01-22", home_team: "A", away_team: "C", home_goals: 1, away_goals: 0 },
  { match_date: "2024-01-29", home_team: "B", away_team: "A", home_goals: 2, away_goals: 2 },
  { match_date: "2024-02-05", home_team: "C", away_team: "B", home_goals: 1, away_goals: 3 },
];

function assertProbability(result) {
  const values = [result.probabilities.home, result.probabilities.draw, result.probabilities.away];
  assert.ok(values.every((value) => Number.isFinite(value) && value >= 0 && value <= 1));
  assert.ok(Math.abs(values.reduce((sum, value) => sum + value, 0) - 1) < 1e-9);
  assert.equal(result.status, "draft");
  assert.equal(result.decision, "no_bet");
  assert.equal(result.calibrated, false);
}

test("NeoBet keeps the existing engine and adds ten isolated engines", () => {
  assert.equal(ALL_NEOBET_MODELS.length, 11);
  assert.equal(NEOBET_MODELS.length, 10);
  assert.equal(ALL_NEOBET_MODELS[0].name, "rolling-goal-rate-elo-poisson-dirichlet-shadow");
  const identities = new Set(NEOBET_MODELS.map((model) => model.id));
  assert.equal(identities.size, 10);
  for (const model of NEOBET_MODELS) assertProbability(predictNeoBet(model, rows, "A", "B", "2024-02-10"));
});

test("KAIRO keeps Dixon-Coles and adds ten different isolated engines", () => {
  assert.equal(ALL_KAIRO_MODELS.length, 11);
  assert.equal(KAIRO_MODELS.length, 10);
  assert.equal(ALL_KAIRO_MODELS[0].name, "kairo-dixon-coles-elo-challenger-1-0-1");
  const identities = new Set(KAIRO_MODELS.map((model) => model.id));
  assert.equal(identities.size, 10);
  for (const model of KAIRO_MODELS) assertProbability(predictKairo(model, rows, "A", "B", "2024-02-10"));
});

test("model labs use only results before the target date", () => {
  const future = [{ match_date: "2024-03-01", home_team: "A", away_team: "B", home_goals: 99, away_goals: 0 }];
  const result = predictNeoBet(NEOBET_MODELS[0], [...rows, ...future], "A", "B", "2024-02-10");
  assert.equal(result.sample_size, rows.length);
});

test("NeoBet out-of-sample ensemble ignores results on or after the target date", () => {
  const ensemble = NEOBET_MODELS.find((model) => model.name === "neobet-oos-probability-ensemble");
  const before = predictNeoBet(ensemble, rows, "A", "B", "2024-02-10");
  const withFuture = predictNeoBet(ensemble, [...rows, { match_date: "2024-03-01", home_team: "A", away_team: "B", home_goals: 99, away_goals: 0 }], "A", "B", "2024-02-10");
  assert.deepEqual(withFuture.probabilities, before.probabilities);
});

test("NeoBet ensemble uses a bounded walk-forward validation window", () => {
  assert.equal(OOS_VALIDATION_WINDOW, 120);
});
