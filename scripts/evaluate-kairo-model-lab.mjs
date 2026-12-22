import fs from "node:fs";
import path from "node:path";
import { queryD1 } from "./models/d1.mjs";
import { KAIRO_MODELS } from "./models/kairo/registry.mjs";
import { predictKairo } from "./models/kairo/engines.mjs";

const outcomes = ["home", "draw", "away"];
const history = await queryD1("SELECT competition_name, season, match_date, home_team, away_team, home_goals, away_goals FROM historical_match_results ORDER BY competition_name, match_date ASC");
const byCompetition = new Map(); for (const row of history) { if (!byCompetition.has(row.competition_name)) byCompetition.set(row.competition_name, []); byCompetition.get(row.competition_name).push(row); }
function metrics(items) {
  if (!items.length) return { sample_size: 0, accuracy: null, brier: null, log_loss: null, ece: null, by_outcome: {} };
  let correct = 0; let brier = 0; let logLoss = 0; const bins = Array.from({ length: 10 }, () => ({ n: 0, p: 0, y: 0 })); const selected = Object.fromEntries(outcomes.map((o) => [o, { n: 0, correct: 0 }]));
  for (const item of items) { let best = "home"; for (const o of outcomes) if (item.probabilities[o] > item.probabilities[best]) best = o; if (best === item.actual) correct += 1; for (const o of outcomes) { const y = o === item.actual ? 1 : 0; brier += (item.probabilities[o] - y) ** 2; if (o === item.actual) logLoss -= Math.log(Math.max(1e-12, item.probabilities[o])); } selected[best].n += 1; if (best === item.actual) selected[best].correct += 1; const p = item.probabilities[item.actual]; const bin = bins[Math.min(9, Math.floor(p * 10))]; bin.n += 1; bin.p += p; bin.y += 1; }
  const ece = bins.reduce((sum, bin) => sum + (bin.n ? bin.n / items.length * Math.abs(bin.p / bin.n - bin.y / bin.n) : 0), 0);
  return { sample_size: items.length, accuracy: correct / items.length, brier: brier / items.length, log_loss: logLoss / items.length, ece, by_outcome: Object.fromEntries(outcomes.map((o) => [o, { selected_count: selected[o].n, selected_accuracy: selected[o].n ? selected[o].correct / selected[o].n : null }])) };
}
const reportModels = {};
for (const model of KAIRO_MODELS) reportModels[model.name] = { model, competitions: {}, overall: metrics([]), data_policy: "chronological latest-season holdout; same-day and future rows excluded" };
for (const [competition, rows] of byCompetition) { const seasons = [...new Set(rows.map((row) => row.season))].sort(); if (seasons.length < 2) continue; const testSeason = seasons.at(-1); const testRows = rows.filter((row) => row.season === testSeason); for (const model of KAIRO_MODELS) { const items = testRows.map((row) => ({ actual: Number(row.home_goals) > Number(row.away_goals) ? "home" : Number(row.home_goals) < Number(row.away_goals) ? "away" : "draw", probabilities: predictKairo(model, rows, row.home_team, row.away_team, row.match_date).probabilities })); reportModels[model.name].competitions[competition] = { test_season: testSeason, ...metrics(items) }; } }
for (const model of KAIRO_MODELS) { const all = []; for (const rows of byCompetition.values()) { const seasons = [...new Set(rows.map((row) => row.season))].sort(); if (seasons.length < 2) continue; for (const row of rows.filter((item) => item.season === seasons.at(-1))) all.push({ actual: Number(row.home_goals) > Number(row.away_goals) ? "home" : Number(row.home_goals) < Number(row.away_goals) ? "away" : "draw", probabilities: predictKairo(model, rows, row.home_team, row.away_team, row.match_date).probabilities }); } reportModels[model.name].overall = metrics(all); }
const report = { platform: "KAIRO", generated_at: new Date().toISOString(), model_count: KAIRO_MODELS.length, models: reportModels, publication: "evaluation only; no model approval; all shadow rows remain NO BET" };
const output = path.join(process.env.RUNNER_TEMP || process.cwd(), "kairo-model-lab-evaluation.json"); fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`, { encoding: "utf8", mode: 0o600 }); console.log(JSON.stringify(report, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# KAIRO model-lab evaluation\n\n- Independent models evaluated: ${KAIRO_MODELS.length}\n- Method: chronological latest-season holdouts with same-day/future exclusion.\n- Publication: evaluation only; no approval or pick publication.\n`);
