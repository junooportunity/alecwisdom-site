import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readBoundedJson } from "../src/common.js";
import { classifySimpleFinAccount, validateAppsScriptRedirect } from "../src/personal.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PERSONAL_UI = path.resolve(__dirname, "../public/personal-ui.js");

function streamReq(str, headersObj = {}) {
  const bytes = new TextEncoder().encode(str);
  const stream = new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += 32) {
        controller.enqueue(bytes.slice(i, i + 32));
      }
      controller.close();
    },
  });
  return { body: stream, headers: new Headers(headersObj) };
}

test("Defensive: validateAppsScriptRedirect allows only HTTPS Apps Script hosts", () => {
  const base = "https://script.google.com/macros/s/demo/exec";
  assert.equal(
    validateAppsScriptRedirect("https://script.googleusercontent.com/macros/echo?k=1", base),
    "https://script.googleusercontent.com/macros/echo?k=1",
  );
  assert.equal(validateAppsScriptRedirect("http://script.googleusercontent.com/macros/echo", base), null);
  assert.equal(validateAppsScriptRedirect("https://evil.test/steal", base), null);
  assert.equal(validateAppsScriptRedirect("http://169.254.169.254/latest/meta-data/", base), null);
  assert.equal(validateAppsScriptRedirect("https://user:pass@script.google.com/macros/s/x", base), null);
  assert.equal(validateAppsScriptRedirect("javascript:alert(1)", base), null);
});

test("Defensive: readBoundedJson enforces actual stream byte limits regardless of Content-Length", async () => {
  const ok = await readBoundedJson(streamReq(JSON.stringify({ ok: true }), { "Content-Length": "11" }), 128);
  assert.deepEqual(ok, { ok: true });

  await assert.rejects(
    () => readBoundedJson(streamReq(JSON.stringify({ x: "a".repeat(250) }), { "Content-Length": "10" }), 128),
    (e) => e.status === 413,
  );
  await assert.rejects(
    () => readBoundedJson(streamReq(JSON.stringify({ x: "b".repeat(250) }), {}), 128),
    (e) => e.status === 413,
  );
  await assert.rejects(
    () => readBoundedJson(streamReq("{invalid"), 128),
    (e) => e.status === 400,
  );
});

test("Defensive: personal-ui.js has zero inline style attributes, zero localStorage secrets, and no live loopback bridge fetch", () => {
  const src = fs.readFileSync(PERSONAL_UI, "utf8");
  assert.ok(!/\sstyle\s*=\s*["']/i.test(src), "personal-ui.js must not contain inline style= attributes (violates style-src 'self')");
  assert.ok(!/localStorage\s*\./i.test(src), "personal-ui.js must not persist secrets in localStorage");
  assert.ok(!/fetch\s*\(\s*["'`]http:\/\/127\.0\.0\.1:8765/i.test(src), "personal-ui.js must not expose local loopback bridge fetch in production");
});

test("SimpleFIN: cash accounts prefer available-balance while debt accounts use ledger balance", () => {
  const checking = classifySimpleFinAccount({
    name: "TOTAL CHECKING (5305)",
    org: { name: "Chase" },
    balance: "497.54",
    "available-balance": "2612.84",
  });
  assert.equal(checking.kind, "cash");
  assert.equal(checking.balance, 2612.84);

  const card = classifySimpleFinAccount({
    name: "Chase Sapphire Reserve (3003)",
    org: { name: "Chase" },
    balance: "-11673.62",
    "available-balance": "18326.38",
  });
  assert.equal(card.kind, "debt");
  assert.equal(card.balance, 11673.62);
});
