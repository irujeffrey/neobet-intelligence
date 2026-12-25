import fs from "node:fs";
import path from "node:path";
import { queryD1, requiredEnv, sql, stableId } from "./models/d1.mjs";
import { GODMODE_FOOTBALL_MODEL, predictGodmodeFootball } from "./models/godmode/football.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const history = await queryD1("SELECT competition_name, competition_code, season, match_date, home_team, away_team, home_goals, away_goals FROM historical_match_results ORDER BY match_date ASC");
const fixtures = await queryD1(`SELECT f.id AS fixture_id, f.scheduled_at, f.data_quality, f.source_updated_at, c.name AS competition, home.name AS home_team, away.name AS away_team
  FROM fixtures f LEFT JOIN competitions c ON c.id = f.competition_id JOIN teams home ON home.id = f.home_team_id JOIN teams away ON away.id = f.away_team_id
  WHERE f.sport = 'football' AND f.status = 'scheduled' AND f.scheduled_at >= datetime('now') AND f.scheduled_at < datetime('now', '+30 days') ORDER BY f.scheduled_at ASC LIMIT 500`);

const statements = [`INSERT OR IGNORE INTO godmode_model_registry (id, sport, model_name, version, family, implementation_status, calibration_status) VALUES (${sql(GODMODE_FOOTBALL_MODEL.id)}, 'football', ${sql(GODMODE_FOOTBALL_MODEL.name)}, ${sql(GODMODE_FOOTBALL_MODEL.version)}, ${sql(GODMODE_FOOTBALL_MODEL.family)}, 'experimental', 'uncalibrated');`];
let prepared = 0; let skipped = 0; const skipReasons = { no_history: 0, insufficient_history: 0 };
for (const fixture of fixtures) {
  const prediction = predictGodmodeFootball(history, fixture);
  if (!prediction.sample_size) { skipped += 1; skipReasons.no_history += 1; continue; }
  if (prediction.sample_size < 10) { skipped += 1; skipReasons.insufficient_history += 1; continue; }
  const id = stableId("GODMODE", GODMODE_FOOTBALL_MODEL.id, fixture.fixture_id, prediction.data_cutoff);
  const snapshot = `openfootball:${fixture.competition || "unknown"}:${prediction.data_cutoff}:completed-before-cutoff`;
  const payload = { probabilities: prediction.probabilities, scoreline: prediction.scoreline, expected_goals: prediction.expected_goals, uncertainty: prediction.uncertainty, sample_size: prediction.sample_size, competition_mode: prediction.competition_mode };
  statements.push(`INSERT OR IGNORE INTO godmode_forecasts (id, fixture_id, sport, competition, model_id, prediction_timestamp, kickoff_timestamp, data_snapshot_ref, probabilities_json, uncertainty_json, decision, status, calibrated, evaluation_status) VALUES (${sql(id)}, ${sql(fixture.fixture_id)}, 'football', ${sql(fixture.competition)}, ${sql(GODMODE_FOOTBALL_MODEL.id)}, datetime('now'), ${sql(fixture.scheduled_at)}, ${sql(snapshot)}, ${sql(JSON.stringify(payload))}, ${sql(JSON.stringify({ value: prediction.uncertainty, sample_size: prediction.sample_size }))}, 'NO BET', 'draft', 0, 'pending');`);
  prepared += 1;
}
const sqlPath = path.join(outputDir, "godmode-football.sql");
fs.writeFileSync(sqlPath, `${statements.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
const summary = { system: "GODMODE", model: GODMODE_FOOTBALL_MODEL, fixtures: fixtures.length, forecast_rows_prepared: prepared, skipped, skip_reasons: skipReasons, publication: "draft/no_bet/uncalibrated" };
fs.writeFileSync(path.join(outputDir, "godmode-football-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# GODMODE football forecasting\n\n- Model: ${GODMODE_FOOTBALL_MODEL.name} v${GODMODE_FOOTBALL_MODEL.version}\n- Fixtures observed: ${fixtures.length}\n- Draft NO BET forecasts prepared: ${prepared}\n- Skipped fixtures: ${skipped} (${skipReasons.no_history} without history; ${skipReasons.insufficient_history} insufficient history)\n- All rows remain uncalibrated and unpublished.\n`);
