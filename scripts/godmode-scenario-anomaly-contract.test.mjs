import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { simulateForecast, simulateSensitivity } from "./models/godmode/simulation.mjs";

test("GODMODE simulations are reproducible and normalized", () => {
  const first = simulateForecast({ home: 0.5, draw: 0.2, away: 0.3 }, "abcdef12", 1000);
  const repeated = simulateForecast({ home: 0.5, draw: 0.2, away: 0.3 }, "abcdef12", 1000);
  assert.deepEqual(repeated, first);
  assert.equal(first.count, 1000);
  assert.equal(Object.values(first.counts).reduce((sum, value) => sum + value, 0), 1000);
  assert.ok(Math.abs(Object.values(first.distribution).reduce((sum, value) => sum + value, 0) - 1) < 1e-12);
  assert.ok(Array.isArray(simulateSensitivity({ home: 0.5, draw: 0.2, away: 0.3 }, "abcdef12", 100).sensitivity));
});

test("GODMODE simulation and anomaly migrations are immutable and never auto-suspicious", () => {
  const simulation = fs.readFileSync("migrations/0015_godmode_scenario_simulations.sql", "utf8");
  const anomalies = fs.readFileSync("migrations/0016_godmode_anomalies.sql", "utf8");
  assert.match(simulation, /godmode_simulations_immutable_update/);
  assert.match(simulation, /random_seed/);
  assert.match(simulation, /simulation_count/);
  assert.match(anomalies, /suspicious INTEGER NOT NULL DEFAULT 0 CHECK \(suspicious = 0\)/);
  assert.match(anomalies, /godmode_anomalies_immutable_delete/);
});
