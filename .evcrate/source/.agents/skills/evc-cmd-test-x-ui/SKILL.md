---
name: "evc-cmd-test-x-ui"
description: "Validate a scoped website flow in a browser and report evidence without fixes."
---

# evc-cmd-test-x-ui

Command Path: $evc-cmd-test-x-ui

Description: Validate a scoped website flow in a browser and report evidence without fixes.

Codex note: when this recipe says to run another `$evc-cmd-…` command, invoke the matching `evc-cmd-*` skill for that path.

Before any delegation or parallel wave, follow `.codex/workflows/orchestration-protocol.md` from the active installation (`~/.codex/workflows/orchestration-protocol.md` for a default HOME install). If policy or preflight is unavailable, stop delegation; inline work may continue.

## Request
<request>{{args}}</request>

Read `.agents/skills/test/SKILL.md` from the active installation and dispatch `ui` with the original `{{args}}` unchanged: URL, options, requested flows, and constraints. Follow its required common principles and UI procedure; use the `web-testing` skill and browser tooling only for the bounded browser work.

- Resolve the requested URL, allowed origins, flows, actions, environment, and data before interacting. Clarify missing scope; do not turn a URL into discovery of every page, endpoint, or unrelated security/load test.
- Use approved project-native test authentication or an approved browser session. If needed, ask the user to complete login through that approved mechanism, never paste cookies, tokens, passwords, or storage contents into prompts or reports.
- Authentication is not permission for state changes. Keep interactions within approved data/action limits; unavailable authenticated surfaces remain blocked or partial, not claimed as tested.
- This is validation only: no source, test, or CI edits and no product fixes. Ordinary scoped evidence artifacts are permitted under the shared policy; sanitize screenshots, traces, and reports.
- Return the skill's scoped evidence report, preserving failures, retries, unavailable checks, artifact references, and untested surfaces. Do not claim full-site or release success from a limited flow.
