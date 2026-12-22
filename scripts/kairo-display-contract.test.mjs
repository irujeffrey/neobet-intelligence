import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync("public/src/app.js", "utf8");
const start = source.indexOf("async function loadKairoBoard");
const end = source.indexOf("async function loadShadowLab", start);
const board = source.slice(start, end);

test("KAIRO page shows only Best Pick and one Pick of the Day", () => {
  assert.ok(start >= 0 && end > start);
  assert.match(board, /KAIRO Best Pick/);
  assert.match(board, /KAIRO Picks of the Day/);
  assert.match(board, /const item = qualifiedPicks\[0\]/);
  assert.doesNotMatch(board, /const groups = new Map/);
  assert.doesNotMatch(board, /className = "page-panel shadow-league"/);
  assert.doesNotMatch(board, /for \(const \[competition, fixtures\] of groups\)/);
  assert.doesNotMatch(board, /for \(const match of fixtures\)/);
});
