# Implementation report, phase 4 (EVCrate reply msg_23051c367eb5, verbatim)

Status: done

Worktree: /home/loidinh/orca/workspaces/evcrate/publish-recovery · Branch: feat/publish-recovery · Base: 860765b34119292610c6f2533e889fa02d263682 · Head: c6ca1659784a84bbca2632b94d9864ffc37f31e4

## Changed files

- src/distribution/publication-leftovers.ts (new, 60 lines): removes empty orphan workspaces with `rmdirSync` only; exact name patterns; skips links and folders the marker names; an error in it never fails the command
- src/distribution/publication-recovery.ts: calls it at the end of both `recoverAndMigrate*StateUnlocked`, only without a journal and `.legacy-cleanup.json`; the end of a committed recovery follows a finished marker instead of the older journal
- src/distribution/publication.ts: `cleanupReleases` looks only at the current release and those the marker names; limits unchanged
- tests/distribution/publication-kill-helpers.mjs: `assertNoLeftovers` is stricter (no project workspace at all, no home release without files); `changePoints` moved here; new `workspaceFolders`, `progressFolderStep`
- tests/distribution/publication-kill-home.test.mjs (new)
- tests/distribution/publication-kill-publish.test.mjs: checks the kill between `stage/` and `progress/`

## Verification

The publication tests ran on the exact content that was then committed. The build ran again on the commit.

| Command | Exit | Result |
|---|---|---|
| `npm run build` | 0 | clean |
| `node --test …kill-home.test.mjs …kill-publish.test.mjs` | 0 | 168 pass, 0 fail, 0 skipped, 265 s beside other test groups |
| `npm run test:publication` | not run as one command | all 18 files of the script ran as 14 `node --test` groups, up to 5 at a time, each with its own TMPDIR; every group exited 0; 585 pass, 0 fail, 0 cancelled, 0 skipped; about 8 minutes |
| `git diff --check <base>..HEAD` | 0 | no output |
| `git diff --name-only <base>..HEAD` | 0 | the six owned files above |
| `git status --porcelain` | 0 | empty |

The split was made to save time. The file list was compared with the script's list and is the same. The literal serial `npm run test:publication` has no exit code from this turn.

Tests fail without the change: with the two existing source files at <base-sha>, kill-home gives 53 fail and 13 pass of 66, mostly `RECOVERY_FAILED` in the publish after recover. Sources were then restored to the commit and rebuilt.

Duration of the new test file: kill-home 76 s (74 tests), measured on the commit beside kill-publish (118 s, 94 tests).

Steps in each kill sweep:
- project upgrade: 63 (every step)
- end of a home commit: 8 (older release replaced), 12 (new release dropped by the shifted clock, older one kept), 12 (nothing to replace, older one kept)
- removal of empty workspaces, project: 8
- home upgrade kill points: 8 each for a first upgrade and an upgrade with a kept older release (only `stage/`, workspace made, update moved, update replaced, create, delete, all replaced, committed)

Acceptance (all in publication-kill-home.test.mjs unless named):
1. Each home kill point, then recover and two more publishes exit 0: "first upgrade / older release replaced: a killed home upgrade can be recovered", and the three "the end of a home commit can be killed at any step" tests.
2. The marker names a kept release only if its folder exists, and the older one if it did before the kill: the three "the end of a home commit can be killed at any step" tests.
3. Several unknown release folders: "unknown release folders with backups do not fail a publish and stay as they are" (four folders, three publishes, contents compared).
4. Empty orphans gone: "empty workspaces are removed" (home and project, recover and publish; both folders, only `stage/`, only `progress/`, nothing), "removing empty workspaces can be killed at any step", and the project sweep in publication-kill-publish.test.mjs.
5. Links and other content left alone: "links and folders with anything else in them are left alone" (home and project, recover and publish). The marker-named folder and `.legacy-cleanup.json` cases are in "an empty release folder stays while the marker names it or an old clean-up is unfinished". The journal guard has no test of its own, because recovery always removes the journal before that point.

Other checks: no test removed or skipped, and no existing test file changed except kill-publish (owned). The main checkout still has only untracked entries under plans/ (50 lines, as at intake). `~/.local/state/evcrate` is unchanged by the publication test run. One commit over base, nothing pushed. Git skipped the non-executable `commit-msg` hook, as usual in a new worktree.

Accepted by the plan's kill-points reference: when the kill comes before the second marker write, the older release is no longer named and its folder stays on disk as an unknown folder.

## Candidate Memory Facts

- [ADD] Home publish clean-up (`cleanupReleases` in `src/distribution/publication.ts`) handles only the current release and those the marker names; unknown `release-*` folders with content stay until the person deletes them.
- [ADD] `src/distribution/publication-leftovers.ts` removes empty orphan workspaces with `rmdir` only, after recovery, in both `recover` and publish; `recover` still reports `none` for it.
- [ADD] With a `committed` journal and a `complete` marker of the same release, the marker is newer: recovery keeps the release it names if the folder exists (`finishedRecord` in `src/distribution/publication-recovery.ts`).
- [TOPIC:test-and-build-env] The files of `test:publication` can run as separate `node --test` processes, each with its own TMPDIR; 5 at a time took about 8 minutes on this 16-core machine.
- [TOPIC:test-and-build-env] The kill preload has no clock option; the `action` option with `actionAt: 1` can replace `Date.now` in the child without changing the step count.

## Open questions

none

