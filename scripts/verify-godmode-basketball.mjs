import fs from "node:fs";
import { queryD1 } from "./models/d1.mjs";

const rows = await queryD1(`SELECT COUNT(*) AS total,
  SUM(CASE WHEN status = 'draft' AND decision = 'NO BET' AND calibrated = 0 THEN 1 ELSE 0 END) AS safe,
  SUM(CASE WHEN status <> 'draft' OR decision <> 'NO BET' OR calibrated <> 0 THEN 1 ELSE 0 END) AS unsafe
  FROM godmode_forecasts WHERE sport = 'basketball'`);
const row = rows[0] || { total: 0, safe: 0, unsafe: 0 };
if (Number(row.unsafe) > 0) throw new Error(`GODMODE verifier found ${row.unsafe} unsafe basketball forecast row(s).`);
console.log(JSON.stringify({ system: "GODMODE", sport: "basketball", total: Number(row.total), safe: Number(row.safe), unsafe: Number(row.unsafe), publication: "draft/no_bet/uncalibrated; public display license-gated" }, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# GODMODE basketball verification\n\n- Stored rows: ${Number(row.total)}\n- Safe draft/NO BET/uncalibrated rows: ${Number(row.safe)}\n- Unsafe rows: ${Number(row.unsafe)}\n- Public basketball display remains license-gated.\n`);
