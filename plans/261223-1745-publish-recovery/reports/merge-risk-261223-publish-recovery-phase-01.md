# Merge Risk Assessment: Publish Recovery Phase 01 (Lock File)

## Diff Scope

- **Mode:** Working tree (`--assess-only`)
- **Verified base commit:** `d7fdcc0f9b4d8fd6f466309eafb4a802ea1fe1fc`
- **Merge base:** `d7fdcc0f9b4d8fd6f466309eafb4a802ea1fe1fc`
- **Assessed source:** Working tree at `HEAD` `c6a8fdd4eb141844d1a6b154408fd9033da11a5a` (branch `feat/publish-recovery`)
- **Alignment context:** `plans/261223-1745-publish-recovery/plan.md`, `plans/261223-1745-publish-recovery/phase-01-lock-file.md`, `plans/261223-1745-publish-recovery/reference-kill-points.md`
- **Tracked diff (`git diff --no-ext-diff --no-textconv --stat d7fdcc0f9b4d8fd6f466309eafb4a802ea1fe1fc --`):**
  - `src/filesystem/locking.ts` (+81 / -22, 197 lines total)
  - `tests/filesystem/distribution-primitives.test.mjs` (+250 / -1)
  - Total: 2 files changed, 308 insertions(+), 23 deletions(-)
- **Untracked files (`git status --short --untracked-files=all`):**
  - `plans/reports/tester-261223-publish-recovery-phase-01.md` (inspected; read-only test report)
- **Not inspected / environment gaps:** Live Windows host execution (suite ran on Linux only; Windows non-NTFS `EISDIR` fallback untested).

## Visual Summary

```mermaid
flowchart LR
    A["createLock(path, metadata)"] --> B["writeNewFile(temp)"]
    B --> C["linkSync(temp, path)"]
    C -- "link unsupported" --> D["writeNewFile(path)"]
    C -- "EEXIST" --> E["readStaleLock(path)"]
    D -- "EEXIST" --> E
    E -- "dead PID or 0-byte > 60s" --> F["quarantineStaleLock(path, stale)"]
    F -- "verified match" --> G["unlink quarantine + retry createLock"]
    F -- "live lock mismatch" --> H["try linkSync(quarantine, path) + unlink"]
    H --> I["fail PUBLICATION_FAILED"]
    E -- "live / corrupt / fresh 0-byte" --> I
    C -- "ok" --> J["verify own token + guarded release"]
    D -- "ok" --> J
    G -- "ok" --> J
```

```diff
 src/filesystem/locking.ts
   acquireLock
-    openSync(path, O_CREAT|O_EXCL) -> writeSync -> fsyncSync
+    createLock: writeNewFile(temp) -> linkSync(temp, path) [fallback: writeNewFile(path)] -> finally unlink(temp)
   stale detection & quarantine
-    dead PID metadata only; quarantine mismatch leaves moved lock in .stale-*
+    dead PID metadata OR regular 0-byte file with finite mtime > 60s; mismatch tries non-overwriting linkSync back
```

## Risk Card

**Merge risk: medium**

**Alignment:** good ✅
- Diff modifies only the two files allowed by `plans/261223-1745-publish-recovery/phase-01-lock-file.md:51` (`src/filesystem/locking.ts` at 197 lines < 200-line limit; `tests/filesystem/distribution-primitives.test.mjs`), preserving all frozen exports, lock name, JSON payload, and error codes (`src/filesystem/locking.ts:12-13, 136-138, 159-197`).
- Two behaviors extend literal plan text without introducing unrelated drive-bys: non-overwriting live-lock link-back (`src/filesystem/locking.ts:100`) and sanitizing write/fsync errors into `PUBLICATION_FAILED` (`src/filesystem/locking.ts:124`, matching `docs/code-standards.md:139-140`).

**Impact:** medium 👀
- `withLock`/`withPublishLock` (`src/filesystem/locking.ts:159-166`) is a shared concurrency primitive across 7 modules (`publication.ts`, `promotion.ts`, `local-build.ts`, `vscode-settings.ts`, `bot-operations.ts`, `changes.ts`, `mutations.ts`), making any lock regression cross-cutting even with a 2-file diff.
- `createLock` (`src/filesystem/locking.ts:116-128`) conflates `EEXIST` on `temporary` with `EEXIST` on `path` and unlinks `temporary` in `finally` even if `openSync` failed; mutual exclusion itself is not weakened vs base `d7fdcc0f`.

**Verification:** decent 👀
- Direct typecheck passed (`node scripts/build-typescript.mjs -p tsconfig.json --noEmit`, exit 0) and independent tester report (`plans/reports/tester-261223-publish-recovery-phase-01.md`) on exact head `c6a8fdd4` passed `npm run build` (0), `test:primitives` (36/36, 0), `test:bots` (130/130, 0), `test:scopes` (5/5, 0), `vscode-settings.test.mjs` (13/13, 0), `test:publication` (148/148, 0), and 5x lock suite repeats (28/28 each, 0).
- Missing edge-case tests: old (>60s) non-empty unreadable lock refusal (`src/filesystem/locking.ts:84-88`), `linkSync` `EEXIST` during link-back (`src/filesystem/locking.ts:100`), `writeFileSync`/`fsyncSync` failure (`src/filesystem/locking.ts:109-125`), kill during stale-lock clearing (`tests/filesystem/distribution-primitives.test.mjs:364-397`), pre-existing symlink at `temporary`, and Windows host execution.

**Rollback cost:** low ✅
- Pure two-way door: lock filename (`publish.lock`), JSON schema (`pid`, `processStart`, `startedAt`, `token`), and error codes (`PATH_UNSAFE`, `PUBLICATION_FAILED`) are unchanged (`src/filesystem/locking.ts:12, 136-138`), with no persistent format or schema migration.
- Reverting `c6a8fdd4` cleanly restores base `d7fdcc0f`; any leftover `.publish.lock.*.tmp` from a killed process is ignored by base.

**Error detection:** decent 👀
- Acquisition and token-verification failures fail closed with `ControlPlaneError('PUBLICATION_FAILED')` or `PATH_UNSAFE` (`src/filesystem/locking.ts:124, 134, 143, 147, 149`), and write/fsync errors no longer leak raw Node exceptions.
- Swallowed cleanup/link-back catches (`src/filesystem/locking.ts:100, 127`) and opaque `PUBLICATION_FAILED` collapsing (`src/filesystem/locking.ts:124`) emit no structured diagnostic distinguishing disk-full, permission, link-back failure, or contention without inspecting the state directory.

## Evidence Table

| Category | Verdict | Evidence Cited |
|---|---|---|
| Alignment | `good ✅` | `plans/261223-1745-publish-recovery/phase-01-lock-file.md:29-55`; `src/filesystem/locking.ts:12-16, 77-166` (197 lines); `docs/code-standards.md:139-140` |
| Impact | `medium 👀` | `git grep -n "filesystem/locking" src/` (7 runtime callers); `src/filesystem/locking.ts:91-128` (temp `EEXIST`/unlink bug at lines 116-128) |
| Verification | `decent 👀` | `node scripts/build-typescript.mjs -p tsconfig.json --noEmit` (exit 0); `plans/reports/tester-261223-publish-recovery-phase-01.md` (all 6 suites + 5x repeats exit 0 on `c6a8fdd4`; Section 12 gaps #1–#7); `tests/filesystem/distribution-primitives.test.mjs:218-438` |
| Rollback cost | `low ✅` | `git diff --stat d7fdcc0f9b4d8fd6f466309eafb4a802ea1fe1fc c6a8fdd4eb141844d1a6b154408fd9033da11a5a` (2 files); `src/filesystem/locking.ts:12-13, 136-138, 159-197` (frozen format & API) |
| Error detection | `decent 👀` | `src/filesystem/locking.ts:74, 81, 100, 122-128, 134, 143, 147-149` (fail-closed errors vs swallowed catches and opaque `PUBLICATION_FAILED`) |

## Unresolved Questions

None.
