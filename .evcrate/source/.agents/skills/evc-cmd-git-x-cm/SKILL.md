---
name: "evc-cmd-git-x-cm"
description: "Stage all files and create a commit."
---

# evc-cmd-git-x-cm

Command Path: $evc-cmd-git-x-cm

Description: Stage all files and create a commit.

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

Use `evc-git-manager` agent to stage all files and create a commit.
**IMPORTANT: DO NOT push the changes to remote repository**
