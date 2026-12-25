import fs from "node:fs";
import path from "node:path";
import { queryD1, sql, stableId } from "./models/d1.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const forecasts = await queryD1(`SELECT id, fixture_id, sport, model_id, prediction_timestamp, probabilities_json
  FROM godmode_forecasts WHERE status = 'draft' AND decision = 'NO BET' AND calibrated = 0`);
const challengerRows = await queryD1(`SELECT fixture_id, sport, platform, model_version_id, selection, probability, created_at
  FROM predictions WHERE platform IN ('NEOBET', 'KAIRO') AND status = 'draft' AND decision = 'no_bet' AND calibrated = 0`);
const statements = [];
let comparisons = 0; let skipped = 0;
for (const forecast of forecasts) {
  let payload;
  try { payload = JSON.parse(forecast.probabilities_json); } catch { skipped += 1; continue; }
  const probabilities = payload.probabilities || {};
  const candidates = challengerRows.filter((row) => row.fixture_id === forecast.fixture_id && row.sport === forecast.sport);
  for (const row of candidates) {
    const godmodeProbability = Number(probabilities[row.selection]);
    if (!Number.isFinite(godmodeProbability)) continue;
    const comparedProbability = Number(row.probability);
    const disagreement = Number.isFinite(comparedProbability) ? Math.abs(godmodeProbability - comparedProbability) : null;
    const report = { blind_order: "GODMODE forecast persisted before challenger comparison", godmode_forecast_id: forecast.id, godmode_prediction_timestamp: forecast.prediction_timestamp, compared_system: row.platform, compared_model_id: row.model_version_id, selection: row.selection, godmode_probability: godmodeProbability, compared_probability: Number.isFinite(comparedProbability) ? comparedProbability : null, disagreement, source: "stored draft rows only; no challenger output used by GODMODE forecast generation" };
    const id = stableId("GODMODE_CHALLENGE", forecast.id, row.platform, row.model_version_id, row.selection);
    statements.push(`INSERT OR IGNORE INTO godmode_blind_challenges (id, godmode_forecast_id, fixture_id, sport, compared_system, compared_model_id, comparison_timestamp, godmode_prediction_timestamp, compared_probability, godmode_probability, selection, disagreement, report_json) VALUES (${sql(id)}, ${sql(forecast.id)}, ${sql(forecast.fixture_id)}, ${sql(forecast.sport)}, ${sql(row.platform)}, ${sql(row.model_version_id)}, datetime('now'), ${sql(forecast.prediction_timestamp)}, ${Number.isFinite(comparedProbability) ? comparedProbability : 'NULL'}, ${godmodeProbability}, ${sql(row.selection)}, ${disagreement === null ? 'NULL' : disagreement}, ${sql(JSON.stringify(report))});`);
    comparisons += 1;
  }
}
const sqlPath = path.join(outputDir, "godmode-blind-challenges.sql");
fs.writeFileSync(sqlPath, `${statements.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
const summary = { system: "GODMODE", forecasts_observed: forecasts.length, challenger_rows_observed: challengerRows.length, comparisons_prepared: comparisons, skipped_forecasts: skipped, blind_order_enforced: true, publication: "research comparisons only; no approval" };
fs.writeFileSync(path.join(outputDir, "godmode-blind-challenge-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# GODMODE blind challenger comparison\n\n- GODMODE forecasts observed: ${forecasts.length}\n- Challenger rows observed after independent forecasts: ${challengerRows.length}\n- Comparisons prepared: ${comparisons}\n- Forecast generation never reads challenger prediction tables.\n- No model is promoted; comparisons do not authorize publication.\n`);
