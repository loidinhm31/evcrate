# Merge Risk Report: Publish Recovery Phase 05

- **Mode:** `--assess-only` (`evc-cmd-review-x-risk` Steps 1–3, 6)
- **Scope:** Working tree vs explicit base commit
- **Verified Base SHA:** `c6ca1659784a84bbca2632b94d9864ffc37f31e4`
- **Merge Base SHA:** `c6ca1659784a84bbca2632b94d9864ffc37f31e4`
- **Assessed Source (HEAD):** `b6b154305b1a28f06f9f8f5aa9091e4830914f6e` (`feat/publish-recovery`)
- **Alignment Context:** `plans/261223-1745-publish-recovery/plan.md` & `plans/261223-1745-publish-recovery/phase-05-person-changed-files.md`
- **Untracked files observed:** `plans/reports/tester-261223-publish-recovery-phase-05.md` (inspected as verification evidence; no untracked product/test files)

---

## Diff Scope & Visual

```text
git diff --stat c6ca1659784a84bbca2632b94d9864ffc37f31e4..b6b154305b1a28f06f9f8f5aa9091e4830914f6e
 src/distribution/publication-leftovers.ts          |  25 +-   (R4-W1: narrow expected-failure catch)
 src/distribution/publication-recovery-evidence.ts  | 125 +++-- (planFile, fileNode, saveChangedFiles, undoneBeforeFirstFile)
 src/distribution/publication-recovery.ts           |  69 ++-  (settleFile, pre-check pass, onlyCleanupLeft save, R4-S2)
 src/distribution/publication-set-aside.ts          |  34 +-   (versions, isSaved, R3-W1 linked keepOnly fix)
 tests/distribution/publication-apply.test.mjs      |  99 ++-- (authorized updates to base tests :292, :341, :464)
 tests/distribution/publication-kill-home.test.mjs  |  70 +++  (R4-S1, R4-W1, R4-S2 regression tests)
 tests/distribution/publication-kill-person.test.mjs| 624 +++  (new phase 5 suite + R3-W1 race test)
 tests/distribution/publication-kill-stuck.test.mjs |  35 +-   (authorized 5/9 split of base test :161)
 tests/distribution/publication-recovery.test.mjs   |  22 +-   (authorized extraction of 9th case of base test :1036)
 9 files changed, 968 insertions(+), 135 deletions(-)
```

```mermaid
flowchart LR
    subgraph Recovery["recoverPublicationUnlocked (publication-recovery.ts)"]
        A[onlyCleanupLeft] --> B["saveChangedFiles(journal, false)"]
        C[undoneBeforeFirstFile] --> D["saveChangedFiles(journal, true) / operationSnapshot"]
        E["2-pass file loop"] --> F["planFile (evidence.ts)"] --> G["settleFile (recovery.ts)"]
    end
    subgraph Helpers["Set-Aside & Leftovers"]
        G --> H["copyAside / moveAside / isSaved (set-aside.ts)"]
        A --> I["removeEmptyWorkspaces (leftovers.ts)"]
    end
```

---

## Merge Risk Card

**Merge risk: medium**

**Alignment:** good ✅
- Implements all Phase 05 requirements (`plans/261223-1745-publish-recovery/phase-05-person-changed-files.md`), Table D rows, no-backup rules, kept-home-release backup preservation, and the four authorized earlier fixes (R3-W1, R4-W1, R4-S1, R4-S2).
- Frozen interfaces unchanged: `src/distribution/publication.ts`, `src/filesystem/locking.ts`, `src/index.ts`, and `src/distribution/index.ts` untouched (`git diff --stat c6ca1659..b6b15430`); `publication-leftovers.ts` and `publication-kill-home.test.mjs` modified strictly for R4 items; existing test edits strictly limited to owner-approved cases (`publication-apply.test.mjs:292,341,464`, `publication-recovery.test.mjs:1036`, `publication-kill-stuck.test.mjs:161`).

**Impact:** medium 👀
- Blast radius is contained to 4 internal recovery/cleanup modules (`src/distribution/publication-{recovery,recovery-evidence,set-aside,leftovers}.ts`), with zero public API, CLI output, or state-schema changes.
- Touches sensitive data-integrity and filesystem-mutation recovery paths across both HOME and project scopes; two concrete edge-case defects remain: `saveChangedFiles(journal, false)` (`src/distribution/publication-recovery-evidence.ts:146-148`) can swallow `CAS_CONFLICT` during `onlyCleanupLeft` before an immediately following `publishApply` overwrites the edited managed file, and `settleFile` (`src/distribution/publication-recovery.ts:1276,1282`) recurses without an attempt bound under continuous concurrent edits.

**Verification:** decent 👀
- Direct build verified: `npm run build` exited `0`. Independent tester (`plans/reports/tester-261223-publish-recovery-phase-05.md`) passed `npm run test:publication` (1090/0/0, exit 0), `npm run test:primitives` (42/0/0, exit 0), and 3× `publication-kill-person.test.mjs` (484/0/0 each, 0 flakes, peak 4 children); `0o700` recovered-folder mode and preserved copy mode (`0o751`) verified in `tests/distribution/publication-kill-stuck.test.mjs:114,343` (109/0/0, exit 0); real `~/.local/state/evcrate` unchanged.
- Gaps capping verdict: (1) missing tests for `announced` + oversized/unreadable file (masks exit-6 failure at `publication-recovery-evidence.ts:170`), `staged v2/v3` + no workspace + folder, and POSIX FIFO/socket special files; (2) `publication-kill-person.test.mjs` takes 404 s alone / 745 s under load (exceeding ~3-minute guideline; `test:publication` 35 min 22 s under load); (3) base-vs-head mutation runs for R3-W1/R4-W1/R4-S2 could not be executed due to local tool hook (verified statically from base `c6ca1659` source instead).

**Rollback cost:** low ✅
- Two-way door: commit `b6b154305b1a28f06f9f8f5aa9091e4830914f6e` introduces no journal, marker, progress-record, or lock-file format changes (`src/distribution/publication.ts` and `src/filesystem/locking.ts` untouched).
- Reverting the commit restores base `c6ca1659784a84bbca2632b94d9864ffc37f31e4` cleanly without state migration; any `.evcrate-recovered-*` / `recovered-*` folders already created remain safe, inert user copies.

**Error detection:** decent 👀
- R4-W1 (`src/distribution/publication-leftovers.ts:19-28`) and R4-S2 (`src/distribution/publication-recovery.ts:1135-1138`) harden error visibility by propagating unexpected disk/programming errors (`EIO`/`ENOSPC`/`TypeError`) and mapping unreadable retained releases to `RECOVERY_FAILED` (exit 5).
- Remaining gaps: `saveChangedFiles(journal, false)` (`src/distribution/publication-recovery-evidence.ts:146-148`) silently swallows all `ControlPlaneError`s without surfacing a warning or failure, and unwrapped `publicationNode`/`operationSnapshot` calls (`src/distribution/publication-recovery-evidence.ts:66,161,170`) plus unbounded `settleFile` recursion (`src/distribution/publication-recovery.ts:1276,1282`) can surface unhandled `INTERNAL_ERROR` (exit 6) instead of `RECOVERY_FAILED` (exit 5).

---

## Evidence Table

| Category | Evidence inspected | Citation |
|---|---|---|
| Scope & frozen interfaces | `git rev-parse`, `git merge-base`, `git diff --stat`, `git status --short` | `c6ca1659..b6b15430`, 9 files, `src/index.ts`, `src/distribution/index.ts`, `src/distribution/publication.ts` unchanged |
| Plan alignment | Phase 05 plan & Table D, owner decisions, R3-W1/R4-W1/R4-S1/R4-S2 | `plans/261223-1745-publish-recovery/phase-05-person-changed-files.md`, `reference-kill-points.md` (D) |
| Build & compile | `npm run build` | Exit `0` on `b6b15430` |
| Automated tests | Independent tester run on `b6b15430` | `plans/reports/tester-261223-publish-recovery-phase-05.md` (`test:publication` 1090/0/0, `test:primitives` 42/0/0, `kill-person` 484/0/0 ×3) |
| Security modes | `0o700` folder & `0o751` copy mode assertions | `tests/distribution/publication-kill-stuck.test.mjs:114,343`, `src/distribution/publication-set-aside.ts:47,178,187` |
| Static base-failure proof | `git show c6ca1659:...` for R3-W1, R4-W1, R4-S2 | `publication-set-aside.ts:103-133`, `publication-leftovers.ts:49-59`, `publication-recovery.ts:1132-1137` |
| Remaining defects | Code inspection on HEAD `b6b15430` | `publication-recovery-evidence.ts:66,146-148,161,170`; `publication-recovery.ts:1276,1282` |

---

## Unresolved Questions

1. Should the three code warnings (`saveChangedFiles` swallowing `CAS_CONFLICT`, unbounded `settleFile` recursion, and unwrapped `publicationNode`/`operationSnapshot` exit-6 paths) be patched before advancing to Phase 6?
2. Is the 404 s solo / 745 s loaded runtime of `tests/distribution/publication-kill-person.test.mjs` acceptable, or should fixture setup/sweep coverage be trimmed toward the ~3-minute guideline?
