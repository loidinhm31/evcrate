# Tester report: phase 01 lock file, second round (after fixes W1, W2)

Overall: **PARTIAL**. Every required command passed on head `8fed24227e39d75d72990916814f86ba7acc75a1`: no failures, no skips. Gaps remain (section 8). Nothing was repaired.

## 1. Request and authority
- Operation `run`, scope: phase 01 `publish-lock-atomic`. Base `d7fdcc0f`, first-round head `c6a8fdd4`, head under test `8fed2422`.
- Skill references read from `~/.claude/skills/test/references/` (`.claude/skills/test` is not in the worktree): `test-principles.md`, `code-validation.md`. Command file `~/.claude/commands/evc-cmd-test.md` read.
- Temp folder `/var/tmp/evc-tester-LppuES` (one TMPDIR per run). Deleted at end. No ENOSPC.
- Read-only inputs: first test report, code review report (W1, W2), the fix diff. No product, test, config or plan edits.

## 2. Execution (head SHA)

| Check | Command | Exit | Pass | Fail | Skip |
|---|---|---|---|---|---|
| Build | `npm run build` | 0 | - | - | - |
| Primitives | `npm run test:primitives` | 0 | 42 | 0 | 0 |
| Bots | `npm run test:bots` | 0 | 130 | 0 | 0 |
| Scopes | `npm run test:scopes` | 0 | 5 | 0 | 0 |
| VS Code settings | `node --test tests/distribution/vscode-settings.test.mjs` | 0 | 13 | 0 | 0 |
| Publication gate | `npm run test:publication` | 0 | 148 | 0 | 0 |
| Lock file x5 | `node --test tests/filesystem/distribution-primitives.test.mjs`, 5 runs | 0 each | 34 each | 0 | 0 |

- Skipped tests: none in any run.
- Run overlap: publication started first in background, then the other checks and the 5 lock runs ran alongside it. Publication took 351.5 s. Timing-sensitive tests ran under load and passed.
- Implementer's counts match: primitives 42, bots 130, scopes 5, vscode 13. Publication 148 total; per-file split (publication-recovery 32, publication-apply 19) not checked.
- Lock file counts are for the whole file (34 tests, including non-lock tests). Lock tests were not counted separately.
- `git status --porcelain` before and after the runs: empty. Only this report is new.
- Real state folder `~/.local/state/evcrate`: listing of 169 entries and 93 `sha256sum` lines taken before and after. Both identical.

## 3. Test-file history (base, first round, head)
- `git diff d7fdcc0f..8fed2422` on the test file: only `-import { rmSync }` removed (import widened). No base test removed or changed.
- Hunks `c6a8..8fed2422` start at line 419. Lines 1-418 are unchanged from the first round.
- `locking.ts` exports identical to base (`PUBLISH_LOCK_NAME`, `RELEASE_MARKER_NAME`, `withLock`, `withPublishLock`, `readReleaseMarker`, `writeReleaseMarker`).
- `locking.ts`: 199 lines (under 200; owner rule: source files only).

## 4. Acceptance items and constraints (test file line numbers, head)

| Item | Test | Status |
|---|---|---|
| Lock name never has incomplete content (hard links) | 297 "no temporary file": held lock keys `['pid','processStart','startedAt','token']`; kill sweep 425: any left lock must have a 32-hex token | PASS (hard-link mode) |
| Empty lock >60 s cleared; newer gives PUBLICATION_FAILED | 284: 61 s cleared; 0, 50, -3600 s busy; both modes | PASS (60 s boundary: gap, section 8) |
| Two processes never hold together | 310: 4 processes x 25 holds, `wx` guard file; both modes | PASS |
| No temp file after success, busy, fallback | 297 (both modes); 484 (`readdirSync` `[]` after write errors); 507 (count check) | PASS |
| Existing lock tests unchanged | Base-to-head diff: only the import line | PASS |
| Name, content, codes unchanged | 297 content keys; PUBLISH_LOCK_NAME and exports unchanged; PUBLICATION_FAILED and PATH_UNSAFE asserted | PASS |
| Unreadable non-empty lock still refused | 215 (fresh mtime, 4 payloads); 472 (3600 s old, 5 payloads, kept) | PASS |
| Token check after acquire kept | `locking.ts:151`; 350 owner-paused test relies on it | PASS |
| `locking.ts` under 200 lines | 199 lines | PASS |

## 5. Requirements, Architecture, Risks, Security, Success Criteria

- **Requirements**: covered by the rows above.
- **Architecture, temp name from dirname and basename**: code read (`locking.ts:115`). No nested-name test (gap 7, on record).
- **Architecture, exclusive, no-follow temp**: `NEW_FILE` flags in `locking.ts:11`. 507 shows a symlink or regular file at the temp name is refused and kept. `O_EXCL` alone refuses an existing symlink, so `O_NOFOLLOW` is not isolated by any test.
- **Architecture, link then unlink temp in `finally`**: 297 and 507 (no temp left).
- **Architecture, fallback codes EPERM, ENOTSUP, EOPNOTSUPP, ENOSYS**: 404 loops over all four. EIO refused (same test).
- **Architecture, stale rule** (regular file, 0 bytes, finite mtime over 60 s): 284 covers 61 s and busy cases. Symlink at the lock is refused by 569 (PATH_UNSAFE), but that comes from the ancestor/path check, not the stale rule's own link check. NaN mtime is not testable with `utimesSync`.
- **Architecture, quarantine checks** (same dev/ino, still 0 bytes): 590 (live lock replaced during clearing, put back, same inode); 547 (newer lock at link-back).
- **Risk, owner paused over 60 s between create and write**: 350, both modes, released and not released. PASS.
- **Risk, killed `.tmp` leftover harmless**: no test looks for it. Kill sweep does not check temp files. Gap (first round).
- **Security, no-follow and exclusive flags**: 507 (entries refused, kept, target untouched). See Architecture note on `O_NOFOLLOW`.
- **Success criteria, a kill at any step leaves nothing that blocks the next command**: kill sweep 425, hard-link mode, three starts (no lock, old empty lock, dead owner's lock). PASS for the hard-link path. Fallback kill is on record and not repeated here.

## 6. The two changes beyond the plan
1. **Quarantined non-stale lock linked back, never over a newer lock; command still fails.**
   - 590: hard links, same inode restored, `PUBLICATION_FAILED`, no leftover. PASS.
   - 547: `linkSync` `EEXIST` branch. Newer lock kept at `publish.lock`, moved lock kept aside as `.publish.lock.stale-*` with its content. PASS. This closes first-round gap 1.
   - No-hard-link link-back: no test. Implementer's stated limit (the live lock stays in the `.stale-` file). Code at `locking.ts:100` confirms: the `linkSync` failure is caught and the file kept. Gap, first round §7.
2. **Write or sync error while taking the lock gives `PUBLICATION_FAILED`.**
   - 484, hard-link mode: ENOSPC before write, ENOSPC after a 10-byte partial write, EIO on fsync. Each gives `PUBLICATION_FAILED` and an empty state folder. PASS. Closes first-round gap 2.
   - Fallback write or sync error: not tested (stated limit, section 7).

## 7. Implementer's stated limit (head and base)
- Head, fallback (no hard links): `writeAndClose(openSync(path, ...))` at `locking.ts:123`. A write or sync error leaves the file at the lock name. `PUBLICATION_FAILED` is raised but the file is not removed. Confirmed.
- Base: `openSync(path)` then `writeSync`/`fsyncSync` error, `finally` only closes. The file stays and a raw Node error is thrown. Base did the same. Confirmed.
- Correction to "must be deleted by hand": an empty leftover (failure before any bytes) is cleared by the 60 s stale rule. Only a non-empty partial leftover needs manual deletion, because `readLockMetadata` refuses it and `readEmptyLock` rejects non-zero size.

## 8. Kill test: which steps it really kills at
- The test (`distribution-primitives.test.mjs:425-470`) prints no kill counts. Steps below are from code reading. Node's internal calls may differ.
- Hard-link mode, fresh start: `openSync` (temp create, then lock reads via `readBoundedFile`, which uses patched `openSync`/`closeSync` in `hashing.ts`), `writeFileSync`, `fsyncSync`, `closeSync`, `linkSync`, `unlinkSync` (temp, then lock on release).
- Old empty lock or dead owner start: additionally `renameSync` (quarantine) and `unlinkSync` of `.stale-*`. The test asserts both kills occur (lines 462-467). Closes W2 gap 3, stale-clearing part.
- `writeSync`: `locking.ts` does not call it directly. Whether `writeFileSync` reaches it internally is not observed.
- Without hard links: not run by the kill test (on record).
- Kill points assert: when the lock was left and changed, its token is 32 hex; the next `withPublishLock` succeeds and removes the lock.

## 9. No existing assertion dropped or weakened
- Base-to-head: only the import line is removed. Existing tests at base lines 188-245 are unchanged.
- First-round kill test (c6a8) was rewritten. Its no-lock start keeps the same token check (`existsSync` then `assert.match`), `killed >= 5`, the re-acquire and the `existsSync(lock) === false` check. The token check now runs only when the lock changed from its pre-run state. For the old-empty-lock start an unchanged empty lock is expected, so this is not a weakening. The check stays for the no-lock and dead-owner starts.

## 10. Stability
- Lock file (34 tests) passed 5 of 5 runs, 34/34 each, no retries.

## 11. Failures
- None. No failure to quote. No repairs made.

## 12. W1 and W2
- **W1 fixed.** `locking.ts:118`: `openSync(temporary, NEW_FILE)` sits outside the `try`. Any error there gives `PUBLICATION_FAILED`. `finally` unlinks the temp only when this call created it. Test 507 covers three entries (symlink to file, symlink to nothing, regular file), each with and without an old empty lock. It asserts the entry is kept, its target untouched, no lock created, and the entry count. PASS. The W1 behavior is taken from the review report. Not mutation-checked (product edits out of scope).
- **W2 gap 1 (`linkSync` `EEXIST` link-back):** 547. PASS.
- **W2 gap 2 (write/sync error):** 484. PASS.
- **W2 gap 3 (kill during stale clearing):** kill sweep starts `an old empty lock` and `the lock of a dead owner`, lines 462-467. PASS. Fallback kill is on record.
- **W2 gap 4 (old non-empty unreadable lock):** 472. PASS.
- **W2 gap 6 (pre-existing symlink at temp):** 507. PASS.

## 13. Gaps (new or open from the first round; not the on-record items)
- Stale rule's own link rejection not isolated (masked by the path check, 569).
- Fallback write or sync error leaves the lock file (implementer's stated limit, section 7). No test.
- Quarantine link-back without hard links: no test.
- `O_NOFOLLOW` not isolated from `O_EXCL`.
- Killed `.tmp` leftover not checked.
- Kill step hits not observed (section 8).
- Exact 60 s boundary and nested-name temp: first-round gaps 5 and 7 (on record).

## 14. Stated limit and what could not be checked
- Not run: the implementer's "8 of 12 new tests fail before the change" (needs a base build; tool hook blocks the build-output folder name).
- Not run: mutation check of W1 and the kill sweep (product edits out of scope).
- Not run: Windows (`EPERM` and link error assumptions; Linux only).
- Not run: per-file split of the publication total (148).
- Not run: fallback kill (on record).
- Not observed: kill step counts (section 8).
- ENOSPC and EIO were simulated by mocks, not a full disk.
- Full `npm run test` not run (outside scope).

## Unresolved questions
- None new. The fallback-leftover behavior (section 7) is the owner decision already recorded in the first round.
