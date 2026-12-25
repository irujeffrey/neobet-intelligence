import { queryD1 } from "./models/d1.mjs";

const rows = await queryD1(`SELECT COUNT(*) AS total,
  SUM(CASE WHEN report_status = 'research' THEN 1 ELSE 0 END) AS research,
  SUM(CASE WHEN report_status <> 'research' THEN 1 ELSE 0 END) AS invalid
  FROM godmode_match_intelligence`);
const row = rows[0] || { total: 0, research: 0, invalid: 0 };
if (Number(row.invalid) > 0) throw new Error(`GODMODE intelligence verifier found ${row.invalid} invalid report row(s).`);
console.log(JSON.stringify({ system: "GODMODE", reports: Number(row.total), research: Number(row.research), invalid: Number(row.invalid), publication: "research only" }, null, 2));
