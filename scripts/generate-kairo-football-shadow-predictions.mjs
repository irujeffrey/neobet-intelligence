import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { KAIRO_FOOTBALL_MODEL_ID, KAIRO_MODEL_VERSION, predictFootball1X2 } from "./kairo-hybrid-models.mjs";

const ACCOUNT_ID = requireEnv("CLOUDFLARE_ACCOUNT_ID");
const DATABASE_ID = requireEnv("CLOUDFLARE_D1_DATABASE_ID");
const API_TOKEN = requireEnv("CLOUDFLARE_API_TOKEN");
const MODEL_NAME = KAIRO_FOOTBALL_MODEL_ID;
const OUTCOMES = ["home", "draw", "away"];

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing from GitHub Actions secrets or environment.`);
  return value;
}

function sql(value) {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

function stableId(...parts) {
  return createHash("sha256").update(parts.join("|").toLowerCase()).digest("hex");
}

function competitionSlug(name) {
  return String(name).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function canonicalCompetition(name) {
  return String(name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ")
    .trim().replace(/\s+/g, " ");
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
  if (!payload.success) {
    const reason = (payload.errors || []).map((entry) => entry.message).filter(Boolean).join("; ");
    throw new Error(`Cloudflare D1 query failed${reason ? `: ${reason}` : "."}`);
  }
  return payload.result?.[0]?.results || [];
}

function insertPrediction(row) {
  const id = stableId(row.fixture_id, row.model_version_id, row.selection);
  return `INSERT OR IGNORE INTO predictions (
    id, fixture_id, model_version_id, sport, market, selection, decision, probability,
    calibrated, model_confidence, model_uncertainty, data_quality, value_estimate,
    odds_required, odds_snapshot_id, no_bet_reason, explanation, model_name,
    model_version, status, published_at, platform, input_snapshot_ref
  ) VALUES (
    ${sql(id)}, ${sql(row.fixture_id)}, ${sql(row.model_version_id)}, 'football', '1X2',
    ${sql(row.selection)}, 'no_bet', ${row.probability.toFixed(10)}, 0, NULL, NULL,
    ${sql(row.data_quality)}, NULL, 0, NULL,
    'KAIRO is an uncalibrated research challenger; public selection is prohibited.',
    ${sql(row.explanation)}, ${sql(row.model_name)}, ${sql(KAIRO_MODEL_VERSION)}, 'draft', NULL, 'KAIRO',
    ${sql(`openfootball:historical-results:${row.target_date}:completed-before-cutoff`)}
  );`;
}

async function main() {
  // KAIRO is an independent challenger: cover every competition represented in
  // imported historical results, not only competitions with a NeoBet model profile.
  const history = await queryD1(`
    SELECT competition_name, match_date, home_team, away_team, home_goals, away_goals
    FROM historical_match_results
    WHERE provider_id = 'openfootball'
    ORDER BY competition_name, match_date ASC
  `);
  const validHistory = history.filter((row) =>
    typeof row.competition_name === "string" &&
    typeof row.match_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.match_date) &&
    typeof row.home_team === "string" && typeof row.away_team === "string" &&
    Number.isInteger(row.home_goals) && row.home_goals >= 0 &&
    Number.isInteger(row.away_goals) && row.away_goals >= 0
  );
  const competitions = [...new Set(validHistory.map((row) => row.competition_name))].sort();
  if (!competitions.length) throw new Error("No imported competition history is available for KAIRO.");
  const now = new Date();
  const start = now.toISOString();
  const end = new Date(now.getTime() + 30 * 86400000).toISOString();
  const fixtures = await queryD1(`
    SELECT f.id AS fixture_id, f.scheduled_at, f.data_quality,
      home.name AS home_team, away.name AS away_team, competition.name AS competition
    FROM fixtures AS f
    JOIN teams AS home ON home.id = f.home_team_id
    JOIN teams AS away ON away.id = f.away_team_id
    JOIN competitions AS competition ON competition.id = f.competition_id
    WHERE f.sport = 'football' AND f.status = 'scheduled'
      AND f.scheduled_at >= ${sql(start)} AND f.scheduled_at < ${sql(end)}
      AND competition.name IS NOT NULL
    ORDER BY f.scheduled_at ASC
    LIMIT 500
  `);

  const sqlStatements = ["SELECT 1;"];
  const summaries = [];
  let preparedRows = 0;
  for (const competition of competitions) {
    const competitionHistory = validHistory.filter((row) => row.competition_name === competition);
    const competitionFixtures = fixtures.filter((row) =>
      canonicalCompetition(row.competition) === canonicalCompetition(competition));
    const slug = competitionSlug(competition);
    const modelVersionId = `kairo-football-${slug}-challenger-${KAIRO_MODEL_VERSION.replaceAll(".", "-")}`;
    const competitionModelName = `${MODEL_NAME}-${slug}`;
    const dates = competitionHistory.map((row) => row.match_date).sort();
    sqlStatements.push(`INSERT OR IGNORE INTO model_versions (
      id, sport, model_name, version, calibration_method, calibration_status,
      training_data_start, training_data_end
    ) VALUES (
      ${sql(modelVersionId)}, 'football', ${sql(competitionModelName)}, ${sql(KAIRO_MODEL_VERSION)},
      ${sql(`Dixon-Coles Poisson + chronological Elo blend; uncalibrated independent challenger; competition=${competition}`)},
      'unverified', ${sql(dates[0] || null)}, ${sql(dates.at(-1) || null)}
    );`);

    let fixtureCount = 0;
    let insufficientHistory = 0;
    for (const fixture of competitionFixtures) {
      const targetDate = String(fixture.scheduled_at).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) continue;
      // The model itself enforces match_date < targetDate; same-day results are excluded.
      const prediction = predictFootball1X2(competitionHistory, {
        scheduled_at: targetDate, home_team: fixture.home_team, away_team: fixture.away_team,
      });
      if (!prediction.probabilities) {
        insufficientHistory += 1;
        continue;
      }
      const dataQuality = ["good", "fair", "poor", "unavailable"].includes(fixture.data_quality)
        ? fixture.data_quality : "unavailable";
      const explanation = `KAIRO independent experimental challenger v${KAIRO_MODEL_VERSION}. Uses completed ${competition} results strictly before ${targetDate}; ${prediction.history_matches} historical matches. Uncalibrated, no odds/value assessment, draft-only and not approved for public picks.`;
      const probabilities = prediction.probabilities;
      for (const selection of OUTCOMES) {
        sqlStatements.push(insertPrediction({
          fixture_id: fixture.fixture_id, model_version_id: modelVersionId, model_name: competitionModelName, selection,
          probability: probabilities[selection], data_quality: dataQuality,
          explanation,
          target_date: targetDate,
        }));
        preparedRows += 1;
      }
      fixtureCount += 1;
    }
    summaries.push({
      competition, model_version_id: modelVersionId,
      history_matches_available: competitionHistory.length, upcoming_fixtures: competitionFixtures.length,
      forecasted_fixtures: fixtureCount, insufficient_history_fixtures: insufficientHistory,
    });
  }

  const outputDir = process.env.RUNNER_TEMP || process.cwd();
  const sqlPath = path.join(outputDir, "kairo-football-shadow-predictions.sql");
  fs.writeFileSync(sqlPath, `${sqlStatements.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
  const summary = {
    model_name: MODEL_NAME, model_version: KAIRO_MODEL_VERSION,
    status: "unverified_shadow_only", decision: "NO_BET", calibrated: false, published: false,
    same_day_results_excluded: true, comparison_scope: "all imported OpenFootball competitions with historical results and upcoming fixtures; independent of NeoBet model-profile registration",
    draft_no_bet_prediction_rows_prepared: preparedRows, competitions: summaries,
    note: "KAIRO rows are stored separately by model_version_id, remain draft/no_bet/calibrated=0, and are generated independently for every imported competition with sufficient historical data and upcoming fixtures.",
  };
  fs.writeFileSync(path.join(outputDir, "kairo-football-shadow-summary.json"),
    `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  console.log(JSON.stringify(summary, null, 2));
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
      `# KAIRO prospective football shadow run\n\n- Model: ${MODEL_NAME} v${KAIRO_MODEL_VERSION}\n- Draft NO BET rows prepared: ${preparedRows}\n- Calibrated: no; published: no\n\n| Competition | Forecasts | Insufficient history | Model version |\n|---|---:|---:|---|\n${summaries.map((row) => `| ${row.competition} | ${row.forecasted_fixtures} | ${row.insufficient_history_fixtures} | ${row.model_version_id} |`).join("\n")}\n`
    );
  }
}

await main();
