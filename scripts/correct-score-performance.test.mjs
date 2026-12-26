import test from "node:test";
import assert from "node:assert/strict";

function hits(scores, home, away) {
  const match = (item) => Number(item.home) === home && Number(item.away) === away;
  return [1, 3, 5].map((n) => scores.slice(0, n).some(match));
}

test("prospective exact-score hits use ranked top 1, 3 and 5 only", () => {
  const scores = ["2-1", "1-1", "1-0", "0-0", "3-1", "2-0"].map((value) => {
    const [home, away] = value.split("-").map(Number); return { home, away };
  });
  assert.deepEqual(hits(scores, 2, 1), [true, true, true]);
  assert.deepEqual(hits(scores, 1, 0), [false, true, true]);
  assert.deepEqual(hits(scores, 2, 0), [false, false, false]);
});

test("empty scoreline lists never count as hits", () => {
  assert.deepEqual(hits([], 0, 0), [false, false, false]);
});
