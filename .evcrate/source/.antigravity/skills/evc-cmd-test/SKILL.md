---
name: evc-cmd-test
description: Validate tests or route explicitly requested test creation, audit, and optimization.
---
# evc-cmd-test

Command Path: /evc-cmd-test

Description: Validate tests or route explicitly requested test creation, audit, and optimization.

---
description: "Validate tests or route explicitly requested test creation, audit, and optimization."
---

## Request
<request>$ARGUMENTS</request>

Activate the `test` skill by reading `.antigravity/skills/test/SKILL.md` from the active installation, then follow its required common principles and operation procedure.

- Preserve `$ARGUMENTS` exactly, including scope, options, paths, and explicit operation.
- A clear request to run or validate tests selects `run`; this is validation only, not permission to edit source, tests, or CI.
- Route explicit `ui`, `create`, `audit`, or `optimize` intent through the skill without expanding that operation's authority. If intent or scope is missing or ambiguous, clarify before execution.
- Let the skill bound any tester/browser delegation and collect terminal evidence. Do not start product implementation or infer repair permission from failures.