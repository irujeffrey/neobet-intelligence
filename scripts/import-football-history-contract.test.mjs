import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const source = fs.readFileSync(new URL("./import-football-history.mjs", import.meta.url), "utf8");

test("incremental history imports accept the two seasons they actually download", () => {
  assert.match(source, /const firstImportYear = IMPORT_MODE === "full" \? FIRST_YEAR : currentYear - 1;/);
  assert.match(source, /const lastImportYear = IMPORT_MODE === "full" \? LAST_YEAR : currentYear;/);
  assert.match(source, /const minimumSeasons = IMPORT_MODE === "full" \? 3 : 2;/);
});

test("incremental history imports use a mode-appropriate safety floor", () => {
  assert.match(source, /const minimumRows = IMPORT_MODE === "full" \? 5000 : 3000;/);
  assert.match(source, /importedCompetitions\.length < 6/);
});

test("history import keeps dynamic competition discovery", () => {
  assert.match(source, /const COMPETITIONS = await discoverCompetitions\(\);/);
  assert.doesNotMatch(source, /const COMPETITIONS = \[/);
});
