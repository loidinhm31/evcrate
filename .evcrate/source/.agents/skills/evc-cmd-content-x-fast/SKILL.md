---
name: "evc-cmd-content-x-fast"
description: "Write creative & smart copy [FAST]"
---

# evc-cmd-content-x-fast

Command Path: $evc-cmd-content-x-fast

Description: Write creative & smart copy [FAST]

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

Write creative & smart copy for this user request:
<user_request>{{args}}</user_request>

## Workflow

- If the user provides screenshots, use `ai-multimodal` skill to analyze and describe the context.
- If the user provides videos, use `ai-multimodal` skill (`video-analysis`) to analyze video content.
- Use `evc-copywriter` agent to write the copy, then report back to main agent.
