---
description: Show tokens/s, TTFT and averages from the local ZCode usage database
argument-hint: "[--limit N] [--today] [--all] [--session <id>] [--turns]"
---

Run the bundled performance-stats script and show its output.

1. Locate the script shipped inside this plugin (the install path contains the
   marketplace and version, so discover it rather than guessing):

   ```
   ls ~/.zcode/cli/plugins/cache/*/saba-zcode-tps-monitor/*/scripts/zcode-stats.mjs
   ```

2. Execute via Bash: `node <found path> $ARGUMENTS`. With no arguments, use the
   defaults (last 15 model requests).
3. Display the script output as-is — it is already a markdown table plus a
   summary. Do not recompute or alter the numbers.
4. If the script is missing or fails, say so plainly instead of inventing numbers.