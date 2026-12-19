# Alcovia Tools Service

HTTP service exposing eight tools for the Alcovia AI assistant:
`list_students`, `get_roadmap`, `list_sessions`, `get_progress`, `search_faqs`,
`reschedule_session`, `escalate_to_coach`, `log_feedback`.

## Run

Requires Node.js 18+.

```
npm install
npm start
```

Listens on `http://localhost:3000` (override with `PORT`). All JSON in `data/`
is loaded into memory at startup. `meta.now` is used as the current time
everywhere; the system clock is never used.

```
GET  /tools            -> tool catalog (name, description, JSON schema)
POST /tools/<name>     -> call a tool with { caller_id, role, args }
POST /reset            -> restore original dataset and clear the action log
GET  /                 -> small manual test UI (not part of the spec)
```

Tests: `npm test` (Node's built-in test runner, 33 tests).

Example:

```
curl -X POST http://localhost:3000/tools/get_roadmap \
  -H "Content-Type: application/json" \
  -d '{"caller_id":"ST001","role":"teen","args":{"student_id":"ST001"}}'
```

## What I found in the data

- **`roadmaps.json` is one object per student** with `goals[] -> milestones[]`,
  matching the `get_roadmap` sample response. `progress_logs.json` is a flat
  list of dated `log_id/student_id/date/text/logged_by` entries.
- **ST015 has no roadmap and no progress logs**, though it exists as a student
  (linked to parent P015 and coach C03). An authorized caller gets `not_found`.
- **Two pairs of duplicate FAQs with conflicting answers**: F002/F017
  (rescheduling: 24h/2-per-month vs 12h/3-per-month) and F003/F018 (refunds:
  30-day full vs 14-day pro-rata). The later `updated_at` wins.
- **Session `status` is `scheduled | completed | cancelled`**, while the tool
  argument is `upcoming | past`. `upcoming` is computed against `meta.now`.
- **Auth links are stored on both sides** (`student.parent_ids` vs
  `parent.student_ids`, `student.coach_id` vs `coach.student_ids`). The code
  checks both and fails closed if they disagree.

## Assumptions and decisions

- **Authorization lives in one place** (`authz.js`). Every tool calls `guard()`
  before touching data. Parent/coach links must hold on both sides.
- **`forbidden` vs `not_found`**: an authenticated caller not permitted to act
  for a student gets `forbidden` — we never confirm whether that student ID
  exists. `not_found` is used only when the caller *is* permitted but the record
  is missing. Unknown `session_id` on reschedule is `forbidden` for the same
  reason.
- **`list_sessions`**: a `scheduled` session is `upcoming` only if `start` is
  after `meta.now`; `completed`/`cancelled`, or `scheduled` with a past start,
  are `past`.
- **`reschedule_session`**: refuses non-scheduled sessions and past times
  (`invalid_request`); a time overlapping another of the student's sessions
  returns `needs_clarification`. The change persists in memory, is visible to
  later `list_sessions`, and is appended to `actions_log.jsonl`.
- **`get_progress`** date range is inclusive; `from > to` is `invalid_request`.
- **`search_faqs`** ranks by keyword overlap, dedupes identical questions
  keeping the most recent `updated_at`, and returns an empty list rather than a
  guess.
- **Action tools** append one JSON line per successful call to
  `actions_log.jsonl` with `ts` from `meta.now`. Failed calls are not logged.
  `POST /reset` reloads `data/` and truncates the log.
- **HTTP status**: tool-level failures return HTTP 200 with
  `{ ok:false, error:{ code, message } }`; only malformed requests / unknown
  tools use 4xx.
- The test UI at `/` is for manual checking only.