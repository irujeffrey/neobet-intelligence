import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const migration = fs.readFileSync("migrations/0009_godmode_foundation.sql", "utf8");
const worker = fs.readFileSync("src/index.js", "utf8");
const registry = fs.readFileSync("scripts/models/godmode/registry.mjs", "utf8");

test("GODMODE foundation is isolated and immutable", () => {
  for (const table of ["godmode_model_registry", "godmode_runs", "godmode_forecasts"]) assert.match(migration, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`));
  assert.match(migration, /decision TEXT NOT NULL DEFAULT 'NO BET' CHECK \(decision = 'NO BET'\)/);
  assert.match(migration, /status TEXT NOT NULL DEFAULT 'draft' CHECK \(status = 'draft'\)/);
  assert.match(migration, /calibrated INTEGER NOT NULL DEFAULT 0 CHECK \(calibrated = 0\)/);
  assert.match(migration, /godmode_forecasts_immutable_update/);
  assert.match(migration, /godmode_forecasts_immutable_delete/);
});

test("GODMODE has a separate registry and read-only production health routes", () => {
  assert.match(registry, /PLATFORM = "GODMODE"/);
  assert.match(worker, /url\.pathname === "\/api\/godmode\/health"/);
  assert.match(worker, /url\.pathname === "\/api\/godmode\/models"/);
  assert.match(worker, /url\.pathname === "\/api\/godmode\/forecasts"/);
  assert.match(worker, /Basketball forecasts remain hidden until provider public-display permission is approved/);
  assert.match(worker, /godmode_model_registry/);
  assert.doesNotMatch(worker, /godmode.*predictions.*NEOBET|NEOBET.*godmode.*predictions/);
});
