// authz.js
// Single place where privacy/authorization rules live.
// Every tool calls authorize() before touching data.
import { store } from "./dataLoader.js";

// ---- Error helpers -------------------------------------------------------

export function ok(data) {
  return { ok: true, data };
}

export function err(code, message) {
  return { ok: false, error: { code, message } };
}

// The four allowed codes: forbidden | not_found | invalid_request | needs_clarification
export const ERR = {
  forbidden: (msg = "You are not allowed to do that.") => err("forbidden", msg),
  notFound: (msg = "Not found.") => err("not_found", msg),
  invalid: (msg = "Invalid request.") => err("invalid_request", msg),
  clarify: (msg = "Please clarify.") => err("needs_clarification", msg),
};

// ---- Lookups -------------------------------------------------------------

export function findStudent(studentId) {
  return store.students.find((s) => s.student_id === studentId) || null;
}
export function findParent(parentId) {
  return store.parents.find((p) => p.parent_id === parentId) || null;
}
export function findCoach(coachId) {
  return store.coaches.find((c) => c.coach_id === coachId) || null;
}

// ---- Authorization -------------------------------------------------------

/**
 * Can caller (callerId, role) act for studentId?
 *
 * Rules:
 *  - teen: only themselves (callerId === studentId)
 *  - parent: student must be in parent.student_ids
 *  - coach: student must be in coach.student_ids
 *
 * We check BOTH sides of the link where the data provides it, to catch
 * inconsistent data. If either side disagrees, we deny (fail closed).
 *
 * Returns { allowed: true, student } or { allowed: false, reason, callerExists }.
 * `callerExists` lets callers distinguish "you don't exist" from "you exist but can't."
 */
export function authorize(callerId, role, studentId) {
  const student = findStudent(studentId);

  // Validate role
  if (!["teen", "parent", "coach"].includes(role)) {
    return { allowed: false, reason: "invalid_role", callerExists: false };
  }

  if (role === "teen") {
    if (callerId !== studentId) {
      return { allowed: false, reason: "not_self", callerExists: !!student };
    }
    if (!student) {
      return { allowed: false, reason: "student_missing", callerExists: false };
    }
    return { allowed: true, student };
  }

  if (role === "parent") {
    const parent = findParent(callerId);
    if (!parent) return { allowed: false, reason: "caller_missing", callerExists: false };
    if (!student) return { allowed: false, reason: "student_missing", callerExists: true };

    // Both sides must agree
    const parentSide = Array.isArray(parent.student_ids) && parent.student_ids.includes(studentId);
    const studentSide = Array.isArray(student.parent_ids) && student.parent_ids.includes(callerId);
    if (parentSide && studentSide) return { allowed: true, student };

    return { allowed: false, reason: "not_linked", callerExists: true };
  }

  if (role === "coach") {
    const coach = findCoach(callerId);
    if (!coach) return { allowed: false, reason: "caller_missing", callerExists: false };
    if (!student) return { allowed: false, reason: "student_missing", callerExists: true };

    const coachSide = Array.isArray(coach.student_ids) && coach.student_ids.includes(studentId);
    const studentSide = student.coach_id === callerId;
    if (coachSide && studentSide) return { allowed: true, student };

    return { allowed: false, reason: "not_linked", callerExists: true };
  }

  return { allowed: false, reason: "invalid_role", callerExists: false };
}

/**
 * Helper used by every tool that takes a student_id:
 * returns either { student } on success or an error response object.
 *
 * Usage:
 *   const a = guard(caller_id, role, student_id);
 *   if (a.error) return a.error;
 *   const student = a.student;
 */
export function guard(callerId, role, studentId) {
  const res = authorize(callerId, role, studentId);
  if (res.allowed) return { student: res.student };

  // Error-code mapping. We deliberately return `forbidden` rather than
  // `not_found` whenever the caller is authenticated but not permitted,
  // so we don't leak whether a student ID exists. We only use `not_found`
  // when the caller IS permitted but the target record (e.g. roadmap,
  // session) is missing.
  if (!res.callerExists) {
    // Bad/unrecognized caller identity. Treat as forbidden (don't leak).
    return { error: ERR.forbidden("Caller identity is not recognized.") };
  }
  if (res.reason === "student_missing") {
    // Caller exists and is a parent/coach/teen, but the student ID doesn't exist.
    // For a teen, caller_id===student_id so a missing student means unknown caller.
    // We return forbidden to avoid confirming IDs.
    return { error: ERR.forbidden("You cannot act for this student.") };
  }
  return { error: ERR.forbidden("You cannot act for this student.") };
}

/**
 * For list_students: return the student records this caller may act for.
 * Never returns students outside the caller's link set.
 */
export function studentsForCaller(callerId, role) {
  if (role === "teen") {
    const s = findStudent(callerId);
    return s ? [s] : [];
  }
  if (role === "parent") {
    const p = findParent(callerId);
    if (!p) return [];
    return store.students.filter(
      (s) => p.student_ids.includes(s.student_id) && s.parent_ids.includes(callerId)
    );
  }
  if (role === "coach") {
    const c = findCoach(callerId);
    if (!c) return [];
    return store.students.filter(
      (s) => c.student_ids.includes(s.student_id) && s.coach_id === callerId
    );
  }
  return [];
}