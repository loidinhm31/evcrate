# Merge Risk Assessment (Round 2): Publish Recovery Phase 3

**Mode:** `--assess-only` (`evc-cmd-review-x-risk` Steps 1–3, 6)
**Date:** 2026-12-24
**Companion Code Review:** [evc-code-reviewer-261223-publish-recovery-phase-03-2.md](./evc-code-reviewer-261223-publish-recovery-phase-03-2.md)

---

## Diff Scope

- **Workspace root:** `/home/loidinh/orca/workspaces/evcrate/publish-recovery`
- **Scope mode:** Working tree vs verified base
- **Verified base commit:** `a0ba19d4de06c311a34c8c53ee648c02a85dcdcf`
- **Merge base:** `a0ba19d4de06c311a34c8c53ee648c02a85dcdcf`
- **Head commit:** `5122ca1912814e61674b0affea03abacdb9a2c8c` (`feat/publish-recovery`)
- **Alignment context:** [plan.md](../261223-1745-publish-recovery/plan.md) (explicit `[plan-path]`), [phase-03-stuck-installs-and-restart.md](../261223-1745-publish-recovery/phase-03-stuck-installs-and-restart.md), [reference-kill-points.md](../261223-1745-publish-recovery/reference-kill-points.md) (B, C, E)
- **Tracked diff (`git diff --no-ext-diff --no-textconv --stat`):** 7 files changed, 1423 insertions(+), 64 deletions(-)
  - `src/distribution/publication-recovery-evidence.ts` (+147)
  - `src/distribution/publication-set-aside.ts` (+187)
  - `src/distribution/publication-recovery.ts` (+77/-39 net +22 lines in file, 116 diff lines)
  - `src/distribution/publication.ts` (+4/-2)
  - `tests/distribution/publication-kill-helpers.mjs` (+131/-7)
  - `tests/distribution/publication-kill-recovery.test.mjs` (+404)
  - `tests/distribution/publication-kill-stuck.test.mjs` (+489)
- **Untracked files inspected:** `plans/reports/tester-261223-publish-recovery-phase-03-2.md` (regular file, read in full; no untracked code/test files).

---

## Visual Summary (`show-me`)

```mermaid
flowchart LR
    subgraph "Publish pre-promotion undo"
        U1["restoreNoPromotion"] --> U2["marker -> workspace -> journal last"]
    end
    subgraph "Recovery (recoverPublicationUnlocked)"
        R0["Journal absent?"] -- "v2/v3 promoting + workspace gone" --> R1["clearPromotingMarker"]
        R0 -- "Journal present" --> R2{"onlyCleanupLeft?\n(exact recoveredMarker)"}
        R2 -- Yes --> R6["verify workspace identity -> finishRollback"]
        R2 -- No --> R3{"isPreviousMarker / isPromotingMarker\n&& nothingReplaced?"}
        R3 -- Yes --> R6
        R3 -- No --> R4["Operation loop"]
        R4 -- "Unrecorded file (v2+, stage/ real, stage/i gone)" --> R5["update: removeUnchanged + restore backup\ncreate: moveAside(expected=intendedHash) -> recovered/"]
        R4 -- "Recorded update/delete" --> R7["verify backup -> removeUnchanged -> rm progress/i -> rename backup"]
        R5 --> R6
        R7 --> R6
    end
```

```diff
 Round 1 -> Round 2 hardening (1b3cc502..5122ca19)
 src/distribution/publication-set-aside.ts
+  openFolder / clearPartialCopy: assertNoSymlinkAncestors before mkdir / unlink (W1)
+  moveAside / place: expected-hash gate, pre-link hashOf, post-link holds + takeBack (W2)
 src/distribution/publication-recovery-evidence.ts
+  clearUnrecordedFile -> moveAside(..., operation.intendedHash) (W2)
 tests/distribution/publication-kill-stuck.test.mjs + publication-kill-helpers.mjs
+  ancestor-symlink, moveAside race/expected-hash, and v1-journal isolation tests (W1-W3)
```

---

## Merge Risk Card

**Merge risk: medium**

**Alignment:** good ✅
- Matches Phase 3 (`phase-03-stuck-installs-and-restart.md`) tasks `recover-stuck-installs` and `recovery-restartable` and owner decisions in `plan.md`; only the 7 allowed files changed (`git diff --name-only a0ba19d4..5122ca19`).
- Both new source modules stay under 200 LOC (`publication-recovery-evidence.ts`: 147, `publication-set-aside.ts`: 187); frozen exports (`src/index.ts`, `src/distribution/index.ts`), schemas, Phase 1 locking, Phase 2 publish order, and `tests/distribution/publication-recovery.test.mjs:472` are untouched; W1–W3 addressed with no drive-bys.

**Impact:** medium 👀
- Mutates sensitive filesystem-recovery state paths (`src/distribution/publication-recovery.ts:1214-1376`, `src/distribution/publication.ts:503-513`, `src/distribution/publication-recovery-evidence.ts:1-147`, `src/distribution/publication-set-aside.ts:1-187`) that unlink/rename destination files, clear `promoting` markers without a journal, and fast-path cleanup via `onlyCleanupLeft`/`isPreviousMarker`.
- Blast radius is bounded to recovery and pre-promotion rollback, and W1/W2 fixes closed ancestor-symlink and `moveAside` race gaps; narrow residual defect **R2-W1** (`publication-set-aside.ts:15,118-119`: `EPERM` from a directory at `source` falls back to `renameSync` before `takeBack`) plus documented irreducible POSIX TOCTOU windows remain.

**Verification:** decent 👀
- Direct build verified: `npm run build` exited 0 on `5122ca19`; round-2 tester report (`plans/reports/tester-261223-publish-recovery-phase-03-2.md`) passed all commands on `5122ca19` with 0 fail/0 skip (`test:primitives` 42/42, `publication-kill-stuck` 102/102 ×3, `publication-kill-recovery` 161/161 ×3, `publication-recovery` 32/32, `test:publication` 505/505; real `~/.local/state/evcrate` unchanged); W3 line-51 isolation confirmed by code trace.
- Capped at decent by remaining gaps: `publication-kill-recovery.test.mjs` wall time stays 211–267 s (> ~3 min budget, W4 on record); no race test on `removeUnchanged` (`publication-recovery-evidence.ts:37-40`) or kill-before-`takeBack` on `EPERM` directory fallback (`publication-set-aside.ts:118-123`); no test for home `harness` record preservation in `onlyCleanupLeft` (`publication-recovery.ts:1276-1283`, S4); round-2 child-process peak was code-read only (hook denial; round-1 sampled peak 4).

**Rollback cost:** low ✅
- Single commit (`5122ca19`) with zero journal, marker, progress-record, lock, or CLI schema changes (`plan.md:33-37`); reverting restores base behavior cleanly as a two-way door.
- On-disk artifacts produced by Phase 3 (`recovered-*` `0700` folders and reordered `restoreNoPromotion` states) do not break or corrupt older evcrate releases.

**Error detection:** good ✅
- All new guards fail closed via typed `ControlPlaneError` (`RECOVERY_FAILED` exit 5, `PATH_UNSAFE` exit 3) with no swallowed errors (`publication-recovery-evidence.ts:18,46-65`, `publication-set-aside.ts:22-27,64-70,112-130`).
- `holds()` (`publication-set-aside.ts:94-96`) is the sole `catch { return false; }` and immediately escalates to `takeBack` + `fail()` (`:122-125`), ensuring failures surface loudly rather than silently continuing.

---

## Evidence Table

| Category | Verdict | Evidence Inspected |
|---|---|---|
| Alignment | good ✅ | `plans/261223-1745-publish-recovery/plan.md`, `phase-03-stuck-installs-and-restart.md`, `reference-kill-points.md`; `git diff --name-only a0ba19d4..5122ca19` (7 allowed files); `wc -l` (147, 187 LOC); `src/index.ts`, `src/distribution/index.ts`, `tests/distribution/publication-recovery.test.mjs:472` unchanged |
| Impact | medium 👀 | `src/distribution/publication-set-aside.ts:15,46-70,94-156`; `src/distribution/publication-recovery-evidence.ts:37-147`; `src/distribution/publication-recovery.ts:1214-1376`; `src/distribution/publication.ts:503-513` |
| Verification | decent 👀 | Direct `npm run build` (exit 0), `git diff --check` (exit 0); `plans/reports/tester-261223-publish-recovery-phase-03-2.md` §2/§4/§5 (505/505 `test:publication`, 102/102 ×3 stuck, 161/161 ×3 kill-recovery, 32/32 recovery, 42/42 primitives, exit 0); code trace of `publication-inventory.ts:310-326`, `publication-recovery.ts:1185-1212`, `publication-recovery-evidence.ts:51`; `git ls-files tests/distribution/` confirming phase 4/5 files absent |
| Rollback cost | low ✅ | `git log --oneline a0ba19d4..5122ca19` (1 commit `5122ca19`); `plan.md:33-37` frozen format compliance verified in `publication-recovery.ts` and `publication.ts:503-513` |
| Error detection | good ✅ | `publication-set-aside.ts:22-27,46-70,94-130,137-186`; `publication-recovery-evidence.ts:18,37-65,127-147`; `publication-recovery.ts:1220-1376` |

---

## Unresolved Questions

- Should **R2-W1** (`assertRegularFile(source)` before `renameSync` in `src/distribution/publication-set-aside.ts:118-119`) be fixed before accepting Phase 3 or deferred to Phase 4/5?
- Does the owner accept the four documented W2 POSIX race windows as stated limits?
