// server.js
import express from "express";
import { resetData } from "./dataLoader.js";
import { TOOLS, TOOL_LIST } from "./tools.js";
import { clearActionsLog } from "./actionsLog.js";

const app = express();
app.use(express.json());

// GET /tools — the model-facing catalog: name, description, JSON schema.
app.get("/tools", (req, res) => {
  res.json({
    tools: TOOL_LIST.map(({ name, description, schema }) => ({
      name,
      description,
      schema,
    })),
  });
});

// POST /reset — restore original dataset and clear the action log.
app.post("/reset", (req, res) => {
  resetData();
  clearActionsLog();
  res.json({ ok: true, data: { reset: true } });
});

// POST /tools/:tool_name — dispatch to the registered handler.
app.post("/tools/:tool_name", (req, res) => {
  const { tool_name } = req.params;
  const tool = TOOLS[tool_name];
  if (!tool) {
    return res.status(404).json({
      ok: false,
      error: { code: "not_found", message: `Unknown tool: ${tool_name}` },
    });
  }

  const body = req.body ?? {};
  const { caller_id, role, args } = body;

  if (typeof caller_id !== "string" || typeof role !== "string") {
    return res.status(400).json({
      ok: false,
      error: {
        code: "invalid_request",
        message: "Request body must include string `caller_id` and `role`.",
      },
    });
  }
  if (args !== undefined && (typeof args !== "object" || args === null)) {
    return res.status(400).json({
      ok: false,
      error: { code: "invalid_request", message: "`args` must be an object." },
    });
  }

  try {
    const result = tool.handler({ caller_id, role, args: args ?? {} });
    res.json(result);
  } catch (e) {
    console.error(`tool ${tool_name} threw:`, e);
    res.json({
      ok: false,
      error: { code: "invalid_request", message: "Tool failed to process the request." },
    });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Alcovia tools service on http://localhost:${PORT}`);
  console.log(`GET  /tools          -> tool catalog`);
  console.log(`POST /tools/<name>   -> call a tool`);
  console.log(`POST /reset          -> restore dataset`);
});