import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("GODMODE Supreme Decision Engine is research-only and cannot approve picks", () => {
  const migration = fs.readFileSync("migrations/0020_godmode_decisions.sql", "utf8");
  const generator = fs.readFileSync("scripts/generate-godmode-decisions.mjs", "utf8");
  const verifier = fs.readFileSync("scripts/verify-godmode-decisions.mjs", "utf8");
  assert.match(migration, /decision_label TEXT NOT NULL CHECK \(decision_label = 'NO BET'\)/);
  assert.match(migration, /status TEXT NOT NULL CHECK \(status = 'draft'\)/);
  assert.match(migration, /calibrated INTEGER NOT NULL DEFAULT 0 CHECK \(calibrated = 0\)/);
  assert.match(generator, /publication: "not permitted"/);
  assert.match(generator, /decision_label, status, calibrated/);
  assert.match(verifier, /safe_no_bet_drafts/);
});
