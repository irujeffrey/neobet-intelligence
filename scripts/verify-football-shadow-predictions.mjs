import fs from "node:fs";

const ACCOUNT_ID = requireEnv("CLOUDFLARE_ACCOUNT_ID");
const DATABASE_ID = requireEnv("CLOUDFLARE_D1_DATABASE_ID");
const API_TOKEN = requireEnv("CLOUDFLARE_API_TOKEN");

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing from GitHub Actions secrets or environment.`);
  return value;
}

async function query(sql) {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(ACCOUNT_ID)}/d1/database/${encodeURIComponent(DATABASE_ID)}/query`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { authorization: `Bearer ${API_TOKEN}`, "content-type": "application/json" },
    body: JSON.stringify({ sql }), signal: AbortSignal.timeout(60000),
  });
  if (!response.ok) throw new Error(`Cloudflare D1 query returned HTTP ${response.status}.`);
  const payload = await response.json();
  if (!payload.success) throw new Error(`Cloudflare D1 query failed: ${(payload.errors || []).map((entry) => entry.message).join("; ")}`);
  return payload.result?.[0]?.results || [];
}

const rows = await query(`SELECT p.model_version_id, p.status, p.decision, p.calibrated, COUNT(*) AS prediction_rows
  FROM predictions AS p JOIN model_versions AS m ON m.id = p.model_version_id
  WHERE m.sport = 'football' AND (m.model_name LIKE 'rolling-goal-rate-%-dirichlet-shadow%' OR m.model_name LIKE 'kairo-dixon-coles-elo-challenger-%')
  GROUP BY p.model_version_id, p.status, p.decision, p.calibrated ORDER BY p.model_version_id;`);
const invalid = rows.filter((row) => row.status !== "draft" || row.decision !== "no_bet" || Number(row.calibrated) !== 0);
if (invalid.length) throw new Error(`Unsafe football shadow rows detected: ${JSON.stringify(invalid)}`);
const total = rows.reduce((sum, row) => sum + Number(row.prediction_rows || 0), 0);
const kairoRows = rows.filter((row) => String(row.model_version_id).startsWith("kairo-football-"));
const neobetRows = rows.filter((row) => !String(row.model_version_id).startsWith("kairo-football-"));
const markdown = ["# Football shadow-row verification", "", `- **Persisted football shadow rows:** ${total.toLocaleString()}`, `- **NeoBet Model Labs rows:** ${neobetRows.reduce((sum, row) => sum + Number(row.prediction_rows || 0), 0).toLocaleString()}`, `- **KAIRO challenger rows:** ${kairoRows.reduce((sum, row) => sum + Number(row.prediction_rows || 0), 0).toLocaleString()}`, `- **Model groups:** ${new Set(rows.map((row) => row.model_version_id)).size}`, "- **Safeguard check:** every discovered row is `draft`, `no_bet`, and `calibrated=0`.", "", "| Model version | Status | Decision | Calibrated | Rows |", "|---|---|---|---:|---:|", ...rows.map((row) => `| ${row.model_version_id} | ${row.status} | ${row.decision} | ${row.calibrated} | ${Number(row.prediction_rows).toLocaleString()} |`), ""].join("\n");
console.log(markdown);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
