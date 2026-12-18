import assert from "node:assert/strict";
import test from "node:test";
import { competitionCodesFromTree, FALLBACK_CODES, seasonKeys } from "./football-competitions.mjs";

test("dynamic discovery keeps league files, deduplicates, and ignores cups", () => {
  const entries = [
    { path: "2024-25/en.1.json" }, { path: "2025-26/en.1.json" }, { path: "2025-26/es.1.json" },
    { path: "2025-26/en.2.json" }, { path: "2025-26/en.fa.json" }, { path: "README.md" },
  ];
  assert.deepEqual(competitionCodesFromTree(entries), ["en.1", "en.2", "es.1"]);
});

test("season keys respect calendar-year competitions", () => {
  assert.deepEqual(seasonKeys({ calendarYear: true }, 2024, 2025), ["2024", "2025"]);
  assert.deepEqual(seasonKeys({ calendarYear: false }, 2024, 2025), ["2024-25", "2025-26"]);
});

test("discovery fallback covers more than the original five leagues", () => {
  assert.ok(FALLBACK_CODES.length > 5);
  assert.ok(FALLBACK_CODES.includes("de.1"));
  assert.ok(FALLBACK_CODES.includes("es.1"));
});
