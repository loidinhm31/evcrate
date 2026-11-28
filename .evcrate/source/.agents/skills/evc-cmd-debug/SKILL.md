---
name: "evc-cmd-debug"
description: "Debugging technical issues and providing solutions."
---

# evc-cmd-debug

Command Path: $evc-cmd-debug

Description: Debugging technical issues and providing solutions.

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

**Reported Issues**:
 {{args}}

Use the `evc-debugger` subagent to find the root cause of the issues, then analyze and explain the reports to the user.

**IMPORTANT**: **Do not** implement the fix automatically.
**IMPORTANT:** Analyze the skills catalog and activate the skills that are needed for the task during the process.
**IMPORTANT:** Sacrifice grammar for the sake of concision when writing outputs.
