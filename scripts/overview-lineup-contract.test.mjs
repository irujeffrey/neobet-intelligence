import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const html = fs.readFileSync("public/index.html", "utf8");
const app = fs.readFileSync("public/src/app.js", "utf8");

test("Overview has a live experimental lineup target", () => {
  assert.match(html, /id="overview-lineup"/);
  assert.match(app, /async function loadOverviewLineup\(\)/);
  assert.match(app, /fetch\(`\/api\/shadow-lab\?\$\{params\}`/);
  assert.match(app, /UNVERIFIED · NO BET/);
  assert.match(app, /loadOverviewLineup\(\);/);
});
