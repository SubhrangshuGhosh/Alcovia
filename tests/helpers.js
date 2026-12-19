// tests/helpers.js
import { resetData } from "../dataLoader.js";
import { TOOLS } from "../tools.js";

// Reset in-memory state before each test so mutations don't leak between tests.
export function fresh() {
  resetData();
}

// Call a tool handler directly, the same way the router does.
export function call(toolName, caller_id, role, args = {}) {
  const tool = TOOLS[toolName];
  if (!tool) throw new Error(`no such tool: ${toolName}`);
  return tool.handler({ caller_id, role, args });
}