# Phase 04 Code Review

**Score:** 9.0/10
**Verdict:** Approved with 0 critical issues, 1 warning, 4 suggestions.
**Scope:** Phase 04 (`phase-04-code-tests-config-docs.md`) — 17 files (16 modified, 1 deleted) on branch `feat/native-workflows-coordinator-bot`. Plan/phase files untouched per read-only constraint; Phase 03 canonical edits and Phase 05 manifest regeneration out of scope.

## Overall Assessment

Clean, minimal Phase 04 implementation. Adapter Orca-text removals match baseline `B=3614318cf~1` byte-for-byte except the intentionally preserved `evc-scout-external` model-ID swap (`src/adapters/codex/index.ts:95`), which avoids dropping a canonical sentence. Selector `source` addition (`.evcrate/source/.claude/scripts/orchestration-mode.cjs`) is strictly additive, preserves all input/size/TOCTOU/error-envelope security invariants, and matches the coordinator bot's routing table. All protected paths remain untouched vs `HEAD`; fresh build, 68/68 scoped Node tests, 58/58 Pi tests (clearing the Phase 01 `hooks.test.mjs` failure), and selector probes pass. One warning: removing the Pi protocol block in `tests/adapters/contracts.test.mjs` dropped the sole test covering the kept D5 Pi `Task` regex.

## Critical Issues

None.

## Warnings

1. **W1 — Lost test coverage for kept D5 Pi `Task` regex**
   - **Location:** `tests/adapters/contracts.test.mjs:428-433`, `src/adapters/pi/transforms.ts:96`
   - **Impact:** Deleting the `if (target === 'pi')` protocol assertion (`assert.match(protocol, /Run\/Task\/Dispatch/u)`) removed the repo's only test verifying the kept D5 narrowed regex `/\bTask\b(?=`?\s+tool\b|\()/gu`. Verified via `git grep`: zero remaining tests assert that `translatePrompt` preserves prose `Task` while rewriting `` `Task` tool `` / `Task(` to `evcrate_subagent`, leaving silent regression risk if `translatePrompt` changes.
   - **Proposed correction:** Add a focused assertion in `.evcrate/targets/pi/tests/command-files.test.mjs` (in the `translatePrompt` test at L267–288), e.g. asserting `translatePrompt("Run/Task/Dispatch stays prose; use `Task` tool and Task(x)")` yields `"Run/Task/Dispatch stays prose; use `evcrate_subagent` tool and evcrate_subagent(x)"`.

## Suggestions

1. **S1 — Ambiguous pronoun antecedent in changelog**
   - **Location:** `docs/project-changelog.md:13`
   - **Impact:** `"Orca coordination lives in bots/orca/coordinator/, installed by its owner. It supplies the source field the Phase 02 entry below was waiting for."` Grammatically binds `"It"` to `bots/orca/coordinator/` instead of the selector/Phase 04 change.
   - **Proposed correction:** Reword second sentence to `"This change supplies the selector source field the Phase 02 entry below was waiting for."` or fold it into bullet 3 (L12).

2. **S2 — Minor doc nuance on explicit Orca-worker requests without a role route**
   - **Location:** `README.md:184-186`, `docs/system-architecture.md:167-170`
   - **Impact:** Docs state non-`role` (`class`, `default`, `null`) results run as native subagents without noting the `bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md:28` stop rule when the owner explicitly asks for an Orca worker for an unlisted role. Low impact because `docs/system-architecture.md:172` links `SKILL.md` as authority.
   - **Proposed correction:** Optionally note that an explicit owner request for an Orca worker without a `workers.roles` route stops and asks for a route.

3. **S3 — Self-documenting null `source` inside `selectWorker`**
   - **Location:** `.evcrate/source/.claude/scripts/orchestration-mode.cjs:281`
   - **Impact:** `selectWorker` returns `{ worker: null, source: 'default' }` when `workers?.default` is absent, relying on `main` (`if (worker) result.source = source;` at L316) to omit `source`. Runtime output is exact and `selectWorker` is unexported, so no bug exists, only a minor clarity improvement.
   - **Proposed correction:** Return `workers?.default ? { worker: workers.default, source: 'default' } : { worker: null, source: null }`.

4. **S4 — Uncovered `dev-rules-reminder.cjs` throttling after reminder test deletion**
   - **Location:** `tests/integration/orchestration-reminder.test.mjs` (deleted), `.evcrate/source/.claude/hooks/dev-rules-reminder.cjs:247-248`
   - **Impact:** Deletion matches Phase 04 spec and did not lose payload-guard coverage (the deleted test never sent non-object JSON payloads). It did remove the only test exercising `wasRecentlyInjected` throttling on `dev-rules-reminder.cjs`. Low priority (pre-Orca behavior had no dedicated test).
   - **Proposed correction:** Optional follow-up test covering `wasRecentlyInjected` throttling and non-object JSON stdin guards (`null`, `[]`, primitives).

## Review Checks Summary

- **Baseline parity (`git diff 3614318cf~1`):** `src/adapters/codex/transforms.ts`, `src/adapters/antigravity.ts`, `src/adapters/omp/templates.ts`, `.evcrate/targets/pi/files/agent/extensions/evcrate/paths.js`, `tests/adapters/omp-native-activation.test.mjs`, and `.evcrate/targets/pi/tests/extension-smoke.test.mjs` match `$B` exactly. `src/adapters/codex/index.ts` differs from `$B` only in the kept `evc-scout-external` model-ID swap (`gemini-3.8-flash-high` -> `gemini-3.7-flash-high`). `.evcrate/targets/pi/tests/command-files.test.mjs` differs from `$B` only in the intentional `workflows/plan-progress.md` removal (`5196a4d87`) and kept pre-Orca `Active resource root:` assert. `reports/phase-04-hunks.md` classifications are accurate.
- **Security & YAGNI/KISS/DRY:** Selector uses `Object.create(null)`, `Object.hasOwn`, fixed static `source` literals (`'role' | 'class' | 'default'`), allowlisted `ERROR_CODES`, and unchanged 16 KiB / 64-role / 256-byte bounds and TOCTOU checks. Protected paths (`src/cli`, `src/adapters/vscode/hooks.ts`, `src/adapters/pi/transforms.ts`, `src/distribution/publication-rules.ts`, `tests/cli`, `tests/distribution/publication-shell-quote.test.mjs`, `.evcrate/orchestration*.json`) confirmed unchanged vs `HEAD`.
- **Docs accuracy:** `README.md`, `docs/system-architecture.md`, `docs/codebase-summary.md`, `docs/project-roadmap.md`, and `docs/project-changelog.md` align with `bots/orca/coordinator/README.md`, `bots/orca/coordinator/skills/evc-orca-coordinator/SKILL.md`, `.evcrate/orchestration.example.json`, and selector output. `README.md` setup step 1 (`build`, `generate:registry`, `generate:manifests`, `publish --apply --target claude`) populates `~/.claude/scripts/orchestration-mode.cjs` and `~/.claude/agents/*.md` matching step 4 and `SKILL.md:18,32`. Zero stale `#workspace-delegation-mode` anchors remain across `README.md`, `docs/`, `bots/`.

## Reviewed Files

1. `src/adapters/codex/transforms.ts`
2. `src/adapters/codex/index.ts`
3. `src/adapters/antigravity.ts`
4. `src/adapters/omp/templates.ts`
5. `.evcrate/targets/pi/files/agent/extensions/evcrate/paths.js`
6. `.evcrate/source/.claude/scripts/orchestration-mode.cjs`
7. `tests/integration/orchestration-reminder.test.mjs` (deleted)
8. `tests/integration/orchestration-mode.test.mjs`
9. `tests/adapters/contracts.test.mjs`
10. `tests/adapters/omp-native-activation.test.mjs`
11. `.evcrate/targets/pi/tests/command-files.test.mjs`
12. `.evcrate/targets/pi/tests/extension-smoke.test.mjs`
13. `README.md`
14. `docs/system-architecture.md`
15. `docs/codebase-summary.md`
16. `docs/project-roadmap.md`
17. `docs/project-changelog.md`

## Validation Commands & Results

| Command | Exit | Result |
|---|---|---|
| `npm run build && node --test tests/cli/arguments.test.mjs tests/cli/publication.test.mjs tests/adapters/contracts.test.mjs tests/adapters/omp-native-activation.test.mjs tests/integration/orchestration-mode.test.mjs` | 0 | Build ok; 68/68 pass, 0 fail, 0 skipped |
| `node --test .evcrate/targets/pi/tests/*.test.mjs` | 0 | 58/58 pass, 0 fail, 0 skipped (includes `hooks.test.mjs`) |
| `git grep -n -E 'DELEGATION_GUIDANCE\|Active installed EVCrate resource root\|native delegation mode' -- src tests .evcrate/targets` | 1 | 0 matches |
| `grep -n -i -E 'run the (installed )?(workspace )?selector before\|orchestration protocol preflight' README.md docs/system-architecture.md` | 1 | 0 matches |
| `git grep -n "workspace-delegation-mode" -- README.md docs/ bots/` | 1 | 0 matches |
| `git diff HEAD --stat -- src/cli src/adapters/vscode/hooks.ts src/adapters/pi/transforms.ts src/distribution/publication-rules.ts tests/distribution/publication-shell-quote.test.mjs tests/cli .evcrate/orchestration.json .evcrate/orchestration.example.json` | 0 | Empty (protected paths untouched) |
| Selector probes (`--role evc-tester`, `--role evc-copywriter`, `--work-class coding`, mode-only, `--role evc-tester --work-class coding`) | 0 | Returned `source:"role"`, `source:"default"`, `source:"class"`, omitted `source` on mode-only, and `source:"role"` (role > class) |

## Unresolved Questions

- Should W1 (unit test for kept D5 Pi `Task` regex in `translatePrompt`) and S1 (`docs/project-changelog.md:13` pronoun fix) be applied before Phase 05 regeneration, or deferred to follow-up?
