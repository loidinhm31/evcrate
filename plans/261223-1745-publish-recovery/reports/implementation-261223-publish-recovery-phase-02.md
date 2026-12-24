# EVCrate replies for phase 2 (saved verbatim by the coordinator)

## msg_8821e100c737

## Status

Status: done

## Worktree

Worktree: /home/loidinh/orca/workspaces/evcrate/publish-recovery · Branch: feat/publish-recovery · Base: 8fed24227e39d75d72990916814f86ba7acc75a1 · Head: 96da82e6dac02d3a522ea8a14286e50f8be05453

## Changed files

- src/distribution/publication-recovery.ts
- src/distribution/publication.ts
- tests/distribution/publication-kill-helpers.mjs
- tests/distribution/publication-kill-preload.cjs
- tests/distribution/publication-kill-publish.test.mjs

## Verification

The source and test files did not change between these runs and the commit.

| Check | Exit | Result |
|---|---|---|
| `npm run build` | 0 | compiled; run again just before the commit |
| `node --test tests/distribution/publication-kill-publish.test.mjs` | 0 | 87 pass, 0 fail, 146 s while four other test files ran beside it |
| the files of `npm run test:publication` | 0 for 14 of 15; see below | 235 pass, 0 fail |
| `git diff --check <base>..HEAD` | 0 | no output |
| `git diff --name-only <base>..HEAD` | 0 | the five files above, all in Owned paths |
| `git status --porcelain` | 0 | empty |

**`test:publication` was not run as the single npm command.** I ran its 15 files with one `node --test` process per file, several at a time, each with its own TMPDIR under /var/tmp. No existing test file was changed. Exit codes were recorded for 14 files, all 0. For the 15th, `publication-apply.test.mjs`, I did not record the exit code separately: its output ends with 19 pass, 0 fail (304 s).

### Seen failing before the change

The same tests ran against the unmodified, built source: 83 tests, 55 pass, 28 fail (parent tests included), 101 s.

- **Sweep, 59 steps then.** It failed at these steps and nowhere else, each with `recover: exit 5 RECOVERY_FAILED`:
  - update: 27-30, file replaced but no record yet
  - create: 37-40, file placed but no record yet
  - delete: 45-46, temporary record file left in `progress/`
- **Empty project:** failed at the first temporary record and at "a create placed".
- **vscode, omp and pi:** failed at "update replaced" and "create placed".
- **Merged Pi settings file:** failed for both create and update.
- **Publish straight after a kill:** failed at "update replaced" and "create placed" with `exit 5 RECOVERY_FAILED`. The moved-away update, the delete and the committed points already worked.
- **Changed file is kept:** failed because no record existed before the replacement.
- **Older build after a killed upgrade:** failed with `publish of the older build: exit 5 PUBLICATION_FAILED`. This test uses `vscode`. With `claude` it passed even before the change, because only `vscode` refuses a file it does not list as its own. It was seen failing in a separate run after I switched the target.

### After the change

- The sweep has 63 steps and passes at every one. The four extra steps are the empty staged file of the delete (three to write it, one to remove it).
- `~/.local/state/evcrate` has the same file list as before the final test runs. The main checkout still has the 50 untracked `plans/` entries it had at intake.
- The commit-msg hook is not executable in this worktree, so git skipped it. I ran commitlint on the message by hand: exit 0.
- Nothing was pushed. The test folder under /var/tmp is removed.

### Limits

- The harness counts a recursive folder removal as one step, so a kill halfway through removing a folder is not tested.
- As the plan expects, a file changed between its record and its replacement gives `CAS_CONFLICT` in home and keeps its bytes. Recovery from that state is phase 5 and is not tested here.
- For a delete, the engine still calls `removePath` on the destination right after moving the old file to the backups, as before. A file created there in that instant would be removed. I left this as it was.

## Candidate Memory Facts

- [ADD] Kill tests for publish: `tests/distribution/publication-kill-preload.cjs` counts the changing `node:fs` calls and kills the process, or runs an action, before a chosen step; `publication-kill-helpers.mjs` builds the fixtures and finds named points in the step log. Never hard-code step numbers.
- [ADD] A publish writes the progress record before it replaces the file; a delete keeps an empty `stage/<i>` from before its record until the old file is in `backups/`.
- [TOPIC:test-and-build-env] A test fixture package that is published needs a `build-manifest.json` with a `home_policy` for all seven targets, even when only one is built. Do not copy `.evcrate/source/AGENTS.md` into it: it counts as another target's output and publishing fails.
- [TOPIC:pitfalls-and-gotchas] Only `vscode` (`reject_unmanaged_collisions`) treats an existing file it does not list as a conflict, so tests of that case must use `vscode`.
- [FORGET] After this branch is merged: the 2026-12-23 "Known defect" line saying that a publish killed between a file's rename and its progress record cannot be recovered.

## Open questions

none


## msg_24a2ee93a441

## Status

Status: done
Cause: Both source defects were in `src/distribution/publication.ts` at 96da82e6. W1: a delete still called `removePath(operation.destination)` (:239) after `backupDestination` had already moved the old file away, so the call could only hit a file created since then. W2: `stagedSnapshot` (:199-202) returned whatever was in `stage/<i>` without comparing it with `intendedHash`, and `readProgress` (`publication-recovery.ts:501`) refuses a record with another hash. W3 and W4 were missing tests only. W4 could not be tested with the old harness: no counted step runs between the replacement and the check at :248, so an action placed before the next step came too late.
Reroute: none

## Worktree

Worktree: /home/loidinh/orca/workspaces/evcrate/publish-recovery · Branch: feat/publish-recovery · Base: 8fed24227e39d75d72990916814f86ba7acc75a1 · Head: a0ba19d4de06c311a34c8c53ee648c02a85dcdcf

The phase 2 commit was amended with its message unchanged. The phase 1 commit below it is untouched.

## Changed files

- src/distribution/publication-recovery.ts (not changed in this cycle)
- src/distribution/publication.ts
- tests/distribution/publication-kill-helpers.mjs
- tests/distribution/publication-kill-preload.cjs
- tests/distribution/publication-kill-publish.test.mjs

## Verification

The source and test files did not change between these runs and the commit.

| Check | Exit | Result |
|---|---|---|
| `npm run build` | 0 | compiled |
| `node --test tests/distribution/publication-kill-publish.test.mjs` | 0 | 94 pass, 0 fail; the sweep still has 63 steps |
| `npm run test:publication`, single npm command | 0 | 242 pass, 0 fail, 0 skipped, 1248 s |
| `git diff --check <base>..HEAD` | 0 | no output |
| `git diff --name-only <base>..HEAD` | 0 | the five files above |
| `git status --porcelain` | 0 | empty |

**Durations.** Jobs of other projects loaded this machine heavily (load average 12 to 32). The new test file took 166 s with no other evcrate test running, and 295 s beside `test:publication`. The seven added tests and subtests are short.

### Findings

| Finding | Resolution | Without the fix |
|---|---|---|
| W1 | Removed the second `removePath`. A file created there now gives `CAS_CONFLICT` (:253) and stays. | "created again during its delete" failed: the publish succeeded instead of reporting a conflict |
| W2 | `stagedSnapshot` (:205) stops with `PUBLICATION_FAILED` before any record is written. The publish is undone and the next one works. | "a staged file damaged before its record undoes the publish" failed for the updated and the created file: `RECOVERY_FAILED` instead of `PUBLICATION_FAILED` |
| W3 | New test "recovery refuses unknown names in progress/": nine names, most of them one part away from the allowed one. Each gives `RECOVERY_FAILED` and changes nothing. The exact allowed name is still skipped. | The code was already right. The test failed in two throwaway copies: one skipped every name starting with a dot, one skipped every unknown name |
| W4 | New subtest "changed right after its replacement" gives `CAS_CONFLICT` and keeps the person's bytes. | The code was already right. In a throwaway copy without the check the subtest failed with `ROLLBACK_FAILED` |

W1 and W2 were seen failing on the unfixed source of 96da82e6.

- **Harness:** it can now also run an action right after a step (`EVCRATE_TEST_ACTION_AFTER`), and the action receives the paths of that step.
- **Existing conflict test:** "a file changed between its record and its replacement is kept" is now the first subtest of "a file the person writes during a publish is kept". It keeps its assertions, and the check that the file was recorded first now looks at the record of that same file.
- **Phase 2 acceptance:** all items still hold. No existing publication test file was changed. As agreed, the failures before phase 2 were not repeated.
- **Isolation:** the names and hashes in `~/.local/state/evcrate` are the same as before the full runs, and the main checkout status is the same as at intake.
- **Hook:** git skipped the commit-msg hook because it is not executable in this worktree. The message is the one commitlint accepted in the first round.
- Nothing was pushed, and the test folder is removed.

### Limits

- After a W1 or W4 conflict, recovery still refuses the person's file until phase 5, the same as for a change between record and replacement. The tests use home and stop at the conflict.
- A staged file damaged after its record, but before the replacement, still ends in a conflict that recovery refuses. W2 covers damage before the snapshot only.
- Not part of the findings and not changed: for an update or a create, a file the person creates just before the final rename is overwritten, because a rename replaces its target. The plan accepts a very small gap between check and rename.

## Candidate Memory Facts

- [ADD] The publish kill harness can run an action before a step (`actionAt`) or right after it (`actionAfter`). Use `actionAfter` for a moment with no counted step before the next check, for example between placing a file and the check that follows.
- The facts proposed in the first phase 2 report still hold.

## Open questions

none

