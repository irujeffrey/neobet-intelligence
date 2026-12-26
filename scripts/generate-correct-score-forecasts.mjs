import fs from "node:fs";
import path from "node:path";
import { queryD1, sql, stableId } from "./models/d1.mjs";
import { fitCorrectScoreModel, predictCorrectScore } from "./models/correct-score.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const MODEL_VERSION = "neobet-dixon-coles-correct-score-1.0.0";
const history = await queryD1("SELECT competition_name, competition_code, match_date, home_team, away_team, home_goals, away_goals FROM historical_match_results ORDER BY match_date ASC");
const fixtures = await queryD1(`SELECT f.id AS fixture_id, f.scheduled_at, f.data_quality, f.source_updated_at,
  c.name AS competition, home.name AS home_team, away.name AS away_team
  FROM fixtures f LEFT JOIN competitions c ON c.id = f.competition_id
  JOIN teams home ON home.id = f.home_team_id JOIN teams away ON away.id = f.away_team_id
  WHERE f.sport = 'football' AND f.status = 'scheduled'
    AND f.scheduled_at >= datetime('now') AND f.scheduled_at < datetime('now', '+30 days')
  ORDER BY f.scheduled_at ASC LIMIT 500`);

const statements = [];
let prepared = 0; let skipped = 0;
const reasons = { stale_or_weak_fixture: 0, no_competition_history: 0, invalid_forecast: 0 };
for (const fixture of fixtures) {
  const sourceAge = fixture.source_updated_at ? Date.now() - Date.parse(fixture.source_updated_at) : Infinity;
  if (fixture.data_quality !== "good" || !Number.isFinite(sourceAge) || sourceAge > 7 * 86400000) {
    skipped += 1; reasons.stale_or_weak_fixture += 1; continue;
  }
  const rows = history.filter((row) => row.competition_name === fixture.competition);
  if (!rows.length) { skipped += 1; reasons.no_competition_history += 1; continue; }
  const cutoff = String(fixture.scheduled_at).slice(0, 10);
  const model = fitCorrectScoreModel(rows, cutoff);
  const forecast = predictCorrectScore(model, fixture.home_team, fixture.away_team);
  if (!forecast.distribution?.length || !forecast.scorelines?.length) {
    skipped += 1; reasons.invalid_forecast += 1; continue;
  }
  const id = stableId("correct-score", fixture.fixture_id, MODEL_VERSION);
  statements.push(`INSERT OR REPLACE INTO correct_score_forecasts
    (id, fixture_id, model_version, expected_home_goals, expected_away_goals, rho, training_rows,
     score_distribution_json, top_scorelines_json, decision, status, input_cutoff)
    VALUES (${sql(id)}, ${sql(fixture.fixture_id)}, ${sql(MODEL_VERSION)},
      ${forecast.expectedGoals.home}, ${forecast.expectedGoals.away}, ${forecast.rho},
      ${forecast.trainingRows}, ${sql(JSON.stringify(forecast.distribution))},
      ${sql(JSON.stringify(forecast.scorelines))}, 'no_bet', 'draft', ${sql(cutoff)});`);
  prepared += 1;
}
const output = path.join(outputDir, "correct-score-forecasts.sql");
fs.writeFileSync(output, `${statements.length ? statements.join("\n") : "SELECT 1;"}\n`, { encoding: "utf8", mode: 0o600 });
const summary = { model_version: MODEL_VERSION, fixtures_seen: fixtures.length, forecasts_prepared: prepared,
  skipped, skip_reasons: reasons, history_rows: history.length, publication: "draft/no_bet/uncalibrated" };
fs.writeFileSync(path.join(outputDir, "correct-score-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
  `## Correct Score Lab\n\n- Historical rows: ${history.length}\n- Fixtures observed: ${fixtures.length}\n- Forecasts prepared: ${prepared}\n- Skipped: ${skipped}\n- Status: draft / NO BET / uncalibrated\n`);
