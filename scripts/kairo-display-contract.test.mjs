import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync("public/src/app.js", "utf8");
const start = source.indexOf("async function loadKairoBoard");
const end = source.indexOf("async function loadShadowLab", start);
const board = source.slice(start, end);

test("KAIRO page shows Best Pick, Picks of the Day, and all predictions", () => {
  assert.ok(start >= 0 && end > start);
  assert.match(board, /KAIRO Best Pick/);
  assert.match(board, /KAIRO Picks of the Day/);
  assert.match(board, /const item = qualifiedPicks\[0\]/);
  assert.match(board, /All KAIRO Predictions/);
  assert.match(board, /matches\.forEach\(\(match\) =>/);
  assert.match(board, /const leadingOutcome = \["home", "draw", "away"\]/);
  assert.match(board, /Home win/);
  assert.match(board, /Away win/);
  assert.match(board, /KAIRO · EXPERIMENTAL · NO BET · UNCALIBRATED/);
});
