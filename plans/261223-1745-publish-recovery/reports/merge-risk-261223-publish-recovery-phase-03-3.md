# Merge Risk Assessment (Round 3): Publish Recovery Phase 3

**Mode:** `--assess-only`
**Scope:** Working tree against merge base `a0ba19d4de06c311a34c8c53ee648c02a85dcdcf` (`HEAD` = `860765b34119292610c6f2533e889fa02d263682`, branch `feat/publish-recovery`; 7 tracked files changed, +1514/-64; 1 untracked report file `plans/reports/tester-261223-publish-recovery-phase-03-3.md` inspected, not a code change)
**Alignment Context:** [plan.md](../261223-1745-publish-recovery/plan.md), [phase-03-stuck-installs-and-restart.md](../261223-1745-publish-recovery/phase-03-stuck-installs-and-restart.md)
**Companion Code Review:** [evc-code-reviewer-261223-publish-recovery-phase-03-3.md](./evc-code-reviewer-261223-publish-recovery-phase-03-3.md)

---

## Visual Summary (`show-me`)

```text
Phase 3 diff (a0ba19d4..860765b3)
src/distribution/
├── publication-recovery-evidence.ts  (new, 147 LOC)  # unrecorded-file proof, restart/previous/promoting marker checks
├── publication-set-aside.ts          (new, 194 LOC)  # 0700 recovered/ copyAside & moveAside (R2-W1 + R2-S1 fixed)
├── publication-recovery.ts           (+77/-55)       # wire evidence/set-aside, remove-record-before-rename, marker cleanup
└── publication.ts                    (+4/-2)         # restoreNoPromotion: marker -> workspace -> journal last
tests/distribution/
├── publication-kill-helpers.mjs      (+131/-7)       # v1/v2/v3 state converters, runScript, step helpers
├── publication-kill-stuck.test.mjs   (new, 573 LOC)  # stuck upgrades, pi settings, v1/v3, copy/move sweeps, R2-W1/R2-S1
└── publication-kill-recovery.test.mjs(new, 404 LOC)  # recovery/undo kill sweeps, half workspace, tampered markers
```

```mermaid
flowchart LR
    A["Stuck / killed install"] --> B["publication-recovery.ts"]
    B --> C["publication-recovery-evidence.ts\n(v2+ stage/ & marker proofs)"]
    C --> D["publication-set-aside.ts\n(0700 recovered/ moveAside)"]
    D --> E["place(): hashOf -> linkSync\n(catch: hashOf -> renameSync)\n-> keepOnly -> syncDirectory -> keepOnly"]
    F["restoreNoPromotion()\npublication.ts:503-513"] --> G["marker -> workspace -> journal last"]
```

---

## Risk Card

**Merge risk: medium**

**Alignment:** good ✅
- Diff (`a0ba19d4..860765b3`, 7 files, +1514/-64) implements only Phase 3 tasks (`recover-stuck-installs`, `recovery-restartable`) in `phase-03-stuck-installs-and-restart.md`, resolving R2-W1 (`src/distribution/publication-set-aside.ts:126`) and R2-S1 (`:133`).
- Both new source modules stay under the 200-line source limit (`publication-recovery-evidence.ts`: 147 LOC; `publication-set-aside.ts`: 194 LOC); all frozen exports (`src/index.ts`, `src/distribution/index.ts`), schemas, CLI flags/exit codes, and `tests/distribution/publication-recovery.test.mjs:472` are untouched.

**Impact:** medium 👀
- Touches sensitive filesystem-transaction recovery paths mutating project and HOME trees (`src/distribution/publication-recovery.ts:1043-1375`, `publication-set-aside.ts:1-194`, `publication.ts:503-513`), though blast radius stays confined to recovery and pre-promotion undo.
- R2-W1 and R2-S1 are resolved, but one narrow edge-case defect (**R3-W1**) remains in `src/distribution/publication-set-aside.ts:103-106,133-134`: `takeBack` calls `renameSync(target, source)` when `!exists(source)` even with hard links (`linked === true`), which after `syncDirectory` can resurrect a deleted/moved `source` or overwrite a newly created file at `source` outside accepted Window 3; `!linked` also runs post-sync `keepOnly` unnecessarily.

**Verification:** decent 👀
- Directly verified on `860765b3`: `npm run build` (exit 0) and `git diff --check a0ba19d4..860765b3` (exit 0); independent tester report (`plans/reports/tester-261223-publish-recovery-phase-03-3.md` §2) passed all suites on `860765b3` with 0 failures and 0 skips (`test:primitives` 42/0/0; `publication-kill-stuck.test.mjs` ×3 at 108/0/0; `publication-kill-recovery.test.mjs` ×3 at 161/0/0; `publication-recovery.test.mjs` 32/0/0; `test:publication` 511/0/0; real `~/.local/state/evcrate` unchanged).
- Remaining gaps cap verification at decent: no test exercises **R3-W1** (edit+delete/recreate during `syncDirectory`), `removeUnchanged` race, `:1322-1325` refusal, or home `harness` take-over (S4 on record); `publication-kill-recovery.test.mjs` runs 200–275 s (>3 min target, W4 on record); non-hard-link FS is stubbed; R2-W1/R2-S1 mutation checks were verified by code reading (not a fresh mutation run).

**Rollback cost:** low ✅
- Single commit (`860765b3`) on feature branch `feat/publish-recovery`; two-way door via `git revert` with no journal, marker, progress, or lock format changes (`plan.md:36-38`).
- Any files moved to `.evcrate-recovered-<id>/` or `recovered-<id>/` remain intact on disk if reverted.

**Error detection:** good ✅
- Fail-closed `ControlPlaneError` (`RECOVERY_FAILED` exit 5, `PATH_UNSAFE` exit 3) enforced throughout `publication-recovery-evidence.ts:18,51-64` and `publication-set-aside.ts:22-28,46-53,108-137`, with exact canonical-JSON `recoveredMarker` verification (`publication-recovery-evidence.ts:68-72`).
- No silent error swallowing: `guarded()` converts unexpected fs errors to `RECOVERY_FAILED`, and `holds()` catches read/hash errors strictly to trigger `takeBack` + `fail()` (`publication-set-aside.ts:93-95,108-112`).

---

## Evidence Table

| Category | Evidence Inspected | Status / Gap |
|---|---|---|
| Scope | `git rev-parse --verify a0ba19d4^{commit}`, `git merge-base a0ba19d4 HEAD` (`a0ba19d4`), `git diff --no-ext-diff --no-textconv --stat a0ba19d4 --` (7 files, +1514/-64), `git status --short --untracked-files=all` (1 untracked tester report) | Complete; no tracked working-tree edits |
| Alignment | `plan.md`, `phase-03-stuck-installs-and-restart.md`, `reference-kill-points.md` (B, C, E), `wc -l` (147, 194 LOC), `src/index.ts`, `src/distribution/index.ts` | Aligned; frozen interfaces untouched |
| Impact | Full inspection of `publication-set-aside.ts`, `publication-recovery-evidence.ts`, diffs of `publication-recovery.ts` & `publication.ts`, `src/filesystem/{atomic,hashing,paths}.ts` | R2-W1 & R2-S1 fixed; R3-W1 found in `takeBack`/`place` (`:103-106,133-134`) |
| Verification | Direct `npm run build` (exit 0), `git diff --check` (exit 0); `plans/reports/tester-261223-publish-recovery-phase-03-3.md` §2–§9 (all suites exit 0, 0 fail/skip); code trace of tests `:427,:466,:479` | Partial edge-case/speed gaps (R3-W1, W4, S4, stubbed non-link FS, code-read mutation proof) |
| Rollback cost | `git log --oneline a0ba19d4..860765b3` (1 commit), `plan.md:36-38` (frozen formats) | Two-way door; no schema migration |
| Error detection | `publication-set-aside.ts:22-28,46-53,93-137`, `publication-recovery-evidence.ts:18,51-72`, `publication-recovery.ts:1220-1375` | Fail-closed; prior S1/S2 (`INTERNAL_ERROR` exit 6 on rare `lstatSync` errors) still fail loud |

---

## Unresolved Questions

- Should **R3-W1** (`src/distribution/publication-set-aside.ts:103-106,133-134`) be fixed before accepting Phase 3 or deferred to Phase 4/5? (Owner decision.)
