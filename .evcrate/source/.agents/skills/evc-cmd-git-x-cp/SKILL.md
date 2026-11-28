---
name: "evc-cmd-git-x-cp"
description: "Stage, commit and push all code in the current branch"
---

# evc-cmd-git-x-cp

Command Path: $evc-cmd-git-x-cp

Description: Stage, commit and push all code in the current branch

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

Use `evc-git-manager` agent to stage all files, create a meaningful commit based on the changes and push to remote repository.
