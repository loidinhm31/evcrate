# EVCrate replies for phase 1 (saved verbatim by the coordinator)

## msg_5f5fb0cf4733

Status: done

Worktree: /home/loidinh/orca/workspaces/evcrate/publish-recovery · Branch: feat/publish-recovery · Base: d7fdcc0f9b4d8fd6f466309eafb4a802ea1fe1fc · Head: c6a8fdd4eb141844d1a6b154408fd9033da11a5a

## Changed files

- src/filesystem/locking.ts (197 lines)
- tests/filesystem/distribution-primitives.test.mjs (12 new tests; existing tests unchanged, only the import lines grew)

What changed:
- The lock is written to `.<name>.<pid>.<16 hex>.tmp`, synced, then hard-linked to its name. The temporary file is removed on every way out. On `EPERM`, `ENOTSUP`, `EOPNOTSUPP` or `ENOSYS` the lock is created directly, as before.
- An empty regular lock file older than 60 seconds is cleared through the existing quarantine. Fresh empty locks, unreadable content and links are still refused.
- Added beyond the plan text: if the file moved to quarantine is not the stale lock that was read, because another process took the lock meanwhile, it is linked back (never over a newer lock) and the command still fails with `PUBLICATION_FAILED`. Before, the live lock lost its name while its owner was running, so a third process could enter. Clearing empty locks would have opened this path to more cases.
- A write or sync error while taking the lock now gives `PUBLICATION_FAILED`. Before, it surfaced as a raw Node error.

Acceptance, by test name:

| Item | Test |
|---|---|
| Lock name never has incomplete content with hard links | `a process killed at any step of taking the lock never blocks the next one` (SIGKILL before each file-system step) |
| Old empty lock cleared, newer one refused | `an old empty lock is cleared and a fresh one is busy` (both modes; 61 s cleared; 0 s, 50 s and a future time refused) |
| Two processes cannot hold it together | `concurrent processes never hold the lock together` (4 processes, both modes) |
| No temporary file left | `taking the lock leaves no temporary file` (both modes, success and busy), `the lock is created directly only where hard links are unsupported` |
| Risk Assessment order: owner paused between creating and writing | `an owner paused between creating and writing its lock fails once it was cleared` (new owner still holding, and already released) |
| Existing lock tests unchanged | pass |

Before the change, 8 of the 12 new tests failed. The other 4 (no temporary file, concurrent processes; both modes) guard behaviour that already held.

## Verification

All test runs were on the final file contents, with TMPDIR under /var/tmp (removed afterwards).

| Command | Exit | Result |
|---|---|---|
| `npm run build` | 0 | compiled, no errors |
| `npm run test:primitives` | 0 | 36 pass, 0 fail, 0 skipped |
| `npm run test:bots` | 0 | 130 pass, 0 fail, 0 skipped |
| `npm run test:scopes` | 0 | 5 pass, 0 fail, 0 skipped |
| `node --test tests/distribution/vscode-settings.test.mjs` | 0 | 13 pass, 0 fail, 0 skipped |
| `git diff --check <base>..HEAD` | 0 | no output |
| `git diff --name-only <base>..HEAD` | 0 | the two owned files |
| `git status --porcelain` | 0 | empty |
| extra: `node --test tests/distribution/publication-apply.test.mjs` | 0 | 19 pass, 0 fail, 0 skipped |
| extra: `node --test tests/distribution/publication-recovery.test.mjs` | 0 | 32 pass, 0 fail, 0 skipped |
| extra: lock tests of the primitives file, repeated 8 times | 0 | all 8 runs passed |

The full `test:publication` was not run; it is not in this handoff's list.

The worktree had no dependencies, so I ran `npm ci` there; no tracked file changed. Git skipped the commit-msg hook because the file is not executable in a new worktree. One commit, nothing pushed. Main checkout: same 50 untracked entries as at intake. Plan files and task status were not touched.

## Candidate Memory Facts

- [ADD] `withLock` in `src/filesystem/locking.ts` hard-links a complete temporary file to the lock name and creates the lock directly only on EPERM, ENOTSUP, EOPNOTSUPP or ENOSYS; an empty lock is cleared once it is older than 60 seconds.
- [ADD] In `tests/filesystem/distribution-primitives.test.mjs`, `withFileSystem` replaces `node:fs` functions for the test's own imports too, so an override must call an original saved beforehand or it calls itself.
- [ADD] A new evcrate worktree has no dependencies; run `npm ci` in it before the first build.

## Open questions

None that block phase 1. Two limits to know:
- Without hard links, a live lock that was moved while a stale one was being cleared cannot be put back and stays as `.publish.lock.stale-*`, as today. This needs another process to take the lock between two adjacent steps of the clearing process.
- From memory, not verified here: on Windows, Node may report a volume without hard links (FAT, exFAT) as `EISDIR`, which is not in the plan's list. The lock would then fail with `PUBLICATION_FAILED` there. Worth checking in the separate Windows work.


## msg_86e0994f7447

Status: done
Cause:
- W1: confirmed. In c6a8fdd4, `createLock` (`src/filesystem/locking.ts:116-128`) opened the temporary file inside the block whose `catch` reads any `EEXIST` as "a lock exists" and whose `finally` deletes the temporary name. An entry already at that name was therefore taken for a lock and deleted. The new test failed on the old code because the planted entry was gone.
- W2: confirmed. None of the five cases had a test.
Reroute: none

## Worktree · Branch · Base · Head
- Worktree: `/home/loidinh/orca/workspaces/evcrate/publish-recovery`
- Branch: `feat/publish-recovery`
- Base: `d7fdcc0f9b4d8fd6f466309eafb4a802ea1fe1fc`
- Head: `8fed24227e39d75d72990916814f86ba7acc75a1` (amended, the only commit over base; before amending, no branch but this one held c6a8fdd4)

## Changed files
- `src/filesystem/locking.ts` (199 lines)
  - W1: the temporary file is now opened before that block (line 118). If the open fails, the command stops with `PUBLICATION_FAILED` and deletes nothing. After that, `EEXIST` can only mean the lock name itself.
  - `NO_FOLLOW` became one `NEW_FILE` flag constant and `writeNewFile` became `writeAndClose`, to stay under 200 lines. Exports, lock name, lock content and error codes are unchanged.
- `tests/filesystem/distribution-primitives.test.mjs`, W2:
  - Case 1, line 547: the newer lock is untouched, the moved live lock is kept as `.stale-*`, and the call gives `PUBLICATION_FAILED`.
  - Case 2, line 484: write error, partial write and sync error each give `PUBLICATION_FAILED` and leave an empty state folder. Tested with hard links only; see Open questions.
  - Case 3, line 425: the existing kill test now also starts from an old empty lock and from a dead owner's lock. It asserts that kills land before the stale lock is moved and before the moved lock is deleted.
  - Case 4, line 472: five unreadable contents, one hour old, are refused and kept.
  - Case 6, line 507: a link to a file, a link to nothing and a plain file at the temporary name, each with no lock and with an old empty lock. The entry, link target and old lock are all kept.
  - Tests that existed at base are unchanged; only the `node:fs` import line differs.

## Verification
All on the final file contents.

| Command | Exit | Result |
|---|---|---|
| `npm run build` | 0 | compiled |
| `npm run test:primitives` | 0 | 42 pass, 0 fail |
| `npm run test:bots` | 0 | 130 pass, 0 fail |
| `npm run test:scopes` | 0 | 5 pass, 0 fail |
| `node --test tests/distribution/vscode-settings.test.mjs` | 0 | 13 pass, 0 fail |
| `git diff --check <base>..HEAD` | 0 | clean |
| `git diff --name-only <base>..HEAD` | 0 | the two owned files only |
| `git status --porcelain` | 0 | empty |
| Extra: `distribution-primitives.test.mjs`, 6 more runs alongside the other suites | 0 | 34 pass each, 0 fail |
| Extra: `publication-recovery.test.mjs` | 0 | 32 pass, 0 fail |
| Extra: `publication-apply.test.mjs` | 0 | 19 pass, 0 fail |

- Test strength: I broke the code in nine ways, in throwaway copies, at least one for each W2 case. The matching new test failed every time. The copies are deleted.
- Not run by me: the full `npm run test:publication`, and anything on Windows or macOS.
- The main checkout and the real `~/.local/state/evcrate` are the same as before. Temporary test folders are removed.
- Git skipped the commit-msg hook because the file is not executable in this worktree, so commitlint did not run. The message is the same as before.

## Candidate Memory Facts
- `withLock` (`src/filesystem/locking.ts`) writes a complete temporary file and links it to the lock name; an empty lock older than 60 seconds is cleared, and an unreadable non-empty one is always refused.
- In `tests/filesystem/distribution-primitives.test.mjs`, functions passed to `withFileSystem` must call originals saved beforehand, because the imported names are replaced too.
- A new evcrate worktree needs `npm ci` before building or testing.

## Open questions
- Outside the findings, not changed: where hard links are unsupported, a write or sync error leaves the lock file behind. I confirmed this with a simulated failure of each kind. The call gives `PUBLICATION_FAILED` and leaves no temporary file, but the next command is refused. An empty leftover clears after 60 seconds, a partly written one must be deleted by hand, and a complete one clears once the process that wrote it has ended. From reading the base code, it left the lock behind too. Should this be fixed as separate work or stay on record? It does not block phase 1.

