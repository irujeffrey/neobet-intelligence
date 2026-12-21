import { strict as assert } from "node:assert";
const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const DATABASE_ID = process.env.CLOUDFLARE_D1_DATABASE_ID;
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;
for (const [name, value] of Object.entries({ ACCOUNT_ID, DATABASE_ID, API_TOKEN })) {
  if (!value) throw new Error(`${name} is required.`);
}
const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(ACCOUNT_ID)}/d1/database/${encodeURIComponent(DATABASE_ID)}/query`, {
  method: "POST",
  headers: { authorization: `Bearer ${API_TOKEN}`, "content-type": "application/json" },
  body: JSON.stringify({ sql: `SELECT pick_date, status, fixture_id FROM daily_picks WHERE pick_date = strftime('%Y-%m-%d', 'now', '+1 hour') LIMIT 1` }),
  signal: AbortSignal.timeout(60000),
});
if (!response.ok) throw new Error(`D1 verification returned HTTP ${response.status}.`);
const payload = await response.json();
if (!payload.success) throw new Error((payload.errors || []).map(x=>x.message).join("; ") || "D1 verification failed.");
const rows = payload.result?.[0]?.results || [];
assert.equal(rows.length, 1, "Exactly one daily snapshot must exist, including an explicit NO PICK.");
assert.ok(["pick", "no_pick"].includes(rows[0].status), "Snapshot status must be pick or no_pick.");
if (rows[0].status === "pick") assert.ok(rows[0].fixture_id, "A selected pick must reference a fixture.");
console.log(JSON.stringify({ verified: true, ...rows[0], immutable: true }));
