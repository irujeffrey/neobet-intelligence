import assert from "node:assert/strict";
import test from "node:test";
import { ALL_NEOBET_MODELS, NEOBET_MODELS } from "./models/neobet/registry.mjs";
import { predictNeoBet } from "./models/neobet/engines.mjs";
import { OOS_VALIDATION_WINDOW } from "./models/neobet/engines.mjs";
import { ALL_KAIRO_MODELS, KAIRO_MODELS } from "./models/kairo/registry.mjs";
import { predictKairo } from "./models/kairo/engines.mjs";
import { poisson1x2 } from "./models/football-features.mjs";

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
  assert.equal(NEOBET_MODELS.find((model) => model.name === "neobet-random-forest-history").audit_class, "A");
  assert.equal(NEOBET_MODELS.find((model) => model.name === "neobet-xgboost-score-history").audit_class, "B");
  assert.equal(NEOBET_MODELS.find((model) => model.name === "neobet-bayesian-hierarchical-strength").audit_class, "B");
});

test("KAIRO keeps Dixon-Coles and adds ten different isolated engines", () => {
  assert.equal(ALL_KAIRO_MODELS.length, 11);
  assert.equal(KAIRO_MODELS.length, 10);
  assert.equal(ALL_KAIRO_MODELS[0].name, "kairo-dixon-coles-elo-challenger-1-0-1");
  const identities = new Set(KAIRO_MODELS.map((model) => model.id));
  assert.equal(identities.size, 10);
  for (const model of KAIRO_MODELS) assertProbability(predictKairo(model, rows, "A", "B", "2024-02-10"));
  assert.equal(KAIRO_MODELS.find((model) => model.name === "kairo-negative-binomial-goals").audit_class, "B");
  assert.equal(KAIRO_MODELS.find((model) => model.name === "kairo-hidden-markov-scoring-regime").audit_class, "C");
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

test("Poisson scoreline grid is normalized and aggregates to its 1X2 probabilities", () => {
  const result = poisson1x2(2.35, 1.15, 8);
  const scorelineTotal = result.scoreline.reduce((sum, row) => sum + row.probability, 0);
  assert.ok(Math.abs(scorelineTotal - 1) < 1e-12);
  const aggregated = { home: 0, draw: 0, away: 0 };
  for (const row of result.scoreline) {
    if (row.home > row.away) aggregated.home += row.probability;
    else if (row.home === row.away) aggregated.draw += row.probability;
    else aggregated.away += row.probability;
  }
  for (const outcome of ["home", "draw", "away"]) {
    assert.ok(Math.abs(aggregated[outcome] - result.probabilities[outcome]) < 1e-12);
  }
});

test("Poisson scoreline remains finite at extreme rates", () => {
  const result = poisson1x2(0, 25, 8);
  assert.ok(result.scoreline.every((row) => Number.isFinite(row.probability) && row.probability >= 0));
  assert.ok(Math.abs(result.scoreline.reduce((sum, row) => sum + row.probability, 0) - 1) < 1e-12);
});

test("KAIRO negative-binomial engine returns a normalized overdispersed scoreline", () => {
  const model = KAIRO_MODELS.find((entry) => entry.name === "kairo-negative-binomial-goals");
  const result = predictKairo(model, rows, "A", "B", "2024-02-10");
  const total = result.scoreline.reduce((sum, row) => sum + row.probability, 0);
  assert.ok(Math.abs(total - 1) < 1e-12);
  const aggregated = { home: 0, draw: 0, away: 0 };
  for (const row of result.scoreline) {
    if (row.home > row.away) aggregated.home += row.probability;
    else if (row.home === row.away) aggregated.draw += row.probability;
    else aggregated.away += row.probability;
  }
  for (const outcome of ["home", "draw", "away"]) {
    assert.ok(Math.abs(aggregated[outcome] - result.probabilities[outcome]) < 1e-12);
  }
  assert.ok(result.scoreline.some((row) => row.home === 8 && row.away === 0 && row.probability > 0));
});

test("NeoBet bivariate-Poisson engine returns a normalized correlated scoreline", () => {
  const model = NEOBET_MODELS.find((entry) => entry.name === "neobet-bivariate-poisson-scoreline");
  const result = predictNeoBet(model, rows, "A", "B", "2024-02-10");
  const total = result.scoreline.reduce((sum, row) => sum + row.probability, 0);
  assert.ok(Math.abs(total - 1) < 1e-12);
  const aggregated = { home: 0, draw: 0, away: 0 };
  for (const row of result.scoreline) {
    if (row.home > row.away) aggregated.home += row.probability;
    else if (row.home === row.away) aggregated.draw += row.probability;
    else aggregated.away += row.probability;
  }
  for (const outcome of ["home", "draw", "away"]) {
    assert.ok(Math.abs(aggregated[outcome] - result.probabilities[outcome]) < 1e-12);
  }
});

test("NeoBet random forest is deterministic and uses only pre-target history", () => {
  const model = NEOBET_MODELS.find((entry) => entry.name === "neobet-random-forest-history");
  const first = predictNeoBet(model, rows, "A", "B", "2024-02-10");
  const repeated = predictNeoBet(model, rows, "A", "B", "2024-02-10");
  const withFuture = predictNeoBet(model, [...rows, { match_date: "2024-03-01", home_team: "A", away_team: "B", home_goals: 99, away_goals: 0 }], "A", "B", "2024-02-10");
  assert.deepEqual(repeated.probabilities, first.probabilities);
  assert.deepEqual(withFuture.probabilities, first.probabilities);
  assert.ok(Object.values(first.probabilities).every((value) => Number.isFinite(value) && value >= 0));
});

test("NeoBet boosted classifier is deterministic and ignores post-target results", () => {
  const model = NEOBET_MODELS.find((entry) => entry.name === "neobet-xgboost-score-history");
  const first = predictNeoBet(model, rows, "A", "B", "2024-02-10");
  const repeated = predictNeoBet(model, rows, "A", "B", "2024-02-10");
  const withFuture = predictNeoBet(model, [...rows, { match_date: "2024-03-01", home_team: "A", away_team: "B", home_goals: 99, away_goals: 0 }], "A", "B", "2024-02-10");
  assert.deepEqual(repeated.probabilities, first.probabilities);
  assert.deepEqual(withFuture.probabilities, first.probabilities);
  assert.ok(Math.abs(Object.values(first.probabilities).reduce((sum, value) => sum + value, 0) - 1) < 1e-12);
});

test("NeoBet leafwise classifier is deterministic and ignores post-target results", () => {
  const model = NEOBET_MODELS.find((entry) => entry.name === "neobet-lightgbm-score-history");
  const first = predictNeoBet(model, rows, "A", "B", "2024-02-10");
  const repeated = predictNeoBet(model, rows, "A", "B", "2024-02-10");
  const withFuture = predictNeoBet(model, [...rows, { match_date: "2024-03-01", home_team: "A", away_team: "B", home_goals: 99, away_goals: 0 }], "A", "B", "2024-02-10");
  assert.deepEqual(repeated.probabilities, first.probabilities);
  assert.deepEqual(withFuture.probabilities, first.probabilities);
  assert.ok(Object.values(first.probabilities).every((value) => Number.isFinite(value) && value >= 0 && value <= 1));
});

test("NeoBet ordered classifier is deterministic and ignores post-target results", () => {
  const model = NEOBET_MODELS.find((entry) => entry.name === "neobet-catboost-ordered-history");
  const first = predictNeoBet(model, rows, "A", "B", "2024-02-10");
  const repeated = predictNeoBet(model, rows, "A", "B", "2024-02-10");
  const withFuture = predictNeoBet(model, [...rows, { match_date: "2024-03-01", home_team: "A", away_team: "B", home_goals: 99, away_goals: 0 }], "A", "B", "2024-02-10");
  assert.deepEqual(repeated.probabilities, first.probabilities);
  assert.deepEqual(withFuture.probabilities, first.probabilities);
  assert.ok(Object.values(first.probabilities).every((value) => Number.isFinite(value) && value >= 0 && value <= 1));
});

test("NeoBet temporal engines are reproducible and ignore post-target results", () => {
  for (const name of ["neobet-tcn-form-history", "neobet-lstm-form-history", "neobet-transformer-form-history"]) {
    const model = NEOBET_MODELS.find((entry) => entry.name === name);
    const first = predictNeoBet(model, rows, "A", "B", "2024-02-10");
    const repeated = predictNeoBet(model, rows, "A", "B", "2024-02-10");
    const withFuture = predictNeoBet(model, [...rows, { match_date: "2024-03-01", home_team: "A", away_team: "B", home_goals: 99, away_goals: 0 }], "A", "B", "2024-02-10");
    assert.deepEqual(repeated.probabilities, first.probabilities);
    assert.deepEqual(withFuture.probabilities, first.probabilities);
    assert.ok(Object.values(first.probabilities).every((value) => Number.isFinite(value) && value >= 0 && value <= 1));
  }
});

test("NeoBet hierarchical strength uses a chronological team posterior", () => {
  const model = NEOBET_MODELS.find((entry) => entry.name === "neobet-bayesian-hierarchical-strength");
  const first = predictNeoBet(model, rows, "A", "B", "2024-02-10");
  const repeated = predictNeoBet(model, rows, "A", "B", "2024-02-10");
  const withFuture = predictNeoBet(model, [...rows, { match_date: "2024-03-01", home_team: "A", away_team: "B", home_goals: 99, away_goals: 0 }], "A", "B", "2024-02-10");
  assert.deepEqual(repeated.probabilities, first.probabilities);
  assert.deepEqual(withFuture.probabilities, first.probabilities);
  assertProbability(first);
});

test("KAIRO Skellam engine derives 1X2 from a normalized goal-difference grid", () => {
  const model = KAIRO_MODELS.find((entry) => entry.name === "kairo-skellam-goal-difference");
  const result = predictKairo(model, rows, "A", "B", "2024-02-10");
  const total = result.scoreline.reduce((sum, row) => sum + row.probability, 0);
  assert.ok(Math.abs(total - 1) < 1e-12);
  const aggregated = { home: 0, draw: 0, away: 0 };
  for (const row of result.scoreline) {
    if (row.home > row.away) aggregated.home += row.probability;
    else if (row.home === row.away) aggregated.draw += row.probability;
    else aggregated.away += row.probability;
  }
  for (const outcome of ["home", "draw", "away"]) {
    assert.ok(Math.abs(aggregated[outcome] - result.probabilities[outcome]) < 1e-12);
  }
});

test("KAIRO dynamic Bayesian strength is time-ordered, reproducible, and uncertainty-aware", () => {
  const model = KAIRO_MODELS.find((entry) => entry.name === "kairo-bayesian-dynamic-strength");
  const first = predictKairo(model, rows, "A", "B", "2024-02-10");
  const repeated = predictKairo(model, rows, "A", "B", "2024-02-10");
  const withFuture = predictKairo(model, [...rows, { match_date: "2024-03-01", home_team: "A", away_team: "B", home_goals: 99, away_goals: 0 }], "A", "B", "2024-02-10");
  assert.deepEqual(repeated.probabilities, first.probabilities);
  assert.deepEqual(withFuture.probabilities, first.probabilities);
  assert.ok(Number.isFinite(first.uncertainty) && first.uncertainty > 0);
  assertProbability(first);
});

test("KAIRO Markov outcome chain estimates chronological transitions without leakage", () => {
  const model = KAIRO_MODELS.find((entry) => entry.name === "kairo-markov-outcome-chain");
  const first = predictKairo(model, rows, "A", "B", "2024-02-10");
  const repeated = predictKairo(model, rows, "A", "B", "2024-02-10");
  const withFuture = predictKairo(model, [...rows, { match_date: "2024-03-01", home_team: "A", away_team: "B", home_goals: 99, away_goals: 0 }], "A", "B", "2024-02-10");
  assert.deepEqual(repeated.probabilities, first.probabilities);
  assert.deepEqual(withFuture.probabilities, first.probabilities);
  assert.ok(["home", "draw", "away", null].includes(first.transition_state));
  assertProbability(first);
});

test("KAIRO HMM and graph engines are causal and expose their audit state", () => {
  const future = { match_date: "2024-03-01", home_team: "A", away_team: "B", home_goals: 99, away_goals: 0 };
  for (const name of ["kairo-hidden-markov-scoring-regime", "kairo-graph-team-strength"]) {
    const model = KAIRO_MODELS.find((entry) => entry.name === name);
    const first = predictKairo(model, rows, "A", "B", "2024-02-10");
    const repeated = predictKairo(model, rows, "A", "B", "2024-02-10");
    const withFuture = predictKairo(model, [...rows, future], "A", "B", "2024-02-10");
    assert.deepEqual(repeated.probabilities, first.probabilities);
    assert.deepEqual(withFuture.probabilities, first.probabilities);
    assertProbability(first);
    if (name.includes("hidden")) assert.ok(["low", "high"].includes(first.regime_state));
    else assert.equal(first.graph_cutoff, "2024-02-10");
  }
});

test("KAIRO history-aware engines are reproducible, causal, and expose diagnostics", () => {
  const future = { match_date: "2024-03-01", home_team: "A", away_team: "B", home_goals: 99, away_goals: 0 };
  for (const name of ["kairo-gaussian-process-team-similarity", "kairo-temporal-fusion-history", "kairo-survival-match-hazard", "kairo-regime-switching-probability"]) {
    const model = KAIRO_MODELS.find((entry) => entry.name === name);
    const first = predictKairo(model, rows, "A", "B", "2024-02-10");
    const repeated = predictKairo(model, rows, "A", "B", "2024-02-10");
    const withFuture = predictKairo(model, [...rows, future], "A", "B", "2024-02-10");
    assert.deepEqual(repeated.probabilities, first.probabilities);
    assert.deepEqual(withFuture.probabilities, first.probabilities);
    assertProbability(first);
    if (name.includes("gaussian")) assert.ok(first.kernel_observations > 0);
    if (name.includes("regime")) assert.ok(Number.isFinite(first.regime_weight));
  }
});
