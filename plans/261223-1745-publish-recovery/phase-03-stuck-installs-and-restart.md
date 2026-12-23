# Phase 03: Stuck installs and restartable recovery

## Context Links

- [plan.md](./plan.md), [kill points](./reference-kill-points.md) B and C
- `src/distribution/publication-recovery.ts:1034` (`cleanup`), `:1114` (`assertMarkerMatches`), `:1191`
- `src/distribution/publication.ts:490` (`restoreNoPromotion`)
- `tests/distribution/publication-recovery.test.mjs:324-400`, `:472`

## Overview

Priority P1, status Pending. Recognise what the old order left behind, and let recovery continue after it was killed itself.

## Key Insights

- An updated file has its proof on disk: the old version is in `backups/` and the staged file is gone. A created file has none.
- v2.10 to v2.11 (journal v3) used the same order and the same workspace folders as v3.x (journal v4). The same rule fits both.
- The marker is written as `recovered` only after every file is restored. That marker is the proof that only clean-up is left.
- Matching content does not prove who made a created file. Test `:472` asserts that refusal; its fixture has no `stage/` folder, so requiring `stage/` keeps it valid.

## Requirements

- All rows of tables B and C work, without touching anything by hand.
- A file is deleted only when evcrate provably wrote it. Otherwise it is moved.
- Damaged or forged state is refused as today.

## Architecture

**Unrecorded file with evcrate's content** (new module `publication-recovery-evidence.ts`). Applies only when the journal is `promoting` with a recorded workspace and `stage/` is a real folder; without those, refuse as today.

- Update, `backups/<i>` equals the old file, `stage/<i>` is gone: the replacement ran. Remove the file and restore the backup.
- Update, backup equal, `stage/<i>` still there: evcrate did not place this file. Move it to the `recovered` folder and restore the backup.
- Create: nothing proves who made the file. Move it to the `recovered` folder.
- Delete: the existing branch already restores it.

**`recovered` folder** (new module `publication-set-aside.ts`): `<project>/.evcrate-recovered-<release id>/` or `~/.evcrate/publication/recovered-<release id>/`, made only when needed. `at-recovery/<path>` holds what was in place when recovery ran; `before-publish/<path>` holds an old version that could not be put back (phase 5). It is on the same volume as the workspace, so a move is one rename. Never overwrite: same content is skipped, other content gets a numbered name. Running recovery again must give the same result.

**Restart.** With a journal present, a marker with status `recovered`, the same release id, and `managed_paths` equal to the journal's previous ones means: skip the files, finish clean-up. A half-removed or missing workspace is fine in that state.

**Undo before the first file.** `restoreNoPromotion` changes its order to: marker, workspace, journal last. Recovery accepts a journal without any record when every destination still equals its old state: with the previous marker or none, and with the workspace missing.

**Marker without a journal** (old installs only). Marker v2 or v3 `promoting` and its workspace gone: write it as `recovered` with the previous ownership. If the workspace exists, refuse.

## Related Code Files

- Modify: `src/distribution/publication-recovery.ts`, `src/distribution/publication.ts`
- Create: `src/distribution/publication-recovery-evidence.ts`, `src/distribution/publication-set-aside.ts`, `tests/distribution/publication-kill-stuck.test.mjs`, `tests/distribution/publication-kill-recovery.test.mjs`
- Delete: none

## Implementation Steps

1. Build the stuck fixtures: kill a new publish right after the replacement, then remove that file's record (update, create) or put a temporary record in its place (delete). Compare with the listings in table C. Repeat the update and create for a journal v3, from the existing v3 fixture.
2. Add the two modules and call them from the operation loop. Keep new logic out of the 1352-line file.
3. Kill recovery at every step, for an undone and for a finished publish; also with half the workspace removed.
4. Reorder `restoreNoPromotion`; kill it at every step (a publish that fails before its first file).
5. Run the checks.

```evcrate-tasks
[
  {
    "id": "recover-stuck-installs",
    "title": "Recover installs left stuck by the old order",
    "blocked_by": ["publish-record-first"],
    "allowed_files": ["src/distribution/publication-recovery.ts", "src/distribution/publication-recovery-evidence.ts", "src/distribution/publication-set-aside.ts", "tests/distribution/publication-kill-helpers.mjs", "tests/distribution/publication-kill-stuck.test.mjs"],
    "constraints": ["Never delete a created file that has no record; move it", "Remove an updated file without a record only with all listed conditions", "New modules stay under 200 lines", "Do not change test publication-recovery.test.mjs:472"],
    "acceptance": ["The update, create and delete fixtures recover and the next publish works, in project and home", "Journal v3 fixtures recover too", "No stage folder, or a backup that differs from the recorded old file, still gives RECOVERY_FAILED and leaves that file and its backup as they are", "The moved file keeps its bytes and is never overwritten by a second recovery"],
    "verification": ["npm run build", "node --test tests/distribution/publication-kill-stuck.test.mjs tests/distribution/publication-recovery.test.mjs"]
  },
  {
    "id": "recovery-restartable",
    "title": "Let a killed recovery or undo be finished",
    "blocked_by": ["recover-stuck-installs"],
    "allowed_files": ["src/distribution/publication-recovery.ts", "src/distribution/publication-recovery-evidence.ts", "src/distribution/publication.ts", "tests/distribution/publication-kill-helpers.mjs", "tests/distribution/publication-kill-recovery.test.mjs"],
    "constraints": ["Accept a missing workspace only with a recovered marker of the same release or with every destination unchanged", "Remove the journal last in every path", "Refuse a promoting marker without a journal while its workspace exists"],
    "acceptance": ["Recovery killed at any step finishes when run again, in project and home", "It also finishes with a half-removed workspace", "A publish killed while undoing before its first file recovers at every step", "A promoting marker without journal and workspace is cleared, and no file changes"],
    "verification": ["npm run build", "node --test tests/distribution/publication-kill-recovery.test.mjs", "npm run test:publication"]
  }
]
```

## Todo List

- [ ] <!-- evcrate-task:recover-stuck-installs --> Recover installs left stuck by the old order
- [ ] <!-- evcrate-task:recovery-restartable --> Let a killed recovery or undo be finished

## Success Criteria

- Every row of tables B and C is OK, except the home release folders (phase 4) and person-changed files (phase 5).

## Risk Assessment

- A person's own file with exactly evcrate's content, at a create that had not run, is moved too. It is not lost, and evcrate's next publish puts the same content there.
- Someone deleted the workspace by hand, with the only backups in it: still refused unless all files are unchanged. evcrate cannot restore what is gone.
- Accepting more states could hide tampering. Keep the identity, digest and symlink checks before any new branch.

## Security Considerations

- Create the `recovered` folder with mode 0700; reject links in its path; keep file modes.

## Next Steps

- Phase 4.
