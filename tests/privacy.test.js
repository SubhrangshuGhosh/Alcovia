// tests/privacy.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh, call } from "./helpers.js";

test("teen sees only themselves", () => {
  fresh();
  const r = call("list_students", "ST001", "teen", {});
  assert.equal(r.ok, true);
  assert.deepEqual(r.data.map((s) => s.student_id), ["ST001"]);
});

test("parent sees only their linked children", () => {
  fresh();
  const r = call("list_students", "P001", "parent", {});
  assert.equal(r.ok, true);
  assert.deepEqual(r.data.map((s) => s.student_id), ["ST001"]);
});

test("coach C01 sees exactly their assigned students", () => {
  fresh();
  const r = call("list_students", "C01", "coach", {});
  assert.equal(r.ok, true);
  assert.deepEqual(
    r.data.map((s) => s.student_id).sort(),
    ["ST001", "ST002", "ST005", "ST008", "ST012"]
  );
});

test("name filter cannot leak a student outside caller's set", () => {
  fresh();
  const r = call("list_students", "P001", "parent", { name: "Neil" });
  assert.equal(r.ok, true);
  assert.deepEqual(r.data, []);
});

test("parent cannot read an unlinked student's roadmap", () => {
  fresh();
  const r = call("get_roadmap", "P001", "parent", { student_id: "ST002" });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "forbidden");
});

test("coach cannot read a student assigned to another coach", () => {
  fresh();
  const r = call("get_roadmap", "C01", "coach", { student_id: "ST015" });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "forbidden");
});

test("teen cannot read another teen's roadmap", () => {
  fresh();
  const r = call("get_roadmap", "ST001", "teen", { student_id: "ST002" });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "forbidden");
});

test("unknown student ID is forbidden, not not_found", () => {
  fresh();
  const r = call("get_roadmap", "P001", "parent", { student_id: "ST999" });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "forbidden");
});

test("unknown caller identity is forbidden", () => {
  fresh();
  const r = call("get_roadmap", "P999", "parent", { student_id: "ST001" });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "forbidden");
});

test("invalid role is forbidden", () => {
  fresh();
  const r = call("get_roadmap", "ST001", "admin", { student_id: "ST001" });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "forbidden");
});

test("parent cannot reschedule an unlinked student's session", () => {
  fresh();
  const r = call("reschedule_session", "P002", "parent", {
    session_id: "S001",
    new_datetime: "2026-12-23T18:00:00+05:30",
  });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "forbidden");
});

test("parent cannot escalate for an unlinked student", () => {
  fresh();
  const r = call("escalate_to_coach", "P001", "parent", {
    student_id: "ST002", reason: "attendance", summary: "x",
  });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "forbidden");
});

test("parent cannot log feedback for an unlinked student", () => {
  fresh();
  const r = call("log_feedback", "P001", "parent", {
    student_id: "ST002", text: "x",
  });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "forbidden");
});