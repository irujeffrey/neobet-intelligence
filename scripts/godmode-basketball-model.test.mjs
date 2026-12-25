import assert from "node:assert/strict";
import test from "node:test";
import { predictGodmodeBasketball } from "./models/godmode/basketball.mjs";

const history = Array.from({ length: 24 }, (_, index) => ({
  scheduled_at: `2024-${String(Math.floor(index / 2) + 1).padStart(2, "0")}-${index % 2 ? "15" : "01"}`,
  competition: "NBA", status: "finished", home_team: index % 2 ? "B" : "A", away_team: index % 2 ? "A" : "B",
  home_score: index % 3 ? 112 : 101, away_score: index % 4 ? 104 : 99,
}));
const fixture = { scheduled_at: "2025-01-01T00:00:00Z", competition: "NBA", home_team: "A", away_team: "B" };

test("GODMODE basketball net-rating model is normalized and overtime-aware", () => {
  const result = predictGodmodeBasketball(history, fixture);
  assert.ok(result.probabilities.home >= 0 && result.probabilities.home <= 1);
  assert.ok(Math.abs(result.probabilities.home + result.probabilities.away - 1) < 1e-12);
  assert.ok(result.margin_distribution.every((row) => row.probability >= 0));
  assert.ok(Math.abs(result.margin_distribution.reduce((sum, row) => sum + row.probability, 0) - 1) < 1e-12);
  assert.ok(result.overtime_risk >= 0 && result.overtime_risk <= 1);
  assert.equal(result.decision, "NO BET");
  assert.equal(result.calibrated, false);
});

test("GODMODE basketball model excludes target-day and future rows", () => {
  const future = { ...history[0], scheduled_at: "2025-01-01T02:00:00Z", home_score: 300, away_score: 0 };
  const before = predictGodmodeBasketball(history, fixture);
  const after = predictGodmodeBasketball([...history, future], fixture);
  assert.deepEqual(after.probabilities, before.probabilities);
  assert.deepEqual(after.margin_distribution, before.margin_distribution);
});
