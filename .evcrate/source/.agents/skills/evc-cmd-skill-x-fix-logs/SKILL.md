---
name: "evc-cmd-skill-x-fix-logs"
description: "Fix the agent skill based on `logs.txt` file."
---

# evc-cmd-skill-x-fix-logs

Command Path: $evc-cmd-skill-x-fix-logs

Description: Fix the agent skill based on `logs.txt` file.

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

Think harder.
Use `skill-creator` and `claude-code` skills.
Use `docs-seeker` skills to search for documentation if needed.

## Your mission
Fix the agent skill based on the current `logs.txt` file (in the project root directory).

## Requirements
<user-prompt>{{args}}</user-prompt>

## Rules of Skill Fixing:
Run the active installed orchestration protocol's preflight before each delegated assignment. In Orca mode assign Explorer work to an Orca worker in the `evc-scout` role, and apply the same protocol to researcher work. Do not retry or continue from an orchestration blocker.
Base on the requirements:
- If you're given nothing, use `request_user_input` tool for clarifications and `evc-researcher` subagent to research about the topic.
- If you're given an URL, it's documentation page, use `Explorer` subagent to explore every internal link and report back to main agent, don't skip any link.
- If you receive a lot of URLs, use multiple `Explorer` subagents to explore them in parallel, then report back to main agent.
- If you receive a lot of files, use multiple `Explorer` subagents to explore them in parallel, then report back to main agent.
- If you're given a Github URL, use [`repomix`](https://repomix.com/guide/usage) command to summarize ([install it](https://repomix.com/guide/installation) if needed) and spawn multiple `Explorer` subagents to explore it in parallel, then report back to main agent.
