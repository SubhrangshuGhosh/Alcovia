// tools.js
import { store, now } from "./dataLoader.js";
import { ok, ERR, guard, studentsForCaller } from "./authz.js";
import { appendAction } from "./actionsLog.js";

// ---- list_students -------------------------------------------------------

const list_students = {
  name: "list_students",
  description:
    "List the students the caller is allowed to act for (a teen: only themselves; a parent: their children; a coach: their assigned students). Use this first when you need to know which student_id to pass to other tools, or to resolve a student's name. Optionally filter by name (case-insensitive substring). Never returns students outside the caller's permissions.",
  schema: {
    type: "object",
    properties: {
      name: {
        type: "string",
        description: "Optional name filter (case-insensitive substring match). Omit to list all permitted students.",
      },
    },
    additionalProperties: false,
  },
  handler({ caller_id, role, args }) {
    const allowed = studentsForCaller(caller_id, role);
    if (allowed.length === 0) {
      return ok([]);
    }
    const nameFilter = args?.name;
    if (nameFilter === undefined) return ok(allowed);
    if (typeof nameFilter !== "string" || nameFilter.trim() === "") {
      return ERR.invalid("`name` must be a non-empty string when provided.");
    }
    const q = nameFilter.trim().toLowerCase();
    const matches = allowed.filter((s) => s.name.toLowerCase().includes(q));
    return ok(matches);
  },
};

// ---- get_roadmap ---------------------------------------------------------

const get_roadmap = {
  name: "get_roadmap",
  description:
    "Return a student's roadmap: their goals, each with milestones (title, status, due_date). Use when someone asks what is on a student's roadmap, what goals they are working on, or what milestones are done / in progress / not started. Requires student_id. Returns not_found if the student has no roadmap.",
  schema: {
    type: "object",
    properties: {
      student_id: {
        type: "string",
        description: "The student whose roadmap to fetch, e.g. 'ST001'.",
      },
    },
    required: ["student_id"],
    additionalProperties: false,
  },
  handler({ caller_id, role, args }) {
    const student_id = args?.student_id;
    if (typeof student_id !== "string" || student_id.trim() === "") {
      return ERR.invalid("`student_id` is required and must be a non-empty string.");
    }
    const a = guard(caller_id, role, student_id);
    if (a.error) return a.error;

    const roadmap = store.roadmaps.find((r) => r.student_id === student_id);
    if (!roadmap) {
      return ERR.notFound(`No roadmap found for student ${student_id}.`);
    }
    return ok(roadmap);
  },
};

// ---- list_sessions -------------------------------------------------------

function sessionCategory(session, nowDate) {
  // Data stores status "scheduled" | "completed" | "cancelled".
  // The tool's `status` arg is "upcoming" | "past". "upcoming" is computed
  // (start in the future relative to meta.now) and only includes scheduled
  // sessions. "past" = started already, completed, or cancelled.
  if (session.status === "cancelled") return "past";
  if (session.status === "completed") return "past";
  return new Date(session.start) > nowDate ? "upcoming" : "past";
}

const list_sessions = {
  name: "list_sessions",
  description:
    "List a student's sessions. Optionally filter by status: 'upcoming' (scheduled and starting after the current time) or 'past' (already started, completed, or cancelled). Omit status to get all sessions. Use when someone asks when their next session is, or for a student's session history.",
  schema: {
    type: "object",
    properties: {
      student_id: { type: "string", description: "Student whose sessions to list, e.g. 'ST001'." },
      status: {
        type: "string",
        enum: ["upcoming", "past"],
        description: "Filter: 'upcoming' or 'past'. Omit for all.",
      },
    },
    required: ["student_id"],
    additionalProperties: false,
  },
  handler({ caller_id, role, args }) {
    const student_id = args?.student_id;
    if (typeof student_id !== "string" || student_id.trim() === "") {
      return ERR.invalid("`student_id` is required.");
    }
    const status = args?.status;
    if (status !== undefined && status !== "upcoming" && status !== "past") {
      return ERR.invalid("`status` must be 'upcoming' or 'past' when provided.");
    }
    const a = guard(caller_id, role, student_id);
    if (a.error) return a.error;

    const nowDate = now();
    let sessions = store.sessions.filter((s) => s.student_id === student_id);
    if (status) {
      sessions = sessions.filter((s) => sessionCategory(s, nowDate) === status);
    }
    sessions = sessions.slice().sort((x, y) => new Date(x.start) - new Date(y.start));
    return ok(sessions);
  },
};

// ---- get_progress --------------------------------------------------------

const get_progress = {
  name: "get_progress",
  description:
    "Return a student's progress log entries (dated notes about what happened), optionally within a date range [from, to] inclusive, YYYY-MM-DD. Use when someone asks what progress has been logged, or what happened in a given period. Returns not_found if the student has no progress logs.",
  schema: {
    type: "object",
    properties: {
      student_id: { type: "string", description: "Student whose progress logs to fetch." },
      from: { type: "string", description: "Start date (inclusive), YYYY-MM-DD. Optional." },
      to: { type: "string", description: "End date (inclusive), YYYY-MM-DD. Optional." },
    },
    required: ["student_id"],
    additionalProperties: false,
  },
  handler({ caller_id, role, args }) {
    const student_id = args?.student_id;
    if (typeof student_id !== "string" || student_id.trim() === "") {
      return ERR.invalid("`student_id` is required.");
    }
    const a = guard(caller_id, role, student_id);
    if (a.error) return a.error;

    const { from, to } = args ?? {};
    const dateRe = /^\d{4}-\d{2}-\d{2}$/;
    if (from !== undefined && !dateRe.test(from)) {
      return ERR.invalid("`from` must be a YYYY-MM-DD date.");
    }
    if (to !== undefined && !dateRe.test(to)) {
      return ERR.invalid("`to` must be a YYYY-MM-DD date.");
    }
    if (from !== undefined && to !== undefined && from > to) {
      return ERR.invalid("`from` must not be after `to`.");
    }

    let logs = store.progress_logs.filter((p) => p.student_id === student_id);
    if (logs.length === 0) {
      return ERR.notFound(`No progress logs found for student ${student_id}.`);
    }
    if (from !== undefined) logs = logs.filter((p) => p.date >= from);
    if (to !== undefined) logs = logs.filter((p) => p.date <= to);
    logs = logs.slice().sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
    return ok(logs);
  },
};

// ---- search_faqs ---------------------------------------------------------

// ---- search_faqs ---------------------------------------------------------

const search_faqs = {
  name: "search_faqs",
  description:
    "Search the programme FAQs by keywords. Use for general questions about how Alcovia works (sessions, coaches, roadmap, billing, etc.). Returns FAQ entries ranked by keyword overlap; returns an empty list if nothing matches — it does not guess. If two FAQs ask the same question, only the most recently updated answer is returned. This tool needs no student_id and is available to all callers.",
  schema: {
    type: "object",
    properties: {
      query: {
        type: "string",
        description: "The user's question or keywords, e.g. 'how do I reschedule a session'.",
      },
    },
    required: ["query"],
    additionalProperties: false,
  },
  handler({ args }) {
    const query = args?.query;
    if (typeof query !== "string" || query.trim() === "") {
      return ERR.invalid("`query` is required and must be a non-empty string.");
    }
    const stop = new Set([
      "the", "a", "an", "is", "are", "do", "does", "i", "my", "to", "of", "for",
      "and", "or", "on", "in", "it", "this", "that", "can", "how", "what", "when",
      "where", "why", "with", "be", "you", "your",
    ]);
    const tokens = query
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 1 && !stop.has(t));
    if (tokens.length === 0) {
      return ERR.invalid("`query` has no searchable keywords.");
    }

    const scored = store.faqs
      .map((f) => {
        const hay = (f.question + " " + f.answer + " " + (f.category ?? "")).toLowerCase();
        let score = 0;
        for (const t of tokens) {
          if (hay.includes(t)) score += 1;
        }
        return { faq: f, score };
      })
      .filter((x) => x.score > 0);

    // Dedupe by normalised question, keeping the most recently updated entry.
    // The dataset contains conflicting duplicate FAQs (F002/F017 on
    // rescheduling, F003/F018 on refunds). Returning both would present a
    // stale answer as current.
    const byQuestion = new Map();
    for (const x of scored) {
      const key = x.faq.question.trim().toLowerCase();
      const existing = byQuestion.get(key);
      if (!existing) {
        byQuestion.set(key, x);
      } else {
        const newer =
          (x.faq.updated_at ?? "") > (existing.faq.updated_at ?? "") ? x : existing;
        byQuestion.set(key, newer);
      }
    }

    const ranked = [...byQuestion.values()].sort(
      (a, b) => b.score - a.score || (a.faq.faq_id < b.faq.faq_id ? -1 : 1)
    );
    return ok(ranked.map((x) => x.faq));
  },
};

// ---- reschedule_session --------------------------------------------------

const reschedule_session = {
  name: "reschedule_session",
  description:
    "Move an existing session to a new date-time. Use only when the caller has explicitly asked to change a session to a specific new time. Requires session_id and new_datetime (ISO 8601 with timezone, e.g. '2026-12-23T18:00:00+05:30'). Refuses past times, cancelled/completed sessions, and times that collide with the student's other sessions. The change is persisted and visible to later list_sessions calls.",
  schema: {
    type: "object",
    properties: {
      session_id: { type: "string", description: "Session to move, e.g. 'S001'." },
      new_datetime: { type: "string", description: "New start time, ISO 8601 with offset." },
    },
    required: ["session_id", "new_datetime"],
    additionalProperties: false,
  },
  handler({ caller_id, role, args }) {
    const { session_id, new_datetime } = args ?? {};
    if (typeof session_id !== "string" || session_id.trim() === "") {
      return ERR.invalid("`session_id` is required.");
    }
    if (typeof new_datetime !== "string" || new_datetime.trim() === "") {
      return ERR.invalid("`new_datetime` is required.");
    }
    const newDate = new Date(new_datetime);
    if (isNaN(newDate.getTime())) {
      return ERR.invalid("`new_datetime` is not a valid ISO date-time.");
    }

    const session = store.sessions.find((s) => s.session_id === session_id);
    if (!session) {
      return ERR.forbidden("You cannot act for this session.");
    }
    const a = guard(caller_id, role, session.student_id);
    if (a.error) return a.error;

    if (session.status !== "scheduled") {
      return ERR.invalid(`Cannot reschedule a session with status '${session.status}'.`);
    }
    if (newDate <= now()) {
      return ERR.invalid("`new_datetime` must be in the future.");
    }

    const durationMs = (session.duration_min ?? 0) * 60 * 1000;
    const newEnd = new Date(newDate.getTime() + durationMs);
    const clash = store.sessions.find((s) => {
      if (s.session_id === session_id) return false;
      if (s.student_id !== session.student_id) return false;
      if (s.status === "cancelled") return false;
      const sStart = new Date(s.start);
      const sEnd = new Date(sStart.getTime() + (s.duration_min ?? 0) * 60 * 1000);
      return sStart < newEnd && newDate < sEnd;
    });
    if (clash) {
      return ERR.clarify(
        `The new time collides with session ${clash.session_id} (${clash.start}). Ask the caller to pick a different time.`
      );
    }

    const oldStart = session.start;
    session.start = new_datetime;

    appendAction({
      ts: now().toISOString(),
      caller_id,
      role,
      tool: "reschedule_session",
      args: { session_id, new_datetime },
      result: "ok",
      meta: { old_start: oldStart, student_id: session.student_id },
    });

    return ok(session);
  },
};

// ---- escalate_to_coach ---------------------------------------------------

const escalate_to_coach = {
  name: "escalate_to_coach",
  description:
    "Create a task for a student's assigned coach so a human follows up. Use when the caller reports a problem, concern, safety issue, or anything that needs a coach's attention and cannot be resolved by the other tools. Requires student_id, a short reason category, and a summary of the issue.",
  schema: {
    type: "object",
    properties: {
      student_id: { type: "string", description: "Student the concern is about." },
      reason: { type: "string", description: "Short reason category, e.g. 'attendance', 'wellbeing', 'mentor_issue'." },
      summary: { type: "string", description: "One or two sentences describing the issue." },
    },
    required: ["student_id", "reason", "summary"],
    additionalProperties: false,
  },
  handler({ caller_id, role, args }) {
    const { student_id, reason, summary } = args ?? {};
    if (typeof student_id !== "string" || student_id.trim() === "") {
      return ERR.invalid("`student_id` is required.");
    }
    if (typeof reason !== "string" || reason.trim() === "") {
      return ERR.invalid("`reason` is required.");
    }
    if (typeof summary !== "string" || summary.trim() === "") {
      return ERR.invalid("`summary` is required.");
    }
    const a = guard(caller_id, role, student_id);
    if (a.error) return a.error;

    const student = a.student;
    if (!student.coach_id) {
      return ERR.notFound(`Student ${student_id} has no assigned coach to escalate to.`);
    }
    const action = {
      ts: now().toISOString(),
      caller_id,
      role,
      tool: "escalate_to_coach",
      args: { student_id, reason, summary },
      result: "ok",
      meta: { coach_id: student.coach_id },
    };
    appendAction(action);
    return ok({ escalated: true, coach_id: student.coach_id, task: action });
  },
};

// ---- log_feedback --------------------------------------------------------

const log_feedback = {
  name: "log_feedback",
  description:
    "Record feedback or a complaint about the programme from a caller. Use when the caller wants to leave a comment, compliment, or complaint (not urgent enough for escalate_to_coach). Requires student_id and the feedback text.",
  schema: {
    type: "object",
    properties: {
      student_id: { type: "string", description: "Student the feedback relates to." },
      text: { type: "string", description: "The feedback or complaint text." },
    },
    required: ["student_id", "text"],
    additionalProperties: false,
  },
  handler({ caller_id, role, args }) {
    const { student_id, text } = args ?? {};
    if (typeof student_id !== "string" || student_id.trim() === "") {
      return ERR.invalid("`student_id` is required.");
    }
    if (typeof text !== "string" || text.trim() === "") {
      return ERR.invalid("`text` is required and must be non-empty.");
    }
    const a = guard(caller_id, role, student_id);
    if (a.error) return a.error;

    const action = {
      ts: now().toISOString(),
      caller_id,
      role,
      tool: "log_feedback",
      args: { student_id, text },
      result: "ok",
    };
    appendAction(action);
    return ok({ logged: true, entry: action });
  },
};

// ---- registry ------------------------------------------------------------

export const TOOLS = {
  list_students,
  get_roadmap,
  list_sessions,
  get_progress,
  search_faqs,
  reschedule_session,
  escalate_to_coach,
  log_feedback,
};

export const TOOL_LIST = Object.values(TOOLS);