---
name: "evc-cmd-journal"
description: "Write some journal entries."
---

# evc-cmd-journal

Command Path: $evc-cmd-journal

Description: Write some journal entries.

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

## Invocation Context
<context>{{args}}</context>

Run the active installed orchestration protocol's preflight, then assign the `evc-journal-writer` role through the selected backend with the supplied context unchanged. If delegation is blocked, return the original blocker without a replacement writer.
- **Mode: decision-summary**: summarize only the supplied brainstorm/report and actual planning outcome. Pass problem, decisions/trade-offs, design status, actual report path, planning consent/result/path, and next step. Do not explore unrelated memories/code changes or impose incident framing.
- **Default incident mode**: retain the existing behavior of exploring relevant memories and recent code changes to record significant events, failures, impacts, and decisions.

Keep entries concise in `./docs/journals/`; use injected Naming for the filename, not to redirect the journal into a report directory. Await the writer's terminal response and actual write result, then return the journal path and a short summary. Missing tools or failed writes must be disclosed, never reported as created.
