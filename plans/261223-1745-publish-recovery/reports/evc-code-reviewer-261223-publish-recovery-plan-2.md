# Targeted Second Plan Review: Recover from a Publish Killed at Any Moment

- **Status:** Complete (plan-only, read-only; no build, test, or plan/code edits)
- **Target:** `plans/261223-1745-publish-recovery/` (base `1aacaea3`, prior review `1247c24a`, head `3fd7bc52`, branch `feat/publish-recovery-plan`)
- **Verdict:** **NOT ready for owner approval — 8.0/10.** The revision resolves 6 of 7 first-review criticals/warnings cleanly (and all settled owner decisions), but introduces **1 critical safety/contradiction regression (N1)** in `phase-05:58` (plus 2 warnings **N2–N3**). Fixing N1 (a 1-paragraph tightening of `phase-05:58`, ideally with N2–N3) unblocks owner approval without another full review.

## First-Review Disposition (C1–C3, W1–W4, S1–S4)

| ID | Status | Evidence |
|---|---|---|
| **C1** | **Resolved** | `plan.md:48` and `phase-05:7,17-19,32,73-74,82-83` add `publication-apply.test.mjs:341` and `publication-recovery.test.mjs:1036` (9th case only) to `allowed_files`/steps, matching settled owner decision 3, and gate Phase 5 on `schema_version` v2–v4 so v1 `:472` keeps refusing. |
| **C2** | **Partly resolved** | Atomic `.partial` copy, move-skip unlink, duplicate scan across `<path>` / `<path>.1..`, and `update` missing-backup `stage/<i>` gate are fixed (`phase-03:42-46`, `phase-05:44-54`). Two missing-backup/workspace holes remain from the revision (**N1**, **N2**). |
| **C3** | **Resolved** | Restart path runs before `assertMarkerMatches`, checks workspace identity if present, skips `assertPromotionEvidence` and ops (`phase-03:19,48,70,92`). Journal-less v2/v3 `promoting` marker flips only `promoting` record(s), preserves `complete` siblings, compares `expectedReleaseId` with changed record(s), and returns `rolled-back` matching `recoveryPayload` (`phase-03:52-57`, `publication.ts:446-467`). See **N3** for marker-field hardening. |
| **W1** | **Resolved** | `phase-02:19,33,47,61-62` and `reference-kill-points.md:29` skip unlocked project `earlyPlans`/`preflightTransaction` only when a journal file exists or marker is `promoting`, preserving `:268` and `:395` and adding the older-build re-publish test. |
| **W2** | **Resolved** | `phase-02:49,62,78` runs the record-vs-replace conflict test in HOME and stops at `CAS_CONFLICT` + user bytes; `phase-05:70` tests recovery in `publication-kill-person.test.mjs`. |
| **W3** | **Resolved** | `pi` `merge-create`/`merge-update` gated by `before.present` and tested (`reference-kill-points.md:89`, `phase-02:35,48,62`, `phase-03:20,34-37,67,82-83`); commit-tail `publication.ts:655-675` covered (`reference-kill-points.md:25-26,31`, `phase-04:16,30,43,56`); retained HOME backup copied, not moved (`phase-05:37,84`); deleted untouched/post-commit files follow owner decision 2 (`plan.md:49`, `reference-kill-points.md:80-83`, `phase-05:27,56`). |
| **W4** | **Resolved** | `phase-04:17,31-32,46,55-56` removes any subset of empty `{stage, progress}` via `rmdirSync` only, excluding marker-named folders, after recovery and legacy cleanup when neither journal nor `.legacy-cleanup.json` exists. |
| **S1** | **Resolved** | `phase-01:15,27,29,38,50-52` adopts `dirname`/`basename` temp path, `finally` unlink, `lstatSync` regular/0-byte/finite-mtime check, and `node --test tests/distribution/vscode-settings.test.mjs`. |
| **S2** | **Resolved** | `phase-02:35,61` builds only targets each test file uses (`claude`, plus `vscode`/`omp`/`pi` in `publication-kill-publish.test.mjs`). |
| **S3** | **Partly resolved** | Re-check before remove/rename and `kind === 'file'` guard adopted (`phase-03:40,42`, `phase-05:32,101`); `linkSync`+`unlinkSync` intentionally rejected with verified rationale (`publication-recovery.ts:1303`). |
| **S4** | **Resolved** | `phase-07:34` separates menu dry-run→`Recover now?` from direct CLI `publish --apply`; `phase-06:17,39` caps changelog entry at ≤12 lines (`docs/project-changelog.md` is 788 lines). |

## Assessment of Author's Three Statements

1. **"All seven critical findings and warnings are resolved; S3 is only partly adopted because link+unlink can leave file and backup side by side, which `publication-recovery.ts:1303` refuses."**
   - **S3 rationale: True.** Under Phase 3's restore order (`phase-03:40`, unlink `progress/<i>.json` before restoring `backups/<i>`), a kill between `linkSync(backup, dest)` and `unlinkSync(backup)` leaves `!operation.promoted`, `same(current, before) === true`, and `backup` present, which hits `publication-recovery.ts:1300-1305` (`RECOVERY_FAILED`), including on older evcrate. Keeping `renameSync` is correct.
   - **"All seven resolved": Partly true.** C1, C3, W1–W4 are resolved; C2's missing-backup semantics remain incomplete due to **N1** and **N2**.
2. **"If the person deletes a file that an unfinished publish had already replaced, recover puts the old version back, because that state cannot be told apart from a recovery killed midway."**
   - **True.** Both states have `progress/<i>.json` present (`promoted: true`), `stage/<i>` absent, `backups/<i>` matching `before`, and `destination` absent (`publication-recovery.ts:1323-1331`; also identical to a promoted `delete`). They are bit-for-bit indistinguishable.
3. **"No other existing publication test has to change."**
   - **True** (audited every `assert.throws` across `tests/distribution/publication-*.test.mjs` and `tests/cli/publication.test.mjs`). Beyond the four owner-approved edits (`publication-apply.test.mjs:292,:341,:464`; `publication-recovery.test.mjs:1036`), all negative tests stay valid (e.g., `:472` is v1, `:1067` is symlink, `:1458` has mismatched `promoting` `shared` record, `publication-phase08-prune-and-upgrade.test.mjs:221,232` are journal/progress forgery, `publication-installed-targets.test.mjs:180` passes as long as no new exports are added to `publication.ts`). `tests/cli/interactive-targets.test.mjs:593` is a CLI menu test already owned by Phase 6.

## New Findings

### N1 (Critical). `phase-05:58` silently swallows a deleted workspace with lost backups and contradicts `phase-03:91`
- **Plan:** `phase-05-person-changed-files.md:58` vs `plan.md:44`, `phase-03-stuck-installs-and-restart.md:50,91,110`
- **Code:** `src/distribution/publication-recovery.ts:458-471,1278-1284`; `src/distribution/publication.ts:570-592,675`
- **Failure scenario:** A `promoting` v4 publish runs a `delete` of `old.md` (moving it to `backups/0` and writing `progress/0.json`) or an `update` of `a.md` (backing up to `backups/0`, writing `progress/0.json`) and is killed. A user then deletes `.evcrate-publish-<id>` (or `release-<id>`) by hand — destroying `progress/`, `backups/`, and `stage/` together (and in the `update` case edits `a.md` to `P !== intended`). On `recover`, `readProgress` (`publication-recovery.ts:469`) gets `ENOENT` on `progress/` and returns the raw journal with `promoted: false` on every operation ("without any record"). The marker is still `promoting` for this release, `transactionPresent === false`, and no destination holds evcrate's new content. Under `phase-05:58` ("Undo before the first file: a changed or missing file no longer blocks it. If the workspace is gone and a changed file holds evcrate's new content, refuse"), `recover` exits 0, marks the marker `recovered`, and removes the journal — silently losing the only copy of `old.md`/`a.md`. This also directly violates `phase-03:91` ("Accept a missing workspace only with a recovered marker of the same release or with every destination unchanged") and `plan.md:44` (lost backup refused).
- **Impact:** Fail-open backup loss on manual workspace deletion; unimplementable cross-phase constraint conflict. **Confidence:** High.
- **Correction:** In `phase-05:58`, allow changed/missing files with a missing workspace **only** when `journal.status === 'staged'` or the marker is already absent / the previous marker (which is always true after Phase 3's reordered `restoreNoPromotion`, since it restores the marker before removing the workspace), and copy any changed file to `at-recovery/` before removing the journal. Whenever `marker` is still `promoting` for this release and the workspace is gone, keep `phase-03:50,91` (every destination must match `before`, else refuse).

### N2 (Warning). `phase-05:50` (`Record of a delete` → `Continue`) silently accepts a lost delete backup
- **Plan:** `phase-05-person-changed-files.md:50,56,84`; `plan.md:44`
- **Code:** `src/distribution/publication.ts:199-203,224-232`
- **Failure scenario:** A Phase 2 publish writes `progress/5.json` (`promoted: true`, `intended: { present: false }`) for a `delete` of `old.md`, runs `backupDestination` (moving `old.md` to `backups/5`), and is killed. If `backups/5` is then deleted/lost, `old.md` is missing and `progress/5.json` is present. `phase-05:50` (`Record of a delete` → `Continue`) + `:56` exits 0 and leaves `old.md` permanently gone, contradicting `plan.md:44` ("a changed or lost backup" refused) and `phase-05:84` ("a lost old version still give an error"). Because `stageOperation` (`publication.ts:199`) skips `stage/<i>` when `content === null`, a `delete` lacks the `stage/<i>` proof used for `update`.
- **Impact:** Lost backup on a promoted `delete` fails open. **Confidence:** High.
- **Correction:** Either write a 0-byte sentinel `stage/<i>` for `delete` in Phase 2 and unlink it right after `backupDestination` (older evcrate ignores `stage/` and removes it on commit/cleanup; then `delete` uses the exact `stage/<i>` rows and row `:50` disappears), or refuse `Record of a delete` with missing backup unless `current` matches `before` (row `:52`) or `before-publish/` holds it (row `:51`) and document the narrow pre-backup kill+edit refusal.

### N3 (Warning). Restart mode (`phase-03:48`) should require `journal.status !== 'committed'` and full marker match
- **Plan:** `phase-03-stuck-installs-and-restart.md:48`
- **Code:** `src/distribution/publication-recovery.ts:1148-1157,1259,1344`
- **Failure scenario:** Restart detection runs before `assertMarkerMatches` and currently names only `status === 'recovered'`, `release_id`, and `managed_paths === previous_managed_paths`. A forged or mismatched `recovered` marker paired with a `committed` journal (or altered `schema_version`, `scope`, `transaction_dir`, `build_manifest_digest`, `selected_targets`, `binding_order`, `previous_managed_paths`, `retained_release_id`, or `promoting` sibling `harness` record) could enter restart mode and delete a retained workspace via `cleanup(..., false)`.
- **Impact:** Weakened forgery check before cleanup. **Confidence:** High.
- **Correction:** Require `journal.status !== 'committed'`, `retained_release_id === null`, and the full `assertMarkerMatches` record-field equality (plus valid non-`promoting` sibling `harness` when `journal.records.harness === null`) before entering restart mode.

### Minor Notes (Non-blocking)
- `phase-05:34` ("current file is neither the old nor the published version"): clarify that for `journal.status === 'committed'`, a file reverted to `old` bytes (`old !== intended`) is also a person change and should be copied to `at-recovery/`.
- `phase-03:44`: bound numbered-copy probes (`<path>.1..K`) and fail closed if an existing candidate is a symlink or directory.

## Reviewed Files & Checks

- **Plan & diff:** `git diff 1247c24a..3fd7bc52`; all 9 files in `plans/261223-1745-publish-recovery/`; first review `/home/loidinh/.orca/bots/coordinator/runs/item100/plan-review.md`
- **Source & docs:** `src/distribution/{publication.ts,publication-recovery.ts,publication-inventory.ts,pi-settings.ts}`, `src/filesystem/{locking.ts,atomic.ts}`, `src/cli/interactive/{recover-flow.ts,publish-flow.ts}`, `README.md`, `package.json`, `docs/{interactive-cli.md,project-changelog.md,system-architecture.md}`
- **Tests:** `tests/distribution/{publication-apply.test.mjs,publication-recovery.test.mjs,publication-installed-targets.test.mjs,publication-phase08-prune-and-upgrade.test.mjs,publication-plan.test.mjs,publication-vscode-home.test.mjs,publication-vscode-project.test.mjs}`, `tests/cli/{publication.test.mjs,interactive-targets.test.mjs}`, `tests/filesystem/distribution-primitives.test.mjs`
- **Checks performed:** static cross-verification of diff, plan invariants, line counts (`wc -l`), `grep` audit of all `assert.throws` in publication tests and `'stage'` references. **Not performed:** build, test execution, or runtime kills (excluded by read-only plan review).

## Unresolved Questions

- None.
