// tests/actions.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fresh, call } from "./helpers.js";
import { clearActionsLog } from "../actionsLog.js";

const LOG = path.resolve("actions_log.jsonl");

function readLog() {
  if (!fs.existsSync(LOG)) return [];
  const raw = fs.readFileSync(LOG, "utf8").trim();
  if (!raw) return [];
  return raw.split("\n").map((l) => JSON.parse(l));
}

test("reschedule, escalate and feedback each append a log line", () => {
  fresh();
  clearActionsLog();

  const r1 = call("reschedule_session", "ST001", "teen", {
    session_id: "S001", new_datetime: "2026-12-23T18:00:00+05:30",
  });
  assert.equal(r1.ok, true);
  const r2 = call("escalate_to_coach", "P001", "parent", {
    student_id: "ST001", reason: "attendance", summary: "Missed two sessions.",
  });
  assert.equal(r2.ok, true);
  const r3 = call("log_feedback", "ST001", "teen", {
    student_id: "ST001", text: "Helpful sessions.",
  });
  assert.equal(r3.ok, true);

  const lines = readLog();
  assert.equal(lines.length, 3);
  assert.equal(lines[0].tool, "reschedule_session");
  assert.equal(lines[1].tool, "escalate_to_coach");
  assert.equal(lines[2].tool, "log_feedback");
  for (const l of lines) {
    assert.ok(l.ts, "log line has a timestamp");
    assert.ok(l.caller_id);
    assert.equal(l.result, "ok");
  }
});

test("refused actions do not append to the log", () => {
  fresh();
  clearActionsLog();

  // Unauthorized reschedule
  const r1 = call("reschedule_session", "P002", "parent", {
    session_id: "S001", new_datetime: "2026-12-23T18:00:00+05:30",
  });
  assert.equal(r1.ok, false);

  // Invalid reschedule (past)
  const r2 = call("reschedule_session", "ST001", "teen", {
    session_id: "S001", new_datetime: "2026-12-01T18:00:00+05:30",
  });
  assert.equal(r2.ok, false);

  const lines = readLog();
  assert.equal(lines.length, 0, "failed actions must not be logged");
});

test("log line timestamps use meta.now, not the system clock", () => {
  fresh();
  clearActionsLog();

  call("log_feedback", "ST001", "teen", {
    student_id: "ST001", text: "timestamp check",
  });

  const lines = readLog();
  assert.equal(lines.length, 1);
  // meta.now is 2026-12-21T10:00:00+05:30 == 2026-12-21T04:30:00.000Z
  assert.equal(lines[0].ts, "2026-12-21T04:30:00.000Z");
});

test("escalate_to_coach records the student's coach_id in meta", () => {
  fresh();
  clearActionsLog();

  const r = call("escalate_to_coach", "P001", "parent", {
    student_id: "ST001", reason: "wellbeing", summary: "Needs a check-in.",
  });
  assert.equal(r.ok, true);
  assert.equal(r.data.coach_id, "C01");

  const lines = readLog();
  assert.equal(lines.length, 1);
  assert.equal(lines[0].meta.coach_id, "C01");
});