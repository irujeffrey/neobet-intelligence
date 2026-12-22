import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const worker = fs.readFileSync("src/index.js", "utf8");

test("basketball intelligence stays experimental and reports real winner-only metrics", () => {
  assert.match(worker, /url\.pathname === "\/api\/basketball-shadow-lab"/);
  for (const field of ["accuracy", "brier_score", "log_loss", "ece", "calibration_bins", "team_strength", "winner only", "WNBA: \"not enabled"]) {
    assert.match(worker, new RegExp(field));
  }
  assert.match(worker, /all_rows_no_bet: true/);
  assert.match(worker, /calibrated: false/);
});
