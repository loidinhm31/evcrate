---
name: "evc-cmd-test-x-ui"
description: "Validate a scoped website flow in a browser and report evidence without fixes."
---

# evc-cmd-test-x-ui

Command Path: $evc-cmd-test-x-ui

Description: Validate a scoped website flow in a browser and report evidence without fixes.

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

## Subagent Completion Contract

Delegation is blocking by default. The parent agent must wait for each delegated agent's terminal response before starting dependent work, touching shared files, marking a step complete, or replying with a final result.

- Parallel prompt format: **spawn N agents; wait for all N to finish; collect one terminal result from each; then summarize**.
- Wait protocol: use the native agent wait/poll operation for the same agent set. **"No agents completed yet" is a non-terminal poll result; wait again.** Do not treat this as a timeout, sleep instead of polling, restart, interrupt, or advance the workflow.
- A polling interval or retry count is not a delegation deadline. Do not invent a wall-clock limit. Continue polling until a terminal result, explicit user stop, or an actual parent-runtime termination.
- Treat an interrupted, timed-out, missing, or partial result as a failed gate. Do not continue from partial output or silently restart it.
- Sequential prompt format: **run one agent; wait for its terminal response before continuing**.
- Every delegated prompt must define scope, file ownership, expected report, and validation signal.
- A spawn acknowledgement or file change does not mean completion; completion requires the terminal response and requested validation.
## Request
<request>{{args}}</request>

Read `.agents/skills/test/SKILL.md` from the active installation and dispatch `ui` with the original `{{args}}` unchanged: URL, options, requested flows, and constraints. Follow its required common principles and UI procedure; use the `web-testing` skill and browser tooling only for the bounded browser work.

- Resolve the requested URL, allowed origins, flows, actions, environment, and data before interacting. Clarify missing scope; do not turn a URL into discovery of every page, endpoint, or unrelated security/load test.
- Use approved project-native test authentication or an approved browser session. If needed, ask the user to complete login through that approved mechanism, never paste cookies, tokens, passwords, or storage contents into prompts or reports.
- Authentication is not permission for state changes. Keep interactions within approved data/action limits; unavailable authenticated surfaces remain blocked or partial, not claimed as tested.
- This is validation only: no source, test, or CI edits and no product fixes. Ordinary scoped evidence artifacts are permitted under the shared policy; sanitize screenshots, traces, and reports.
- Return the skill's scoped evidence report, preserving failures, retries, unavailable checks, artifact references, and untested surfaces. Do not claim full-site or release success from a limited flow.
