# EVCrate replies for phase 3 (saved verbatim by the coordinator)

## msg_cfec08d2a4dd

Status: done

Worktree: /home/loidinh/orca/workspaces/evcrate/publish-recovery · Branch: feat/publish-recovery · Base: a0ba19d4de06c311a34c8c53ee648c02a85dcdcf · Head: 1b3cc502e6ab33394471ba211f565a6d23b49449

## Changed files

- src/distribution/publication-recovery-evidence.ts (new, 147 lines)
- src/distribution/publication-recovery.ts (1354 to 1376 lines, no new exports)
- src/distribution/publication-set-aside.ts (new, 154 lines)
- src/distribution/publication.ts (`restoreNoPromotion` only: marker, workspace, journal last)
- tests/distribution/publication-kill-helpers.mjs
- tests/distribution/publication-kill-recovery.test.mjs (new)
- tests/distribution/publication-kill-stuck.test.mjs (new)

`copyAside` and the `before-publish` area exist and are tested, but no source calls them until phase 5, as the plan defines.

## Verification

All commands ran on the final tree. The tests ran before the commit; no file changed in between.

| Command | Exit | Result |
|---|---|---|
| `npm run build` | 0 | no errors; run again right before the commit |
| `node --test` stuck + `publication-recovery.test.mjs` | 0 | 105 pass, 0 fail, 0 skipped, 63.9 s |
| `node --test` `publication-kill-recovery.test.mjs` | 0 | 161 pass, 0 fail, 0 skipped, 174.6 s |
| `npm run test:publication` | 0 | 476 pass, 0 fail, 0 skipped, 1230 s (20.5 min) |
| `git diff --check <base>..HEAD` | 0 | no output |
| `git diff --name-only <base>..HEAD` | 0 | the 7 files above, all in Owned paths |
| `git status --porcelain` | 0 | empty |

Duration of each new test file, with the full suite running next to it:
- `publication-kill-stuck.test.mjs`: 73 tests, 169.1 s on its own. The machine was busy; an earlier run took 83.1 s.
- `publication-kill-recovery.test.mjs`: 161 tests, 174.6 s.

`publication-recovery.test.mjs`, including the refusal at line 472, passes unchanged.

### Task recover-stuck-installs (`publication-kill-stuck.test.mjs`)

| Acceptance | Test |
|---|---|
| Update, create and delete recover, next publish works, project and home | "an install that an older evcrate left stuck can be recovered" (also compares the table C listing); "publishing over a stuck install recovers first" |
| Stuck pi settings file | "a stuck Pi settings file can be recovered" (`merge-update`, `merge-create`) |
| Journal v3 | "stuck installs with an older journal can be recovered" (project and home, all three kinds) |
| No `stage/`, or a different backup: RECOVERY_FAILED, nothing changed | "a file without a record is left alone when the proof is incomplete" (9 samples) |
| Moved file keeps its bytes, never overwritten | "a moved file never replaces one that is already saved", plus a second recovery after each stuck case |
| Kill at any step of a copy or move leaves one intact file per content | "recovery of a created file can be killed at any step"; "saving a file can be killed at any step" |

Extra: a file that changes while it is saved, all 100 names taken, and links or other nodes in the recovered folder are refused.

Kill sweep steps:
- recovery with a moved file: 29
- copy: 8; without hard links 7; next to another version 5; already saved 0 (nothing is written)
- move: 5; without hard links 4; next to another version 2; already saved 1

### Task recovery-restartable (`publication-kill-recovery.test.mjs`)

| Acceptance | Test |
|---|---|
| Killed at any step, finishes when run again, project and home | "recovery of undone/finished project/home publishes can be killed at any step" |
| Half-removed workspace, and journal v2 with `promoted` inside and no `progress/` | "recovery finishes when its clean-up was killed halfway" (journal v3 too) |
| Replaced workspace refused | "a replaced workspace is refused during clean-up" (folder, link, file) |
| Changed `recovered` marker, or one next to a committed journal, refused, workspace stays | "only the exact recovered marker of this publish allows the clean-up" |
| Workspace deleted by hand: refused, nothing changed; recovers with the old content back | "a workspace deleted by hand is refused until the old files are back" (update and delete, project and home) |
| Publish killed while undoing before its first file | "a project/home publish killed while it undoes itself can be recovered"; the same for a first publish; "an undo that an older evcrate did not finish can be recovered" |
| Promoting marker without journal and workspace cleared, complete record unchanged | "only the promoting record of a marker without a journal is changed"; "a promoting marker without a journal is refused when it proves nothing" |

Kill sweep steps:
- recovery of an undone publish: 25 in project, 25 in home
- recovery of a finished publish: 19 in project, 16 in home
- undo before the first file: 7 in project, 7 in home; first publish 4 and 4

### Other checks

- One commit on top of the base, not pushed. The main checkout's status is the same as at intake.
- git skipped the commit-msg hook because it is not executable in this worktree, so commitlint did not check the message.
- My `/var/tmp` test folder is removed.

## Candidate Memory Facts

- [ADD] The only proof that a killed recovery has nothing but clean-up left is a marker equal, as canonical JSON, to `recoveredMarker(journal, ...)` next to a journal that is not `committed`; recovery writes that marker after every file is restored (`onlyCleanupLeft` in `src/distribution/publication-recovery-evidence.ts`).
- [ADD] In recovery and in `restoreNoPromotion` the journal is removed last; removing it earlier leaves a `promoting` marker that only `clearPromotingMarker` can clear, and only when the workspace is gone.
- [ADD] Recovery keeps files whose origin it cannot prove in `<project>/.evcrate-recovered-<release id>/` or `~/.evcrate/publication/recovered-<release id>/`, under `at-recovery/<path>`, then `<path>.1` to `.99`; it never overwrites there (`src/distribution/publication-set-aside.ts`).
- [ADD] `recover` on a home state with a v2 or v3 journal reports two phases (shared and harness), so tests must compare the set of actions, not a single one.
- [TOPIC:test-and-build-env] Publish kill tests: `killedCase` in `tests/distribution/publication-kill-helpers.mjs` builds a real killed install, and `toOlderState` rewrites its journal and marker to v2 or v3. The state an older evcrate left is a kill right after the replacement with that file's `progress/<i>.json` removed. `readTree` replaces the case folder in file content, because home `settings.json` holds absolute paths.

## Open questions

none


## msg_a288a6ff339d

Status: done
Cause: two gaps in `src/distribution/publication-set-aside.ts` at 1b3cc502, one missing test. W1: `openFolder` (:43-49) and `clearPartialCopy` (:60-66) checked only the `recovered` folder itself, so a link further up was followed before the first `mkdir` or `unlink`. W2: `moveAside` (:113-131) read the hash once, then `place` (:91-110) linked or renamed whatever was at the source by then, and compared only inode numbers; a hard link of a replaced symlink stayed in `recovered`. W3: `publication-recovery-evidence.ts:52` was correct, but no test reached its version check.
Reroute: none

Worktree: /home/loidinh/orca/workspaces/evcrate/publish-recovery · Branch: feat/publish-recovery · Base: a0ba19d4de06c311a34c8c53ee648c02a85dcdcf · Head: 5122ca1912814e61674b0affea03abacdb9a2c8c

## Changed files

Changed in this fix:
- src/distribution/publication-set-aside.ts (187 lines)
- src/distribution/publication-recovery-evidence.ts (147 lines; one call passes the proven hash)
- tests/distribution/publication-kill-helpers.mjs (`toVersion1`)
- tests/distribution/publication-kill-stuck.test.mjs

Also in the phase 3 commit, not changed in this fix:
- src/distribution/publication-recovery.ts
- src/distribution/publication.ts
- tests/distribution/publication-kill-recovery.test.mjs

What changed per finding:
- W1: the whole path is checked for links before a folder is created or `.partial` is removed, in `moveAside`, `copyAside` and `clearPartialCopy`. Refused with PATH_UNSAFE.
- W2: recovery passes the hash that allowed the move, and `moveAside` refuses any other content. `place` checks the content right before it links or renames, and again under the new name. If it is wrong there, the file goes back to its place (or its second name is removed), so nothing wrong stays in `recovered`. If the person replaced the file after it was linked, the saved copy stays, because it may be the only one.
- W3: test only. A stuck home update and create with a v1 journal and v1 marker are refused, and the file, backup and journal stay. The same state with a v2 journal is recovered.

## Verification

On the final tree, before the amend:
- `npm run build`: exit 0
- `node --test tests/distribution/publication-kill-stuck.test.mjs tests/distribution/publication-recovery.test.mjs`: exit 0, 134 pass, 0 fail, 0 skipped, 153 s
- `node --test tests/distribution/publication-kill-recovery.test.mjs`: exit 0, 161 pass, 0 fail, 0 skipped, 250 s
- `npm run test:publication`: exit 0, 505 pass, 0 fail, 0 skipped, 1105 s
- The three ran at the same time, each with its own TMPDIR under /var/tmp, on a machine already under load. The folder is removed.

After the amend:
- `git diff --check <base>..HEAD`: exit 0
- `git diff --name-only <base>..HEAD`: exit 0, the seven files above, all Owned paths
- `git status --porcelain`: exit 0, empty
- One commit over base. `publication-recovery.test.mjs` is unchanged. Main checkout status is the same as at intake. Nothing was pushed.

New tests seen failing on the unfixed source (stuck file: 78 pass, 24 fail, parent tests counted):
- W1: "links and other nodes in the recovered folder are refused" (new part: a link further up).
- W2: "a file that changes while it is moved is refused and stays": all samples that change the file before the first folder is made or before it is placed, with and without hard links, and "edited after it is placed". The three "replaced ... after it is placed" samples already passed; they guard existing behaviour.
- W2: "only the content that allowed the move is moved".
- W2, through the real `recover` command: "a created file that the person changes during recovery stays in its place", all three samples.
- W3: "a version 1 journal never proves who made a file without a record" passes on the unfixed source, as expected for a missing test. With only the version check removed in a throwaway copy, both samples fail.

Guards removed one at a time in throwaway copies: each W1 check, the second W2 content check and the take-back step each made tests fail. The W2 check before the link was not tried on its own. This ran just before the last source edit, which removed one redundant check that no test needed.

## Candidate Memory Facts

- [ADD] `moveAside` in `src/distribution/publication-set-aside.ts` takes an optional last argument `expected`: a caller that decided on a hash must pass it, so content edited in between is refused instead of moved.
- [ADD] `toVersion1(item)` in `tests/distribution/publication-kill-helpers.mjs` turns a stuck home case into journal and marker v1; `toOlderState` makes v2 or v3.

## Open questions

No decision needed. For the record:
- W2 remaining window: Node has no call that removes or renames a file only if it is still the same one. An edit between the last check and the removal of the source ends up in `recovered`, so it is kept. A file that replaces the source in that same moment would be removed. Without hard links, a new file created while a wrong one is put back could be replaced. No file-changing step lies between check and call, so the test harness cannot reach these moments.
- If a link is put at the source right before the move and the process is also killed before the take-back, the link stays in `recovered` and later recoveries refuse until it is removed.
- The old commit 1b3cc502 is still reachable from a local Orca snapshot ref (`refs/orca/checkpoints/...`). No other branch or remote contained it, so I amended.


## msg_27f547042773

Status: done
Cause: both findings are correct and were reproduced. Line numbers are those of the old head 5122ca19, `src/distribution/publication-set-aside.ts`.
- R2-W1 (:115-120): `place` took every EPERM of the link call for "no hard links here" and renamed the source without looking at it again. Linking a folder also gives EPERM, so a folder that had just taken the file's place was moved into `recovered` and then back. A kill in between left it there.
- R2-S1 (:122-129): the last content check ran before `syncDirectory`. An edit during that sync still had the same inode, so the check for the same file passed and the source was removed.
Reroute: none

Fix, all in `place`:
- Before the rename used without hard links, the source is checked again (:126). A folder or an edited file is refused and never moves.
- The saved file is checked before the sync and again after it (:130, :133), right before the source is removed. If it is wrong, it is taken back and the move is refused. I kept the first check so that a wrong file does not stay in the folder during the sync, where a kill would leave it.

Worktree: /home/loidinh/orca/workspaces/evcrate/publish-recovery
Branch: feat/publish-recovery
Base: a0ba19d4de06c311a34c8c53ee648c02a85dcdcf
Head: 860765b34119292610c6f2533e889fa02d263682 (the phase 3 commit, amended; one commit over Base; message unchanged)

## Changed files
From `git diff --name-only <base-sha>`:
- src/distribution/publication-recovery-evidence.ts
- src/distribution/publication-recovery.ts
- src/distribution/publication-set-aside.ts (changed in this fix; 194 lines)
- src/distribution/publication.ts
- tests/distribution/publication-kill-helpers.mjs
- tests/distribution/publication-kill-recovery.test.mjs
- tests/distribution/publication-kill-stuck.test.mjs (changed in this fix)

## Verification
All on the final tree. The three test commands ran at the same time, each with its own TMPDIR under /var/tmp, removed afterwards.
- `npm run build`: exit 0
- `node --test tests/distribution/publication-kill-stuck.test.mjs tests/distribution/publication-recovery.test.mjs`: exit 0, 140 pass, 0 fail, 0 skipped, 161 s
- `node --test tests/distribution/publication-kill-recovery.test.mjs`: exit 0, 161 pass, 0 fail, 0 skipped, 232 s
- `npm run test:publication`: exit 0, 511 pass, 0 fail, 0 skipped, 1009 s
- `git diff --check <base-sha>..HEAD`: exit 0
- `git diff --name-only <base-sha>..HEAD`: exit 0, the 7 owned files above; `publication-recovery.test.mjs` is unchanged
- `git status --porcelain`: exit 0, empty
- The real `~/.local/state/evcrate` (file hashes) and the main checkout's `git status` are the same as before the work.

New tests in `publication-kill-stuck.test.mjs`:
- R2-W1, "what takes the place of a file while it is linked never leaves that place" (:427), 3 cases: a folder with real hard links, a folder without hard links, an edited file without hard links. Each is also killed before every rename or unlink that the run makes; with the fix there are none.
  Seen failing on the old source, all 3: after the kill the source was gone from its place. Failing again with only the check at :126 removed.
- R2-S1, "an edit while the folder is synced to disk stays in its place" (:466): the sync is switched on in the child process and the file is edited during it.
  Seen failing on the old source: the edited file was gone from its place. Failing again with only the check at :133 removed.
- "a wrong file is taken back before the folder is synced to disk" (:479): protects the first check. It covers behaviour the old source already had, so it was not run there. Seen failing with only the check at :130 removed.
The number of steps in the kill sweeps did not change.

## Candidate Memory Facts
- [ADD] On Linux, linking a folder fails with EPERM, the same code as on a disk without hard links; `place` in `src/distribution/publication-set-aside.ts` must check the source again before it falls back to a rename.
- [ADD] The kill tests' child processes run with `EVCRATE_DISABLE_FSYNC=1` and a sync is not a numbered step; a test about a sync must delete that variable in the child and replace `fs.fsyncSync` (see `changeDuring` in `tests/distribution/publication-kill-stuck.test.mjs`).

## Open questions
none

Notes:
- The four settled timing windows remain. The last checks now sit directly before the rename or the removal, but the instant between a check and that call cannot be closed.
- Before the amend, two local Orca snapshot refs (`refs/orca/checkpoints/...`) also contained the old commit. No other branch and no remote branch did.

