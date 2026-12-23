# Phase 04: Leftover release folders

## Context Links

- [plan.md](./plan.md), [kill points](./reference-kill-points.md) A (home rows) and C
- `src/distribution/publication.ts:321` (`cleanupReleases`), `src/distribution/publication-recovery.ts:931`, `:995`

## Overview

Priority P1, status Pending. After some kills, every later home publish writes its files and then reports failure, because it finds a `release-*` folder it does not know.

## Key Insights

- `cleanupReleases` runs after the commit. Failing there cannot protect anything; it only misreports a publish that worked.
- Folders become unknown in three ways: a kill before the journal, an undone publish that forgets the older kept release, and a finished publish next to an older one.
- A folder without backups holds nothing of value. A folder with backups may hold the only copy of an old file.

## Requirements

- Unknown folders never fail a publish.
- Unknown folders with content are never deleted by evcrate.
- Installs already in this state work on their next publish.

## Architecture

- `cleanupReleases` applies the limits (one release, 7 days, 512 MiB) only to the current release and the ones named by the marker. It ignores every other name.
- New module `publication-leftovers.ts`: under the lock, with no journal present, remove each `release-<id>` (home) or `.evcrate-publish-<id>` (project) that is a real folder holding nothing but empty `stage/` and `progress/`. Use only `rmdirSync`, so a folder with content cannot be deleted. Call it from the recovery step that `recover` and publish share.
- `recover` still reports `none` when this was all it did.

## Related Code Files

- Modify: `src/distribution/publication.ts`, `src/distribution/publication-recovery.ts`, `tests/distribution/publication-kill-publish.test.mjs`
- Create: `src/distribution/publication-leftovers.ts`, `tests/distribution/publication-kill-home.test.mjs`
- Delete: none

## Implementation Steps

1. Add failing home tests: first upgrade, and upgrade with a kept older release; kill at the workspace, update, create, delete, all-replaced and committed points.
2. Add the fixture of an affected install: several unknown folders with backups.
3. Change `cleanupReleases`; add the module and its call.
4. Assert in the project sweep that no orphan workspace is left.

```evcrate-tasks
[
  {
    "id": "publish-leftover-folders",
    "title": "Tolerate unknown release folders and remove empty ones",
    "blocked_by": ["recovery-restartable"],
    "allowed_files": ["src/distribution/publication.ts", "src/distribution/publication-recovery.ts", "src/distribution/publication-leftovers.ts", "tests/distribution/publication-kill-helpers.mjs", "tests/distribution/publication-kill-home.test.mjs", "tests/distribution/publication-kill-publish.test.mjs"],
    "constraints": ["Remove leftovers only with rmdir, never recursively", "Never delete an unknown folder that has content", "Limits for known releases stay the same"],
    "acceptance": ["After each home kill point, recover and two more publishes exit 0", "An install with several unknown release folders publishes with exit 0 and keeps those folders unchanged", "Empty orphan folders are gone after recover or publish, in home and project", "A link or a folder with any other content is left alone"],
    "verification": ["npm run build", "node --test tests/distribution/publication-kill-home.test.mjs tests/distribution/publication-kill-publish.test.mjs", "npm run test:publication"]
  }
]
```

## Todo List

- [ ] <!-- evcrate-task:publish-leftover-folders --> Tolerate unknown release folders and remove empty ones

## Success Criteria

- No kill makes a later home publish fail.

## Risk Assessment

- An unknown folder can hold up to 512 MiB and stays until the person deletes it. Accepted, because evcrate cannot tell whether it is still needed; phase 6 documents it.

## Security Considerations

- Match the exact name patterns and reject links before reading a folder.

## Next Steps

- Phase 5.
