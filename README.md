# saba-zcode-tps-monitor

[English](README.md) · [Español](README.es.md)

A [ZCode Desktop](https://zcode.z.ai) plugin that surfaces **tokens-per-second, TTFT and usage stats** from the local usage database ZCode itself writes — read-only, with zero extra model calls.

```text
⚡ 105.7 tok/s · TTFT 51.1 s · 6,508 out tok · cache 97.3% · session avg 98.3 tok/s · 12 reqs
```

> This plugin was built after surveying the existing community plugins
> ([zcode-tps-monitor](https://github.com/shy3130/zcode-tps-monitor),
> [stats-composer](https://github.com/ViX3L/vix3l-zcode-tools),
> [zcode-tps](https://github.com/KDB-Wind/zcode-tps)) and the official
> [plugin development tutorial](https://github.com/zai-org/zcode-plugins/blob/main/docs/PLUGIN_DEVELOPMENT.md).
> If you want a native composer bottom bar with live streaming estimates, try
> `zcode-tps-monitor` — this plugin complements it with a hook-driven stats line
> and an on-demand report command.

## What it does (v0.1.0)

| Component | Type | What you get |
|---|---|---|
| `turn-stats.mjs` | Hook (`UserPromptSubmit`) | Injects the last completed request's `tok/s`, TTFT, output tokens, cache-hit rate and the session average as additionalContext; the model appends the line verbatim at the end of its reply. |
| `/stats` | Command | On-demand markdown report: per-request table (time, model, TTFT, duration, tok/s, tokens) + averages and totals. Flags: `--limit N`, `--today`, `--all`, `--session <id>`, `--turns`. |

## Requirements

- ZCode Desktop with plugin support (developed against 4.2.0).
- `node` on `PATH`, **22.13+ (22.x) or 24+** — the hook uses the built-in `node:sqlite`.

## Install

Add the repository as a plugin marketplace, then install the plugin (user scope):

```text
/plugin marketplace add SabaTech-dev/saba-zcode-tps-monitor
/plugin install saba-zcode-tps-monitor@saba-zcode-tps-marketplace
```

Or: **Settings → Plugin management → Discover/New**, add this repository, install and enable. Restart ZCode afterwards and open a new session.

From a local checkout, add the directory instead:

```text
/plugin marketplace add <path-to-this-repo>
```

## Data source and calculation

Everything reads `~/.zcode/cli/db/db.sqlite` **read-only** (override with the `SABA_TPS_DB` environment variable). Rows exist only for requests that already **completed** (`model_usage.status = completed/cancelled/error`), so:

- **tok/s** = output tokens ÷ net generation seconds (first output token → completion). Requests with tool calls between segments inflate the turn wall-clock, so averages use per-request net generation, not turn wall-clock.
- **TTFT** = time to first output token of the request.
- **cache %** = `cache_read_input_tokens ÷ input_tokens` over the window (input includes cached tokens).
- The first turn of a session shows no stats line yet — there is nothing completed to report. From the second message on, the line covers the previous turn.

## Limitations / roadmap

- The stats line is injected as context; the model may occasionally drop it (same trade-off as the other hook-based plugins).
- No composer bottom bar yet — that needs the undocumented `slots.composer.status` + `extension` API (see [zcode-tps-monitor](https://github.com/shy3130/zcode-tps-monitor) for a working reference).
- No live streaming estimates: the database only gets a row once a request completes.

## Development

```sh
# Report against your local DB
node plugins/saba-zcode-tps-monitor/scripts/zcode-stats.mjs --limit 5

# Simulate the hook (what ZCode pipes in on every prompt)
echo '{"hook_event_name":"UserPromptSubmit","session_id":"<id>"}' \
  | node plugins/saba-zcode-tps-monitor/hooks/turn-stats.mjs
```

Validate the manifests with the ZCode CLI (`plugins validate <path>`).

## License

[Apache-2.0](LICENSE)