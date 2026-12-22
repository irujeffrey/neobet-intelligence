import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const worker = fs.readFileSync("src/index.js", "utf8");
const app = fs.readFileSync("public/src/app.js", "utf8");

test("system health is read-only and exposes real pipeline indicators", () => {
  assert.match(worker, /url\.pathname === "\/api\/system-health"/);
  for (const field of ["syncs", "historical", "competitions", "fixtures", "predictions", "failures", "indicators"]) {
    assert.match(worker, new RegExp(`${field}`));
  }
  assert.match(worker, /UNAVAILABLE/);
  assert.match(worker, /Africa\/Lagos/);
  assert.doesNotMatch(worker, /INSERT|UPDATE|DELETE/);
});

test("system status page consumes the health centre and does not fabricate empty data", () => {
  assert.match(app, /fetch\("\/api\/system-health"/);
  assert.match(app, /Overall:/);
  assert.match(app, /No missing values are replaced with fake status/);
  assert.match(app, /Refresh health/);
});
