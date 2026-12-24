# Code Review: publish-recovery Phase 02 (`publish-record-first`)

## Scope

- **Base SHA:** `8fed24227e39d75d72990916814f86ba7acc75a1`
- **Head SHA:** `96da82e6dac02d3a522ea8a14286e50f8be05453` (branch `feat/publish-recovery`)
- **Diff stat:** 5 files changed, 531 insertions(+), 17 deletions(-)
- **Files reviewed (diff):**
  - `src/distribution/publication.ts` (+47 / -15; 981 lines, base 960)
  - `src/distribution/publication-recovery.ts` (+2 / -0; 1354 lines, base 1352)
  - `tests/distribution/publication-kill-preload.cjs` (+73, new)
  - `tests/distribution/publication-kill-helpers.mjs` (+235, new)
  - `tests/distribution/publication-kill-publish.test.mjs` (+183, new)
- **Supporting context inspected (read-only):** `README.md`, `docs/code-standards.md`, `plans/261223-1745-publish-recovery/plan.md`, `phase-02-publish-order-and-kill-tests.md`, `reference-kill-points.md`, `plans/reports/tester-261223-publish-recovery-phase-02.md`, `src/distribution/publication-plan.ts`, `src/distribution/publication-inventory.ts`, `src/distribution/index.ts`, `src/index.ts`, `src/filesystem/atomic.ts`, `src/filesystem/locking.ts`, `tests/distribution/publication-apply.test.mjs`, `tests/distribution/publication-recovery.test.mjs`, `tests/distribution/publication-phase08-prune-and-upgrade.test.mjs`.
- **Direct checks run:** `npm run build` (exit 0), `npm run lint` (exit 0; echo-only per `docs/code-standards.md`). Test evidence cited from independent `tester-261223-publish-recovery-phase-02.md` on the same head SHA (`npm run test:primitives` 42/42, `publication-kill-publish.test.mjs` 87/87 × 3, `npm run test:publication` 235/235).
- **Updated plans:** None (read-only review; plan files out of scope).

## Overall Assessment

**Score: 8.5 / 10**

Clean, minimal implementation (+23 source lines) delivering record-before-replace promotion, empty-file delete staging, strict `.tmp` progress filtering, unfinished-state early-check bypass for project scope, and a deterministic step-counted SIGKILL harness. Frozen wire formats, exported symbols, CLI contracts, and Phase 1 lock semantics remain intact. Zero Critical findings and zero regressions to user-file safety between Phase 2 and Phase 5. Four Warnings (redundant delete `removePath` TOCTOU window, unvalidated staged hash prior to `writeProgress`, missing negative test for unknown `progress/` filenames, and untested post-rename `CAS_CONFLICT` / unverified pre-fix failures) and four Low suggestions are documented below.

## Show-Me Visual

```diff
# Per-file promotion (src/distribution/publication.ts:635-648)
  assertBefore(op)
- stageOperation(op)                      # skipped for delete
- promotionStarted = true
- intended = promoteOperation(op)         # backup -> rename/delete -> assertIntended (PUBLICATION_FAILED)
- writeProgress(index, intended)          # KILL BEFORE HERE => mutated file, no record (STUCK)
+ stageOperation(op)                      # delete also stages empty stage/<i>
+ intended = stagedSnapshot(op)           # { present: false } for delete; stage/<i> snapshot otherwise
+ promotionStarted = true
+ writeProgress(index, intended)          # fsynced BEFORE any destination mutation
+ promoteOperation(op, intended)          # assertBefore -> backup -> rename (or unlink stage/<i> + dest) -> sameSnapshot (CAS_CONFLICT)

# Recovery progress scan (src/distribution/publication-recovery.ts:477-481)
  for name of readdirSync(progressRoot):
+   if /^\.[0-9]+\.json\.[0-9]+\.[a-f0-9]{16}\.tmp$/u.test(name): continue
    if !/^([0-9]+)\.json$/u.test(name): fail('RECOVERY_FAILED')

# Project apply preflight (src/distribution/publication.ts:854-882)
- earlyPlans + preflightTransaction       # ran against promoting marker before lock/recovery
+ if !hasUnfinishedPublication(projectState, earlyMarker):
+   earlyPlans + preflightTransaction
  withPublishLock -> recoverAndMigrateProjectStateUnlocked -> plan -> applyTransaction(preflight)
```

```mermaid
flowchart LR
  A["assertBefore(op)"] --> B["stageOperation<br/>(delete writes empty stage/i)"]
  B --> C["stagedSnapshot(stage/i)"]
  C --> D["writeProgress(progress/i.json)<br/>fsync file + dir"]
  D --> E["promoteOperation:<br/>assertBefore -> backupDestination"]
  E --> F{"op.content !== null?"}
  F -- yes --> G["rename stage/i -> dest"]
  F -- no (delete) --> H["removePath(stage/i)<br/>removePath(dest) [W1]"]
  G --> I["sameSnapshot(dest, intended)<br/>else CAS_CONFLICT [W4]"]
  H --> I
```

## Critical Issues

None.

## Warnings (Medium)

1. **[W1] Redundant `removePath(operation.destination)` on delete widens silent user-file deletion window** — `src/distribution/publication.ts:237-239`
   - **Failure scenario:** All `action === 'delete'` operations have `beforeSnapshot.present === true` (`src/distribution/publication-plan.ts:473,514,597`), so `backupDestination` (`publication.ts:204-219`) has already renamed `operation.destination` to `backups/<i>`. Inserting `removePath(join(transaction, 'stage', String(index)))` at `:238` before `removePath(operation.destination)` at `:239` slightly widens a pre-existing TOCTOU window: if the user creates a new file at `operation.destination` right after `backupDestination`, `:239` silently deletes the user's file instead of letting `:248` (`!sameSnapshot(..., { present: false })`) fail closed with `CAS_CONFLICT`.
   - **Fix:** Remove `removePath(operation.destination)` at `:239` (or guard it with `if (backup === null) removePath(operation.destination);`) so `:248` catches any newly created destination file.

2. **[W2] `stagedSnapshot` does not verify `operation.intendedHash` before `writeProgress`** — `src/distribution/publication.ts:199-202, 637-644`
   - **Failure scenario:** If `stage/<i>` is corrupted or modified between `stageOperation` (`:636`) and `stagedSnapshot` (`:637`), `stagedSnapshot` returns the corrupted hash as `intended`, `writeProgress` (`:644`) persists it to `progress/<i>.json`, and `promoteOperation` (`:248`) passes (comparing destination against the same corrupted `intended`). The post-loop `assertIntended` (`:651`) then throws `PUBLICATION_FAILED`, `catch` invokes `recoverPublicationUnlocked` (`:697`), and `readProgress` (`src/distribution/publication-recovery.ts:501`) rejects `progress/<i>.json` because `intended.hash !== operation.intendedHash` → `ROLLBACK_FAILED` (recovery stuck). On base, `assertIntended` ran before `writeProgress`, preventing an invalid progress record from being written.
   - **Fix:** In `stagedSnapshot`, verify `if (operation.intendedHash !== null && (!snap.present || snap.kind !== 'file' || snap.hash !== operation.intendedHash)) fail('PUBLICATION_FAILED');` before returning.

3. **[W3] No test verifies that unknown non-`.tmp` names in `progress/` are still refused** — `src/distribution/publication-recovery.ts:479-481`
   - **Failure scenario:** A regression loosening the new skip regex at `:479` (e.g., skipping arbitrary `.tmp` or dotfiles) would silently ignore forged/unexpected files in `progress/` instead of failing closed with `RECOVERY_FAILED`. Neither `publication-kill-publish.test.mjs` nor any existing test (`tests/distribution/publication-recovery.test.mjs`, `publication-phase08-prune-and-upgrade.test.mjs`) exercises unknown filenames inside `progress/`.
   - **Fix:** Add a negative recovery test placing non-matching entries (e.g., `extra.txt`, `.0.json.123.nothex.tmp`, `.0.json.123.0123456789abcdef.tmp.bak`) in `progress/` and asserting `RECOVERY_FAILED`.

4. **[W4] Post-replacement `CAS_CONFLICT` (`publication.ts:248`) is untested and diverges from post-loop `assertIntended` (`:651`)** — `src/distribution/publication.ts:248, 651` and `tests/distribution/publication-kill-publish.test.mjs:171-182`
   - **Failure scenario:** `publication.ts:248` throws `CAS_CONFLICT` (exit 4 in home scope, skipping rollback) when a concurrent edit lands immediately after `renameSync`, matching `phase-02:34` verbatim, whereas the same edit landing milliseconds later (after `promoteOperation` returns) is caught by `assertIntended` at `:651` with `PUBLICATION_FAILED` → rollback → `ROLLBACK_FAILED` (exit 5). Moreover, `publication-kill-publish.test.mjs:171-182` injects the edit before `backupStep`, hitting `backupDestination` (`publication.ts:213`), leaving `:248` completely uncovered. (Also minor tension with `plan.md:34` frozen error codes; see Unresolved Questions.)
   - **Fix:** Add a targeted test for a concurrent edit after `placeStep` (hitting `:248`), and decide whether `:651` should remain `PUBLICATION_FAILED` or align with `CAS_CONFLICT`.

## Suggestions (Low)

1. **[S1] Validate skipped `.tmp` entries in `progress/` are regular files** — `src/distribution/publication-recovery.ts:479`
   - **Scenario:** A symlink or directory named `.0.json.123.0123456789abcdef.tmp` inside `progress/` is skipped without `assertRegularFile`, whereas `<index>.json` entries fail closed via `assertRegularFile` (`:488`). While `rmSync` does not follow symlinks during cleanup, checking `assertRegularFile(join(progressRoot, name))` before `continue` preserves strict symlink/special-entry rejection (`docs/code-standards.md`).

2. **[S2] Map non-`ENOENT` `lstatSync` errors in `hasUnfinishedPublication` to `ControlPlaneError`** — `src/distribution/publication.ts:854-859`
   - **Scenario:** If `lstatSync(join(stateRoot, PUBLICATION_JOURNAL_NAME), { throwIfNoEntry: false })` throws a non-`ENOENT` error (e.g., `EACCES`/`EIO`), a raw Node `ErrnoException` escapes `publishApply` and becomes `INTERNAL_ERROR` (exit 6) instead of `PUBLICATION_FAILED`/`PATH_UNSAFE`.

3. **[S3] Recursive `rmSync` mid-removal kills not directly simulated** — `tests/distribution/publication-kill-preload.cjs:30-42`
   - **Scenario:** `nested = true` collapses recursive `rmSync` (`publication.ts:652,665,667,674`) to one step, so killing halfway through `removePath(progress)` or `removePath(workspace)` post-commit is not directly tested in Phase 2 (code inspection confirms recoverability; half-removed workspace is scheduled in Phase 3).

4. **[S4] Test hardening in kill suite** — `tests/distribution/publication-kill-publish.test.mjs:104, 138, 178` & `tests/distribution/publication-kill-helpers.mjs:145`
   - **Scenario:** (a) Empty-project (`:104`) and Pi-settings (`:138`) tests omit the `describeStep` kill-point verification used by `killedUpgrade` (`:47-50`), so step drift could silently kill an unintended step; (b) `:178` checks `errorCode === 'CAS_CONFLICT'` without asserting `code === 4`; (c) `publication-kill-helpers.mjs:145` runs unguarded `JSON.parse(result.stdout)` when `signal === null`, masking `stderr`/`code` on a non-JSON crash.

## Context Pack Points Judged

| # | Source & Point | Verdict / Severity | Reasoning & Evidence |
|---|---|---|---|
| 1 | Implementer: recursive folder removal counts as one step; kill halfway through not tested | **Suggestion (Low)** | Confirmed at `publication-kill-preload.cjs:30-42`. In Phase 2 publish, recursive `removePath` occurs only on empty `stage/` (`publication.ts:652`) or post-commit (`:665,667,674`). Code inspection confirms partial post-commit deletion of `progress/` or workspace recovers cleanly (`journal.operations` already embeds `promoted: true` + `intended`; `assertPromotionEvidence` skips `committed`; `removePath` ignores `ENOENT`). Half-removed workspace is explicitly covered in Phase 3 (`reference-kill-points.md` Table B step 13). |
| 2 | Implementer: delete still runs `removePath(destination)` after `backupDestination`; says base did the same | **Warning (Medium)** `[W1]` | Confirmed at `publication.ts:237-239`. Base also had it, but every delete has `beforeSnapshot.present === true` (`publication-plan.ts:473,514,597`), so `destination` was already renamed to `backups/<i>`. Inserting `removePath(stage/<i>)` before `removePath(destination)` slightly widens a race window that can silently delete a concurrently created user file instead of failing with `CAS_CONFLICT` at `:248`. Should be removed or guarded with `if (backup === null)`. |
| 3 | Implementer: recovery after edit between record and replacement left to Phase 5; is Phase 2–5 state worse than base for person's files? | **Dismissed (Not worse)** | Verified across update, create, and delete in `publication-recovery.ts:1317-1340`. Because `stagedSnapshot` (`publication.ts:199-202`) binds `stage/<i>`'s `device`/`inode` and `stage/<i>` remains on disk (preventing inode reuse), `matchesIntended` is guaranteed `false` for any user-edited/created file; `recover` fails closed with `RECOVERY_FAILED` without touching the user's file—identical data-safety to base (`publication-recovery.ts:1301-1315`). Base already set `promotionStarted = true` before `promoteOperation`; only the timing window before `promoteOperation` grew by `writeProgress` I/O. |
| 4 | Tester: post-replacement mismatch now gives `CAS_CONFLICT` instead of `PUBLICATION_FAILED`; does implementation match phase file? | **Warning (Medium)** `[W4]` | **Matches** `phase-02-publish-order-and-kill-tests.md:34` verbatim (`publication.ts:248`). Safer than `PUBLICATION_FAILED` in home scope (skips rollback on concurrent edit via `:695`), using an existing frozen code (`CAS_CONFLICT`, exit 4). However, `:248` has no test hitting it (home conflict test hits `:213`), post-loop `:651` still throws `PUBLICATION_FAILED`, and changing the code for that race window has minor tension with `plan.md:34`. |
| 5 | Tester: harness sets `EVCRATE_DISABLE_FSYNC=1`, so power-cut write order not tested; judge from code | **Dismissed for Phase 2 scope (Note on power-cut order)** | Power loss is out of scope (`plan.md:41`), and `shouldSync()` (`src/filesystem/atomic.ts:55-60`) already disables fsync under `NODE_TEST_CONTEXT`. Code audit: `writeJournal`, `writeRelease`, `stageOperation` (`writeAtomicProjectionFile`), and `writeProgress` (`writeAtomicFile`) each execute `fsyncSync(fd)` → `renameSync` → `syncDirectory(parent)`, so `stage/<i>` and `progress/<i>.json` are durable before destination mutation. Inside `promoteOperation`, `touchedDirs` defers `syncDirectory(destDir)` and `syncDirectory(backupDir)` until `:650` (before `committed` journal at `:659`), and `stage/` is not re-synced after delete unlink (`:238`); safe for SIGKILL (kernel page cache preserves order), though cross-directory backup/replace/unlink order is not individually fsync-barriered per file under power loss. |
| 6 | Tester: `publication.ts` 981 lines (base 960), `publication-recovery.ts` 1354 (base 1352), over 200-line source limit | **Dismissed (Pre-existing debt)** | Owner decision applies 200-line limit to source files only; both files were already 4.8×–6.8× over limit at base, Phase 2 adds only +21 and +2 lines, and `plan.md`/`phase-02` schedules no split (splitting mid-series while Phases 2–5 edit both files would introduce unnecessary churn). |
| 7 | Tester: no kill test checks directly that other unknown names in `progress/` are still refused; does an existing test? | **Warning (Medium)** `[W3]` | **No existing test checks this.** Full-repo search (`git grep -n "progress" tests/`) confirms `publication-recovery.test.mjs:908,1039` tests unknown bindings/owners, never unknown files in `progress/`. Missing negative test for `publication-recovery.ts:479-481`. |
| 8 | Tester: pre-fix failures not re-run; implementer's report only | **Warning (Low-Medium)** | Evidence gap against two `phase-02:67` acceptance items (red-before-green at update/create/delete and older-build publish). Static inspection of base `publication.ts:629-637` and `:853-861` confirms both failures occur on base, but independent runtime verification on base SHA was not performed. |
| 9 | Tester: 4-child concurrency limit read from code, not measured | **Dismissed (Structurally verified)** | Enforced deterministically by `CHILD_LIMIT = 4` + `forEachLimited` (`publication-kill-helpers.mjs:18,43-48`), 4-target `Promise.all` in `test.before` (`publication-kill-publish.test.mjs:33-35`), sequential top-level `test()` blocks in `node:test`, `{ concurrency: CHILD_LIMIT }` on subtest suites, and single sequential `await` per subtest. Runtime sampling is unnecessary. |

## Positive Observations

- **Clean invariant & minimal diff:** Moving `writeProgress` ahead of `promoteOperation` using `stagedSnapshot` solves the root cause in +23 source lines without touching any wire format or recovery schema.
- **Strong deterministic kill harness:** Wrapping sync `node:fs` calls via `node --require` and verifying `describeStep(killed.steps.at(-1)) === describeStep(reference.steps[killAt - 1])` eliminates timing flakiness and proves every kill lands on its exact target syscall.
- **Strict test isolation:** Child processes receive minimal env (`HOME`, `TMPDIR`, `EVCRATE_STATE_HOME` pointing inside temp case dirs), leaving real home/state untouched (verified by Tester's 93-file SHA-256 check).
- **Zero frozen-interface drift:** `src/index.ts`, `src/distribution/index.ts`, `src/filesystem/locking.ts`, and all existing publication tests are completely untouched.

## Recommended Actions

1. Remove redundant `removePath(operation.destination)` (or guard with `if (backup === null)`) at `src/distribution/publication.ts:239` `[W1]`.
2. Verify `operation.intendedHash` inside `stagedSnapshot` at `src/distribution/publication.ts:199-202` before `writeProgress` `[W2]`.
3. Add a negative test verifying unknown non-`.tmp` entries in `progress/` still fail with `RECOVERY_FAILED` `[W3]`, and a targeted test exercising post-replacement `CAS_CONFLICT` at `src/distribution/publication.ts:248` `[W4]`.
4. Optionally apply `[S1]`–`[S4]` (`assertRegularFile` on skipped `.tmp` entries, `hasUnfinishedPublication` error mapping, `describeStep` & exit-code assertions in remaining kill tests).

## Merge Risk Summary

See full assessment in `plans/reports/merge-risk-261223-publish-recovery-phase-02.md`.

- **Overall risk:** **medium**
- **Alignment:** good ✅
- **Impact:** medium 👀
- **Verification:** decent 👀
- **Rollback cost:** low ✅
- **Error detection:** decent 👀

## Unresolved Questions

1. Should the post-replacement mismatch error code change at `src/distribution/publication.ts:248` (`PUBLICATION_FAILED` → `CAS_CONFLICT`, matching `phase-02:34`) stay as-is, and if so, should the post-loop check at `src/distribution/publication.ts:651` (`assertIntended`) remain `PUBLICATION_FAILED` or also map concurrent destination drift to `CAS_CONFLICT`?
2. Should the pre-fix red-phase failure check against base SHA `8fed24227e39d75d72990916814f86ba7acc75a1` be accepted on implementer report + code inspection, or independently reproduced before Phase 3?
