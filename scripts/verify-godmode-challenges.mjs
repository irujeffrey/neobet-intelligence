import { queryD1 } from "./models/d1.mjs";

const rows = await queryD1(`SELECT COUNT(*) AS total,
  SUM(CASE WHEN datetime(comparison_timestamp) >= datetime(godmode_prediction_timestamp) THEN 1 ELSE 0 END) AS ordered,
  SUM(CASE WHEN datetime(comparison_timestamp) < datetime(godmode_prediction_timestamp) THEN 1 ELSE 0 END) AS invalid_order
  FROM godmode_blind_challenges`);
const row = rows[0] || { total: 0, ordered: 0, invalid_order: 0 };
if (Number(row.invalid_order) > 0) throw new Error(`GODMODE blind challenge verifier found ${row.invalid_order} invalid comparison order row(s).`);
console.log(JSON.stringify({ system: "GODMODE", comparisons: Number(row.total), ordered: Number(row.ordered), invalid_order: Number(row.invalid_order), publication: "research comparisons only" }, null, 2));
