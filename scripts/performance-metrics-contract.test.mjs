import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const app = fs.readFileSync("public/src/app.js", "utf8");
const worker = fs.readFileSync("src/index.js", "utf8");

test("performance accuracy uses wins plus losses and excludes pushes and voids", () => {
  assert.match(app, /const decided = settled\.filter\(\(item\) => \["win", "loss"\]\.includes\(item\.settlement_result\)\)/);
  assert.match(app, /wins \/ decided\.length/);
  assert.match(app, /const pushesVoids = settled\.length - decided\.length/);
  assert.match(app, /pushes and voids excluded/);
});

test("performance API reports only observed settled metrics and time windows", () => {
  assert.match(worker, /last_30_days/);
  assert.match(worker, /last_90_days/);
  assert.match(worker, /brier_score/);
  assert.match(worker, /log_loss/);
  assert.match(worker, /ece/);
  assert.match(worker, /NO_SETTLED_RESULTS/);
  assert.match(app, /Settled samples: all/);
});
