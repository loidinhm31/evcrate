# Phase 03: Stuck installs and restartable recovery

## Context Links

- [plan.md](./plan.md), [kill points](./reference-kill-points.md) B and C
- `src/distribution/publication-recovery.ts:1034` (`cleanup`), `:1114` (`assertMarkerMatches`), `:1191`
- `src/distribution/publication.ts:490` (`restoreNoPromotion`)
- `tests/distribution/publication-recovery.test.mjs:324-400`, `:472`

## Overview

Priority P1, status completed. Recognise what the old order left behind, and let recovery continue after it was killed itself.

## Key Insights

- An updated file has its proof on disk: the old version is in `backups/` and the staged file is gone. A created file has none.
- v2.10 to v2.11 (journal v3) used the same order and the same workspace folders as v3.x (journal v4). The same rule fits both.
- The marker is written as `recovered` only after every file is restored. That marker is the proof that only clean-up is left.
- Every engine since journal v2 writes `progress/<i>.json` and never marks an operation `promoted` inside a `promoting` journal; only test fixtures do that. With such a fixture and `progress/` already removed, `assertPromotionEvidence` (`:544`) refuses before any file is looked at.
- `pi` names its actions `merge-create` and `merge-update`. Decide by `before.present`, never by action name.
- Matching content does not prove who made a created file. Test `:472` asserts that refusal; its fixture has no `stage/` folder, so requiring `stage/` keeps it valid.

## Requirements

- All rows of tables B and C work, without touching anything by hand.
- A file is deleted only when evcrate provably wrote it. Otherwise it is moved or refused.
- A kill during any copy or move leaves a state that the next run finishes, without broken or repeated copies.
- Damaged or forged state is refused as today.

## Architecture

**Unrecorded file with evcrate's content** (new module `publication-recovery-evidence.ts`). Applies only when the journal is v2 or later, `promoting`, with a recorded workspace and `stage/` is a real folder; without those, refuse as today.

- Old file existed, `backups/<i>` equals it, `stage/<i>` is gone: the replacement ran. Remove the file and restore the backup.
- Same, but `stage/<i>` is still there: evcrate did not place this file. Refuse; phase 5 keeps it as the person's.
- No old file, `stage/<i>` gone: nothing proves who made the file. Move it to the `recovered` folder.
- No old file, `stage/<i>` still there: evcrate did not place it. Refuse; phase 5 keeps it.
- Delete: the existing branch already restores it.

**Restore order** for a recorded update or delete: remove the published file, remove `progress/<i>.json`, rename the backup back. A kill in between leaves "no record, no file, backup present", which `:1308` already restores, also in an older evcrate. Without this order, a kill after the rename followed by an edit looks like a lost backup. Compare the file again just before removing it and just before the rename. Keep the plain rename: a link followed by an unlink could leave the old file and its backup side by side, which `:1303` refuses.

**`recovered` folder** (new module `publication-set-aside.ts`): `<project>/.evcrate-recovered-<release id>/` or `~/.evcrate/publication/recovered-<release id>/`, made only when needed. `at-recovery/<path>` holds what was in place when recovery ran; `before-publish/<path>` holds an old version that could not be put back (phase 5). It is on the same volume as the workspace. Files only (`kind === 'file'`); every folder on the way must be real, not a link.

- **Name.** Compare the content with `<path>`, then `<path>.1`, `<path>.2`, ... Equal to one of them: already saved, write nothing. Otherwise use the first free name, up to `<path>.99`. Refuse if all are taken, or if one of the names tried is a link, a folder or anything else that is not a regular file. Never overwrite. So a second run adds nothing.
- **Move.** Link to the free name, then unlink the source (plain rename where links are unsupported, after checking that the name is free). If an equal regular file is already saved, confirm its hash, then unlink the source. A kill between the two steps leaves both; the next run takes this second path.
- **Copy.** Read with the size limit and no-follow. Write to one fixed file `.partial` in the `recovered` folder (exclusive, no-follow, same mode bits), fsync, check that the bytes still match the source, then place it as in Move. Delete an old `.partial` whenever recovery opens this folder, also when nothing is left to copy; the publish lock makes that safe. So a half-written copy never gets a final name.

**Restart.** Only clean-up is left when the journal is not `committed` and the marker is exactly the one recovery writes for this journal: equal, as canonical JSON, to `recoveredMarker(journal, <harness record in place>)`. That covers every field, and the builder has produced the same fields since journal v2. Anything else takes the normal path, which refuses a `recovered` marker that does not fit. Decide this after the root checks and before `assertMarkerMatches`. Then check the workspace identity if the workspace exists, skip `assertPromotionEvidence` and the files, run `cleanup`, return `rolled-back`. A half-removed or missing workspace is fine. A home `harness` record that the journal does not have is taken over as it is, and must be `complete` or `recovered`. Journal v2 or later with a recorded workspace only.

**Undo before the first file.** `restoreNoPromotion` changes its order to: marker, workspace, journal last. Recovery accepts a journal without any record when every destination still has its old content and no backup exists: with the previous marker, none, or a `promoting` one of the same release (left by the old order), and with the workspace missing or half removed. Compare content only, so a file put back from Git counts. Check all files first; on a difference refuse and change nothing.

**Proof that no file was replaced.** Phase 5 may relax the rule above only with one of these:

- The journal is `staged`: it becomes `promoting` before the first file.
- The marker is the previous one. Its record for the journal's phase is `complete` or `recovered`, names another release, and its `managed_paths` equal the journal's previous ones. Only the new undo order leaves this next to a `promoting` journal.
- There is no marker or no such record, the journal has no previous ownership, and no operation had an old file.

A `promoting` marker of the same release is never proof: a publish killed halfway whose workspace someone deleted looks the same, and its old versions are gone.

**Marker without a journal** (old installs only). Marker v2 or v3 `promoting` and its workspace gone:

- Change only the `promoting` record(s) to `recovered` with their previous ownership and no kept release. A `complete` or `recovered` record next to it stays as it is.
- Return `rolled-back` with the release id, targets and bindings of the changed record(s), so that `recoveryPayload` (`publication.ts:446-467`) accepts the result. A release id given by the person is compared with the changed record.
- Refuse when the workspace exists, when two `promoting` records name different releases, and for a v1 marker.
- The dry run and the reader of installed harnesses keep refusing this marker (`publication-installed-targets.test.mjs`); only `recover` and publish clear it.

## Related Code Files

- Modify: `src/distribution/publication-recovery.ts`, `src/distribution/publication.ts`
- Create: `src/distribution/publication-recovery-evidence.ts`, `src/distribution/publication-set-aside.ts`, `tests/distribution/publication-kill-stuck.test.mjs`, `tests/distribution/publication-kill-recovery.test.mjs`
- Delete: none

## Implementation Steps

1. Build the stuck fixtures: kill a new publish right after the replacement, then remove that file's record (update, create) or put a temporary record in its place (delete). Compare with the listings in table C. Repeat the update and create for a journal v3, from the existing v3 fixture, and the update for the merged settings file of `pi`.
2. Add the two modules and call them from the operation loop. Keep new logic out of the 1352-line file.
3. Test the `recovered` folder on its own: kill at every step of a copy and of a move, run again, and expect one intact copy, no `.partial` and no source.
4. Kill recovery at every step, for an undone and for a finished publish; also with half the workspace removed, and once with a journal v2 that has `promoted` inside and no `progress/`.
5. Reorder `restoreNoPromotion`; kill it at every step (a publish that fails before its first file). Build the states the old order left behind as well.
6. Clear a `promoting` marker without a journal, in project and in home v2 with a `complete` record next to it.
7. Run the checks.

```evcrate-tasks
[
  {
    "id": "recover-stuck-installs",
    "title": "Recover installs left stuck by the old order",
    "blocked_by": ["publish-record-first"],
    "allowed_files": ["src/distribution/publication-recovery.ts", "src/distribution/publication-recovery-evidence.ts", "src/distribution/publication-set-aside.ts", "tests/distribution/publication-kill-helpers.mjs", "tests/distribution/publication-kill-stuck.test.mjs"],
    "constraints": ["Never delete a created file that has no record; move it", "Remove an updated file without a record only with all listed conditions", "Decide by before.present, not by action name", "Every copy gets its final name only when complete; nothing is overwritten", "New modules stay under 200 lines", "Do not change test publication-recovery.test.mjs:472"],
    "acceptance": ["The update, create and delete fixtures recover and the next publish works, in project and home", "The stuck pi settings file recovers", "Journal v3 fixtures recover too", "No stage folder, or a backup that differs from the recorded old file, still gives RECOVERY_FAILED and leaves that file and its backup as they are", "The moved file keeps its bytes and is never overwritten by a second recovery", "A kill at any step of a copy or move, then a second run, leaves exactly one intact saved file per content"],
    "verification": ["npm run build", "node --test tests/distribution/publication-kill-stuck.test.mjs tests/distribution/publication-recovery.test.mjs"]
  },
  {
    "id": "recovery-restartable",
    "title": "Let a killed recovery or undo be finished",
    "blocked_by": ["recover-stuck-installs"],
    "allowed_files": ["src/distribution/publication-recovery.ts", "src/distribution/publication-recovery-evidence.ts", "src/distribution/publication.ts", "tests/distribution/publication-kill-helpers.mjs", "tests/distribution/publication-kill-recovery.test.mjs"],
    "constraints": ["Accept a missing workspace only with the exact recovered marker of this journal or with the old content at every destination", "Restart never applies to a committed journal", "Remove the journal last in every path", "Refuse a promoting marker without a journal while its workspace exists", "Never change a marker record that is not promoting"],
    "acceptance": ["Recovery killed at any step finishes when run again, in project and home", "It also finishes with a half-removed workspace, including a journal v2 with promoted inside and no progress folder", "A replaced workspace is still refused during clean-up", "A recovered marker with any field changed, or next to a committed journal, is refused and the workspace stays", "After a kill past an update or a delete, with the workspace then deleted by hand, recovery is refused and changes nothing; with the old content put back it recovers", "A publish killed while undoing before its first file recovers at every step", "A promoting marker without journal and workspace is cleared, no file changes, and a complete record next to it is unchanged"],
    "verification": ["npm run build", "node --test tests/distribution/publication-kill-recovery.test.mjs", "npm run test:publication"]
  }
]
```

## Todo List

- [x] <!-- evcrate-task:recover-stuck-installs --> Recover installs left stuck by the old order
- [x] <!-- evcrate-task:recovery-restartable --> Let a killed recovery or undo be finished

## Success Criteria

- Every row of tables B and C is OK, except the home release folders (phase 4) and person-changed files (phase 5).

## Risk Assessment

- A person's own file with exactly evcrate's content, at a create that had not been staged yet, is moved too. It is not lost, and evcrate's next publish puts the same content there.
- Someone deleted the workspace by hand, with the only backups in it: still refused unless every file has its old content. evcrate cannot restore what is gone. An undo that an older evcrate left without its workspace looks the same, so it is refused too if a file was changed since.
- Accepting more states could hide tampering. Keep the identity, digest and symlink checks before any new branch.

## Security Considerations

- Create the `recovered` folder with mode 0700; reject links in its path; keep file modes.

## Next Steps

- Phase 4.
