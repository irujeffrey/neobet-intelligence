import fs from "node:fs";
import path from "node:path";
import { sql } from "./models/d1.mjs";

const platform = process.argv[2];
if (!["NEOBET", "KAIRO"].includes(platform)) throw new Error("Usage: node persist-model-lab-evaluations.mjs NEOBET|KAIRO");
const reportPath = path.join(process.env.RUNNER_TEMP || process.cwd(), `${platform.toLowerCase()}-model-lab-evaluation.json`);
const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
const skipped = report.skipped_competitions?.length || 0;
const eligible = report.eligible_competitions?.length || 0;
const generatedAt = report.generated_at;
const statements = Object.values(report.models).map(({ model, overall }) => `INSERT OR REPLACE INTO model_lab_evaluations (platform, model_id, model_name, version, sample_size, accuracy, brier, log_loss, ece, eligible_competitions, skipped_competitions, by_outcome_json, generated_at) VALUES (${sql(platform)}, ${sql(model.id)}, ${sql(model.name)}, ${sql(model.version)}, ${Number(overall.sample_size || 0)}, ${overall.accuracy === null ? "NULL" : Number(overall.accuracy)}, ${overall.brier === null ? "NULL" : Number(overall.brier)}, ${overall.log_loss === null ? "NULL" : Number(overall.log_loss)}, ${overall.ece === null ? "NULL" : Number(overall.ece)}, ${eligible}, ${skipped}, ${sql(JSON.stringify(overall.by_outcome || {}))}, ${sql(generatedAt)});`);
const output = path.join(process.env.RUNNER_TEMP || process.cwd(), `${platform.toLowerCase()}-model-lab-evaluations.sql`);
fs.writeFileSync(output, `${statements.join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
console.log(JSON.stringify({ platform, model_count: statements.length, eligible_competitions: eligible, skipped_competitions: skipped, output }));
