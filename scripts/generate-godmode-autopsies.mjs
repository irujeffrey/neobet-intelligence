import fs from "node:fs";
import path from "node:path";
import { queryD1, sql, stableId } from "./models/d1.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const rows = await queryD1(`SELECT e.id AS evaluation_id, e.godmode_forecast_id, e.actual_outcome, e.predicted_outcome, e.accuracy, e.brier_score, e.log_loss,
  g.probabilities_json, g.uncertainty_json, g.data_snapshot_ref
  FROM godmode_forecast_evaluations e JOIN godmode_forecasts g ON g.id = e.godmode_forecast_id`);
const statements = [];
for (const row of rows) {
  let payload; try { payload = JSON.parse(row.probabilities_json); } catch { payload = {}; }
  const observedProbability = Number(payload.probabilities?.[row.actual_outcome] || 0);
  const possible = row.accuracy ? [] : ["team-strength estimation error", "probability distribution misspecification", "unobserved match information"];
  const unresolved = ["The available records do not identify a single causal reason for this outcome.", "No automatic retraining or model replacement is authorized by this autopsy."];
  const evidence = { actual_outcome: row.actual_outcome, predicted_outcome: row.predicted_outcome, accuracy: Number(row.accuracy), brier_score: row.brier_score, log_loss: row.log_loss, probability_assigned_to_actual: observedProbability, data_snapshot_ref: row.data_snapshot_ref, uncertainty: payload.uncertainty ?? row.uncertainty_json };
  statements.push(`INSERT OR IGNORE INTO godmode_prediction_autopsies (id, godmode_forecast_id, evaluation_id, generated_at, outcome_assessment, evidence_json, possible_error_sources_json, unresolved_questions_json, uncertainty_consistency, report_status) VALUES (${sql(stableId("GODMODE_AUTOPSY_FINAL", row.godmode_forecast_id))}, ${sql(row.godmode_forecast_id)}, ${sql(row.evaluation_id)}, datetime('now'), ${sql(Number(row.accuracy) ? 'correct' : 'incorrect')}, ${sql(JSON.stringify(evidence))}, ${sql(JSON.stringify(possible))}, ${sql(JSON.stringify(unresolved))}, ${sql(Number(row.accuracy) ? 'consistent' : 'not_assessed')}, 'research');`);
}
const sqlPath = path.join(outputDir, "godmode-autopsies.sql");
fs.writeFileSync(sqlPath, `${statements.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
const summary = { system: "GODMODE", evaluations_observed: rows.length, autopsies_prepared: statements.length, automatic_retraining: false, publication: "research autopsies only" };
fs.writeFileSync(path.join(outputDir, "godmode-autopsy-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# GODMODE prediction autopsies\n\n- Evaluations observed: ${rows.length}\n- Autopsies prepared: ${statements.length}\n- Possible causes are labelled as hypotheses, not facts.\n- Automatic retraining/replacement: disabled.\n`);
