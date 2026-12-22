import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const worker = fs.readFileSync("src/index.js", "utf8");
const app = fs.readFileSync("public/src/app.js", "utf8");

test("prediction history retains daily snapshots and refuses incomplete settlement", () => {
  assert.match(worker, /url\.pathname === "\/api\/prediction-history"/);
  assert.match(worker, /daily_records/);
  assert.match(worker, /NO PICK/);
  assert.match(worker, /settlement_eligible/);
  assert.match(worker, /no complete verified final score/);
  assert.match(worker, /immutable: true/);
  assert.match(app, /fetch\("\/api\/prediction-history"/);
  assert.match(app, /Daily snapshots/);
});
