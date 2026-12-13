---
name: "evc-cmd-journal"
description: "Write some journal entries."
---

# evc-cmd-journal

Command Path: $evc-cmd-journal

Description: Write some journal entries.

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

## Subagent Completion Contract

Delegation is blocking by default. The parent agent must wait for each delegated agent's terminal response before starting dependent work, touching shared files, marking a step complete, or replying with a final result.

- Parallel prompt format: **spawn N agents; wait for all N to finish; collect one terminal result from each; then summarize**.
- Wait protocol: use the native agent wait/poll operation for the same agent set. **"No agents completed yet" is a non-terminal poll result; wait again.** Do not treat this as a timeout, sleep instead of polling, restart, interrupt, or advance the workflow.
- A polling interval or retry count is not a delegation deadline. Do not invent a wall-clock limit. Continue polling until a terminal result, explicit user stop, or an actual parent-runtime termination.
- Treat an interrupted, timed-out, missing, or partial result as a failed gate. Do not continue from partial output or silently restart it.
- Sequential prompt format: **run one agent; wait for its terminal response before continuing**.
- Every delegated prompt must define scope, file ownership, expected report, and validation signal.
- A spawn acknowledgement or file change does not mean completion; completion requires the terminal response and requested validation.
## Invocation Context
<context>{{args}}</context>

Use the `evc-journal-writer` subagent and forward the supplied context unchanged.
- **Mode: decision-summary**: summarize only the supplied brainstorm/report and actual planning outcome. Pass problem, decisions/trade-offs, design status, actual report path, planning consent/result/path, and next step. Do not explore unrelated memories/code changes or impose incident framing.
- **Default incident mode**: retain the existing behavior of exploring relevant memories and recent code changes to record significant events, failures, impacts, and decisions.

Keep entries concise in `./docs/journals/`; use injected Naming for the filename, not to redirect the journal into a report directory. Await the writer's terminal response and actual write result, then return the journal path and a short summary. Missing tools or failed writes must be disclosed, never reported as created.
