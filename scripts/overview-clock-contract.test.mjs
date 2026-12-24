import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const html = fs.readFileSync("public/index.html", "utf8");
const app = fs.readFileSync("public/src/app.js", "utf8");

test("Overview date, greeting, and clock are dynamic", () => {
  assert.match(html, /data-overview-date/);
  assert.match(html, /data-overview-greeting/);
  assert.match(html, /data-overview-clock/);
  assert.match(app, /new Intl\.DateTimeFormat\("en-NG", \{ weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: TIME_ZONE \}\)/);
  assert.match(app, /const TIME_ZONE = "Africa\/Lagos"/);
  assert.match(app, /window\.setInterval\(refreshOverviewClock, 1000\)/);
  assert.doesNotMatch(html, /FRIDAY, NOVEMBER 6, 2026/);
});
