import fs from "node:fs";

const ACCOUNT_ID = requireEnv("CLOUDFLARE_ACCOUNT_ID");
const DATABASE_ID = requireEnv("CLOUDFLARE_D1_DATABASE_ID");
const API_TOKEN = requireEnv("CLOUDFLARE_API_TOKEN");
const SUMMARY_PATH = process.env.RESULT_FILE;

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
  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json();
      detail = (body.errors || []).map((item) => item.message).filter(Boolean).join("; ") ||
        (body.messages || []).join("; ") || body.error || "";
    } catch {
      try { detail = (await response.text()).slice(0, 500); } catch {}
    }
    detail = String(detail).replace(/[\\r\\n\\t]+/g, " ").slice(0, 500);
    throw new Error("Cloudflare D1 query returned HTTP " + response.status + (detail ? ": " + detail : "."));
  }
  const payload = await response.json();
  if (!payload.success) throw new Error(`Cloudflare D1 query failed: ${(payload.errors || []).map((entry) => entry.message).join("; ")}`);
  return payload.result?.[0]?.results || [];
}

async function queryWithRetry(sql) {
  let lastError;
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      const rows = await query(sql);
      if (rows.length) return rows;
      lastError = new Error("Remote D1 returned no historical rows yet.");
    } catch (error) {
      lastError = error;
      if (/HTTP 4(?:00|01|03|04)/.test(String(error))) throw error;
    }
    if (attempt < 5) {
      const delayMs = attempt * 2000;
      console.warn(`Remote D1 history verification attempt ${attempt} returned no usable rows; retrying in ${delayMs}ms.`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

const expected = SUMMARY_PATH && JSON.parse(fs.readFileSync(SUMMARY_PATH, "utf8"));
const rows = await queryWithRetry(`SELECT competition_code, competition_name, COUNT(*) AS completed_matches
  FROM historical_match_results WHERE provider_id = 'openfootball'
  GROUP BY competition_code, competition_name ORDER BY competition_name;`);
const total = rows.reduce((sum, row) => sum + Number(row.completed_matches || 0), 0);
if (!rows.length || total === 0) throw new Error("Remote D1 contains no imported historical football results.");
if (expected && total < Number(expected.total_completed_matches || 0)) {
  throw new Error(`Remote D1 history count ${total} is smaller than prepared count ${expected.total_completed_matches}.`);
}
const markdown = ["# Historical football import verification", "", `- **Remote D1 competitions:** ${rows.length}`, `- **Remote D1 completed matches:** ${total.toLocaleString()}`, `- **Prepared locally:** ${expected?.total_completed_matches?.toLocaleString?.() || "unknown"}`, "", "| Competition | Code | Remote completed matches |", "|---|---|---:|", ...rows.map((row) => `| ${row.competition_name} | ${row.competition_code} | ${Number(row.completed_matches).toLocaleString()} |`), ""].join("\n");
console.log(markdown);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
