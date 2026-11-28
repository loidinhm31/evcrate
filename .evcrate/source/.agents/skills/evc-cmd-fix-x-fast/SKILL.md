---
name: "evc-cmd-fix-x-fast"
description: "Analyze and fix small issues [FAST]"
---

# evc-cmd-fix-x-fast

Command Path: $evc-cmd-fix-x-fast

Description: Analyze and fix small issues [FAST]

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

Analyze the skills catalog and activate the skills that are needed for the task during the process.

## Mission
**Think hard** to analyze and fix these issues:
<issues>{{args}}</issues>

## Workflow

Run the active installed orchestration protocol's preflight before delegation. Repeat only for verified product/check failures; return orchestration blockers unchanged.
1. If the user provides a screenshots or videos, use `ai-multimodal` skill to describe as detailed as possible the issue, make sure developers can predict the root causes easily based on the description.
2. Use `evc-debugger` subagent to find the root cause of the issues and report back to main agent.
3. Activate `debugging` skills and `problem-solving` skills to tackle the issues.
4. Start implementing the fix based the reports and solutions.
5. Use `evc-tester` agent to test the fix and make sure it works, then report back to main agent.
6. If there are issues or failed tests, repeat from step 2.
7. After finishing, respond back to user with a summary of the changes and explain everything briefly, guide user to get started and suggest the next steps.
