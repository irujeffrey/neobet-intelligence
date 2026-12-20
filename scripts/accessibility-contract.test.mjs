import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const css = fs.readFileSync("public/src/styles.css", "utf8");
const html = fs.readFileSync("public/index.html", "utf8");
const app = fs.readFileSync("public/src/app.js", "utf8");

test("website supports keyboard focus and reduced-motion preferences", () => {
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /transition-duration:\s*0\.01ms/);
});

test("primary navigation and live forecast updates have accessible labels", () => {
  assert.match(html, /aria-label="Main navigation"/);
  assert.match(html, /aria-label="Toggle navigation"/);
  assert.match(html, /role="tablist"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(app, /setAttribute\("aria-selected"/);
});
