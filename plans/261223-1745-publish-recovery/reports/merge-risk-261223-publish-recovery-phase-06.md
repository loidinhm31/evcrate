# Merge Risk Report: Publish Recovery — Phase 06 (Texts and Docs)

## Diff Scope

- **Scope mode:** Working tree (`--assess-only`)
- **Explicit base ref:** `029fe6d5f7428d6a633cacf22dc8cab449c02187` (verified commit)
- **Merge base:** `029fe6d5f7428d6a633cacf22dc8cab449c02187`
- **Source:** Working tree at `HEAD` `f2cfd7798b13aa0db94e945a0e0ee7a0d1702306` (`feat/publish-recovery`)
- **Alignment context:** `plans/261223-1745-publish-recovery/plan.md` (Phase 6: `phase-06-texts-and-docs.md`)
- **Tracked diff:** 5 files changed, 74 insertions(+), 6 deletions(-)
  - `docs/interactive-cli.md` (+47 / -2)
  - `docs/project-changelog.md` (+8 / -1)
  - `docs/system-architecture.md` (+6 / -0)
  - `src/cli/interactive/recover-flow.ts` (+6 / -2)
  - `tests/cli/interactive-targets.test.mjs` (+7 / -1)
- **Untracked files at assessment:** `plans/reports/tester-261223-publish-recovery-phase-06.md` (inspected; independent tester report on this HEAD)
- **Evidence gap:** Build-output and dependency directories were not inspected via shell due to a local tool hook blocking commands naming those folders.

## Visual Summary

```diff
 src/cli/interactive/
 └── recover-flow.ts                # +6/-2: 4 prompt lines before "Recover now?" (no logic/exit change)
 tests/cli/
 └── interactive-targets.test.mjs   # +7/-1: asserts updated home & project prompt strings
 docs/
 ├── interactive-cli.md             # +47/-2: Recover guide, recovered/, leftovers, refusal table, known limit
 ├── system-architecture.md         # +6/-0:  §4 record-before-replace, restartable recovery, proof, recovered/
 └── project-changelog.md           # +8/-1:  2026-12-24 fix(publish) entry under Unreleased
```

```mermaid
flowchart LR
  Menu["recover-flow.ts:50-56\nPre-confirm text only"] -->|"same bridge.run(['recover', ...])"| Engine["Unchanged publication/recovery engine"]
  Guide["docs/interactive-cli.md:181-228"] -->|"W1: code mismatch"| Err["PUBLICATION_FAILED / CAS_CONFLICT / INTERNAL_ERROR"]
  Guide -->|"W2: legacy row edges"| Leg["publication-recovery.ts:1369-1429"]
```

## Risk Card

**Merge risk: low**

**Alignment:** decent 👀
- Matches `plans/261223-1745-publish-recovery/phase-06-texts-and-docs.md:45-58` allowed files (all 5), owner decisions 1–4 (`plan.md:47-51`), frozen interfaces, and 800-line doc caps (`system-architecture.md` 798, `project-changelog.md` 795, `interactive-cli.md` 297).
- Gap: `docs/interactive-cli.md:215` lists only `RECOVERY_FAILED`/`PATH_UNSAFE`, omitting `PUBLICATION_FAILED` (`src/distribution/publication-inventory.ts:47,392-413`), `CAS_CONFLICT` (`publication-inventory.ts:144`), and `INTERNAL_ERROR` (`publication-recovery.ts:458-460,1371`); `docs/interactive-cli.md:226` misstates legacy versions (`1.x` vs `<=2.0.0`/no workspace id) and breaks committed/delete/atomic-save legacy cases (`publication-recovery.ts:1375-1429`).

**Impact:** small ✅
- Contained to 4 static terminal prompt lines in `src/cli/interactive/recover-flow.ts:50-56`, 1 test assertion in `tests/cli/interactive-targets.test.mjs:593-604`, and 3 docs.
- Zero changes to publication, recovery, locking, protocol, CLI flags, exit codes, auth, permissions, secrets, or config.

**Verification:** decent 👀
- Directly observed `npm run test:cli` exit 0 (346 tests, 345 pass, 0 fail, 1 Windows skip) and `git diff --check` exit 0 on `f2cfd7798b13aa0db94e945a0e0ee7a0d1702306`; independent tester report (`plans/reports/tester-261223-publish-recovery-phase-06.md`) confirmed `npm run build` exit 0, `npm run test:primitives` 42/42, and kill suites (person 553, stuck 109, home 93, recovery 33) 0 fail.
- Gap: Tester failed refusal-table check on `docs/interactive-cli.md:215` (damaged `release-marker.json` returned `PUBLICATION_FAILED`), and only Row 4 (`tests/distribution/publication-kill-recovery.test.mjs:232-254`) has a lasting automated test for the refusal-table remediation steps.

**Rollback cost:** low ✅
- Pure two-way door: single commit (`f2cfd7798b13aa0db94e945a0e0ee7a0d1702306`) editing only prompt text, one test assertion, and Markdown docs; zero schema, storage, or persisted state changes.

**Error detection:** good ✅
- `src/cli/interactive/recover-flow.ts:47-63` changes no error handling, branching, or command dispatch; `tests/cli/interactive-targets.test.mjs:593-604` asserts the exact rendered menu lines for both `home` and `project` scopes.

## Evidence Table

| Category | Evidence | Citation |
|---|---|---|
| Scope & diff | Verified base/merge-base `029fe6d5`..`f2cfd779`, 5 files (+74/-6), whitespace clean (`git diff --check` exit 0) | `git diff --stat`, `git diff --check` |
| Line budgets | `system-architecture.md` 798, `project-changelog.md` 795, `interactive-cli.md` 297, `recover-flow.ts` 69 | `wc -l` exit 0 |
| CLI tests | 346 tests, 345 pass, 0 fail, 1 Windows skip (directly run on HEAD) | `npm run test:cli` exit 0 |
| Independent tester | Build exit 0, primitives 42/0/0, person 553/0/0, stuck 109/0/0, home 93/0/0, recovery 33/0/0; 1 doc fail on `:215` | `plans/reports/tester-261223-publish-recovery-phase-06.md` |
| Doc accuracy gaps | Damaged marker → `PUBLICATION_FAILED`; damaged `progress/` JSON → `INTERNAL_ERROR`; live writer → `CAS_CONFLICT`; legacy committed/delete/inode/v2.0 | `src/distribution/publication-inventory.ts:47,144,392-413`, `src/distribution/publication-recovery.ts:458-460,1369-1429`, `src/distribution/publication-file-plan.ts:23-32` |
| Known-limit test | Older evcrate replace + deleted backup directly tested (`'update, no backup'`) | `tests/distribution/publication-kill-stuck.test.mjs:53-70,185-209` |

## Unresolved Questions

1. Should `docs/interactive-cli.md:215` be updated to list `PUBLICATION_FAILED`, `CAS_CONFLICT`, and `INTERNAL_ERROR`, or should uncaught `progress/` JSON parse errors (`src/distribution/publication-recovery.ts:458-460`) and marker/race errors be normalized in code?
