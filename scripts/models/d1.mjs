import crypto from "node:crypto";

export function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing from the workflow environment.`);
  return value;
}

export function sql(value) {
  if (value === null || value === undefined) return "NULL";
  return `'${String(value).replaceAll("'", "''")}'`;
}

export function stableId(...parts) {
  return crypto.createHash("sha256").update(parts.join("|"), "utf8").digest("hex");
}

export async function queryD1(statement) {
  const account = requiredEnv("CLOUDFLARE_ACCOUNT_ID");
  const database = requiredEnv("CLOUDFLARE_D1_DATABASE_ID");
  const token = requiredEnv("CLOUDFLARE_API_TOKEN");
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/d1/database/${encodeURIComponent(database)}/query`;
  const response = await fetch(endpoint, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ sql: statement }), signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`Cloudflare D1 query returned HTTP ${response.status}.`);
  const payload = await response.json();
  if (!payload.success) throw new Error(`Cloudflare D1 query failed: ${(payload.errors || []).map((entry) => entry.message).join("; ")}`);
  return payload.result?.[0]?.results || [];
}
