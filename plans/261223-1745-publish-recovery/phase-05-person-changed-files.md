# Phase 05: Files the person changed

## Context Links

- [plan.md](./plan.md) decisions 1 and 2, [kill points](./reference-kill-points.md) D
- `src/distribution/publication-recovery.ts:1191-1352`
- `tests/distribution/publication-apply.test.mjs:292`, `:464`; `tests/distribution/publication-recovery.test.mjs:1036`

## Overview

Priority P1, status Pending. Implements owner decision 1: keep the person's file, restore the rest, save both versions.

## Key Insights

- Today one edited file blocks recovery of all others, even a file the publish never touched.
- Once recovery succeeds, the next publish replaces edited managed files, as a normal publish does. The old refusal prevented that after a kill, so recovery must save a copy first.

## Requirements

- The person's file stays in place, byte for byte.
- Both the old version and the person's version exist somewhere after recovery.
- All other files are restored or finished as usual.

## Architecture

One rule for every path in the journal. The current file is neither the old nor the published version, so it is the person's:

1. Copy it to `at-recovery/<path>` in the `recovered` folder.
2. If a backup exists, move it to `before-publish/<path>`.
3. Leave the file in place and continue.

- "Published version" is the recorded snapshot. For a file without a record, the rules of phase 3 come first; an update without a record and without a backup was never touched by evcrate, so the file is the person's whatever its content.
- Applies to undone and finished publishes, and to paths the publish did not change.
- Only for journals with a recorded workspace. Older ones keep refusing (test `:1036`).
- Still refused: a folder, link or special file at the path; a backup that differs from the recorded old file; no backup and no file.
- Running it again: the backup is already in `before-publish/`, so the path counts as done.

## Related Code Files

- Modify: `src/distribution/publication-recovery.ts`, `src/distribution/publication-recovery-evidence.ts`, `src/distribution/publication-set-aside.ts`, `tests/distribution/publication-apply.test.mjs`
- Create: `tests/distribution/publication-kill-person.test.mjs`
- Delete: none

## Implementation Steps

1. Add failing tests for each row of table D, in project and home, plus a kill at every step of such a recovery.
2. Add the rule before the existing refusals.
3. Change test `:464`: recovery now succeeds, the colliding file keeps its bytes, a copy exists, and the other sentinels are unchanged.
4. Change test `:292`: the publish now ends with `CAS_CONFLICT` after a complete undo. Keep its purpose, refusing a replaced workspace, with a state made by a killed child.

```evcrate-tasks
[
  {
    "id": "recover-keep-person-files",
    "title": "Keep files the person changed and restore the rest",
    "blocked_by": ["publish-leftover-folders"],
    "allowed_files": ["src/distribution/publication-recovery.ts", "src/distribution/publication-recovery-evidence.ts", "src/distribution/publication-set-aside.ts", "tests/distribution/publication-kill-helpers.mjs", "tests/distribution/publication-kill-person.test.mjs", "tests/distribution/publication-apply.test.mjs"],
    "constraints": ["Never write to or remove the person's file", "Save the copy before any backup is moved or the workspace is removed", "Change only tests 292 and 464 in publication-apply.test.mjs, and keep what each protects"],
    "acceptance": ["Every row of table D recovers with exit 0 and the person's bytes stay in place", "The old version and a copy of the person's version are in the recovered folder", "A kill at any step of this recovery loses neither version, and a second run finishes", "A folder or link at a destination, and a changed backup, still give an error and change nothing at that path"],
    "verification": ["npm run build", "node --test tests/distribution/publication-kill-person.test.mjs tests/distribution/publication-apply.test.mjs tests/distribution/publication-recovery.test.mjs", "npm run test:publication"]
  }
]
```

## Todo List

- [ ] <!-- evcrate-task:recover-keep-person-files --> Keep files the person changed and restore the rest

## Success Criteria

- No file of the person can block recovery, and none is lost.

## Risk Assessment

- The folder then holds a mix of old files and the person's file. That is what they had before, plus their edit.
- A file edited while recovery runs: compare again just before each rename; on a difference treat it as the person's.

## Security Considerations

- Copies can hold secrets from settings files. Folder mode 0700, same file modes, and a warning in the guide not to commit `.evcrate-recovered-*`.

## Next Steps

- Phase 6.
