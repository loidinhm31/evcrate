---
name: "evc-cmd-cook-x-auto"
description: "Implement a feature automatically (\\\"trust me bro\\\")"
---

# evc-cmd-cook-x-auto

Command Path: $evc-cmd-cook-x-auto

Description: Implement a feature automatically (\"trust me bro\")

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

**Ultrathink** to plan & start working on these tasks follow the Orchestration Protocol, Core Responsibilities, Subagents Team and Development Rules: 
<tasks>{{args}}</tasks>

**IMPORTANT:** Analyze the list of skills  at `.agents/skills/*` and intelligently activate the skills that are needed for the task during the process.
**Ensure token efficiency while maintaining high quality.**

## Workflow

Run the active installed orchestration protocol's preflight for all roles and consume the code handoff's actual terminal result. Return orchestration blockers unchanged without fallback or follow-on work.

This is the lower-friction `$evc-cmd-cook` variant. It can reduce user checkpoints, but it must not bypass planning, tests, or review.

1. Create a concise preflight contract:
   - output
   - acceptance criteria
   - scope boundary
   - risk/public contract areas
   - affected systems
   - testing strategy
   - unresolved questions
2. If unresolved questions can cause incorrect implementation, use `request_user_input` before continuing.
3. Trigger slash command `$evc-cmd-plan <detailed-instruction-prompt>` to create an implementation plan based on the preflight contract and tasks.
4. Trigger slash command `$evc-cmd-code <plan>` to implement the plan with compile/typecheck, tests, code review, and approval gates.
5. Finally use `request_user_input` tool to ask user if he wants to commit to git repository, if yes trigger `$evc-cmd-git-x-cm` slash command to create a commit.

**Positioning:** Use this for familiar product work where the user trusts the default workflow. Use base `$evc-cmd-cook` when requirements, risk, or scope need explicit discussion.
