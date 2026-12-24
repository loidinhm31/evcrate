# Code Review (Round 2): Publish Recovery Phase 3 (Stuck Installs & Restartable Recovery)

**Score:** 9.0 / 10
**Base SHA:** `a0ba19d4de06c311a34c8c53ee648c02a85dcdcf`
**Prior Review SHA:** `1b3cc502e6ab33394471ba211f565a6d23b49449`
**Head SHA:** `5122ca1912814e61674b0affea03abacdb9a2c8c` (branch `feat/publish-recovery`)
**Plan / Phase:** [plan.md](../261223-1745-publish-recovery/plan.md), [phase-03-stuck-installs-and-restart.md](../261223-1745-publish-recovery/phase-03-stuck-installs-and-restart.md), [reference-kill-points.md](../261223-1745-publish-recovery/reference-kill-points.md) (B, C, E)
**Companion Merge-Risk Report:** [merge-risk-261223-publish-recovery-phase-03-2.md](./merge-risk-261223-publish-recovery-phase-03-2.md)

---

## Scope & Reviewed Files

Full phase diff (`git diff --stat a0ba19d4de06c311a34c8c53ee648c02a85dcdcf 5122ca1912814e61674b0affea03abacdb9a2c8c`): 7 files changed, 1423 insertions(+), 64 deletions(-).
Fix-only diff (`git diff --stat 1b3cc502e6ab33394471ba211f565a6d23b49449 5122ca1912814e61674b0affea03abacdb9a2c8c`): 4 files changed, 198 insertions(+), 22 deletions(-).

- [src/distribution/publication-set-aside.ts](../../src/distribution/publication-set-aside.ts) (new, 187 LOC; fix: +57/-? in round 2)
- [src/distribution/publication-recovery-evidence.ts](../../src/distribution/publication-recovery-evidence.ts) (new, 147 LOC; fix: 1-line `expected` hash pass)
- [src/distribution/publication-recovery.ts](../../src/distribution/publication-recovery.ts) (modified, 1376 LOC; unchanged in fix diff)
- [src/distribution/publication.ts](../../src/distribution/publication.ts) (modified, 988 LOC; unchanged in fix diff)
- [tests/distribution/publication-kill-helpers.mjs](../../tests/distribution/publication-kill-helpers.mjs) (modified, 350 LOC; fix: +17 LOC `toVersion1`)
- [tests/distribution/publication-kill-stuck.test.mjs](../../tests/distribution/publication-kill-stuck.test.mjs) (new, 489 LOC; fix: +144/-?)
- [tests/distribution/publication-kill-recovery.test.mjs](../../tests/distribution/publication-kill-recovery.test.mjs) (new, 404 LOC; unchanged in fix diff)

Context & frozen contracts verified: `README.md`, `docs/code-standards.md`, `src/index.ts`, `src/distribution/index.ts`, `src/distribution/publication-inventory.ts`, `src/filesystem/locking.ts`, `src/filesystem/paths.ts`, `src/filesystem/hashing.ts`, `tests/distribution/publication-kill-preload.cjs`, `tests/distribution/publication-recovery.test.mjs`, `tests/filesystem/distribution-primitives.test.mjs`, and [tester-261223-publish-recovery-phase-03-2.md](./tester-261223-publish-recovery-phase-03-2.md).
Direct checks on `5122ca19`: `npm run build` exited 0; `git diff --check a0ba19d4..5122ca19` exited 0; `git status --porcelain` showed no tracked edits.

---

## Visual Overview (`show-me`)

```mermaid
flowchart TD
    MA["moveAside(folder, area, path, source, expected?)"] --> A1["assertRegularFile + hashOf(source)"]
    A1 --> A2{"expected mismatch?"}
    A2 -- Yes --> F1["RECOVERY_FAILED (before mkdir)"]
    A2 -- No --> A3["openFolder: assertNoSymlinkAncestors (W1) -> mkdir 0700 -> assertRealDirectory"]
    A3 --> A4["removePartial + findVersion"]
    A4 -- "saved=true" --> S1["re-check hashOf(target) & hashOf(source) -> unlinkSync(source)"]
    A4 -- "saved=false" --> P0["createParents -> place(source, target, hash)"]

    P0 --> P1["hashOf(source) === hash?"]
    P1 -- No --> F2["RECOVERY_FAILED"]
    P1 -- Yes --> P2["linkSync(source, target)"]
    P2 -- "EPERM/ENOTSUP & !exists(target)" --> P2B["renameSync(source, target) [R2-W1: dir EPERM hits this]"]
    P2 -- OK --> P3{"holds(target, hash)?"}
    P2B --> P3
    P3 -- No --> TB["takeBack: !exists(src)->rename back; sameFile->unlink target"] --> F3["RECOVERY_FAILED"]
    P3 -- Yes --> P4["syncDirectory(dirname(target)) [R2-S1: widens Window 1]"]
    P4 --> P5{"linked?"}
    P5 -- No --> DONE["return target"]
    P5 -- Yes --> P6["sameFile(source, target)? -> unlinkSync(source)"] --> DONE
```

```diff
 W1-W3 fixes (1b3cc502..5122ca19)
 src/distribution/publication-set-aside.ts
+  openFolder / clearPartialCopy: assertNoSymlinkAncestors(path) before exists/mkdir/unlink  # W1
+  moveAside(..., expected?): reject hash !== expected before openFolder; re-check saved     # W2
+  place(source, target, hash): hashOf before link/rename; holds(target) + takeBack after    # W2
 src/distribution/publication-recovery-evidence.ts
-  moveAside(setAsideFolder(journal), 'at-recovery', operation.destination, destination)
+  moveAside(setAsideFolder(journal), 'at-recovery', operation.destination, destination, operation.intendedHash)
 tests/distribution/publication-kill-helpers.mjs + publication-kill-stuck.test.mjs
+  toVersion1 + W1 ancestor-link, W2 race/expected, W3 v1-journal refusal tests
```

---

## Overall Assessment

Round-1 warnings **W1, W2, and W3 are resolved**:
- **W1 (resolved):** `openFolder` (`src/distribution/publication-set-aside.ts:46-53`) and `clearPartialCopy` (`:64-70`) guard ancestors with `assertNoSymlinkAncestors` before any directory creation or `.partial` removal; covered by `tests/distribution/publication-kill-stuck.test.mjs:469-484`.
- **W2 (resolved, with 1 new warning R2-W1 and 1 suggestion R2-S1):** `clearUnrecordedFile` (`src/distribution/publication-recovery-evidence.ts:64`) passes `operation.intendedHash`; `moveAside` and `place` (`src/distribution/publication-set-aside.ts:103-156`) re-verify `source` before placement, verify regular-file content at `target` via `holds` (`readBoundedFile` -> `assertRegularFile`), roll back wrong entries via `takeBack`, and verify `sameFile` before `unlinkSync`.
- **W3 (resolved):** Code trace confirms `toVersion1` + `publication-kill-stuck.test.mjs:190-208` passes the v1 marker reader and `assertMarkerMatches` and directly isolates `journal.schema_version < 2` at `src/distribution/publication-recovery-evidence.ts:51` (details below).

Both new source modules remain under the 200-line limit (`publication-recovery-evidence.ts`: 147 LOC; `publication-set-aside.ts`: 187 LOC). All frozen interfaces (exports in `src/index.ts`/`src/distribution/index.ts`, CLI commands/flags/exit codes, journal/marker/progress schemas, Phase 1 locks, Phase 2 publish order, and `publication-recovery.test.mjs:472`) remain untouched. Round-1 **W4** and **S1–S5** remain on record as settled/accepted by owner and are not re-raised as new.

No critical or data-loss defects found. One new warning (R2-W1) and one new suggestion (R2-S1) from the W2 fix follow.

---

## Critical Issues

None.

---

## Warnings

### R2-W1. `place()` mistakes `EPERM` from a directory at `source` for unsupported hard links and renames it into `recovered/`
- **Location:** [src/distribution/publication-set-aside.ts:15](../../src/distribution/publication-set-aside.ts#L15), [:115-124](../../src/distribution/publication-set-aside.ts#L115-L124)
- **Problem:** `LINK_UNSUPPORTED` includes `'EPERM'` (for filesystems like vfat/exFAT), and the `catch` block falls back directly to `renameSync(source, target)` without verifying that `source` is still a regular file. On Linux (ext4/xfs/tmpfs, WITH hard links), `link(2)` on a **directory** (or a non-owned file under `fs.protected_hardlinks=1`) returns `EPERM`.
- **Concrete failure scenario:** Between `hashOf(source)` (`:113`) and `linkSync(source, target)` (`:116`), the person replaces `source` with a directory. `linkSync` throws `EPERM`; `catch` treats it as "no hard links" and executes `renameSync(source, target)`, moving the person's directory out of `source` into `recovered/at-recovery/<path>`. Today `tests/distribution/publication-kill-stuck.test.mjs:369` (`'replaced by a folder before it is placed'`) unintentionally hits this exact rename-then-`takeBack` path on every run and passes only because the process is not killed. If recovery is killed between `renameSync` (`:119`) and `takeBack` (`:123`), or if another file appears at `source` before `takeBack` (`renameSync(dir, file)` throws `ENOTDIR`), the person's directory stays displaced inside `recovered/` (gone from `source`) and subsequent recoveries fail with `PATH_UNSAFE` until moved back by hand.
- **Fix:** Inside the `catch` block (`:118-119`), call `assertRegularFile(source)` (or `if (hashOf(source) !== hash) fail()`) before `renameSync(source, target)`. Fits easily under the 200-line source limit (module is 187 LOC).

---

## Suggestions

### R2-S1. `syncDirectory(dirname(target))` widens Window 1 in `place()` from microseconds to `fsync` latency
- **Location:** [src/distribution/publication-set-aside.ts:122-129](../../src/distribution/publication-set-aside.ts#L122-L129)
- **Problem:** `holds(target, hash)` runs before `syncDirectory(dirname(target))`, which executes before `sameFile(source, target)` and `unlinkSync(source)`. On real storage (where `EVCRATE_DISABLE_FSYNC` is unset), directory `fsync` takes milliseconds (5–50 ms), widening implementer's Window 1 by 3+ orders of magnitude.
- **Concrete failure scenario:** A person edits `source` in place during the millisecond `syncDirectory(dirname(target))` call; `sameFile(source, target)` still matches the shared inode, so `unlinkSync(source)` removes `source` and moves the edited file into `recovered/` rather than refusing and keeping it in place (no data loss, bytes stay in `recovered/`).
- **Fix:** When `linked` is true, check `holds(target, hash)` after `syncDirectory(dirname(target))` (calling `takeBack(source, target); fail();` on mismatch) right before `sameFile(source, target)` and `unlinkSync(source)`.

---

## Judgment of Reported Points from Context Pack

### A. Implementer's 4 Remaining Windows After W2 Fix

| # | Window | Severity / Verdict | Comparison with Base (`a0ba19d4`) | What Person Could Lose | Can Stay Stated Limit? |
|---|---|---|---|---|---|
| 1 | Edit between last check and removal of source kept in `recovered/`, not at its place (`publication-set-aside.ts:122-129`; also `:147-149` `saved=true` branch) | **Dismissed** (note **R2-S1** for `syncDirectory` width; `:147-149` noted below) | On base, unrecorded creates refused (`RECOVERY_FAILED`, permanently stuck); on recorded creates/updates, base called `removePath` with no immediate pre-unlink re-check, deleting edits outright. Phase 3 narrows recorded ops via `removeUnchanged` and preserves in-place edits of newly linked files inside `recovered/`. | In `place()` with hard links: **0 bytes lost** (edit shares inode with `target`, moved to `recovered/`). Note: in `moveAside`'s `saved=true` branch (`:147-149`) when `target` is a separate inode, an edit between `hashOf(source)` and `unlinkSync(source)` IS lost (same POSIX limit as Window 2). | **Yes** — irreducible at the final check-to-`unlinkSync` syscall boundary in POSIX/Node.js. (Owner may optionally take R2-S1 to narrow `place()` from fsync-ms to µs.) |
| 2 | File replacing source in that same instant is removed (`publication-set-aside.ts:128-129`, `:148-149`) | **Dismissed** (irreducible POSIX limit) | On base, unrecorded creates refused without unlinking; for recorded creates/updates, base already called `removePath(destination)` (`publication-recovery.ts:1326,1341` on base) with an even wider window (no immediate re-check) that likewise unlinked a concurrent replacement. | **Data loss of the new replacement file** (unlinked; `target` holds old inode). Requires an external actor replacing that exact managed path in the µs between `lstatSync` and `unlinkSync` during active recovery. | **Yes** — POSIX/Node.js has no atomic "unlink only if inode/dev unchanged" syscall; identical to `removeUnchanged` (`publication-recovery-evidence.ts:38-39`) and base's `removePath`. |
| 3 | Without hard links, new file created while wrong one is put back can be replaced (`publication-set-aside.ts:103-106,118-125`) | **Dismissed** on true non-link FS (**R2-W1** raised separately for Linux `EPERM`-on-directory hitting this path) | New to Phase 3 (base refused unrecorded creates and had no `takeBack`). Requires simultaneous non-link FS + source changed between `hashOf` and `renameSync` + new file created between `!exists(source)` and `renameSync(target, source)`. | **Data loss of the brand-new file at `source`** overwritten by `renameSync(target, source)` (the earlier wrong file is kept). | **Yes** (for true non-link FS only) — Node.js lacks `renameat2(RENAME_NOREPLACE)`. Fix **R2-W1** so hard-link Linux filesystems never enter this path on `EPERM` from directories. |
| 4 | Link put at source right before move + kill before `takeBack` stays in `recovered/`; later recoveries refuse until removed (`publication-set-aside.ts:113-124`) | **Dismissed** (irreducible unprivileged-POSIX limit) | New to Phase 3 (base had no `recovered/` folder). | With hard links: **0 bytes lost** (symlink remains at `source`, duplicated at `target`); recovery fails closed (`PATH_UNSAFE`) until symlink is removed from `recovered/`. Without hard links: symlink displaced into `recovered/` (still intact) and recovery refuses until moved/removed. | **Yes** — unprivileged Linux/Node.js has no atomic "link only if regular file / same fd" (`linkat(AT_EMPTY_PATH)` requires `CAP_DAC_READ_SEARCH`). Failing closed (`PATH_UNSAFE`) is safe. |

### B. Tester's W3 Question (Does the test protect `publication-recovery-evidence.ts:51`?)

- **Verdict:** **Dismissed — test directly protects line 51; W3 is resolved.**
- **Code trace on `toVersion1(item)` (`tests/distribution/publication-kill-helpers.mjs:319-334`) during `recover(item, packages.claude.v2)` (`tests/distribution/publication-kill-stuck.test.mjs:190-208`):**
  1. `readPublicationJournal` -> `readJournal` (`src/distribution/publication-recovery.ts:222-439`): accepts `schema_version: 1`, `status: 'promoting'`, non-null workspace identity (`legacy_without_workspace_identity: false`), flat ownership, and matching `operations_digest`. `readProgress` (`:440`) succeeds.
  2. `readOptionalPublicationMarker` -> `validatePublicationMarker` -> **`validateTargetMarker`** (`src/distribution/publication-inventory.ts:310-326`): **accepts** the 12-key v1 `promoting` marker produced by `toVersion1`. The marker reader does **not** refuse.
  3. `onlyCleanupLeft` (`publication-recovery-evidence.ts:68`) and `isPreviousMarker` (`:78`) return `false` (`schema_version < 2`).
  4. **`assertMarkerMatches`** (`src/distribution/publication-recovery.ts:1185-1212`): enters the v1 branch and **accepts** the matching v1 `promoting` marker. (Crucially, the tester's Section 7 suggestion to keep the marker at v2 would **break** isolation: `assertMarkerMatches:1194` calls `releaseId(marker.release_id)` on the v2 marker, which has no top-level `release_id`, refusing before ever reaching `clearUnrecordedFile`.)
  5. `assertWorkspaceIdentity` (`:524`) and `assertPromotionEvidence` (`:544`) both pass.
  6. Operation loop reaches the unrecorded stuck `update` or `create` operation (`!operation.promoted && !journal.legacy_without_workspace_identity && current.present`, `:1321-1329`) and calls `clearUnrecordedFile`.
  7. **`clearUnrecordedFile` (`src/distribution/publication-recovery-evidence.ts:51`)**: `journal.schema_version < 2` is the **sole** check that fails (throwing `RECOVERY_FAILED`). Every subsequent check (`status === 'promoting'`, `workspace_device !== null`, `kind === 'file'`, `current.hash === intendedHash`, `stage/` real dir, `stage/<index>` absent, valid backup for `update`) passes; if `journal.schema_version < 2` is removed, both samples recover (`recoveredMarker` at `publication-recovery.ts:1098-1109` supports v1) and exit 0, confirming the implementer's mutation check.

### C. Tester Report Round 2 — Section 5 Gaps ("What could not be checked, and gaps")

| # | Tester Section 5 Item | Matters Before Phase 3 Acceptance? | Reasoning & Evidence |
|---|---|---|---|
| 1 | W3 isolation of line 51 (v1 marker may refuse first) | **No** | Disproven by code trace above (`publication-inventory.ts:310-326`, `publication-recovery.ts:1185-1212`, `publication-recovery-evidence.ts:51`). Test fully isolates line 51. |
| 2 | Child-process peak not sampled (hook denial), code-read only | **No** | Round-1 tester directly sampled both files at peak 4 helper children (`tester-261223-publish-recovery-phase-03.md` §2/§7). In `1b3cc502..5122ca19`, `publication-kill-recovery.test.mjs` is untouched and every new async test in `publication-kill-stuck.test.mjs` (`:190,:211,:359`) uses `limited = { concurrency: CHILD_LIMIT }` (`CHILD_LIMIT = 4`) with serial child calls per subtest. |
| 3 | Table B row 5 (empty lock) step mapping | **No** | Phase 1 eliminated empty lock creation (`src/filesystem/locking.ts:111-130`; `reference-kill-points.md` Table B row 5: "Cannot occur"). Legacy empty-lock expiry is tested in `tests/filesystem/distribution-primitives.test.mjs:284` (`test:primitives` 42/42 pass). |
| 4 | Compare-then-remove race for updated files & `:1303` refusal path | **No** | `removeUnchanged` (`publication-recovery-evidence.ts:37-40`) and `!publicationNode(destination).present` (`publication-recovery.ts:1336,1356`) are verified by inspection; `:1303` (now `:1322-1325`) is pre-existing base logic untouched in contract. Minor coverage gap only; not a Phase 3 blocker. |
| 5 | Home harness-record take-over (round 1, S4) | **No** | Already on record as S4 (owner accepted); code at `publication-recovery.ts:1276-1283` and `publication-recovery-evidence.ts:65-69` verified sound. |
| 6 | Stated limits of Section 3 (implementer's 4 W2 windows) | **No** (except **R2-W1**) | Windows 1–4 are irreducible POSIX limits unreachable by the preload step hook; **R2-W1** (`EPERM` directory fallback in `place()`) is separate and actionable. |
| 7 | Table C empty-lock row not re-run by test name | **No** | Verified by `npm run test:primitives` on head `5122ca19` (exit 0, 42/0/0, covering `tests/filesystem/distribution-primitives.test.mjs:284`). |
| 8 | Phase 4 & 5 rows (tester falsely stated those files passed in `test:publication`) | **No** (tester error corrected) | `git ls-files tests/distribution/` confirms `publication-kill-home.test.mjs` and `publication-kill-person.test.mjs` do **not** exist on `feat/publish-recovery`. Those rows are explicitly out of scope for Phase 3 (`phase-03-stuck-installs-and-restart.md` Success Criteria). |
| 9 | `publication-kill-recovery.test.mjs` duration > 3 min (211–267 s) | **No** | Already on record as round-1 **W4**; owner chose not to fix in this pass. |

---

## Merge Risk Summary

See full report: [merge-risk-261223-publish-recovery-phase-03-2.md](./merge-risk-261223-publish-recovery-phase-03-2.md).

**Merge risk: medium**

- **Alignment:** good ✅
- **Impact:** medium 👀
- **Verification:** decent 👀
- **Rollback cost:** low ✅
- **Error detection:** good ✅

---

## Unresolved Questions

- Should **R2-W1** (`assertRegularFile(source)` before `renameSync` fallback in `src/distribution/publication-set-aside.ts:118-119`, plus optional **R2-S1**) be fixed before accepting Phase 3 or deferred to Phase 4/5? (Owner decision.)
- Do implementer's four stated W2 POSIX windows stand accepted as documented limits? (Owner decision.)
