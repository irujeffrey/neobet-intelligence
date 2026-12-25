import fs from "node:fs";
import path from "node:path";
import { queryD1, sql, stableId } from "./models/d1.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const forecasts = await queryD1("SELECT id, fixture_id, sport, probabilities_json, uncertainty_json, data_snapshot_ref FROM godmode_forecasts WHERE status = 'draft' AND decision = 'NO BET' AND calibrated = 0");
const challenges = await queryD1("SELECT godmode_forecast_id, disagreement, compared_system, compared_model_id FROM godmode_blind_challenges");
const intelligence = await queryD1("SELECT godmode_forecast_id, data_quality, missing_information_json FROM godmode_match_intelligence");
const statements = [];
for (const forecast of forecasts) {
  const flags = []; const evidence = [];
  let payload; try { payload = JSON.parse(forecast.probabilities_json); } catch { flags.push("invalid_probability_json"); }
  const probabilities = payload?.probabilities || {};
  const values = Object.values(probabilities).map(Number);
  if (!values.length || values.some((value) => !Number.isFinite(value) || value < 0 || value > 1)) flags.push("invalid_probability_value");
  if (values.length && Math.abs(values.reduce((sum, value) => sum + value, 0) - 1) > 1e-6 && forecast.sport === "football") flags.push("football_probability_sum_not_one");
  const relatedChallenges = challenges.filter((row) => row.godmode_forecast_id === forecast.id);
  const highDisagreement = relatedChallenges.filter((row) => Number(row.disagreement) >= 0.2);
  if (highDisagreement.length) { flags.push("abnormal_model_disagreement"); evidence.push({ type: "challenger_disagreement", rows: highDisagreement }); }
  const report = intelligence.find((row) => row.godmode_forecast_id === forecast.id);
  if (!report) flags.push("missing_match_intelligence");
  if (Number(payload?.uncertainty ?? 1) >= 0.5) flags.push("high_distributional_uncertainty");
  if (report?.data_quality && report.data_quality !== "good") flags.push("fixture_data_quality_not_good");
  if (report?.missing_information_json) evidence.push({ type: "missing_information", value: JSON.parse(report.missing_information_json) });
  const severity = flags.includes("invalid_probability_json") || flags.includes("invalid_probability_value") ? "critical" : flags.length ? "warning" : "none";
  statements.push(`INSERT OR IGNORE INTO godmode_anomalies (id, godmode_forecast_id, generated_at, flags_json, evidence_json, severity, suspicious) VALUES (${sql(stableId("GODMODE_ANOMALY", forecast.id))}, ${sql(forecast.id)}, datetime('now'), ${sql(JSON.stringify(flags))}, ${sql(JSON.stringify(evidence))}, ${sql(severity)}, 0);`);
}
const sqlPath = path.join(outputDir, "godmode-anomalies.sql");
fs.writeFileSync(sqlPath, `${statements.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
const summary = { system: "GODMODE", forecasts_observed: forecasts.length, anomaly_reports_prepared: statements.length, suspicious_labels: 0, publication: "research anomaly flags only" };
fs.writeFileSync(path.join(outputDir, "godmode-anomalies-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# GODMODE anomaly detection\n\n- Forecasts observed: ${forecasts.length}\n- Anomaly reports prepared: ${statements.length}\n- Automatic suspicious labels: 0\n- Flags are evidence-backed and remain research diagnostics.\n`);
