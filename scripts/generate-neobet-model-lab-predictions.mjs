import fs from "node:fs";
import path from "node:path";
import { queryD1, sql, stableId, requiredEnv } from "./models/d1.mjs";
import { ALL_NEOBET_MODELS, NEOBET_MODELS, PLATFORM } from "./models/neobet/registry.mjs";
import { predictNeoBet } from "./models/neobet/engines.mjs";

const outputDir = process.env.RUNNER_TEMP || process.cwd();
const history = await queryD1("SELECT competition_name, competition_code, season, match_date, home_team, away_team, home_goals, away_goals FROM historical_match_results ORDER BY match_date ASC");
const fixtures = await queryD1(`SELECT f.id AS fixture_id, f.scheduled_at, f.data_quality, f.source_updated_at, c.name AS competition, home.name AS home_team, away.name AS away_team
  FROM fixtures f LEFT JOIN competitions c ON c.id = f.competition_id JOIN teams home ON home.id = f.home_team_id JOIN teams away ON away.id = f.away_team_id
  WHERE f.sport = 'football' AND f.status = 'scheduled' AND f.scheduled_at >= datetime('now') AND f.scheduled_at < datetime('now', '+30 days') ORDER BY f.scheduled_at ASC LIMIT 500`);

const statements = [];
for (const model of ALL_NEOBET_MODELS) {
  const registry = NEOBET_MODELS.find((entry) => entry.id === model.id) || model;
  statements.push(`INSERT OR IGNORE INTO neobet_model_registry (id, model_name, version, family, requirements) VALUES (${sql(registry.id)}, ${sql(registry.name)}, ${sql(registry.version)}, ${sql(registry.family)}, ${sql(registry.requirements)});`);
  statements.push(`INSERT OR IGNORE INTO model_versions (id, sport, model_name, version, calibration_method, calibration_status, training_data_start, training_data_end) VALUES (${sql(model.id)}, 'football', ${sql(model.name)}, ${sql(model.version)}, ${sql(`score-history-only; platform=${PLATFORM}; family=${registry?.family || "preserved"}`)}, 'unverified', NULL, NULL);`);
}

let prepared = 0; let skipped = 0; const byModel = Object.fromEntries(NEOBET_MODELS.map((model) => [model.name, 0]));
const skipReasons = { no_historical_rows_for_competition: 0, insufficient_model_data: 0 };
for (const fixture of fixtures) {
  const rows = history.filter((row) => row.competition_name === fixture.competition);
  const targetDate = fixture.scheduled_at.slice(0, 10);
  for (const model of NEOBET_MODELS) {
    const prediction = predictNeoBet(model, rows, fixture.home_team, fixture.away_team, targetDate);
    if (!prediction.data_requirements_met) { skipped += 1; skipReasons[rows.length ? "insufficient_model_data" : "no_historical_rows_for_competition"] += 1; continue; }
    const snapshot = `openfootball:${fixture.competition}:${targetDate}:completed-before-cutoff`;
    if (prediction.scoreline) statements.push(`INSERT OR IGNORE INTO model_lab_score_distributions (platform, model_id, fixture_id, score_distribution_json) VALUES (${sql(PLATFORM)}, ${sql(model.id)}, ${sql(fixture.fixture_id)}, ${sql(JSON.stringify(prediction.scoreline))});`);
    for (const selection of ["home", "draw", "away"]) {
      const id = stableId(PLATFORM, model.id, fixture.fixture_id, selection);
      statements.push(`INSERT OR IGNORE INTO predictions (id, fixture_id, model_version_id, sport, market, selection, decision, probability, calibrated, model_confidence, model_uncertainty, data_quality, value_estimate, odds_required, odds_snapshot_id, no_bet_reason, explanation, model_name, model_version, status, published_at, platform, input_snapshot_ref, score_distribution_json) VALUES (${sql(id)}, ${sql(fixture.fixture_id)}, ${sql(model.id)}, 'football', '1X2', ${sql(selection)}, 'no_bet', ${prediction.probabilities[selection]}, 0, NULL, NULL, ${sql(fixture.data_quality === 'good' && prediction.sample_size >= 30 ? 'good' : 'fair')}, NULL, 0, NULL, ${sql('Independent NeoBet model-lab output; uncalibrated research only; NO BET.')}, ${sql(`${model.name} v${model.version}; scores-only; ${prediction.sample_size} prior historical rows; no player, lineup, event, odds, or post-kickoff inputs.`)}, ${sql(model.name)}, ${sql(model.version)}, 'draft', NULL, ${sql(PLATFORM)}, ${sql(snapshot)}, ${prediction.scoreline ? sql(JSON.stringify(prediction.scoreline)) : 'NULL'});`);
      prepared += 1;
    }
    byModel[model.name] += 1;
  }
}
const output = path.join(outputDir, "neobet-model-lab.sql");
fs.writeFileSync(output, `${statements.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
const summary = { platform: PLATFORM, model_count: ALL_NEOBET_MODELS.length, new_model_count: NEOBET_MODELS.length, fixture_count: fixtures.length, prediction_rows_prepared: prepared, fixture_model_pairs: Object.values(byModel).reduce((a, b) => a + b, 0), skipped_pairs: skipped, skipped_reasons: skipReasons, models: byModel, publication: "draft/no_bet/uncalibrated" };
fs.writeFileSync(path.join(outputDir, "neobet-model-lab-summary.json"), `${JSON.stringify(summary, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# NeoBet independent model lab\n\n- Models: ${ALL_NEOBET_MODELS.length} (existing preserved + ${NEOBET_MODELS.length} new)\n- Fixtures observed: ${fixtures.length}\n- Draft NO BET rows prepared: ${prepared}\n- Skipped fixture/model pairs: ${skipped} (${skipReasons.no_historical_rows_for_competition} no history; ${skipReasons.insufficient_model_data} insufficient model data)\n- Failures: none reported by generator.\n- All rows remain uncalibrated and unpublished.\n`);
