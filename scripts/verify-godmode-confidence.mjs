import { queryD1 } from "./models/d1.mjs";

const rows = await queryD1(`SELECT COUNT(*) AS total,
  SUM(CASE WHEN probability_confidence BETWEEN 0 AND 1 AND reliability_score BETWEEN 0 AND 1 AND uncertainty_score BETWEEN 0 AND 1 THEN 1 ELSE 0 END) AS bounded,
  SUM(CASE WHEN calibration_status = 'calibrated' THEN 1 ELSE 0 END) AS calibrated
  FROM godmode_confidence_assessments`);
const row = rows[0] || { total: 0, bounded: 0, calibrated: 0 };
if (Number(row.total) !== Number(row.bounded)) throw new Error("GODMODE confidence verifier found unbounded assessment values.");
console.log(JSON.stringify({ system: "GODMODE", assessments: Number(row.total), bounded: Number(row.bounded), calibrated_claims: Number(row.calibrated), publication: "research only" }, null, 2));
