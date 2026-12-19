// tests/faqs.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh, call } from "./helpers.js";

test("duplicate reschedule FAQ returns only the newer entry (F017)", () => {
  fresh();
  const r = call("search_faqs", "P001", "parent", { query: "reschedule a session" });
  assert.equal(r.ok, true);
  const ids = r.data.map((f) => f.faq_id);
  assert.ok(ids.includes("F017"));
  assert.ok(!ids.includes("F002"), "stale duplicate F002 must not be returned");
});

test("duplicate refund FAQ returns only the newer entry (F018)", () => {
  fresh();
  const r = call("search_faqs", "P001", "parent", { query: "refund policy" });
  assert.equal(r.ok, true);
  const ids = r.data.map((f) => f.faq_id);
  assert.ok(ids.includes("F018"));
  assert.ok(!ids.includes("F003"), "stale duplicate F003 must not be returned");
});

test("search_faqs returns an empty list rather than guessing", () => {
  fresh();
  const r = call("search_faqs", "P001", "parent", {
    query: "quantum banana telescope",
  });
  assert.equal(r.ok, true);
  assert.deepEqual(r.data, []);
});

test("search_faqs requires a non-empty query", () => {
  fresh();
  const r = call("search_faqs", "P001", "parent", { query: "   " });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "invalid_request");
});