const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "cross-origin-opener-policy": "same-origin",
  "cross-origin-resource-policy": "same-origin",
  "content-security-policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
};

const JSON_HEADERS = {
  ...SECURITY_HEADERS,
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

// Mathematical audit metadata is intentionally kept separate from model
// performance rows. It prevents a registry name from implying a genuine
// algorithm when the implementation is only an approximation.
const MODEL_AUDIT = {
  NEOBET: {
    A: ["football-elo-poisson-dirichlet-shadow-0-2-0", "neobet-random-forest-history-1-0-0"],
    B: ["neobet-xgboost-score-history-1-0-0", "neobet-lightgbm-score-history-1-0-0", "neobet-catboost-ordered-history-1-0-0", "neobet-bayesian-hierarchical-strength-1-0-0", "neobet-bivariate-poisson-scoreline-1-0-0", "neobet-oos-probability-ensemble-1-0-0"],
  },
  KAIRO: {
    A: ["kairo-dixon-coles-elo-challenger-1-0-1"],
    B: ["kairo-bayesian-dynamic-strength-1-0-0", "kairo-markov-outcome-chain-1-0-0", "kairo-negative-binomial-goals-1-0-0", "kairo-skellam-goal-difference-1-0-0"],
  },
};
function auditMetadata(platform, id) {
  const groups = MODEL_AUDIT[platform] || {};
  const auditClass = Object.entries(groups).find(([, ids]) => ids.includes(id))?.[0] || "C";
  return {
    audit_class: auditClass,
    implementation_status: auditClass === "A" ? "implemented" : auditClass === "B" ? "implemented approximation" : "heuristic approximation",
    calibration_status: id === "football-elo-poisson-dirichlet-shadow-0-2-0" ? "evaluation-only; shadow rows uncalibrated" : "uncalibrated",
  };
}

function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) headers.set(name, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

function isIsoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function healthStatus({ healthy = false, warning = false, unavailable = false } = {}) {
  if (unavailable) return "UNAVAILABLE";
  if (healthy) return "HEALTHY";
  if (warning) return "WARNING";
  return "CRITICAL";
}

async function buildSystemHealth(env) {
  if (!env.DB) {
    return {
      generated_at: new Date().toISOString(),
      time_zone: "Africa/Lagos",
      overall_status: "UNAVAILABLE",
      indicators: [{ key: "database", label: "Database", status: "UNAVAILABLE", reason: "D1 binding is not configured." }],
    };
  }

  const generatedAt = new Date().toISOString();
  const query = async (sql) => (await env.DB.prepare(sql).all()).results || [];
  try {
    const tables = new Set((await query("SELECT name FROM sqlite_master WHERE type = 'table'")).map((row) => row.name));
    const requiredTables = ["fixtures", "competitions", "historical_match_results", "predictions", "provider_sync_runs"];
    const missingTables = requiredTables.filter((table) => !tables.has(table));
    if (missingTables.length) {
      return { generated_at: generatedAt, time_zone: "Africa/Lagos", overall_status: "CRITICAL",
        indicators: [{ key: "database", label: "Database schema", status: "CRITICAL", reason: `Missing tables: ${missingTables.join(", ")}.` }],
        database: { connected: true, schema: "incomplete", missing_tables: missingTables } };
    }

    const [syncs, history, competitions, fixtures, predictions] = await Promise.all([
      query(`SELECT p.name AS provider, r.started_at, r.finished_at, r.status, r.records_received,
        r.error_code, r.error_summary FROM provider_sync_runs r JOIN providers p ON p.id = r.provider_id
        WHERE r.started_at = (SELECT MAX(latest.started_at) FROM provider_sync_runs latest WHERE latest.provider_id = r.provider_id)
        ORDER BY p.name`),
      query(`SELECT COUNT(*) AS total, COUNT(DISTINCT competition_code) AS competitions,
        MAX(imported_at) AS latest_imported_at, MIN(match_date) AS oldest_match_date,
        MAX(match_date) AS newest_match_date FROM historical_match_results`),
      query(`SELECT sport, COUNT(*) AS registered, COUNT(DISTINCT name) AS distinct_names
        FROM competitions GROUP BY sport`),
      query(`SELECT sport, COUNT(*) AS total, SUM(CASE WHEN data_quality = 'good' THEN 1 ELSE 0 END) AS good,
        SUM(CASE WHEN data_quality IN ('poor', 'unavailable') THEN 1 ELSE 0 END) AS weak,
        SUM(CASE WHEN source_updated_at IS NULL OR source_updated_at < datetime('now', '-7 days') THEN 1 ELSE 0 END) AS stale
        FROM fixtures GROUP BY sport`),
      query(`SELECT sport, COUNT(*) AS total, MAX(created_at) AS latest_created_at,
        SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft,
        SUM(CASE WHEN decision = 'no_bet' THEN 1 ELSE 0 END) AS no_bet
        FROM predictions GROUP BY sport`),
    ]);

    const historyRow = history[0] || {};
    const syncFailures = syncs.filter((row) => row.status !== "succeeded");
    const syncHealthy = syncs.length > 0 && syncFailures.length === 0;
    const historyHealthy = Number(historyRow.total || 0) > 0 && Boolean(historyRow.latest_imported_at);
    const fixtureRows = fixtures.map((row) => ({ ...row, total: Number(row.total || 0), good: Number(row.good || 0), weak: Number(row.weak || 0), stale: Number(row.stale || 0) }));
    const fixtureWarning = fixtureRows.some((row) => row.weak > 0 || row.stale > 0);
    const predictionRows = predictions.map((row) => ({ ...row, total: Number(row.total || 0), draft: Number(row.draft || 0), no_bet: Number(row.no_bet || 0) }));
    const indicators = [
      { key: "database", label: "Database", status: "HEALTHY", reason: "D1 is connected and the required schema is present." },
      { key: "provider_sync", label: "Provider sync", status: healthStatus({ healthy: syncHealthy, warning: syncs.length > 0 && syncFailures.length > 0, unavailable: !syncs.length }),
        reason: syncs.length ? (syncFailures.length ? `${syncFailures.length} provider run(s) are not successful.` : "Latest recorded run for each provider succeeded.") : "No provider sync runs are recorded." },
      { key: "historical_import", label: "Historical import", status: healthStatus({ healthy: historyHealthy, unavailable: !historyRow.total }),
        reason: historyHealthy ? `${historyRow.total} completed historical matches are stored.` : "No imported historical match rows are recorded." },
      { key: "fixtures", label: "Fixture quality and freshness", status: healthStatus({ healthy: fixtureRows.length > 0 && !fixtureWarning, warning: fixtureWarning, unavailable: !fixtureRows.length }),
        reason: fixtureRows.length ? `${fixtureRows.reduce((sum, row) => sum + row.total, 0)} fixtures observed; stale or weak rows are reported separately.` : "No fixtures are recorded." },
      { key: "predictions", label: "Prediction generation", status: healthStatus({ healthy: predictionRows.length > 0, unavailable: !predictionRows.length }),
        reason: predictionRows.length ? "Prediction rows exist; publication and calibration remain governed by existing safeguards." : "No prediction rows are recorded yet." },
      { key: "api", label: "API availability", status: "HEALTHY", reason: "This health response was served successfully by the Worker." },
      { key: "deployment", label: "Deployment metadata", status: "UNAVAILABLE", reason: "The Worker does not expose a build identifier; no deployment claim is inferred from D1 data." },
    ];
    const order = { HEALTHY: 0, WARNING: 1, CRITICAL: 2, UNAVAILABLE: 3 };
    // Optional deployment metadata is deliberately unavailable at runtime; it must not
    // make an otherwise observable D1-backed pipeline look offline.
    const operationalIndicators = indicators.filter((item) => item.key !== "deployment");
    const overall = operationalIndicators.reduce((worst, item) => order[item.status] > order[worst] ? item.status : worst, "HEALTHY");
    return {
      generated_at: generatedAt, time_zone: "Africa/Lagos", overall_status: overall,
      database: { connected: true, schema: "ready", required_tables: requiredTables },
      syncs, historical: { ...historyRow, total: Number(historyRow.total || 0), competitions: Number(historyRow.competitions || 0) },
      competitions, fixtures: fixtureRows, predictions: predictionRows,
      failures: syncFailures.map((row) => ({ provider: row.provider, status: row.status, error_code: row.error_code, error_summary: row.error_summary })),
      indicators,
    };
  } catch (error) {
    return { generated_at: generatedAt, time_zone: "Africa/Lagos", overall_status: "UNAVAILABLE",
      indicators: [{ key: "database", label: "Database", status: "UNAVAILABLE", reason: "D1 health queries could not be completed." }],
      error: error instanceof Error ? error.message : "Unknown D1 error" };
  }
}

async function api(request, env, url) {
  if (request.method !== "GET") {
    return json({ error: "Method not allowed" }, 405);
  }

  if (url.pathname === "/api/health") {
    if (!env.DB) return json({ ok: false, database: "not_bound" }, 503);
    try {
      const result = await env.DB.prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'fixtures' LIMIT 1",
      ).first();
      if (!result) return json({ ok: false, database: "schema_pending" }, 503);
      return json({ ok: true, database: "connected", schema: "ready" });
    } catch {
      return json({ ok: false, database: "unavailable" }, 503);
    }
  }

  if (url.pathname === "/api/godmode/health") {
    if (!env.DB) return json({ system: "GODMODE", status: "UNAVAILABLE", reason: "Database is not configured." }, 503);
    try {
      const tables = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('godmode_model_registry', 'godmode_runs', 'godmode_forecasts')").all();
      const names = new Set((tables.results || []).map((row) => row.name));
      const required = ["godmode_model_registry", "godmode_runs", "godmode_forecasts"];
      if (required.some((table) => !names.has(table))) return json({ system: "GODMODE", status: "FOUNDATION_PENDING", required_tables: required, present_tables: [...names], safeguards: { draft_only: true, no_bet: true, calibrated: false } }, 503);
      const [count, forecasts] = await Promise.all([
        env.DB.prepare("SELECT COUNT(*) AS total FROM godmode_model_registry WHERE status = 'experimental'").first(),
        env.DB.prepare("SELECT COUNT(*) AS total FROM godmode_forecasts").first(),
      ]);
      return json({ system: "GODMODE", status: "FOUNDATION_READY", models_registered: Number(count?.total || 0), forecasts_stored: Number(forecasts?.total || 0), publication_status: "no public forecasts; foundation only", safeguards: { draft_only: true, no_bet: true, calibrated: false, independent_namespace: true } });
    } catch { return json({ system: "GODMODE", status: "UNAVAILABLE", reason: "GODMODE foundation tables could not be read." }, 503); }
  }

  if (url.pathname === "/api/godmode/models") {
    if (!env.DB) return json({ error: "Database is not configured" }, 503);
    try {
      const rows = await env.DB.prepare("SELECT id, sport, model_name, version, family, implementation_status, calibration_status, status, created_at FROM godmode_model_registry WHERE status = 'experimental' ORDER BY sport, id").all();
      return json({ generated_at: new Date().toISOString(), system: "GODMODE", models: rows.results || [], publication_status: "research registry only; no forecasts are published" });
    } catch { return json({ error: "GODMODE foundation tables are not available" }, 503); }
  }

  if (url.pathname === "/api/godmode/forecasts") {
    if (!env.DB) return json({ error: "Database is not configured" }, 503);
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") || 50)));
    const sport = url.searchParams.get("sport");
    if (sport && !["football", "basketball"].includes(sport)) return json({ error: "sport must be football or basketball" }, 400);
    if (sport === "basketball" && env.BASKETBALL_PUBLIC_EXPERIMENT_LICENSE !== "approved") return json({ system: "GODMODE", predictions: [], enabled: false, reason: "Basketball forecasts remain hidden until provider public-display permission is approved.", decision: "NO BET" }, 403);
    try {
      const publicSport = sport || (env.BASKETBALL_PUBLIC_EXPERIMENT_LICENSE === "approved" ? null : "football");
      const condition = publicSport ? "WHERE sport = ?" : "";
      const statement = publicSport
        ? env.DB.prepare(`SELECT g.id, g.fixture_id, g.sport, COALESCE(g.competition, c.name) AS competition, ht.name AS home_team, at.name AS away_team, f.status AS fixture_status, g.model_id, g.prediction_timestamp, g.kickoff_timestamp, data_snapshot_ref, probabilities_json, uncertainty_json, decision, g.status, calibrated, evaluation_status, g.created_at FROM godmode_forecasts g LEFT JOIN fixtures f ON f.id = g.fixture_id LEFT JOIN teams ht ON ht.id = f.home_team_id LEFT JOIN teams at ON at.id = f.away_team_id LEFT JOIN competitions c ON c.id = f.competition_id ${condition.replace("sport", "g.sport")} ORDER BY g.prediction_timestamp DESC LIMIT ?`).bind(publicSport, limit)
        : env.DB.prepare(`SELECT g.id, g.fixture_id, g.sport, COALESCE(g.competition, c.name) AS competition, ht.name AS home_team, at.name AS away_team, f.status AS fixture_status, g.model_id, g.prediction_timestamp, g.kickoff_timestamp, data_snapshot_ref, probabilities_json, uncertainty_json, decision, g.status, calibrated, evaluation_status, g.created_at FROM godmode_forecasts g LEFT JOIN fixtures f ON f.id = g.fixture_id LEFT JOIN teams ht ON ht.id = f.home_team_id LEFT JOIN teams at ON at.id = f.away_team_id LEFT JOIN competitions c ON c.id = f.competition_id ORDER BY g.prediction_timestamp DESC LIMIT ?`).bind(limit);
      const rows = await statement.all();
      return json({ generated_at: new Date().toISOString(), system: "GODMODE", predictions: rows.results || [], publication_status: "draft/no_bet/uncalibrated research records only" });
    } catch { return json({ error: "GODMODE forecast records are not available" }, 503); }
  }

  if (url.pathname === "/api/godmode/status") {
    if (!env.DB) return json({ system: "GODMODE", status: "UNAVAILABLE", reason: "Database is not configured." }, 503);
    try {
      const [models, forecasts, evaluations, autopsies, decisions] = await Promise.all([
        env.DB.prepare("SELECT COUNT(*) AS total FROM godmode_model_registry WHERE status = 'experimental'").first(),
        env.DB.prepare("SELECT COUNT(*) AS total FROM godmode_forecasts").first(),
        env.DB.prepare("SELECT COUNT(*) AS total FROM godmode_forecast_evaluations").first(),
        env.DB.prepare("SELECT COUNT(*) AS total FROM godmode_prediction_autopsies").first(),
        env.DB.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN decision_label = 'NO BET' AND status = 'draft' AND calibrated = 0 THEN 1 ELSE 0 END) AS safe FROM godmode_decisions").first(),
      ]);
      return json({
        generated_at: new Date().toISOString(), system: "GODMODE", status: "RESEARCH_ONLY",
        counts: { models: Number(models?.total || 0), forecasts: Number(forecasts?.total || 0), evaluations: Number(evaluations?.total || 0), autopsies: Number(autopsies?.total || 0), decisions: Number(decisions?.total || 0), safe_decisions: Number(decisions?.safe || 0) },
        safeguards: { decision: "NO BET", status: "draft", calibrated: false, publication: "blocked", automatic_approval: false },
      });
    } catch { return json({ system: "GODMODE", status: "PENDING", reason: "GODMODE research tables are not fully available yet." }, 503); }
  }

  if (url.pathname === "/api/system-health") {
    const health = await buildSystemHealth(env);
    return json(health, health.overall_status === "UNAVAILABLE" ? 503 : 200);
  }

  if (url.pathname === "/api/model-lab-predictions") {
    if (!env.DB) return json({ error: "Database is not configured" }, 503);
    const platform = url.searchParams.get("platform");
    const modelId = url.searchParams.get("model_id");
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") || 50)));
    if (!["NEOBET", "KAIRO"].includes(platform)) return json({ error: "platform must be NEOBET or KAIRO" }, 400);
    if (!modelId || !/^[a-z0-9-]{8,120}$/.test(modelId)) return json({ error: "model_id is required and must be a model registry id" }, 400);
    try {
      const rows = await env.DB.prepare(`SELECT p.fixture_id, p.model_version_id, p.selection, p.probability, p.decision, p.status, p.calibrated, p.input_snapshot_ref, COALESCE(p.score_distribution_json, s.score_distribution_json) AS score_distribution_json, p.created_at
        FROM predictions p LEFT JOIN model_lab_score_distributions s ON s.platform = p.platform AND s.model_id = p.model_version_id AND s.fixture_id = p.fixture_id
        WHERE p.platform = ? AND p.model_version_id = ? ORDER BY p.created_at DESC, p.fixture_id, p.selection LIMIT ?`).bind(platform, modelId, limit).all();
      return json({ generated_at: new Date().toISOString(), platform, model_id: modelId, publication_status: "draft/no_bet/uncalibrated research records only", predictions: rows.results || [] });
    } catch { return json({ error: "Independent model-lab prediction records are not available until migrations 0005-0007 are applied" }, 503); }
  }

  if (url.pathname === "/api/model-labs") {
    if (!env.DB) return json({ error: "Database is not configured" }, 503);
    const requested = url.searchParams.get("platform");
    if (requested && !["NEOBET", "KAIRO"].includes(requested)) return json({ error: "platform must be NEOBET or KAIRO" }, 400);
    try {
      const platforms = requested ? [requested] : ["NEOBET", "KAIRO"];
      const result = {};
      for (const platform of platforms) {
        const table = platform === "NEOBET" ? "neobet_model_registry" : "kairo_model_registry";
        const rows = await env.DB.prepare(`SELECT r.id, r.model_name, r.version, r.family, r.requirements, r.status, r.created_at,
          e.sample_size, e.accuracy, e.brier, e.log_loss, e.ece, e.eligible_competitions, e.skipped_competitions, e.by_outcome_json, e.generated_at AS evaluation_generated_at
          FROM ${table} r LEFT JOIN model_lab_evaluations e ON e.platform = ? AND e.model_id = r.id
          AND e.generated_at = (SELECT MAX(e2.generated_at) FROM model_lab_evaluations e2 WHERE e2.platform = ? AND e2.model_id = r.id)
          ORDER BY r.id`).bind(platform, platform).all();
        result[platform] = (rows.results || []).map((row) => ({ ...row, ...auditMetadata(platform, row.id) }));
      }
      return json({ generated_at: new Date().toISOString(), publication_status: "research registry only; all models remain draft, NO BET, and uncalibrated", metrics_status: "latest chronological holdout evaluation when available", registries: result });
    } catch { return json({ error: "Independent model registries are not available until migration 0005 is applied" }, 503); }
  }

  if (url.pathname === "/api/picks-of-the-day") {
    if (!env.DB) return json({ error: "Database is not configured" }, 503);
    const requestedDate = url.searchParams.get("date");
    if (requestedDate && !isIsoDate(requestedDate)) {
      return json({ error: "date must be a valid YYYY-MM-DD date" }, 400);
    }
    try {
      const conditions = requestedDate ? "dp.pick_date = ?" :
        "dp.pick_date >= date('now', '+1 hour', '-6 days') AND dp.pick_date <= date('now', '+1 hour')";
      const statement = `
        SELECT dp.pick_date, dp.sport, dp.market, dp.fixture_id, dp.selection,
          dp.selection_label, dp.probability, dp.margin, dp.competition,
          dp.home_team, dp.away_team, dp.scheduled_at, dp.model_name,
          dp.model_version, dp.status AS snapshot_status, dp.created_at,
          f.status AS fixture_status, f.home_score, f.away_score,
          CASE
            WHEN dp.status = 'no_pick' THEN 'NO PICK'
            WHEN f.status = 'finished' AND f.home_score IS NOT NULL AND f.away_score IS NOT NULL
              THEN CASE
                WHEN (dp.selection = 'home' AND f.home_score > f.away_score)
                  OR (dp.selection = 'away' AND f.away_score > f.home_score)
                  OR (dp.selection = 'draw' AND f.home_score = f.away_score)
                THEN 'WON' ELSE 'LOST' END
            ELSE 'PENDING'
          END AS result_status
        FROM daily_picks AS dp
        LEFT JOIN fixtures AS f ON f.id = dp.fixture_id
        WHERE ${conditions}
        ORDER BY dp.pick_date DESC
        LIMIT ${requestedDate ? 1 : 31}
      `;
      const result = requestedDate
        ? await env.DB.prepare(statement).bind(requestedDate).all()
        : await env.DB.prepare(statement).all();
      return json({
        time_zone: "Africa/Lagos",
        records: result.results || [],
        immutable_daily_snapshots: true,
        publication_status: "Experimental model leans only. Every selection remains NO BET until independent calibration and approval.",
      });
    } catch {
      return json({ error: "Picks of the Day are temporarily unavailable" }, 503);
    }
  }

  if (url.pathname === "/api/predictions") {
    if (!env.DB) return json({ error: "Database is not configured" }, 503);

    const sport = url.searchParams.get("sport");
    const matchDate = url.searchParams.get("date");
    const basketballPublicApproved = env.BASKETBALL_PUBLIC_EXPERIMENT_LICENSE === "approved";
    if (!basketballPublicApproved && sport === "basketball") {
      return json({ predictions: [], enabled: false, publication_status: "Basketball data hidden pending provider public-display permission.", decision: "NO BET" });
    }
    if (sport && sport !== "football" && sport !== "basketball") {
      return json({ error: "sport must be football or basketball" }, 400);
    }
    if (matchDate && !isIsoDate(matchDate)) {
      return json({ error: "date must be a valid YYYY-MM-DD date" }, 400);
    }

    const conditions = ["p.status = 'published'"];
    if (!basketballPublicApproved) conditions.push("p.sport <> 'basketball'");
    const bindings = [];
    if (sport) {
      conditions.push("p.sport = ?");
      bindings.push(sport);
    }
    if (matchDate) {
      conditions.push("substr(f.scheduled_at, 1, 10) = ?");
      bindings.push(matchDate);
    }

    const query = `
      SELECT
        p.id, p.sport, p.market, p.selection, p.decision, p.probability,
        p.calibrated, p.model_confidence, p.model_uncertainty,
        p.data_quality, p.value_estimate, p.odds_required,
        p.no_bet_reason, p.model_name, p.model_version, p.published_at,
        f.id AS fixture_id, f.scheduled_at, f.source_updated_at,
        competition.name AS competition,
        home.name AS home_team, away.name AS away_team,
        odds.decimal_odds, odds.observed_at AS odds_observed_at
      FROM predictions AS p
      JOIN fixtures AS f ON f.id = p.fixture_id
      LEFT JOIN competitions AS competition ON competition.id = f.competition_id
      JOIN teams AS home ON home.id = f.home_team_id
      JOIN teams AS away ON away.id = f.away_team_id
      LEFT JOIN odds_snapshots AS odds ON odds.id = p.odds_snapshot_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY f.scheduled_at ASC, p.published_at DESC
      LIMIT 100
    `;

    try {
      const result = await env.DB.prepare(query).bind(...bindings).all();
      return json({ predictions: result.results || [] });
    } catch {
      return json({ error: "Predictions are temporarily unavailable" }, 503);
    }
  }

  if (url.pathname === "/api/performance") {
    if (!env.DB) return json({ error: "Database is not configured" }, 503);
    try {
      const result = await env.DB.prepare(`
        SELECT p.id, p.sport, p.market, p.selection, p.probability, p.model_name, p.model_version,
          p.published_at, f.scheduled_at, f.home_score, f.away_score,
          home.name AS home_team, away.name AS away_team, competition.name AS competition,
          s.result AS settlement_result, s.settled_at
        FROM predictions AS p
        JOIN fixtures AS f ON f.id = p.fixture_id
        JOIN teams AS home ON home.id = f.home_team_id
        JOIN teams AS away ON away.id = f.away_team_id
        LEFT JOIN competitions AS competition ON competition.id = f.competition_id
        LEFT JOIN prediction_settlements AS s ON s.prediction_id = p.id
        WHERE p.status = 'published'
          ${env.BASKETBALL_PUBLIC_EXPERIMENT_LICENSE === "approved" ? "" : "AND p.sport <> 'basketball'"}
        ORDER BY p.published_at DESC LIMIT 500
      `).all();
      const predictions = result.results || [];
      const metric = (rows) => {
        const settled = rows.filter((row) => ["win", "loss"].includes(row.settlement_result) && Number.isFinite(Number(row.probability)));
        if (!settled.length) return { sample_size: 0, accuracy: null, brier_score: null, log_loss: null, ece: null, status: "NO_SETTLED_RESULTS" };
        const bins = Array.from({ length: 10 }, () => ({ count: 0, probability: 0, outcome: 0 }));
        let wins = 0; let brier = 0; let logLoss = 0;
        for (const row of settled) {
          const p = Math.min(1 - 1e-12, Math.max(1e-12, Number(row.probability)));
          const y = row.settlement_result === "win" ? 1 : 0;
          wins += y; brier += (p - y) ** 2; logLoss += -(y * Math.log(p) + (1 - y) * Math.log(1 - p));
          const bin = bins[Math.min(9, Math.floor(p * 10))]; bin.count += 1; bin.probability += p; bin.outcome += y;
        }
        const calibration = bins.filter((bin) => bin.count).reduce((total, bin) => total + (bin.count / settled.length) * Math.abs(bin.probability / bin.count - bin.outcome / bin.count), 0);
        return { sample_size: settled.length, accuracy: wins / settled.length, brier_score: brier / settled.length, log_loss: logLoss / settled.length, ece: calibration, status: "OBSERVED_SETTLED_SAMPLE" };
      };
      const now = Date.now();
      const windows = { all: predictions, last_30_days: predictions.filter((row) => Date.parse(row.settled_at) >= now - 30 * 86400000), last_90_days: predictions.filter((row) => Date.parse(row.settled_at) >= now - 90 * 86400000) };
      const modelKeys = [...new Set(predictions.map((row) => `${row.model_name || "unknown"}|${row.sport || "unknown"}|${row.competition || "unknown"}`))];
      const models = modelKeys.map((key) => { const [model_name, sport, competition] = key.split("|"); const rows = predictions.filter((row) => `${row.model_name || "unknown"}|${row.sport || "unknown"}|${row.competition || "unknown"}` === key); return { model_name, sport, competition, metrics: metric(rows), calibration_status: "reported_as_stored; not inferred" }; });
      return json({ predictions, metrics: { all: metric(windows.all), last_30_days: metric(windows.last_30_days), last_90_days: metric(windows.last_90_days) }, models, methodology: "Metrics use only published predictions with verified win/loss settlements. Push, void, pending, draft, and uncalibrated rows are not converted into success." });
    } catch {
      return json({ error: "Performance data is temporarily unavailable" }, 503);
    }
  }

  if (url.pathname === "/api/audit") {
    if (!env.DB) return json({ error: "Database is not configured" }, 503);
    try {
      const result = await env.DB.prepare(`
        SELECT a.id, a.prediction_id, a.event_type, a.event_at, a.decision, a.probability,
          a.model_name, a.model_version, a.data_quality, a.settlement_result,
          p.sport, p.market, f.scheduled_at, home.name AS home_team, away.name AS away_team
        FROM prediction_audit_events AS a
        JOIN predictions AS p ON p.id = a.prediction_id
        JOIN fixtures AS f ON f.id = p.fixture_id
        JOIN teams AS home ON home.id = f.home_team_id
        JOIN teams AS away ON away.id = f.away_team_id
        WHERE ${env.BASKETBALL_PUBLIC_EXPERIMENT_LICENSE === "approved" ? "1 = 1" : "p.sport <> 'basketball'"}
        ORDER BY a.event_at DESC LIMIT 500
      `).all();
      return json({ events: result.results || [] });
    } catch {
      return json({ error: "Audit data is temporarily unavailable" }, 503);
    }
  }

  if (url.pathname === "/api/prediction-history") {
    if (!env.DB) return json({ error: "Database is not configured" }, 503);
    const sport = url.searchParams.get("sport");
    const resultFilter = url.searchParams.get("result");
    if (sport && !["football", "basketball"].includes(sport)) return json({ error: "sport must be football or basketball" }, 400);
    if (resultFilter && !["WON", "LOST", "PENDING", "NO PICK", "DRAFT"].includes(resultFilter)) return json({ error: "unsupported result filter" }, 400);
    const basketballAllowed = env.BASKETBALL_PUBLIC_EXPERIMENT_LICENSE === "approved";
    const conditions = [basketballAllowed ? "1 = 1" : "p.sport <> 'basketball'"];
    const bindings = [];
    if (sport) { conditions.push("p.sport = ?"); bindings.push(sport); }
    try {
      const rows = await env.DB.prepare(`SELECT p.id, p.sport, p.market, p.selection, p.decision, p.probability, p.calibrated,
        p.model_name, p.model_version, p.status AS prediction_status, p.created_at, p.published_at,
        p.no_bet_reason, f.id AS fixture_id, f.scheduled_at, f.status AS fixture_status, f.home_score, f.away_score,
        c.name AS competition, home.name AS home_team, away.name AS away_team, s.result AS settlement_result, s.settled_at
        FROM predictions p JOIN fixtures f ON f.id = p.fixture_id LEFT JOIN competitions c ON c.id = f.competition_id
        JOIN teams home ON home.id = f.home_team_id JOIN teams away ON away.id = f.away_team_id
        LEFT JOIN prediction_settlements s ON s.prediction_id = p.id
        WHERE ${conditions.join(" AND ")} ORDER BY p.created_at DESC LIMIT 1000`).bind(...bindings).all();
      const records = (rows.results || []).map((row) => {
        const complete = row.fixture_status === "finished" && row.home_score !== null && row.away_score !== null;
        let result = row.prediction_status === "draft" ? "DRAFT" : "PENDING";
        if (row.settlement_result) result = row.settlement_result.toUpperCase();
        else if (complete && ["home", "draw", "away"].includes(row.selection)) {
          const actual = row.home_score > row.away_score ? "home" : row.home_score < row.away_score ? "away" : "draw";
          result = actual === row.selection ? "WON" : "LOST";
        }
        return { ...row, result_status: result, settlement_eligible: complete, settlement_note: complete ? "Verified final score present." : "Pending: no complete verified final score; postponed, abandoned, or incomplete fixtures are not settled." };
      }).filter((row) => !resultFilter || row.result_status === resultFilter);
      const daily = await env.DB.prepare(`SELECT pick_date, sport, market, fixture_id, selection, selection_label, probability,
        competition, home_team, away_team, scheduled_at, model_name, model_version, status, created_at
        FROM daily_picks ORDER BY pick_date DESC LIMIT 365`).all();
      return json({ generated_at: new Date().toISOString(), time_zone: "Africa/Lagos", records,
        daily_records: daily.results || [], filters: { sport: sport || "all", result: resultFilter || "all" },
        immutable: true, settlement_policy: "Only verified finished fixtures with complete scores may settle. NO PICK and pending records remain visible; no approval or publication is performed." });
    } catch { return json({ error: "Prediction history is temporarily unavailable" }, 503); }
  }

  if (url.pathname === "/api/correct-score") {
    if (!env.DB) return json({ error: "Database is not configured" }, 503);
    const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit") || 100)));
    try {
      const rows = await env.DB.prepare(`SELECT f.id AS fixture_id, f.scheduled_at, f.data_quality,
        competition.name AS competition, home.name AS home_team, away.name AS away_team,
        cs.model_version, cs.expected_home_goals, cs.expected_away_goals, cs.rho,
        cs.training_rows, cs.top_scorelines_json, cs.input_cutoff, cs.created_at
        FROM correct_score_forecasts cs
        JOIN fixtures f ON f.id = cs.fixture_id
        LEFT JOIN competitions competition ON competition.id = f.competition_id
        JOIN teams home ON home.id = f.home_team_id
        JOIN teams away ON away.id = f.away_team_id
        WHERE f.sport = 'football' AND f.status = 'scheduled'
          AND f.scheduled_at >= datetime('now')
          AND f.scheduled_at < datetime('now', '+30 days')
          AND f.data_quality = 'good'
          AND f.source_updated_at >= datetime('now', '-7 days')
        ORDER BY f.scheduled_at ASC LIMIT ?`).bind(limit).all();
      return json({
        generated_at: new Date().toISOString(),
        model: "NeoBet Dixon-Coles Correct Score v1.0.0",
        publication_status: "draft/no_bet/uncalibrated research only",
        decision: "NO BET",
        forecasts: rows.results || [],
      });
    } catch {
      return json({ error: "Correct Score Lab is not initialized; apply migration 0021 and run its forecast workflow." }, 503);
    }
  }

  if (url.pathname === "/api/correct-score/performance") {
    if (!env.DB) return json({ error: "Database is not configured" }, 503);
    try {
      const [summary, recent] = await Promise.all([
        env.DB.prepare(`SELECT model_version, COUNT(*) AS settled_matches,
          AVG(top1_hit) AS top1_rate, AVG(top3_hit) AS top3_coverage, AVG(top5_hit) AS top5_coverage,
          MAX(settled_at) AS latest_settlement
          FROM correct_score_performance GROUP BY model_version ORDER BY model_version`).all(),
        env.DB.prepare(`SELECT p.model_version, f.scheduled_at, competition.name AS competition,
          home.name AS home_team, away.name AS away_team,
          p.actual_home_goals, p.actual_away_goals, p.top1_hit, p.top3_hit, p.top5_hit, p.settled_at
          FROM correct_score_performance p
          JOIN fixtures f ON f.id = p.fixture_id
          LEFT JOIN competitions competition ON competition.id = f.competition_id
          JOIN teams home ON home.id = f.home_team_id
          JOIN teams away ON away.id = f.away_team_id
          ORDER BY p.settled_at DESC LIMIT 30`).all(),
      ]);
      return json({
        generated_at: new Date().toISOString(),
        tracking_status: "prospective; only forecasts stored before kickoff and fixtures marked finished with complete scores are counted",
        publication_status: "draft/no_bet; performance tracking does not approve betting",
        models: summary.results || [],
        recent_results: recent.results || [],
      });
    } catch {
      return json({ error: "Correct Score performance tracker is not initialized; apply migration 0022." }, 503);
    }
  }

  if (url.pathname === "/api/fixtures") {
    const basketballPublicApproved = env.BASKETBALL_PUBLIC_EXPERIMENT_LICENSE === "approved";
    const requestedSport = url.searchParams.get("sport");
    if (!basketballPublicApproved && requestedSport === "basketball") {
      return json({
        enabled: false,
        fixtures: [],
        publication_status: "Basketball fixtures are hidden pending confirmation of public-display rights.",
        decision: "NO BET",
        reason: "The current API Ninjas Free-plan terms restrict sharing API output with third parties.",
      });
    }
    if (!env.DB) return json({ error: "Database is not configured" }, 503);

    const sport = url.searchParams.get("sport");
    const matchDate = url.searchParams.get("date");
    if (sport && sport !== "football" && sport !== "basketball") {
      return json({ error: "sport must be football or basketball" }, 400);
    }
    if (matchDate && !isIsoDate(matchDate)) {
      return json({ error: "date must be a valid YYYY-MM-DD date" }, 400);
    }

    const now = new Date();
    const from = matchDate
      ? `${matchDate}T00:00:00.000Z`
      : new Date(now.getTime() - 14 * 86400000).toISOString();
    const to = matchDate
      ? new Date(new Date(`${matchDate}T00:00:00.000Z`).getTime() + 86400000).toISOString()
      : new Date(now.getTime() + 30 * 86400000).toISOString();
    const conditions = ["f.scheduled_at >= ?", "f.scheduled_at < ?"];
    if (!basketballPublicApproved) conditions.push("f.sport <> 'basketball'");
    const bindings = [from, to];
    if (sport) {
      conditions.push("f.sport = ?");
      bindings.push(sport);
    }

    try {
      const result = await env.DB.prepare(`
        SELECT
          f.id, f.sport, f.scheduled_at, f.status, f.home_score, f.away_score,
          f.venue, f.data_quality, f.source_updated_at,
          competition.name AS competition,
          home.name AS home_team, away.name AS away_team
        FROM fixtures AS f
        LEFT JOIN competitions AS competition ON competition.id = f.competition_id
        JOIN teams AS home ON home.id = f.home_team_id
        JOIN teams AS away ON away.id = f.away_team_id
        WHERE ${conditions.join(" AND ")}
        ORDER BY f.scheduled_at ASC
        LIMIT 250
      `).bind(...bindings).all();
      return json({ fixtures: result.results || [] });
    } catch {
      return json({ error: "Fixtures are temporarily unavailable" }, 503);
    }
  }

  if (url.pathname === "/api/match-analysis") {
    const fixtureId = url.searchParams.get("fixture_id");
    if (!fixtureId) return json({ error: "fixture_id is required" }, 400);
    if (!env.DB) return json({ error: "Database is not configured" }, 503);
    try {
      const fixture = await env.DB.prepare(`SELECT f.id, f.sport, f.scheduled_at, f.status, f.home_score, f.away_score,
        f.venue, f.data_quality, f.source_updated_at, c.name AS competition,
        home.name AS home_team, away.name AS away_team
        FROM fixtures f LEFT JOIN competitions c ON c.id = f.competition_id
        JOIN teams home ON home.id = f.home_team_id JOIN teams away ON away.id = f.away_team_id
        WHERE f.id = ? LIMIT 1`).bind(fixtureId).first();
      if (!fixture) return json({ error: "Fixture not found" }, 404);
      const historical = await env.DB.prepare(`SELECT match_date, home_team, away_team, home_goals, away_goals, competition_name, season
        FROM historical_match_results WHERE home_team IN (?, ?) OR away_team IN (?, ?)
        ORDER BY match_date DESC LIMIT 20`).bind(fixture.home_team, fixture.away_team, fixture.home_team, fixture.away_team).all();
      const h2h = await env.DB.prepare(`SELECT match_date, home_team, away_team, home_goals, away_goals, competition_name, season
        FROM historical_match_results WHERE (home_team = ? AND away_team = ?) OR (home_team = ? AND away_team = ?)
        ORDER BY match_date DESC LIMIT 10`).bind(fixture.home_team, fixture.away_team, fixture.away_team, fixture.home_team).all();
      const forecasts = await env.DB.prepare(`SELECT p.model_name, p.model_version, p.market, p.selection, p.decision, p.probability,
        p.calibrated, p.data_quality, p.no_bet_reason, p.explanation, p.status, p.created_at
        FROM predictions p WHERE p.fixture_id = ? ORDER BY p.created_at DESC`).bind(fixtureId).all();
      const sourceTime = Date.parse(fixture.source_updated_at || "");
      const sourceFresh = Number.isFinite(sourceTime) && sourceTime <= Date.now() && Date.now() - sourceTime <= 7 * 86400000;
      const noBetReasons = [];
      if (fixture.data_quality !== "good") noBetReasons.push("Fixture data quality is not good.");
      if (!sourceFresh) noBetReasons.push("Fixture source data is missing or older than seven days.");
      if (!forecasts.results?.length) noBetReasons.push("No stored forecast is available for this fixture.");
      if (forecasts.results?.some((row) => Number(row.calibrated) !== 1)) noBetReasons.push("Stored forecasts are uncalibrated experimental output.");
      return json({ generated_at: new Date().toISOString(), time_zone: "Africa/Lagos", fixture,
        freshness: { source_updated_at: fixture.source_updated_at, fresh_within_days: 7, is_fresh: sourceFresh },
        form_and_history: { observed_rows: historical.results || [], h2h_rows: h2h.results || [] },
        forecasts: forecasts.results || [], decision: "NO BET", no_bet_reasons: noBetReasons.length ? noBetReasons : ["Experimental output is not an approved betting pick."],
        safeguards: { football_market: fixture.sport === "football" ? "1X2 only" : "winner only where legally enabled", calibrated: false, approved_for_betting: false } });
    } catch { return json({ error: "Match analysis is temporarily unavailable" }, 503); }
  }

  if (url.pathname === "/api/basketball-shadow-lab") {
    if (env.BASKETBALL_PUBLIC_EXPERIMENT_LICENSE !== "approved") {
      return json({
        enabled: false,
        publication_status: "basketball experimental estimates hidden pending confirmation of provider public-display rights",
        decision: "NO BET",
        reason: "The current API Ninjas Free-plan terms restrict sharing API output with third parties. Public estimates stay hidden unless a plan or written permission explicitly allows this use.",
      });
    }
    if (!env.DB) return json({ error: "Database is not configured" }, 503);

    const suppliedFrom = url.searchParams.get("from");
    const suppliedTo = url.searchParams.get("to");
    const todayParts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(new Date());
    const today = Object.fromEntries(todayParts.map((part) => [part.type, part.value]));
    const lagosStart = Date.UTC(Number(today.year), Number(today.month) - 1, Number(today.day)) - 3600000;
    const from = suppliedFrom || new Date(lagosStart).toISOString();
    const to = suppliedTo || new Date(lagosStart + 86400000).toISOString();
    const fromTime = Date.parse(from);
    const toTime = Date.parse(to);
    if (!Number.isFinite(fromTime) || !Number.isFinite(toTime) || toTime <= fromTime ||
      toTime - fromTime < 22 * 3600000 || toTime - fromTime > 26 * 3600000) {
      return json({ error: "from and to must define one local calendar day as ISO timestamps" }, 400);
    }
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const modelId = "basketball-nba-elo-shadow-fixed-0-1-0";
    try {
      const [settledResult, upcomingResult, strengthResult] = await Promise.all([
        env.DB.prepare(`
          SELECT p.probability, f.home_score, f.away_score
          FROM predictions AS p
          JOIN fixtures AS f ON f.id = p.fixture_id
          JOIN competitions AS competition ON competition.id = f.competition_id
          WHERE p.model_version_id = ? AND p.sport = 'basketball'
            AND p.status = 'draft' AND p.decision = 'no_bet' AND p.calibrated = 0
            AND p.market = 'moneyline' AND p.selection = 'home_win'
            AND p.probability IS NOT NULL AND f.sport = 'basketball'
            AND competition.name = 'NBA' AND f.status = 'finished'
            AND f.home_score IS NOT NULL AND f.away_score IS NOT NULL
            AND f.home_score <> f.away_score AND f.data_quality = 'good'
            AND p.created_at < f.scheduled_at
          ORDER BY f.scheduled_at ASC
        `).bind(modelId).all(),
        env.DB.prepare(`
          SELECT p.fixture_id, p.probability AS home_probability, p.created_at,
            f.scheduled_at, f.data_quality, f.source_updated_at,
            competition.name AS competition, home.name AS home_team, away.name AS away_team
          FROM predictions AS p
          JOIN fixtures AS f ON f.id = p.fixture_id
          JOIN competitions AS competition ON competition.id = f.competition_id
          JOIN teams AS home ON home.id = f.home_team_id
          JOIN teams AS away ON away.id = f.away_team_id
          WHERE p.model_version_id = ? AND p.sport = 'basketball'
            AND p.status = 'draft' AND p.decision = 'no_bet' AND p.calibrated = 0
            AND p.market = 'moneyline' AND p.selection = 'home_win'
            AND p.probability IS NOT NULL AND competition.name = 'NBA'
            AND f.status = 'scheduled' AND f.scheduled_at >= ? AND f.scheduled_at < ?
            AND f.scheduled_at > ?
          ORDER BY f.scheduled_at ASC
          LIMIT 100
        `).bind(modelId, new Date(fromTime).toISOString(), new Date(toTime).toISOString(), nowIso).all(),
        env.DB.prepare(`SELECT home.name AS home_team, away.name AS away_team, f.home_score, f.away_score
          FROM fixtures f JOIN competitions c ON c.id = f.competition_id
          JOIN teams home ON home.id = f.home_team_id JOIN teams away ON away.id = f.away_team_id
          WHERE f.sport = 'basketball' AND c.name = 'NBA' AND f.status = 'finished'
            AND f.home_score IS NOT NULL AND f.away_score IS NOT NULL LIMIT 1000`).all(),
      ]);
      const strengths = new Map();
      for (const row of strengthResult.results || []) {
        for (const side of [{ name: row.home_team, points: Number(row.home_score), opponent: Number(row.away_score) }, { name: row.away_team, points: Number(row.away_score), opponent: Number(row.home_score) }]) {
          const current = strengths.get(side.name) || { team: side.name, games: 0, wins: 0, points_for: 0, points_against: 0 };
          current.games += 1; current.wins += side.points > side.opponent ? 1 : 0; current.points_for += side.points; current.points_against += side.opponent; strengths.set(side.name, current);
        }
      }
      const teamStrength = [...strengths.values()].map((row) => ({ ...row, win_rate: row.games ? row.wins / row.games : null, point_diff_per_game: row.games ? (row.points_for - row.points_against) / row.games : null }));
      const settled = (settledResult.results || []).filter((row) => Number.isFinite(row.probability) &&
        row.probability >= 0 && row.probability <= 1 && Number.isInteger(row.home_score) &&
        Number.isInteger(row.away_score));
      let correct = 0;
      let brier = 0;
      let logLoss = 0;
      const bins = Array.from({ length: 10 }, (_, index) => ({
        range: `${index * 10}-${(index + 1) * 10}%`, matches: 0, predicted: 0, observed: 0,
      }));
      for (const row of settled) {
        const actual = row.home_score > row.away_score ? 1 : 0;
        const p = Math.max(1e-12, Math.min(1 - 1e-12, row.probability));
        if ((p >= 0.5 ? 1 : 0) === actual) correct += 1;
        brier += (p - actual) ** 2;
        logLoss -= actual ? Math.log(p) : Math.log(1 - p);
        const bin = bins[Math.min(9, Math.floor(p * 10))];
        bin.matches += 1; bin.predicted += p; bin.observed += actual;
      }
      let ece = 0;
      for (const bin of bins) {
        if (!bin.matches) continue;
        bin.mean_predicted = bin.predicted / bin.matches;
        bin.observed_frequency = bin.observed / bin.matches;
        ece += bin.matches / settled.length * Math.abs(bin.mean_predicted - bin.observed_frequency);
        delete bin.predicted; delete bin.observed;
      }
      const upcoming = (upcomingResult.results || []).map((row) => {
        const sourceUpdated = Date.parse(row.source_updated_at || "");
        const sourceFresh = Number.isFinite(sourceUpdated) && sourceUpdated <= now && now - sourceUpdated <= 7 * 86400000;
        const created = Date.parse(row.created_at || "");
        const kickoff = Date.parse(row.scheduled_at || "");
        const eligible = row.data_quality === "good" && sourceFresh && Number.isFinite(created) &&
          Number.isFinite(kickoff) && created < kickoff - 30 * 60000 && kickoff > now + 30 * 60000 &&
          Number.isFinite(row.home_probability) && row.home_probability >= 0 && row.home_probability <= 1;
        const probability = eligible ? (row.home_probability >= 0.5 ? row.home_probability : 1 - row.home_probability) : null;
        return {
          fixture_id: row.fixture_id, competition: row.competition, scheduled_at: row.scheduled_at,
          home_team: row.home_team, away_team: row.away_team,
          estimated_selection: eligible ? (row.home_probability >= 0.5 ? "home" : "away") : null,
          estimated_probability: probability,
          home_probability: eligible ? row.home_probability : null,
          away_probability: eligible ? 1 - row.home_probability : null,
          decision: "NO BET", calibrated: false, eligible,
          team_strength: { home: teamStrength.find((team) => team.team === row.home_team) || null, away: teamStrength.find((team) => team.team === row.away_team) || null },
          reason: eligible ? "Experimental score-history estimate only; uncalibrated and no betting value assessed. NO BET." :
            row.data_quality !== "good" ? "Fixture data quality is insufficient; NO BET." :
              !sourceFresh ? "Fixture source data is missing or more than seven days old; NO BET." :
                "No eligible pre-tip estimate is available; NO BET.",
        };
      });
      return json({
        enabled: true,
        generated_at: new Date().toISOString(), day_from: from, day_to: to,
        publication_status: "public experimental NBA model leans; every selection remains NO BET",
        model: { name: "NBA Elo fixed-reference shadow", version: "0.1.0", calibrated: false, market: "winner only", decision: "NO BET" },
        coverage: { competition: "NBA", WNBA: "not enabled: no verified free public-display source", team_strength: "derived only from stored finished NBA scores" },
        safeguards: { all_rows_no_bet: true, requires_good_data_quality: true, max_source_age_days: 7,
          requires_30_minutes_before_tip: true, approved_for_betting: false },
        metrics: settled.length ? { settled_forecasts: settled.length, accuracy: correct / settled.length,
          brier_score: brier / settled.length, log_loss: logLoss / settled.length, ece,
          calibration_bins: bins.filter((bin) => bin.matches) } :
          { settled_forecasts: 0, accuracy: null, brier_score: null, log_loss: null, ece: null, calibration_bins: [] },
        monitoring_status: settled.length < 100 ? "PROVISIONAL_SHADOW_SAMPLE" : "ONGOING_SHADOW_MONITORING",
        monitoring_threshold: 100,
        upcoming: upcoming.filter((row) => row.eligible),
      });
    } catch {
      return json({ error: "Basketball experiment results are temporarily unavailable" }, 503);
    }
  }

  if (url.pathname === "/api/kairo") {
    if (!env.DB) return json({ error: "Database is not configured" }, 503);
    const now = new Date();
    const from = now.toISOString();
    const to = new Date(now.getTime() + 30 * 86400000).toISOString();
    try {
      const scheduleResult = await env.DB.prepare(`
        SELECT f.id AS fixture_id, f.scheduled_at, f.status,
          competition.name AS competition,
          home.name AS home_team, away.name AS away_team
        FROM fixtures AS f
        LEFT JOIN competitions AS competition ON competition.id = f.competition_id
        JOIN teams AS home ON home.id = f.home_team_id
        JOIN teams AS away ON away.id = f.away_team_id
        WHERE f.sport = 'football' AND f.status = 'scheduled'
          AND f.scheduled_at >= ? AND f.scheduled_at < ?
        ORDER BY f.scheduled_at ASC, competition.name ASC
        LIMIT 1500
      `).bind(from, to).all();
      const result = await env.DB.prepare(`
        SELECT p.fixture_id, p.selection, p.probability, p.model_version,
          p.model_name, p.created_at, p.data_quality,
          f.scheduled_at, f.source_updated_at,
          competition.name AS competition,
          home.name AS home_team, away.name AS away_team
        FROM predictions AS p
        JOIN fixtures AS f ON f.id = p.fixture_id
        LEFT JOIN competitions AS competition ON competition.id = f.competition_id
        JOIN teams AS home ON home.id = f.home_team_id
        JOIN teams AS away ON away.id = f.away_team_id
        WHERE p.sport = 'football' AND p.market = '1X2'
          AND (p.model_name LIKE 'kairo-%' OR p.model_version LIKE 'kairo-%')
          AND p.status = 'draft' AND p.decision = 'no_bet' AND p.calibrated = 0
          AND f.status = 'scheduled' AND f.scheduled_at >= ? AND f.scheduled_at < ?
        ORDER BY f.scheduled_at ASC, competition.name ASC
        LIMIT 1500
      `).bind(from, to).all();
      const grouped = new Map();
      for (const row of result.results || []) {
        if (!["home", "draw", "away"].includes(row.selection) ||
          !Number.isFinite(row.probability) || row.probability < 0 || row.probability > 1 ||
          !Number.isFinite(Date.parse(row.created_at)) || Date.parse(row.created_at) >= Date.parse(row.scheduled_at)) continue;
        const key = `${row.fixture_id}|${row.model_name}|${row.model_version}`;
        if (!grouped.has(key)) grouped.set(key, {
          fixture_id: row.fixture_id, competition: row.competition, scheduled_at: row.scheduled_at,
          home_team: row.home_team, away_team: row.away_team, data_quality: row.data_quality,
          source_updated_at: row.source_updated_at, model_version: row.model_version,
          created_at: row.created_at, probabilities: {},
        });
        grouped.get(key).probabilities[row.selection] = row.probability;
      }
      const forecasts = [];
      for (const match of grouped.values()) {
        const p = match.probabilities;
        if (["home", "draw", "away"].some((key) => !Number.isFinite(p[key]))) continue;
        const sum = p.home + p.draw + p.away;
        if (Math.abs(sum - 1) > 0.002) continue;
        const sourceUpdated = Date.parse(match.source_updated_at);
        const sourceFresh = Number.isFinite(sourceUpdated) && sourceUpdated <= Date.now() && Date.now() - sourceUpdated <= 7 * 86400000;
        const dataGood = match.data_quality === "good";
        const eligible = dataGood && sourceFresh;
        forecasts.push({
          fixture_id: match.fixture_id, competition: match.competition,
          scheduled_at: match.scheduled_at, home_team: match.home_team, away_team: match.away_team,
          probabilities: eligible ? p : null, data_quality: match.data_quality,
          source_updated_at: match.source_updated_at, model_version: match.model_version,
          generated_at: match.created_at, decision: "NO BET",
          reason: !dataGood ? "Fixture data quality is not rated good." :
            !sourceFresh ? "Fixture source data is missing or older than seven days." :
            "Public experimental KAIRO estimate; uncalibrated and not approved as a betting recommendation.",
        });
      }
      return json({
        generated_at: new Date().toISOString(),
        publication_status: "public_experimental_forecasts",
        model: { name: "KAIRO Hybrid Football", version: "3.1", calibrated: false },
        safeguards: { all_forecasts_no_bet: true, calibrated: false, approved_for_betting: false,
          requires_good_data_quality: true, max_source_age_days: 7 },
        fixtures: scheduleResult.results || [],
        forecasts,
      });
    } catch {
      return json({ error: "KAIRO forecasts are temporarily unavailable" }, 503);
    }
  }

  if (url.pathname === "/api/shadow-lab") {
    if (!env.DB) return json({ error: "Database is not configured" }, 503);
    const suppliedFrom = url.searchParams.get("from");
    const suppliedTo = url.searchParams.get("to");
    const todayParts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(new Date());
    const today = Object.fromEntries(todayParts.map((part) => [part.type, part.value]));
    const lagosStart = Date.UTC(Number(today.year), Number(today.month) - 1, Number(today.day)) - 3600000;
    const from = suppliedFrom || new Date(lagosStart).toISOString();
    const to = suppliedTo || new Date(lagosStart + 86400000).toISOString();
    const fromTime = Date.parse(from);
    const toTime = Date.parse(to);
    if (!Number.isFinite(fromTime) || !Number.isFinite(toTime) || toTime <= fromTime ||
      toTime - fromTime < 22 * 3600000 || toTime - fromTime > 26 * 3600000) {
      return json({ error: "from and to must define one local calendar day as ISO timestamps" }, 400);
    }
    const now = Date.now();
    try {
      const profileResult = await env.DB.prepare(`
        SELECT id, model_name, calibration_method, created_at FROM model_versions
        WHERE sport = 'football' AND model_name LIKE 'rolling-goal-rate-%-dirichlet-shadow%'
        ORDER BY created_at DESC
      `).all();
      const legacyCompetitionNames = {
        "football-poisson-dirichlet-shadow-0-1-0": "Premier League",
        "football-poisson-dirichlet-shadow-en-2-0-1-0": "Championship",
        "football-poisson-dirichlet-shadow-pt-1-0-1-0": "Primeira Liga",
        "football-poisson-dirichlet-shadow-it-1-0-1-0": "Serie A",
        "football-poisson-dirichlet-shadow-br-1-0-1-0": "Campeonato Brasileiro Série A",
      };
      const modelProfiles = [];
      const seenCompetitions = new Set();
      for (const profile of profileResult.results || []) {
        const competition = String(profile.calibration_method || "").match(/competition=(.*)$/)?.[1] || legacyCompetitionNames[profile.id] || String(profile.calibration_method || "").split("; ").at(-1) || profile.model_name;
        if (seenCompetitions.has(competition)) continue;
        seenCompetitions.add(competition);
        modelProfiles.push({ id: profile.id, competition });
      }
      if (!modelProfiles.length) return json({ error: "No football shadow models are available" }, 503);
      const ids = modelProfiles.map((profile) => `'${profile.id}'`).join(",");
      const result = await env.DB.prepare(`
        SELECT p.fixture_id, p.model_version_id, p.selection, p.probability, p.data_quality, p.created_at,
          f.scheduled_at, f.status, f.home_score, f.away_score,
          competition.name AS competition, home.name AS home_team, away.name AS away_team
        FROM predictions AS p
        JOIN fixtures AS f ON f.id = p.fixture_id
        LEFT JOIN competitions AS competition ON competition.id = f.competition_id
        JOIN teams AS home ON home.id = f.home_team_id
        JOIN teams AS away ON away.id = f.away_team_id
        WHERE p.model_version_id IN (${ids}) AND p.sport = 'football'
          AND p.status = 'draft' AND p.decision = 'no_bet' AND p.calibrated = 0
          AND p.market = '1X2'
        ORDER BY f.scheduled_at DESC
        LIMIT 6000
      `).all();
      const dailyFixtures = await env.DB.prepare(`
        SELECT f.id AS fixture_id, f.scheduled_at, f.data_quality, f.source_updated_at,
          competition.name AS competition, home.name AS home_team, away.name AS away_team
        FROM fixtures AS f
        LEFT JOIN competitions AS competition ON competition.id = f.competition_id
        JOIN teams AS home ON home.id = f.home_team_id
        JOIN teams AS away ON away.id = f.away_team_id
        WHERE f.sport = 'football' AND f.status IN ('scheduled', 'live', 'finished')
          AND f.scheduled_at >= ? AND f.scheduled_at < ?
          AND competition.name IS NOT NULL
        ORDER BY f.scheduled_at ASC LIMIT 500
      `).bind(from, to).all();
      const rows = result.results || [];
      const groups = new Map();
      for (const row of rows) {
        if (!Number.isFinite(Date.parse(row.scheduled_at)) || !Number.isFinite(Date.parse(row.created_at)) ||
          !["home", "draw", "away"].includes(row.selection) || !Number.isFinite(row.probability)) continue;
        const key = `${row.model_version_id}|${row.fixture_id}`;
        if (!groups.has(key)) groups.set(key, {
          model_version_id: row.model_version_id, competition: row.competition,
          fixture_id: row.fixture_id, scheduled_at: row.scheduled_at, status: row.status,
          home_team: row.home_team, away_team: row.away_team,
          home_score: row.home_score, away_score: row.away_score,
          created_at: row.created_at, data_quality: row.data_quality, probabilities: {},
        });
        groups.get(key).probabilities[row.selection] = row.probability;
      }
      const complete = [...groups.values()].filter((match) => {
        const outcomes = ["home", "draw", "away"];
        if (outcomes.some((outcome) => !Number.isFinite(match.probabilities[outcome]))) return false;
        if (outcomes.some((outcome) => match.probabilities[outcome] < 0 || match.probabilities[outcome] > 1)) return false;
        const total = outcomes.reduce((sum, outcome) => sum + match.probabilities[outcome], 0);
        return Math.abs(total - 1) <= 0.002 && Date.parse(match.created_at) < Date.parse(match.scheduled_at);
      });
      const score = (matches) => {
        let correct = 0;
        let brier = 0;
        let logLoss = 0;
        const bins = Object.fromEntries(["home", "draw", "away"].map((outcome) => [outcome,
          Array.from({ length: 10 }, () => ({ n: 0, predicted: 0, observed: 0 }))]));
        for (const match of matches) {
          const actual = match.home_score > match.away_score ? "home" : match.home_score === match.away_score ? "draw" : "away";
          const predicted = ["home", "draw", "away"].reduce((best, outcome) =>
            match.probabilities[outcome] > match.probabilities[best] ? outcome : best, "home");
          if (predicted === actual) correct += 1;
          for (const outcome of ["home", "draw", "away"]) {
            const probability = match.probabilities[outcome];
            const observed = actual === outcome ? 1 : 0;
            brier += (probability - observed) ** 2;
            if (outcome === actual) logLoss -= Math.log(Math.max(1e-15, probability));
            const bin = bins[outcome][Math.min(9, Math.floor(probability * 10))];
            bin.n += 1; bin.predicted += probability; bin.observed += observed;
          }
        }
        let eceTotal = 0;
        let outcomeCount = 0;
        for (const outcome of ["home", "draw", "away"]) {
          const outcomeN = bins[outcome].reduce((sum, bin) => sum + bin.n, 0);
          if (!outcomeN) continue;
          const ece = bins[outcome].reduce((sum, bin) => sum + (bin.n / outcomeN) *
            (bin.n ? Math.abs(bin.predicted / bin.n - bin.observed / bin.n) : 0), 0);
          eceTotal += ece; outcomeCount += 1;
        }
        return matches.length ? {
          settled_matches: matches.length, accuracy: correct / matches.length,
          multiclass_brier_score: brier / matches.length,
          log_loss: logLoss / matches.length,
          mean_one_vs_rest_ece: outcomeCount ? eceTotal / outcomeCount : null,
        } : { settled_matches: 0, accuracy: null, multiclass_brier_score: null, log_loss: null, mean_one_vs_rest_ece: null };
      };
      const leagues = modelProfiles.map((profile) => {
        const profileMatches = complete.filter((match) => match.model_version_id === profile.id);
        const settled = profileMatches.filter((match) => match.status === "finished" &&
          Number.isInteger(match.home_score) && Number.isInteger(match.away_score));
        const forecastByFixture = new Map(profileMatches
          .filter((match) => ["scheduled", "live", "finished"].includes(match.status) && match.data_quality === "good")
          .map((match) => [match.fixture_id, match]));
        const upcoming = (dailyFixtures.results || []).filter((fixture) => fixture.competition === profile.competition)
          .map((fixture) => {
            const forecast = forecastByFixture.get(fixture.fixture_id);
            const sourceUpdatedAt = Date.parse(fixture.source_updated_at);
            const sourceFresh = Number.isFinite(sourceUpdatedAt) && now - sourceUpdatedAt <= 7 * 86400000 && sourceUpdatedAt <= now;
            const eligible = fixture.data_quality === "good" && sourceFresh && forecast;
            const reason = fixture.data_quality !== "good"
              ? "Fixture data quality is not rated good; NO BET."
              : !sourceFresh
                ? "Fixture source data is missing or older than seven days; NO BET."
                : !forecast
                  ? "No eligible league model estimate is available; NO BET."
                  : "Experimental model lean only. It is not a calibrated or approved betting pick; NO BET.";
            return {
              fixture_id: fixture.fixture_id, scheduled_at: fixture.scheduled_at,
              home_team: fixture.home_team, away_team: fixture.away_team,
              data_quality: fixture.data_quality, source_updated_at: fixture.source_updated_at,
              probabilities: eligible ? forecast.probabilities : null,
              experimental_selection: eligible
                ? ["home", "draw", "away"].reduce((best, outcome) =>
                  forecast.probabilities[outcome] > forecast.probabilities[best] ? outcome : best, "home")
                : null,
              decision: "NO BET",
              reason,
            };
          });
        return {
          competition: profile.competition,
          model_status: profileMatches.length
            ? "unverified public experiment; not approved betting picks"
            : "no eligible shadow model forecast; NO BET",
          metrics: score(settled),
          upcoming: upcoming.slice(0, 30),
        };
      });
      const knownCompetitions = new Set(modelProfiles.map((profile) => profile.competition));
      const additionalCompetitions = new Map();
      for (const fixture of dailyFixtures.results || []) {
        if (!fixture.competition || knownCompetitions.has(fixture.competition)) continue;
        if (!additionalCompetitions.has(fixture.competition)) additionalCompetitions.set(fixture.competition, []);
        additionalCompetitions.get(fixture.competition).push({
          fixture_id: fixture.fixture_id, scheduled_at: fixture.scheduled_at,
          home_team: fixture.home_team, away_team: fixture.away_team,
          data_quality: fixture.data_quality, probabilities: null, decision: "NO BET",
          experimental_selection: null,
          reason: "No eligible league model estimate is available for this competition; NO BET.",
        });
      }
      for (const [competition, upcoming] of additionalCompetitions) {
        leagues.push({ competition, model_status: "no eligible shadow model forecast; NO BET",
          metrics: score([]), upcoming });
      }
      return json({ generated_at: new Date().toISOString(), day_from: from, day_to: to,
        publication_status: "public experimental model leans; every fixture remains NO BET",
        safeguards: { requires_good_data_quality: true, max_source_age_days: 7, calibrated: false, approved_for_betting: false },
        leagues });
    } catch {
      return json({ error: "Shadow experiment results are temporarily unavailable" }, 503);
    }
  }

  if (url.pathname === "/api/data-status") {
    if (!env.DB) return json({ error: "Database is not configured" }, 503);
    try {
      const result = await env.DB.prepare(`
        SELECT p.name AS provider, r.started_at, r.finished_at, r.status,
          r.records_received
        FROM provider_sync_runs AS r
        JOIN providers AS p ON p.id = r.provider_id
        WHERE r.started_at = (
          SELECT MAX(latest.started_at)
          FROM provider_sync_runs AS latest
          WHERE latest.provider_id = r.provider_id
        )
        ORDER BY p.name
      `).all();
      return json({ providers: result.results || [] });
    } catch {
      return json({ error: "Provider status is temporarily unavailable" }, 503);
    }
  }

  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return api(request, env, url);
    return withSecurityHeaders(await env.ASSETS.fetch(request));
  },
};
