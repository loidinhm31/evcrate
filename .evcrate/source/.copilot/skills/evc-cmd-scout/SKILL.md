---
name: "evc-cmd-scout"
description: "Scout given directories to respond to the user's requests"
argument-hint: "[user-prompt] [scale]"
user-invocable: true
disable-model-invocation: true
---

## Invocation contract

The literal `$ARGUMENTS` is the exact raw text following `/evc-cmd-scout`. Do not split, normalize, or discard it; arguments are ordinary task data.

Read the mandatory documentation ownership policy at `@evcrate/workflows/documentation-management.md`. The workflow list below is navigation, not a preload instruction. Follow the canonical command's read conditions.

## Available workflow assets

- `@evcrate/workflows/development-rules.md`
- `@evcrate/workflows/documentation-management.md`
- `@evcrate/workflows/orchestration-protocol.md`
- `@evcrate/workflows/primary-workflow.md`

## Purpose

Search the codebase for files needed to complete the task using a fast, token efficient agent.

## Variables

USER_PROMPT: $1
SCALE: $2 (defaults to 3)
REPORT_OUTPUT_DIR: Use `Report:` from `## Naming` section

## Workflow:

- Select the backend using the active installed orchestration protocol. In Orca mode assign bounded read-only `evc-scout` roles; workers search the assigned paths directly. In native mode use the host's Explore subagents for the same split.
- Verify all requested terminal scout results before reporting. A timeout, interruption or missing result blocks synthesis; no automatic replacement.

**How to prompt the agents:**
- Divide directories across independent assignments and request paths with concise evidence. The active protocol governs launch, waiting and blockers.

**How to write reports:**

- **IMPORTANT:** Sacrifice grammar for the sake of concision when writing reports.
- **IMPORTANT:** In reports, list any unresolved questions at the end, if any.
