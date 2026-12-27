import fs from "node:fs";
import path from "node:path";
import { queryD1, sql } from "./models/d1.mjs";
import { scorelineHitFlags, wasForecastSavedBeforeKickoff } from "./models/correct-score-performance.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const rows = await queryD1(`SELECT cs.id AS forecast_id, cs.fixture_id, cs.model_version,
  cs.top_scorelines_json, cs.created_at AS forecast_created_at,
  f.status, f.home_score, f.away_score, f.scheduled_at
  FROM correct_score_forecasts cs JOIN fixtures f ON f.id = cs.fixture_id
  WHERE f.sport = 'football' AND f.status = 'finished'
    AND f.home_score IS NOT NULL AND f.away_score IS NOT NULL
    AND f.scheduled_at < datetime('now')
  ORDER BY f.scheduled_at ASC`);

const eligibleRows = rows.filter((row) =>
  wasForecastSavedBeforeKickoff(row.forecast_created_at, row.scheduled_at));
const statements = [];
let settled = 0;
for (const row of eligibleRows) {
  const home = Number(row.home_score), away = Number(row.away_score);
  if (!Number.isInteger(home) || home < 0 || !Number.isInteger(away) || away < 0) continue;
  let scores;
  try { scores = JSON.parse(row.top_scorelines_json || "[]"); } catch { continue; }
  if (!Array.isArray(scores) || scores.length < 1) continue;
  const hits = scorelineHitFlags(scores, home, away);
  statements.push(`INSERT OR REPLACE INTO correct_score_performance
    (forecast_id, fixture_id, model_version, actual_home_goals, actual_away_goals, top1_hit, top3_hit, top5_hit)
    VALUES (${sql(row.forecast_id)}, ${sql(row.fixture_id)}, ${sql(row.model_version)},
      ${home}, ${away}, ${hits.top1_hit}, ${hits.top3_hit}, ${hits.top5_hit});`);
  settled += 1;
}
const output = path.join(outputDir, "correct-score-performance.sql");
fs.writeFileSync(output, `${statements.length ? statements.join("\\n") : "SELECT 1;"}\\n`, { encoding: "utf8", mode: 0o600 });
const summary = {
  finished_forecasts_with_verified_scores: rows.length,
  eligible_pre_kickoff_forecasts: eligibleRows.length,
  settled,
  excluded_not_saved_before_kickoff: rows.length - eligibleRows.length,
  publication: "performance_tracking_only/no_bet",
};
fs.writeFileSync(path.join(outputDir, "correct-score-performance-summary.json"), `${JSON.stringify(summary, null, 2)}\\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
  `## Correct Score prospective tracking\\n\\n- Finished forecasts with verified scores: ${rows.length}\\n- Eligible forecasts saved before kick-off: ${eligibleRows.length}\\n- Results recorded: ${settled}\\n- Forecasts created at or after kick-off excluded: ${rows.length - eligibleRows.length}\\n- Publication remains draft / NO BET.\\n`);
