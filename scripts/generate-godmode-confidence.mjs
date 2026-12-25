import fs from "node:fs";
import path from "node:path";
import { queryD1, sql, stableId } from "./models/d1.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const forecasts = await queryD1("SELECT id, sport, probabilities_json, uncertainty_json FROM godmode_forecasts WHERE status = 'draft' AND decision = 'NO BET' AND calibrated = 0");
const challenges = await queryD1("SELECT godmode_forecast_id, disagreement FROM godmode_blind_challenges");
const evaluations = await queryD1("SELECT godmode_forecast_id FROM godmode_forecast_evaluations").catch(() => []);
const statements = [];
for (const forecast of forecasts) {
  let payload; try { payload = JSON.parse(forecast.probabilities_json); } catch { continue; }
  const probabilities = Object.values(payload.probabilities || {}).map(Number).filter(Number.isFinite);
  const maxProbability = probabilities.length ? Math.max(...probabilities) : 0;
  const uncertainty = Math.min(1, Math.max(0, Number(payload.uncertainty ?? JSON.parse(forecast.uncertainty_json || "{}")?.value ?? 1)));
  const disagreementRows = challenges.filter((row) => row.godmode_forecast_id === forecast.id).map((row) => Number(row.disagreement)).filter(Number.isFinite);
  const disagreement = disagreementRows.length ? Math.min(1, disagreementRows.reduce((sum, value) => sum + value, 0) / disagreementRows.length) : 0.25;
  const sampleSize = Number(payload.sample_size || 0);
  const probabilityConfidence = Math.min(1, Math.max(0, (maxProbability - 1 / probabilities.length) / Math.max(0.01, 1 - 1 / probabilities.length)));
  const reliabilityScore = Math.min(1, Math.max(0, (Math.min(1, sampleSize / 100) * 0.45) + ((1 - uncertainty) * 0.35) + ((1 - disagreement) * 0.2)));
  const calibrationStatus = evaluations.some((row) => row.godmode_forecast_id === forecast.id) ? "evaluation_only" : "insufficient_sample";
  const reliabilityStatus = reliabilityScore >= 0.7 && calibrationStatus !== "insufficient_sample" ? "supported" : "provisional";
  const missing = ["No calibrated GODMODE sample is available for this forecast.", "Reliability is not inferred from a single high probability."];
  if (!disagreementRows.length) missing.push("No paired challenger disagreement was available.");
  const metrics = { maximum_probability: maxProbability, sample_size: sampleSize, mean_challenger_disagreement: disagreementRows.length ? disagreement : null, prediction_uncertainty: uncertainty, probability_confidence: probabilityConfidence, reliability_score: reliabilityScore, calibration_status: calibrationStatus };
  statements.push(`INSERT OR IGNORE INTO godmode_confidence_assessments (id, godmode_forecast_id, generated_at, probability_confidence, reliability_score, uncertainty_score, calibration_status, reliability_status, metrics_json, missing_information_json) VALUES (${sql(stableId("GODMODE_CONFIDENCE", forecast.id))}, ${sql(forecast.id)}, datetime('now'), ${probabilityConfidence}, ${reliabilityScore}, ${uncertainty}, ${sql(calibrationStatus)}, ${sql(reliabilityStatus)}, ${sql(JSON.stringify(metrics))}, ${sql(JSON.stringify(missing))});`);
}
const sqlPath = path.join(outputDir, "godmode-confidence.sql");
fs.writeFileSync(sqlPath, `${statements.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
const summary = { system: "GODMODE", forecasts_observed: forecasts.length, assessments_prepared: statements.length, calibration_status: "insufficient_sample unless a settled evaluation record exists", publication: "research only; no approval" };
fs.writeFileSync(path.join(outputDir, "godmode-confidence-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# GODMODE confidence and uncertainty\n\n- Forecasts observed: ${forecasts.length}\n- Assessments prepared: ${statements.length}\n- Calibration: no claim without settled evaluation samples\n- Reliability: reported separately from probability\n- No automatic qualification or approval.\n`);
