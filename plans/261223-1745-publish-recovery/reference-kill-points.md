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
| Same, home, last steps of the commit: older release kept (`publication.ts:655-675`) | marker names the older release, journal does not | Not measured. Read: `recover` clears the name, then **every later publish fails** | OK, the name is kept | `publication-kill-home.test.mjs`, every step |
| Same, home, own backups dropped for age or size | journal says "kept", folder gone | Not measured. Read: **stuck** | OK, finished | same, with a shifted clock |
| Before the lock is removed (57) | lock of a dead process | OK | OK | Sweep |

**Publishing straight after a kill, without `recover`.** Works today for the same build wherever `recover` works. A project publish of an *older* build does not: it checks for conflicts against the unfinished marker before it recovers (`publication.ts:853-861`, read, not measured), so a file that the killed publish was about to delete looks like the person's. After: OK. Test: `publication-kill-publish.test.mjs`.

If the older release was already removed from the marker when the kill came (before the second marker write, `publication.ts:668`), its folder stays as an unknown leftover (table C).

An undone publish can leave empty folders (1 in the upgrade, 94 in the empty project): decision 4 in [plan.md](./plan.md).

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
| Replaced update (or merged settings file) without a record | New file removed, old one restored from `backups/`, undone |
| Placed create without a record | The file has evcrate's content but nothing proves evcrate wrote it, so it is **moved** to the `recovered` folder, never deleted; undone |
| Temporary record in `progress/` | Ignored; undone |
| Empty `publish.lock` | Cleared once it is 60 seconds old (`distribution-primitives.test.mjs`) |
| Recovery killed at 13 or 14; `promoting` marker without a journal | Clean-up finishes |
| Home publishes that fail after writing | The next publish works. Extra `release-*` folders with backups stay until the person deletes them (`publication-kill-home.test.mjs`) |
| Person deleted the workspace of an unfinished publish | Still refused, because the old versions in it are gone. Works once every file has its old content again, or if none was changed (`publication-kill-recovery.test.mjs`) |
| Person changed a file meanwhile | Table D |

On-disk state measured with the old order, used to build the fixtures (operation 171 = update or create, 859 = delete):

- Update: `backups/171`; `progress/` empty; `stage/` present and empty.
- Create after that update: `backups/171`, `progress/171.json`; `stage/` present and empty.
- Delete: `backups/171`, `backups/859`, `progress/171.json`, `progress/173.json`, `progress/.859.json.<pid>.<16 hex>.tmp`; `stage/` present.

## D. Person changed files after the kill

Edits were measured in a project; deletions, except of an updated file, were read from the code. Today every row except the last two is refused by `recover` and publish (`RECOVERY_FAILED`). "After" follows decisions 1 and 2; test: `publication-kill-person.test.mjs`.

| Change | After |
|---|---|
| Edited an updated file | Their file stays; old version and a copy of theirs go to the `recovered` folder |
| Edited a file that was recorded but not yet replaced | Their file stays; copy saved. There is no old version to save |
| Edited a created file | Their file stays; copy saved |
| Made a file where a create had not run yet | Their file stays; copy saved. The next publish reports it as a conflict, like any unmanaged file |
| Edited a managed file this publish did not touch | Their file stays; copy saved |
| Edited a file after the commit, before clean-up | Their file stays; copy saved; publish finished |
| Deleted a file this publish did not touch, or had not reached yet | Stays missing; the rest is undone |
| Deleted a file after the commit, before clean-up | Stays missing; publish finished |
| Deleted a created file | Already OK today: there was no old version, so it stays missing |
| Deleted an updated file, publish not finished | Already OK today: the old version is restored. It cannot stay missing, because a recovery killed between removing the new file and restoring the old one leaves exactly the same state |

The copy is needed because the next publish replaces edited managed files, as a normal publish does today. Until now the refusal prevented that after a kill.

## E. Other harnesses

The engine does not depend on the harness. Undisturbed `vscode` and `omp` publishes ran the same sequence of steps, but neither was killed. `pi` alone also uses the actions `merge-create` and `merge-update` (`src/distribution/pi-settings.ts:106`), so recovery must decide by "was there an old file" and never by action name. `publication-kill-publish.test.mjs` kills one publish of `vscode`, `omp` and `pi` at the update and create points; `publication-kill-stuck.test.mjs` covers a stuck `pi` settings file.
