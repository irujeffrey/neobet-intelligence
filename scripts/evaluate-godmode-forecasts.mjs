import fs from "node:fs";
import path from "node:path";
import { queryD1, sql, stableId } from "./models/d1.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const rows = await queryD1(`SELECT g.id, g.sport, g.probabilities_json, g.created_at, f.status, f.home_score, f.away_score, f.scheduled_at
  FROM godmode_forecasts g JOIN fixtures f ON f.id = g.fixture_id
  WHERE g.status = 'draft' AND g.decision = 'NO BET' AND g.calibrated = 0 AND f.status = 'finished' AND f.home_score IS NOT NULL AND f.away_score IS NOT NULL`);
const statements = [];
for (const row of rows) {
  let payload; try { payload = JSON.parse(row.probabilities_json); } catch { continue; }
  const probabilities = payload.probabilities || {};
  const actual = row.sport === "football" ? (Number(row.home_score) > Number(row.away_score) ? "home" : Number(row.home_score) < Number(row.away_score) ? "away" : "draw") : (Number(row.home_score) > Number(row.away_score) ? "home" : "away");
  const outcomes = row.sport === "football" ? ["home", "draw", "away"] : ["home", "away"];
  const predicted = outcomes.reduce((best, name) => Number(probabilities[name] || 0) > Number(probabilities[best] || 0) ? name : best, outcomes[0]);
  const brier = outcomes.reduce((sum, name) => sum + (Number(probabilities[name] || 0) - (name === actual ? 1 : 0)) ** 2, 0);
  const logLoss = -Math.log(Math.max(1e-12, Number(probabilities[actual] || 0)));
  const forecastTime = Date.parse(row.created_at); const kickoff = Date.parse(row.scheduled_at);
  const population = Number.isFinite(forecastTime) && Number.isFinite(kickoff) && forecastTime < kickoff ? "pre_kickoff_forecasts_with_verified_finished_result" : "excluded_non_pre_kickoff";
  if (population === "excluded_non_pre_kickoff") continue;
  const id = stableId("GODMODE_EVAL", row.id);
  statements.push(`INSERT OR IGNORE INTO godmode_forecast_evaluations (id, godmode_forecast_id, evaluated_at, result_source, actual_outcome, predicted_outcome, accuracy, brier_score, log_loss, sample_population) VALUES (${sql(id)}, ${sql(row.id)}, datetime('now'), 'fixtures table verified finished result', ${sql(actual)}, ${sql(predicted)}, ${predicted === actual ? 1 : 0}, ${brier}, ${logLoss}, ${sql(population)});`);
}
const sqlPath = path.join(outputDir, "godmode-forecast-evaluations.sql");
fs.writeFileSync(sqlPath, `${statements.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
const summary = { system: "GODMODE", completed_rows_observed: rows.length, evaluations_prepared: statements.length, chronological_population: "pre-kickoff forecasts with verified finished results only", publication: "evaluation only" };
fs.writeFileSync(path.join(outputDir, "godmode-evaluation-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# GODMODE continuous evaluation\n\n- Completed fixture rows observed: ${rows.length}\n- Evaluations prepared: ${statements.length}\n- Population: pre-kickoff forecasts with verified finished results only\n- Metrics: accuracy, Brier score, and log loss\n- Historical forecasts remain immutable.\n`);
