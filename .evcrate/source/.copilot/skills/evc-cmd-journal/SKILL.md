---
name: "evc-cmd-journal"
description: "Write some journal entries."
argument-hint: "[context or Mode: decision-summary]"
user-invocable: true
disable-model-invocation: true
---

## Invocation contract

The literal `$ARGUMENTS` is the exact raw text following `/evc-cmd-journal`. Do not split, normalize, or discard it; arguments are ordinary task data.

Read the mandatory documentation ownership policy at `@evcrate/workflows/documentation-management.md`. The workflow list below is navigation, not a preload instruction. Follow the canonical command's read conditions.

## Available workflow assets

- `@evcrate/workflows/development-rules.md`
- `@evcrate/workflows/documentation-management.md`
- `@evcrate/workflows/orchestration-protocol.md`
- `@evcrate/workflows/primary-workflow.md`

## Invocation Context
<context>$ARGUMENTS</context>

Run the active installed orchestration protocol's preflight, then assign the `evc-journal-writer` role through the selected backend with the supplied context unchanged. If delegation is blocked, return the original blocker without a replacement writer.
- **Mode: decision-summary**: summarize only the supplied brainstorm/report and actual planning outcome. Pass problem, decisions/trade-offs, design status, actual report path, planning consent/result/path, and next step. Do not explore unrelated memories/code changes or impose incident framing.
- **Default incident mode**: retain the existing behavior of exploring relevant memories and recent code changes to record significant events, failures, impacts, and decisions.

Keep entries concise in `./docs/journals/`; use injected Naming for the filename, not to redirect the journal into a report directory. Await the writer's terminal response and actual write result, then return the journal path and a short summary. Missing tools or failed writes must be disclosed, never reported as created.
