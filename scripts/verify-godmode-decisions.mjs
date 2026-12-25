import { queryD1 } from "./models/d1.mjs";

const rows = await queryD1("SELECT COUNT(*) AS total, SUM(CASE WHEN decision_label = 'NO BET' AND status = 'draft' AND calibrated = 0 THEN 1 ELSE 0 END) AS safe FROM godmode_decisions");
const row = rows[0] || { total: 0, safe: 0 };
if (Number(row.total) !== Number(row.safe)) throw new Error("GODMODE decision verifier found an unsafe decision row.");
console.log(JSON.stringify({ system: "GODMODE", decisions: Number(row.total), safe_no_bet_drafts: Number(row.safe), publication: "blocked" }, null, 2));
