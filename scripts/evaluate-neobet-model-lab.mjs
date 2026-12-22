import fs from "node:fs";
import path from "node:path";
import { queryD1 } from "./models/d1.mjs";
import { NEOBET_MODELS } from "./models/neobet/registry.mjs";
import { predictNeoBet } from "./models/neobet/engines.mjs";

const outcomes = ["home", "draw", "away"];
const history = await queryD1("SELECT competition_name, season, match_date, home_team, away_team, home_goals, away_goals FROM historical_match_results ORDER BY competition_name, match_date ASC");
const byCompetition = new Map(); for (const row of history) { if (!byCompetition.has(row.competition_name)) byCompetition.set(row.competition_name, []); byCompetition.get(row.competition_name).push(row); }
function metrics(items) {
  if (!items.length) return { sample_size: 0, accuracy: null, brier: null, log_loss: null, ece: null, by_outcome: {} };
  let correct = 0; let brier = 0; let logLoss = 0; const bins = Array.from({ length: 10 }, () => ({ n: 0, p: 0, y: 0 })); const by = Object.fromEntries(outcomes.map((o) => [o, { n: 0, correct: 0 }]));
  for (const item of items) { let best = "home"; for (const o of outcomes) if (item.probabilities[o] > item.probabilities[best]) best = o; if (best === item.actual) correct += 1; for (const o of outcomes) { const y = o === item.actual ? 1 : 0; brier += (item.probabilities[o] - y) ** 2; const p = Math.max(1e-12, Math.min(1 - 1e-12, item.probabilities[o])); logLoss += o === item.actual ? -Math.log(p) : 0; if (o === best) { by[o].n += 1; by[o].correct += best === item.actual ? 1 : 0; } } const p = item.probabilities[item.actual]; const bin = bins[Math.min(9, Math.floor(p * 10))]; bin.n += 1; bin.p += p; bin.y += 1; }
  const ece = bins.reduce((sum, bin) => sum + (bin.n ? bin.n / items.length * Math.abs(bin.p / bin.n - bin.y / bin.n) : 0), 0);
  return { sample_size: items.length, accuracy: correct / items.length, brier: brier / items.length, log_loss: logLoss / items.length, ece, by_outcome: Object.fromEntries(outcomes.map((o) => [o, { selected_count: by[o].n, selected_accuracy: by[o].n ? by[o].correct / by[o].n : null }])) };
}
const reportModels = {};
for (const model of NEOBET_MODELS) reportModels[model.name] = { model, competitions: {}, overall: metrics([]), data_policy: "chronological latest-season holdout; same-day and future rows excluded" };
for (const [competition, rows] of byCompetition) {
  const seasons = [...new Set(rows.map((row) => row.season))].sort(); if (seasons.length < 2) continue; const testSeason = seasons.at(-1); const testRows = rows.filter((row) => row.season === testSeason); const predictions = Object.fromEntries(NEOBET_MODELS.map((model) => [model.name, []]));
  for (const row of testRows) { const actual = Number(row.home_goals) > Number(row.away_goals) ? "home" : Number(row.home_goals) < Number(row.away_goals) ? "away" : "draw"; for (const model of NEOBET_MODELS) predictions[model.name].push({ actual, probabilities: predictNeoBet(model, rows, row.home_team, row.away_team, row.match_date).probabilities, match_date: row.match_date }); }
  for (const model of NEOBET_MODELS) { const result = metrics(predictions[model.name]); reportModels[model.name].competitions[competition] = { test_season: testSeason, ...result }; }
}
// Recompute overall from all eligible competition rows to avoid averaging unequal samples.
for (const model of NEOBET_MODELS) { const all = []; for (const [competition, rows] of byCompetition) { const seasons = [...new Set(rows.map((row) => row.season))].sort(); if (seasons.length < 2) continue; for (const row of rows.filter((item) => item.season === seasons.at(-1))) all.push({ actual: Number(row.home_goals) > Number(row.away_goals) ? "home" : Number(row.home_goals) < Number(row.away_goals) ? "away" : "draw", probabilities: predictNeoBet(model, rows, row.home_team, row.away_team, row.match_date).probabilities }); } reportModels[model.name].overall = metrics(all); }
const eligibleCompetitions = [...byCompetition].filter(([, rows]) => new Set(rows.map((row) => row.season)).size >= 2).map(([competition]) => competition);
const skippedCompetitions = [...byCompetition].filter(([, rows]) => new Set(rows.map((row) => row.season)).size < 2).map(([competition, rows]) => ({ competition, reason: "fewer than two seasons", rows: rows.length }));
const ensembleModel = reportModels["neobet-oos-probability-ensemble"];
const ensembleConstituents = NEOBET_MODELS.filter((model) => model.name !== "neobet-oos-probability-ensemble").map((model) => ({ name: model.name, overall: reportModels[model.name].overall }));
const report = { platform: "NEOBET", generated_at: new Date().toISOString(), model_count: NEOBET_MODELS.length, eligible_competitions: eligibleCompetitions, skipped_competitions: skippedCompetitions, models: reportModels, ensemble_comparison: { ensemble: { name: ensembleModel.model.name, overall: ensembleModel.overall }, constituents: ensembleConstituents, weighting: "inverse walk-forward Brier loss from raw historical rows before each validation date" }, publication: "evaluation only; no model approval; all shadow rows remain NO BET" };
const output = path.join(process.env.RUNNER_TEMP || process.cwd(), "neobet-model-lab-evaluation.json"); fs.writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`, { encoding: "utf8", mode: 0o600 }); console.log(JSON.stringify(report, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) { const lines = NEOBET_MODELS.map((model) => { const m = reportModels[model.name].overall; return `- ${model.name}: n=${m.sample_size}, accuracy=${m.accuracy === null ? "n/a" : m.accuracy.toFixed(4)}, brier=${m.brier === null ? "n/a" : m.brier.toFixed(4)}, log_loss=${m.log_loss === null ? "n/a" : m.log_loss.toFixed(4)}, ece=${m.ece === null ? "n/a" : m.ece.toFixed(4)}`; }).join("\n"); fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# NeoBet model-lab evaluation\n\n- Independent models evaluated: ${NEOBET_MODELS.length}\n- Eligible competitions: ${eligibleCompetitions.length}\n- Skipped competitions: ${skippedCompetitions.length} (reason: fewer than two seasons)\n- Method: chronological latest-season holdouts with same-day/future exclusion.\n- Ensemble: inverse walk-forward Brier-loss weights learned only from prior raw results; compared against all nine constituents.\n\n## Metrics by model\n\n${lines}\n\n- Publication: evaluation only; no approval or pick publication.\n`); }
