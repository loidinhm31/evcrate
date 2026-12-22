# Phase 06: Full verification gates

## Context links
- [plan](./plan.md) · [ADR](../reports/brainstorm-261213-1802-project-bot-implementor-architecture.md) §6 gate 4
- [design brief](./reports/design-brief.md) packaging evidence (`package.json#files`, `scripts/release/runtime-closure.cjs:193`, `tests/cli/package-smoke.test.mjs:38-50`)
- Scripts: `package.json` (`build`, `test`, `test:bots`, `release:check`, `distribute:check`)
- Amendment A12 ([plan-review](./reports/plan-review.md) L7): diff base `develop` (`19924b82`), not `main` (`7292b6e5`); re-run when phase 7 reopens code tasks.

## Overview
Priority P1 · Pending · 1h. Integration owner for the whole branch: run every gate once on the integrated tree, no concurrent writers. Verification-only: failures reopen the owning task; nothing is fixed here.

## Key insights
- `release:check` traverses the runtime closure from `dist/cli/evcrate.js` + `dist/index.js`; new `dist/bots/*` and `dist/cli/bots-*` must import only `node:` builtins or relative paths.
- `npm test` already chains `test:bots` (phase 3) and package smoke (`test:cli`).
- `distribute:check` verifies generated projections; this plan touches none, so it must pass unchanged (regression gate).
- Known environment skips from prior runs (2 env skips) are allowed only if identical in kind; record them.

## Requirements
- Gates (exact commands, from repo root, clean tree except plan reports):
  1. `npm run build`
  2. `npm test`
  3. `npm run release:check`
  4. `npm run distribute:check`
  5. `npm pack --dry-run --json --ignore-scripts` → contains `bots/orca/project-bot/template.json`, `bots/orca/project-bot/SOUL.template.md`, `bots/orca/project-bot/memory-seed.md`, all 4 `skills/evc-project-implementor/**` files, `bots/orca/coordinator/**`; contains no `tests/`, `plans/`, `tests/fixtures/bots/`.
- Additional checks: `git status --porcelain` shows only intended files; `wc -l` of new `src/bots/*.ts`, `src/cli/bots-*.ts` (<200 or justified); `wc -l docs/system-architecture.md docs/orca-bot-architecture.md` ≤800; `git diff --name-only 19924b82` (= `develop` merge base, A12; committed + working tree) has no `.evcrate/source/.claude/**`, `scripts/orchestration-mode.cjs`, `src/errors/control-plane-error.ts`, `src/protocol/resource-control.ts`.

## Architecture
Verifies F1–F8 end to end via tests and packaging; no code.

## Related code files
Create (reports only): `plans/261213-2319-orca-project-bot-implementor/reports/phase-06-build-and-tests.md`, `plans/261213-2319-orca-project-bot-implementor/reports/phase-06-release-and-pack.md`.
Modify: none.

## Implementation steps

### Task: verify-build-and-test-suites
1. Gates 1–2; record exit codes, totals (pass/fail/skip), duration, Node version.
2. Scope checks (git status, LOC, forbidden-path diff).

### Task: verify-release-and-pack
1. Gates 3–5; record exit codes; list bots paths from pack output and the negative assertions.

## Todo list

```evcrate-tasks
[
  {
    "id": "verify-build-and-test-suites",
    "title": "Run npm run build and npm test on the integrated branch and record results",
    "blocked_by": ["docs-links-readme-changelog", "bots-kit-integration-test", "coordinator-soul-seed-readme"],
    "allowed_files": ["plans/261213-2319-orca-project-bot-implementor/reports/phase-06-build-and-tests.md"],
    "constraints": ["Verification only: no source, test, kit or doc edits; failures reopen the owning task.", "No concurrent writers or competing suites while running.", "Diff base is develop 19924b82, not main (A12); re-run if phase 7 reopens code tasks."],
    "acceptance": ["npm run build exit 0 and npm test exit 0 with 0 failures; any skips identical in kind to known env skips and listed.", "Forbidden paths untouched versus develop 19924b82 (A12); new modules within size target or justified; git diff --check clean."],
    "verification": ["Report records exact commands, exit codes, pass/fail/skip totals and scope-check output."]
  },
  {
    "id": "verify-release-and-pack",
    "title": "Run release:check, distribute:check and npm pack dry-run content assertions",
    "blocked_by": ["verify-build-and-test-suites"],
    "allowed_files": ["plans/261213-2319-orca-project-bot-implementor/reports/phase-06-release-and-pack.md"],
    "constraints": ["Verification only; failures reopen the owning task."],
    "acceptance": ["release:check and distribute:check exit 0.", "Pack contains the full project-bot kit and coordinator kit, and no tests/, plans/ or tests/fixtures/bots/."],
    "verification": ["Report records exact commands, exit codes and the bots/ path list from npm pack --dry-run --json --ignore-scripts."]
  }
]
```

- [ ] <!-- evcrate-task:verify-build-and-test-suites --> Run npm run build and npm test on the integrated branch and record results
- [ ] <!-- evcrate-task:verify-release-and-pack --> Run release:check, distribute:check and npm pack dry-run content assertions

## Success criteria
- ADR §6 gate 4 met with recorded evidence; phase 7 may start.

## Failure / rollback
- Any red gate: record, reopen owning task (helper `reopen`), rerun this phase after the fix. No waivers without explicit owner authorization.
- Re-run trigger (A12): if phase 7 reopens any code/test/kit task, reopen both tasks here and rerun all gates before phase 7 resumes; reports get a dated `## Re-run` section.

## Security
- `--ignore-scripts` on pack; no publish.

## Risks
- Long `npm test` runtime / flaky env tests → rerun once only to classify flake, record both runs.

## Next steps
- Phase 7 (owner-gated live smoke).
