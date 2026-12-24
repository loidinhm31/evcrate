# Merge Risk Assessment: `feat/publish-recovery` Branch

- **Mode:** `--assess-only`
- **Scope:** Working tree vs merge base (`d7fdcc0f9b4d8fd6f466309eafb4a802ea1fe1fc..3d2bfd0ff9165753506ac2530030c4c84a46982f`, branch `feat/publish-recovery`, 6 commits)
- **Verified base commit:** `d7fdcc0f9b4d8fd6f466309eafb4a802ea1fe1fc` (`develop`)
- **Merge base:** `d7fdcc0f9b4d8fd6f466309eafb4a802ea1fe1fc`
- **Source:** Working tree at `HEAD` `3d2bfd0ff9165753506ac2530030c4c84a46982f` (no staged/unstaged changes to tracked files; untracked evidence file `plans/reports/tester-261224-publish-recovery-phase-07.md` inspected)
- **Alignment context:** [plans/261223-1745-publish-recovery/plan.md](../261223-1745-publish-recovery/plan.md)
- **Diff size:** 23 files changed, 4530 insertions(+), 167 deletions(-) (`src/`: 8 files, +722/-112; `docs/`: 3 files, +90/-3; `tests/`: 12 files, +3718/-52)
- **Evidence gap:** Build-output and dependency folders were not inspected via shell due to a local tool hook restriction; Windows suites did not run on this Linux host (Windows menu/runtime out of scope per `plan.md:41`).

## Visual Summary

```mermaid
flowchart LR
  subgraph Changed["feat/publish-recovery (d7fdcc0f..3d2bfd0f)"]
    LOCK["src/filesystem/locking.ts\nAtomic lock + >60s empty clear"]
    PUB["src/distribution/publication.ts\nRecord-first, delete stage/i,\nskip early check, ignore unknown release-*"]
    REC["src/distribution/publication-recovery.ts\n+ 4 new helper modules\n(evidence, set-aside, leftovers, file-plan)"]
    MENU["src/cli/interactive/recover-flow.ts\n+ 3 docs"]
    TESTS["12 test files\n(+3718 LOC kill/stuck/home/person/advice)"]
  end

  LOCK --> PUB
  LOCK --> REC
  PUB <--> REC
  REC --> MENU
  TESTS -. verifies .-> LOCK
  TESTS -. verifies .-> PUB
  TESTS -. verifies .-> REC
  TESTS -. verifies .-> MENU
```

```text
src/
├── cli/interactive/recover-flow.ts           # pre-confirm text: kept edits/deletes + recovered-<id>
├── filesystem/locking.ts                     # write+fsync .tmp -> linkSync; clear empty lock >60s
└── distribution/
    ├── publication.ts                        # writeProgress before replace; delete stage/i; known-only cleanupReleases
    ├── publication-recovery.ts               # orchestrates restartable & person-preserving recovery
    ├── publication-recovery-evidence.ts      # [new] onlyCleanupLeft, undoneBeforeFirstFile, clearPromotingMarker
    ├── publication-set-aside.ts              # [new] 0700 recovered-<id>/{at-recovery,before-publish}, .partial
    ├── publication-leftovers.ts              # [new] rmdirSync-only empty orphan workspace cleanup
    └── publication-file-plan.ts              # [new] planFile, readable (exit 5), isChangedFile/saveChangedFiles
```

## Merge Risk Card

**Merge risk: medium**

**Alignment:** good ✅
- All 6 commits (`8fed2422`..`3d2bfd0f`) implement Phases 01–06 and owner decisions 1–5 of `plans/261223-1745-publish-recovery/plan.md` with zero drive-bys or out-of-scope edits.
- Frozen contracts unchanged: public exports (`src/index.ts`, `src/distribution/index.ts`), error/exit-code table (`src/errors/control-plane-error.ts`), CLI commands/flags/JSON payloads, and journal/marker/progress/lock schemas; all new modules `<= 200` LOC and all modified docs `<= 800` LOC.

**Impact:** medium 👀
- Modifies core publication/recovery transaction logic (`src/distribution/publication.ts`, `publication-recovery.ts`, 4 new helper modules) and shared lock acquisition (`src/filesystem/locking.ts`, used by publish, promotion, bots, scopes, and VS Code settings) across both HOME and project scopes for all 7 harnesses.
- High-sensitivity filesystem-mutation and lock/recovery boundaries are touched, though mutations remain scope-isolated, symlink-guarded (`assertNoSymlinkAncestors`, `O_NOFOLLOW`), mode-preserving (`0o700` `recovered` folder), and `rmdirSync`-only for orphan cleanup (`publication-leftovers.ts:44-52`).

**Verification:** decent 👀
- Direct checks on `3d2bfd0f`: `npm run build`, `npm run distribute:check`, `npm run release:check`, `npm run lint`, and `git diff --check d7fdcc0f..3d2bfd0f` all exited 0.
- Phase 7 tester (`plans/reports/tester-261224-publish-recovery-phase-07.md` on `3d2bfd0f`) passed every `npm test` suite (`test:publication` 1227/0, `test:cli` 345/0 + 1 Windows skip, `test:adapters` 247/0, `test:bots` 130/0, `test:primitives` 42/0, `test:validation-rollout` 6/0 alone, plus all remaining suites), 48/48 real timed kills (24 project, 24 home), real base-stuck recovery (steps 2 & 25), both menu flows, and direct `publish --apply` over kills.
- Remaining verification gaps: real base-binary `recover` was not run individually on steps 35–38 (stuck create) or 43–44 (temp delete record) (relying on `publication-kill-stuck.test.mjs` fixtures); `codex`, `antigravity`, and `copilot` lack dedicated kill tests (relying on verified target-agnostic engine + `claude`/`vscode`/`omp`/`pi` kill tests); live rollback (head-killed then base `recover`) was verified by code inspection rather than executed; Windows suites skipped on Linux.

**Rollback cost:** low ✅
- Pure two-way door for normal installs: zero schema changes to journals (v4), markers (v3), progress records, or lock files (`src/distribution/publication.ts:154-190`, `src/filesystem/locking.ts:137-139`); `recovered-<id>` folders are ignored by base `d7fdcc0f`.
- For a journal written by the new version and killed mid-promotion after `writeProgress`, rolled-back `d7fdcc0f` still recovers it cleanly (`d7fdcc0f:src/distribution/publication-recovery.ts:1325-1350` handles recorded-not-yet-replaced files and ignores `stage/<i>`).
- Only an install rolled back *while holding* an unfinished journal in a narrow new intermediate state (`.N.json.*.tmp` in `progress/`, killed `restoreNoPromotion` between marker restore and journal unlink, killed recovery past `recoveredMarker` or a `before-publish/` move, or pre-existing unknown `release-*` folders) would cause `d7fdcc0f` to fail closed with `RECOVERY_FAILED` (exit 5), preserving all user files and backups.

**Error detection:** decent 👀
- Strict fail-closed `ControlPlaneError` mapping (`RECOVERY_FAILED`, `PUBLICATION_FAILED`, `PATH_UNSAFE`, `CAS_CONFLICT`) with bounded retries (`MAX_FILE_ATTEMPTS = 3`, `publication-file-plan.ts:12`, `publication-recovery.ts:1258-1294`) and unexpected-error propagation in `publication-leftovers.ts:19-28`.
- Minor silent/non-reporting paths remain: (1) accepted owner limit where an older evcrate's unrecorded replace with a deleted backup succeeds silently (`publication-file-plan.ts:90-97`, `docs/interactive-cli.md:254-256`); (2) on-record `R5-2-S2` where non-`ENOENT` `lstatSync`/`accessSync` errors (e.g., `EIO`/`EMFILE`) in `isCopyable` (`publication-file-plan.ts:100-108`) skip copying a file during `onlyCleanupLeft`; (3) expected filesystem cleanup errors (`EACCES`, `EBUSY`, `ENOTEMPTY`, etc.) on empty orphan dirs are swallowed silently (`publication-leftovers.ts:24-28`); (4) `publication-recovery.ts:1310` can emit `INTERNAL_ERROR` (exit 6) instead of `RECOVERY_FAILED` (exit 5) if a `>16 MiB` or unreadable file occupies the workspace path next to a journal-less `promoting` marker.

## Evidence Table

| Category | Evidence |
|---|---|
| Alignment | `git log --oneline d7fdcc0f..3d2bfd0f` (6 phase commits); `git diff --stat d7fdcc0f 3d2bfd0f` (23 files, +4530/-167); `plans/261223-1745-publish-recovery/plan.md`; `src/index.ts`, `src/distribution/index.ts`, `src/errors/control-plane-error.ts` unchanged; `wc -l` all new `src/` `<= 200` and all modified `docs/` `<= 800`. |
| Impact | `src/filesystem/locking.ts:1-199`, `src/distribution/publication.ts:194-254,334-371,505-512,640-653,860-874`, `src/distribution/publication-recovery.ts:911-942,995-1015,1123-1139,1258-1472`, `src/distribution/publication-{file-plan,leftovers,recovery-evidence,set-aside}.ts`, `src/cli/interactive/recover-flow.ts:46-64`. |
| Verification | Direct: `npm run build` (exit 0), `npm run distribute:check` (exit 0), `npm run release:check` (exit 0), `npm run lint` (exit 0), `git diff --check d7fdcc0f..3d2bfd0f` (exit 0). Tester (`plans/reports/tester-261224-publish-recovery-phase-07.md`): all `npm test` suites exit 0 (`test:publication` 1227/0, `test:cli` 345/0+1 skip, `test:adapters` 247/0, `test:bots` 130/0, `test:primitives` 42/0, `test:validation-rollout` 6/0 alone), 48/48 timed kills, base-stuck step 2 & 25 recovery, menu & direct `publish --apply` checks. |
| Rollback cost | Code comparison of `3d2bfd0f` writers (`src/distribution/publication.ts:154-254,505-512,640-678`, `src/filesystem/locking.ts:112-139`) against `git show d7fdcc0f:src/distribution/publication-recovery.ts` lines 1270–1365. |
| Error detection | `src/distribution/publication-file-plan.ts:12,27-35,90-118`, `src/distribution/publication-leftovers.ts:19-28`, `src/distribution/publication-recovery.ts:1132-1138,1258-1294,1310`, `docs/interactive-cli.md:222-256`, `tests/distribution/publication-kill-{home,person,advice}.test.mjs`. |

## Unresolved Questions

None.
