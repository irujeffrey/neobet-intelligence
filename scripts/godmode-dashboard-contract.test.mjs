import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("GODMODE dashboard status is read-only and visibly preserves safeguards", () => {
  const worker = fs.readFileSync("src/index.js", "utf8");
  const app = fs.readFileSync("public/src/app.js", "utf8");
  const index = fs.readFileSync("public/index.html", "utf8");
  assert.match(worker, /url\.pathname === "\/api\/godmode\/status"/);
  assert.match(worker, /automatic_approval: false/);
  assert.match(worker, /publication: "blocked"/);
  assert.match(app, /fetch\("\/api\/godmode\/status"/);
  assert.match(app, /godmodePanel = document\.createElement\("section"\)/);
  assert.match(app, /NO BET/);
  assert.match(app, /automatic approval are blocked/);
  assert.match(index, /data-page="godmode"/);
  assert.match(app, /fetch\("\/api\/godmode\/forecasts\?sport=football&limit=200"/);
  assert.match(app, /Leading estimate/);
  assert.match(app, /GODMODE Picks of the Day/);
  assert.match(app, /ranked\.slice\(0, 3\)/);
  assert.match(app, /Africa\/Lagos/);
  assert.match(app, /Scheduled time unavailable/);
});
