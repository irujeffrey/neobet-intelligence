import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const worker = fs.readFileSync("src/index.js", "utf8");
const page = fs.readFileSync("public/src/app.js", "utf8");
const config = fs.readFileSync("wrangler.jsonc", "utf8");

test("public basketball fixture data requires explicit provider approval", () => {
  assert.match(worker, /BASKETBALL_PUBLIC_EXPERIMENT_LICENSE === "approved"/);
  assert.match(worker, /Basketball fixtures are hidden pending confirmation of public-display rights/);
  assert.match(config, /BASKETBALL_PUBLIC_EXPERIMENT_LICENSE": "disabled"/);
});

test("basketball page explains the license gate instead of implying a live feed", () => {
  assert.match(page, /PUBLIC FEED · LICENSE GATED/);
  assert.match(page, /Basketball fixtures are temporarily hidden pending provider public-display permission/);
});
