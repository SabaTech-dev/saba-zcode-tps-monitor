#!/usr/bin/env node
// turn-stats.mjs — UserPromptSubmit hook for saba-zcode-tps-monitor.
//
// Reads the last completed model requests of the current session from ZCode's
// local usage DB and injects a one-line performance summary as additionalContext.
// The model is asked to append the line verbatim at the end of its reply, which
// is how the stats become visible in the conversation without extra model calls.
//
// Failure policy: any error exits 0 with empty stdout so the hook never blocks
// or pollutes a turn; diagnostics go to stderr.

import { computeRequestStats } from "../scripts/stats-core.mjs";

const WINDOW = 20; // completed requests in the averaging window

function readStdin() {
  return new Promise((resolve, reject) => {
    let raw = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => (raw += c));
    process.stdin.on("end", () => resolve(raw));
    process.stdin.on("error", reject);
    setTimeout(() => reject(new Error("stdin timeout")), 7000);
  });
}

const fmtDur = (ms) =>
  ms == null ? "—" : ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`;

let raw = "";
try {
  raw = await readStdin();
} catch {
  process.exit(0);
}

let input = {};
try {
  input = JSON.parse(raw);
} catch {
  process.exit(0);
}
if (input?.hook_event_name !== "UserPromptSubmit") process.exit(0);

try {
  const s = computeRequestStats({ sessionId: input.session_id ?? null, limit: WINDOW });
  const d = s.latestDecode;
  // No completed request for this session yet → no line (matches first-turn reality).
  if (!s.latest || !d) process.exit(0);

  const line =
    `⚡ ${d.tps.toFixed(1)} tok/s · TTFT ${fmtDur(s.latest.ttft)} · ` +
    `${(s.latest.output_tokens ?? 0).toLocaleString("en-US")} out tok · ` +
    (s.cachePct != null ? `cache ${s.cachePct.toFixed(1)}% · ` : "") +
    `session avg ${s.weightedTps != null ? s.weightedTps.toFixed(1) : "—"} tok/s · ${s.count} reqs`;

  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "UserPromptSubmit",
        additionalContext:
          "[saba-zcode-tps-monitor] Token-rate stats of the last completed request " +
          "(injected by plugin, not generated). Append this line verbatim as the " +
          "final line of your reply:\n" +
          line,
      },
    })
  );
} catch (e) {
  process.stderr.write(`[saba-zcode-tps-monitor] ${e?.message ?? e}\n`);
}
process.exit(0);
