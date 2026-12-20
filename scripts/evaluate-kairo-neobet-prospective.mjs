import fs from "node:fs";
import path from "node:path";

const ACCOUNT_ID = requireEnv("CLOUDFLARE_ACCOUNT_ID");
const DATABASE_ID = requireEnv("CLOUDFLARE_D1_DATABASE_ID");
const API_TOKEN = requireEnv("CLOUDFLARE_API_TOKEN");
const OUTCOMES = ["home", "draw", "away"];

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing from GitHub Actions secrets or environment.`);
  return value;
}

function sql(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

async function queryD1(statement) {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(ACCOUNT_ID)}/d1/database/${encodeURIComponent(DATABASE_ID)}/query`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { authorization: `Bearer ${API_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ sql: statement }),
    signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error(`Cloudflare D1 query returned HTTP ${response.status}.`);
  const payload = await response.json();
  if (!payload.success) throw new Error(`Cloudflare D1 query failed: ${(payload.errors || []).map((entry) => entry.message).join("; ")}`);
  return payload.result?.[0]?.results || [];
}

function engineFor(modelName) {
  if (String(modelName).startsWith("kairo-dixon-coles-elo-challenger-")) return "KAIRO";
  if (String(modelName).startsWith("rolling-goal-rate-")) return "NeoBet Model Labs";
  return null;
}

function outcome(home, away) {
  return home > away ? "home" : home === away ? "draw" : "away";
}

function scoreMetrics(fixtures, engine) {
  let brier = 0;
  let logLoss = 0;
  let correct = 0;
  for (const fixture of fixtures) {
    const probabilities = fixture[engine];
    const actual = fixture.actual;
    let predicted = OUTCOMES[0];
    for (const selection of OUTCOMES) {
      if (probabilities[selection] > probabilities[predicted]) predicted = selection;
      const target = selection === actual ? 1 : 0;
      brier += (probabilities[selection] - target) ** 2;
    }
    logLoss -= Math.log(Math.max(1e-15, probabilities[actual]));
    if (predicted === actual) correct += 1;
  }
  const count = fixtures.length;
  return {
    paired_fixtures: count,
    accuracy: count ? correct / count : null,
    multiclass_brier: count ? brier / count : null,
    log_loss: count ? logLoss / count : null,
  };
}

async function main() {
  const operationalRows = await queryD1(`
    SELECT COUNT(*) AS prediction_rows, COUNT(DISTINCT fixture_id) AS forecast_fixtures,
      COUNT(DISTINCT model_version_id) AS model_versions
    FROM predictions
    WHERE sport = 'football' AND market = '1X2'
      AND model_name LIKE 'kairo-dixon-coles-elo-challenger-%'
      AND status = 'draft' AND decision = 'no_bet' AND calibrated = 0
  `);
  const kairoOperational = operationalRows[0] || {};
  const kairoPredictionRows = Number(kairoOperational.prediction_rows || 0);
  const kairoForecastFixtures = Number(kairoOperational.forecast_fixtures || 0);
  const kairoModelVersions = Number(kairoOperational.model_versions || 0);
  if (kairoPredictionRows < 3 || kairoForecastFixtures < 1 || kairoModelVersions < 1) {
    throw new Error("KAIRO operational check failed: no complete persisted draft/NO BET/uncalibrated football forecast set was found.");
  }
  const rows = await queryD1(`
    SELECT p.fixture_id, p.model_name, p.model_version_id, p.selection, p.probability,
      p.created_at AS forecast_created_at, f.scheduled_at, f.home_score, f.away_score,
      competition.name AS competition
    FROM predictions AS p
    JOIN fixtures AS f ON f.id = p.fixture_id
    LEFT JOIN competitions AS competition ON competition.id = f.competition_id
    WHERE p.sport = 'football' AND p.market = '1X2' AND p.status = 'draft'
      AND p.decision = 'no_bet' AND p.calibrated = 0
      AND f.status = 'finished' AND f.home_score IS NOT NULL AND f.away_score IS NOT NULL
      AND p.created_at < f.scheduled_at
      AND (p.model_name LIKE 'rolling-goal-rate-%-dirichlet-shadow%'
        OR p.model_name LIKE 'kairo-dixon-coles-elo-challenger-%')
    ORDER BY f.scheduled_at ASC, p.fixture_id ASC
  `);
  const grouped = new Map();
  for (const row of rows) {
    const engine = engineFor(row.model_name);
    if (!engine || !OUTCOMES.includes(row.selection) || !Number.isFinite(Number(row.probability))) continue;
    const key = `${row.fixture_id}|${engine}`;
    if (!grouped.has(key)) grouped.set(key, {
      fixture_id: row.fixture_id, engine, competition: row.competition || "Unknown competition",
      scheduled_at: row.scheduled_at, home_score: Number(row.home_score), away_score: Number(row.away_score),
      selections: {},
    });
    const fixture = grouped.get(key);
    if (Object.hasOwn(fixture.selections, row.selection)) continue;
    fixture.selections[row.selection] = Number(row.probability);
  }

  const byFixture = new Map();
  for (const entry of grouped.values()) {
    if (OUTCOMES.some((selection) => !Number.isFinite(entry.selections[selection]))) continue;
    const sum = OUTCOMES.reduce((total, selection) => total + entry.selections[selection], 0);
    if (OUTCOMES.some((selection) => entry.selections[selection] < 0 || entry.selections[selection] > 1) || Math.abs(sum - 1) > 0.02) continue;
    const normalized = Object.fromEntries(OUTCOMES.map((selection) => [selection, entry.selections[selection] / sum]));
    if (!byFixture.has(entry.fixture_id)) byFixture.set(entry.fixture_id, {
      fixture_id: entry.fixture_id, competition: entry.competition, scheduled_at: entry.scheduled_at,
      actual: outcome(entry.home_score, entry.away_score),
    });
    byFixture.get(entry.fixture_id)[entry.engine] = normalized;
  }
  const paired = [...byFixture.values()].filter((fixture) => fixture.KAIRO && fixture["NeoBet Model Labs"]);
  const competitions = [...new Set(paired.map((fixture) => fixture.competition))].sort();
  const report = {
    operational_status: "OPERATIONAL_SHADOW_ONLY",
    persisted_kairo_prediction_rows: kairoPredictionRows,
    persisted_kairo_forecast_fixtures: kairoForecastFixtures,
    persisted_kairo_model_versions: kairoModelVersions,
    generated_at: new Date().toISOString(),
    evaluation: "prospective paired holdout; forecasts must have been created before scheduled kickoff",
    selection_policy: "draft/no_bet/uncalibrated records only; no public-pick approval",
    paired_completed_fixtures: paired.length,
    engines: {
      "NeoBet Model Labs": scoreMetrics(paired, "NeoBet Model Labs"),
      KAIRO: scoreMetrics(paired, "KAIRO"),
    },
    by_competition: competitions.map((competition) => {
      const subset = paired.filter((fixture) => fixture.competition === competition);
      return {
        competition, fixtures: subset.length,
        "NeoBet Model Labs": scoreMetrics(subset, "NeoBet Model Labs"),
        KAIRO: scoreMetrics(subset, "KAIRO"),
      };
    }),
    note: paired.length
      ? "Prospective comparison only. Results are descriptive, not a production approval or betting recommendation."
      : "No completed fixture yet has valid pre-kickoff forecasts from both engines. No performance conclusion is available.",
  };
  const outputDir = process.env.RUNNER_TEMP || process.cwd();
  fs.writeFileSync(path.join(outputDir, "kairo-neobet-prospective-comparison.json"),
    `${JSON.stringify(report, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  const format = (metrics) => metrics.paired_fixtures
    ? `${(metrics.accuracy * 100).toFixed(2)}% | ${metrics.multiclass_brier.toFixed(5)} | ${metrics.log_loss.toFixed(5)} | ${metrics.paired_fixtures}`
    : "Not available | — | — | 0";
  const markdown = [
    "# KAIRO vs NeoBet prospective football comparison", "",
    "- **KAIRO status: OPERATIONAL (shadow-only; not approved for public picks)**",
    `- Persisted KAIRO forecast rows: **${kairoPredictionRows}** across **${kairoForecastFixtures}** fixtures and **${kairoModelVersions}** model versions`,
    `- Paired completed fixtures: **${paired.length}**`,
    "- Only forecasts recorded before kickoff are eligible.",
    "- Both engines remain draft, NO BET, and uncalibrated; this report does not authorize publication.",
    "", "| Engine | Accuracy | Multiclass Brier (lower better) | Log loss (lower better) | Paired fixtures |",
    "|---|---:|---:|---:|---:|",
    `| NeoBet Model Labs | ${format(report.engines["NeoBet Model Labs"])} |`,
    `| KAIRO | ${format(report.engines.KAIRO)} |`,
    "", "| Competition | Fixtures | NeoBet accuracy | KAIRO accuracy |", "|---|---:|---:|---:|",
    ...report.by_competition.map((row) => `| ${row.competition} | ${row.fixtures} | ${row["NeoBet Model Labs"].accuracy === null ? "—" : (row["NeoBet Model Labs"].accuracy * 100).toFixed(2) + "%"} | ${row.KAIRO.accuracy === null ? "—" : (row.KAIRO.accuracy * 100).toFixed(2) + "%"} |`),
    "", report.note, "",
  ].join("\n");
  console.log(markdown);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
}

await main();
