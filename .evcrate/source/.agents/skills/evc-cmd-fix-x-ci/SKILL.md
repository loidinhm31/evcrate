---
name: "evc-cmd-fix-x-ci"
description: "Analyze Github Actions logs and fix issues"
---

# evc-cmd-fix-x-ci

Command Path: $evc-cmd-fix-x-ci

Description: Analyze Github Actions logs and fix issues

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

## Github Actions URL
<url>{{args}}</url>

## Workflow

Run the active installed orchestration protocol's preflight before delegation. Repeat only for verified check failures from completed work; return orchestration blockers unchanged.
1. Use `evc-debugger` subagent to read the github actions logs with `gh` command, analyze and find the root cause of the issues and report back to main agent.
2. Start implementing the fix based the reports and solutions.
3. Use `evc-tester` agent to test the fix and make sure it works, then report back to main agent.
4. If there are issues or failed tests, repeat from step 2.
5. After finishing, respond back to user with a summary of the changes and explain everything briefly, guide user to get started and suggest the next steps.

## Notes
- If `gh` command is not available, instruct the user to install and authorize GitHub CLI first.
