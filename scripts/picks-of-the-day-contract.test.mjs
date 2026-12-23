import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const schema = fs.readFileSync("migrations/0004_picks_of_the_day.sql", "utf8");
const worker = fs.readFileSync("src/index.js", "utf8");
const picker = fs.readFileSync("scripts/create-daily-pick.mjs", "utf8");
const workflow = fs.readFileSync(".github/workflows/picks-of-the-day.yml", "utf8");
const html = fs.readFileSync("public/index.html", "utf8");
const app = fs.readFileSync("public/src/app.js", "utf8");

test("daily pick schema stores one immutable record per Lagos date", () => {
  assert.match(schema, /pick_date TEXT PRIMARY KEY/);
  assert.match(schema, /status IN \('pick', 'no_pick'\)/);
  assert.match(picker, /Africa\/Lagos/);
  assert.match(picker, /INSERT OR IGNORE INTO daily_picks/);
  assert.match(picker, /already_snapshotted/);
  assert.match(picker, /fs\.writeFileSync\(output, "SELECT 1;\\n"/);
  assert.doesNotMatch(picker, /SELECT 1;\\\\n/);
});

test("daily pick requires a complete good-quality football 1X2 forecast", () => {
  assert.match(picker, /p\.market = '1X2'/);
  assert.match(picker, /p\.data_quality = 'good'/);
  assert.match(picker, /forecastRows\.length !== 3/);
  assert.match(picker, /MIN_PROBABILITY = 0\.62/);
  assert.match(picker, /MIN_MARGIN = 0\.10/);
  assert.match(picker, /NO BET · EXPERIMENTAL/);
});

test("public API calculates result only from a finished fixture with scores", () => {
  assert.match(worker, /url\.pathname === "\/api\/picks-of-the-day"/);
  assert.match(worker, /f\.status = 'finished'/);
  assert.match(worker, /THEN 'WON' ELSE 'LOST' END/);
  assert.match(worker, /'PENDING'/);
});

test("homepage and navigation expose a feature separate from Best Picks", () => {
  assert.match(html, /data-page="picks-of-the-day"/);
  assert.match(html, /id="pod-home-content"/);
  assert.match(app, /"picks-of-the-day": "Picks of the Day"/);
  assert.match(app, /loadPicksOfTheDayPage/);
  assert.match(app, /loadPicksOfTheDayHome/);
});

test("scheduled workflow runs after successful sync and verifies the saved snapshot", () => {
  assert.match(workflow, /cron:\s*["']?0 3 \* \* \*["']?/);
  assert.match(workflow, /workflow_run:/);
  assert.match(workflow, /Sync NeoBet sports data/);
  assert.match(workflow, /d1 migrations apply neobet-intelligence-db --remote/);
  assert.match(workflow, /generate-football-shadow-predictions\.mjs/);
  assert.match(workflow, /verify-daily-pick\.mjs/);
});
