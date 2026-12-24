# Code Review (Round 2): Publish Recovery Phase 05 (Person-Changed Files & Fix Round)

- **Branch / Head SHA:** `feat/publish-recovery` @ `029fe6d5f7428d6a633cacf22dc8cab449c02187`
- **Base SHA:** `c6ca1659784a84bbca2632b94d9864ffc37f31e4`
- **Previous Review SHA:** `b6b154305b1a28f06f9f8f5aa9091e4830914f6e`
- **Plan:** `plans/261223-1745-publish-recovery/plan.md` & `phase-05-person-changed-files.md`
- **Score:** **9.2 / 10**
- **Merge Risk:** **medium** (Alignment: good ✅ | Impact: medium 👀 | Verification: decent 👀 | Rollback cost: low ✅ | Error detection: good ✅) — full brief in `plans/reports/merge-risk-261223-publish-recovery-phase-05-2.md`

---

## 1. Scope & Reviewed Files

Full diff (`git diff --stat c6ca1659784a84bbca2632b94d9864ffc37f31e4 029fe6d5f7428d6a633cacf22dc8cab449c02187`): **11 files changed, 1271 insertions(+), 167 deletions(-)**.
Fix round alone (`git diff --stat b6b154305b1a28f06f9f8f5aa9091e4830914f6e 029fe6d5f7428d6a633cacf22dc8cab449c02187`): **6 files changed, 530 insertions(+), 259 deletions(-)**.

| File | LOC (head) | Full delta | Fix-round delta | Role in review |
|---|---:|---:|---:|---|
| `src/distribution/publication-file-plan.ts` | 143 | +143 | +143 | Owner-allowed new module: `MAX_FILE_ATTEMPTS`, `readable`, `fileNode`, `currentNode`, `isPresent`, `isFolder`, `planFile`, `isCopyable`, `isChangedFile`, `saveChangedFiles`, `saveFilesBeforeCleanup` |
| `src/distribution/publication-recovery-evidence.ts` | 107 | +80/-? (net -40 vs base) | -93 | Trimmed to journal/marker evidence (`onlyCleanupLeft`, `isPreviousMarker`, `isPromotingMarker`, `undoneBeforeFirstFile`, `clearPromotingMarker`); uses `isPresent` + `currentNode` |
| `src/distribution/publication-recovery.ts` | 1472 | +77/-? (+61 net) | +8 | Bounded `settleFile(..., attempts = MAX_FILE_ATTEMPTS)`, calls `saveFilesBeforeCleanup(journal)`, R4-S2 `keptRelease` catch |
| `src/distribution/publication-set-aside.ts` | 200 | +46/-? (+6 net) | 0 net (+10/-10) | Lazy generator `function* versions`, `isSaved` `for...of`, R3-W1 `keepOnly(..., linked)` |
| `src/distribution/publication-leftovers.ts` | 71 | +25/-? (+11 net) | 0 | R4-W1 `EXPECTED_FAILURES` filter in `attempt` |
| `tests/distribution/publication-kill-helpers.mjs` | 436 | +71/-? | +68 | `recordCase`, `restoreCase`, `createCasePool` (hard-link reuse pool) |
| `tests/distribution/publication-kill-person.test.mjs` | 770 | +770 | +146 (+426/-259) | 553 subtests (+69 vs `b6b15430`): pooled cases + R5-W1/W2/W3/S2/S3 tests + R3-W1 race test |
| `tests/distribution/publication-kill-home.test.mjs` | 329 | +70 | 0 | R4-S1, R4-W1, R4-S2 tests only |
| `tests/distribution/publication-apply.test.mjs` | 530 | +99/-? | 0 | Authorized updates to base tests `:292`, `:341`, `:464` |
| `tests/distribution/publication-kill-stuck.test.mjs` | 596 | +35/-? | 0 | Authorized split of 5/9 samples from base test `:161`; mode checks at `:114`, `:343` |
| `tests/distribution/publication-recovery.test.mjs` | 1120 | +22/-? | 0 | Authorized extraction of 9th case from base test `:1036` |

Supporting files inspected: `README.md`, `docs/code-standards.md`, `plans/261223-1745-publish-recovery/{plan.md,phase-05-person-changed-files.md,phase-03-stuck-installs-and-restart.md,reference-kill-points.md}`, `plans/reports/tester-261223-publish-recovery-phase-05-2.md`, prior review & merge-risk reports at `b6b15430`, `src/distribution/{publication.ts,publication-plan.ts,publication-inventory.ts}`, `src/filesystem/{hashing.ts,paths.ts}`, `src/errors/control-plane-error.ts`, `tests/distribution/publication-kill-preload.cjs`.

**Frozen-interface, modularity & scope compliance:** Verified clean. No changes to journal/marker/progress schemas, CLI flags/output/exit codes, `src/index.ts`, `src/distribution/index.ts`, `src/distribution/publication.ts`, or `src/filesystem/locking.ts`. Source line limits: `publication-file-plan.ts` (143), `publication-recovery-evidence.ts` (107), `publication-set-aside.ts` (200), `publication-leftovers.ts` (71) all `<= 200`; `publication-recovery.ts` (1472, 1411 at base) remains on record per settled owner decision R5-S4. Clean acyclic import DAG (type-only imports back to `publication-recovery.ts`).

---

## 2. Visual Summary (Show-Me)

```mermaid
flowchart TD
    R[recoverPublicationUnlocked] --> C{onlyCleanupLeft?}
    C -- yes --> SFC["saveFilesBeforeCleanup<br/>(publication-file-plan.ts:140)"]
    SFC --> ICF{"isChangedFile(3 attempts)"}
    ICF -- "readable regular file changed mid-read" --> RT["retry up to 3x -> exit 5 RECOVERY_FAILED"]
    ICF -- "folder/link/FIFO/>16MiB/EACCES" --> SK["isCopyable=false -> skip<br/>(later publish refuses)"]
    ICF -- "changed regular file" --> CA1["copyAside -> at-recovery/"] --> FR[finishRollback]
    C -- no --> U{undoneBeforeFirstFile?}
    U -- "staged or prev+known" --> SCF["saveChangedFiles -> currentNode/fileNode<br/>(exit 5 on unreadable/>16MiB)"] --> FR
    U -- "no proof" --> CN["currentNode every op<br/>(fileNode -> exit 5, no dir tree hash)"] --> FR
    U -- no --> P1["Pre-check pass: planFile(op)<br/>(isPresent + single fileNode(backup), exit 5)"]
    P1 --> P2["Apply pass: settleFile(op, attempts=3)<br/>(bounded recursion -> exit 5)"]
    P2 --> SA["copyAside / moveAside / isSaved<br/>(lazy generator versions(), R3-W1 safe)"]
```

---

## 3. First-Review Findings Verification (R5-W1..W4, R5-S1..S3)

| ID | Status | Evidence & assessment |
|---|---|---|
| **R5-W1** | **Fixed** | `src/distribution/publication-file-plan.ts:100-143`, `src/distribution/publication-recovery.ts:1367`. `saveFilesBeforeCleanup` calls `isChangedFile(journal, operation, MAX_FILE_ATTEMPTS)`. On read error, `isCopyable` checks `assertNoSymlinkAncestors`, `lstatSync` regular-file + `<= MAX_PUBLICATION_FILE_BYTES`, and `accessSync(R_OK)` (treating transient `ENOENT` as retryable). Copyable files changing mid-read retry up to 3× then throw `RECOVERY_FAILED` (exit 5), keeping the journal for retry; `saveFiles` runs `copyAside` unswallowed. Tested at `publication-kill-person.test.mjs:666-695` (both scopes, asserting `[5, 'RECOVERY_FAILED']`, journal kept, retry succeeds, and uncopyable items refused by subsequent publish). |
| **R5-W2** | **Fixed** | `src/distribution/publication-file-plan.ts:12`, `src/distribution/publication-recovery.ts:1258-1293`. `settleFile` takes `attempts = MAX_FILE_ATTEMPTS` (3), throws `RECOVERY_FAILED` (exit 5) at `attempts === 0`, and decrements `attempts - 1` at both recursive calls (`:1284`, `:1290`). Tested at `publication-kill-person.test.mjs:697-727` for both recursive sites (`changed and changed back`, `made and deleted`), asserting `[5, 'RECOVERY_FAILED']` and confirming subsequent recovery finishes. |
| **R5-W3** | **Fixed** | `src/distribution/publication-file-plan.ts:27-51,67,73`, `src/distribution/publication-recovery-evidence.ts:66,75`. `readable(...)` converts non-`ControlPlaneError` (`RangeError` oversized, `EACCES` unreadable) to `ControlPlaneError('RECOVERY_FAILED')` (exit 5). `currentNode` uses `fileNode` for `kind === 'file'` (avoiding `completeTreeHash` on dirs at `announced`), `planFile` uses `isPresent(backup)` + single `fileNode(backup)` (halving backup reads), and `undoneBeforeFirstFile` uses `isPresent`. Tested at `publication-kill-person.test.mjs:413,632-642` (minor test-pin suggestion R5-2-S1 below). |
| **R5-W4** | **Fixed** | `tests/distribution/publication-kill-helpers.mjs:307-367`, `tests/distribution/publication-kill-person.test.mjs:81-84`. Hard-link case pool (`createCasePool`) cut `kill-person` runtime from 404 s solo / 745 s loaded (`b6b15430`, 484 tests) to 137.0 s & 241.6 s solo / 278 s loaded (`029fe6d5`, 553 tests, +69 new tests), and `npm run test:publication` from 35 min 22 s to 19 min 5 s, while preserving all 273 kill steps, all checks across both scopes, and `CHILD_LIMIT = 4` (peak 4 children). |
| **R5-S1** | **Fixed** | `src/distribution/publication-set-aside.ts:75-79,103-106`. Converted `versions()` to `function* versions` generator and `isSaved` to `for...of`, restoring O(1) fast-path `containedPath`/`lstatSync` calls when slot `0` matches or is free. |
| **R5-S2** | **Fixed** | `src/distribution/publication-file-plan.ts:49-51`. `isFolder` uses single `readable(() => lstatSync(path, { throwIfNoEntry: false }))?.isDirectory() === true`, eliminating double-`lstatSync` `ENOENT` TOCTOU. Directly tested at `publication-kill-person.test.mjs:644-656` (both scopes). |
| **R5-S3** | **Fixed** | `tests/distribution/publication-kill-person.test.mjs:395,413-419`. Added `mkfifo` (`a special file`), `announced` (covering `announced` + oversized/unreadable/FIFO/folder/link), and `staged` `journal v2/v3, no workspace` across all 5 kinds in both scopes (+38 subtests). |

**Earlier review fixes (re-confirmed unchanged & fixed on `029fe6d5`):**
- **R3-W1:** **Fixed** (`src/distribution/publication-set-aside.ts:110-141`, `tests/distribution/publication-kill-person.test.mjs:752-770`; 3/4 subtests definitively fail on base `c6ca1659`).
- **R4-W1:** **Fixed** (`src/distribution/publication-leftovers.ts:19-28,63-70`, `tests/distribution/publication-kill-home.test.mjs:289-311`; all 6 unexpected-error subtests definitively fail on base `c6ca1659`).
- **R4-S1:** **Fixed** (`tests/distribution/publication-kill-home.test.mjs:261-274`; guards `clearLeftovers` at `publication-recovery.ts:911-918`).
- **R4-S2:** **Fixed** (`src/distribution/publication-recovery.ts:1132-1139`, `tests/distribution/publication-kill-home.test.mjs:313-329`; definitively fails on base `c6ca1659`).

---

## 4. New Findings (Round 2)

### Critical Issues
None.

### Warnings
None.

### Suggestions (Low)

#### R5-2-S1 (Low): Pin `[5, 'RECOVERY_FAILED']` explicitly in the R5-W3 unreadable/oversized test
- **Location:** `tests/distribution/publication-kill-person.test.mjs:140-147`, `:632-642`
- **Concrete failure scenario:** `what recovery cannot read is a failed recovery, not an internal error` delegates to `assertRefused`, which accepts either `RECOVERY_FAILED` (exit 5) or `PATH_UNSAFE` (exit 3) and checks only `result.code !== 0`. A future change that mapped unreadable or oversized backups/files to `PATH_UNSAFE` (exit 3) would silently pass `:632-642`, unlike R5-W1 (`:665`), R5-W2 (`:717`), and R4-S2 (`publication-kill-home.test.mjs:323-324`) which assert `[5, 'RECOVERY_FAILED']`.
- **Recommendation:** Pass an expected code/exit option to `assertRefused` (or assert `[5, 'RECOVERY_FAILED']` directly in `:632-642`).

#### R5-2-S2 (Low): Narrow `isCopyable`'s catch to expected uncopyable errors instead of skipping `EIO`/`EMFILE`
- **Location:** `src/distribution/publication-file-plan.ts:100-108`
- **Concrete failure scenario:** During `onlyCleanupLeft`, if a transient I/O error (`EIO`) or descriptor exhaustion (`EMFILE`) occurs inside `isCopyable`'s `lstatSync(path)` or `accessSync(path, R_OK)`, `:107` (`return (error as NodeJS.ErrnoException).code === 'ENOENT'`) returns `false`, silently skipping an edited regular file instead of retrying and failing closed with exit 5 (whereas `EIO` on `openSync`/`readSync` retries 3× and fails closed).
- **Recommendation:** Return `false` only for known uncopyable codes (`EACCES`, `EPERM`, `ENOTDIR`, `ELOOP`, `PATH_UNSAFE`) and `true` (so `isChangedFile` retries/fails closed) for `ENOENT` or unexpected I/O errors.

#### R5-2-S3 (Low): `assertKilled` does not verify that the last logged step matches `killAt` (pre-existing from Phase 2)
- **Location:** `tests/distribution/publication-kill-helpers.mjs:162-164`
- **Concrete failure scenario:** `assertKilled` checks only `result.signal === 'SIGKILL'`. If an external/OOM `SIGKILL` terminated the child before reaching `killAt`, the test would treat it as killed at `killAt` (though `beforeStep` in `publication-kill-preload.cjs:26-31` synchronously logs each step immediately before `process.kill`, so normal runs always match).
- **Recommendation:** Optional follow-up: accept `killAt` in `assertKilled` and assert `result.steps.at(-1)?.step === killAt`.

---

## 5. Judgment of Every Reported Point in Context Pack

| # | Reported point | Judgment | Evidence & reasoning |
|---|---|---|---|
| 1 | Implementer: file changing mid-read retries 3× then exits 5; folder/link/special/oversized/unreadable still passed over in `onlyCleanupLeft`, and no publish replaces it afterwards | **Holds; R5-W1 fixed** (minor edge = Suggestion **R5-2-S2**) | Verified across all `publish` planning paths (`src/distribution/publication-plan.ts:285-322,354-360,395-408,425-443,490-496` + `publication.ts:557`): folders set `action: 'conflict'` (exit 5), symlinks/FIFOs throw `PATH_UNSAFE` (`paths.ts:55-56`, exit 3), >16 MiB and `EACCES` throw `RangeError`/`EACCES` (`hashing.ts:89-90`, exit 6) — all before any mutation. Regular files changing mid-read retry 3× then throw `RECOVERY_FAILED` (exit 5), leaving the journal intact. No person file version is lost to read races. (If the person later `chmod 644`s or shrinks an item created *after* the `recovered` marker was written and then publishes, normal publish overwrites it like any post-recovery edit — out of scope per `plan.md`; any pre-marker edit was already copied before the marker was written.) |
| 2 | Implementer: hard-link case pool + rewritten `workspace_inode` in `restoreCase` — can it hide defects, leak across tests, or drop any `b6b15430` step/check? | **Dismissed (safe & complete)** | (a) **No hidden defects:** `src/` never reads `stat.nlink` (grep verified); `publicationNode` checks `dev`/`ino`/`size`/`hash` (`publication-inventory.ts:57-67`); `nlink === 1` stays tested on fresh cases in `publication-kill-stuck.test.mjs:344`; workspace-inode replacement refusal stays tested on fresh cases in `publication-apply.test.mjs:312-337` and `publication-kill-recovery.test.mjs`. (b) **No cross-test leak:** `createCasePool` (`publication-kill-helpers.mjs:355-366`) pops exclusively before `task`, drops failed cases without returning them, `clear` removes all unrecorded paths, `restoreCase:341` restores in-place mutated file bytes (including `truncateSync`/journal writes) from `content`, and `:344-348` re-syncs `workspace_inode` consistently across repeated refused/succeeded runs; `*-kept-*` lives under `cases/` and is cleaned in `test.after`. (c) **All `b6b15430` steps/checks kept:** full diff `b6b15430..029fe6d5` of `publication-kill-person.test.mjs` confirms all 18 tests, all 273 kill steps (`52+52+52+57+13+17+13+17`), and every assertion remain intact, plus 69 new tests/subtests (484 → 553). |
| 3 | Tester: `restoreCase` does not verify the full tree afterwards | **Dismissed** | `clear` (`publication-kill-helpers.mjs:326-332`) deletes every unrecorded entry, `folders`/`files` deterministically recreate every recorded dir/hard-link/mode and byte-check `content`, and `:346-347` asserts workspace/parent inodes. An extra full-tree hash on every borrow would burn I/O against R5-W4 without catching realistic bugs. |
| 4 | Tester: `assertKilled` checks `SIGKILL` but not last logged step | **Suggestion (R5-2-S3)** | Pre-existing from Phase 2 (`publication-kill-helpers.mjs:162-164`, untouched in Phase 5). In `publication-kill-preload.cjs:26-31`, `SIGKILL` is sent only at `step === killAt` right after synchronous log write, so only an external/OOM `SIGKILL` could mismatch. |
| 5 | Tester: `assertRefused` accepts `RECOVERY_FAILED\|PATH_UNSAFE` and checks `code !== 0`; is exit 5 proven for R5-W3? | **Suggestion (R5-2-S1)** | Direct exit-5 assertion is **not** in `:632-642` (or `:413`), which would also pass on `PATH_UNSAFE` (exit 3) — though it *does* reject `INTERNAL_ERROR` (exit 6). Exit 5 is proven by code inspection (`publication-file-plan.ts:27-35,67,73` -> `ControlPlaneError('RECOVERY_FAILED')`) + `src/errors/control-plane-error.ts:35,125` (exit 5 mapping verified by R5-W1 `:665`, R5-W2 `:717`, R4-S2 `kill-home:323-324`). |
| 6 | Tester: `kill-person` omits mode checks on saved copies & recovered folder; do `kill-stuck` checks still cover changed code? | **Dismissed** | **Yes.** `openFolder` (`0o700`, `publication-set-aside.ts:44`) and `copyAside`/`writePartial` (`fchmodSync`, `:175,185`) are unchanged in Phase 5 and are the exact functions called by `publication-file-plan.ts` and `publication-recovery.ts`. `tests/distribution/publication-kill-stuck.test.mjs:114` (`0o700` folder in project & home) and `:343` (`0o751` copy/move mode across all kill steps) still pass 109/109 on `029fe6d5`. |
| 7 | Tester: could not run new R5-W1, W2, W3, S2 tests against `b6b15430`; would they fail there? | **Confirmed — all 4 definitively fail on `b6b15430`** | Static verification against `git show b6b15430:...`: **R5-W1** (`:666-680`): `b6b15430:publication-recovery-evidence.ts:146-148` caught `PATH_UNSAFE` from `readBoundedFile` and exited `0` (deleting journal, `savedFiles = {}`) vs asserted `[5, 'RECOVERY_FAILED']`. **R5-W2** (`:697-727`): `b6b15430:publication-recovery.ts:1276,1282` recursed unboundedly -> V8 `RangeError` -> `[6, 'INTERNAL_ERROR']` vs asserted `[5, 'RECOVERY_FAILED']`. **R5-W3** (`:632-642`, `:413`): `b6b15430:publication-recovery-evidence.ts:66,170` called unwrapped `publicationNode`/`operationSnapshot` -> raw `RangeError`/`EACCES` -> `INTERNAL_ERROR` (exit 6), rejected by `assertRefused`. **R5-S2** (`:644-656`): `b6b15430:publication-recovery-evidence.ts:48` ran double `lstatSync` -> raw `ENOENT` -> exit 6 vs asserted exit 0. |
| 8 | Tester: `kill-person` 137 s & 242 s solo, 278 s loaded (404 s / 745 s before); `test:publication` 19 min (35 before) | **Dismissed — R5-W4 fixed** | Meets owner's R5-W4 goal: ~2.1–2.9× speedup (solo run 1 at 137 s is well under 3 min; average solo ~189 s is right at ~3 min despite +69 new tests), all 273 kill steps & dual-scope checks retained, peak 4 children. |

---

## 6. Positive Observations

- Splitting `publication-file-plan.ts` (143 lines) out of `publication-recovery-evidence.ts` (now 107 lines) makes both modules clean, focused, readable, and well within the 200-line ceiling.
- `readable(...)` + `fileNode` + `currentNode` + `isPresent` + `isFolder` unify error conversion cleanly (DRY, KISS) and eliminated redundant backup reads in `planFile`.
- `isChangedFile` + `isCopyable` cleanly distinguishes transient read races (retried up to 3×, then fail closed exit 5) from permanently uncopyable items (safely skipped because subsequent `publish` refuses them).
- `createCasePool` is well-engineered: hard links preserve exact file inodes required by journals, `content` buffers heal in-place mutations, and workspace inode re-sync keeps all 273 kill steps fast and deterministic (0 flakes across 4 runs).

---

## 7. Verification & Metrics

- Direct build on HEAD `029fe6d5`: `npm run build` → **exit 0**.
- `git diff --stat c6ca1659784a84bbca2632b94d9864ffc37f31e4 029fe6d5f7428d6a633cacf22dc8cab449c02187`: 11 files changed, 1271 insertions(+), 167 deletions(-).
- `git status --porcelain` (before writing reports): only `?? plans/reports/tester-261223-publish-recovery-phase-05-2.md`.
- Independent `evc-tester` (`plans/reports/tester-261223-publish-recovery-phase-05-2.md` on `029fe6d5`):
  - `npm run test:publication`: 1159 pass / 0 fail / 0 skip (exit 0, 1145 s solo)
  - `npm run test:primitives`: 42/0/0 (exit 0)
  - `publication-kill-person.test.mjs`: 553/0/0 × 3 runs (137.0 s solo, 241.6 s solo, 278 s loaded; peak 4 children; 0 flakes)
  - `publication-kill-home.test.mjs` (93/0/0 ×2), `publication-kill-stuck.test.mjs` (109/0/0 ×2), `publication-apply.test.mjs` (19/0/0 ×2), `publication-recovery.test.mjs` (33/0/0 ×2); `~/.local/state/evcrate` unchanged.
- Linting: `npm run lint` is echo-only (`docs/code-standards.md:11`); strict TypeScript compilation enforces type safety.
- **Merge Risk Card Summary:** **Merge risk: medium** — Alignment: good ✅ | Impact: medium 👀 | Verification: decent 👀 | Rollback cost: low ✅ | Error detection: good ✅ (full card and evidence table in `plans/reports/merge-risk-261223-publish-recovery-phase-05-2.md`).

---

## 8. Unresolved Questions

- None. All round-1 warnings (R5-W1..W4) and suggestions (R5-S1..S3), plus earlier fixes (R3-W1, R4-W1, R4-S1, R4-S2), are verified fixed; only three minor low-severity suggestions remain (R5-2-S1..S3), none blocking Phase 6.
