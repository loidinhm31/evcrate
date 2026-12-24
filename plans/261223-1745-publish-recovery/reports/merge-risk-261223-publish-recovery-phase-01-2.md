# Merge Risk Assessment (Round 2): Publish Recovery Phase 01 (Lock File)

## Diff Scope

- **Mode:** `--assess-only` (working tree vs explicit base commit)
- **Canonical root:** `/home/loidinh/orca/workspaces/evcrate/publish-recovery`
- **Base ref / Merge base (`BASE`):** `d7fdcc0f9b4d8fd6f466309eafb4a802ea1fe1fc`
- **Source:** Working tree at `HEAD` `8fed24227e39d75d72990916814f86ba7acc75a1` (branch `feat/publish-recovery`)
- **Alignment context:** `plans/261223-1745-publish-recovery/plan.md`, `plans/261223-1745-publish-recovery/phase-01-lock-file.md` (Phase 1, task `publish-lock-atomic`)
- **Tracked diff (`git diff --no-ext-diff --no-textconv --stat d7fdcc0f9b4d8fd6f466309eafb4a802ea1fe1fc --`):**
  - `src/filesystem/locking.ts`: +85 / -23 (199 lines total)
  - `tests/filesystem/distribution-primitives.test.mjs`: +365 / -1 (717 lines total)
  - Summary: 2 files changed, 426 insertions(+), 24 deletions(-)
- **Untracked files (`git status --short --untracked-files=all -z`):**
  - `plans/reports/tester-261223-publish-recovery-phase-01-2.md` (inspected in full; independent test report)
  - No untracked code, test, config, or doc files.

## Visual Summary

```diff
 src/filesystem/locking.ts                        (199 lines; exports unchanged)
   acquireLock(stateRoot, name)
-    openSync(path, O_CREAT|O_EXCL|O_WRONLY|O_NOFOLLOW) -> writeSync -> fsyncSync
+    createLock(path, metadata)
+      openSync(temp, NEW_FILE)                   # outside try/finally: collision fails without unlinking temp
+      writeAndClose(fd, metadata)                # writeFileSync + fsyncSync + closeSync
+      linkSync(temp, path)                       # atomic publish of complete lock
+        on LINK_UNSUPPORTED -> writeAndClose(openSync(path, NEW_FILE), metadata)
+      finally: unlinkSync(temp)
     on existing lock -> readStaleLock(path)      # dead PID OR regular 0-byte file, finite mtime > 60s
       quarantineStaleLock(path, stale)
+        on mismatch -> try linkSync(quarantine, path) + unlinkSync(quarantine); fail(PUBLICATION_FAILED)
     re-read path + verify own token + guarded release()
```

```mermaid
flowchart LR
    A["openSync(temp, NEW_FILE)"] -- "err" --> F1["PUBLICATION_FAILED (temp kept)"]
    A -- "ok" --> B["writeAndClose + linkSync(temp, path)"]
    B -- "LINK_UNSUPPORTED" --> C["fallback: writeAndClose(openSync(path, NEW_FILE))"]
    B -- "EEXIST" --> D["readStaleLock -> quarantineStaleLock -> retry once"]
    C -- "EEXIST" --> D
    B -- "ok" --> E["verify own token -> callback -> guarded release"]
    C -- "ok" --> E
    D -- "ok" --> E
    D -- "busy / mismatch" --> F2["PUBLICATION_FAILED (live lock preserved)"]
```

## Risk Card

**Merge risk: low**

**Alignment:** good ✅
- Changes stay strictly within `phase-01-lock-file.md:45-58` allowed files (`src/filesystem/locking.ts`, `tests/filesystem/distribution-primitives.test.mjs`), keep `src/filesystem/locking.ts` at 199 lines (< 200-line limit), preserve all frozen exports/names/payloads/error codes (`src/filesystem/locking.ts:12-13, 159-199`), and add no drive-bys.

**Impact:** medium 👀
- Shared concurrency primitive (`withLock`/`withPublishLock` at `src/filesystem/locking.ts:159-166`) is used by publish, promotion, bots, scopes, and VS Code settings (`phase-01-lock-file.md:14`).
- Blast radius is contained to 2 files with zero API/schema/CLI/dependency changes; mutual exclusion is strictly stronger on hard-link filesystems (`src/filesystem/locking.ts:98-102, 114-131`) and unchanged on no-hard-link filesystems (`src/filesystem/locking.ts:122-123`).

**Verification:** good ✅
- Direct typecheck: `node scripts/build-typescript.mjs -p tsconfig.json --noEmit` (exit 0).
- Independent `evc-tester` run on exact head `8fed2422` (`plans/reports/tester-261223-publish-recovery-phase-01-2.md`): `npm run build` (exit 0), `npm run test:primitives` (exit 0, 42/42), `npm run test:bots` (exit 0, 130/130), `npm run test:scopes` (exit 0, 5/5), `node --test tests/distribution/vscode-settings.test.mjs` (exit 0, 13/13), `npm run test:publication` (exit 0, 148/148), and 5× repeat of `tests/filesystem/distribution-primitives.test.mjs` (exit 0 each, 34/34 each, 0 flakes).
- All round-1 W1/W2 branches are covered (`tests/filesystem/distribution-primitives.test.mjs:419-567`), plus post-precheck symlink rejection (`:581-587`), 4-process mutual exclusion (`:310-348`), and paused-owner races (`:350-402`). Documented untested bounds (Windows host `EPERM`, simulated `ENOSPC`/`EIO`, fallback partial-write leftover at `src/filesystem/locking.ts:123`) are acknowledged and reviewed.

**Rollback cost:** low ✅
- Clean two-way door: reverting `8fed2422` restores `d7fdcc0f` across 2 files with no persisted lock-format, journal-format, schema, or CLI compatibility changes (`plan.md:36-41`).

**Error detection:** decent 👀
- Lock creation, symlink, write/sync, and quarantine failures fail closed as `ControlPlaneError('PUBLICATION_FAILED' | 'PATH_UNSAFE')` (`src/filesystem/locking.ts:98-131, 143-150`), verified in `tests/filesystem/distribution-primitives.test.mjs:472-588`.
- Swallowed cleanup catches (`src/filesystem/locking.ts:100, 129, 156`) omit diagnostic logging and local CLI execution has no production telemetry; a partial write on a no-hard-link fallback (`src/filesystem/locking.ts:123`) surfaces on the next run as `PUBLICATION_FAILED` requiring manual cleanup.

## Evidence Table

| Category | Verdict | Directly Observed Evidence |
|---|---|---|
| Alignment | `good ✅` | `git diff --stat d7fdcc0f..8fed2422` (2 allowed files only); `wc -l src/filesystem/locking.ts` (199 < 200); `src/filesystem/locking.ts:12-13, 159-199` (frozen exports unchanged); `plans/261223-1745-publish-recovery/phase-01-lock-file.md:45-58`. |
| Impact | `medium 👀` | `src/filesystem/locking.ts:77-157` (shared lock acquisition/quarantine used by publish, promotion, bots, scopes, VS Code settings per `phase-01-lock-file.md:14`); `src/filesystem/index.ts:1-4`, `src/index.ts:1-19` (no surface expansion). |
| Verification | `good ✅` | `node scripts/build-typescript.mjs -p tsconfig.json --noEmit` (exit 0); `plans/reports/tester-261223-publish-recovery-phase-01-2.md` (build + primitives 42/42 + bots 130/130 + scopes 5/5 + vscode-settings 13/13 + publication 148/148 + 5× lock file 34/34, all exit 0, 0 skips); `tests/filesystem/distribution-primitives.test.mjs:284-608`. |
| Rollback cost | `low ✅` | `git diff --stat d7fdcc0f..8fed2422` (2 files, no data/schema migration); `plans/261223-1745-publish-recovery/plan.md:36-41` (frozen formats). |
| Error detection | `decent 👀` | `src/filesystem/locking.ts:100, 118, 123, 127, 129, 143-156`; `tests/filesystem/distribution-primitives.test.mjs:472-588` (error codes and fail-closed preservation verified; no runtime telemetry; cleanup catches silent). |

## Unresolved Questions

- **Owner decision:** Confirm whether the acknowledged no-hard-link fallback partial-write leftover (`src/filesystem/locking.ts:123`, matching base behavior) stays on record (recommended) or is tracked as a separate follow-up.
