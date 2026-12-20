import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const app = fs.readFileSync("public/src/app.js", "utf8");

test("performance accuracy uses wins plus losses and excludes pushes and voids", () => {
  assert.match(app, /const decided = settled\.filter\(\(item\) => \["win", "loss"\]\.includes\(item\.settlement_result\)\)/);
  assert.match(app, /wins \/ decided\.length/);
  assert.match(app, /const pushesVoids = settled\.length - decided\.length/);
  assert.match(app, /pushes and voids excluded/);
});
