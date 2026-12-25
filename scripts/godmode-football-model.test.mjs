import assert from "node:assert/strict";
import test from "node:test";
import { predictGodmodeFootball } from "./models/godmode/football.mjs";

const history = Array.from({ length: 24 }, (_, index) => ({
  match_date: `2024-${String(Math.floor(index / 2) + 1).padStart(2, "0")}-${index % 2 ? "15" : "01"}`,
  competition_name: "Test League", competition_code: "TL",
  home_team: index % 2 ? "B" : "A", away_team: index % 2 ? "A" : "B",
  home_goals: index % 3 ? 2 : 1, away_goals: index % 4 ? 1 : 0,
}));
const fixture = { scheduled_at: "2025-01-01T15:00:00Z", competition: "Test League", home_team: "A", away_team: "B" };

test("GODMODE football Poisson model is normalized, independent, and safe", () => {
  const result = predictGodmodeFootball(history, fixture);
  const total = result.scoreline.reduce((sum, row) => sum + row.probability, 0);
  assert.ok(Math.abs(total - 1) < 1e-12);
  assert.ok(Math.abs(Object.values(result.probabilities).reduce((sum, value) => sum + value, 0) - 1) < 1e-12);
  assert.ok(result.probabilities.home >= 0 && result.probabilities.draw >= 0 && result.probabilities.away >= 0);
  assert.equal(result.decision, "NO BET");
  assert.equal(result.status, "draft");
  assert.equal(result.calibrated, false);
  assert.equal(result.competition_mode, "competition");
});

test("GODMODE football model excludes target-day and future rows", () => {
  const future = { ...history[0], match_date: "2025-01-01", home_goals: 99, away_goals: 0 };
  const later = { ...history[0], match_date: "2025-02-01", home_goals: 99, away_goals: 0 };
  const before = predictGodmodeFootball(history, fixture);
  const after = predictGodmodeFootball([...history, future, later], fixture);
  assert.deepEqual(after.probabilities, before.probabilities);
  assert.deepEqual(after.scoreline, before.scoreline);
});
