# Implementation report, phase 5 (EVCrate replies, verbatim)

## Reply msg_f26076ebb3fa

Status: needs-decision

Phase 5 cannot be finished with every existing publication test unchanged. One test from phase 3, in a file outside Owned paths, asserts the opposite of phase 5 for five of its nine samples. I stopped before editing anything; nothing is implemented yet.

## Worktree · Branch · Base · Head

- Worktree: /home/loidinh/orca/workspaces/evcrate/publish-recovery
- Branch: feat/publish-recovery
- Base: c6ca1659784a84bbca2632b94d9864ffc37f31e4
- Head: c6ca1659784a84bbca2632b94d9864ffc37f31e4 (no new commit)

## Changed files

none

## Verification

No build and no tests were run. The conflict below comes from reading the plan, the source and the tests; it is not shown by a test run.

- Intake checks (worktree path, branch, HEAD, clean tree, command file readable): pass.
- `git status --porcelain` in the worktree: exit 0, empty.
- `git status --porcelain` in the main checkout: same output as at intake.
- Acceptance items, table D, the phase file's table, the four findings, step counts and durations: no evidence yet, work not started.

**The conflict.** `tests/distribution/publication-kill-stuck.test.mjs:161`, "a file without a record is left alone when the proof is incomplete", expects for all nine samples: `RECOVERY_FAILED`, file and backup stay where they are, nothing in the `recovered` folder.

| Sample | What phase 5 asks for | Where |
|---|---|---|
| update, still staged | recovers; file kept, copy saved, old version saved | phase 3 file, line 35: "Refuse; phase 5 keeps it as the person's" |
| create, still staged | recovers; file kept, copy saved | phase 3 file, line 37: "Refuse; phase 5 keeps it" |
| update, no backup | recovers; file kept, copy saved, no old version to save | phase 5: no record and no backup where an old file existed, `progress/` exists |
| update, other content | recovers; file kept, copy saved, old version saved | phase 5: neither the old nor the published version; table D "Edited an updated file" |
| create, other content | recovers; file kept, copy saved | same rule; table D "Edited a created file" |
| update, no stage folder; create, no stage folder; update, the stage folder is a link; update, other backup | still refused | no conflict |

The phase file and its task do not list this test file, so the plan seems to have missed it.

**Other tests checked for the same problem.** I looked at the publication, installed-targets and interactive-targets tests that expect `RECOVERY_FAILED` or `ROLLBACK_FAILED`. Apart from the ones the phase file already names, I found no other conflict.

## Candidate Memory Facts

none

## Open questions

1. May phase 5 change the test "a file without a record is left alone when the proof is incomplete" in `tests/distribution/publication-kill-stuck.test.mjs`?
   - **A (recommended):** add that file to Owned paths, for this one test only. The four samples that stay refused keep their assertions. The other five move to a second test, which asserts exit 0, the person's bytes in place, a copy in `at-recovery/`, the old version in `before-publish/` when there was a backup, and the other files undone. This follows the plan as written.
   - **B:** the test stays unchanged, and files without a record stay refused in these five states. Phase 5 then covers only the other cases. The plan would need changing: an install left stuck by an older evcrate still could not be recovered once the person edited the unrecorded file, and "No edited or deleted file blocks recovery" would not hold.

2. No answer needed unless you disagree: `publication-kill-stuck.test.mjs:211` expects recovery to refuse when the person edits a created file while recovery is moving it. I will keep that: the run refuses, the file stays, and the next run treats it as the person's. The phase file's risk note ("on a difference treat it as the person's") could also be read as handling it in the same run, which would break that test.

`git -C /home/loidinh/orca/workspaces/evcrate/publish-recovery status --porcelain`: empty, so there are no uncommitted edits to resume from. After the answer I start on phase 5 and the four findings from the same base.


## Reply msg_0881577cb68c

Status: done

Phase 5 (task `recover-keep-person-files`) and the four findings are implemented in one new commit on top of the base. All verification commands pass on the committed content.

## Worktree · Branch · Base · Head

- Worktree: /home/loidinh/orca/workspaces/evcrate/publish-recovery
- Branch: feat/publish-recovery
- Base: c6ca1659784a84bbca2632b94d9864ffc37f31e4
- Head: b6b154305b1a28f06f9f8f5aa9091e4830914f6e

## Changed files

- src/distribution/publication-leftovers.ts
- src/distribution/publication-recovery-evidence.ts
- src/distribution/publication-recovery.ts
- src/distribution/publication-set-aside.ts
- tests/distribution/publication-apply.test.mjs
- tests/distribution/publication-kill-home.test.mjs
- tests/distribution/publication-kill-person.test.mjs (new)
- tests/distribution/publication-kill-stuck.test.mjs
- tests/distribution/publication-recovery.test.mjs

`publication-kill-helpers.mjs` needed no change. Source lines: set-aside 200, evidence 200, leftovers 71, recovery 1464 (1411 at the base, already over the limit; no new source file was allowed).

## Verification

### Commands

| Command | Exit | Result |
|---|---|---|
| `npm run build` | 0 | compiles |
| `node --test` kill-person, apply, recovery | 0 | 536 pass, 0 fail, 0 skipped, 638 s |
| `node --test` kill-home, kill-stuck | 0 | 202 pass, 0 fail, 0 skipped, 202 s |
| `npm run test:publication` (single npm command) | 0 | 1090 pass, 0 fail, 0 skipped, 30 min 20 s |
| `git diff --check <base>..HEAD` | 0 | no output |
| `git diff --name-only <base>..HEAD` | 0 | the nine files above, all owned |
| `git status --porcelain` | 0 | empty |

- No source or test file changed between these runs and the commit.
- The runs overlapped, so the durations are longer than on an idle machine.
- Duration of the only new test file, `publication-kill-person.test.mjs`: 484 tests, 569 s by itself while `test:publication` was running. The other tests of phase 5 were added to existing files.
- Main checkout: `git status --porcelain` is the same as at intake. No test record reached the real `~/.local/state/evcrate`. All my temporary folders under /var/tmp are removed.

### Steps in each kill sweep (kill-person)

| Sweep | Project | Home |
|---|---|---|
| Recovery that keeps changed files, publish undone | 52 | 52 |
| Recovery that keeps changed files, publish finished | 52 | 57 |
| Undo before the first file, staged | 13 | 13 |
| Undo before the first file, announced | 17 | 17 |

### Acceptance items (tests are in kill-person unless named)

| Item | Test |
|---|---|
| Every row of table D recovers, exit 0, bytes stay | "a file that the person edited stays, and every version is saved"; "a file that the person deleted stays missing" (project and home); journals 2 and 3: "older journals keep the files of the person too" |
| Copies of both versions in the recovered folder | same tests, they compare the whole recovered folder |
| A deleted file stays missing, the rest is undone or finished | "a file that the person deleted stays missing" |
| A kept home release keeps all its backups | "a home release that is kept keeps all its backups" |
| A kill at any step loses neither version, a second run finishes | "recovery of a undone/finished project/home publish that keeps changed files can be killed at any step"; "a file that is edited again between killed recoveries keeps every version" |
| Folder, link, changed backup, lost old version: error, nothing changes | "what recovery can neither compare nor copy is refused"; "a changed backup is refused and nothing changes"; "a lost old version is refused and nothing changes" |
| Workspace deleted by hand after a replacement or a delete is refused | "a lost old version is refused and nothing changes" |

### Table D (samples of "a file that the person edited stays …" and "a file that the person deleted stays missing")

| Row | Sample |
|---|---|
| Edited an updated file | "an updated file is edited" |
| Edited a file recorded but not yet replaced | "an updated file is edited between its record and its replacement"; "a file is edited between its record and its deletion" |
| Edited a created file | "a created file is edited" |
| Made a file where a create had not run | "a file is made where a create had not run"; "… was only recorded"; "the content of a create that had not run is written"; conflict: "the next publish reports a file that the person made at a guarded path as a conflict" (see Notes) |
| Edited a managed file not touched | "a managed file that the publish does not touch is edited"; "a file that the publish had not reached is edited" |
| Edited after the commit | "files are edited after the commit"; "a file is set back to its old content after the commit"; "a file is saved again without a change after the commit" |
| Deleted a file not touched or not reached | "a file that the publish does not touch"; "a file that the publish had not reached"; also between record and replacement or deletion |
| Deleted after the commit | "files after the commit" |
| Deleted a created file | "a created file" |
| Deleted an updated file | "an updated file, which comes back from its backup" |

### Table "No backup where one could be expected"

| Row | Test and sample |
|---|---|
| No record, `progress/` exists | "a missing backup of a file that was not replaced, or is back, does not matter": "no record, progress/ there" |
| No record, `progress/` gone, no proof | refused: "a lost old version is refused …"; old content: "no record, progress/ gone, the old file is there" |
| Record, staged file there | "a record and the staged file" |
| Record, equal file in `before-publish/` | "a record, the old file is saved under another name" |
| Record, current file is the old one | "a record, the old file is back in its place" |
| Record, none of these | refused, for an update and a delete: "a lost old version is refused and nothing changes" |
| Publish committed | "a committed publish is finished without its backups" |

Undo before the first file: "an undo before the first file keeps changed and missing files when nothing was replaced"; "an undone first publish keeps a file that the person made"; "files can change after an undo of a <scope> publish, staged/announced, was killed at any step". Edits while recovery runs: "a file that changes while recovery runs is kept".

### Findings

| Finding | Change | Test |
|---|---|---|
| R3-W1 | A linked file never goes back to an empty source; a file put at the source is not overwritten | kill-person: "a saved file that changed during the sync never comes back to its place" |
| R4-W1 | Only expected failures are passed over; EIO, ENOSPC and programming errors fail the command | kill-home: "only an expected failure to remove an empty workspace is passed over" (16 samples) |
| R4-S1 | Test only | kill-home: "empty project workspaces stay while an old clean-up is unfinished" |
| R4-S2 | An unreadable older release gives `RECOVERY_FAILED`, exit 5; a later normal run keeps that release | kill-home: "an older release that cannot be read is a failed recovery, not an internal error" |

In a throwaway copy with the old behaviour put back for R3-W1, R4-W1 and R4-S2, the three tests fail. R4-S1 changed no source, so it has no such check.

### Existing tests that changed

- apply :292 and :341: the unfinished state now comes from a killed child with its own state folder. The refusals stay, and both tests now also check that no file changed.
- apply :464: recovery succeeds; the colliding file keeps its bytes, a copy is saved, and the other sentinels are unchanged. The test is renamed.
- recovery :1036: the ninth case moved to "historical recovery keeps a changed destination and saves both versions". The other eight cases and test :472 are unchanged.
- kill-stuck :161: split as the owner decided. The four refused samples keep all their assertions; the other five are in "a file without a record that evcrate did not place stays as the file of the person". Test :211 is unchanged.

### Notes for the review

- **Table D is not exact on one row.** It says the next publish reports a file made at a create's path as a conflict, "like any unmanaged file". That holds only for guarded paths such as `evc-cmd-*`. At an ordinary Claude skill path a normal publish, with no recovery involved, replaces an unmanaged file and exits 0. I did not change that (out of scope). The saved copy in the recovered folder is what protects the person there. Phase 6 texts should not promise a conflict.
- **A folder at a destination is now also refused in an undo before the first file.** This includes staged journals 2 and 3 without a workspace, which finished before.
- **An equal old file in `before-publish/` also counts as proof** for a file without a record whose `progress/` is gone.
- **Edits made after the recovered marker is written** are copied before the clean-up where possible. A file that cannot be copied then does not block the clean-up.
- **`npm run test:publication` now takes about 30 minutes** (19 after phase 4), partly because other tests ran at the same time.
- **One slip, corrected.** While preparing the throwaway copy, a failed copy command made my script put the old R4-S2 code into the worktree and build it. I reversed that edit, checked the diff and rebuilt before all the runs listed above.
- Git skipped `.husky/commit-msg` because it is not executable in this worktree. I ran commitlint on the message by hand: exit 0.

## Candidate Memory Facts

- [ADD] Owner decision: publish recovery leaves a file the person edited or deleted as it is, restores or finishes the rest, and saves the person's version in `at-recovery/` and the old version in `before-publish/` of the recovered folder. Version 1 journals keep refusing.
- [ADD] A normal publish replaces an unmanaged file at an ordinary Claude skill path without an error; only guarded paths such as `evc-cmd-*` report a conflict (`PUBLICATION_FAILED`).
- [ADD] `npm run test:publication` takes about 30 minutes since `publication-kill-person.test.mjs` (484 tests, about 9 minutes); run it in the background.
- [TOPIC:test-and-build-env] In kill tests the action body gets an unwrapped copy of `fs`. To make a call fail inside the child, patch `process.getBuiltinModule('node:fs')` and call `syncBuiltinESMExports()`; see `failing` in `tests/distribution/publication-kill-home.test.mjs`.
- [FORGET] none. The "Known defect" line about a publish killed between a file's rename and its progress record should go once this branch is merged.

## Open questions

none


## msg_a777ce9d01c0

Status: done

Cause: recovery had no shared rule for a file that it cannot read or that changes while it reads. Lines are from the old head b6b15430.
- W1: `publication-recovery-evidence.ts:147` skipped every `ControlPlaneError` when only the clean-up was left. That included the `CAS_CONFLICT` or `PATH_UNSAFE` of a file that merely changed during the read.
- W2: `publication-recovery.ts:1276` and `:1282` called `settleFile` again without a limit.
- W3: `publication-recovery-evidence.ts:66`, `:161` and `:170` read files without turning read errors into `RECOVERY_FAILED`.
- W4: about 0.8 of the 1.2 s for each kill step went into the two publishes that build the killed state again.

Reroute: none

All findings in scope are resolved in the one amended phase 5 commit. All verification commands pass on the committed content.

## Worktree · Branch · Base · Head

- Worktree: /home/loidinh/orca/workspaces/evcrate/publish-recovery
- Branch: feat/publish-recovery
- Base: c6ca1659784a84bbca2632b94d9864ffc37f31e4
- Head: 029fe6d5f7428d6a633cacf22dc8cab449c02187

## Changed files

From `git diff --name-only <base-sha>`; "fix" marks the files changed in this turn.

- src/distribution/publication-file-plan.ts (fix, the one new source file, 143 lines)
- src/distribution/publication-leftovers.ts
- src/distribution/publication-recovery-evidence.ts (fix, 107 lines)
- src/distribution/publication-recovery.ts (fix, 1472 lines)
- src/distribution/publication-set-aside.ts (fix, 200 lines)
- tests/distribution/publication-apply.test.mjs
- tests/distribution/publication-kill-helpers.mjs (fix)
- tests/distribution/publication-kill-home.test.mjs
- tests/distribution/publication-kill-person.test.mjs (fix)
- tests/distribution/publication-kill-stuck.test.mjs
- tests/distribution/publication-recovery.test.mjs

The new file holds the decision for one file, moved out of `publication-recovery-evidence.ts`, which was at the 200-line limit.

## Verification

### Commands

| Command | Exit | Result |
|---|---|---|
| `npm run build` | 0 | compiles |
| `node --test` kill-person, nothing else running | 0 | 553 pass, 0 fail, 0 skipped, 154 s |
| `node --test` apply, recovery | 0 | 52 pass, 0 fail, 294 s |
| `node --test` kill-home, kill-stuck | 0 | 202 pass, 0 fail, 143 s |
| `npm run test:publication` (single npm command) | 0 | 1159 pass, 0 fail, 0 skipped, 18 min 10 s |
| `git diff --check <base>..HEAD` | 0 | no output |
| `git diff --name-only <base>..HEAD` | 0 | the eleven files above, all owned |
| `git status --porcelain` | 0 | empty |

- Apply/recovery and kill-home/kill-stuck ran at the same time as `test:publication`, so those three durations are not idle-machine values.
- Checksums show that the changed files stayed the same from the start of `test:publication` to the commit.
- The main checkout's `git status --porcelain` is the same as at intake. The real `~/.local/state/evcrate` did not change during `test:publication` and the runs beside it. My folders under /var/tmp are removed.
- Git skips `.husky/commit-msg` in this worktree because it is not executable. I ran commitlint on the message by hand: exit 0.

### kill-person before and after (alone, this machine)

| | Before | After |
|---|---|---|
| Duration | 411 s | 154 s (170 s in an earlier run with 550 tests) |
| Tests | 484 | 553 |
| Undone publish, project / home | 52 / 52 steps | 52 / 52 steps |
| Finished publish, project / home | 52 / 57 steps | 52 / 57 steps |
| Undo before the first file, staged, project / home | 13 / 13 steps | 13 / 13 steps |
| Undo before the first file, announced, project / home | 17 / 17 steps | 17 / 17 steps |

Every test name from before is still there (lists compared). At most 4 child processes run at once, as before.

### Findings

| Finding | Change | Test in kill-person | Without the fix |
|---|---|---|---|
| R5-W1 | A file that changes while it is read is read up to 3 times, then the recovery fails (exit 5) and can run again. Only what cannot be copied at all is passed over: a folder, link, special file, oversized or unreadable file. | "a file that is saved while only the clean-up is left is never passed over" | fails |
| R5-W1, what is still passed over | none | "what cannot be copied does not stop the clean-up, and no publish replaces it" (12 samples): the next publish is refused and the item stays | passes, it guards the exception above |
| R5-W2 | `settleFile` stops after 3 attempts with `RECOVERY_FAILED`; the next recovery finishes | "a file that another program does not stop changing ends the recovery" (4 samples) | fails, exit 6 |
| R5-W3 | Read errors give `RECOVERY_FAILED`; each backup is read once | "what recovery cannot read is a failed recovery, not an internal error" (6 samples) | all 6 fail, exit 6 |
| R5-W4 | A killed case is put back and used again instead of being published again | see the table above | |
| R5-S1 | Names are now made one at a time, so a save stops at the first match or free name | none: read from the code, not measured | |
| R5-S2 | One check instead of two | "a folder that disappears while recovery looks at it is no internal error" (project and home) | fails, exit 6 |
| R5-S3 | Tests only | "what recovery can neither compare nor copy is refused", 70 samples: adds the special file, the announced publish, and journals 2 and 3 without a workspace, for every kind | only the oversized file at an announced publish fails, exit 6 |

"Without the fix" was run in a throwaway copy with the three old source files and the new tests.

### Earlier items

- The phase 5 acceptance items and the four findings of the first handoff keep the same tests as in my report of the first handoff (`msg_0881577cb68c`), and all of them pass.
- The apply, recovery, kill-home and kill-stuck tests did not change in this turn.

### Notes for the review

- **How a case is put back:** every file gets its recorded content, mode and inode again through a hard link kept outside the case. A removed workspace folder cannot get its old inode back, so the helper writes the new inode into that case's journal. Nothing else in the journal differs from a fresh case.
- **Two tests have a new structure, with the same checks:** the kill sweeps, and "a file that is edited again between killed recoveries keeps every version". They now borrow cases instead of building them.
- **Unreadable files and endless changes are simulated** by changing `node:fs` inside the evcrate child process, so the tests do not depend on timing or on the user who runs them.
- **R5-S4 stays on record.** `publication-recovery.ts` grew from 1464 to 1472 lines for W2.

## Candidate Memory Facts

- [ADD] Owner decision: publish recovery leaves a file the person edited or deleted as it is, restores or finishes the rest, and saves the person's version in `at-recovery/` and the old version in `before-publish/` of the recovered folder. Version 1 journals keep refusing.
- [ADD] A normal publish replaces an unmanaged file at an ordinary Claude skill path without an error; only guarded paths such as `evc-cmd-*` report a conflict (`PUBLICATION_FAILED`).
- [ADD] `npm run test:publication` takes about 18 minutes (1159 tests) since the kill-person tests reuse killed cases; run it in the background.
- [TOPIC:test-and-build-env] `createCasePool` in `tests/distribution/publication-kill-helpers.mjs` lends a killed publish case and restores it for the next test, which saves two publishes for each kill step.
- [TOPIC:test-and-build-env] In kill tests the action body gets an unwrapped copy of `fs`. To change a call inside the child, patch `process.getBuiltinModule('node:fs')` and call `syncBuiltinESMExports()`; see `patching` in `publication-kill-person.test.mjs`.
- [TOPIC:test-and-build-env] With an announced publish, recovery stops looking at the first changed file, so a test sample there must change only the file it is about.
- [FORGET] none. The "Known defect" line about a publish killed between a file's rename and its progress record should go once this branch is merged.

These replace the facts proposed in my first phase 5 report.

## Open questions

none

