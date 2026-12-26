import fs from "node:fs";
import path from "node:path";
import { queryD1, sql } from "./models/d1.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const rows = await queryD1(`SELECT cs.id AS forecast_id, cs.fixture_id, cs.model_version,
  cs.top_scorelines_json, f.status, f.home_score, f.away_score, f.scheduled_at
  FROM correct_score_forecasts cs JOIN fixtures f ON f.id = cs.fixture_id
  WHERE f.sport = 'football' AND f.status = 'finished'
    AND f.home_score IS NOT NULL AND f.away_score IS NOT NULL
    AND f.scheduled_at < datetime('now')
  ORDER BY f.scheduled_at ASC`);

const statements = [];
let settled = 0;
for (const row of rows) {
  const home = Number(row.home_score), away = Number(row.away_score);
  if (!Number.isInteger(home) || home < 0 || !Number.isInteger(away) || away < 0) continue;
  let scores;
  try { scores = JSON.parse(row.top_scorelines_json || "[]"); } catch { continue; }
  if (!Array.isArray(scores) || scores.length < 1) continue;
  const matches = (item) => Number(item.home) === home && Number(item.away) === away;
  const hit = (n) => scores.slice(0, n).some(matches) ? 1 : 0;
  statements.push(`INSERT OR REPLACE INTO correct_score_performance
    (forecast_id, fixture_id, model_version, actual_home_goals, actual_away_goals, top1_hit, top3_hit, top5_hit)
    VALUES (${sql(row.forecast_id)}, ${sql(row.fixture_id)}, ${sql(row.model_version)},
      ${home}, ${away}, ${hit(1)}, ${hit(3)}, ${hit(5)});`);
  settled += 1;
}
const output = path.join(outputDir, "correct-score-performance.sql");
fs.writeFileSync(output, `${statements.length ? statements.join("\\n") : "SELECT 1;"}\\n`, { encoding: "utf8", mode: 0o600 });
const summary = { eligible_finished_forecasts: rows.length, settled, publication: "performance_tracking_only/no_bet" };
fs.writeFileSync(path.join(outputDir, "correct-score-performance-summary.json"), `${JSON.stringify(summary, null, 2)}\\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
  `## Correct Score prospective tracking\\n\\n- Finished forecasts eligible: ${rows.length}\\n- Results recorded: ${settled}\\n- Only finished fixtures with complete scores are included.\\n- Publication remains draft / NO BET.\\n`);
