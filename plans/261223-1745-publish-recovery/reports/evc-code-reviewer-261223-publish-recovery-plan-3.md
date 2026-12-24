# Targeted Third Plan Review: Publish Recovery Plan (Final Fix Check)

- **Status:** Complete (plan-only, read-only; no plan/code/test edits, no build or test execution)
- **Target:** `plans/261223-1745-publish-recovery/` (`3fd7bc52..41f05de9`, branch `feat/publish-recovery-plan`)
- **Prior Review:** `/home/loidinh/.orca/bots/coordinator/runs/item100/plan-review-2.md`
- **Verdict:** **Ready for the owner's approval.** N1, N2, N3 (and both review-2 minor notes) are cleanly resolved, and commit `41f05de9` introduces no new defects. One residual edge case (Limit 2 below) is very unlikely and low severity; the owner only needs to confirm accepting it (and optionally adding one note in `phase-05` Risk Assessment).

## Disposition of Review-2 Findings (N1–N3 + Minor Notes)

| ID | Status | Evidence |
|---|---|---|
| **N1 (Critical)** | **Resolved** | `phase-03-stuck-installs-and-restart.md:50-58,99-100,118`, `phase-05-person-changed-files.md:42,48-49,58,60,70,83-84`, `plan.md:44`, `reference-kill-points.md:60`, `phase-06-texts-and-docs.md:28`. A missing workspace (or deleted `progress/`) with a `promoting` marker of the same release is never proof of zero replacements; `recover` refuses and changes nothing unless every destination matches its old content (`sameContent`, allowing Git restore). Phase 5 relaxes missing-workspace refusal only with Phase 3's three-bullet proof (`staged` journal, verified previous `complete`/`recovered` marker, or no marker/prior ownership and no operation with `before.present`), and copies changed files to `at-recovery/` before removing workspace/journal. Cross-phase contradiction with `phase-03:99` is eliminated. |
| **N2 (Warning)** | **Resolved** | `phase-02-publish-order-and-kill-tests.md:32,62`, `plan.md:37`, `phase-05-person-changed-files.md:50,53,70,84`. A `delete` writes an empty `stage/<i>` before `writeProgress` and unlinks it immediately after `backupDestination` succeeds (preserving `stage/<i>` if `backupDestination` rolls back on `CAS_CONFLICT` at `src/distribution/publication.ts:206-214`). `phase-05` drops `Record of a delete -> Continue`, reuses `Record, stage/<i> still there`, and refuses `Record, stage/<i> gone` when neither destination nor `before-publish/` holds the old file — closing lost delete backups for both new and older-order publishes. |
| **N3 (Warning)** | **Resolved** | `phase-03-stuck-installs-and-restart.md:48,99-100`. Restart mode requires `journal.status !== 'committed'`, v2+ journal with recorded workspace, and canonical-JSON equality against `recoveredMarker(journal, <harness record in place>)` (`src/distribution/publication-recovery.ts:1043-1102`), which locks every field (`schema_version`, `scope`, `release_id`, `status: 'recovered'`, `managed_paths === previous_managed_paths`, `retained_release_id: null`, roots, manifest digest, targets, bindings). Any preserved home `harness` record is already schema/root-validated by `readOptionalPublicationMarker` (`src/distribution/publication-inventory.ts:273-294`) and must be `complete` or `recovered`. |
| Minor notes | **Resolved** | `phase-05-person-changed-files.md:34` clarifies committed files reverted to old content count as person changes; `phase-03-stuck-installs-and-restart.md:44` bounds numbered probes to `.1..99` and fails closed on symlinks/dirs/special files. |

## Judgement of Author's Three Statements

1. **Empty `stage/<i>` for a delete does not affect an older evcrate and changes no frozen format: True.**
   - Checked every `stage` reference in `src/distribution/publication.ts:191-196,229,578,628,642` and `src/distribution/publication-recovery.ts:669,1034,1191-1352`. Older recovery never reads `stage/` (`recoverPublicationUnlocked` ignores it; `cleanup` deletes the workspace recursively; `assertLegacyWorkspaceTree` allows regular files in `stage/`; `applyTransaction` removes `stage/` at `:642` before `transactionBytes` at `:645`).
   - All four delete kill points recover cleanly on older evcrate: before `writeProgress` (`!promoted`, dest matches `before`); between `writeProgress` and `backupDestination` (`:1322-1331`, `matchesIntended` is false, no backup, dest matches `before`); between `backupDestination` and unlink of `stage/<i>` (`:1332-1334`, backup restored); after unlink (unchanged).
   - Frozen interfaces (commands, flags, exit codes, outputs, and formats of journals, markers, progress records, lock files) are untouched; `stage/` is already an ephemeral transaction folder.
2. **Limit 1 (older evcrate killed in `restoreNoPromotion` after workspace removal + user edit since -> `recover` refuses although nothing was lost): True.**
   - Old `restoreNoPromotion` (`src/distribution/publication.ts:490-497`) deletes `transactionRoot` before journal and marker. A kill between `:493` and `:494` leaves a `promoting` journal + `promoting` marker of the same release + missing workspace — bit-for-bit indistinguishable from a mid-publish kill whose workspace someone deleted by hand.
   - Refusal is the necessary fail-closed trade-off for N1, is documented in `phase-03-stuck-installs-and-restart.md:118` and `phase-06-texts-and-docs.md:28`, and cannot occur on publishes run by the new evcrate (Phase 3 restores marker before removing workspace).
3. **Limit 2 (old-order stuck install, unrecorded update [or delete] whose single `backups/<i>` was manually deleted while `progress/` still exists -> `recover` exits 0 and old version is lost without error; not named in plan): True. Likelihood: very low. Severity: low.**
   - **Mechanism:** With `backups/<i>` absent and `progress/` present (`phase-05-person-changed-files.md:42,48,56`), the on-disk state is identical to an unreached operation (or an already-restored Phase-3 operation) whose file the user changed/deleted — because `stageOperation` (`src/distribution/publication.ts:628`) stages one file at a time, so unreached operations have no `stage/<i>` either. Refusing here would break owner decisions 1–2 for unreached/already-restored files. Note this applies symmetrically if an old-order kill happened between `backupDestination` and `writeProgress` of a `delete` and someone deleted only `backups/<i>`.
   - **Likelihood (very low):** Requires (a) an install stuck in the narrow pre-Phase-2 window (impossible for any publish run by the new evcrate), plus (b) manual deletion of one numbered file inside `backups/` while keeping `progress/` intact.
   - **Severity (low):** The old file's bytes were already destroyed externally before `recover` ran, so `recover` could not restore them regardless. Current file bytes stay intact and are copied to `at-recovery/`; the only consequence is exit 0 instead of 5 (no alert that the deleted backup was missing). Acceptable residual risk; recommend adding one sentence to `phase-05-person-changed-files.md:100-104` (Risk Assessment) if the owner approves keeping it as-is.

## New Findings Caused by Commit `41f05de9`

- **None.** No safety, compatibility, or cross-phase contradictions were introduced.
- *Implementation note (non-blocking):* In `phase-03-stuck-installs-and-restart.md:55` (previous-marker proof), for v2/v3 home `combined` journals check all non-null phase records in `journal.records` and keep `assertMarkerRecordRoots` / scope / `project_identity` checks ahead of the branch (already required by `phase-03-stuck-installs-and-restart.md:119`).

## Reviewed Files & Checks

- **Reviewed:** `git diff 3fd7bc52..41f05de9` (6 files); `plans/261223-1745-publish-recovery/{plan.md,phase-02-publish-order-and-kill-tests.md,phase-03-stuck-installs-and-restart.md,phase-04-leftover-folders.md,phase-05-person-changed-files.md,phase-06-texts-and-docs.md,reference-kill-points.md}`; `/home/loidinh/.orca/bots/coordinator/runs/item100/plan-review-2.md`; `src/distribution/{publication.ts,publication-recovery.ts,publication-inventory.ts}`.
- **Checks performed:** Static diff inspection, cross-phase invariant check, `git grep` audit of `stage`, `recoveredMarker`, `restoreNoPromotion`, `transactionBytes`, and `assertLegacyWorkspaceTree`, and `git status --porcelain`.
- **Not performed (excluded by plan-only, read-only scope):** Build, test runs, or runtime publish/recover execution.

## Unresolved Questions

- None. (Owner decision only: confirm accepting residual Limit 2 as-is, and whether to add a one-line Risk Assessment note in `phase-05-person-changed-files.md` before implementation.)
