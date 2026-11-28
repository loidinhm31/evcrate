---
name: "evc-cmd-content-x-enhance"
description: "Analyze the current copy issues and enhance it"
---

# evc-cmd-content-x-enhance

Command Path: $evc-cmd-content-x-enhance

Description: Analyze the current copy issues and enhance it

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

Enhance the copy based on reported issues:
<issues>{{args}}</issues>

## Workflow

- If the user provides screenshots, use `ai-multimodal` skill to analyze and describe the issues in detail, ensuring the copywriter understands the context.
- If the user provides videos, use `ai-multimodal` skill (`video-analysis`) to analyze video content and extract relevant copy issues.
- Use `$evc-cmd-scout-x-ext` (preferred) or `$evc-cmd-scout` (fallback) slash command to search the codebase for files needed to complete the task
- Use `evc-copywriter` agent to write the enhanced copy into the code files, then report back to main agent.
