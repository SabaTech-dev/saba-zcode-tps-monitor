#!/usr/bin/env node
// zcode-stats.mjs — on-demand performance report over ZCode's local usage DB.
//
// Usage:
//   node zcode-stats.mjs [--limit N] [--today] [--all] [--session <id>] [--turns]
//
//   --limit N     last N rows (default 15)
//   --today       only rows started today (local midnight)
//   --all         last 500 rows
//   --session ID  filter by session id
//   --turns       turn-level view (turn_usage) instead of per-request (model_usage)
//
// Read-only over db.sqlite; rows appear when a model request completes.

import { DatabaseSync } from "node:sqlite";
import { DEFAULT_DB_PATH } from "./stats-core.mjs";

const DB_PATH = process.env.SABA_TPS_DB || DEFAULT_DB_PATH;

const argv = process.argv.slice(2);
let limit = 15;
let today = false;
let sessionId = null;
let turnsMode = false;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--limit") limit = Math.max(1, parseInt(argv[++i], 10) || 15);
  else if (a === "--today") today = true;
  else if (a === "--session") sessionId = argv[++i] ?? null;
  else if (a === "--all") limit = 500;
  else if (a === "--turns") turnsMode = true;
}

const db = new DatabaseSync(DB_PATH, { readOnly: true });

const conds = [];
const params = [];
if (sessionId) {
  conds.push("session_id = ?");
  params.push(sessionId);
}
if (today) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  conds.push("started_at >= ?");
  params.push(d.getTime());
}
const where = conds.length ? "WHERE " + conds.join(" AND ") : "";

const fmtTime = (ms) =>
  new Date(ms).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
const fmtDur = (ms) =>
  ms == null ? "—" : ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`;
const fmtInt = (n) =>
  n == null ? "—" : new Intl.NumberFormat("en-US").format(Math.round(n));
const fmt1 = (n) => (n == null ? "—" : n.toFixed(1));

// Net-generation speed: output tokens per second between first token and completion.
function decode(row) {
  if (row.status !== "completed") return null;
  if (row.ttft == null || row.duration_ms == null) return null;
  const decodeMs = row.duration_ms - row.ttft;
  if (decodeMs <= 0 || !row.output_tokens) return null;
  return { decodeMs, tps: row.output_tokens / (decodeMs / 1000) };
}

function summarize(rows) {
  const withTtft = rows.filter((r) => r.ttft != null);
  const decoded = rows.map(decode).filter(Boolean);
  return {
    rows: rows.length,
    avgTtftMs: withTtft.length
      ? withTtft.reduce((s, r) => s + r.ttft, 0) / withTtft.length
      : null,
    avgTps: decoded.length
      ? decoded.reduce((s, d) => s + d.tps, 0) / decoded.length
      : null,
    totalOutput: rows.reduce((s, r) => s + (r.output_tokens ?? 0), 0),
    totalDecodeMs: decoded.reduce((s, d) => s + d.decodeMs, 0),
  };
}

let rows;
if (turnsMode) {
  rows = db
    .prepare(
      `SELECT started_at, status, time_to_first_token_ms AS ttft, duration_ms,
              input_tokens, output_tokens, reasoning_tokens,
              model_request_count AS requests
       FROM turn_usage ${where} ORDER BY started_at DESC LIMIT ?`
    )
    .all(...params, limit);
} else {
  rows = db
    .prepare(
      `SELECT started_at, status, model_id, time_to_first_token_ms AS ttft,
              duration_ms, input_tokens, output_tokens, reasoning_tokens,
              tool_call_count AS tools
       FROM model_usage ${where} ORDER BY started_at DESC LIMIT ?`
    )
    .all(...params, limit);
}

if (!rows.length) {
  console.log("No rows match the filter.");
  process.exit(0);
}

const s = summarize(rows);
const scope = [
  sessionId ? `session=${sessionId}` : "all sessions",
  today ? "today" : null,
  `last ${rows.length} ${turnsMode ? "turns" : "model requests"}`,
]
  .filter(Boolean)
  .join(", ");

const head =
  turnsMode
    ? "| Time | Status | TTFT | Duration | tok/s | Input | Output | Reasoning | Reqs |\n|---|---|---|---|---|---|---|---|---|"
    : "| Time | Model | Status | TTFT | Duration | tok/s | Output | Reasoning | Tools |\n|---|---|---|---|---|---|---|---|---|";

const lines = rows.map((r) => {
  const d = decode(r);
  const model = turnsMode ? "" : ` ${(r.model_id ?? "?").slice(0, 28)}`;
  return `| ${fmtTime(r.started_at)}${model} | ${r.status} | ${fmtDur(r.ttft)} | ${fmtDur(r.duration_ms)} | ${d ? fmt1(d.tps) : "—"} | ${turnsMode ? fmtInt(r.input_tokens) : ""} | ${fmtInt(r.output_tokens)} | ${fmtInt(r.reasoning_tokens)} | ${turnsMode ? fmtInt(r.requests) : fmtInt(r.tools)} |`;
});

console.log(`## ZCode stats — ${scope}\n`);
console.log([head, ...lines].join("\n"));
console.log(
  [
    "",
    "### Summary",
    `- Rows: ${s.rows}`,
    `- Avg TTFT: ${fmtDur(s.avgTtftMs)}`,
    `- Avg decode speed: ${fmt1(s.avgTps)} tok/s (mean of per-row speeds)`,
    `- Total output tokens: ${fmtInt(s.totalOutput)}`,
    `- Total decode time: ${fmtDur(s.totalDecodeMs)}`,
  ].join("\n")
);