import fs from "node:fs";
import path from "node:path";
import { queryD1, sql, stableId } from "./models/d1.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const forecasts = await queryD1(`SELECT id, fixture_id, sport, prediction_timestamp FROM godmode_forecasts WHERE status = 'draft' AND decision = 'NO BET' AND calibrated = 0`);
const fixtures = await queryD1(`SELECT f.id AS fixture_id, f.sport, f.scheduled_at, f.status, f.data_quality, f.source_updated_at, c.name AS competition, home.name AS home_team, away.name AS away_team
  FROM fixtures f LEFT JOIN competitions c ON c.id = f.competition_id JOIN teams home ON home.id = f.home_team_id JOIN teams away ON away.id = f.away_team_id`);
const history = await queryD1("SELECT competition_name, match_date, home_team, away_team, home_goals, away_goals FROM historical_match_results");
const fixtureMap = new Map(fixtures.map((row) => [row.fixture_id, row]));
const statements = [];
let reports = 0;
for (const forecast of forecasts) {
  const fixture = fixtureMap.get(forecast.fixture_id);
  if (!fixture) continue;
  const cutoff = String(fixture.scheduled_at).slice(0, 10);
  const priorFixtures = fixtures.filter((row) => row.scheduled_at < fixture.scheduled_at && row.home_team !== fixture.home_team && row.away_team !== fixture.home_team && row.home_team !== fixture.away_team && row.away_team !== fixture.away_team).length;
  const teamFixtures = fixtures.filter((row) => row.scheduled_at < fixture.scheduled_at && (row.home_team === fixture.home_team || row.away_team === fixture.home_team || row.home_team === fixture.away_team || row.away_team === fixture.away_team));
  const priorHistory = history.filter((row) => row.match_date < cutoff && (row.home_team === fixture.home_team || row.away_team === fixture.home_team || row.home_team === fixture.away_team || row.away_team === fixture.away_team));
  const h2h = history.filter((row) => row.match_date < cutoff && ((row.home_team === fixture.home_team && row.away_team === fixture.away_team) || (row.home_team === fixture.away_team && row.away_team === fixture.home_team)));
  const latestTeamFixture = teamFixtures.sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at))[0];
  const restDays = latestTeamFixture ? Math.max(0, (Date.parse(fixture.scheduled_at) - Date.parse(latestTeamFixture.scheduled_at)) / 86400000) : null;
  const verified = { fixture_id: fixture.fixture_id, sport: fixture.sport, competition: fixture.competition, home_team: fixture.home_team, away_team: fixture.away_team, scheduled_at: fixture.scheduled_at, status: fixture.status, source_updated_at: fixture.source_updated_at, data_quality: fixture.data_quality };
  const estimates = { prior_history_rows: priorHistory.length, head_to_head_rows: h2h.length, prior_fixture_rows_for_teams: teamFixtures.length, latest_team_fixture_at: latestTeamFixture?.scheduled_at || null, rest_days_proxy: restDays, other_fixture_rows_observed: priorFixtures };
  const assumptions = ["Only completed historical rows before the fixture date are treated as outcomes.", "Rest and congestion are descriptive fixture-schedule proxies, not injury or fatigue measurements.", "No GODMODE forecast is overwritten by this report."];
  const missing = ["Verified lineups are not available in the current data tables.", "Verified injuries and suspensions are not available in the current data tables.", "Tactical reports and bookmaker odds are not used."];
  if (fixture.sport === "basketball") missing.push("Possession, pace, and player-minute data are not available in the current provider feed.");
  const id = stableId("GODMODE_INTELLIGENCE", forecast.id);
  statements.push(`INSERT OR IGNORE INTO godmode_match_intelligence (id, godmode_forecast_id, fixture_id, generated_at, verified_facts_json, statistical_estimates_json, model_assumptions_json, missing_information_json, data_quality) VALUES (${sql(id)}, ${sql(forecast.id)}, ${sql(fixture.fixture_id)}, datetime('now'), ${sql(JSON.stringify(verified))}, ${sql(JSON.stringify(estimates))}, ${sql(JSON.stringify(assumptions))}, ${sql(JSON.stringify(missing))}, ${sql(fixture.data_quality || 'unavailable')});`);
  reports += 1;
}
const sqlPath = path.join(outputDir, "godmode-match-intelligence.sql");
fs.writeFileSync(sqlPath, `${statements.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
const summary = { system: "GODMODE", forecasts_observed: forecasts.length, reports_prepared: reports, verified_source_fields_only: true, fabricated_team_news: false, publication: "research intelligence only" };
fs.writeFileSync(path.join(outputDir, "godmode-match-intelligence-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# GODMODE match intelligence\n\n- Forecasts observed: ${forecasts.length}\n- Intelligence reports prepared: ${reports}\n- Verified source fields only: yes\n- Fabricated injuries, lineups, suspensions, odds, and tactical claims: none\n- Missing data is listed in every report.\n`);
