import test from "node:test";
import assert from "node:assert/strict";
import { scorelineHitFlags, wasForecastSavedBeforeKickoff } from "./models/correct-score-performance.mjs";

test("prospective exact-score hits use ranked top 1, 3 and 5 only", () => {
  const scores = ["2-1", "1-1", "1-0", "0-0", "3-1", "2-0"].map((value) => {
    const [home, away] = value.split("-").map(Number); return { home, away };
  });
  assert.deepEqual(scorelineHitFlags(scores, 2, 1), { top1_hit: 1, top3_hit: 1, top5_hit: 1 });
  assert.deepEqual(scorelineHitFlags(scores, 1, 0), { top1_hit: 0, top3_hit: 1, top5_hit: 1 });
  assert.deepEqual(scorelineHitFlags(scores, 2, 0), { top1_hit: 0, top3_hit: 0, top5_hit: 0 });
});

test("empty or invalid scoreline lists never count as hits", () => {
  assert.deepEqual(scorelineHitFlags([], 0, 0), { top1_hit: 0, top3_hit: 0, top5_hit: 0 });
  assert.deepEqual(scorelineHitFlags(null, 0, 0), { top1_hit: 0, top3_hit: 0, top5_hit: 0 });
});

test("only forecasts created strictly before kick-off are eligible", () => {
  assert.equal(wasForecastSavedBeforeKickoff("2026-12-26T10:00:00Z", "2026-12-26T12:00:00Z"), true);
  assert.equal(wasForecastSavedBeforeKickoff("2026-12-26T12:00:00Z", "2026-12-26T12:00:00Z"), false);
  assert.equal(wasForecastSavedBeforeKickoff("2026-12-26T13:00:00Z", "2026-12-26T12:00:00Z"), false);
  assert.equal(wasForecastSavedBeforeKickoff("not-a-date", "2026-12-26T12:00:00Z"), false);
  assert.equal(wasForecastSavedBeforeKickoff(null, "2026-12-26T12:00:00Z"), false);
});
