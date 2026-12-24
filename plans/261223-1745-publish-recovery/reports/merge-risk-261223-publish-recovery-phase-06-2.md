# Merge Risk Report: Publish Recovery — Phase 06 (Fix Round 1)

## Diff Scope

- **Scope mode:** Working tree (`--assess-only`)
- **Explicit base ref:** `029fe6d5f7428d6a633cacf22dc8cab449c02187` (verified commit)
- **Merge base:** `029fe6d5f7428d6a633cacf22dc8cab449c02187`
- **Source:** Working tree at `HEAD` `3d2bfd0ff9165753506ac2530030c4c84a46982f` (`feat/publish-recovery`)
- **Alignment context:** `plans/261223-1745-publish-recovery/plan.md` (Phase 6: `phase-06-texts-and-docs.md`) + settled owner fix-round authorization (texts and tests only; one new test file allowed; `R6-S2` stays on record)
- **Tracked diff:** 6 files changed, 463 insertions(+), 6 deletions(-)
  - `docs/interactive-cli.md` (+75 / -2)
  - `docs/project-changelog.md` (+8 / -1)
  - `docs/system-architecture.md` (+7 / -0)
  - `src/cli/interactive/recover-flow.ts` (+6 / -2)
  - `tests/cli/interactive-targets.test.mjs` (+7 / -1)
  - `tests/distribution/publication-kill-advice.test.mjs` (+360 / -0, new)
- **Untracked files at assessment:** `plans/reports/tester-261223-publish-recovery-phase-06-2.md` (regular file inside workspace, inspected; independent tester report on this HEAD)
- **Evidence gap:** Build-output and dependency directories were not inspected via shell due to a local tool hook blocking commands naming those folders.

## Visual Summary

```diff
 src/cli/interactive/
 └── recover-flow.ts                                 # +6/-2: 4 static prompt lines before "Recover now?"
 tests/cli/
 └── interactive-targets.test.mjs                    # +7/-1: asserts updated home & project prompt strings
 tests/distribution/
+└── publication-kill-advice.test.mjs                # +360:  68 tests for refusal table + older-evcrate advice
 docs/
 ├── interactive-cli.md                              # +75/-2: Recover guide, recovered/, refusal table w/ codes, older-evcrate guide
 ├── system-architecture.md                          # +7/-0:  §4 record-before-replace, restartable recovery, proof, v2+ pre-check
 └── project-changelog.md                            # +8/-1:  2026-12-24 fix(publish) entry under Unreleased
```

```mermaid
flowchart LR
  Menu["recover-flow.ts:50-56\nStatic prompt text only"] -->|"same bridge.run(['recover', ...])"| Engine["Unchanged publication & recovery code"]
  Guide["docs/interactive-cli.md:181-256\nRefusal codes & older-evcrate steps"] -->|"68/68 verified"| Tests["publication-kill-advice.test.mjs"]
  Arch["docs/system-architecture.md:547,573-578"] -->|"verified true"| Engine
```

## Risk Card

**Merge risk: low**

**Alignment:** good ✅
- Matches `plans/261223-1745-publish-recovery/phase-06-texts-and-docs.md:45-58`, all settled owner decisions (`plan.md:47-51`), the fix-round allowance of one new test file (`tests/distribution/publication-kill-advice.test.mjs`), frozen interfaces (no publication source, command output, or exit code changed), and 800-line doc caps (`docs/system-architecture.md` 799, `docs/project-changelog.md` 795, `docs/interactive-cli.md` 325).
- All first-review warnings (`R6-W1`, `R6-W2`) and actionable suggestions (`R6-S1`, `R6-S3`, `R6-S4`) are resolved; only minor low-severity wording nits remain (`docs/interactive-cli.md:187,229,240`, `docs/project-changelog.md:13`, `src/cli/interactive/recover-flow.ts:56`).

**Impact:** small ✅
- Runtime change is strictly 4 static terminal prompt lines in `src/cli/interactive/recover-flow.ts:50-56`; all other changes are 2 test files and 3 Markdown docs.
- Zero changes to publication, recovery, locking, protocol, CLI flags, exit codes, auth, permissions, secrets, or configuration.

**Verification:** good ✅
- Directly observed on `3d2bfd0ff9165753506ac2530030c4c84a46982f`: `node --test tests/distribution/publication-kill-advice.test.mjs` exit 0 (68/68 pass, 0 fail), `npm run test:cli` exit 0 (346 tests, 345 pass, 0 fail, 1 skipped Windows-only suite), `git diff --check` exit 0, `wc -l` verified.
- Independent tester (`plans/reports/tester-261223-publish-recovery-phase-06-2.md`) verified on the same HEAD: `npm run build` exit 0, `npm run test:primitives` exit 0 (42/42), `npm run test:publication` exit 0 (1227/1227, 0 fail, 0 skip).
- Documented non-blocking test boundaries inspected in code: schema-1 damaged-state/backup refusal variants (`src/distribution/publication-recovery.ts:232-249,1375-1379,1407-1413`), edited-journal `PATH_UNSAFE` (`publication-recovery.ts:253-408`), and in-process `fs` fault hooks (`tests/distribution/publication-kill-advice.test.mjs:179-200`).

**Rollback cost:** low ✅
- Pure two-way door: docs, 4 static prompt lines, and test files only; zero schema, storage, or persisted state changes.

**Error detection:** good ✅
- `src/cli/interactive/recover-flow.ts:47-63` changes no error handling, branching, or command dispatch; `tests/cli/interactive-targets.test.mjs:593-604` asserts exact rendered menu lines for home and project, and `tests/distribution/publication-kill-advice.test.mjs` guards every refusal table error code and recovery path in `npm run test:publication`.

## Evidence Table

| Category | Evidence | Citation |
|---|---|---|
| Scope & diff | Verified base/merge-base `029fe6d5`..`3d2bfd0f`, 6 files (+463/-6), whitespace clean (`git diff --check` exit 0) | `git diff --stat`, `git diff --check` |
| Line budgets | `system-architecture.md` 799, `project-changelog.md` 795, `interactive-cli.md` 325, `recover-flow.ts` 69, `publication-kill-advice.test.mjs` 360 | `wc -l` exit 0 |
| New advice tests | 68 tests, 68 pass, 0 fail (21.3 s, directly run on HEAD) | `node --test tests/distribution/publication-kill-advice.test.mjs` exit 0 |
| CLI tests | 346 tests, 345 pass, 0 fail, 1 Windows skip (33.6 s, directly run on HEAD) | `npm run test:cli` exit 0 |
| Independent tester | Build exit 0, primitives 42/42, full `test:publication` 1227/1227, peak 4 direct children | `plans/reports/tester-261223-publish-recovery-phase-06-2.md` |
| Legacy version fidelity | Checked git tags `v1.0.0`–`v3.1.0`: `v2.1.0`–`v2.11.0` wrote `workspace_device: null` only in `staged`; `v3.0.0`–HEAD never write `workspace_device: null` to disk | `src/distribution/publication.ts:593-620`; `git show v2.1.0..v3.1.0:src/distribution/publication.ts` |
| Code review | Score 9.0/10; 0 critical, 0 warnings, 5 low-severity suggestions; all R6-W1/W2/S1/S3/S4 fixed | `plans/reports/evc-code-reviewer-261223-publish-recovery-phase-06-2.md` |

## Unresolved Questions

None.
