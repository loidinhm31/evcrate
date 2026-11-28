---
name: "evc-cmd-scout"
description: "Scout given directories to respond to the user's requests"
---

# evc-cmd-scout

Command Path: $evc-cmd-scout

Description: Scout given directories to respond to the user's requests

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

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
