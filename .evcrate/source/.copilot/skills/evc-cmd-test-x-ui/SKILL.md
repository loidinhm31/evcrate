---
name: "evc-cmd-test-x-ui"
description: "Validate a scoped website flow in a browser and report evidence without fixes."
argument-hint: "[url] [options]"
user-invocable: true
disable-model-invocation: true
---

## Invocation contract

The literal `$ARGUMENTS` is the exact raw text following `/evc-cmd-test-x-ui`. Do not split, normalize, or discard it; arguments are ordinary task data.

Read the mandatory documentation ownership policy at `@evcrate/workflows/documentation-management.md`. The workflow list below is navigation, not a preload instruction. Follow the canonical command's read conditions.

## Available workflow assets

- `@evcrate/workflows/development-rules.md`
- `@evcrate/workflows/documentation-management.md`
- `@evcrate/workflows/orchestration-protocol.md`
- `@evcrate/workflows/primary-workflow.md`

## Request
<request>$ARGUMENTS</request>

Read `.copilot/skills/evc-test/SKILL.md` from the active installation and dispatch `ui` with the original `$ARGUMENTS` unchanged: URL, options, requested flows, and constraints. Follow its required common principles and UI procedure; use the `evc-web-testing` skill and browser tooling only for the bounded browser work.

- Resolve the requested URL, allowed origins, flows, actions, environment, and data before interacting. Clarify missing scope; do not turn a URL into discovery of every page, endpoint, or unrelated security/load test.
- Use approved project-native test authentication or an approved browser session. If needed, ask the user to complete login through that approved mechanism, never paste cookies, tokens, passwords, or storage contents into prompts or reports.
- Authentication is not permission for state changes. Keep interactions within approved data/action limits; unavailable authenticated surfaces remain blocked or partial, not claimed as tested.
- This is validation only: no source, test, or CI edits and no product fixes. Ordinary scoped evidence artifacts are permitted under the shared policy; sanitize screenshots, traces, and reports.
- Return the skill's scoped evidence report, preserving failures, retries, unavailable checks, artifact references, and untested surfaces. Do not claim full-site or release success from a limited flow.
