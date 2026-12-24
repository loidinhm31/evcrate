# Code Review: Publish Recovery Phase 05 (Person-Changed Files & Prior Fixes)

- **Branch / Head SHA:** `feat/publish-recovery` @ `b6b154305b1a28f06f9f8f5aa9091e4830914f6e`
- **Base SHA:** `c6ca1659784a84bbca2632b94d9864ffc37f31e4`
- **Plan:** `plans/261223-1745-publish-recovery/plan.md` & `phase-05-person-changed-files.md`
- **Score:** **8.0 / 10**
- **Merge Risk:** **medium** (Alignment: good ✅ | Impact: medium 👀 | Verification: decent 👀 | Rollback cost: low ✅ | Error detection: decent 👀) — full brief in `plans/reports/merge-risk-261223-publish-recovery-phase-05.md`

---

## 1. Scope & Reviewed Files

Diff stat (`git diff --stat c6ca1659784a84bbca2632b94d9864ffc37f31e4 b6b154305b1a28f06f9f8f5aa9091e4830914f6e`): **9 files changed, 968 insertions(+), 135 deletions(-)**.

| File | LOC (head) | Delta | Role in review |
|---|---:|---:|---|
| `src/distribution/publication-recovery-evidence.ts` | 200 | +125/-59 | New `keepsPersonFiles`, `fileNode`, `planFile`, `saveChangedFiles`, `undoneBeforeFirstFile` |
| `src/distribution/publication-recovery.ts` | 1464 | +69/-9 | `settleFile`, pre-check pass, `onlyCleanupLeft` copy hook, `keptRelease` catch (R4-S2) |
| `src/distribution/publication-set-aside.ts` | 200 | +34/-24 | `versions`, `isSaved`, R3-W1 `keepOnly(..., linked)` fix |
| `src/distribution/publication-leftovers.ts` | 71 | +25/-12 | R4-W1 `EXPECTED_FAILURES` filter in `attempt` |
| `tests/distribution/publication-kill-person.test.mjs` | 624 | +624 | New phase 5 test suite (484 subtests) + R3-W1 race test |
| `tests/distribution/publication-kill-home.test.mjs` | 329 | +70 | R4-S1, R4-W1, R4-S2 tests only |
| `tests/distribution/publication-apply.test.mjs` | 530 | +99/-65 | Authorized updates to base tests `:292`, `:341`, `:464` |
| `tests/distribution/publication-kill-stuck.test.mjs` | 596 | +35/-12 | Authorized split of 5/9 samples from base test `:161` |
| `tests/distribution/publication-recovery.test.mjs` | 1120 | +22/-2 | Authorized extraction of 9th case from base test `:1036` |

Context/supporting files inspected: `README.md`, `docs/code-standards.md`, `src/distribution/publication.ts`, `src/distribution/publication-inventory.ts`, `src/distribution/publication-plan.ts`, `src/distribution/legacy-leftovers.ts`, `src/distribution/index.ts`, `src/filesystem/paths.ts`, `src/filesystem/hashing.ts`, `src/index.ts`, `.evcrate/targets/*/manifest.json`, `tests/distribution/publication-kill-helpers.mjs`, `plans/reports/tester-261223-publish-recovery-phase-05.md`.

**Frozen-interface & scope compliance:** Verified clean. No changes to journal/marker/progress schemas, CLI flags/output/exit codes, `src/index.ts` exports, phase 1 lock logic, or phase 2 publish order. `publication-leftovers.ts` and `publication-kill-home.test.mjs` changed strictly for R4-W1/R4-S1/R4-S2. Only authorized tests modified; no assertions weakened.

---

## 2. Visual Summary (Show-Me)

```mermaid
flowchart TD
    R[recoverPublicationUnlocked] --> C{onlyCleanupLeft?}
    C -- yes --> SC["saveChangedFiles(journal, false)<br/>(R5-W1: swallows CAS_CONFLICT!)"] --> FR[finishRollback]
    C -- no --> U{undoneBeforeFirstFile?}
    U -- "staged or prev+known" --> SCS["saveChangedFiles(journal, true)"] --> FR
    U -- "no proof" --> OS["operationSnapshot every op<br/>(R5-W3: exit 6 on >16MiB/EACCES)"] --> FR
    U -- no --> P1["Pre-check pass: planFile(op)<br/>(R5-W3: backup read twice / exit 6)"]
    P1 --> P2["Apply pass: settleFile(op)<br/>(R5-W2: unbounded recursion)"]
    P2 --> K{step}
    K -- keep --> CA["copyAside -> at-recovery/<br/>then copy/move backup -> before-publish/"]
    K -- finish --> RM[remove backup if !retain]
    K -- set-aside --> MA["moveAside -> at-recovery/<br/>(R3-W1: never renameSync back when linked)"]
    K -- restore/remove --> RR["recheck -> remove -> rm progress -> rename backup"]
```

---

## 3. Findings

### Critical Issues
None.

### Warnings

#### R5-W1 (High/Medium): `saveChangedFiles(journal, false)` swallows transient `CAS_CONFLICT`/`PATH_UNSAFE` read races during `onlyCleanupLeft`, enabling silent data loss on a following `publish`
- **Location:** `src/distribution/publication-recovery-evidence.ts:139-152`, `src/distribution/publication-recovery.ts:1356-1360`
- **Concrete failure scenario:** Recovery finishes restoring files, writes the `recovered` marker, and is killed before removing the workspace/journal. The person edits a managed file (so it differs from `before`). Next, `evcrate publish --apply` runs (`publication.ts:865,895`), enters `onlyCleanupLeft`, and calls `saveChangedFiles(journal, false)`. If the person saves that file concurrently while `fileNode(path)` -> `publicationNode(path)` hashes it, `publicationNode` throws `ControlPlaneError('CAS_CONFLICT')` (`publication-inventory.ts:151`) or `readBoundedFile` throws `ControlPlaneError('PATH_UNSAFE')` (`hashing.ts:95,103`). `saveChangedFiles` catches `error instanceof ControlPlaneError` (`:146-148`) and returns `[]`, silently skips copying, removes the journal, and returns success with no notice to the person. `publishApply` immediately proceeds to plan and overwrite the edited managed file — **losing the person's version with zero copy in `at-recovery/`**.
- **Recommendation:** In `saveChangedFiles(journal, false)`, never swallow `CAS_CONFLICT` (rethrow so recovery fails closed and retries cleanly); only skip permanently uncopyable non-regular destinations (e.g., directory/symlink/oversized/unreadable) if cleanup must proceed, or fail closed whenever a regular file exists and cannot be snapshotted.

#### R5-W2 (Medium): Unbounded recursion in `settleFile` violates bounded-work and no-unbounded-retry rules
- **Location:** `src/distribution/publication-recovery.ts:1253-1285` (recursive calls at `:1276`, `:1282`)
- **Concrete failure scenario:** A background editor/watcher or adversary repeatedly modifies or recreates a destination file between `planFile` and `isUnchanged(current)` (`:1276`) or between `removePath` and `isUnchanged({ present: false })` (`:1282`). `settleFile` recurses indefinitely until V8 throws `RangeError: Maximum call stack size exceeded`, crashing with `INTERNAL_ERROR` (exit 6) instead of failing closed with `RECOVERY_FAILED` (exit 5). Violates `docs/code-standards.md:27` (Bounded work) and `:160` (no generic/unbounded retry loop).
- **Recommendation:** Add a bounded retry parameter (e.g., `remaining = 3`; throw `fail()` when `remaining <= 0`).

#### R5-W3 (Medium): Unwrapped `publicationNode`/`operationSnapshot` calls exit 6 (`INTERNAL_ERROR`) instead of 5 (`RECOVERY_FAILED`) on unreadable/oversized backups or destinations at `announced`
- **Location:** `src/distribution/publication-recovery-evidence.ts:66`, `:161`, `:170`
- **Concrete failure scenario:**
  1. Publish is killed at `announced` (`journal.status === 'promoting'`, zero promoted ops, promoting marker). The person writes a >16 MiB file or `chmod 000` file at a destination. `undoneBeforeFirstFile` skips `saveChangedFiles` (`:165`) and calls `operationSnapshot` (`:170`) -> `publicationSnapshot` -> `readBoundedFile`, which throws uncaught `RangeError('File is oversized')` or `EACCES` -> **`INTERNAL_ERROR` (exit 6)** instead of **`RECOVERY_FAILED` (exit 5)**. (The test `what recovery can neither compare nor copy is refused` covers `staged`, `upgraded`, `deleted`, `committed`, not `announced`.) Furthermore, if a directory is placed at a file destination at `announced`, `operationSnapshot` hashes the entire directory tree via `completeTreeHash` (up to 100k files / 256 MiB) before `planFile` rejects it.
  2. In `planFile` (`:66`) and `undoneBeforeFirstFile` (`:161`), `publicationNode(containedPath(workspace, backup)).present` runs outside `fileNode`. An unreadable (`EACCES`) or oversized (>16 MiB) backup throws raw `EACCES`/`RangeError` (exit 6 instead of exit 5), and `planFile` reads and hashes every backup twice (`:66` and `:71`), repeated across pre-check + `settleFile` (4× full read+SHA-256 per backup).
- **Recommendation:** Use `operation.kind === 'file' ? fileNode(path) : operationSnapshot(operation, path)` at `:170`; replace `:66` with a single `const backupNode = operation.backup === null ? null : fileNode(containedPath(workspace, operation.backup));` and check `isPresent` / `fileNode` at `:161`.

#### R5-W4 (Medium): `publication-kill-person.test.mjs` duration exceeds the ~3-minute guideline by >2×
- **Location:** `tests/distribution/publication-kill-person.test.mjs:1-624` (especially sweeps at `:466-529`)
- **Concrete failure scenario:** Tester observed 404 s alone and 745–746 s under load (against ~3 min guideline), contributing to `npm run test:publication` taking 2122 s (35 min 22 s) under load (vs ~8 min baseline noted in `plan.md:27`). Four full-step kill sweeps (`~273` subtests) each run `publish v1` + killed `publish v2` + killed `recover` + `recover` (~2,000+ child CLI spawns at `CHILD_LIMIT = 4`).
- **Recommendation:** Deduplicate symmetric scope sweeps or seed cases from a cached `v1` baseline where paths permit (since v1 markers do not bind file inodes), keeping full kill-step coverage while bringing runtime near ~3 minutes.

### Suggestions

#### R5-S1 (Low): Eager 100-slot `versions()` multiplies `containedPath` / `lstatSync` syscalls ~100×
- **Location:** `src/distribution/publication-set-aside.ts:79-93`, `:105-107`
- **Concrete scenario:** Base `findVersion` looped lazily from `0` and returned immediately at slot `0`. Head's `versions()` eagerly calls `containedPath` (two ancestor walks + leaf `lstatSync`) for all 100 candidate names (`.0`..`.99`) on every `copyAside`/`moveAside`/`isSaved` call (~1,000+ `lstatSync` calls per file even when slot `0` matches or is free). Converting `versions` to a generator (`function* versions`) restores O(1) fast-path syscalls with identical fail-closed checks on visited slots.

#### R5-S2 (Low): Double `lstatSync` in `isFolder` has a minor TOCTOU `ENOENT` window
- **Location:** `src/distribution/publication-recovery-evidence.ts:48`
- **Concrete scenario:** `isPresent(path) && lstatSync(path).isDirectory()` throws raw `ENOENT` (exit 6) if `stage/` or `progress/` disappears between the two `lstatSync` calls. Use `lstatSync(path, { throwIfNoEntry: false })?.isDirectory() === true` (matching `publication-leftovers.ts:29`).

#### R5-S3 (Low): Targeted edge-case test gaps
- **Location:** `tests/distribution/publication-kill-person.test.mjs:375-400`, `:414-441`
- **Concrete scenario:** Code fails closed on special files (`paths.ts:56`, `publication-inventory.ts:138`) and on `staged v2/v3` without workspace + folder (`publication-recovery-evidence.ts:143,166`), but tests do not cover: (1) a POSIX FIFO (`mkfifo`) at a destination, (2) `staged v2/v3` + no workspace + folder, and (3) `announced` + oversized file (which directly catches R5-W3).

#### R5-S4 (Low): Zero line-budget headroom in new helper modules & monolithic `publication-recovery.ts`
- **Location:** `src/distribution/publication-recovery-evidence.ts` (200/200 lines), `src/distribution/publication-set-aside.ts` (200/200 lines), `src/distribution/publication-recovery.ts` (1464 lines, +53 from base 1411)
- **Concrete scenario:** Both helper modules sit at exactly the 200-line source limit with dense packing, leaving no headroom for R5-W1/R5-W3 fixes without splitting; `settleFile` (33 lines) grew the pre-existing `publication-recovery.ts` monolith. Extracting `settleFile` into its own module (or splitting `publication-recovery-evidence.ts`) restores maintainability headroom.

---

## 4. Verification of Prior Review Fixes (R3-W1, R4-W1, R4-S1, R4-S2)

| ID | Fix status | Evidence & base-code failure proof |
|---|---|---|
| **R3-W1** | **Fixed** | `src/distribution/publication-set-aside.ts:113-141`: `keepOnly(..., linked)` only renames back when `!linked && !exists(source)`; when `linked === true`, an edited/deleted/moved source never moves `target` back to `source`. **Base check:** Base `publication-set-aside.ts:103-112` called `takeBack` -> `renameSync(target, source)` whenever `!exists(source)` regardless of `linked`. 3 of 4 subtests in `publication-kill-person.test.mjs:600-624` (`edited and deleted`, `edited and moved`, `lstat race`) **definitively fail on base**. |
| **R4-W1** | **Fixed** | `src/distribution/publication-leftovers.ts:19-28,63-70`: `attempt` filters strictly on `EXPECTED_FAILURES` (`ENOENT`, `ENOTDIR`, `ENOTEMPTY`, `EEXIST`, `EACCES`, `EPERM`, `EBUSY`, `EROFS`, `PATH_UNSAFE`); `namedWorkspaces` and `.filter` moved outside `attempt`. **Base check:** Base `publication-leftovers.ts:49-59` caught everything (`catch { return otherwise; }`). All 6 unexpected-error subtests (`EIO`, `ENOSPC`, `TypeError` × `rmdirSync`/`readdirSync`) in `publication-kill-home.test.mjs:289-311` **definitively fail on base** (base exits 0 vs asserted 6). |
| **R4-S1** | **Fixed** | `tests/distribution/publication-kill-home.test.mjs:261-274` verifies `.legacy-cleanup.json` in project `stateRoot` (distinct from project workspace dir) prevents removing empty project workspaces until removed. Regression guard for existing `clearLeftovers` (`publication-recovery.ts:911-918`). |
| **R4-S2** | **Fixed** | `src/distribution/publication-recovery.ts:1132-1139`: `keptRelease` wraps `lstatSync` in `try/catch` returning `fail()` (`RECOVERY_FAILED`, exit 5). **Base check:** Base `publication-recovery.ts:1132-1137` had no `try/catch`, so `EACCES` escaped as `INTERNAL_ERROR` (exit 6). Test at `publication-kill-home.test.mjs:313-329` **definitively fails on base**. |

---

## 5. Judgment of Every Reported Point in Context Pack

| # | Reported point | Judgment | Reason & evidence |
|---|---|---|---|
| 1 | Folder at destination now refused in undo before first file, incl. staged v2/v3 without workspace (finished at base); no test for no-workspace case | **Behavior matches plan; test gap = Suggestion (R5-S3)** | `plan.md` Scope & `phase-05-person-changed-files.md` ("Still refused: a folder, link, special or oversized file at the path") explicitly require refusing folders at file paths. At base, `publication-recovery.ts:1332-1334` bypassed destination checks for staged v2/v3 without workspace; now `undoneBeforeFirstFile` (`publication-recovery-evidence.ts:165-166`) calls `saveChangedFiles(journal, true)` -> `fileNode`, refusing with exit 5 and leaving folder + journal untouched. For the person: protects their folder (and the next publish would conflict on it anyway), though clearing a stuck staged v2/v3 journal without republishing now requires moving the folder aside first. |
| 2 | Equal old file in `before-publish/` counts as proof when no record and `progress/` is gone | **Dismissed** | Cannot accept a really lost old version. `isSaved` (`publication-set-aside.ts:105-107`) verifies via `readBoundedFile` + SHA-256 (`before.hash` bound by `operations_digest`) that a real, contained regular file with the exact old bytes already exists in `<recovered>/before-publish/<dest>[.N]`. If true, the old version is intact on disk. Also aligns with "no proof (below)" in the plan table. |
| 3 | File edited after recovered marker written that cannot be copied does not block clean-up | **Warning (R5-W1)** | **Can lose a version of the person's file silently.** `saveChangedFiles(journal, false)` (`publication-recovery-evidence.ts:146-148`) swallows ALL `ControlPlaneError`s without telling the person (output format is frozen). While folders/links/>16MiB/unreadable files also fail a subsequent publish, a concurrent edit triggering `CAS_CONFLICT` (`publication-inventory.ts:151`) or `PATH_UNSAFE` (`hashing.ts:95`) during `evcrate publish --apply`'s pre-publish recovery skips the copy, deletes the journal, and lets `publishApply` immediately overwrite the person's edited file with no copy and no warning. |
| 4 | Table D's next-publish conflict holds only for guarded paths (`evc-cmd-*`), not ordinary skill paths | **Dismissed** | **Base behaves identically.** Neither `publication-plan.ts`, `legacy-leftovers.ts`, `publication.ts`, nor `.evcrate/targets/*` changed in this diff. Only `antigravity`, `copilot`, `vscode` set `reject_unmanaged_collisions: true` (`.evcrate/targets/{antigravity,copilot,vscode}/manifest.json`); for `claude`, `publication-plan.ts:386-387` rejects unmanaged collisions only when `isMigratedDestination` (`legacy-leftovers.ts:294-319`) is true (`evc-cmd-*`, `agents/evc-*`, `AGENTS.md`, `hooks.json`). Ordinary skill paths are replaced with exit 0 at base too (`plan.md` marks normal publish overwrite behavior out of scope). |
| 5 | `publication-recovery.ts` 1411 -> 1464 lines; helper files at exactly 200 | **Suggestion (R5-S4)** | Helpers meet the <=200-line limit (`wc -l`: 200, 200, 71), though tightly packed with zero headroom; `publication-recovery.ts` was pre-existing monolith (+53 lines from `settleFile`). |
| 6 | Unbounded recursion in `settleFile` | **Warning (R5-W2)** | Confirmed at `publication-recovery.ts:1276,1282`. Violates bounded-work / no-unbounded-retry rules (`docs/code-standards.md:27,160`) and risks stack overflow (exit 6) under persistent concurrent edits. |
| 7 | Tester could not run R3-W1, R4-W1, R4-S2 tests against base | **Dismissed** | Static inspection of base SHA `c6ca1659` proves all three test suites (`publication-kill-person.test.mjs:600-624`, `publication-kill-home.test.mjs:289-329`) definitively fail against base (see Section 4). |
| 8 | No test for special files, 0700 mode of recovered folder, or copy file modes | **Partial dismissal + Suggestion (R5-S3)** | **0700 mode and copy file mode ARE already tested:** `tests/distribution/publication-kill-stuck.test.mjs:114` asserts `mode & 0o777 === 0o700` on recovered folder, and `:343` asserts `mode & 0o777 === 0o751` on `copyAside`/`moveAside` outputs (109/109 passing). Only special-file (FIFO/socket) test is missing; code rejects them fail-closed (`paths.ts:56`, `publication-inventory.ts:138`). |
| 9 | No separate test for a v4 journal | **Dismissed** | Current `publish` writes `schema_version: 4` (`src/distribution/publication.ts:154`). Virtually all ~460+ non-legacy subtests in `publication-kill-person.test.mjs` run directly against real v4 journals; only v2/v3 required `toOlderState`. |
| 10 | `publication-kill-person.test.mjs` 404 s alone / 745 s under load; `test:publication` 35 min | **Warning (R5-W4)** | Confirmed >2× over the ~3-minute guideline; significant iteration/CI overhead from ~2,000+ child CLI spawns in full step sweeps. |

---

## 6. Positive Observations

- Clean two-pass design (`publication-recovery.ts:1382-1388`): running `planFile` across all operations before mutating anything guarantees fail-closed atomicity on refusals (lost old version, changed backup, directory/symlink/oversized file).
- Strict save-before-move ordering in `settleFile` (`:1259-1265`): `copyAside` completes before `moveAside`/`copyAside` touches backups, and retained home releases copy rather than move backups.
- Thorough kill-sweep and legacy-journal coverage (484 subtests across both scopes, 0 flakes across 3 runs, `CHILD_LIMIT = 4` honored).
- Clean, surgical fixes for R3-W1, R4-W1, R4-S1, and R4-S2 with zero scope creep.

---

## 7. Verification & Metrics

- `npm run build` (run directly on HEAD `b6b15430`): **exit 0** (TypeScript compile & declaration emit clean).
- `git status --porcelain` (before writing reports): only untracked `plans/reports/tester-261223-publish-recovery-phase-05.md`.
- Independent `evc-tester` evidence (`plans/reports/tester-261223-publish-recovery-phase-05.md` on `b6b15430`):
  - `npm run test:publication`: 1090 pass / 0 fail / 0 skip (exit 0, 2122 s under load)
  - `npm run test:primitives`: 42 pass / 0 fail / 0 skip (exit 0)
  - `publication-kill-person.test.mjs`: 484/0/0 × 3 runs (404 s alone; 745–746 s under load)
  - `publication-kill-home.test.mjs` (93/0/0), `publication-kill-stuck.test.mjs` (109/0/0), `publication-apply.test.mjs` (19/0/0), `publication-recovery.test.mjs` (33/0/0)
- Linting: `npm run lint` is echo-only per `docs/code-standards.md:11`; `tsc` enforces strict types.
- **Merge Risk Card Summary:** **Merge risk: medium** — Alignment: good ✅ | Impact: medium 👀 | Verification: decent 👀 | Rollback cost: low ✅ | Error detection: decent 👀 (full card and evidence table in `plans/reports/merge-risk-261223-publish-recovery-phase-05.md`).

---

## 8. Unresolved Questions

1. Should R5-W1 (`saveChangedFiles(journal, false)` swallowing `CAS_CONFLICT`), R5-W2 (`settleFile` unbounded recursion), and R5-W3 (exit-6 unwrapped `publicationNode`/`operationSnapshot`) be fixed before moving to Phase 6, or tracked as follow-up fixes alongside Phase 6?
2. Does the owner want to keep full dual-scope kill sweeps in `publication-kill-person.test.mjs` (accepting ~404 s solo / ~745 s loaded runtime) or optimize fixture setup/sweep scope to meet the ~3-minute guideline (R5-W4)?
