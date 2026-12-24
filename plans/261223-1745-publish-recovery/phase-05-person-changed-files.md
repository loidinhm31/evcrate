# Phase 05: Files the person changed or deleted

## Context Links

- [plan.md](./plan.md) decisions 1 to 3, [kill points](./reference-kill-points.md) D
- `src/distribution/publication-recovery.ts:1191-1352`
- `tests/distribution/publication-apply.test.mjs:292`, `:341`, `:464`; `tests/distribution/publication-recovery.test.mjs:472`, `:929`, `:1036`
- The copy, move and naming rules of the `recovered` folder: [phase 3](./phase-03-stuck-installs-and-restart.md)

## Overview

Priority P1, status completed. Implements owner decisions 1 and 2: keep the person's file, leave a deleted file missing, restore the rest, save both versions.

## Key Insights

- Today one edited file blocks recovery of all others, even a file the publish never touched.
- Test `:1036` has nine cases on a journal v2 *with* a recorded workspace. Eight forge the journal and fail while it is decoded or compared with the marker, before any file rule. The ninth edits the file and now recovers.
- Test `:472` uses a journal v1 that also records a workspace. The version check, not the workspace check, keeps it refusing.
- A project publish recovers itself after an error (`publication.ts:877-885`). So the publishes in tests `:292` and `:341` now end with `CAS_CONFLICT` after a complete undo, and leave no journal to examine.
- Since phase 2 a file can be recorded but not yet replaced. Then no backup exists because none was needed. That must not be confused with a lost backup.
- Once recovery succeeds, the next publish replaces edited managed files, as a normal publish does. The old refusal prevented that after a kill, so recovery must save a copy first.

## Requirements

- The person's file stays in place, byte for byte.
- The person's version, and the old version if the publish had moved it away, exist after recovery.
- A file the person deleted stays missing, except an updated or deleted-by-publish file whose backup is still waiting to be restored.
- All other files are restored or finished as usual.

## Architecture

Applies to journals v2 to v4 that record their workspace, and to operations with `kind === 'file'`. Everything else keeps refusing as today. Phase 3's rules for files without a record come first.

**The person's file.** While undoing: the current file is neither the old nor the published version. After a commit: it is not the published version, so a file set back to its old content counts too.

1. Copy it to `at-recovery/<path>` in the `recovered` folder.
2. If a backup exists, check that it equals the recorded old file and move it to `before-publish/<path>`. When the release is kept (`retain_transaction`), copy it instead, so the kept release stays complete.
3. Leave the file in place and continue.

"Published version" is the recorded snapshot. After a commit, equal content is enough: a file saved again without a change needs no copy. While undoing, a file with the old content and no backup also needs none.

Also the person's when it is not the old file, even with evcrate's content, because evcrate did not place it: a file whose `stage/<i>` is still there; and a file without a record and without a backup where an old file existed, if `progress/` exists.

**No backup where one could be expected** (an old file existed):

| State | Meaning | Result |
|---|---|---|
| No record, `progress/` exists | Not reached yet, or already restored by a killed recovery | Continue |
| No record, `progress/` is gone, no proof (below) | Nothing shows whether it was replaced | Refuse, unless the current file has the old content |
| Record, `stage/<i>` still there | Not replaced or deleted yet | Continue; no old version to save |
| Record, `stage/<i>` gone, equal file in `before-publish/` (any numbered name) | Already handled by a killed recovery | Continue |
| Record, `stage/<i>` gone, current file is the old one | Already restored | Continue |
| Record, `stage/<i>` gone, none of these | The old version is lost | Refuse, also for a delete |
| Publish committed | Clean-up had begun | Continue |

**Missing files.** With no backup, the table above decides, and "continue" leaves the file missing. A backup that is present is restored, as today: a recovery killed between removing the new file and restoring the old one leaves the same state, so evcrate cannot tell that a person deleted it. After a commit a missing file stays missing.

**Undo before the first file.** With phase 3's proof that no file was replaced, a changed or missing file no longer blocks it, also without a workspace. Copy each changed file to `at-recovery/<path>` before removing the workspace or the journal. Without that proof phase 3's rule stays: if the workspace is gone, every file must have its old content, else refuse and change nothing.

**Still refused:** a folder, link, special or oversized file at the path; a backup that differs from the recorded old file; the lost old version above; a workspace that is gone, without proof and with a changed or missing file.

## Related Code Files

- Modify: `src/distribution/publication-recovery.ts`, `src/distribution/publication-recovery-evidence.ts`, `src/distribution/publication-set-aside.ts`, `tests/distribution/publication-apply.test.mjs`, `tests/distribution/publication-recovery.test.mjs`
- Create: `tests/distribution/publication-kill-person.test.mjs`
- Delete: none

## Implementation Steps

1. Add failing tests for each row of table D and of the table above, in project and home, plus a kill at every step of such a recovery. Include: the file changed between record and replacement (from phase 2), a second edit between two killed recoveries, a kept home release, and a journal v2 and v3. For a delete: the file edited or deleted between record and backup rename (recovers), and the backup removed after it (refused). For an update and a delete: the workspace, or only `progress/` and `backups/`, removed by hand (refused). The undo before the first file killed at every step, then a file edited or deleted (recovers).
2. Add the rules before the existing refusals.
3. Change test `:464`: recovery now succeeds, the colliding file keeps its bytes, a copy exists, and the other sentinels are unchanged.
4. Change tests `:292` and `:341`: make the unfinished state with a killed child instead of a conflict. Keep what they assert: a replaced workspace, and a journal bound to another project, are refused and nothing changes.
5. Move the ninth case of `publication-recovery.test.mjs:1036` to its own test: it recovers, the person's bytes stay, both versions are saved, `user-owned.md` is unchanged. The other eight cases and all their assertions stay.

```evcrate-tasks
[
  {
    "id": "recover-keep-person-files",
    "title": "Keep files the person changed and restore the rest",
    "blocked_by": ["publish-leftover-folders"],
    "allowed_files": ["src/distribution/publication-recovery.ts", "src/distribution/publication-recovery-evidence.ts", "src/distribution/publication-set-aside.ts", "tests/distribution/publication-kill-helpers.mjs", "tests/distribution/publication-kill-person.test.mjs", "tests/distribution/publication-apply.test.mjs", "tests/distribution/publication-recovery.test.mjs"],
    "constraints": ["Never write to or remove the person's file", "Save the copy before any backup is moved or the workspace is removed", "Without a workspace, accept a changed or missing file only with the proof from phase 3", "Journals v2 to v4 with a recorded workspace only; v1 keeps refusing", "In publication-apply.test.mjs change only tests 292, 341 and 464, and keep what each protects", "In publication-recovery.test.mjs only move the changed-destination case out of test 1036; its forged cases and test 472 stay as they are"],
    "acceptance": ["Every row of table D recovers with exit 0 and the person's bytes stay in place", "A copy of the person's version, and the old version if it had been moved away, are in the recovered folder", "A deleted file stays missing in each such row of table D, and the rest is undone or finished", "A kept home release keeps all its backups", "A kill at any step of this recovery loses neither version, and a second run finishes", "A folder or link at a destination, a changed backup and a lost old version, of an updated or a deleted file, still give an error and change nothing at that path", "A workspace deleted by hand after a file was replaced or deleted is refused and nothing changes"],
    "verification": ["npm run build", "node --test tests/distribution/publication-kill-person.test.mjs tests/distribution/publication-apply.test.mjs tests/distribution/publication-recovery.test.mjs", "npm run test:publication"]
  }
]
```

## Todo List

- [x] <!-- evcrate-task:recover-keep-person-files --> Keep files the person changed and restore the rest

## Success Criteria

- No edited or deleted file blocks recovery, except the refusals listed above, and none is lost.

## Risk Assessment

- The folder then holds a mix of old files and the person's file. That is what they had before, plus their edit.
- A file edited while recovery runs: compare again just before each removal and each rename; on a difference treat it as the person's. A very small gap between check and rename remains, as in publish itself.
- An older evcrate's recovery was killed after it restored a file, and the person then edited or deleted that file: this looks like a lost old version and is refused. Rare; phase 6 says what to do.

## Security Considerations

- Copies can hold secrets from settings files. Folder mode 0700, same file modes, and a warning in the guide not to commit `.evcrate-recovered-*`.

## Next Steps

- Phase 6.
