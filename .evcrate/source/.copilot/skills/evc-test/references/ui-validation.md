# UI: scoped browser validation

Read [common principles](test-principles.md) before any browser action. This procedure implements `ui <url>`. Load the active `evc-web-testing` skill for existing project browser tooling and applicable detailed guidance; canonical discovery path `.copilot/skills/evc-web-testing/SKILL.md` is translated at distribution, not a fixed checkout location. Tool availability does not add authoring or repair authority.

## 1. Establish the journey boundary

Resolve the exact URL, approved origin(s), pages/journeys, roles, supported browsers/viewports, environment, permitted data/actions, expected results, and evidence destination from the request and project contracts. Ask about missing consequential-action authority, not information discoverable in project files. A supplied URL is not permission to crawl an entire site, inspect unrelated accounts, submit real purchases, send messages, or follow arbitrary cross-origin links.

Inspect relevant app/test configuration and existing browser checks. Apply the seven-question gate to the target interaction/risk, including unaffected behavior at risk. Select the smallest journey that can expose the failure; label broader exploratory checks separately. If redirected outside approved scope, stop that action until its destination and authorization are established, including authentication redirects.

## 2. Prepare supported access

Use an existing approved browser session or the project's native test-auth flow and safe fixtures. Confirm account/environment identity and data limits before interactions. If authentication is unavailable, report protected journeys BLOCKED and, where useful, execute only authorized public checks; never substitute a fabricated login or ask for secret paste.

Discover the actual available browser tools, project configuration, and supported invocation from the environment. Use existing browser/test commands or tools; do not invent MCP names, provider APIs, flags, or host parity. If no executable browser capability exists, record the runtime limitation; static HTML/source review may be separately useful but is not UI execution.

## 3. Execute and observe

1. Open the authorized URL in the supported isolated context. Record browser/version, viewport, environment, role/auth mechanism, and initial state without exposing secrets.
2. Establish readiness using real page/application conditions and supported waits rather than arbitrary sleeps. Use stable accessible roles/names or project-owned test identifiers with the available tool's actual syntax.
3. Exercise the selected journey: navigation, inputs, validation, submission, state transitions, and negative paths as relevant. Observe independently specified content/state and any forbidden side effects at the actual surface; presence of a button alone does not verify the interaction.
4. Inspect relevant visual layout, responsive behavior, keyboard operation/focus, labels/names, error announcements, and browser console/network failures when needed for the claim. Run existing accessibility/visual/performance checks only within authorized environment/tool support; explain exactly what was checked. Automated accessibility checks alone do not establish comprehensive accessibility conformance, and a screenshot alone does not prove interaction correctness.
5. Capture minimal sanitized screenshots/traces/logs at meaningful states, including the first failure. Avoid secret-bearing capture; use approved handling under common principles. Link evidence to journey steps and expected/actual outcomes, not just an artifact list.
6. Clean only owned test state/processes/sessions as authorized and record outcome. Leave shared user sessions and unrelated data intact.

Use existing browser test infrastructure when present. `ui` may execute tests and write ordinary evidence artifacts; it does not author browser specs, repair selectors, update visual baselines, or modify application/CI files. A need for permanent coverage goes to explicit `create`; a defect goes to an authorized repair workflow.

## 4. Report bounded conclusions

Use common evidence/status semantics with journey → expected behavior → actual observation → status → artifact. Name inaccessible protected paths, unsupported browsers/viewports, untested interaction states, skipped existing tests, retries, and not-selected surfaces. Distinguish visual observations from automated accessibility results and manual keyboard/focus checks. Do not claim all pages, all browsers, native-host parity, or production safety from a bounded journey.
