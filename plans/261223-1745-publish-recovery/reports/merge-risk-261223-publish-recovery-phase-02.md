# Merge Risk Assessment: publish-recovery Phase 02 (`publish-record-first`)

## Diff Scope

- **Mode:** Working tree (`--assess-only`)
- **Explicit base ref:** `8fed24227e39d75d72990916814f86ba7acc75a1` (verified commit)
- **Merge base (`BASE`):** `8fed24227e39d75d72990916814f86ba7acc75a1`
- **Source (`HEAD` / working tree):** `96da82e6dac02d3a522ea8a14286e50f8be05453` (branch `feat/publish-recovery`)
- **Alignment context:** `plans/261223-1745-publish-recovery/plan.md`, `plans/261223-1745-publish-recovery/phase-02-publish-order-and-kill-tests.md`, `plans/261223-1745-publish-recovery/reference-kill-points.md`
- **Tracked diff (`git diff --no-ext-diff --no-textconv --stat`):**
  - `src/distribution/publication.ts` | 55 +++-- (+47 / -15)
  - `src/distribution/publication-recovery.ts` | 2 + (+2 / -0)
  - `tests/distribution/publication-kill-helpers.mjs` | 235 + (new)
  - `tests/distribution/publication-kill-preload.cjs` | 73 + (new)
  - `tests/distribution/publication-kill-publish.test.mjs` | 183 + (new)
  - Total: 5 files changed, 531 insertions(+), 17 deletions(-)
- **Untracked files observed:** `plans/reports/tester-261223-publish-recovery-phase-02.md` (independent test report on this head; inspected as verification evidence, not part of code diff).

## Visual Summary

```diff
src/distribution/publication.ts
  applyTransaction (per operation):
    assertBefore(op)
-   stageOperation(op)                 # no stage file for delete
-   promotionStarted = true
-   intended = promoteOperation(op)    # backup -> rename/delete -> assertIntended (PUBLICATION_FAILED)
-   writeProgress(index, intended)     # kill before here => mutated file without record
+   stageOperation(op)                 # delete stages empty stage/<i>
+   intended = stagedSnapshot(op)      # { present: false } for delete; stage/<i> snapshot otherwise
+   promotionStarted = true
+   writeProgress(index, intended)     # durable record before any destination change
+   promoteOperation(op, intended)     # assertBefore -> backup -> rename (or remove stage/<i> + dest) -> sameSnapshot (CAS_CONFLICT)

  publishApply (project scope):
-   earlyPlans + preflightTransaction  # blocked older-build republish after kill
+   if (!hasUnfinishedPublication(projectState, earlyMarker))
+     earlyPlans + preflightTransaction
    withPublishLock -> recover -> plan -> applyTransaction(preflight)

src/distribution/publication-recovery.ts
  readProgress:
+   skip /^\.[0-9]+\.json\.[0-9]+\.[a-f0-9]{16}\.tmp$/u
    reject all other non-<index>.json entries (RECOVERY_FAILED)

tests/distribution/
+   publication-kill-preload.cjs       # sync node:fs step counter, action injector & SIGKILL trigger
+   publication-kill-helpers.mjs       # isolated case/package builders (CHILD_LIMIT=4), step finders
+   publication-kill-publish.test.mjs  # 63-step project sweep + empty/vscode/omp/pi/republish/conflict
```

```mermaid
flowchart LR
  S1["stageOperation<br/>(stage/i)"] --> S2["stagedSnapshot<br/>(intended)"]
  S2 --> S3["writeProgress<br/>(progress/i.json)"]
  S3 --> S4["promoteOperation<br/>(backup -> replace/delete)"]
  S4 --> S5["sameSnapshot check<br/>(CAS_CONFLICT)"]
```

## Merge Risk Card

**Merge risk: medium**

**Alignment:** good ✅
- Implements every Phase 2 requirement within `allowed_files`: record-before-replace and empty delete staging (`src/distribution/publication.ts:191-202, 236-248, 635-648`), exact temp-file skip regex (`src/distribution/publication-recovery.ts:478-479`), unfinished-state project preflight skip (`src/distribution/publication.ts:854-882`), and deterministic step-counted kill tests (`tests/distribution/publication-kill-*.{cjs,mjs}`).
- Preserves frozen journal/marker/progress wire formats, package exports (`src/index.ts`, `src/distribution/index.ts` untouched), and Phase 1 locking (`src/filesystem/locking.ts` untouched); no drive-by edits.

**Impact:** medium 👀
- Modifies core transactional publication and recovery paths (`src/distribution/publication.ts`, `src/distribution/publication-recovery.ts`) governing file mutation and crash recovery across all 7 targets and both HOME/project scopes, though source delta is tightly contained (+23 net lines).
- Redundant `removePath(operation.destination)` after `removePath(stage/<i>)` on delete (`src/distribution/publication.ts:238-239`) slightly widens a pre-existing TOCTOU window where a concurrently created user file could be deleted; `stagedSnapshot` (`:199-202`) does not cross-check `operation.intendedHash` prior to `writeProgress`.

**Verification:** decent 👀
- Directly observed: `npm run build` (exit 0) and `npm run lint` (exit 0, echo-only per `docs/code-standards.md`). Independent tester report (`plans/reports/tester-261223-publish-recovery-phase-02.md`) on exact head `96da82e6dac02d3a522ea8a14286e50f8be05453`: `npm run test:primitives` 42/42 (exit 0), `node --test tests/distribution/publication-kill-publish.test.mjs` 87/87 × 3 (exit 0, 104s–138s), `npm run test:publication` 235/235 (exit 0, 648s), real `~/.local/state/evcrate` unchanged.
- Coverage gaps: no test (new or existing) checks refusal of unknown non-`.tmp` entries in `progress/` (`src/distribution/publication-recovery.ts:479-481`); no test hits post-replacement `CAS_CONFLICT` (`src/distribution/publication.ts:248`, as `publication-kill-publish.test.mjs:171-182` triggers `backupDestination` at `:213`); pre-fix failures on base SHA `8fed24227e39d75d72990916814f86ba7acc75a1` were not independently re-run.

**Rollback cost:** low ✅
- Pure two-way door: reverting commit `96da82e6dac02d3a522ea8a14286e50f8be05453` cleanly undoes 23 net source lines and 3 standalone test files.
- Zero on-disk schema or format changes: journals, markers, and progress files written by this phase remain readable by older EVCrate versions (`plan.md:35`), which ignore `stage/`.

**Error detection:** decent 👀
- Core fail-closed checks surface mismatches as structured `ControlPlaneError`s without swallowing failures (`src/distribution/publication.ts:210-214, 232, 248, 635, 651`; `src/distribution/publication-recovery.ts:479-506`).
- Gaps: `removePath(operation.destination)` (`publication.ts:239`) can remove a raced user file before `:248` detects it; `stagedSnapshot` (`:199-202`) defers `intendedHash` verification until after `writeProgress` (`:651`), risking an invalid progress record on stage tampering; `hasUnfinishedPublication` (`:858`) leaves non-`ENOENT` `lstatSync` errors unmapped to `ControlPlaneError`.

## Evidence Table

| Category | Evidence | Status / Gap |
|---|---|---|
| Alignment | `plans/261223-1745-publish-recovery/phase-02-publish-order-and-kill-tests.md:32-67`; `git diff --stat 8fed2422...96da82e6` (5 allowed files only) | Verified; post-rename `CAS_CONFLICT` matches `phase-02:34` (minor tension with `plan.md:34`) |
| Impact | `src/distribution/publication.ts:191-202,224-249,635-651,854-882`; `src/distribution/publication-recovery.ts:477-481`; `src/distribution/publication-plan.ts:473,514,597` | Sensitive mutation/recovery paths; delete `removePath` TOCTOU (`:239`) and missing `intendedHash` check in `stagedSnapshot` (`:199-202`) |
| Verification | `npm run build` (exit 0); `npm run lint` (exit 0); `plans/reports/tester-261223-publish-recovery-phase-02.md` (`test:primitives` 42/42, kill suite 87/87 × 3, `test:publication` 235/235, all exit 0) | Gaps: no negative `progress/` unknown-name test; `:248` `CAS_CONFLICT` path untested; pre-fix base failures not re-run |
| Rollback cost | `git log --oneline 8fed2422..96da82e6` (1 commit); zero wire-format changes in `publication.ts` / `publication-recovery.ts` | Two-way door; older versions read state unchanged |
| Error detection | `publication.ts:210-214,232,239,248,651,858`; `publication-recovery.ts:479-506` | Gaps at `:239` (silent delete race), `:199-202` (deferred `intendedHash` check), `:858` (unwrapped `lstatSync`) |

## Unresolved Questions

1. Should `src/distribution/publication.ts:248` (`CAS_CONFLICT` per `phase-02:34`) and `:651` (`PUBLICATION_FAILED` in `assertIntended`) be reconciled, and is the `:248` error-code shift accepted under `plan.md:34`?
2. Should the pre-fix failure checks against base SHA `8fed24227e39d75d72990916814f86ba7acc75a1` be accepted on implementer report + code inspection, or re-run before moving to Phase 3?
