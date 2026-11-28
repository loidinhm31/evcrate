---
name: "evc-cmd-content-x-good"
description: "Write good creative & smart copy [GOOD]"
---

# evc-cmd-content-x-good

Command Path: $evc-cmd-content-x-good

Description: Write good creative & smart copy [GOOD]

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

Write good creative & smart copy for this user request:
<user_request>{{args}}</user_request>

## Workflow

- If the user provides screenshots, use `ai-multimodal` skill to analyze and describe the context in detail.
- If the user provides videos, use `ai-multimodal` skill (`video-analysis`) to analyze video content.
- Use multiple `evc-researcher` agents in parallel to search for relevant information, then report back to main agent.
- Use `$evc-cmd-scout-x-ext` (preferred) or `$evc-cmd-scout` (fallback) slash command to search the codebase for files needed to complete the task
- Use `evc-planner` agent to plan the copy, make sure it can satisfy the user request.
- Use `evc-copywriter` agent to write the copy based on the plan, then report back to main agent.
