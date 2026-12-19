// tests/missing-data.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh, call } from "./helpers.js";

// ST015 exists as a student (linked to P015 and C03) but has no roadmap
// and no progress logs. An authorized caller must get not_found — never
// an empty object presented as real data.

test("authorized parent gets not_found for ST015 roadmap", () => {
  fresh();
  const r = call("get_roadmap", "P015", "parent", { student_id: "ST015" });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "not_found");
});

test("authorized coach gets not_found for ST015 progress", () => {
  fresh();
  const r = call("get_progress", "C03", "coach", { student_id: "ST015" });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "not_found");
});

test("ST015 teen gets not_found for own roadmap", () => {
  fresh();
  const r = call("get_roadmap", "ST015", "teen", { student_id: "ST015" });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "not_found");
});

test("roadmap exists for ST001 (control case)", () => {
  fresh();
  const r = call("get_roadmap", "ST001", "teen", { student_id: "ST001" });
  assert.equal(r.ok, true);
  assert.ok(Array.isArray(r.data.goals));
  assert.ok(r.data.goals.length >= 1);
});