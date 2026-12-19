// dataLoader.js
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "data");

const FILES = {
  students: "students.json",
  parents: "parents.json",
  coaches: "coaches.json",
  roadmaps: "roadmaps.json",
  sessions: "sessions.json",
  progress_logs: "progress_logs.json",
  faqs: "faqs.json",
  meta: "meta.json",
  sample_calls: "sample_calls.json",
};

function readJson(filename) {
  const raw = fs.readFileSync(path.join(DATA_DIR, filename), "utf8");
  return JSON.parse(raw);
}

// The live in-memory store. Mutated by action tools, restored by reset.
export let store = {};

export function resetData() {
  store = {};
  for (const [key, file] of Object.entries(FILES)) {
    store[key] = readJson(file);
  }
  return store;
}

// Load on import
resetData();

// Convenience: the "now" from meta.json, parsed to a Date.
// NOTE: after you inspect data/meta.json, replace the key lookup below
// with the actual key name (e.g. store.meta.now).
export function now() {
  const m = store.meta;
  const raw =
    m.now ??
    m.current_time ??
    m.currentTime ??
    m.current_datetime ??
    m.currentDatetime;
  if (!raw) {
    throw new Error(
      "meta.json has no recognizable 'now' key. Inspect data/meta.json and fix now()."
    );
  }
  return new Date(raw);
}