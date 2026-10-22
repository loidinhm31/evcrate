---
name: "evc-web-testing"
description: "Browser testing expertise for scoped UI validation and web release evidence: Playwright, Vitest, accessibility, visual regression, Lighthouse/Core Web Vitals, k6, and flake investigation. Use when real browser behavior is at risk. Applies test operation authority; validation does not authorize test or product repair."
compatibility: "\"JavaScript and TypeScript web projects using Playwright, Vitest, k6, axe-core, Lighthouse/Lighthouse CI, visual regression tooling, or equivalent project-native test tools.\""
---


# Web Testing

Use this skill when browser behavior is part of the risk. A clean diff and green unit tests are not enough for user-facing web changes; the release gate needs evidence from the real browser surface.

## Required Policy And Scope

Before browser work, read `.copilot/skills/evc-test/references/test-principles.md` from the active installed skill location. Then read the assigned operation's procedure there: `code-validation.md` for `run`, `ui-validation.md` for `ui`, `create.md`, `audit.md`, or `optimize.md`. Resolve through the host's installed skill catalog; unavailable required resources block execution, not permission to guess a workspace path.

Execute the delegated operation, URL/origins, flows, allowed actions/data, edit authority, required gates, and evidence contract directly. Do not invoke the `evc-test` skill orchestrator or re-delegate the same work. For direct use, establish those bounds first; clear validation is read-only and ambiguous intent/scope requires clarification.

`run`/`ui` do not edit source, tests, or CI. Explicit `create` authorizes scoped tests/fixtures; audit/optimization are analysis-first until edits are expressly authorized. Product repair belongs to the existing debug/fix pipeline. Approved authentication does not authorize unrelated actions or data mutation.

## Load The Right Browser Reference

Load only relevant expertise after the common policy and operation procedure:
- For release readiness, test selection, or Definition of Done: read `references/release-gate.md`.
- For Playwright E2E/component tests, selectors, waits, or authorized flake repair: read `references/playwright-patterns.md`.
- For accessibility, Lighthouse/Core Web Vitals, visual regression, or k6 load tests: read `references/accessibility-performance-visual-load.md`.
- For CI sharding, retries, trace/video/screenshot policy, or artifacts: read `references/ci-artifacts.md`.

These references supply techniques, not additional authority. Apply setup/authoring/repair examples only when permitted by the operation and explicit scope. Example thresholds, retries, fixtures, and artifact settings do not override project policy or authorize configuration edits.

## Core Workflow

1. Identify the requested browser surface and risk: page, component, modal, form, navigation, data flow, or auth/session path. Bound origins, flows, environment, and actions; do not discover every page or endpoint by default.
2. Inspect existing project tooling: package manager/scripts, Playwright/Vitest config, CI, Lighthouse/LHCI, k6, axe, and visual snapshot setup. Use existing tools; missing capabilities are evidence limits, not permission to install a new subsystem.
3. Choose the smallest reliable browser gate within the assigned scope and preserve required project checks. Load `evc-chrome-devtools` skill expertise only if needed for available browser tooling.
4. Observe real user behavior: what users can see, click, type, tab through, wait for, and recover from. Use approved project-native auth or an approved browser session; never request secret paste. Unavailable protected flows remain blocked/partial.
5. Only under authorized test-authoring/repair scope, write or repair tests with stable selectors, auto-waiting, isolated state, and observable assertions. Otherwise execute existing checks and report gaps without edits.
6. Start focused and widen only for relevant shared-flow risk within authority. Keep data and state-changing actions bounded; load tests require an approved environment and load scope.
7. Return terminal evidence under the common policy: exact scope, commands/actions, per-check outcomes, first failure and retries, skips/blockers, sanitized artifacts, and untested risks.

## Gate Selection

| Risk | Default gate |
| --- | --- |
| Pure logic, formatter, parser, hook, utility | Vitest unit/integration |
| Component behavior visible in browser | Playwright component test or project-native browser component test |
| Page navigation, forms, auth, checkout, search, admin workflows | Playwright E2E |
| Modal, menu, drawer, popover, command palette | Playwright keyboard/focus checks plus accessibility scan |
| Layout, responsive UI, charts, visual polish, generated pages | Playwright screenshot or existing visual regression gate |
| Public page or performance-sensitive flow | Lighthouse/LHCI and Core Web Vitals budget |
| API-backed critical path or traffic-sensitive endpoint | k6 smoke/load test with explicit thresholds |
| Flaky browser suite | Playwright flake investigation before proposing authorized changes |

## Test Quality Rules

- Prefer selectors in this order: `getByRole` with accessible name, `getByLabel`, visible text, stable `getByTestId`, then CSS only when no user-facing contract exists.
- Use Playwright web-first assertions such as `await expect(locator).toBeVisible()` instead of manual one-shot checks.
- Avoid arbitrary sleeps. Replace `waitForTimeout` with auto-waiting actions, locator assertions, response waits, `expect.poll`, or `expect.toPass`.
- Keep tests isolated. Do not let one test depend on another test's local storage, cookies, database rows, network state, or prior navigation.
- Apply shared failure-integrity and retry rules; a retry pass remains visible as a flake signal.
- Use project artifact settings within the approved output scope. Prefer failure/first-retry traces, video, and screenshots when configured; sanitize secret or personal data and report unavailable artifacts rather than silently changing configuration.

## Release Evidence Report

When finishing web-facing work, respond with this shape:

```text
Web testing gate
- Changed surface: <pages/components/flows>
- Risk covered: <clickability, keyboard, a11y, layout, vitals, load, flake, etc.>
- Commands run: <exact commands>
- Result: <per-check PASS/FAIL/BLOCKED/PARTIAL; first failure, retries, skips>
- Browser evidence: <Playwright report, trace, screenshots, videos, axe, Lighthouse, k6, or none with reason>
- Release decision: <ready / not ready / partial>
- Remaining risk: <untested surfaces, missing auth/tooling, and why>
```

If no executable browser validation is possible, say why and provide the next cheapest concrete check instead of claiming release readiness.
