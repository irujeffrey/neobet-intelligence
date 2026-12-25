import { queryD1 } from "./models/d1.mjs";

const rows = await queryD1(`SELECT
  (SELECT COUNT(*) FROM godmode_scenario_simulations) AS simulations,
  (SELECT COUNT(*) FROM godmode_anomalies) AS anomalies,
  (SELECT COUNT(*) FROM godmode_anomalies WHERE suspicious <> 0) AS suspicious`);
const row = rows[0] || {};
if (Number(row.suspicious) > 0) throw new Error("GODMODE anomaly verifier found an automatic suspicious label.");
console.log(JSON.stringify({ system: "GODMODE", simulations: Number(row.simulations || 0), anomalies: Number(row.anomalies || 0), suspicious: Number(row.suspicious || 0), publication: "research only" }, null, 2));
