import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync("src/index.js", "utf8");
const start = source.indexOf("const dailyFixtures = await env.DB.prepare");
const end = source.indexOf("const rows = result.results || []", start);
const dailyQuery = source.slice(start, end);

test("football Model Lab retains today’s fixtures after kickoff", () => {
  assert.match(dailyQuery, /f\.status IN \('scheduled', 'live', 'finished'\)/);
  assert.match(dailyQuery, /f\.scheduled_at >= \? AND f\.scheduled_at < \?/);
  assert.doesNotMatch(dailyQuery, /f\.scheduled_at > \?/);
  assert.match(source, /\["scheduled", "live", "finished"\]\.includes\(match\.status\)/);
});
