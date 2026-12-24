# Merge Risk Report (Round 2): Publish Recovery Phase 05

- **Mode:** `--assess-only` (`evc-cmd-review-x-risk` Steps 1–3, 6)
- **Scope:** Working tree vs explicit base commit
- **Verified Base SHA:** `c6ca1659784a84bbca2632b94d9864ffc37f31e4`
- **Merge Base SHA:** `c6ca1659784a84bbca2632b94d9864ffc37f31e4`
- **Assessed Source (HEAD):** `029fe6d5f7428d6a633cacf22dc8cab449c02187` (`feat/publish-recovery`)
- **Alignment Context:** `plans/261223-1745-publish-recovery/plan.md` & `plans/261223-1745-publish-recovery/phase-05-person-changed-files.md`
- **Untracked files observed:** `plans/reports/tester-261223-publish-recovery-phase-05-2.md` (inspected as verification evidence; no untracked product/test files)

---

## Diff Scope & Visual

```text
git diff --no-ext-diff --no-textconv --stat c6ca1659784a84bbca2632b94d9864ffc37f31e4 --
 src/distribution/publication-file-plan.ts          | 143 ++++   (new owner-allowed module: planFile, readable, isChangedFile, saveFilesBeforeCleanup)
 src/distribution/publication-leftovers.ts          |  25 +-     (R4-W1: narrow expected-failure catch)
 src/distribution/publication-recovery-evidence.ts  |  80 +--    (onlyCleanupLeft, undoneBeforeFirstFile using isPresent/currentNode)
 src/distribution/publication-recovery.ts           |  77 ++-    (bounded settleFile, pre-check pass, saveFilesBeforeCleanup, R4-S2)
 src/distribution/publication-set-aside.ts          |  46 +-     (lazy versions() generator, isSaved, R3-W1 linked keepOnly fix)
 tests/distribution/publication-apply.test.mjs      |  99 +--    (authorized updates to base tests :292, :341, :464)
 tests/distribution/publication-kill-helpers.mjs    |  71 +-     (hard-link case pool: recordCase, restoreCase, createCasePool)
 tests/distribution/publication-kill-home.test.mjs  |  70 ++     (R4-S1, R4-W1, R4-S2 regression tests)
 tests/distribution/publication-kill-person.test.mjs| 770 +++++  (553 subtests: Table D, kill sweeps, R3-W1, R5-W1/W2/W3/S2/S3)
 tests/distribution/publication-kill-stuck.test.mjs |  35 +-     (authorized 5/9 split of base test :161)
 tests/distribution/publication-recovery.test.mjs   |  22 +-     (authorized extraction of 9th case of base test :1036)
 11 files changed, 1271 insertions(+), 167 deletions(-)
```

```mermaid
flowchart LR
    subgraph Recovery["recoverPublicationUnlocked (publication-recovery.ts)"]
        A[onlyCleanupLeft] --> B["saveFilesBeforeCleanup (file-plan.ts)<br/>3x retry on copyable race; skip uncopyable"]
        C[undoneBeforeFirstFile] --> D["saveChangedFiles / currentNode<br/>(readable -> exit 5)"]
        E["2-pass file loop"] --> F["planFile (file-plan.ts)<br/>single fileNode(backup)"] --> G["settleFile (recovery.ts)<br/>MAX_FILE_ATTEMPTS=3"]
    end
    subgraph Helpers["Set-Aside & Leftovers"]
        G --> H["copyAside / moveAside / isSaved<br/>lazy versions() (set-aside.ts)"]
        A --> I["removeEmptyWorkspaces<br/>EXPECTED_FAILURES (leftovers.ts)"]
    end
```

---

## Merge Risk Card

**Merge risk: medium**

**Alignment:** good ✅
- Implements all Phase 05 requirements (`plans/261223-1745-publish-recovery/phase-05-person-changed-files.md`), Table D rows, no-backup rules, kept-home-release backup preservation, earlier fixes (R3-W1, R4-W1, R4-S1, R4-S2), and all round-1 fix items (R5-W1..W4, R5-S1..S3).
- Frozen interfaces unchanged: `src/index.ts`, `src/distribution/index.ts`, `src/distribution/publication.ts`, and `src/filesystem/locking.ts` untouched (`git diff --stat c6ca1659..029fe6d5`); `publication-file-plan.ts` (143 LOC) is the single owner-allowed new source file; `publication-leftovers.ts` and `publication-kill-home.test.mjs` changed strictly for R4 fixes; existing test edits stay within owner-approved cases (`publication-apply.test.mjs:292,341,464`, `publication-recovery.test.mjs:1036`, `publication-kill-stuck.test.mjs:161`).

**Impact:** medium 👀
- Blast radius is contained to 5 internal recovery/cleanup modules (`src/distribution/publication-{file-plan,recovery,recovery-evidence,set-aside,leftovers}.ts`), with zero public API, CLI output, or journal/marker/lock schema changes.
- Touches sensitive filesystem-mutation and data-integrity recovery paths across HOME and project scopes (copying user files into `recovered-*`/`.evcrate-recovered-*` and restoring backups); all round-1 warnings are resolved with zero critical or warning defects found on `029fe6d5`.

**Verification:** decent 👀
- Direct build verified: `npm run build` exited `0` on `029fe6d5`. Independent tester (`plans/reports/tester-261223-publish-recovery-phase-05-2.md`) passed `npm run test:publication` (1159/0/0, exit 0, 1145 s solo), `npm run test:primitives` (42/0/0, exit 0), 3× `publication-kill-person.test.mjs` (553/0/0 each, 0 flakes, 137 s & 242 s solo / 278 s loaded, peak 4 children, all 273 kill steps), plus `kill-home` (93/0/0), `kill-stuck` (109/0/0, verifying `0o700` folder and `0o751` file modes at `:114,343`), `apply` (19/0/0), and `recovery` (33/0/0); real `~/.local/state/evcrate` unchanged.
- Minor gaps capping verdict: (1) dynamic old-behaviour failure runs against `b6b15430`/`c6ca1659` could not execute because the local hook blocks dependency folders (verified statically from `b6b15430` and `c6ca1659` source instead); (2) R5-W3 test (`tests/distribution/publication-kill-person.test.mjs:632-642`) uses `assertRefused` (`RECOVERY_FAILED|PATH_UNSAFE`, `code !== 0`) without explicitly pinning `[5, 'RECOVERY_FAILED']`.

**Rollback cost:** low ✅
- Pure two-way door: commit `029fe6d5f7428d6a633cacf22dc8cab449c02187` changes no journal, marker, progress-record, or lock-file format (`src/distribution/publication.ts` and `src/filesystem/locking.ts` untouched).
- Reverting restores base `c6ca1659784a84bbca2632b94d9864ffc37f31e4` cleanly without state migration; any `.evcrate-recovered-*` or `recovered-*` folders already created remain safe, inert copies.

**Error detection:** good ✅
- Transient read races during `onlyCleanupLeft` retry up to 3× then fail closed with `RECOVERY_FAILED` (exit 5) (`src/distribution/publication-file-plan.ts:110-118`, `publication-kill-person.test.mjs:666-680`); `settleFile` bounds retries to `MAX_FILE_ATTEMPTS = 3` and exits 5 (`src/distribution/publication-recovery.ts:1258-1293`, `publication-kill-person.test.mjs:697-727`).
- Unreadable/oversized backups, destinations, and retained releases map cleanly to `RECOVERY_FAILED` (exit 5) (`src/distribution/publication-file-plan.ts:27-51`, `publication-recovery.ts:1132-1139`), while `publication-leftovers.ts:19-28` propagates unexpected disk/programming errors (`EIO`, `ENOSPC`, `TypeError`) rather than swallowing them (minor low edge: `isCopyable` at `publication-file-plan.ts:107` returns `false` if `lstatSync`/`accessSync` itself hits `EIO`).

---

## Evidence Table

| Category | Evidence inspected | Citation |
|---|---|---|
| Scope & frozen interfaces | `git rev-parse`, `git merge-base`, `git diff --no-ext-diff --no-textconv --stat`, `git status --short` | `c6ca1659..029fe6d5`, 11 files, `src/index.ts`, `src/distribution/index.ts`, `src/distribution/publication.ts`, `src/filesystem/locking.ts` unchanged |
| Plan alignment | Phase 05 plan, Table D, owner decisions, R3-W1/R4-W1/R4-S1/R4-S2, R5-W1..W4/S1..S3 | `plans/261223-1745-publish-recovery/phase-05-person-changed-files.md`, `reference-kill-points.md` (D), round-2 review `plans/reports/evc-code-reviewer-261223-publish-recovery-phase-05-2.md` |
| Build & compile | `npm run build` | Exit `0` on `029fe6d5` |
| Automated tests | Independent tester run on `029fe6d5` | `plans/reports/tester-261223-publish-recovery-phase-05-2.md` (`test:publication` 1159/0/0, `test:primitives` 42/0/0, `kill-person` 553/0/0 ×3) |
| Security modes | `0o700` folder & `0o751` copy/move mode assertions | `tests/distribution/publication-kill-stuck.test.mjs:114,343`, `src/distribution/publication-set-aside.ts:44,175,185` |
| Static prior-head failure proof | `git show b6b15430:...` & `c6ca1659:...` for R5-W1/W2/W3/S2 & R3-W1/R4-W1/R4-S2 | `b6b15430:publication-recovery-evidence.ts:48,66,146-148,170`; `b6b15430:publication-recovery.ts:1276,1282` |
| Error-handling & publish safety | Code inspection of `publication-file-plan.ts`, `publication-plan.ts`, `publication.ts`, `control-plane-error.ts` | `publication-file-plan.ts:27-51,100-143`; `publication-plan.ts:285-322,354-360,395-408`; `publication.ts:557`; `control-plane-error.ts:34-36` |

---

## Unresolved Questions

- None.
