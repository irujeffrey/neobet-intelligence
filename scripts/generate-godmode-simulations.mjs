import fs from "node:fs";
import path from "node:path";
import { queryD1, sql, stableId } from "./models/d1.mjs";
import { simulateForecast, simulateSensitivity } from "./models/godmode/simulation.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const count = Math.min(100000, Math.max(1000, Number(process.env.GODMODE_SIMULATIONS || 5000)));
const forecasts = await queryD1("SELECT id, probabilities_json FROM godmode_forecasts WHERE status = 'draft' AND decision = 'NO BET' AND calibrated = 0");
const statements = [];
for (const forecast of forecasts) {
  let payload; try { payload = JSON.parse(forecast.probabilities_json); } catch { continue; }
  const probabilities = payload.probabilities;
  if (!probabilities) continue;
  const seed = stableId("GODMODE_SIM", forecast.id);
  const simulation = simulateForecast(probabilities, seed, count);
  const sensitivity = simulateSensitivity(probabilities, seed, count);
  statements.push(`INSERT OR IGNORE INTO godmode_scenario_simulations (id, godmode_forecast_id, generated_at, simulation_count, random_seed, outcome_distribution_json, sensitivity_json, favourite_flip_conditions_json) VALUES (${sql(stableId("GODMODE_SIM_RECORD", forecast.id))}, ${sql(forecast.id)}, datetime('now'), ${count}, ${sql(seed)}, ${sql(JSON.stringify(simulation))}, ${sql(JSON.stringify(sensitivity.sensitivity))}, ${sql(JSON.stringify(sensitivity.favourite_changes))});`);
}
const sqlPath = path.join(outputDir, "godmode-simulations.sql");
fs.writeFileSync(sqlPath, `${statements.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
const summary = { system: "GODMODE", forecasts_observed: forecasts.length, simulations_prepared: statements.length, simulation_count_per_forecast: count, reproducible: true, publication: "research simulations only" };
fs.writeFileSync(path.join(outputDir, "godmode-simulations-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# GODMODE scenario simulation\n\n- Forecasts observed: ${forecasts.length}\n- Simulation records prepared: ${statements.length}\n- Simulations per forecast: ${count}\n- Random seeds recorded: yes\n- Sensitivity and favourite-flip conditions recorded: yes\n`);
