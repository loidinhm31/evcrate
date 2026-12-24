# Phase 04: Leftover release folders

## Context Links

- [plan.md](./plan.md), [kill points](./reference-kill-points.md) A (home rows) and C
- `src/distribution/publication.ts:321` (`cleanupReleases`), `:655-675` (end of a commit), `src/distribution/publication-recovery.ts:931`, `:995`

## Overview

Priority P1, status completed. After some kills, every later home publish writes its files and then reports failure, because it finds a `release-*` folder it does not know.

## Key Insights

- `cleanupReleases` runs after the commit. Failing there cannot protect anything; it only misreports a publish that worked.
- Folders become unknown in three ways: a kill before the journal, an undone publish that forgets the older kept release, and a finished publish next to an older one.
- At the end of a home commit the marker may be corrected to name an older kept release, or none if the new one was dropped for age or size. The journal still holds the first value. Recovery writes the journal's value over the marker, or refuses because the dropped folder is missing (`publication-recovery.ts:1281`, `:1291-1295`, `:1344`).
- The workspace gets `stage/` first and `progress/` later, so an orphan can hold only one of them, or nothing.
- A folder without backups holds nothing of value. A folder with backups may hold the only copy of an old file.

## Requirements

- Unknown folders never fail a publish.
- Unknown folders with content are never deleted by evcrate.
- Installs already in this state work on their next publish.
- A kill at the end of a home commit does not forget the kept older release.

## Architecture

- `cleanupReleases` applies the limits (one release, 7 days, 512 MiB) only to the current release and the ones named by the marker. It ignores every other name.
- **End of a commit.** When the journal is `committed` and the marker is already `complete` for the same release, the marker is newer than the journal. Keep its `retained_release_id` if that folder exists, else write none; accept the missing workspace even if the journal says it is kept. In every other case use the journal's value, as today.
- New module `publication-leftovers.ts`: remove each `release-<id>` (home) or `.evcrate-publish-<id>` (project) that is a real folder, not named by the marker, and whose entries are any subset of `stage/` and `progress/`, each a real empty folder. Use only `rmdirSync`, so a folder with content cannot be deleted.
- Call it at the end of `recoverAndMigrateHomeStateUnlocked` and `recoverAndMigrateProjectStateUnlocked`, which `recover` and publish share: under the lock, after recovery and after the old-format clean-up, and only when neither a journal nor `.legacy-cleanup.json` exists.
- `recover` still reports `none` when this was all it did.

## Related Code Files

- Modify: `src/distribution/publication.ts`, `src/distribution/publication-recovery.ts`, `tests/distribution/publication-kill-publish.test.mjs`
- Create: `src/distribution/publication-leftovers.ts`, `tests/distribution/publication-kill-home.test.mjs`
- Delete: none

## Implementation Steps

1. Add failing home tests: first upgrade, and upgrade with a kept older release; kill at the workspace, update, create, delete, all-replaced and committed points, and at every step of `publication.ts:655-675`, both with an older release kept and with the new one dropped (the preload shifts the clock in the child).
2. Add the fixture of an affected install: several unknown folders with backups.
3. Change `cleanupReleases` and the end of a committed recovery; add the module and its call.
4. Assert in the project sweep that no orphan workspace is left, also after the kill between `stage/` and `progress/`.

```evcrate-tasks
[
  {
    "id": "publish-leftover-folders",
    "title": "Tolerate unknown release folders and remove empty ones",
    "blocked_by": ["recovery-restartable"],
    "allowed_files": ["src/distribution/publication.ts", "src/distribution/publication-recovery.ts", "src/distribution/publication-leftovers.ts", "tests/distribution/publication-kill-helpers.mjs", "tests/distribution/publication-kill-home.test.mjs", "tests/distribution/publication-kill-publish.test.mjs"],
    "constraints": ["Remove leftovers only with rmdir, never recursively", "Never delete an unknown folder that has content", "Limits for known releases stay the same", "Never touch a folder the marker names, and do nothing while a journal or .legacy-cleanup.json exists"],
    "acceptance": ["After each home kill point, recover and two more publishes exit 0", "After a kill at each step of the end of a home commit, the marker names a kept release only if its folder exists, and names the older one if it did before the kill", "An install with several unknown release folders publishes with exit 0 and keeps those folders unchanged", "Empty orphan folders, also with only stage/ or nothing inside, are gone after recover or publish, in home and project", "A link or a folder with any other content is left alone"],
    "verification": ["npm run build", "node --test tests/distribution/publication-kill-home.test.mjs tests/distribution/publication-kill-publish.test.mjs", "npm run test:publication"]
  }
]
```

## Todo List

- [x] <!-- evcrate-task:publish-leftover-folders --> Tolerate unknown release folders and remove empty ones

## Success Criteria

- No kill makes a later home publish fail.

## Risk Assessment

- An unknown folder can hold up to 512 MiB and stays until the person deletes it. Accepted, because evcrate cannot tell whether it is still needed; phase 6 documents it.

## Security Considerations

- Match the exact name patterns and reject links before reading a folder.

## Next Steps

- Phase 5.
