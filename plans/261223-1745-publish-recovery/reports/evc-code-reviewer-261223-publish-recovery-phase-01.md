# Code Review: Publish Recovery Phase 01 (Lock File)

## Scope

- **Task:** `publish-lock-atomic` (Phase 01: Lock file)
- **Base SHA:** `d7fdcc0f9b4d8fd6f466309eafb4a802ea1fe1fc`
- **Head SHA:** `c6a8fdd4eb141844d1a6b154408fd9033da11a5a` (branch `feat/publish-recovery`)
- **Diff stat:** 2 files changed, 308 insertions(+), 23 deletions(-)
- **Reviewed files:**
  - `src/filesystem/locking.ts` (197 lines, +81/-22; under 200-line source limit)
  - `tests/filesystem/distribution-primitives.test.mjs` (602 lines, +250/-1)
- **Supporting files inspected (read-only):** `src/filesystem/paths.ts`, `src/filesystem/atomic.ts`, `src/filesystem/index.ts`, `src/index.ts`, `plans/261223-1745-publish-recovery/plan.md`, `plans/261223-1745-publish-recovery/phase-01-lock-file.md`, `plans/261223-1745-publish-recovery/reference-kill-points.md`, `docs/code-standards.md`, `plans/reports/tester-261223-publish-recovery-phase-01.md`
- **Verification observed:**
  - Direct typecheck: `node scripts/build-typescript.mjs -p tsconfig.json --noEmit` (exit 0)
  - Independent tester report (`plans/reports/tester-261223-publish-recovery-phase-01.md` on `c6a8fdd4`): `npm run build` (exit 0), `test:primitives` (36/36), `test:bots` (130/130), `test:scopes` (5/5), `vscode-settings.test.mjs` (13/13), `test:publication` (148/148), 5x repeat of `distribution-primitives.test.mjs` (28/28 each, 0 flakes).

## Overall Assessment

**Score: 8.5 / 10**

Solid, clean, well-modularized fix that closes the empty-lock kill deadlock without weakening mutual exclusion or breaking frozen interfaces (`PUBLISH_LOCK_NAME`, `RELEASE_MARKER_NAME`, `withLock`, `withPublishLock`, `readReleaseMarker`, `writeReleaseMarker`, lock JSON payload, error codes). On hard-link filesystems, mutual exclusion is strictly stronger than at base `d7fdcc0f`: the lock never appears incomplete, and a live lock accidentally moved during stale-lock quarantine is linked back without overwriting any newer lock. On no-hard-link filesystems, mutual exclusion matches base.

No critical defects found. Two warnings warrant action before Phase 1 acceptance: a localized `EEXIST`/cleanup bug in `createLock` when the temporary path already exists, and 5 targeted regression tests covering high-value new branches.

## Show-Me Visual

```diff
 acquireLock(stateRoot, name)
   secureStateDirectory + assertNoSymlinkAncestors(path)
-  for attempt in 0..1: openSync(path, O_CREAT|O_EXCL|O_WRONLY|O_NOFOLLOW)
-    on EEXIST -> readLockMetadata -> if dead -> quarantineStaleLock (never restored live lock)
-  writeSync(fd, metadata) + fsyncSync(fd)   // raw Node error; kill leaves 0-byte lock
+  createLock(path, metadata)
+    writeNewFile(temporary, metadata)       // O_CREAT|O_EXCL|O_WRONLY|O_NOFOLLOW + writeFileSync + fsyncSync
+    linkSync(temporary, path)               // atomic publish of complete lock
+      on EPERM|ENOTSUP|EOPNOTSUPP|ENOSYS -> writeNewFile(path, metadata)
+    finally: unlinkSync(temporary)          // BUG (W1): runs even if openSync(temporary) failed EEXIST
+  if !created:
+    readStaleLock(path)                     // dead PID OR regular 0-byte file with finite mtime > 60s
+    quarantineStaleLock(path, stale)
+      renameSync(path, quarantine)
+      verify moved identity (empty or owner metadata)
+      on mismatch -> linkSync(quarantine, path) + unlinkSync(quarantine); fail(PUBLICATION_FAILED)
+      unlinkSync(quarantine)
+    retry createLock(path, metadata) once
   re-read lock + verify own token           // catches paused owner cleared after >60s
   return release() checking token + dev + ino
```

```mermaid
flowchart TD
    A["acquireLock(stateRoot, name)"] --> B["createLock: writeNewFile(temp) + linkSync(temp, path)"]
    B -- "link unsupported" --> C["fallback: writeNewFile(path)"]
    B -- "EEXIST" --> D["readStaleLock(path)"]
    C -- "EEXIST" --> D
    B -- "ok" --> H["verify own token in path"]
    C -- "ok" --> H
    D -- "live / corrupt / fresh empty" --> X["throw PUBLICATION_FAILED"]
    D -- "dead PID or empty > 60s" --> E["quarantineStaleLock: renameSync(path, .stale-*)"]
    E -- "moved matches stale" --> F["unlinkSync(quarantine) + retry createLock"]
    E -- "moved mismatch (live lock)" --> G["try linkSync(quarantine, path) + unlinkSync(quarantine)"]
    G --> X
    F -- "ok" --> H
    F -- "EEXIST" --> X
    H -- "token matches" --> I["run callback + guarded release()"]
    H -- "mismatch / missing" --> X
```

## Critical Issues

None. Mutual exclusion, symlink resistance, frozen interfaces, and 200-line source limit all hold.

## Warnings (Medium Priority)

### W1. `createLock` conflates `EEXIST` on `temporary` with `EEXIST` on `path` and unlinks unowned `temporary`
- **Location:** `src/filesystem/locking.ts:116-128`
- **Failure scenario:** If a regular file or symlink already exists at `temporary` (e.g., deterministic collision or a symlink-at-temp security test), `writeNewFile(temporary, metadata)` throws `EEXIST` from `openSync`. The outer `catch` at line 123 treats `EEXIST` as "lock file `path` exists" and returns `false` (sending `acquireLock` into `readStaleLock(path)` / `quarantineStaleLock` instead of failing), and `finally` at line 127 calls `unlinkSync(temporary)`, deleting a file or symlink `createLock` never created.
- **Likelihood / Impact:** Low in normal operation (64-bit random suffix + PID in owner-controlled state dir), but violates fail-closed ownership cleanup and breaks any test asserting a pre-existing symlink at the temp path is preserved (Tester Gap #6).
- **Recommended fix:** Track `let createdTemp = false` (set immediately after `openSync` or wrap `writeNewFile(temporary)` before the lock-`EEXIST` try block) so temp `EEXIST` fails with `PUBLICATION_FAILED` and `finally` unlinks `temporary` only when created by this call. Remove extra blank line at `src/filesystem/locking.ts:167` to stay under 200 lines.

### W2. High-value new branches lack regression tests
- **Location:** `tests/filesystem/distribution-primitives.test.mjs:218-231, 364-397, 421-438`
- **Failure scenario:**
  1. Dropping `stat.size === 0` in `readEmptyLock` (`src/filesystem/locking.ts:80`) would allow >60s corrupt non-empty locks to be silently deleted while all current tests pass (existing malformed-lock tests at lines 218-231 use fresh mtime).
  2. Splitting `linkSync(quarantine, path)` and `unlinkSync(quarantine)` (`src/filesystem/locking.ts:100`) into separate `try` blocks would silently destroy a quarantined live lock when a newer lock causes `EEXIST`.
  3. Regressing `writeFileSync`/`fsyncSync` error handling (`src/filesystem/locking.ts:109-125`) back to throwing raw Node errors or leaking `.tmp` files is untested.
  4. Interrupting `renameSync`/`unlinkSync` during stale-lock clearing is never hit by the kill sweep (`tests/filesystem/distribution-primitives.test.mjs:364-397` starts from an empty state dir).
  5. Pre-existing symlink at `temporary` is untested (and directly catches W1).
- **Recommended fix:** Add focused tests for Tester Gaps #1, #2, #3 (stale-clearing kill only), #4, and #6 (after fixing W1).

## Suggestions (Low Priority)

### S1. Live-lock link-back can resurrect a released lock of a long-lived process
- **Location:** `src/filesystem/locking.ts:98-102`
- **Failure scenario:** Process P1 inspects a stale lock, P2 clears it and acquires a live lock `L_P2`, P1 renames `L_P2` to `quarantine`, P2 exits its critical section and its `release()` sees `ENOENT` (no-op) while P2 stays alive (e.g., interactive `evcrate` menu), then P1 runs `linkSync(quarantine, path)`. `L_P2` now sits at `path` with P2's live PID and will never be released until P2 exits, blocking all subsequent locks.
- **Note:** Rare race; strictly better than base `d7fdcc0f`, which left `path` missing while P2 was *still inside* its critical section. Acceptable as-is; optionally only link back if `readLockMetadata(quarantine) !== false` (avoids re-linking non-regular/symlink entries moved into quarantine).

### S2. Empty-lock quarantine verification does not re-check `mtimeMs`
- **Location:** `src/filesystem/locking.ts:87, 97-98`
- **Failure scenario:** On a no-hard-link filesystem, P1 reads old empty lock E1 (inode N), P2 clears E1 and calls `openSync(path)` which reuses freed inode N for fresh empty lock E2, P1 renames E2 to `quarantine` and checks `dev/ino/size===0` (all match), unlinks E2, and acquires the lock; P2 wakes up, writes to unlinked fd, and fails its post-write token check (`src/filesystem/locking.ts:148-149`). Mutual exclusion still holds (P2 fails closed), so impact is only spurious `PUBLICATION_FAILED` contention. Storing and comparing `mtimeMs` on `StaleLock` (since `rename(2)` preserves file `mtime`) eliminates this edge case.

### S3. Windows non-NTFS hard-link fallback code (`EISDIR`)
- **Location:** `src/filesystem/locking.ts:16`
- **Failure scenario:** On Windows FAT32/exFAT volumes (outside EVCrate's Linux publication and Windows NTFS smoke boundaries), libuv maps `CreateHardLinkW`'s `ERROR_INVALID_FUNCTION` to `EISDIR`, so `createLock` fails `PUBLICATION_FAILED` instead of falling back. If non-NTFS Windows locking is ever needed, allowing `EISDIR` when `process.platform === 'win32'` is safe because fallback `writeNewFile` still uses `O_CREAT | O_EXCL`.

### S4. Extra consecutive blank line
- **Location:** `src/filesystem/locking.ts:167-168`
- **Failure scenario:** None; removing the duplicate blank line increases headroom under the 200-line source limit from 3 lines to 4.

## Judgment of Reported Points in Context Pack

| # | Reported point | Verdict / Severity | Rationale |
|---|---|---|---|
| 1 | **Implementer (beyond plan):** non-stale quarantined lock is linked back without overwriting a newer lock, command still fails (`src/filesystem/locking.ts:100`) | **Low / Suggestion (accept)** | Strengthens mutual exclusion vs base `d7fdcc0f` (base left `path` missing while P2 ran). `linkSync` atomically refuses to overwrite a newer lock (`EEXIST`). Add test for `EEXIST` branch (W2 / Gap #1); note S1 long-lived-process edge case. |
| 2 | **Implementer (beyond plan):** write/sync error during lock creation gives `PUBLICATION_FAILED` instead of raw Node error (`src/filesystem/locking.ts:109-125`) | **Dismiss as defect (positive fix)** | Aligns with `docs/code-standards.md:139-140, 190-191` (no raw paths/Node errors across public boundary). Add regression test (W2 / Gap #2) and fix outer `EEXIST` scoping for temp file (W1). |
| 3 | **Implementer:** without hard links, a moved live lock cannot be put back and stays as `.publish.lock.stale-*` (`src/filesystem/locking.ts:100`) | **Dismiss (acceptable platform limit)** | Matches base `d7fdcc0f:79-82` (which never restored on any filesystem). Using `renameSync` would risk overwriting a newer lock; Node.js lacks `renameat2(RENAME_NOREPLACE)`. Mutual exclusion is no weaker than base. |
| 4 | **Implementer (from memory):** Windows volume without hard links may report `EISDIR`, causing lock failure (`src/filesystem/locking.ts:16`) | **Low / Suggestion (not a blocker)** | Matches `phase-01-lock-file.md:30` exact list (`EPERM`, `ENOTSUP`, `EOPNOTSUPP`, `ENOSYS`). EVCrate `publish`/`recover` are Linux runtime commands (`README.md:94`); Windows smoke runs on `windows-2025` NTFS (supports hard links). See S3 if FAT32/exFAT support is ever desired. |
| 5 | **Tester (Section 12 gaps):** 7 test gaps | **See per-gap table below** | 4 gaps + 1 half-gap worth testing before Phase 1 acceptance (Gaps #1, #2, #3-stale-kill, #4, #6); 2 optional/skip (Gaps #5, #7). |
| 6 | **Tester (question):** without hard links, a kill between create and write blocks up to 60s — already settled by plan? | **Dismiss (already settled by approved plan)** | `phase-01-lock-file.md:30` specifies direct creation fallback; Acceptance (`line 53`) explicitly scopes "never exists with incomplete content" to `"where hard links work"`; Risk Assessment (`line 66`) anticipates the >60s empty-lock window in the fallback path. No owner decision needed. |

### Evaluation of Tester Section 12 Gaps

| Gap | Description | Worth test before Phase 1 acceptance? | Reason |
|---|---|---|---|
| 1 | `linkSync` `EEXIST` during link-back preserves quarantine + newer lock (`locking.ts:100`) | **Yes (W2)** | Guards new non-plan link-back invariant against accidental unlink of quarantined live lock; fast, deterministic. |
| 2 | `writeFileSync`/`fsyncSync` error in `createLock` yields `PUBLICATION_FAILED`, no `.tmp` (`locking.ts:109-128`) | **Yes (W2)** | Covers new sanitized error contract and `finally` cleanup on mid-write failure; fast, deterministic. |
| 3 | Kill steps in no-hard-link fallback, and kill during stale clearing (`distribution-primitives.test.mjs:364-397`) | **Split: stale-clearing kill YES (W2); fallback kill NO** | Current kill sweep never hits `renameSync`/stale `unlinkSync`; testing kill on stale lock closes a real Phase 1 kill gap. Fallback kill intentionally blocks up to 60s (settled by plan) and is already covered by paused-owner + old-empty-lock tests. |
| 4 | Old (>60s) non-empty unreadable lock is refused (`locking.ts:84-88`) | **Yes (W2)** | Directly defends Phase 1 constraint `"unreadable non-empty content is still refused"`; current malformed tests only use fresh mtime. |
| 5 | Exact 60s age boundary (`locking.ts:88`) | **No (skip)** | Wall-clock `utimesSync` at exact 60,000 ms is inherently racy/flaky without fake timers; 50s vs 61s already gives deterministic coverage. |
| 6 | Pre-existing symlink at `temporary` refused (`O_EXCL`/`O_NOFOLLOW`) (`locking.ts:107, 116-128`) | **Yes (W1 + W2)** | Directly exposes and guards W1 (currently `finally` unlinks the pre-existing symlink and returns `false` instead of `PUBLICATION_FAILED`). |
| 7 | Nested lock `name` with folders puts temp in same folder (`locking.ts:115`) | **No (optional)** | Trivially verified by inspection (`dirname(path)`/`basename(path)`); no current caller passes nested lock names. Nice-to-have if already editing tests, not a gate. |

## Positive Observations

- Clean decomposition (`readEmptyLock`, `readStaleLock`, `quarantineStaleLock`, `writeNewFile`, `createLock`, `acquireLock`) in 197 lines.
- Fixes a pre-existing base quirk where the 2-iteration loop could quarantine a second stale lock on final `EEXIST` before throwing anyway.
- Uses `writeFileSync(descriptor, bytes)` instead of single-shot `writeSync`, eliminating short-write risk.
- High-quality real-OS concurrency tests (4-process mutual exclusion guard file, real SIGKILL step sweep, paused-owner cross-process race, symlink race after precheck) passing 5/5 repeats under load.

## Merge Risk Summary

Full assessment in `plans/reports/merge-risk-261223-publish-recovery-phase-01.md`:
- **Overall merge risk:** `medium`
- **Alignment:** `good ✅`
- **Impact:** `medium 👀`
- **Verification:** `decent 👀`
- **Rollback cost:** `low ✅`
- **Error detection:** `decent 👀`

## Unresolved Questions

None.
