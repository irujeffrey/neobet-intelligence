import fs from "node:fs";
import path from "node:path";

const ACCOUNT_ID = requireEnv("CLOUDFLARE_ACCOUNT_ID");
const DATABASE_ID = requireEnv("CLOUDFLARE_D1_DATABASE_ID");
const API_TOKEN = requireEnv("CLOUDFLARE_API_TOKEN");
const TIME_ZONE = "Africa/Lagos";
const MIN_PROBABILITY = 0.62;
const MIN_MARGIN = 0.10;
const MINUTES_BEFORE_KICKOFF = 30;
const MAX_SOURCE_AGE_DAYS = 7;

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
  if (!payload.success) throw new Error((payload.errors || []).map(x => x.message).join("; ") || "D1 query failed.");
  return payload.result?.[0]?.results || [];
}
function localDate(value = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(value).map(part => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
function selectionLabel(selection, home, away) {
  return selection === "home" ? home : selection === "away" ? away : selection === "draw" ? "Draw" : null;
}
async function main() {
  const date = localDate();
  const now = Date.now();
  const from = new Date(Date.parse(`${date}T00:00:00+01:00`)).toISOString();
  const to = new Date(Date.parse(`${date}T00:00:00+01:00`) + 86400000).toISOString();
  const existing = await queryD1(`SELECT pick_date FROM daily_picks WHERE pick_date = ${sql(date)} LIMIT 1`);
  if (existing.length) {
    const output = path.join(process.env.RUNNER_TEMP || process.cwd(), "neobet-daily-pick.sql");
    fs.writeFileSync(output, "SELECT 1;\\n", { encoding: "utf8", mode: 0o600 });
    console.log(JSON.stringify({ date, status: "already_snapshotted", immutable: true }));
    return;
  }
  const rows = await queryD1(`
    SELECT p.fixture_id, p.selection, p.probability, p.model_name, p.model_version,
      p.created_at AS prediction_created_at, p.data_quality,
      f.scheduled_at, f.source_updated_at, f.status AS fixture_status,
      competition.name AS competition, home.name AS home_team, away.name AS away_team
    FROM predictions AS p
    JOIN fixtures AS f ON f.id = p.fixture_id
    LEFT JOIN competitions AS competition ON competition.id = f.competition_id
    JOIN teams AS home ON home.id = f.home_team_id
    JOIN teams AS away ON away.id = f.away_team_id
    WHERE p.sport = 'football' AND p.market = '1X2'
      AND p.status = 'draft' AND p.decision = 'no_bet' AND p.calibrated = 0
      AND p.probability IS NOT NULL AND p.data_quality = 'good'
      AND f.sport = 'football' AND f.status = 'scheduled'
      AND f.scheduled_at >= ${sql(from)} AND f.scheduled_at < ${sql(to)}
      AND p.created_at < f.scheduled_at
    ORDER BY f.scheduled_at ASC
  `);
  const groups = new Map();
  for (const row of rows) {
    if (!["home", "draw", "away"].includes(row.selection) ||
      !Number.isFinite(row.probability) || row.probability < 0 || row.probability > 1) continue;
    const key = `${row.fixture_id}|${row.model_name}|${row.model_version}`;
    if (!groups.has(key)) groups.set(key, { rows: [], fixture: row });
    groups.get(key).rows.push(row);
  }
  const candidates = [];
  for (const { rows: forecastRows, fixture } of groups.values()) {
    const probs = Object.fromEntries(forecastRows.map(row => [row.selection, row.probability]));
    if (forecastRows.length !== 3 || !["home", "draw", "away"].every(key => Number.isFinite(probs[key]))) continue;
    if (Math.abs(probs.home + probs.draw + probs.away - 1) > 0.002) continue;
    const sourceUpdated = Date.parse(fixture.source_updated_at || "");
    const kickoff = Date.parse(fixture.scheduled_at || "");
    const created = Date.parse(fixture.prediction_created_at || "");
    if (!Number.isFinite(sourceUpdated) || sourceUpdated > now ||
      now - sourceUpdated > MAX_SOURCE_AGE_DAYS * 86400000 ||
      !Number.isFinite(kickoff) || kickoff <= now + MINUTES_BEFORE_KICKOFF * 60000 ||
      !Number.isFinite(created) || created >= kickoff - MINUTES_BEFORE_KICKOFF * 60000) continue;
    const ordered = ["home", "draw", "away"].map(key => probs[key]).sort((a,b)=>b-a);
    const selection = ["home", "draw", "away"].reduce((best, key) => probs[key] > probs[best] ? key : best, "home");
    const probability = probs[selection];
    const margin = ordered[0] - ordered[1];
    if (probability < MIN_PROBABILITY || margin < MIN_MARGIN) continue;
    candidates.push({ ...fixture, selection, probability, margin,
      selection_label: selectionLabel(selection, fixture.home_team, fixture.away_team) });
  }
  candidates.sort((a,b) => b.probability - a.probability || b.margin - a.margin ||
    a.scheduled_at.localeCompare(b.scheduled_at));
  const pick = candidates[0] || null;
  const statement = pick
    ? `INSERT OR IGNORE INTO daily_picks (
        pick_date, sport, fixture_id, market, selection, selection_label, probability, margin,
        competition, home_team, away_team, scheduled_at, model_name, model_version,
        prediction_created_at, status
      ) VALUES (
        ${sql(date)}, 'football', ${sql(pick.fixture_id)}, '1X2', ${sql(pick.selection)},
        ${sql(pick.selection_label)}, ${pick.probability}, ${pick.margin},
        ${sql(pick.competition)}, ${sql(pick.home_team)}, ${sql(pick.away_team)},
        ${sql(pick.scheduled_at)}, ${sql(pick.model_name)}, ${sql(pick.model_version)},
        ${sql(pick.prediction_created_at)}, 'pick'
      );`
    : `INSERT OR IGNORE INTO daily_picks (pick_date, sport, market, status)
       VALUES (${sql(date)}, 'football', '1X2', 'no_pick');`;
  const output = path.join(process.env.RUNNER_TEMP || process.cwd(), "neobet-daily-pick.sql");
  fs.writeFileSync(output, `${statement}\n`, { encoding: "utf8", mode: 0o600 });
  console.log(JSON.stringify({
    date, status: pick ? "pick_selected" : "no_pick",
    selection: pick ? pick.selection_label : null,
    probability: pick ? pick.probability : null,
    qualifying_candidates: candidates.length,
    thresholds: { min_probability: MIN_PROBABILITY, min_margin: MIN_MARGIN },
    immutable_after_insert: true, decision: "NO BET · EXPERIMENTAL",
  }, null, 2));
}
await main();
