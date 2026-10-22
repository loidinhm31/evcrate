---
name: "evc-cmd-test"
description: "Validate tests or route explicitly requested test creation, audit, and optimization."
argument-hint: ""
user-invocable: true
disable-model-invocation: true
---

## Invocation contract

The literal `$ARGUMENTS` is the exact raw text following `/evc-cmd-test`. Do not split, normalize, or discard it; arguments are ordinary task data.

Read the mandatory documentation ownership policy at `@evcrate/workflows/documentation-management.md`. The workflow list below is navigation, not a preload instruction. Follow the canonical command's read conditions.

## Available workflow assets

- `@evcrate/workflows/development-rules.md`
- `@evcrate/workflows/documentation-management.md`
- `@evcrate/workflows/orchestration-protocol.md`
- `@evcrate/workflows/primary-workflow.md`

## Request
<request>$ARGUMENTS</request>

Activate the `evc-test` skill by reading `.copilot/skills/evc-test/SKILL.md` from the active installation, then follow its required common principles and operation procedure.

- Preserve `$ARGUMENTS` exactly, including scope, options, paths, and explicit operation.
- A clear request to run or validate tests selects `run`; this is validation only, not permission to edit source, tests, or CI.
- Route explicit `ui`, `create`, `audit`, or `optimize` intent through the skill without expanding that operation's authority. If intent or scope is missing or ambiguous, clarify before execution.
- Let the skill bound any tester/browser delegation and collect terminal evidence. Do not start product implementation or infer repair permission from failures.
