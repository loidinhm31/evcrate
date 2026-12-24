# Code Review (Round 2): publish-recovery Phase 02 (`publish-record-first`)

## Scope

- **Base SHA:** `8fed24227e39d75d72990916814f86ba7acc75a1`
- **Round-1 SHA:** `96da82e6dac02d3a522ea8a14286e50f8be05453`
- **Head SHA:** `a0ba19d4de06c311a34c8c53ee648c02a85dcdcf` (branch `feat/publish-recovery`)
- **Full Phase 2 diff (`8fed2422..a0ba19d4`):** 5 files changed, 602 insertions(+), 18 deletions(-)
- **Fixes-only diff (`96da82e6..a0ba19d4`):** 4 files changed, 97 insertions(+), 27 deletions(-)
- **Files reviewed (diff):**
  - `src/distribution/publication.ts` (+47 / -15 vs base; +10 / -1 vs round 1; 986 lines)
  - `src/distribution/publication-recovery.ts` (+2 / -0 vs base; unchanged vs round 1; 1354 lines)
  - `tests/distribution/publication-kill-preload.cjs` (+82 new; +14 / -5 vs round 1)
  - `tests/distribution/publication-kill-helpers.mjs` (+242 new; +10 / -3 vs round 1)
  - `tests/distribution/publication-kill-publish.test.mjs` (+232 new; +63 / -18 vs round 1)
- **Supporting context inspected (read-only):** `README.md`, `docs/code-standards.md`, `plans/261223-1745-publish-recovery/plan.md`, `phase-02-publish-order-and-kill-tests.md`, `phase-05-person-changed-files.md`, `reference-kill-points.md`, `plans/reports/tester-261223-publish-recovery-phase-02-2.md`, Round-1 review and tester reports, `src/distribution/publication-plan.ts`, `src/distribution/publication-inventory.ts`, `src/filesystem/atomic.ts`.
- **Direct checks run:** `npm run build` (exit 0), `npm run lint` (exit 0; echo-only per `docs/code-standards.md:10`).
- **Independent test evidence (`tester-261223-publish-recovery-phase-02-2.md` on `a0ba19d4`):** `npm run test:primitives` (42/42, exit 0), `node --test tests/distribution/publication-kill-publish.test.mjs` (94/94 × 3 runs, 110–156s, exit 0), `npm run test:publication` (242/242, exit 0), real `~/.local/state/evcrate` (93 files, identical SHA-256 before/after).
- **Updated plans:** None (plan files out of scope).

## Overall Assessment

**Score: 9.5 / 10**

All four Round-1 warnings (W1–W4) are cleanly resolved with zero new Critical or Warning defects and zero regressions to user-file safety. Net source delta is minimal (+49 / -15 across two files), wire formats / exports / CLI contracts / Phase 1 locks are untouched, and every W1–W4 fix now has a targeted passing test alongside the 63-step project-upgrade kill sweep and full `test:publication` suite. One minor test-hardening suggestion (`[S5]`) is noted for the new `actionAt`/`actionAfter` tests.

## Round-1 Warnings Disposition (W1–W4)

| ID | Status | Evidence & Verification |
|---|---|---|
| **W1** | **Resolved** | Redundant `removePath(operation.destination)` removed (`src/distribution/publication.ts:242-244`); verified all 3 `action: 'delete'` producers (`src/distribution/publication-plan.ts:477, 518, 600`) guarantee `beforeSnapshot.present === true`, so `backupDestination` already removes `destination`. Covered by `created again during its delete` (`tests/distribution/publication-kill-publish.test.mjs:220-231`): yields `CAS_CONFLICT`, keeps person's file. No new defect. |
| **W2** | **Resolved** | `stagedSnapshot` now checks `!staged.present || staged.kind !== 'file' || staged.hash !== operation.intendedHash` -> `fail()` (`PUBLICATION_FAILED`) before `writeProgress` (`src/distribution/publication.ts:202-207`). Covered for both `promotionStarted === false` (`UPDATED` -> `restoreNoPromotion`) and `promotionStarted === true` (`CREATED` -> `recoverPublicationUnlocked`) in `a staged file damaged before its record undoes the publish` (`tests/distribution/publication-kill-publish.test.mjs:174-191`). No new defect. |
| **W3** | **Resolved** | `recovery refuses unknown names in progress/` (`tests/distribution/publication-kill-publish.test.mjs:193-212`) tests 9 single-part mutations of `^\.[0-9]+\.json\.[0-9]+\.[a-f0-9]{16}\.tmp$` (`src/distribution/publication-recovery.ts:479`), asserting `RECOVERY_FAILED` + unchanged tree for each, then confirms a valid temp name recovers. No new defect. |
| **W4** | **Resolved** | Post-replacement `CAS_CONFLICT` (`src/distribution/publication.ts:253`) is now directly exercised by `changed right after its replacement` (`actionAfter: placeStep`, `tests/distribution/publication-kill-publish.test.mjs:219-231`), asserting `CAS_CONFLICT` and person's bytes. (Post-loop `assertIntended` error code stays settled on record.) No new defect. |

*Previously recorded (not re-raised):* Round-1 S1–S4, post-loop `assertIntended` error code (`publication.ts:654`), mid-recursive-removal kills, and pre-Phase-2 base failure re-runs.

## Show-Me Visual

```diff
# Per-file promotion (src/distribution/publication.ts:192-254, 639-652)
  assertBefore(op)
- stageOperation(op)                      # skipped for delete
- promotionStarted = true
- intended = promoteOperation(op)         # backup -> rename/removePath(dest) -> assertIntended
- writeProgress(index, intended)          # KILL BEFORE HERE => mutated file, no record (STUCK)
+ stageOperation(op)                      # delete also writes empty stage/<i>
+ intended = stagedSnapshot(op)           # { present: false } for delete; verifies intendedHash [W2]
+ promotionStarted = true
+ writeProgress(index, intended)          # written BEFORE destination mutation
+ promoteOperation(op, intended)          # assertBefore -> backup -> rename (or unlink stage/<i> only [W1]) -> sameSnapshot (CAS_CONFLICT) [W4]

# Recovery progress scan (src/distribution/publication-recovery.ts:477-481)
  for name of readdirSync(progressRoot):
+   if /^\.[0-9]+\.json\.[0-9]+\.[a-f0-9]{16}\.tmp$/u.test(name): continue   # 9 bad names tested [W3]
    if !/^([0-9]+)\.json$/u.test(name): fail('RECOVERY_FAILED')

# Project apply preflight (src/distribution/publication.ts:857-885)
- earlyPlans + preflightTransaction       # failed against promoting marker before recovery
+ if !hasUnfinishedPublication(projectState, earlyMarker):
+   earlyPlans + preflightTransaction
  withPublishLock -> recoverAndMigrateProjectStateUnlocked -> plan -> applyTransaction(preflight)
```

```mermaid
flowchart LR
  A["assertBefore(op)"] --> B["stageOperation<br/>(delete writes empty stage/i)"]
  B --> C["stagedSnapshot(stage/i)<br/>checks intendedHash"]
  C --> D["writeProgress(progress/i.json)"]
  D --> E["promoteOperation:<br/>assertBefore -> backupDestination"]
  E --> F{"op.content !== null?"}
  F -- yes --> G["rename stage/i -> dest"]
  F -- no (delete) --> H["removePath(stage/i)<br/>(dest already moved to backups/)"]
  G --> I["sameSnapshot(dest, intended)<br/>else CAS_CONFLICT"]
  H --> I
```

## Critical Issues

None.

## Warnings

None.

## Suggestions (Low)

1. **[S5] Verify `describeStep` on injected `actionAt`/`actionAfter` steps in the new race tests** — `tests/distribution/publication-kill-publish.test.mjs:180-183, 218-229`
   - **Failure scenario:** Unlike `killedUpgrade` (`:47-50`), neither `a staged file damaged before its record undoes the publish` nor `a file the person writes during a publish is kept` asserts that `describeStep(item, result.steps[step - 1])` matches the reference step. For `created again during its delete` (`:220`), `DELETED` is the third mutating file (`UPDATED`, `CREATED`, `DELETED`); if a future change shifted step counts so `actionAfter` fired after `CREATED`'s record and before `DELETED`'s stage, the last `(stage|progress)` rename pair (`:224-228`) would match `CREATED`, `assertBefore(DELETED)` would still throw `CAS_CONFLICT` while keeping the person's bytes, and the subtest would pass without testing the post-backup delete window. Similarly at `:181-182`, confirming `result.steps[step - 1]` is `stage/<N>` guards `paths[1]` against step drift.

## Context Pack Points Judged

| # | Reported Point | Verdict / Severity | Reasoning & Evidence |
|---|---|---|---|
| 1 | **Implementer:** After W1 or W4 conflict, recovery refuses person's file until Phase 5; is Phase 2–5 state worse than base for person's files? | **Dismissed (Not worse; strictly better for W1)** | **W1 (`created again during its delete`):** HEAD stops at `CAS_CONFLICT` (`publication.ts:253`) keeping person's file; recovery (`publication-recovery.ts:1324-1325`) sees `matchesIntended === false` (`!current.present` is false) and `same(current, before) === false` (old inode still held by `backups/<i>`), failing closed with `RECOVERY_FAILED` without touching person's file. Base called `removePath(destination)` right after `backupDestination`, **silently deleting** person's file in that window. **W4 (`changed right after its replacement`):** HEAD fails closed at `publication.ts:253` (`CAS_CONFLICT`, keeping person's file); recovery (`publication-recovery.ts:1324-1325` for update, `:1337-1338` for create) sees `same(current, intended) === false` (hash/size or inode changed) and `same(current, before) === false`, failing closed with `RECOVERY_FAILED` without touching person's file. Base failed at `assertIntended` (`PUBLICATION_FAILED`) before `writeProgress`, then failed recovery at `publication-recovery.ts:1306` (`RECOVERY_FAILED` -> `ROLLBACK_FAILED`) with the same fail-closed preservation. |
| 2 | **Implementer:** Staged file damaged after its record but before replacement still ends in a conflict that recovery refuses | **Dismissed (Low / non-blocking; no regression vs base)** | Confirmed by code trace: `writeProgress` records valid `intended` (`publication.ts:648`); if `stage/<i>` is corrupted before `renameSync` (`:241`), `sameSnapshot` (`:253`) throws `CAS_CONFLICT` and recovery (`publication-recovery.ts:1325, 1338`) sees `!matchesIntended` -> `RECOVERY_FAILED` (fails closed). Base behaved identically (`assertIntended` -> `PUBLICATION_FAILED` -> recovery `:1306` `RECOVERY_FAILED` -> `ROLLBACK_FAILED`). Damage before `writeProgress` is now strictly better than base (clean undo via `stagedSnapshot`, tested at `:174-191`). Re-hashing `stage/<i>` again before `renameSync` would double per-file hashing cost for an adversarial workspace-tampering race that still cannot eliminate the final syscall gap. |
| 3 | **Implementer & Tester:** For update/create, a file the person creates just before the final rename is overwritten; does plan accept it, did base have it, Phase 5 test or stated limit? | **Dismissed for Phase 2 (Pre-existing POSIX limit; owner decision on Phase 5)** | **(a) Plan accepts it:** Yes — `plans/261223-1745-publish-recovery/phase-05-person-changed-files.md:98` states explicitly: *"A very small gap between check and rename remains, as in publish itself."* **(b) Base had the same gap:** Yes, identical — base `publication.ts:224-230` ran `assertBefore` -> `backupDestination` -> `ensureDestinationParent` -> `renameSync(stage/<i>, destination)`, which on POSIX unconditionally replaces any file created at `destination` before `renameSync` (for `create`, after `assertBefore`; for `update`, after `backupDestination`). Phase 2 did not widen it inside `promoteOperation`. **(c) Phase 5 test vs stated limit:** Recommend **keep as stated limit** (no Phase 5 test). Phase 5 covers post-kill recovery, not `renameSync` replacement semantics; a test asserting overwrite would pin data loss, while closing it requires redesigning `promoteOperation` (e.g., `linkSync` + `unlinkSync`, with filesystem/hardlink/Windows caveats outside `plan.md`). Owner decides. |
| 4 | **Implementer:** Harness adds `actionAfter` passing `paths`; existing conflict test became first subtest of wider test; any earlier assertion lost? | **Dismissed (Verified; zero assertions lost)** | Diff `96da82e6..a0ba19d4` inspected line-by-line. `publication-kill-preload.cjs:26-48` cleanly resets `nested = false` in `finally` before running `actionAfter` with unwrapped `real` fs and step `paths`; `publication-kill-helpers.mjs:127-143, 226-230` adds `actionAfter` and `stageStep`. In `publication-kill-publish.test.mjs:214-231`, first subtest keeps `actionAt: backupStep`, `errorCode === 'CAS_CONFLICT'`, file-content check, and `assertPersonFiles`, and **strengthens** the progress check from "any `progress/N.json` rename" to matching `stage/<N>` immediately followed by `progress/<N>.json` for the same `<N>` (non-vacuous: `undefined` throws). Zero assertions lost. |
| 5 | **Tester:** Items marked not checked in second test report (`tester-261223-publish-recovery-phase-02-2.md:67-73`) — does each matter before Phase 2 acceptance? | **Dismissed (None blocks Phase 2 acceptance)** | (a) **Pre-Phase-2 base failures:** settled on record per Context Pack. (b) **W1–W4 red-before-fix on `96da82e6`:** does not block — static trace directly proves red on `96da82e6` (W1 deleted dest at `:239`; W2 wrote bad `intended.hash` causing `ROLLBACK_FAILED` at `publication-recovery.ts:501`; W3 tests 9 invalid + 1 valid regex cases directly; W4 covers existing `:253`). (c) **4-child process-count sampling:** does not block — structurally bounded by `CHILD_LIMIT = 4`, `forEachLimited`, sequential top-level `test()`, `{ concurrency: CHILD_LIMIT }`, and sequential `await` inside subtests. (d) **Recovery after W1/W4 conflict & post-record staged damage:** does not block — explicitly Phase 5 scope (`phase-02:79`); fail-closed verified by code read. (e) **Power-cut fsync order (`EVCRATE_DISABLE_FSYNC=1`):** does not block — out of scope (`plan.md:41`). (f) **`npm run lint` & typecheck beyond `npm run build`:** does not block — both `npm run build` (strict `tsc`) and `npm run lint` (echo-only) run directly here (exit 0). (g) **Phases 1, 3–7 & other kill test files:** out of scope for Phase 2. |

## Positive Observations

- W1–W4 fixes are surgical (+10/-1 source lines in `publication.ts`) and directly close every concrete gap raised in Round 1.
- Testing both `UPDATED` and `CREATED` in `a staged file damaged before its record undoes the publish` cleanly covers both rollback branches (`restoreNoPromotion` and `recoverPublicationUnlocked`).
- The 9-case negative + 1-case positive `progress/` test exercises every token and anchor of the strict temp-record regex.
- Zero frozen-interface drift, zero real-HOME/state touches, zero flakiness across 4 runs of the 94-test kill file and full 242-test `test:publication`.

## Merge Risk Summary

Full assessment in `plans/reports/merge-risk-261223-publish-recovery-phase-02-2.md`.

- **Overall risk:** **low**
- **Alignment:** good ✅
- **Impact:** medium 👀
- **Verification:** good ✅
- **Rollback cost:** low ✅
- **Error detection:** good ✅

## Unresolved Questions

1. **Owner decision (Point 3):** Should the pre-existing POSIX `renameSync` overwrite window (`src/distribution/publication.ts:237-241`, where a file the person creates between `assertBefore`/`backupDestination` and final `renameSync` is overwritten for update/create) stay a stated limit (already noted in `phase-05-person-changed-files.md:98`) or be scheduled for a test/redesign in Phase 5 or later?
