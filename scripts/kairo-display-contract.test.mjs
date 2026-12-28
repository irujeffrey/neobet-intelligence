import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync("public/src/app.js", "utf8");
const start = source.indexOf("async function loadKairoBoard");
const end = source.indexOf("async function loadShadowLab", start);
const board = source.slice(start, end);

test("KAIRO page shows one strongest visible selection", () => {
  assert.ok(start >= 0 && end > start);
  assert.match(board, /KAIRO Best Pick/);
  assert.match(board, /KAIRO's public board intentionally exposes one strongest research selection only/);
  assert.match(board, /return;/);
  assert.match(board, /SINGLE STRONGEST LEAN · NO BET/);
});
