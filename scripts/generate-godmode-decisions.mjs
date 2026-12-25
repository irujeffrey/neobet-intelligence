import fs from "node:fs";
import path from "node:path";
import { queryD1, sql, stableId } from "./models/d1.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const forecasts = await queryD1(`SELECT id, sport, probabilities_json FROM godmode_forecasts WHERE status = 'draft' AND decision = 'NO BET' AND calibrated = 0`);
const confidence = await queryD1("SELECT godmode_forecast_id, probability_confidence, reliability_score, uncertainty_score, reliability_status FROM godmode_confidence_assessments").catch(() => []);
const intelligence = await queryD1("SELECT godmode_forecast_id, data_quality FROM godmode_match_intelligence").catch(() => []);
const anomalies = await queryD1("SELECT godmode_forecast_id, severity, suspicious FROM godmode_anomalies").catch(() => []);
const challenges = await queryD1("SELECT godmode_forecast_id, disagreement FROM godmode_blind_challenges").catch(() => []);
const statements = [];
for (const forecast of forecasts) {
  let payload; try { payload = JSON.parse(forecast.probabilities_json); } catch { continue; }
  const probabilities = Object.values(payload.probabilities || {}).map(Number).filter(Number.isFinite);
  const maximumProbability = probabilities.length ? Math.max(...probabilities) : 0;
  const c = confidence.find((row) => row.godmode_forecast_id === forecast.id);
  const info = intelligence.find((row) => row.godmode_forecast_id === forecast.id);
  const anomaly = anomalies.find((row) => row.godmode_forecast_id === forecast.id);
  const disagreement = challenges.filter((row) => row.godmode_forecast_id === forecast.id).map((row) => Number(row.disagreement)).filter(Number.isFinite);
  const meanDisagreement = disagreement.length ? disagreement.reduce((sum, value) => sum + value, 0) / disagreement.length : null;
  const probabilityConfidence = Number(c?.probability_confidence ?? 0);
  const reliability = Number(c?.reliability_score ?? 0);
  const uncertainty = Number(c?.uncertainty_score ?? 1);
  const anomalyPenalty = anomaly?.severity === "critical" ? 0.35 : anomaly?.severity === "warning" ? 0.15 : 0;
  const qualityFactor = info?.data_quality === "good" ? 1 : info?.data_quality === "fair" ? 0.8 : info?.data_quality === "poor" ? 0.5 : 0.25;
  const score = Math.min(1, Math.max(0, (maximumProbability * 0.35) + (probabilityConfidence * 0.2) + (reliability * 0.2) + ((1 - uncertainty) * 0.15) + (qualityFactor * 0.1) - anomalyPenalty));
  const blockers = ["GODMODE is research-only and never auto-approves picks.", "No calibrated production sample authorizes publication.", "Decision is forced to NO BET, draft, and uncalibrated."];
  if (!c) blockers.push("No confidence assessment was available.");
  if (!info || info.data_quality !== "good") blockers.push("Verified match-intelligence quality is not good.");
  if (anomaly?.severity === "critical" || anomaly?.severity === "warning") blockers.push(`Anomaly severity is ${anomaly.severity}.`);
  const evidence = { sport: forecast.sport, maximum_probability: maximumProbability, probability_confidence: probabilityConfidence, reliability_score: reliability, uncertainty_score: uncertainty, data_quality: info?.data_quality || "unavailable", anomaly_severity: anomaly?.severity || "none", challenger_disagreement: meanDisagreement, decision_score: score, engine: "GODMODE Supreme Decision Engine", publication: "not permitted" };
  statements.push(`INSERT OR IGNORE INTO godmode_decisions (id, godmode_forecast_id, generated_at, decision_label, status, calibrated, decision_score, confidence_tier, evidence_json, blockers_json) VALUES (${sql(stableId("GODMODE_DECISION", forecast.id))}, ${sql(forecast.id)}, datetime('now'), 'NO BET', 'draft', 0, ${score}, 'research_only', ${sql(JSON.stringify(evidence))}, ${sql(JSON.stringify(blockers))});`);
}
const sqlPath = path.join(outputDir, "godmode-decisions.sql");
fs.writeFileSync(sqlPath, `${statements.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
const summary = { system: "GODMODE", forecasts_observed: forecasts.length, decisions_prepared: statements.length, decision_label: "NO BET", status: "draft", calibrated: 0, publication: "blocked" };
fs.writeFileSync(path.join(outputDir, "godmode-decisions-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# GODMODE Supreme Decision Engine\n\n- Forecasts observed: ${forecasts.length}\n- Research decisions prepared: ${statements.length}\n- Decision label: NO BET\n- Status: draft; calibrated: 0\n- Publication and automatic approval: blocked\n`);
