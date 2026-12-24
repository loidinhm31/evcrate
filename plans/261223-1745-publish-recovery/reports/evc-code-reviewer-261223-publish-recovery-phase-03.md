# Code Review: Publish Recovery Phase 3 (Stuck Installs & Restartable Recovery)

**Score:** 8.5 / 10
**Base SHA:** `a0ba19d4de06c311a34c8c53ee648c02a85dcdcf`
**Head SHA:** `1b3cc502e6ab33394471ba211f565a6d23b49449` (branch `feat/publish-recovery`)
**Plan / Phase:** [plan.md](../../261223-1745-publish-recovery/plan.md), [phase-03-stuck-installs-and-restart.md](../../261223-1745-publish-recovery/phase-03-stuck-installs-and-restart.md), [reference-kill-points.md](../../261223-1745-publish-recovery/reference-kill-points.md) (B, C, E)
**Companion Merge-Risk Report:** [merge-risk-261223-publish-recovery-phase-03.md](./merge-risk-261223-publish-recovery-phase-03.md)

---

## Scope & Reviewed Files

Diff stats (`git diff --stat a0ba19d4de06c311a34c8c53ee648c02a85dcdcf 1b3cc502e6ab33394471ba211f565a6d23b49449`): 7 files changed, 1247 insertions(+), 64 deletions(-).

- [src/distribution/publication-recovery-evidence.ts](../../../src/distribution/publication-recovery-evidence.ts) (new, 147 LOC)
- [src/distribution/publication-set-aside.ts](../../../src/distribution/publication-set-aside.ts) (new, 154 LOC)
- [src/distribution/publication-recovery.ts](../../../src/distribution/publication-recovery.ts) (modified, 1376 LOC; +77/-55)
- [src/distribution/publication.ts](../../../src/distribution/publication.ts) (modified, 988 LOC; +4/-2)
- [tests/distribution/publication-kill-helpers.mjs](../../../tests/distribution/publication-kill-helpers.mjs) (modified, 333 LOC; +114/-7)
- [tests/distribution/publication-kill-stuck.test.mjs](../../../tests/distribution/publication-kill-stuck.test.mjs) (new, 363 LOC)
- [tests/distribution/publication-kill-recovery.test.mjs](../../../tests/distribution/publication-kill-recovery.test.mjs) (new, 404 LOC)

Context & unchanged contracts inspected: `README.md`, `docs/code-standards.md`, `src/index.ts`, `src/distribution/index.ts`, `src/filesystem/paths.ts`, `src/filesystem/atomic.ts`, `src/filesystem/hashing.ts`, `src/filesystem/locking.ts`, `src/distribution/publication-inventory.ts`, `tests/distribution/publication-kill-preload.cjs`, `tests/distribution/publication-recovery.test.mjs`, and [tester-261223-publish-recovery-phase-03.md](./tester-261223-publish-recovery-phase-03.md).
Build verified directly: `npm run build` exited 0; `git status --porcelain` clean of tracked changes.

---

## Visual Overview (`show-me`)

```mermaid
flowchart TD
    R["recoverPublicationUnlocked"] --> J{Journal present?}
    J -- No --> M{"v2/v3 promoting marker & workspace gone?"}
    M -- Yes --> CM["clearPromotingMarker -> write recovered marker"]
    M -- No --> E1["Existing no-journal checks / none"]

    J -- Yes --> C1["Root, scope, symlink checks"]
    C1 --> OCL{"onlyCleanupLeft?\n(exact recoveredMarker + all records done)"}
    OCL -- Yes --> WI1["Check workspace identity if present"] --> FR1["finishRollback: clearPartialCopy + rm workspace + unlink journal"]

    OCL -- No --> PM{"isPreviousMarker?"}
    PM -- No --> AM1["assertMarkerMatches"]
    PM -- Yes --> WP
    AM1 --> WP["workspacePresent + assertWorkspaceIdentity + assertPromotionEvidence"]
    WP --> NR{"(previousMarker || isPromotingMarker)\n&& nothingReplaced?"}
    NR -- Yes --> WM["Write recoveredMarker unless previousMarker"] --> FR2["finishRollback"]

    NR -- No --> AM2["if previousMarker -> assertMarkerMatches"]
    AM2 --> LOOP["Operation loop"]
    LOOP --> U{"Unrecorded file\n(promoted=false, current.present)?"}
    U -- Yes --> CUF["clearUnrecordedFile\n(v2+, promoting, stage/ real dir, stage/i gone)"]
    CUF -- "before.present & backup matches" --> RU1["removeUnchanged + renameSync backup"]
    CUF -- "no before (create)" --> MA["moveAside -> recovered/at-recovery/<path>"]
    LOOP --> REC["Recorded update/delete:\nverify backup -> removeUnchanged -> rm progress/i.json -> renameSync backup"]
    REC --> DONE["writeReleaseMarker -> finishRollback"]
```

```diff
 restoreNoPromotion (src/distribution/publication.ts:503-513)
-  removePath(transactionRoot)
-  removePath(journal)
   restore or remove previousMarker + syncDirectory(stateRoot)
+  removePath(transactionRoot)
+  removePath(journal)             # journal removed last in every path
+  syncDirectory(stateRoot)
```

---

## Overall Assessment

Solid, disciplined implementation of Phase 3. Crash-consistency invariants are well-designed: both new source modules stay under the 200-line limit (`147` and `154` LOC), frozen interfaces (CLI flags/output/exit codes, package exports in `src/index.ts`/`src/distribution/index.ts`, journal/marker/progress schemas, Phase 1 locking, Phase 2 publish order, and `publication-recovery.test.mjs:472`) are untouched, and every path removes the journal last. Person-owned files are never deleted without proof: unrecorded creates are moved (not deleted) into a `0700` `recovered` folder without overwriting existing files, and recorded updates verify backup integrity before touching the destination and remove `progress/<i>.json` before `renameSync(backup, destination)`.

No critical or data-loss issues were found. Four warnings (two defense-in-depth hardening gaps in `publication-set-aside.ts`, one unisolated v1 test guard, and recovery-test wall time) and five suggestions follow.

---

## Critical Issues

None.

---

## Warnings

### W1. Missing ancestor symlink guard before mutations in `publication-set-aside.ts`
- **Location:** [publication-set-aside.ts:42-64](../../../src/distribution/publication-set-aside.ts#L42-L64), [:109-111](../../../src/distribution/publication-set-aside.ts#L109-L111), [:142-144](../../../src/distribution/publication-set-aside.ts#L142-L144)
- **Problem:** `openFolder`, `removePartial`, and `clearPartialCopy` only check `assertRealDirectory(folder)` (leaf `lstatSync`), not `assertNoSymlinkAncestors(folder)`. In `moveAside` and `copyAside`, `openFolder(folder)` and `removePartial(folder)` run *before* `findVersion` -> `containedPath` (`:79`), which is the first place `assertNoSymlinkAncestors(folder)` runs; `clearPartialCopy` never checks ancestors at all.
- **Concrete failure scenario:** If an ancestor above `folder` is a symlink (via a direct call to `clearPartialCopy`/`moveAside`/`copyAside`, or an ancestor swapped mid-recovery after the initial root checks at `publication-recovery.ts:559,1265`), `openFolder` executes `mkdirSync(folder, { mode: 0o700 })` creating a directory through the symlink and `removePartial` unlinks `.partial` through the symlink before `findVersion` catches it (and `clearPartialCopy` silently succeeds through the symlink).
- **Fix:** Call `assertNoSymlinkAncestors(folder)` at the entry of `openFolder` and `clearPartialCopy`, and add an ancestor-symlink test in `publication-kill-stuck.test.mjs`.

### W2. `moveAside` / `place` does not re-verify `source` after `findVersion` or check regular-file type before `unlinkSync`
- **Location:** [publication-set-aside.ts:88-102](../../../src/distribution/publication-set-aside.ts#L88-L102), [:105-123](../../../src/distribution/publication-set-aside.ts#L105-L123)
- **Problem:** Between `hash = hashOf(source)` (`:108`) and `place(source, target)` (`:118`), `moveAside` runs `openFolder`, `removePartial`, `findVersion` (potentially reading/hashing up to 100 existing saved files), and `createParents`. Unlike `copyAside` (`:149`), `moveAside` does not re-verify `assertRegularFile(source)` or `hashOf(source) === hash` before `place`, and `place` (`:99-102`) checks `linked.ino === current.ino && linked.dev === current.dev` without checking `linked.isFile() && !linked.isSymbolicLink()`. Additionally, no test verifies mid-recovery edits before `removeUnchanged`/`renameSync`.
- **Concrete failure scenario:** (1) If the person edits `source` while `findVersion` hashes existing saved files, `moveAside` hard-links and unlinks their newly edited file out of the working tree into `recovered/` instead of refusing (the file is preserved in `recovered/`, not deleted, so no data loss, but moved out of place despite no longer matching `intendedHash`). (2) If `source` is replaced with a symlink in that window, Linux `linkSync` hard-links the symlink itself into `target`, `linked.ino === current.ino` passes, `unlinkSync(source)` removes it, and `recovered/` now holds a symlink that causes subsequent recoveries on that path to fail with `PATH_UNSAFE`.
- **Fix:** Re-check `assertRegularFile(source)` and `hashOf(source) === hash` immediately before `place(source, target)` in `moveAside`, verify `linked.isFile() && !linked.isSymbolicLink()` in `place` before `unlinkSync`, and add a test editing a destination right before `removeUnchanged`/`renameSync`.

### W3. Journal v1 refusal in `clearUnrecordedFile` is not isolated by any test
- **Location:** [publication-recovery-evidence.ts:51](../../../src/distribution/publication-recovery-evidence.ts#L51)
- **Problem:** `clearUnrecordedFile` rejects v1 journals via `journal.schema_version < 2`. Existing `tests/distribution/publication-recovery.test.mjs:472` tests a v1 journal with workspace identity, *without* a `stage/` folder, so line 54 (`stage/` missing) refuses it even if line 51's v1 guard were removed. No test in `publication-kill-stuck.test.mjs` has a v1 journal *with* workspace identity and `stage/` present.
- **Concrete failure scenario:** A future refactor dropping `journal.schema_version < 2` at `publication-recovery-evidence.ts:51` passes the full test suite and silently allows v1 journals into the unrecorded-file recovery/move-aside path, violating `plan.md:48` ("v1 keeps refusing").
- **Fix:** Add one refusal case in `publication-kill-stuck.test.mjs` with a v1 journal, valid workspace identity, real `stage/` directory, and matching content asserting `RECOVERY_FAILED`.

### W4. `publication-kill-recovery.test.mjs` exceeds the ~3-minute budget
- **Location:** [publication-kill-recovery.test.mjs:91-110](../../../tests/distribution/publication-kill-recovery.test.mjs#L91-L110), [:209-215](../../../tests/distribution/publication-kill-recovery.test.mjs#L209-L215)
- **Problem:** Independent tester runs measured `103 s`, `190 s`, and `211 s` for `publication-kill-recovery.test.mjs` (two runs above the ~180 s target) and `843 s` (14.0 min) for `npm run test:publication`. The four recovery sweeps spawn ~425 CLI processes (`85` steps × 5 spawns each) and the forged-marker loop (`:209`) runs 25 CLI spawns serially. (Note: simple directory cloning cannot replace `killedCase` because journals bind `workspace_inode` and home outputs embed case paths.)
- **Concrete failure scenario:** On contended CI runners, `publication-kill-recovery.test.mjs` can cross test/job timeouts or inflate PR feedback time.
- **Fix:** Exercise the 25 forged-marker cases (`:209`) in-process via `recoverPublicationUnlocked` (keeping one CLI check) or parallelize them with `CHILD_LIMIT`, and consider verifying post-recovery `publish v2` on representative sweep steps rather than every step where tree/marker/cleanliness already matched.

---

## Suggestions

### S1. Avoid reading/hashing arbitrary files when checking workspace absence for a `promoting` marker
- **Location:** [publication-recovery.ts:1230](../../../src/distribution/publication-recovery.ts#L1230)
- **Problem:** `if (publicationNode(cleared.workspaceRoot).present) fail();` invokes `readBoundedFile` (up to 16 MiB) if a regular file sits at `cleared.workspaceRoot`.
- **Concrete failure scenario:** Replacing the deleted workspace path with a >16 MiB or unreadable file throws raw `RangeError`/`EACCES` (`INTERNAL_ERROR`, exit 6) instead of `RECOVERY_FAILED` (exit 5), after needlessly reading up to 16 MiB.
- **Fix:** Call `assertNoSymlinkAncestors(cleared.workspaceRoot)` and check `lstatSync(cleared.workspaceRoot, { throwIfNoEntry: false }) !== undefined` (catching non-`ENOENT` errors as `RECOVERY_FAILED`).

### S2. Map non-`ENOENT` `lstatSync` errors in `clearUnrecordedFile` to `RECOVERY_FAILED`
- **Location:** [publication-recovery-evidence.ts:54-55](../../../src/distribution/publication-recovery-evidence.ts#L54-L55)
- **Problem:** `lstatSync(..., { throwIfNoEntry: false })` still throws on `EACCES`/`ENOTDIR`, which is uncaught in `clearUnrecordedFile` and `recoverPublicationUnlocked`.
- **Concrete failure scenario:** An unreadable `stage/` directory surfaces as `INTERNAL_ERROR` (exit 6) instead of `RECOVERY_FAILED` (exit 5).
- **Fix:** Wrap the two `lstatSync` probes in `try/catch` calling `fail()`.

### S3. Restrict v1 `status: 'none'` empty-marker acceptance in `isPreviousMarker` to `home` scope
- **Location:** [publication-recovery-evidence.ts:81](../../../src/distribution/publication-recovery-evidence.ts#L81)
- **Problem:** `const empty = marker === null || (marker.schema_version === 1 && marker.status === 'none');` accepts a Python v1 `none` marker in `project` scope too, where Python v1 markers never existed.
- **Concrete failure scenario:** A stray `{ schema_version: 1, status: 'none' }` file placed in a project state directory next to an unpromoted v4 journal with empty `previous_managed_paths` and intact destinations is accepted and left untouched instead of refused. (Zero data loss; mirrors `recoverAndMigrateProjectStateUnlocked:973`.)
- **Fix:** Gate on `journal.scope === 'home' && marker.schema_version === 1 && marker.status === 'none'`.

### S4. Add test coverage for `onlyCleanupLeft` preserving a home `harness` record
- **Location:** [publication-recovery.ts:1276-1283](../../../src/distribution/publication-recovery.ts#L1276-L1283), [publication-recovery-evidence.ts:65-69](../../../src/distribution/publication-recovery-evidence.ts#L65-L69)
- **Problem:** No test exercises restartable cleanup on a legacy v2/v3 home `logical_phase: 'shared'` journal when `release-marker.json` holds a `complete`/`recovered` (or forbidden `promoting`) `harness` record. (The code itself is verified sound.)
- **Concrete failure scenario:** A future refactor of `onlyCleanupLeft` or `v2Marker` could drop `preservedHarness` handling or accept a `promoting` harness record without failing tests.
- **Fix:** Add one positive (`complete` harness preserved) and one negative (`promoting` harness refused) test in `publication-kill-recovery.test.mjs`.

### S5. Assert stopped step descriptions in moved-file, copy/move, and undo sweeps
- **Location:** [publication-kill-stuck.test.mjs:210](../../../tests/distribution/publication-kill-stuck.test.mjs#L210), [:276](../../../tests/distribution/publication-kill-stuck.test.mjs#L276), [publication-kill-recovery.test.mjs:274](../../../tests/distribution/publication-kill-recovery.test.mjs#L274), [:296](../../../tests/distribution/publication-kill-recovery.test.mjs#L296)
- **Problem:** Unlike the main recovery sweep (`publication-kill-recovery.test.mjs:103`), these four sweeps assert `SIGKILL` only, not `describeStep(item, stopped.steps.at(-1))`.
- **Concrete failure scenario:** Future step-count drift between the reference run and a sweep case would kill at a different operation than expected without tripping an assertion.
- **Fix:** Assert `describeStep` matches the reference entry in those sweeps too.

---

## Judgment of Reported Points from Context Pack

| # | Reported Point | Verdict | Reasoning & Evidence |
|---|---|---|---|
| 1 | Implementer: `copyAside` and `before-publish` exist and are tested, no source caller until phase 5 | **Dismissed** | Explicitly specified in `phase-03-stuck-installs-and-restart.md:48-56`, Implementation Step #3, and Acceptance #6 (`publication-set-aside.ts:17,137-154`, `publication-kill-stuck.test.mjs:238-362`). Not speculative/YAGNI. |
| 2 | Implementer: `publication-recovery.ts` grew 1354 -> 1376 LOC (over 200-line limit; no plan split) | **Dismissed** | Pre-existing debt outside plan scope. Substantive new logic lives in `publication-recovery-evidence.ts` (147 LOC) and `publication-set-aside.ts` (154 LOC); +22 net lines in `publication-recovery.ts` are minimal wiring. |
| 3 | Tester: no test for journal v1 refusal in new evidence branch | **Warning (W3)** | `publication-recovery-evidence.ts:51` is masked in `publication-recovery.test.mjs:472` because that fixture omits `stage/` (caught at `:54`). Add one v1 + `stage/` refusal test. |
| 4 | Tester: no test for home `harness` record taken over when only clean-up is left | **Suggestion (S4)** | Code at `publication-recovery.ts:1276-1283` and `publication-recovery-evidence.ts:65-69` is sound (`isDone` enforced, `validatePublicationMarkerV2` checks roots); legacy v2/v3 `shared`-only path, worth adding positive/negative tests. |
| 5 | Tester: no test changes a file between last comparison and removal/rename; judge code for person's files | **Warning (W2)** | `removeUnchanged` (`:36-39`) and `publicationNode(destination).present` (`:1336,1356`) guard against edits between initial snapshot and removal/rename (leaving only the irreducible microsecond POSIX syscall window). However, `moveAside`/`place` (`publication-set-aside.ts:88-123`) has an avoidable gap across `findVersion`/`createParents` where an edited file is moved out of place or a swapped symlink could be hard-linked into `recovered/`. |
| 6 | Tester: folders above `recovered` not checked for links by any test; does code check them? | **Warning (W1)** | Production callers check `stateRoot`/`homeRoot` ancestors earlier (`publication-recovery.ts:559,1265`), but `publication-set-aside.ts` itself does **not** check ancestors before `openFolder`/`removePartial` (`:42-56`) or at all in `clearPartialCopy` (`:58-64`); `assertNoSymlinkAncestors` only runs later inside `findVersion` -> `containedPath` (`:79`). |
| 7 | Tester: undo, copy, and move sweeps prove kill by SIGKILL only, not stopped step | **Suggestion (S5)** | Fixtures are deterministic today, so no false passes observed, but adding `describeStep` checks (as in `publication-kill-recovery.test.mjs:103`) prevents silent drift. |
| 8 | Tester: `publication-kill-recovery.test.mjs` took 103–211 s vs ~3 min limit | **Warning (W4)** | Confirmed structural cause (~425 CLI spawns in sweeps + 25 serial CLI spawns in forged-marker loop `:209`). Exceeding the 3-minute target risks CI sluggishness/timeouts. |
| 9 | Tester: `assertMarkerMatches` now runs after previous-marker branch; any state accepted beyond phase file? | **Dismissed** (tiny nuance in **S3**) | Traced all branches of `publication-recovery.ts:1284-1297` & `publication-recovery-evidence.ts:76-114`: when `previousMarker` is false, `assertMarkerMatches` runs at original position (`:1285`); when `previousMarker` is true and `nothingReplaced` is false, it runs at `:1295` before any mutation; when both are true, `isPreviousMarker` + root/identity checks + `nothingReplaced` enforce every Phase 3 condition. Only tiny widening is v1 `status: 'none'` in project scope (**S3**), which carries no data-loss or tampering risk. |
| 10 | Tester: filesystem without hard links is only simulated | **Dismissed** | Patching `fs.linkSync` to `EPERM` (`publication-kill-stuck.test.mjs:239-242`) while running real `renameSync` and real `SIGKILL` sweeps is the right pragmatic approach on unprivileged Linux CI without root/FUSE mounts. |

---

## Merge Risk Summary

See full report in [merge-risk-261223-publish-recovery-phase-03.md](./merge-risk-261223-publish-recovery-phase-03.md).

**Merge risk: medium**

- **Alignment:** good ✅
- **Impact:** medium 👀
- **Verification:** decent 👀
- **Rollback cost:** low ✅
- **Error detection:** good ✅

---

## Positive Observations

- Clean extraction into two focused modules (`publication-recovery-evidence.ts` 147 LOC, `publication-set-aside.ts` 154 LOC), honoring YAGNI/KISS/DRY and keeping `publication-recovery.ts` changes minimal.
- Excellent crash-consistency discipline: `removeUnchanged` -> remove `progress/<i>.json` -> `renameSync(backup, destination)`; `writePartial` using `O_CREAT | O_EXCL | O_WRONLY | O_NOFOLLOW`, `fchmodSync` masked to `0o777`, `fsyncSync`, hash re-check, and inode-verified `linkSync` + `unlinkSync`.
- Decision by `before.present` rather than action name cleanly supports `pi` (`merge-create`/`merge-update`) alongside all other harnesses.
- Real `SIGKILL` sweeps across both `project` and `home` scopes, plus thorough field-by-field marker tampering assertions (`publication-kill-recovery.test.mjs:176-217`).
- Table B step 5 (empty lock) is structurally eliminated by Phase 1's temp-file + `linkSync` protocol (`src/filesystem/locking.ts:109-127`), with all 4 lock steps swept and pre-existing empty locks covered by `distribution-primitives.test.mjs:284`.

---

## Unresolved Questions

- None. (W1–W4 are actionable recommendations for the coordinator/owner to decide whether to fix before merging Phase 3 or carry into Phase 4/5.)
