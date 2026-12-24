# Merge Risk Assessment: Publish Recovery Phase 3

**Mode:** `--assess-only`
**Date:** `261224` (report filename per task ownership: `plans/reports/merge-risk-261223-publish-recovery-phase-03.md`)
**Companion Code Review:** [evc-code-reviewer-261223-publish-recovery-phase-03.md](./evc-code-reviewer-261223-publish-recovery-phase-03.md)

---

## Diff Scope

- **Scope mode:** Working tree against explicit verified base commit
- **Base commit:** `a0ba19d4de06c311a34c8c53ee648c02a85dcdcf`
- **Merge base:** `a0ba19d4de06c311a34c8c53ee648c02a85dcdcf`
- **Source (`HEAD`):** `1b3cc502e6ab33394471ba211f565a6d23b49449` (branch `feat/publish-recovery`)
- **Alignment context:** [plans/261223-1745-publish-recovery/plan.md](../../261223-1745-publish-recovery/plan.md) & [phase-03-stuck-installs-and-restart.md](../../261223-1745-publish-recovery/phase-03-stuck-installs-and-restart.md)
- **Tracked diff (`git diff --no-ext-diff --no-textconv --stat a0ba19d4de06c311a34c8c53ee648c02a85dcdcf --`):** 7 files changed, 1247 insertions(+), 64 deletions(-)
  - `src/distribution/publication-recovery-evidence.ts` (+147)
  - `src/distribution/publication-set-aside.ts` (+154)
  - `src/distribution/publication-recovery.ts` (+77/-55)
  - `src/distribution/publication.ts` (+4/-2)
  - `tests/distribution/publication-kill-helpers.mjs` (+114/-7)
  - `tests/distribution/publication-kill-recovery.test.mjs` (+404)
  - `tests/distribution/publication-kill-stuck.test.mjs` (+363)
- **Untracked files inspected:** `plans/reports/tester-261223-publish-recovery-phase-03.md` (read in full; independent test evidence on `1b3cc502`, not part of code changes). No uninspected working-tree changes.

---

## Visual Summary

```mermaid
flowchart LR
    subgraph "New Modules (<200 LOC)"
        E["publication-recovery-evidence.ts\n147 LOC\n• clearUnrecordedFile\n• onlyCleanupLeft\n• isPreviousMarker / isPromotingMarker\n• nothingReplaced / clearPromotingMarker\n• removeUnchanged"]
        S["publication-set-aside.ts\n154 LOC\n• setAsideFolder\n• moveAside / copyAside\n• clearPartialCopy\n• .partial + link-then-unlink"]
    end

    subgraph "Modified Core"
        PR["publication-recovery.ts (+22 net)\n• no-journal promoting marker clear\n• restartable onlyCleanupLeft\n• previousMarker + nothingReplaced\n• remove file -> rm progress -> rename backup"]
        P["publication.ts (+2 net)\n• restoreNoPromotion:\n  marker -> workspace -> journal last"]
    end

    subgraph "New & Updated Tests"
        T["publication-kill-helpers.mjs (+107 net)\npublication-kill-stuck.test.mjs (363)\npublication-kill-recovery.test.mjs (404)"]
    end

    PR --> E
    PR --> S
    E --> S
    T -. "real SIGKILL sweeps\n(project + home)" .-> PR
    T -.-> P
    T -.-> S
```

---

## Merge Risk Card

**Merge risk: medium**

**Alignment:** good ✅
- Implements all Phase 3 requirements (`recover-stuck-installs`, `recovery-restartable`) in [phase-03-stuck-installs-and-restart.md](../../261223-1745-publish-recovery/phase-03-stuck-installs-and-restart.md): unrecorded file evidence (`publication-recovery-evidence.ts:46-62`), `0700` set-aside `recovered` folder (`publication-set-aside.ts:34-154`), restartable cleanup (`publication-recovery.ts:1280-1297`), `restoreNoPromotion` journal-last ordering (`publication.ts:503-513`), and promoting-marker-without-journal clearing (`publication-recovery.ts:1220-1235`).
- Preserves all frozen interfaces: zero diffs to CLI flags/payloads/exit codes, `src/index.ts`, `src/distribution/index.ts`, `src/filesystem/locking.ts`, journal/marker/progress schemas, or `tests/distribution/publication-recovery.test.mjs:472`; new source modules are 147 and 154 LOC (<200).

**Impact:** medium 👀
- Blast radius is contained to 4 files in `src/distribution/` and 3 test files, with no public export or schema changes.
- Touches high-sensitivity file-deletion, backup-restoration, and symlink-boundary paths for HOME and project scopes, with two defense-in-depth gaps: `publication-set-aside.ts:42-64` runs `openFolder`/`removePartial`/`clearPartialCopy` without calling `assertNoSymlinkAncestors(folder)` first (mitigated in current caller by `publication-recovery.ts:559,1265`), and `moveAside`/`place` (`publication-set-aside.ts:88-123`) lacks a post-`findVersion` re-check on `source` and an `isFile() && !isSymbolicLink()` check before `unlinkSync`.

**Verification:** decent 👀
- Directly verified `npm run build` (exit 0) and inspected independent `evc-tester` run on `1b3cc502` ([tester-261223-publish-recovery-phase-03.md](./tester-261223-publish-recovery-phase-03.md)): `npm run test:primitives` (42/42, exit 0), `publication-kill-stuck.test.mjs` (73/73 × 3 runs, exit 0), `publication-kill-recovery.test.mjs` (161/161 × 3 runs, exit 0), `publication-recovery.test.mjs` (32/32, exit 0), `npm run test:publication` (476/476, exit 0, 843 s).
- Gaps capping verification: no test isolates `journal.schema_version < 2` in `clearUnrecordedFile` (`publication-recovery-evidence.ts:51`) with `stage/` present; no test covers `onlyCleanupLeft` preserving a home `harness` record (`publication-recovery.ts:1276-1283`); no test edits a file right before `removeUnchanged`/`renameSync` or tests symlinked ancestors above `recovered`; solo `publication-kill-recovery.test.mjs` hit 211 s vs the ~3 min target; undo/copy/move sweeps assert `SIGKILL` without step-description checks.

**Rollback cost:** low ✅
- Clean two-way revert (`git revert 1b3cc502`): no schema migrations, no wire/CLI changes, and the updated restore order (`publication-recovery.ts:1352-1357`) leaves states readable by older evcrate versions.
- Additive `.evcrate-recovered-<release>/` or `recovered-<release>/` directories created prior to a revert remain harmlessly on disk with preserved files.

**Error detection:** good ✅
- All new decision and set-aside paths fail closed with structured `ControlPlaneError` (`RECOVERY_FAILED` / `PATH_UNSAFE`) and never swallow errors (`publication-recovery-evidence.ts:18,46-147`, `publication-set-aside.ts:19-25`).
- Minor error-code mapping edge cases (`publication-recovery.ts:1230` reading an oversized file at `cleared.workspaceRoot` via `publicationNode`; unwrapped `lstatSync` in `publication-recovery-evidence.ts:54-55`) still fail loud and closed (`INTERNAL_ERROR`, exit 6) without mutating state.

---

## Evidence Table

| Category | Evidence Inspected | Status / Gap |
|---|---|---|
| Alignment | `plan.md`, `phase-03-stuck-installs-and-restart.md`, `reference-kill-points.md`, full diff `a0ba19d4..1b3cc502`, `src/index.ts`, `src/distribution/index.ts` | All Phase 3 tasks covered; zero frozen-interface or out-of-scope edits |
| Impact | `publication-set-aside.ts:42-64,88-123`, `publication-recovery-evidence.ts:36-147`, `publication-recovery.ts:1043-1375`, `publication.ts:503-513` | Sensitive deletion/recovery surface; 2 hardening gaps in `publication-set-aside.ts` |
| Verification | `npm run build` (exit 0); [tester-261223-publish-recovery-phase-03.md](./tester-261223-publish-recovery-phase-03.md) (476/476 `test:publication` pass, 3× stability on new kill suites) | Edge-case test gaps (v1+`stage/`, home `preservedHarness`, mid-recovery edit, ancestor symlink) + 211 s runtime |
| Rollback cost | Diff inspection of schemas (`publication-inventory.ts` unchanged), `locking.ts` unchanged, restore order (`publication-recovery.ts:1352-1357`) | Pure two-way code revert; older evcrate compatible |
| Error detection | `publication-set-aside.ts:19-25`, `publication-recovery-evidence.ts:18,51-62`, `publication-recovery.ts:1220-1375` | Fail-closed; two minor raw-error -> exit 6 edge cases |

---

## Unresolved Questions

- None. (Mitigation recommendations are documented in [evc-code-reviewer-261223-publish-recovery-phase-03.md](./evc-code-reviewer-261223-publish-recovery-phase-03.md); `--assess-only` leaves mitigation decisions to the coordinator/owner.)
