# Merge Risk Assessment (Round 2): publish-recovery Phase 02 (`publish-record-first`)

## Diff Scope

- **Mode:** Working tree (`--assess-only`)
- **Explicit base ref:** `8fed24227e39d75d72990916814f86ba7acc75a1` (verified commit)
- **Merge base (`BASE`):** `8fed24227e39d75d72990916814f86ba7acc75a1`
- **Source (`HEAD`):** `a0ba19d4de06c311a34c8c53ee648c02a85dcdcf` (branch `feat/publish-recovery`; clean working tree for tracked files)
- **Alignment context:** `plans/261223-1745-publish-recovery/plan.md`, `plans/261223-1745-publish-recovery/phase-02-publish-order-and-kill-tests.md`, `plans/261223-1745-publish-recovery/reference-kill-points.md` (A, E)
- **Diff stat (`BASE..HEAD`):** 5 files changed, 602 insertions(+), 18 deletions(-)
  - `src/distribution/publication.ts` (+47 / -15)
  - `src/distribution/publication-recovery.ts` (+2 / -0)
  - `tests/distribution/publication-kill-preload.cjs` (+82, new)
  - `tests/distribution/publication-kill-helpers.mjs` (+242, new)
  - `tests/distribution/publication-kill-publish.test.mjs` (+232, new)
- **Untracked files inspected:** `plans/reports/tester-261223-publish-recovery-phase-02-2.md` (regular file inside workspace; non-product test report).
- **Evidence gaps named:** Red-before-fix executions on base `8fed2422` and Round-1 `96da82e6` were not re-run by the tester (verified by static code inspection; pre-Phase-2 base failures settled on record). Recovery after mid-publish conflicts is scheduled for Phase 5 (`phase-02:79`); mid-recursive-removal kills are scheduled for Phase 3; power-cut durability is out of scope (`plan.md:41`).

## Visual Summary

```diff
# src/distribution/publication.ts (per-file promotion & project preflight)
  assertBefore(op)
- stageOperation(op)                      # skipped for delete
- promotionStarted = true
- intended = promoteOperation(op)         # backup -> rename/removePath(dest) -> assertIntended
- writeProgress(index, intended)
+ stageOperation(op)                      # delete stages empty stage/<i>
+ intended = stagedSnapshot(op)           # { present: false } for delete; checks intendedHash
+ promotionStarted = true
+ writeProgress(index, intended)          # record persisted BEFORE destination mutation
+ promoteOperation(op, intended)          # assertBefore -> backup -> rename (or unlink stage/<i>) -> sameSnapshot (CAS_CONFLICT)

  publishApply (scope === 'project'):
+ if !hasUnfinishedPublication(projectState, earlyMarker):
    earlyPlans + preflightTransaction
  withPublishLock -> recoverAndMigrateProjectStateUnlocked -> plan -> applyTransaction

# src/distribution/publication-recovery.ts (progress directory scan)
  for name of readdirSync(progressRoot):
+   if /^\.[0-9]+\.json\.[0-9]+\.[a-f0-9]{16}\.tmp$/u.test(name): continue
    if !/^([0-9]+)\.json$/u.test(name): fail('RECOVERY_FAILED')
```

```mermaid
flowchart LR
  S1["assertBefore"] --> S2["stageOperation<br/>(empty stage/i for delete)"]
  S2 --> S3["stagedSnapshot<br/>(verifies intendedHash)"]
  S3 --> S4["writeProgress<br/>(progress/i.json)"]
  S4 --> S5["promoteOperation<br/>assertBefore -> backup -> replace/unlink stage/i"]
  S5 --> S6["sameSnapshot(dest, intended)<br/>else CAS_CONFLICT"]
```

## Merge Risk Card

**Merge risk: low**

**Alignment:** good ✅
- Changes touch exactly the 5 `allowed_files` of `publish-record-first` (`plans/261223-1745-publish-recovery/phase-02-publish-order-and-kill-tests.md:62-70`) with zero drive-bys.
- Implements record-before-replace (`src/distribution/publication.ts:639-652`), empty `stage/<i>` delete marker (`src/distribution/publication.ts:192-196, 242-244`), staged hash verification (`src/distribution/publication.ts:202-207`), exact `.tmp` progress filter (`src/distribution/publication-recovery.ts:478-479`), and project unfinished-state bypass (`src/distribution/publication.ts:857-885`), leaving frozen formats, exports, CLI contracts, and Phase 1 lock files untouched.

**Impact:** medium 👀
- Modifies core filesystem publication and recovery engine (`src/distribution/publication.ts`, `src/distribution/publication-recovery.ts`) used by all 7 targets across HOME and project scopes.
- Scope is tightly bounded (+49 / -15 source lines, zero public API/wire-format/manifest/config changes), and W1/W2 fixes eliminate the delete-race overwrite and invalid-progress-record paths; interim Phase 2–5 recovery after mid-publish conflicts still fails closed without touching user files (`src/distribution/publication-recovery.ts:1317-1340`), matching base safety.

**Verification:** good ✅
- Direct checks on `a0ba19d4`: `npm run build` (exit 0) and `npm run lint` (exit 0, echo-only per `docs/code-standards.md:10`).
- Independent tester on `a0ba19d4` (`plans/reports/tester-261223-publish-recovery-phase-02-2.md`): `npm run test:primitives` (42/42, exit 0), `node --test tests/distribution/publication-kill-publish.test.mjs` (94/94 × 3 runs, 110–156s, exit 0), `npm run test:publication` (242/242, exit 0), and 93-file `~/.local/state/evcrate` SHA-256 unchanged.
- Dedicated passing tests cover all 63 project-upgrade kill steps, empty-project / `vscode` / `omp` / `pi` / Pi-settings / publish-without-recover / older-build-after-kill, and all four Round-1 fixes (`tests/distribution/publication-kill-publish.test.mjs:174-231`); pre-fix red runs on `8fed2422`/`96da82e6` were verified by code inspection rather than re-executed, and Phase 3/5 deferred edge cases are reviewed in code and documented.

**Rollback cost:** low ✅
- Clean two-way door: journal, marker, progress-record, and lock schemas are unchanged (`plan.md:34-36`), no data migration runs, older `evcrate` reads all written state without modification, and reverting commit `a0ba19d4` restores prior behavior cleanly.

**Error detection:** good ✅
- All new and modified checks fail closed with structured `ControlPlaneError` and no swallowed errors: `stagedSnapshot` hash mismatch -> `PUBLICATION_FAILED` before `writeProgress` (`src/distribution/publication.ts:205`), post-promote drift -> `CAS_CONFLICT` (`src/distribution/publication.ts:253`), non-matching `progress/` filenames -> `RECOVERY_FAILED` (`src/distribution/publication-recovery.ts:479-481`, 9 negative cases tested).
- W1 silent user-file deletion on delete race is removed (`src/distribution/publication.ts:242-244`); pre-existing POSIX `renameSync` check-to-rename window (`src/distribution/publication.ts:237-241`) is documented and accepted in `plans/261223-1745-publish-recovery/phase-05-person-changed-files.md:98`.

## Evidence Table

| Category | Evidence | Status / Gap |
|---|---|---|
| Diff scope | `git merge-base 8fed2422 HEAD` -> `8fed2422`; `git diff --stat 8fed2422 a0ba19d4` -> 5 files, +602/-18 | Verified |
| Build & lint | `npm run build` (exit 0); `npm run lint` (exit 0, echo-only) | Verified on `a0ba19d4` |
| Kill & publication tests | `plans/reports/tester-261223-publish-recovery-phase-02-2.md`: `test:primitives` 42/42 (exit 0), kill file 94/94 × 3 (exit 0, 110–156s), `test:publication` 242/242 (exit 0) | Verified on `a0ba19d4`; red-before-fix on `8fed2422`/`96da82e6` code-inspected only |
| Home/state isolation | Tester SHA-256 of 93 files in `~/.local/state/evcrate` identical before/after; child env overrides `HOME`, `TMPDIR`, `EVCRATE_STATE_HOME` (`publication-kill-helpers.mjs:136-143`) | Verified |
| Delete / W1 | `src/distribution/publication.ts:242-244`; `publication-plan.ts:477, 518, 600`; `publication-kill-publish.test.mjs:220-231` | Verified |
| Staged hash / W2 | `src/distribution/publication.ts:202-207`; `publication-kill-publish.test.mjs:174-191` (`UPDATED` + `CREATED`) | Verified |
| Progress `.tmp` / W3 | `src/distribution/publication-recovery.ts:479-481`; `publication-kill-publish.test.mjs:193-212` (9 bad + 1 good) | Verified |
| Post-replace conflict / W4 | `src/distribution/publication.ts:253`; `publication-kill-publish.test.mjs:219-231` | Verified |
| Deferred / stated limits | Post-conflict recovery (`publication-recovery.ts:1317-1340`, Phase 5); POSIX `renameSync` gap (`publication.ts:237-241`, `phase-05:98`); half-removed workspace (Phase 3); power loss (`plan.md:41`) | Code-verified, documented |

## Unresolved Questions

1. Should the pre-existing POSIX `renameSync` overwrite window (`src/distribution/publication.ts:237-241`, accepted in `plans/261223-1745-publish-recovery/phase-05-person-changed-files.md:98`) remain a stated limit or be scheduled for a test/redesign in Phase 5 or later?
