import fs from "node:fs";
import { queryD1 } from "./models/d1.mjs";

const registries = await queryD1("SELECT 'NEOBET' AS platform, COUNT(*) AS models FROM neobet_model_registry UNION ALL SELECT 'KAIRO' AS platform, COUNT(*) AS models FROM kairo_model_registry");
const rows = await queryD1("SELECT platform, status, decision, calibrated, COUNT(*) AS rows FROM predictions WHERE platform IN ('NEOBET', 'KAIRO') GROUP BY platform, status, decision, calibrated ORDER BY platform");
const invalid = rows.filter((row) => row.status !== "draft" || row.decision !== "no_bet" || Number(row.calibrated) !== 0);
if (invalid.length) throw new Error(`Unsafe independent model-lab rows detected: ${JSON.stringify(invalid)}`);
const invalidRegistry = registries.filter((row) => Number(row.models) !== 11);
if (invalidRegistry.length) throw new Error(`Expected 11 registered models per platform: ${JSON.stringify(registries)}`);
const missingRows = ["NEOBET", "KAIRO"].filter((platform) => !rows.some((row) => row.platform === platform && Number(row.rows) > 0));
if (missingRows.length) throw new Error(`No persisted model-lab rows found for: ${missingRows.join(", ")}`);
const report = { registries, rows, persisted_platforms: ["NEOBET", "KAIRO"], safeguards: "Every model-lab row is draft, no_bet, calibrated=0; registries remain platform-separated." };
console.log(JSON.stringify(report, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `# Independent football model-lab verification\n\n- NeoBet registry: ${registries.find((row) => row.platform === "NEOBET")?.models || 0}/11\n- KAIRO registry: ${registries.find((row) => row.platform === "KAIRO")?.models || 0}/11\n- Persisted rows: ${rows.map((row) => `${row.platform}=${row.rows}`).join(", ")}\n- Failures: none; all persisted rows passed the safeguard query.\n- Safeguard: every discovered row is draft, NO BET, and uncalibrated.\n`);
