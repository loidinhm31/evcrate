# Code Review (Round 3): Publish Recovery Phase 3 (Stuck Installs & Restartable Recovery)

**Score:** 9.2 / 10
**Base SHA:** `a0ba19d4de06c311a34c8c53ee648c02a85dcdcf`
**Prior Review SHA:** `5122ca1912814e61674b0affea03abacdb9a2c8c`
**Head SHA:** `860765b34119292610c6f2533e889fa02d263682` (branch `feat/publish-recovery`)
**Plan / Phase:** [plan.md](../261223-1745-publish-recovery/plan.md), [phase-03-stuck-installs-and-restart.md](../261223-1745-publish-recovery/phase-03-stuck-installs-and-restart.md), [reference-kill-points.md](../261223-1745-publish-recovery/reference-kill-points.md) (B, C, E)
**Companion Merge-Risk Report:** [merge-risk-261223-publish-recovery-phase-03-3.md](./merge-risk-261223-publish-recovery-phase-03-3.md)

---

## Scope & Reviewed Files

Full phase diff (`git diff --stat a0ba19d4de06c311a34c8c53ee648c02a85dcdcf 860765b34119292610c6f2533e889fa02d263682`): 7 files changed, 1514 insertions(+), 64 deletions(-).
Round-3 fix diff (`git diff --stat 5122ca1912814e61674b0affea03abacdb9a2c8c 860765b34119292610c6f2533e889fa02d263682`): 2 files changed (`publication-set-aside.ts`, `publication-kill-stuck.test.mjs`).

- [src/distribution/publication-set-aside.ts](../../src/distribution/publication-set-aside.ts) (new, 194 LOC; round-3 fix: +10/-3)
- [src/distribution/publication-recovery-evidence.ts](../../src/distribution/publication-recovery-evidence.ts) (new, 147 LOC; unchanged in round-3 fix)
- [src/distribution/publication-recovery.ts](../../src/distribution/publication-recovery.ts) (modified, 1376 LOC; unchanged in round-3 fix)
- [src/distribution/publication.ts](../../src/distribution/publication.ts) (modified, 988 LOC; unchanged in round-3 fix)
- [tests/distribution/publication-kill-helpers.mjs](../../tests/distribution/publication-kill-helpers.mjs) (modified, 350 LOC; unchanged in round-3 fix)
- [tests/distribution/publication-kill-stuck.test.mjs](../../tests/distribution/publication-kill-stuck.test.mjs) (new, 573 LOC; round-3 fix: +89/-5)
- [tests/distribution/publication-kill-recovery.test.mjs](../../tests/distribution/publication-kill-recovery.test.mjs) (new, 404 LOC; unchanged in round-3 fix)

Context & frozen contracts verified: `README.md`, `docs/code-standards.md`, `src/index.ts`, `src/distribution/index.ts`, `src/filesystem/atomic.ts`, `src/filesystem/hashing.ts`, `src/filesystem/paths.ts`, `tests/distribution/publication-kill-preload.cjs`, `plans/reports/tester-261223-publish-recovery-phase-03-3.md`, plus prior review/implementation reports (cited only, not repeated).
Direct checks on `860765b3`: `npm run build` exited 0; `git diff --check a0ba19d4..860765b3` exited 0; `git status --porcelain` showed no tracked edits.

---

## Visual Overview (`show-me`)

```mermaid
flowchart TD
    P0["place(source, target, hash)"] --> P1["hashOf(source) === hash?"]
    P1 -- No --> F1["fail()"]
    P1 -- Yes --> P2["linkSync(source, target)"]
    P2 -- "EPERM/ENOTSUP & !exists(target)" --> P2A["R2-W1 fix: hashOf(source) === hash?"]
    P2A -- "No / dir (PATH_UNSAFE)" --> F2["fail() before renameSync"]
    P2A -- Yes --> P2B["renameSync(source, target); linked=false"]
    P2 -- OK --> K1["keepOnly #1: holds(target, hash)?"]
    P2B --> K1
    K1 -- No --> TB1["takeBack(source, target) -> fail()"]
    K1 -- Yes --> S1["syncDirectory(dirname(target))"]
    S1 --> K2["R2-S1 fix: keepOnly #2: holds(target, hash)?"]
    K2 -- No --> TB2["takeBack(source, target) [R3-W1: !exists(src)->rename even if linked; also runs when !linked]"]
    K2 -- Yes --> L1{"linked?"}
    L1 -- No --> DONE["return"]
    L1 -- Yes --> SF["sameFile(source, target)? -> unlinkSync(source)"] --> DONE
```

```diff
 Round-3 fix (5122ca19..860765b3) in src/distribution/publication-set-aside.ts
+function keepOnly(source, target, hash)  // holds(target, hash) else takeBack + fail
 function place(source, target, hash)
   try linkSync(source, target)
   catch:
     if (!LINK_UNSUPPORTED || exists(target)) fail()
+    if (hashOf(source) !== hash) fail()  // R2-W1: blocks dir EPERM / changed source before rename
     renameSync(source, target); linked = false
-  if (!holds(target, hash)) { takeBack; fail }
+  keepOnly(source, target, hash)         // check #1 before disk sync
   syncDirectory(dirname(target))
+  keepOnly(source, target, hash)         // R2-S1: check #2 after disk sync (runs for both linked & !linked)
   if (!linked) return
   if (!sameFile(source, target)) fail()
   unlinkSync(source)
```

---

## Overall Assessment

Both round-2 items are **resolved**:
- **R2-W1 (resolved):** `src/distribution/publication-set-aside.ts:126` runs `if (hashOf(source) !== hash) fail();` inside the `catch` block before `renameSync(source, target)`. Because `hashOf` delegates to `readBoundedFile` -> `assertRegularFile` (`src/filesystem/hashing.ts:87`), a directory at `source` that caused `linkSync` to throw `EPERM` on Linux immediately throws `PATH_UNSAFE` without ever being renamed into `recovered/`. On a filesystem without hard links, an edited/replaced `source` is also rejected before `renameSync`.
- **R2-S1 (resolved):** `src/distribution/publication-set-aside.ts:133` runs a second `keepOnly(source, target, hash)` immediately after `syncDirectory(dirname(target))`, closing the multi-millisecond `fsync` widening of Window 1 back to the irreducible microsecond check-to-`unlinkSync` boundary while retaining the pre-sync `keepOnly` (`:130`).

All three new tests (`tests/distribution/publication-kill-stuck.test.mjs:427,:466,:479`) directly protect their respective checks (proven by code trace below). Both new source modules remain under the 200-line limit (`publication-recovery-evidence.ts`: 147 LOC; `publication-set-aside.ts`: 194 LOC). Frozen interfaces, exports (`src/index.ts`, `src/distribution/index.ts`), schemas, Phase 1 locking, Phase 2 publish order, and `publication-recovery.test.mjs` (`:472`) are untouched. Prior accepted limits (four timing windows, W4, S1–S5) remain on record and are not re-raised.

No critical issues found. One new warning (**R3-W1**) introduced/widened by the interaction of `takeBack` with the post-sync `keepOnly` follows.

---

## Critical Issues

None.

---

## Warnings

### R3-W1. `takeBack` can overwrite a newly created file at `source` (or resurrect a deleted/moved one) **with hard links**, and post-sync `keepOnly` runs needlessly without hard links
- **Location:** [src/distribution/publication-set-aside.ts:103-106](../../src/distribution/publication-set-aside.ts#L103-L106), [:133-134](../../src/distribution/publication-set-aside.ts#L133-L134)
- **Problem:**
  1. **With hard links (`linked === true`):** `takeBack(source, target)` (`:103-106`) unconditionally executes `if (!exists(source)) renameSync(target, source);` without checking `linked`. When `linkSync` succeeded, `place()` never removed `source`; `!exists(source)` means the person removed or renamed `source` away. Accepted Window 3 explicitly covers *without hard links* only; with hard links this branch should never rename back onto `source`. The new post-sync `keepOnly` (`:133`) widens entry into this path from microseconds to `syncDirectory`'s multi-millisecond disk sync.
  2. **Without hard links (`linked === false`):** The second `keepOnly` (`:133`) runs *before* `if (!linked) return;` (`:134`). Once `renameSync(source, target)` and the first `keepOnly` (`:130`) passed, `target` is already verified and unlinked from `source`; edits or creations at `source` cannot alter `target`. Only external modification of `target` inside `recovered/` during `syncDirectory` can trigger `:133`, which then calls `takeBack` -> `renameSync(target, source)`, moving an already-verified file out of `recovered/` back to `source`.
- **Concrete failure scenario:**
  - *With hard links (ext4/xfs/tmpfs):* `linkSync(source, target)` succeeds (`linked = true`), first `keepOnly` passes, and `syncDirectory(dirname(target))` blocks for 5–50 ms. During the sync, the person edits `source` in-place (changing the shared inode so `holds(target, hash)` will fail), then deletes or moves `source` away (`rm source` or `mv source old.md`) and writes a brand-new file at `source`. Post-sync `keepOnly` (`:133`) sees `holds(target, hash) === false` and calls `takeBack(source, target)`. If `!exists(source)` runs in the gap before the new file is created, `renameSync(target, source)` **atomically overwrites and permanently loses the person's new file** (not covered by accepted Window 3, which is non-hard-link only). Even without a new file at `source`, `renameSync` resurrects a file the person deleted or moved away.
  - *Without hard links:* If `target` inside `recovered/` is modified during `syncDirectory`, `:133` triggers `takeBack` -> `renameSync(target, source)`, moving the file back out of `recovered/` and re-exposing the overwrite race against a file created at `source` even though `:130` already proved the moved file was valid.
- **Fix (2 lines, keeps module at 194–195 LOC):** Move `if (!linked) return;` above the second `keepOnly` (`:133-134`), and pass `linked` to `keepOnly`/`takeBack` so `takeBack` never calls `renameSync(target, source)` when `linked === true`:
  ```ts
  function takeBack(source: string, target: string, linked: boolean): void {
    if (!linked) { if (!exists(source)) renameSync(target, source); }
    else if (sameFile(source, target)) unlinkSync(target);
  }
  ```
  When `linked === true` and `!exists(source)`, `target` stays intact in `recovered/` (zero bytes lost, never overwrites/resurrects `source`), `fail()` refuses recovery, and subsequent runs skip `target` to `.1` if it is a regular file (or fail closed `PATH_UNSAFE` if a symlink, matching accepted Window 4).

---

## Suggestions

None. (Prior S1–S5 remain on record.)

---

## Judgment of Reported Points from Context Pack

### 1. Implementer: Can taking a wrong file back after `syncDirectory` lose or replace a person's file outside accepted windows (with and without hard links)?
- **Verdict:** **Warning (R3-W1).**
- **With hard links (`linked = true`):**
  - *Normal in-place edit during sync (`source` stays in place, same inode):* Safe. `exists(source)` is true, `sameFile(source, target)` is true -> `unlinkSync(target)` removes only recovery's hard link; person's edited `source` stays intact. Even if person deletes/renames/atomically replaces `source` between `sameFile` and `unlinkSync(target)`, recovery does not lose a kept file.
  - *In-place edit + replacement with new inode before `takeBack`:* Safe. `exists(source)` is true, `sameFile` is false -> `takeBack` is a no-op; both files survive.
  - *In-place edit + delete/move of `source` during sync (followed by recreating `source`):* **NOT covered by accepted Windows 1–4** (Window 3 is explicitly *without hard links* only). Because `takeBack` (`:103-106`) omits a `!linked` check, `!exists(source)` runs `renameSync(target, source)` on a hard-link filesystem, resurrecting a deleted/moved `source` or overwriting a newly created file at `source`. Raised as **R3-W1**.
- **Without hard links (`linked = false`):**
  - After `renameSync(source, target)` and first `keepOnly` (`:130`), `source` is already absent and unlinked from `target`. Any edit or creation at `source` during `syncDirectory` does not change `target`, so second `keepOnly` passes and `source` is untouched.
  - Only if `target` itself in `recovered/` is altered during `syncDirectory` does second `keepOnly` (`:133`) call `takeBack` -> `renameSync(target, source)`, moving an already-verified saved file back to `source` and re-opening a Window-3-shaped overwrite against a newly created file at `source` after verification already succeeded. Avoided cleanly by moving `if (!linked) return;` above `:133` (**R3-W1**).

### 2. Implementer: Does each new test protect its check (verified from code)?
- **Verdict:** **Dismissed (confirmed — all three tests directly protect their checks).**
- **Code-level mutation trace (`tests/distribution/publication-kill-stuck.test.mjs:414-492`):**
  1. **`what takes the place of a file while it is linked never leaves that place` (`:427-464`) -> protects `publication-set-aside.ts:126`:**
     - `a folder`: `actionAt: link` replaces `source` with a directory right before real `linkSync` -> Linux `link(2)` throws `EPERM`. Without `:126`, `:127` calls `renameSync(source, target)` (logged by `preload`), then `:130` `takeBack` renames back (2nd `rename`). `moves` has 2 entries -> kill before 2nd `rename` leaves `source` missing (`ENOENT` in `readdirSync`) and `assert.deepEqual(moves, [])` fails.
     - `a folder, without hard links` & `an edit, without hard links`: `changeDuring(item, 'linkSync', ..., false, unsupported)` mutates `source` when `SAVED` is absent and throws `EPERM` (overriding `linkSync`, while `renameSync`/`unlinkSync` stay wrapped by `preload`). Without `:126`, `:127` + `takeBack` record 2 `rename` steps -> kill loop and `assert.deepEqual(moves, [])` both fail.
  2. **`an edit while the folder is synced to disk stays in its place` (`:466-477`) -> protects `publication-set-aside.ts:133`:**
     - `changeDuring(item, 'fsyncSync', edit, true, '')` deletes `EVCRATE_DISABLE_FSYNC` (child env omits `NODE_ENV`/`NODE_TEST_CONTEXT`, so `shouldSync()` at `src/filesystem/atomic.ts:56-61` is `true`) and patches ESM live binding `fs.fsyncSync`. Earlier `openFolder`/`createParents` syncs see `existsSync(SAVED) === false` and skip; `syncDirectory(dirname(target))` (`:131`) sees `existsSync(SAVED) === true` and edits `source` in-place (shared inode with `target`). Without `:133`, `sameFile(source, target)` (`:136`) stays `true`, `unlinkSync(source)` (`:137`) deletes `source`, exit is `0`, and `:470` `readFileSync(item.source)` throws `ENOENT`.
  3. **`a wrong file is taken back before the folder is synced to disk` (`:479-492`) -> protects `publication-set-aside.ts:130`:**
     - `actionAt: link` edits `source` before `linkSync`, so `target` holds wrong content when `SAVED` appears. `changeDuring` arms `SIGKILL` on the first `fsyncSync` while `SAVED` exists. With `:130`, first `keepOnly` unlinks `target` and throws before `:131`, so `signal === null`. Without `:130`, `:131` calls `fsyncSync` while `SAVED` exists -> `SIGKILL` fires -> `:488` `assert.equal(result.signal, null)` fails.

### 3. Tester: Section 7 points ("Gaps and what could not be checked") — new items vs Phase 3 acceptance

| # | Tester §7 Item | New in Round 3? | Matters Before Phase 3 Acceptance? | Reasoning & Evidence |
|---|---|---|---|---|
| 1 | No mutation run for R2-W1 / R2-S1 tests (code reading only; product edits out of scope) | **Yes** | **No** | Deterministic code trace above proves each test fails if only its guarded line (`:126`, `:133`, `:130`) is removed, corroborating implementer's recorded throwaway mutation runs. |
| 2 | Copy/move & undo sweeps: SIGKILL proof only | No (S5 on record) | **No** | Unchanged by round-3 fix; already settled on record. |
| 3 | Table B row 5 (empty lock) not matched to recorded step | No (Round 2 §C #3) | **No** | Eliminated by Phase 1; legacy expiry tested by `test:primitives` (42/0/0). |
| 4 | Compare-then-remove race & `:1303` (`:1322-1325`) refusal path untested | No (Round 2 §C #4) | **No** | Unchanged; pre-existing base contract verified by inspection. |
| 5 | Home harness-record take-over untested | No (S4 on record) | **No** | Unchanged; already settled on record. |
| 6 | Phases 4 & 5 test files not on branch | No (Round 2 §C #8) | **No** | Out of scope for Phase 3 (`phase-03-stuck-installs-and-restart.md`). |
| 7 | `publication-kill-recovery.test.mjs` duration 200–275 s (>3 min; solo 200 s) | Mostly no (W4 on record; solo 200 s new measurement) | **No** | W4 already on record and accepted by owner for Phase 3. |
| 8 | Load effects during phase A; solo runs only once per file | **Yes** | **No** | Both files ran 4 times total on `860765b3` (load, solo, paired, `test:publication`: 108/0/0 and 161/0/0 every run, 0 flakes/skips). Stability is established; timing is W4. |
| 9 | Power-loss durability not tested; no-hard-links FS simulated | Partially new (power loss named; stub judged Round 1 #10) | **No** | Power loss is explicitly out of scope (`plan.md:43`); `linkSync` `EPERM` stub was already dismissed in Round 1 #10 as pragmatic on unprivileged Linux. |

---

## Merge Risk Summary

See full report: [merge-risk-261223-publish-recovery-phase-03-3.md](./merge-risk-261223-publish-recovery-phase-03-3.md).

**Merge risk: medium**

- **Alignment:** good ✅
- **Impact:** medium 👀
- **Verification:** decent 👀
- **Rollback cost:** low ✅
- **Error detection:** good ✅

---

## Unresolved Questions

- Should **R3-W1** (move `if (!linked) return;` above the second `keepOnly` at `src/distribution/publication-set-aside.ts:133-134` and gate `renameSync(target, source)` in `takeBack` at `:103-106` on `!linked`) be fixed before accepting Phase 3 or deferred to Phase 4/5? (Owner decision.)
