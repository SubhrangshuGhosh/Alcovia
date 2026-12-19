// tests/sessions.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { fresh, call } from "./helpers.js";
import { now } from "../dataLoader.js";

test("upcoming only returns scheduled sessions after meta.now", () => {
  fresh();
  const r = call("list_sessions", "ST001", "teen", {
    student_id: "ST001", status: "upcoming",
  });
  assert.equal(r.ok, true);
  const nowDate = now();
  for (const s of r.data) {
    assert.equal(s.status, "scheduled");
    assert.ok(new Date(s.start) > nowDate, `session ${s.session_id} not in future`);
  }
});

test("past includes completed and cancelled sessions", () => {
  fresh();
  const r = call("list_sessions", "ST001", "teen", {
    student_id: "ST001", status: "past",
  });
  assert.equal(r.ok, true);
  assert.ok(r.data.length > 0);
  for (const s of r.data) {
    const isCompletedOrCancelled = s.status === "completed" || s.status === "cancelled";
    const startedAlready = new Date(s.start) <= now();
    assert.ok(isCompletedOrCancelled || startedAlready);
  }
});

test("invalid status is invalid_request", () => {
  fresh();
  const r = call("list_sessions", "ST001", "teen", {
    student_id: "ST001", status: "future",
  });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "invalid_request");
});

test("reschedule persists and is visible to a later list_sessions", () => {
  fresh();
  const newTime = "2026-12-23T18:00:00+05:30";
  const r1 = call("reschedule_session", "ST001", "teen", {
    session_id: "S001", new_datetime: newTime,
  });
  assert.equal(r1.ok, true);

  const r2 = call("list_sessions", "ST001", "teen", { student_id: "ST001" });
  const s001 = r2.data.find((s) => s.session_id === "S001");
  assert.equal(s001.start, newTime);
});

test("reschedule to the past is invalid_request", () => {
  fresh();
  const r = call("reschedule_session", "ST001", "teen", {
    session_id: "S001", new_datetime: "2026-12-01T18:00:00+05:30",
  });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "invalid_request");
});

test("reschedule of a completed session is invalid_request", () => {
  fresh();
  const r = call("reschedule_session", "ST001", "teen", {
    session_id: "S015", new_datetime: "2026-12-30T18:00:00+05:30",
  });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "invalid_request");
});

test("reschedule to a colliding time needs_clarification", () => {
  fresh();
  // Move S001 onto S016's time (both ST001, both scheduled).
  const r = call("reschedule_session", "ST001", "teen", {
    session_id: "S001", new_datetime: "2027-01-05T17:30:00+05:30",
  });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "needs_clarification");
});

test("reschedule with malformed datetime is invalid_request", () => {
  fresh();
  const r = call("reschedule_session", "ST001", "teen", {
    session_id: "S001", new_datetime: "not-a-date",
  });
  assert.equal(r.ok, false);
  assert.equal(r.error.code, "invalid_request");
});