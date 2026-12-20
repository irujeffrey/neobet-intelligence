import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const worker = fs.readFileSync("src/index.js", "utf8");

test("API and static asset responses receive baseline browser security headers", () => {
  for (const header of [
    "x-content-type-options",
    "x-frame-options",
    "referrer-policy",
    "permissions-policy",
    "content-security-policy",
    "cross-origin-opener-policy",
    "cross-origin-resource-policy",
  ]) assert.match(worker, new RegExp(header));
  assert.match(worker, /\.\.\.SECURITY_HEADERS/);
  assert.match(worker, /withSecurityHeaders\(await env\.ASSETS\.fetch\(request\)\)/);
});

test("public provider status does not expose request quotas or raw provider error codes", () => {
  const start = worker.indexOf('if (url.pathname === "/api/data-status")');
  const end = worker.indexOf('return json({ error: "Not found" }, 404)', start);
  const route = worker.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.doesNotMatch(route, /request_count|error_code/);
  assert.match(route, /records_received/);
});
