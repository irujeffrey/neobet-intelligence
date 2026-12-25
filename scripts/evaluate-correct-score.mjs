import fs from "node:fs";
import path from "node:path";
import { queryD1 } from "./models/d1.mjs";
import { evaluateCorrectScore } from "./models/correct-score.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const rows = await queryD1("SELECT competition_name, competition_code, match_date, home_team, away_team, home_goals, away_goals FROM historical_match_results ORDER BY match_date ASC");
const groups = new Map();
for (const row of rows) {
  const key = row.competition_name || row.competition_code || "unknown";
  if (!groups.has(key)) groups.set(key, []);
  groups.get(key).push(row);
}
const competitions = [];
let evaluated = 0; let top1 = 0; let top3 = 0; let top5 = 0; let logLoss = 0;
for (const [competition, history] of groups) {
  const metrics = evaluateCorrectScore(history, { minimumTraining: 60, trainFraction: 0.7 });
  competitions.push({ competition, history_rows: history.length, ...metrics });
  if (!metrics.evaluated) continue;
  evaluated += metrics.evaluated;
  top1 += metrics.exactTop1Rate * metrics.evaluated;
  top3 += metrics.top3Coverage * metrics.evaluated;
  top5 += metrics.top5Coverage * metrics.evaluated;
  logLoss += metrics.meanExactScoreLogLoss * metrics.evaluated;
}
const report = {
  model: "NeoBet Dixon-Coles Correct Score v1.0.0",
  generated_at: new Date().toISOString(),
  historical_rows: rows.length,
  competition_count: groups.size,
  aggregate: {
    evaluated_matches: evaluated,
    exact_top1_rate: evaluated ? top1 / evaluated : null,
    top3_coverage: evaluated ? top3 / evaluated : null,
    top5_coverage: evaluated ? top5 / evaluated : null,
    mean_exact_score_log_loss: evaluated ? logLoss / evaluated : null,
  },
  methodology: "Per-competition fixed chronological holdout: first 70% training, later 30% test; no same-date or future results enter training.",
  limitations: "Historical holdout results are not prospective performance or a guarantee. Competitions with insufficient prior matches are reported without a score.",
  competitions,
};
fs.writeFileSync(path.join(outputDir, "correct-score-evaluation.json"), `${JSON.stringify(report, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(report.aggregate, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
  `## Correct Score chronological evaluation\n\n- Eligible held-out matches: ${evaluated}\n- Exact Top-1 rate: ${report.aggregate.exact_top1_rate === null ? "n/a" : (report.aggregate.exact_top1_rate * 100).toFixed(2) + "%"}\n- Top-3 coverage: ${report.aggregate.top3_coverage === null ? "n/a" : (report.aggregate.top3_coverage * 100).toFixed(2) + "%"}\n- Top-5 coverage: ${report.aggregate.top5_coverage === null ? "n/a" : (report.aggregate.top5_coverage * 100).toFixed(2) + "%"}\n- Mean exact-score log loss: ${report.aggregate.mean_exact_score_log_loss === null ? "n/a" : report.aggregate.mean_exact_score_log_loss.toFixed(4)}\n- Results are historical holdout only; model remains experimental / NO BET.\n`);
