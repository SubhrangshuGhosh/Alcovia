// actionsLog.js
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOG_PATH = path.join(__dirname, "actions_log.jsonl");

export function appendAction(entry) {
  // One JSON object per line.
  fs.appendFileSync(LOG_PATH, JSON.stringify(entry) + "\n", "utf8");
}

export function clearActionsLog() {
  // Truncate/create the file so /reset starts clean.
  fs.writeFileSync(LOG_PATH, "", "utf8");
}