import fs from "node:fs";
import path from "node:path";
import { predictFootball1X2 } from "./kairo-hybrid-models.mjs";

const ACCOUNT_ID = requireEnv("CLOUDFLARE_ACCOUNT_ID");
const DATABASE_ID = requireEnv("CLOUDFLARE_D1_DATABASE_ID");
const API_TOKEN = requireEnv("CLOUDFLARE_API_TOKEN");
const MIN_TEST_MATCHES = 100;

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(name + " is missing from GitHub Actions secrets or environment.");
  return value;
}

async function loadRows() {
  const endpoint = "https://api.cloudflare.com/client/v4/accounts/" +
    encodeURIComponent(ACCOUNT_ID) + "/d1/database/" + encodeURIComponent(DATABASE_ID) + "/query";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { authorization: "Bearer " + API_TOKEN, "content-type": "application/json" },
    body: JSON.stringify({ sql: "SELECT competition_code, competition_name, season, match_date, home_team, away_team, home_goals, away_goals FROM historical_match_results WHERE provider_id = 'openfootball' ORDER BY competition_code, match_date, season" }),
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error("Cloudflare D1 query returned HTTP " + response.status + ".");
  const payload = await response.json();
  if (!payload.success) throw new Error("Cloudflare D1 query failed: " +
    (payload.errors || []).map((item) => item.message).join("; "));
  const rows = payload.result?.[0]?.results;
  if (!Array.isArray(rows)) throw new Error("D1 returned no football history rows.");
  return rows.filter((row) => typeof row.competition_code === "string" &&
    typeof row.season === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.match_date) &&
    typeof row.home_team === "string" && typeof row.away_team === "string" &&
    Number.isInteger(row.home_goals) && row.home_goals >= 0 &&
    Number.isInteger(row.away_goals) && row.away_goals >= 0);
}

function seasonStart(season) { return Number(String(season).slice(0, 4)); }

function completedSeasons(rows) {
  const seasons = new Map();
  for (const row of rows) {
    if (!seasons.has(row.season)) seasons.set(row.season, []);
    seasons.get(row.season).push(row);
  }
  return [...seasons.entries()].filter(([, matches]) => {
    const home = new Map();
    const away = new Map();
    for (const match of matches) {
      home.set(match.home_team, (home.get(match.home_team) || 0) + 1);
      away.set(match.away_team, (away.get(match.away_team) || 0) + 1);
    }
    const teams = new Set([...home.keys(), ...away.keys()]);
    const n = teams.size;
    return n >= 10 && matches.length === n * (n - 1) &&
      [...teams].every((team) => home.get(team) === n - 1 && away.get(team) === n - 1);
  }).map(([season]) => season).sort((a, b) => seasonStart(a) - seasonStart(b));
}

function actual(match) {
  return match.home_goals > match.away_goals ? 0 : match.home_goals === match.away_goals ? 1 : 2;
}

function normalize(values) {
  const total = values.reduce((sum, value) => sum + value, 0);
  return values.map((value) => value / total);
}

function summarize(items) {
  if (!items.length) return { matches: 0, accuracy: null, multiclass_brier_score: null, log_loss: null, mean_ece: null };
  let correct = 0;
  let brier = 0;
  let logLoss = 0;
  const bins = Array.from({ length: 10 }, () => ({ count: 0, predicted: 0, observed: 0 }));
  for (const item of items) {
    const p = item.probabilities;
    const winner = p.reduce((best, value, index) => value > p[best] ? index : best, 0);
    if (winner === item.actual) correct += 1;
    for (let outcome = 0; outcome < 3; outcome += 1) {
      const target = item.actual === outcome ? 1 : 0;
      brier += (p[outcome] - target) ** 2;
      if (target) logLoss -= Math.log(Math.max(1e-12, p[outcome]));
      const bin = bins[Math.min(9, Math.floor(p[outcome] * 10))];
      bin.count += 1;
      bin.predicted += p[outcome];
      bin.observed += target;
    }
  }
  const ece = bins.reduce((sum, bin) => sum + (bin.count / (items.length * 3)) *
    (bin.count ? Math.abs(bin.predicted / bin.count - bin.observed / bin.count) : 0), 0);
  return { matches: items.length, accuracy: correct / items.length,
    multiclass_brier_score: brier / items.length, log_loss: logLoss / items.length, mean_ece: ece };
}

function evaluateCompetition(rows, testSeason) {
  const testRows = rows.filter((row) => row.season === testSeason);
  const dates = [...new Set(testRows.map((row) => row.match_date))].sort();
  const predictions = [];
  const priorOutcomes = [1, 1, 1];
  for (const date of dates) {
    const dateRows = testRows.filter((row) => row.match_date === date);
    const baseline = normalize(priorOutcomes);
    for (const match of dateRows) {
      const result = predictFootball1X2(rows, {
        scheduled_at: date + "T23:59:00Z",
        home_team: match.home_team, away_team: match.away_team,
      });
      if (!result.probabilities || !Object.values(result.probabilities).every(Number.isFinite)) continue;
      predictions.push({
        actual: actual(match),
        probabilities: [result.probabilities.home, result.probabilities.draw, result.probabilities.away],
        baseline,
      });
    }
    for (const match of dateRows) priorOutcomes[actual(match)] += 1;
  }
  return {
    status: predictions.length >= MIN_TEST_MATCHES ? "EVALUATED" : "INSUFFICIENT_TEST_SAMPLE",
    test_season: testSeason,
    test_matches_available: testRows.length,
    scored_matches: predictions.length,
    kairo: summarize(predictions),
    rolling_competition_outcome_baseline: summarize(predictions.map((item) => ({
      actual: item.actual, probabilities: item.baseline,
    }))),
    calibration_status: "uncalibrated",
    publication_status: "evaluation_only_NO_BET",
    data_cutoff_rule: "For each fixture date, KAIRO receives only completed results dated strictly before that date; all same-day games are excluded.",
  };
}

async function main() {
  const rows = await loadRows();
  const competitions = [...new Map(rows.map((row) => [row.competition_code, row.competition_name || row.competition_code])).entries()];
  const evaluations = [];
  for (const [code, name] of competitions) {
    const competitionRows = rows.filter((row) => row.competition_code === code);
    const seasons = completedSeasons(competitionRows);
    if (seasons.length < 2) {
      evaluations.push({ code, competition: name, status: "INSUFFICIENT_COMPLETE_SEASONS", complete_seasons: seasons });
      continue;
    }
    const testSeason = seasons.at(-1);
    evaluations.push({ code, competition: name, complete_seasons: seasons,
      ...evaluateCompetition(competitionRows, testSeason) });
  }
  const report = {
    generated_at: new Date().toISOString(),
    source: "OpenFootball historical results in remote D1",
    source_license: "CC0",
    model: { id: "kairo-dixon-coles-elo-challenger-1-0-0", version: "1.0.1", calibration: "none", publication: "not approved" },
    method: "Per competition, the latest complete double round-robin season is held out. KAIRO predicts each date using only earlier results from that competition; no same-day or future results are included. The comparator is a rolling competition outcome-frequency baseline with a symmetric Dirichlet prior.",
    total_history_rows: rows.length,
    publication_status: "evaluation_only_not_approved_for_publication",
    competitions: evaluations,
  };
  const outputDir = process.env.RUNNER_TEMP || process.cwd();
  const reportPath = path.join(outputDir, "neobet-kairo-football-evaluation.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
  console.log(JSON.stringify(report, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = [
      "# KAIRO football challenger evaluation", "",
      "- Source: OpenFootball historical results (CC0), already stored in remote D1.",
      "- Latest complete double round-robin season per competition is held out; same-day scores are never used.",
      "- KAIRO is uncalibrated and evaluation-only. No picks are approved.", "",
      "| Competition | Held-out season | Matches | KAIRO Brier | Baseline Brier | KAIRO log loss | Baseline log loss | Status |",
      "|---|---|---:|---:|---:|---:|---:|---|",
    ];
    for (const item of evaluations) {
      const k = item.kairo;
      const b = item.rolling_competition_outcome_baseline;
      lines.push("| " + item.competition + " | " + (item.test_season || "—") + " | " +
        (k?.matches ?? 0) + " | " + (k?.multiclass_brier_score?.toFixed(4) ?? "—") + " | " +
        (b?.multiclass_brier_score?.toFixed(4) ?? "—") + " | " +
        (k?.log_loss?.toFixed(4) ?? "—") + " | " + (b?.log_loss?.toFixed(4) ?? "—") +
        " | " + item.status + " |");
    }
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
  }
}

await main();
