# Kill points: today, after this work, and the test

Method for "Today": base `1aacaea3`, claude harness, process killed with SIGKILL just before file-system step *n*, then `recover`, then publish again. Project upgrade = 57 steps (one update, one create, one delete), every step measured. Home upgrade and first publish to an empty project = selected steps. **OK** = `recover` exits 0 and the next publish works. **Stuck** = `recover`, dry run and publish all fail, every time.

Test files are in `tests/distribution/`. "Sweep" = kills at every step of the project upgrade in `publication-kill-publish.test.mjs`.

## A. Publish killed

| Killed (step in the project upgrade) | State left | Today | After | Test |
|---|---|---|---|---|
| Before the lock (1) | nothing | OK | OK | Sweep |
| Lock made, still empty (2) | empty `publish.lock` | **Stuck**, `PUBLICATION_FAILED` | Cannot occur; the lock appears complete | Sweep, `distribution-primitives.test.mjs` |
| Lock written, no workspace (3) | lock of a dead process | OK | OK | Sweep |
| Workspace made, no journal (4-8), project | orphan `.evcrate-publish-<id>` | OK, folder stays | OK, empty orphan removed | Sweep |
| Same, home | orphan `release-<id>` | `recover` says `none`; **every later publish writes the files and then fails**, leaving one more folder each time | OK, empty orphan removed | `publication-kill-home.test.mjs` |
| Journal written, no file replaced (9-24) | journal, marker | OK, undone | OK, undone | Sweep |
| Update: file replaced, no record (25-28) | new file, old one in `backups/` | **Stuck**, `RECOVERY_FAILED` | OK, undone | Sweep |
| Between files (29-34, 39-42) | some files replaced | OK, undone | OK, undone | Sweep |
| Create: file placed, no record (35-38; 24-27 in an empty project) | new file, no proof whose it is | **Stuck** | OK, undone | Sweep, empty-project sample |
| Delete: record half written (43-44) | `.N.json.<pid>.<hex>.tmp` in `progress/` | **Stuck** | OK, undone | Sweep (any temporary record) |
| All files replaced, not committed (45-49) | all new files, `promoting` | OK, undone | OK, undone | Sweep |
| Same, home with a kept older release | plus the older `release-<id>` | `recover` OK, then **every later publish fails** | OK | `publication-kill-home.test.mjs` |
| Committed, not cleaned up (50-56) | new files, `committed` | OK, finished | OK, finished | Sweep |
| Same, home with a kept older release | two `release-<id>` folders | `recover` OK, then **every later publish fails** | OK | `publication-kill-home.test.mjs` |
| Before the lock is removed (57) | lock of a dead process | OK | OK | Sweep |

An undone publish can leave empty folders (1 in the upgrade, 94 in the empty project): decision 3 in [plan.md](./plan.md).

A publish that fails before its first file undoes itself (`restoreNoPromotion`). Read from the code, not measured: a kill there leaves a journal without its workspace, or a `promoting` marker without a journal. Both are refused today. After: OK. Test: `publication-kill-recovery.test.mjs`.

## B. Recovery killed

15 steps, measured in a project; the same at the measured home steps (9, 12-15).

| Killed (step) | Today | After | Test |
|---|---|---|---|
| 1-4, 6-12, 15 | OK when run again | OK | `publication-kill-recovery.test.mjs`, every step |
| Empty lock (5) | **Stuck** | Cannot occur | same |
| Marker written, workspace being removed (13) | **Stuck**, although the files are already restored | OK, clean-up finishes | same, also with a half-removed workspace |
| Workspace gone, journal still there (14) | **Stuck**, same | OK, clean-up finishes | same |

## C. Installs that are already stuck

The person installs the new evcrate and runs `evcrate recover` or publishes again. Nothing has to be done by hand. Test for each row: `publication-kill-stuck.test.mjs`, unless named.

| State | After |
|---|---|
| Replaced update without a record | New file removed, old one restored from `backups/`, undone |
| Placed create without a record | The file has evcrate's content but nothing proves evcrate wrote it, so it is **moved** to the `recovered` folder, never deleted; undone |
| Temporary record in `progress/` | Ignored; undone |
| Empty `publish.lock` | Cleared once it is 60 seconds old (`distribution-primitives.test.mjs`) |
| Recovery killed at 13 or 14; `promoting` marker without a journal | Clean-up finishes |
| Home publishes that fail after writing | The next publish works. Extra `release-*` folders with backups stay until the person deletes them (`publication-kill-home.test.mjs`) |
| Person changed a file meanwhile | Table D |

On-disk state measured with the old order, used to build the fixtures (operation 171 = update or create, 859 = delete):

- Update: `backups/171`; `progress/` empty; `stage/` present and empty.
- Create after that update: `backups/171`, `progress/171.json`; `stage/` present and empty.
- Delete: `backups/171`, `backups/859`, `progress/171.json`, `progress/173.json`, `progress/.859.json.<pid>.<16 hex>.tmp`; `stage/` present.

## D. Person changed files after the kill

All measured in a project. Today every row except the last is refused by `recover` and publish (`RECOVERY_FAILED`). "After" follows decision 1; test: `publication-kill-person.test.mjs`.

| Change | After |
|---|---|
| Edited an updated file | Their file stays; old version and a copy of theirs go to the `recovered` folder |
| Edited a created file | Their file stays; copy saved |
| Made a file where a create had not run yet | Their file stays; copy saved. The next publish reports it as a conflict, like any unmanaged file |
| Edited a managed file this publish did not touch | Their file stays; copy saved |
| Edited a file after the commit, before clean-up | Their file stays; copy saved; publish finished |
| Deleted an updated file | Already OK today: the old version is restored |

The copy is needed because the next publish replaces edited managed files, as a normal publish does today. Until now the refusal prevented that after a kill.

## E. Other harnesses

The engine does not depend on the harness. Undisturbed `vscode` and `omp` publishes ran the same sequence of steps, but neither was killed. `publication-kill-publish.test.mjs` kills one publish of each at the update and create points.
