// stats-core.mjs — shared query + computation over ZCode's local usage DB.
//
// The database is the one ZCode Desktop writes itself (~/.zcode/cli/db/db.sqlite,
// tables model_usage / turn_usage). Everything here opens it read-only so it is
// safe to run while ZCode is up. Override the path with the SABA_TPS_DB env var.

import { DatabaseSync } from "node:sqlite";
import { homedir } from "node:os";
import { join } from "node:path";

export const DEFAULT_DB_PATH = join(homedir(), ".zcode", "cli", "db", "db.sqlite");

export function openDb(path = process.env.SABA_TPS_DB || DEFAULT_DB_PATH) {
  return new DatabaseSync(path, { readOnly: true });
}

// Latest completed model requests (newest first). sessionId = null → all sessions.
export function queryRequests(db, { sessionId = null, limit = 20 } = {}) {
  const conds = ["status = 'completed'"];
  const params = [];
  if (sessionId) {
    conds.push("session_id = ?");
    params.push(sessionId);
  }
  const where = "WHERE " + conds.join(" AND ");
  return db
    .prepare(
      `SELECT started_at, model_id, status, time_to_first_token_ms AS ttft,
              duration_ms, input_tokens, output_tokens, reasoning_tokens,
              cache_read_input_tokens
       FROM model_usage ${where} ORDER BY started_at DESC LIMIT ?`
    )
    .all(...params, limit);
}

// Net generation phase: first token → completion, in ms.
export function decode(row) {
  if (row.status !== "completed" || row.ttft == null || row.duration_ms == null) {
    return null;
  }
  const decodeMs = row.duration_ms - row.ttft;
  if (decodeMs <= 0 || !row.output_tokens) return null;
  return { decodeMs, tps: row.output_tokens / (decodeMs / 1000) };
}

export function compute(rows) {
  const decoded = rows.map(decode).filter(Boolean);
  const withTtft = rows.filter((r) => r.ttft != null);
  const totalIn = rows.reduce((s, r) => s + (r.input_tokens ?? 0), 0);
  const totalCacheRead = rows.reduce((s, r) => s + (r.cache_read_input_tokens ?? 0), 0);
  return {
    rows,
    latest: rows[0] ?? null,
    latestDecode: decoded[0] ?? null,
    count: rows.length,
    avgTtftMs: withTtft.length
      ? withTtft.reduce((s, r) => s + r.ttft, 0) / withTtft.length
      : null,
    weightedTps: decoded.length
      ? decoded.reduce((s, d) => s + d.tps, 0) / decoded.length
      : null,
    totalOutput: rows.reduce((s, r) => s + (r.output_tokens ?? 0), 0),
    totalDecodeMs: decoded.reduce((s, d) => s + d.decodeMs, 0),
    cachePct: totalIn > 0 ? (totalCacheRead / totalIn) * 100 : null,
  };
}

// One-shot helper for hooks: open, query, compute, close.
export function computeRequestStats({ sessionId = null, limit = 20 } = {}) {
  const db = openDb();
  try {
    return compute(queryRequests(db, { sessionId, limit }));
  } finally {
    db.close();
  }
}
