# Code Review (Round 2): Publish Recovery Phase 01 (Lock File)

## Scope

- **Task:** `publish-lock-atomic` (Phase 01: Lock file — second review after W1/W2 fixes)
- **Base SHA:** `d7fdcc0f9b4d8fd6f466309eafb4a802ea1fe1fc`
- **Round 1 SHA:** `c6a8fdd4eb141844d1a6b154408fd9033da11a5a`
- **Head SHA:** `8fed24227e39d75d72990916814f86ba7acc75a1` (branch `feat/publish-recovery`)
- **Diff stat (base → head):** 2 files changed, 426 insertions(+), 24 deletions(-)
- **Reviewed files:**
  - `src/filesystem/locking.ts` (199 lines, +85/-23; under 200-line source limit)
  - `tests/filesystem/distribution-primitives.test.mjs` (717 lines, +365/-1; 16 base tests unchanged, 18 new lock tests)
- **Supporting files inspected (read-only):** `README.md`, `docs/code-standards.md`, `src/filesystem/atomic.ts`, `src/filesystem/paths.ts`, `src/filesystem/index.ts`, `src/index.ts`, `plans/261223-1745-publish-recovery/plan.md`, `plans/261223-1745-publish-recovery/phase-01-lock-file.md`, `plans/261223-1745-publish-recovery/reference-kill-points.md`, `plans/reports/tester-261223-publish-recovery-phase-01-2.md`, `/home/loidinh/WS/evcrate/plans/261223-1745-publish-recovery/reports/evc-code-reviewer-261223-publish-recovery-phase-01.md`, `/home/loidinh/WS/evcrate/plans/261223-1745-publish-recovery/reports/tester-261223-publish-recovery-phase-01.md`
- **Verification observed:**
  - Direct typecheck: `node scripts/build-typescript.mjs -p tsconfig.json --noEmit` (exit 0)
  - Independent tester report (`plans/reports/tester-261223-publish-recovery-phase-01-2.md` on `8fed2422`): `npm run build` (exit 0), `npm run test:primitives` (42/42), `npm run test:bots` (130/130), `npm run test:scopes` (5/5), `node --test tests/distribution/vscode-settings.test.mjs` (13/13), `npm run test:publication` (148/148), 5× repeat of `tests/filesystem/distribution-primitives.test.mjs` (34/34 each, 0 flakes, 0 skips).

## Overall Assessment

**Score: 9.5 / 10**

Both round-1 warnings (**W1** and **W2**) are completely resolved with zero new defects or regressions. Mutual exclusion is strictly stronger than at base `d7fdcc0f` on hard-link filesystems and equal to base on no-hard-link filesystems. Frozen interfaces (`PUBLISH_LOCK_NAME`, `RELEASE_MARKER_NAME`, `withLock`, `withPublishLock`, `readReleaseMarker`, `writeReleaseMarker`, lock payload JSON, and `PUBLICATION_FAILED`/`PATH_UNSAFE` codes) remain intact, and `src/filesystem/locking.ts` stays under the 200-line source limit (199 lines).

### Round 1 Warnings Verification

- **W1 (Resolved):** `src/filesystem/locking.ts:11, 106-131`. `openSync(temporary, NEW_FILE, 0o666)` now runs outside `try ... finally` (`:118`). Any collision (`EEXIST`) or error on `temporary` fails immediately with `PUBLICATION_FAILED` without returning `false` into stale-lock handling and without unlinking an unowned entry in `finally`. `writeAndClose` (`:106-111`) guarantees descriptor closure on every write/fsync exit path. No new bugs introduced.
- **W2 (Resolved):** All 5 targeted regression tests added in `tests/filesystem/distribution-primitives.test.mjs:419-567`:
  1. `linkSync` `EEXIST` on live-lock link-back preserves newer lock and `.stale-*` quarantine (`:547-567`).
  2. `writeFileSync`/`fsyncSync` errors (`ENOSPC` pre-write, `ENOSPC` partial write, `EIO` sync) yield `PUBLICATION_FAILED` with empty state dir (`:484-505`).
  3. Kill sweep expanded to `'an old empty lock'` and `'the lock of a dead owner'`, asserting `renameSync` and `.stale-*` `unlinkSync` kills (`:419-470`).
  4. Old (>60s) non-empty unreadable locks refused and preserved (`:472-482`).
  5. Pre-existing symlink (valid/dangling) or regular file at `temporary` refused, kept untouched, and not misrouted to stale-lock clearing (`:507-545`).

## Show-Me Visual

```diff
 createLock(path, metadata)                       // src/filesystem/locking.ts:114-131
   temporary = .<base>.<pid>.<16hex>.tmp
-  try {
-    writeNewFile(temporary, metadata)            // R1 W1: EEXIST here hit catch->false & finally->unlink
+  try { descriptor = openSync(temporary, NEW_FILE, 0o666) }
+    catch { fail(PUBLICATION_FAILED) }           // R2: unowned entry never unlinked or treated as lock
+  try {
+    writeAndClose(descriptor, metadata)          // writeFileSync + fsyncSync + finally closeSync
     linkSync(temporary, path)
       on EPERM|ENOTSUP|EOPNOTSUPP|ENOSYS ->
-        writeNewFile(path, metadata)
+        writeAndClose(openSync(path, NEW_FILE, 0o666), metadata)
     return true
   } catch (e) {
     if e.code === 'EEXIST' return false          // only from linkSync or fallback openSync(path)
     fail(PUBLICATION_FAILED)
   } finally {
     try { unlinkSync(temporary) } catch {}       // only runs when this call created temporary
   }
```

```mermaid
flowchart TD
    A["acquireLock(stateRoot, name)"] --> B["openSync(temp, NEW_FILE) outside try/finally"]
    B -- "error (EEXIST/ELOOP/etc.)" --> X["throw PUBLICATION_FAILED (temp untouched)"]
    B -- "fd created" --> C["writeAndClose(fd, metadata) + linkSync(temp, path)"]
    C -- "LINK_UNSUPPORTED" --> D["fallback: writeAndClose(openSync(path, NEW_FILE), metadata)"]
    C -- "EEXIST" --> E["readStaleLock(path)"]
    D -- "EEXIST" --> E
    C -- "other error" --> X2["unlink(temp) + throw PUBLICATION_FAILED"]
    D -- "other error" --> X2
    C -- "ok" --> H["unlink(temp) + verify own token in path"]
    D -- "ok" --> H
    E -- "live / corrupt / fresh empty / symlink" --> X3["throw PUBLICATION_FAILED"]
    E -- "dead PID or empty > 60s" --> F["quarantineStaleLock: renameSync(path, .stale-*)"]
    F -- "moved matches stale" --> G["unlink(quarantine) + retry createLock once"]
    F -- "moved mismatch" --> I["try linkSync(quarantine, path) + unlink(quarantine)"]
    I --> X3
    G -- "ok" --> H
    G -- "EEXIST" --> X3
    H -- "token matches" --> J["run callback + guarded release()"]
    H -- "mismatch / missing" --> X3
```

## Critical Issues

None.

## Warnings

None. (Round-1 W1 and W2 resolved; zero new warnings.)

## Suggestions

None new. (Round-1 S1–S4 remain on record and are not re-raised.)

## Judgment of Reported Points in Context Pack

### 1. Implementer question: fallback write/sync error leaves lock file behind

- **Location:** `src/filesystem/locking.ts:122-123` (vs base `d7fdcc0f:src/filesystem/locking.ts:94-110`)
- **Severity:** **Low / Dismiss as Phase 1 defect (stay on record; owner decides)**
- **Failure scenario:** On a filesystem rejecting hard links (`EPERM`/`ENOTSUP`/`EOPNOTSUPP`/`ENOSYS`), `openSync(path, NEW_FILE, 0o666)` creates `publish.lock`, then `writeFileSync`/`fsyncSync` fails (e.g., `ENOSPC`/`EIO`). `createLock` closes fd, unlinks `temporary`, and throws `PUBLICATION_FAILED`, leaving `publish.lock`:
  - 0 bytes (error before any byte written): self-heals after 60s via `readStaleLock` (`locking.ts:84-88`).
  - Complete JSON (error on `fsyncSync`): self-heals once the process exits via `processAlive` (`locking.ts:46-55`).
  - Partial non-empty bytes (mid-write `ENOSPC`/`EIO`): `readLockMetadata` and `readEmptyLock` both return `false`; requires manual deletion.
- **Likelihood:** Very low. Requires both a no-hard-link filesystem (uncommon for Linux state/project volumes) AND a write failure on ~100 bytes immediately after `writeAndClose(temporary, metadata)` (`:120`) already wrote and fsynced the same ~100 bytes in the same directory.
- **Seriousness:** Low. Fail-closed; zero data loss and zero mutual-exclusion weakening. Worst subcase (partial write) causes manual deletion of `publish.lock`.
- **Worse than base?** **No — strictly better than base.** Base wrote directly to `path` on *all* filesystems, threw raw Node errors on write/sync failure, and never auto-cleared 0-byte locks. Head eliminates the issue completely on hard-link filesystems, sanitizes errors to `PUBLICATION_FAILED`, and auto-clears 0-byte fallback leftovers after 60s.
- **Recommendation:** **Stay on record (do not fix in Phase 1).** Safe cleanup on write failure would require `fstatSync` identity verification + quarantine before unlink (to avoid deleting a newer owner's lock after a >60s I/O stall), adding complexity near the 200-line cap (currently 199 lines) for a very rare, non-regressing edge case already scoped out of Phase 1 acceptance (`phase-01-lock-file.md:53`).

### 2. Tester Section 13 open gaps (`plans/reports/tester-261223-publish-recovery-phase-01-2.md`)

| # | Gap in Tester §13 | Worth test before Phase 1 accepted? | Rationale & Citation |
|---|---|---|---|
| 1 | Stale rule's own link rejection not isolated (masked by path check, `:569`) | **No — already covered (dismiss)** | `tests/filesystem/distribution-primitives.test.mjs:581-587` explicitly plants a symlink to 3600s-old empty `target` (`:572`) *inside* `linkSync` (after `assertNoSymlinkAncestors` already passed), isolating `readEmptyLock`'s `assertRegularFile` check (`src/filesystem/locking.ts:79`) and asserting `PUBLICATION_FAILED` + preserved symlink. |
| 2 | Fallback write/sync error leaves lock file (`locking.ts:123`) | **No** | Acknowledged limit (see §1 above). `PUBLICATION_FAILED` error mapping is already tested at `:484-505`; pinning a test to the incidental leftover only makes sense if the owner chooses to change fallback cleanup behavior. |
| 3 | Quarantine link-back without hard links (`locking.ts:100`) | **No** | Single `try { linkSync; unlinkSync; } catch {}` block already exercised via `linkSync` `EEXIST` at `:547-567`; `ENOTSUP` hits the exact same `catch` preserving `.stale-*`. |
| 4 | `O_NOFOLLOW` not isolated from `O_EXCL` (`locking.ts:11`) | **No** | On POSIX, `O_CREAT \| O_EXCL` already refuses existing symlinks at the leaf; `O_NOFOLLOW` is defense-in-depth on the same `NEW_FILE` bitmask. `:507-545` already proves valid/dangling symlinks at `temporary` are refused and untouched; asserting raw flag bits tests implementation detail (`docs/code-standards.md:455`). |
| 5 | Killed `.tmp` leftover not checked (`:425-470`) | **No** | `phase-01-lock-file.md:67` explicitly accepts `.tmp` leftovers after `SIGKILL` as harmless. The sweep already proves the observable invariant: next `withPublishLock` succeeds regardless of any leftover `.tmp`. |
| 6 | Kill step hits not observed (`:425-470`) | **No** | Sweep asserts `killed.length >= 5` plus explicit `renameSync` and `.stale-*` `unlinkSync` kills (`:464-467`). Asserting exact per-syscall counts or Node internal `writeFileSync → writeSync` routing couples tests to Node internals. |
| 7 | Exact 60s boundary & nested-name temp (R1 gaps 5 & 7) | **No (on record)** | Settled/on record from Round 1; 60,000 ms wall-clock boundary is racy without fake timers (50s vs 61s suffices) and nested-name temp (`locking.ts:115`) is trivial by inspection with no current caller. |

## Positive Observations

- Minimal, surgical W1 fix (`openSync` outside `try...finally` + `writeAndClose` helper) keeps `locking.ts` crisp at 199 lines.
- Round-2 tests are tightly targeted, deterministic (5/5 runs under concurrent publication load), and catch real mutations (`planted.length === 1` verifies no misrouting to stale clearing; `others.length === 1` verifies non-overwriting quarantine preservation; 3-start SIGKILL sweep proves stale-clearing kill safety).
- Zero changes to existing base assertions, exports, or non-Phase-1 files.

## Merge Risk Summary

Full assessment in `plans/reports/merge-risk-261223-publish-recovery-phase-01-2.md`:

- **Overall merge risk:** `low`
- **Alignment:** `good ✅`
- **Impact:** `medium 👀`
- **Verification:** `good ✅`
- **Rollback cost:** `low ✅`
- **Error detection:** `decent 👀`

## Unresolved Questions

- **Owner decision:** Confirm whether the acknowledged no-hard-link fallback partial-write leftover (`src/filesystem/locking.ts:123`, not worse than base) stays on record (recommended) or should be scheduled separately.
