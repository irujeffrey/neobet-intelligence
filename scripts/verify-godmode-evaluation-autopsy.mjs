import { queryD1 } from "./models/d1.mjs";

const rows = await queryD1(`SELECT
  (SELECT COUNT(*) FROM godmode_forecast_evaluations) AS evaluations,
  (SELECT COUNT(*) FROM godmode_prediction_autopsies) AS autopsies,
  (SELECT COUNT(*) FROM godmode_forecast_evaluations WHERE brier_score < 0 OR log_loss < 0) AS invalid_metrics`);
const row = rows[0] || {};
if (Number(row.invalid_metrics) > 0) throw new Error("GODMODE evaluation verifier found invalid metric values.");
console.log(JSON.stringify({ system: "GODMODE", evaluations: Number(row.evaluations || 0), autopsies: Number(row.autopsies || 0), invalid_metrics: Number(row.invalid_metrics || 0), publication: "research only" }, null, 2));
