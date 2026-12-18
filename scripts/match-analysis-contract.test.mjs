import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const app = fs.readFileSync("public/src/app.js", "utf8");

test("Match Analysis can show an unverified football forecast without approving it", () => {
  assert.match(app, /async function loadExperimentalMatchForecast/);
  assert.match(app, /\/api\/shadow-lab/);
  assert.match(app, /UNVERIFIED · NO BET/);
  assert.match(app, /not a betting recommendation/);
  assert.match(app, /Experimental probability shown for information only/);
});
