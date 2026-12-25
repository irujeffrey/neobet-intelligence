import fs from "node:fs";
import path from "node:path";
import { queryD1, sql, stableId } from "./models/d1.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const forecasts = await queryD1(`SELECT id, fixture_id, sport, model_id, prediction_timestamp, probabilities_json, uncertainty_json, data_snapshot_ref
  FROM godmode_forecasts WHERE status = 'draft' AND decision = 'NO BET' AND calibrated = 0`);
const challenges = await queryD1(`SELECT godmode_forecast_id, compared_system, compared_model_id, selection, compared_probability, godmode_probability, disagreement, report_json
  FROM godmode_blind_challenges`);
const statements = [];
let reports = 0;
for (const forecast of forecasts) {
  let payload;
  try { payload = JSON.parse(forecast.probabilities_json); } catch { continue; }
  const probabilities = payload.probabilities || {};
  const ranked = Object.entries(probabilities).filter(([, value]) => Number.isFinite(Number(value))).sort((a, b) => b[1] - a[1]);
  const top = ranked[0];
  const reportChallenges = challenges.filter((row) => row.godmode_forecast_id === forecast.id);
  const supporting = [];
  const contradictory = [];
  if (top) supporting.push({ type: "godmode_probability", selection: top[0], probability: top[1], evidence: "Independent GODMODE model output stored before comparison." });
  for (const row of reportChallenges) {
    const item = { system: row.compared_system, model_id: row.compared_model_id, selection: row.selection, compared_probability: row.compared_probability, godmode_probability: row.godmode_probability, disagreement: row.disagreement };
    if (row.selection === top?.[0] && Number(row.compared_probability) >= 0.5) supporting.push({ type: "challenger_alignment", ...item });
    else if (row.selection !== top?.[0] && Number(row.compared_probability) >= 0.5) contradictory.push({ type: "challenger_disagreement", ...item });
    else if (Number(row.disagreement) >= 0.2) contradictory.push({ type: "probability_disagreement", ...item });
  }
  const missing = [];
  if (!reportChallenges.length) missing.push("No stored NeoBet or KAIRO challenger row was available at report time.");
  missing.push("Verified lineup, injury, suspension, odds, and tactical information are not included in this score-history foundation report.");
  const uncertainty = { model_uncertainty: payload.uncertainty ?? forecast.uncertainty_json, sample_size: payload.sample_size ?? null, competition_mode: payload.competition_mode ?? null, calibration: "uncalibrated", data_snapshot_ref: forecast.data_snapshot_ref };
  const report = { forecast_id: forecast.id, generated_after_forecast: true, supporting_evidence: supporting, contradictory_evidence: contradictory, uncertainty, missing_information: missing, conclusion: contradictory.length ? "Evidence is mixed; no automatic qualification." : "No contradictory stored evidence was found; this is not a qualification." };
  statements.push(`INSERT OR IGNORE INTO godmode_adversarial_reports (id, godmode_forecast_id, generated_at, supporting_evidence_json, contradictory_evidence_json, uncertainty_json, missing_information_json) VALUES (${sql(stableId("GODMODE_AUTOPSY", forecast.id))}, ${sql(forecast.id)}, datetime('now'), ${sql(JSON.stringify(supporting))}, ${sql(JSON.stringify(contradictory))}, ${sql(JSON.stringify(uncertainty))}, ${sql(JSON.stringify(missing))});`);
  reports += 1;
}
const sqlPath = path.join(outputDir, "godmode-adversarial-reports.sql");
fs.writeFileSync(sqlPath, `${statements.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
const summary = { system: "GODMODE", forecasts_observed: forecasts.length, reports_prepared: reports, challenger_rows_observed: challenges.length, fabricated_facts: false, publication: "research reports only; no qualification or approval" };
fs.writeFileSync(path.join(outputDir, "godmode-adversarial-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# GODMODE adversarial reports\n\n- GODMODE forecasts observed: ${forecasts.length}\n- Reports prepared: ${reports}\n- Stored challenger rows observed: ${challenges.length}\n- Missing evidence is reported explicitly; no injuries, lineups, odds, or tactics were fabricated.\n- Reports do not qualify or approve picks.\n`);
