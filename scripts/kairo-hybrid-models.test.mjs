import assert from "node:assert/strict";
import test from "node:test";
import {
  KAIRO_BASKETBALL_MODEL_ID,
  KAIRO_FOOTBALL_MODEL_ID,
  predictBasketballMoneyline,
  predictFootball1X2,
} from "./kairo-hybrid-models.mjs";

const footballHistory = [
  { match_date: "2026-01-01", home_team: "Alpha FC", away_team: "Beta FC", home_goals: 2, away_goals: 0 },
  { match_date: "2026-01-08", home_team: "Beta FC", away_team: "Alpha FC", home_goals: 1, away_goals: 1 },
  { match_date: "2026-01-15", home_team: "Alpha FC", away_team: "Gamma FC", home_goals: 3, away_goals: 1 },
  { match_date: "2026-01-22", home_team: "Gamma FC", away_team: "Beta FC", home_goals: 0, away_goals: 2 },
];

const basketballHistory = [
  { game_date: "2026-01-01", season: "2025-26", home_team: "Alpha", away_team: "Beta", home_score: 112, away_score: 98 },
  { game_date: "2026-01-03", season: "2025-26", home_team: "Gamma", away_team: "Alpha", home_score: 101, away_score: 108 },
  { game_date: "2026-01-05", season: "2025-26", home_team: "Beta", away_team: "Gamma", home_score: 115, away_score: 104 },
];

test("KAIRO football challenger returns a normalized 1X2 distribution", () => {
  const result = predictFootball1X2(footballHistory, {
    scheduled_at: "2026-02-01T19:00:00Z", home_team: "Alpha FC", away_team: "Beta FC",
  });
  assert.equal(result.model_id, KAIRO_FOOTBALL_MODEL_ID);
  assert.equal(result.calibrated, false);
  assert.equal(result.decision, "NO_BET");
  const values = Object.values(result.probabilities);
  assert.ok(values.every((value) => value >= 0 && value <= 1));
  assert.ok(Math.abs(values.reduce((sum, value) => sum + value, 0) - 1) < 1e-10);
});

test("KAIRO football challenger excludes target-day and future results", () => {
  const fixture = { scheduled_at: "2026-01-15T20:00:00Z", home_team: "Alpha FC", away_team: "Beta FC" };
  const baseline = predictFootball1X2(footballHistory, fixture);
  const contaminated = predictFootball1X2([
    ...footballHistory,
    { match_date: "2026-01-15", home_team: "Alpha FC", away_team: "Beta FC", home_goals: 0, away_goals: 9 },
    { match_date: "2026-02-01", home_team: "Alpha FC", away_team: "Beta FC", home_goals: 0, away_goals: 12 },
  ], fixture);
  assert.deepEqual(contaminated.probabilities, baseline.probabilities);
  assert.equal(baseline.data_cutoff, "2026-01-15");
});

test("KAIRO basketball challenger returns a bounded experimental moneyline probability", () => {
  const result = predictBasketballMoneyline(basketballHistory, {
    scheduled_at: "2026-02-01T00:30:00Z", home_team: "Alpha", away_team: "Beta",
  });
  assert.equal(result.model_id, KAIRO_BASKETBALL_MODEL_ID);
  assert.equal(result.calibrated, false);
  assert.equal(result.decision, "NO_BET");
  assert.ok(result.probability > 0 && result.probability < 1);
});

test("KAIRO basketball challenger excludes same-day and future results", () => {
  const fixture = { scheduled_at: "2026-01-05T23:00:00Z", home_team: "Alpha", away_team: "Beta" };
  const baseline = predictBasketballMoneyline(basketballHistory, fixture);
  const contaminated = predictBasketballMoneyline([
    ...basketballHistory,
    { game_date: "2026-01-05", season: "2025-26", home_team: "Alpha", away_team: "Beta", home_score: 80, away_score: 140 },
    { game_date: "2026-02-01", season: "2025-26", home_team: "Alpha", away_team: "Beta", home_score: 70, away_score: 150 },
  ], fixture);
  assert.equal(contaminated.probability, baseline.probability);
  assert.equal(contaminated.history_games, baseline.history_games);
});

test("KAIRO rejects invalid dates and identical or empty team identities", () => {
  assert.throws(() => predictFootball1X2(footballHistory, {
    scheduled_at: "2026-02-30T19:00:00Z", home_team: "Alpha", away_team: "Beta",
  }));
  assert.throws(() => predictFootball1X2(footballHistory, {
    scheduled_at: "2026-02-01T19:00:00Z", home_team: "Alpha FC", away_team: "Alpha",
  }));
  assert.throws(() => predictFootball1X2(footballHistory, {
    scheduled_at: "2026-02-01T19:00:00Z", home_team: "!!!", away_team: "Beta",
  }));
});

test("KAIRO remains finite when historical scores are all zero", () => {
  const result = predictFootball1X2([
    { match_date: "2026-01-01", home_team: "Alpha", away_team: "Beta", home_goals: 0, away_goals: 0 },
    { match_date: "2026-01-02", home_team: "Beta", away_team: "Alpha", home_goals: 0, away_goals: 0 },
  ], { scheduled_at: "2026-01-03T18:00:00Z", home_team: "Alpha", away_team: "Beta" });
  assert.ok(Object.values(result.probabilities).every(Number.isFinite));
  assert.ok(Math.abs(Object.values(result.probabilities).reduce((a, b) => a + b, 0) - 1) < 1e-10);
});

test("KAIRO basketball accepts timestamped history but excludes target-day results", () => {
  const history = basketballHistory.map((game) => ({
    ...game, game_date: game.game_date + "T23:00:00.000Z",
  }));
  const target = { scheduled_at: "2026-01-06T00:30:00Z", home_team: "Alpha", away_team: "Beta" };
  const timestamped = predictBasketballMoneyline(history, target);
  const dateOnly = predictBasketballMoneyline(basketballHistory, target);
  assert.equal(timestamped.probability, dateOnly.probability);
  assert.equal(timestamped.history_games, dateOnly.history_games);
});
