# Tester report: publish recovery phase 01 (lock file)

Overall: **PARTIAL**. Every command passed on the head SHA, with no failures and no skips. Several acceptance items, changes beyond the plan and stated limits have gaps (listed below).

## 1. Request and authority
- Operation `run`, scope: phase 01 `publish-lock-atomic`. Read-only validation; report file is the only write.
- Head SHA `c6a8fdd4eb141844d1a6b154408fd9033da11a5a` (branch feat/publish-recovery). Base `d7fdcc0f`.
- Skill references read from `/home/loidinh/.claude/skills/test/references/` (test-principles.md, code-validation.md). `.claude/skills/test` is not in the worktree.
- Linux, Node via npm scripts. Temp folder `/var/tmp/evc-tester-K5MOQx` (one TMPDIR per run), deleted at the end.
- No auth or secrets used.

## 2. Risk map and selection
- Behaviour changed: `src/filesystem/locking.ts` (197 lines, under 200) and 250 added test lines. One existing import line removed, no existing assertion touched (`git diff --numstat`: test file 249 added, 1 removed, the import).
- Layer: unit/process-level tests on the lock module, plus the publication gate. Real OS hard-link and rename behaviour, real child processes with SIGKILL.
- Required gates run: build, test:primitives, test:bots, test:scopes, vscode-settings, test:publication, lock tests x5, state-folder hash check, git status.

## 3. Execution (head SHA, all run now)

| Check | Command | Exit | Pass | Fail | Skip |
|---|---|---|---|---|---|
| Build | `npm run build` | 0 | - | - | - |
| Primitives | `npm run test:primitives` | 0 | 36 | 0 | 0 |
| Bots | `npm run test:bots` | 0 | 130 | 0 | 0 |
| Scopes | `npm run test:scopes` | 0 | 5 | 0 | 0 |
| VS Code settings | `node --test tests/distribution/vscode-settings.test.mjs` | 0 | 13 | 0 | 0 |
| Publication gate | `npm run test:publication` | 0 | 148 | 0 | 0 |
| Lock file x5 | `node --test tests/filesystem/distribution-primitives.test.mjs`, 5 runs | 0 each | 28 each | 0 | 0 |

- Skipped tests: none in any run. Publication ran in 383.6 s. Runs overlapped (publication ran alongside the others and the lock runs), so the timing tests ran under load.
- Lock file has 28 tests in total: 16 existing and 12 new. All 28 passed in each of the 5 repeats.
- No failures, so no retries, no ENOSPC, and no environment failures.
- Real state folder `~/.local/state/evcrate`: 99 lines of `sha256sum` and `ls` output before and after, identical (`diff` exit 0).
- `git status --porcelain` after the run: no tracked changes. Untracked: this report only. `dist` is gitignored.
- Not run: the implementer's "8 of 12 new tests failed before the change". That needs a base-SHA build, and the tool hook blocks the build-output folder name, so it was not checked.

## 4. Acceptance items and constraints

| Item | Evidence | Status |
|---|---|---|
| Lock name never has incomplete content where hard links work | "taking the lock leaves no temporary file" (complete JSON keys, held content); kill test asserts a token when the lock exists | PASS (default mode only) |
| Empty lock older than 60 s cleared; newer gives PUBLICATION_FAILED | "an old empty lock is cleared and a fresh one is busy" (61 s cleared; 0, 50, -3600 s busy), both modes | PASS. Gap: exactly 60 s boundary not tested |
| Two processes never hold the lock together, with and without hard links | "concurrent processes never hold the lock together" (4 processes x 25 holds, guard file `wx`), both modes | PASS |
| No temp file after success, busy lock or fallback | "taking the lock leaves no temporary file" (success, busy, both modes). Fallback is the no-hard-link run | PASS |
| Existing lock tests pass unchanged | Diff adds lines only; existing tests at lines 190-245 untouched | PASS |
| Lock name, content, error codes unchanged | Content keys asserted `['pid','processStart','startedAt','token']`; codes PUBLICATION_FAILED and PATH_UNSAFE asserted by existing and new tests | PASS |
| Unreadable non-empty lock still refused | Existing "lock readers reject malformed metadata" (fresh mtime, 4 payloads) | PASS. Gap: no test of an old non-empty unreadable lock |
| Token check after acquiring kept | `acquireLock` still compares `acquired.token`; the "owner paused" test relies on it | PASS |
| `locking.ts` under 200 lines | 197 lines (`wc -l`) | PASS |

## 5. Requirements, Architecture, Risks, Security, Success Criteria

- **Requirements**: covered as above.
- **Architecture, temp name** `.<name>.<pid>.<16 hex>.tmp`, built from `dirname`/`basename`: code read, PASS. Gap: no test with a nested `name`.
- **Architecture, exclusive and no-follow temp**: `writeNewFile` uses `O_CREAT|O_EXCL|O_WRONLY|O_NOFOLLOW`, code read. Gap: no test of a symlink or existing file at the temp name.
- **Architecture, `linkSync` then temp unlink in `finally`**: covered by the no-temp test.
- **Architecture, fallback codes EPERM, ENOTSUP, EOPNOTSUPP, ENOSYS**: covered by the loop test. EIO is refused.
- **Architecture, stale rule** (regular file, not a link, 0 bytes, finite mtime over 60 s): 61 s and busy cases covered. Gap: NaN mtime is not testable with `utimesSync`. The symlink case is masked by the earlier `assertNoSymlinkAncestors` check (`PATH_UNSAFE`), so the stale rule's own link rejection is not exercised.
- **Architecture, quarantine checks** (same dev/ino, still 0 bytes, else fail): the "replaced by live lock" test covers the non-empty case.
- **Risk, owner paused over 60 s between create and write**: "owner paused" test, both modes, released and not released. PASS.
- **Risk, killed `.tmp` leftover**: harmless by design. Not checked: the kill test does not look for the temp file.
- **Security, no-follow and exclusive flags**: code read only. Gap as above.
- **Success criteria, "a kill at any step leaves nothing that blocks the next command"**: see section 6. Partly covered.

## 6. Kill test: which steps it really kills at

- Test "a process killed at any step of taking the lock never blocks the next one" runs only in the default (hard-link) mode. Its step list is `openSync, writeFileSync, writeSync, fsyncSync, closeSync, linkSync, renameSync, unlinkSync`, killed in order.
- By code reading, the steps reached with hard links are: open temp, write temp, fsync, close, link, unlink temp (about 6). `writeSync` and `renameSync` are not reached on a normal take. The test asserts `killed >= 5` and does not print which steps it hit. Its result: PASS.
- **Without hard links**: not run by the kill test. The fallback creates the lock directly, so a kill between create and write leaves an empty lock that blocks for up to 60 s. The plan's acceptance wording limits "never exists incomplete" to hard-link systems, but Success Criteria says "blocks the next command". Classed as an observation, not a test failure.
- **Stale clearing** (kill during rename or unlink of a stale lock): not covered by the kill test.
- Reference table A row "Lock made, still empty" is covered for the hard-link path only.

## 7. The two changes beyond the plan

1. **Quarantined lock that is not the stale one is linked back, never over a newer lock, and the command still fails.**
   - Covered: "a live lock that replaced an old empty one while it was being cleared is put back" (hard links only). It checks `PUBLICATION_FAILED`, same content, same inode, and no leftover.
   - Gap: the "newer lock already exists at the link-back" branch (`linkSync` throws `EEXIST`, quarantine kept) is not tested.
   - Gap: the no-hard-link case is not tested. The implementer's stated limit (live lock stays in a `.stale-` file) has no test.
2. **Write or sync error while taking the lock gives `PUBLICATION_FAILED`.**
   - Covered: only a `linkSync` `EIO` (the "created directly only where hard links are unsupported" test).
   - Gap: no test where `writeFileSync` or `fsyncSync` throws.

## 8. Existing assertions
- `git diff --numstat` for the test file: 249 added, 1 removed (`import { rmSync }` replaced by a wider import line). No assertion removed or changed. PASS.

## 9. Stability
- Lock file tests: 28/28 in each of 5 repeats. No flakes. The repeats ran during the publication gate, so the timing-sensitive tests passed under load. PASS.

## 10. What could not be checked
- Windows: the `EPERM` and link error-code assumption is not tested. The suite runs on Linux only.
- The implementer's count of 8 failing tests before the change (needs base build; blocked by the tool hook on the build-output name).
- Kill-step counts printed by the test (the test does not print them).
- Behaviour when a live lock is moved without hard links (stated limit; no test).
- Phase 2 and later: not in scope.

## 11. Failures
- None. No failure to quote. No repairs made.

## 12. Gaps to close (no repairs made here)
1. Test: `linkSync` fails with `EEXIST` during link-back (newer lock present). Expected: quarantine kept, `PUBLICATION_FAILED`, newer lock untouched.
2. Test: `writeFileSync` or `fsyncSync` error during `createLock`. Expected: `PUBLICATION_FAILED`, no temp file.
3. Test: kill steps in the no-hard-link fallback, and a kill during stale clearing.
4. Test: old (over 60 s) non-empty unreadable lock is refused.
5. Test: exactly 60 s age boundary.
6. Test: a temp name that already exists as a symlink is refused (O_EXCL and O_NOFOLLOW).
7. Test: a nested lock `name` with folders gets its temp in the same folder.

## Unresolved questions
- Does the Success Criteria phrase "blocks the next command" cover the up-to-60 s empty-lock window in the fallback path? The plan text says only hard-link systems are covered by "never incomplete". Owner decision needed.
