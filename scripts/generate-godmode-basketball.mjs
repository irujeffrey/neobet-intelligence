import fs from "node:fs";
import path from "node:path";
import { queryD1, sql, stableId } from "./models/d1.mjs";
import { GODMODE_BASKETBALL_MODEL, predictGodmodeBasketball } from "./models/godmode/basketball.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const history = await queryD1(`SELECT f.scheduled_at, f.status, f.home_score, f.away_score, c.name AS competition, home.name AS home_team, away.name AS away_team
  FROM fixtures f LEFT JOIN competitions c ON c.id = f.competition_id JOIN teams home ON home.id = f.home_team_id JOIN teams away ON away.id = f.away_team_id
  WHERE f.sport = 'basketball' AND f.status = 'finished' AND f.home_score IS NOT NULL AND f.away_score IS NOT NULL ORDER BY f.scheduled_at ASC`);
const fixtures = await queryD1(`SELECT f.id AS fixture_id, f.scheduled_at, f.data_quality, c.name AS competition, home.name AS home_team, away.name AS away_team
  FROM fixtures f LEFT JOIN competitions c ON c.id = f.competition_id JOIN teams home ON home.id = f.home_team_id JOIN teams away ON away.id = f.away_team_id
  WHERE f.sport = 'basketball' AND f.status = 'scheduled' AND f.scheduled_at >= datetime('now') AND f.scheduled_at < datetime('now', '+30 days') ORDER BY f.scheduled_at ASC LIMIT 500`);

const statements = [`INSERT OR IGNORE INTO godmode_model_registry (id, sport, model_name, version, family, implementation_status, calibration_status) VALUES (${sql(GODMODE_BASKETBALL_MODEL.id)}, 'basketball', ${sql(GODMODE_BASKETBALL_MODEL.name)}, ${sql(GODMODE_BASKETBALL_MODEL.version)}, ${sql(GODMODE_BASKETBALL_MODEL.family)}, 'experimental', 'uncalibrated');`];
let prepared = 0; let skipped = 0; const skipReasons = { no_history: 0, insufficient_history: 0 };
for (const fixture of fixtures) {
  const prediction = predictGodmodeBasketball(history, fixture);
  if (!prediction.sample_size) { skipped += 1; skipReasons.no_history += 1; continue; }
  if (prediction.sample_size < 10) { skipped += 1; skipReasons.insufficient_history += 1; continue; }
  const id = stableId("GODMODE", GODMODE_BASKETBALL_MODEL.id, fixture.fixture_id, prediction.data_cutoff);
  const snapshot = `api-ninjas:${fixture.competition || "unknown"}:${prediction.data_cutoff}:completed-before-cutoff`;
  const payload = { probabilities: prediction.probabilities, expected_score: prediction.expected_score, margin_distribution: prediction.margin_distribution, overtime_risk: prediction.overtime_risk, uncertainty: prediction.uncertainty, sample_size: prediction.sample_size, competition_mode: prediction.competition_mode };
  statements.push(`INSERT OR IGNORE INTO godmode_forecasts (id, fixture_id, sport, competition, model_id, prediction_timestamp, kickoff_timestamp, data_snapshot_ref, probabilities_json, uncertainty_json, decision, status, calibrated, evaluation_status) VALUES (${sql(id)}, ${sql(fixture.fixture_id)}, 'basketball', ${sql(fixture.competition)}, ${sql(GODMODE_BASKETBALL_MODEL.id)}, datetime('now'), ${sql(fixture.scheduled_at)}, ${sql(snapshot)}, ${sql(JSON.stringify(payload))}, ${sql(JSON.stringify({ value: prediction.uncertainty, sample_size: prediction.sample_size, overtime_risk: prediction.overtime_risk }))}, 'NO BET', 'draft', 0, 'pending');`);
  prepared += 1;
}
const sqlPath = path.join(outputDir, "godmode-basketball.sql");
fs.writeFileSync(sqlPath, `${statements.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
const summary = { system: "GODMODE", model: GODMODE_BASKETBALL_MODEL, fixtures: fixtures.length, forecast_rows_prepared: prepared, skipped, skip_reasons: skipReasons, publication: "draft/no_bet/uncalibrated; public basketball display remains license-gated" };
fs.writeFileSync(path.join(outputDir, "godmode-basketball-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# GODMODE basketball forecasting\n\n- Model: ${GODMODE_BASKETBALL_MODEL.name} v${GODMODE_BASKETBALL_MODEL.version}\n- Fixtures observed: ${fixtures.length}\n- Draft NO BET forecasts prepared: ${prepared}\n- Skipped fixtures: ${skipped} (${skipReasons.no_history} without history; ${skipReasons.insufficient_history} insufficient history)\n- Public basketball display remains gated by provider licensing.\n`);
