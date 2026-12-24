# Phase 01: Lock file

## Context Links

- [plan.md](./plan.md), [kill points](./reference-kill-points.md) A and C
- `src/filesystem/locking.ts:87-120`, `src/filesystem/atomic.ts`, `tests/filesystem/distribution-primitives.test.mjs:188-244`

## Overview

Priority P1, status completed. A kill between creating `publish.lock` and writing it leaves an empty file that blocks publish and recover for good.

## Key Insights

- `acquireLock` creates the file, then writes the owner. `readLockMetadata` returns false for an empty file, which counts as "busy".
- `vscode-settings.test.mjs` is in no `test:*` script, so it is run by name here.
- `withLock` is shared by publish, promotion, bots, scopes and VS Code settings. The fix reaches all of them, so mutual exclusion must not weaken.
- After writing, `acquireLock` reads the path again and requires its own token. A slow owner whose empty lock was cleared therefore fails instead of running without a lock.

## Requirements

- The lock appears under its name only with complete content.
- An empty lock left by an older evcrate is cleared. A lock with unreadable content is still refused.
- Same lock content, name and error codes.

## Architecture

- Write the metadata to `.<name>.<pid>.<16 hex>.tmp` (exclusive, no-follow), fsync, `linkSync` to the lock name. Build the path from `dirname(path)` and `basename(path)`, because `name` may contain folders. `EEXIST` takes today's path for an existing lock. Unlink the temporary file in `finally`, on every way out.
- Where links are unsupported (`EPERM`, `ENOTSUP`, `EOPNOTSUPP`, `ENOSYS`), create the file directly as today.
- An existing lock is stale when `lstatSync` shows a regular file, not a link, of 0 bytes with a finite modification time more than 60 seconds ago. Quarantine as today: rename, then confirm the same device and inode and still 0 bytes, then unlink. If it is no longer empty, fail.

## Related Code Files

- Modify: `src/filesystem/locking.ts` (160 lines; stay under 200), `tests/filesystem/distribution-primitives.test.mjs`
- Create, delete: none

## Implementation Steps

1. Add failing tests: empty lock older than 60 seconds (set with `utimesSync`), empty lock that is fresh, no temporary file left after normal use, after `EEXIST` and in the fallback, link unsupported, a link in place of the lock.
2. Change `acquireLock`; extend the stale check and the quarantine.
3. Run the checks.

```evcrate-tasks
[
  {
    "id": "publish-lock-atomic",
    "title": "Create the lock complete and clear old empty locks",
    "blocked_by": [],
    "allowed_files": ["src/filesystem/locking.ts", "tests/filesystem/distribution-primitives.test.mjs"],
    "constraints": ["Lock name, content and error codes stay the same", "A lock with unreadable non-empty content is still refused", "Keep the token check after acquiring", "Keep locking.ts under 200 lines"],
    "acceptance": ["The lock name never exists with incomplete content where hard links work", "An empty lock older than 60 seconds is cleared; a newer one gives PUBLICATION_FAILED", "Two processes still cannot hold the lock together, with and without hard links", "No temporary file is left after success, a busy lock or the fallback", "The existing lock tests pass unchanged"],
    "verification": ["npm run build", "npm run test:primitives", "npm run test:bots", "npm run test:scopes", "node --test tests/distribution/vscode-settings.test.mjs"]
  }
]
```

## Todo List

- [x] <!-- evcrate-task:publish-lock-atomic --> Create the lock complete and clear old empty locks

## Success Criteria

- A kill at any step of taking the lock leaves nothing that blocks the next command.

## Risk Assessment

- A process paused for over a minute between creating and writing (fallback or older evcrate): it finds another token and fails. Test this order explicitly.
- A killed process can leave a small `.publish.lock.*.tmp`. Harmless; nothing reads it.

## Security Considerations

- Keep the no-follow and exclusive flags on the temporary file.

## Next Steps

- Phase 2; its sweep needs the lock steps to be safe.
