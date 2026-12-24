# Merge Risk Assessment: Publish Recovery Phase 4 (Leftover Release Folders)

## Diff Scope

- **Mode:** Working tree (`--assess-only`)
- **Base commit (verified):** `860765b34119292610c6f2533e889fa02d263682`
- **Merge base:** `860765b34119292610c6f2533e889fa02d263682`
- **Assessed HEAD:** `c6ca1659784a84bbca2632b94d9864ffc37f31e4` (`feat/publish-recovery`)
- **Alignment context:** `plans/261223-1745-publish-recovery/plan.md` and `plans/261223-1745-publish-recovery/phase-04-leftover-folders.md` (task `publish-leftover-folders`)
- **Tracked diff stat:** 6 files changed, 391 insertions(+), 25 deletions(-)
  - `src/distribution/publication-leftovers.ts` (+60, new)
  - `src/distribution/publication-recovery.ts` (+39 / -4)
  - `src/distribution/publication.ts` (+3 / -4)
  - `tests/distribution/publication-kill-helpers.mjs` (+25 / -8)
  - `tests/distribution/publication-kill-home.test.mjs` (+259, new)
  - `tests/distribution/publication-kill-publish.test.mjs` (+6 / -12)
- **Untracked files observed (`git status --short --untracked-files=all`):** `plans/reports/tester-261223-publish-recovery-phase-04.md` (inspected as verification evidence; not part of the branch diff).

## Visual Summary

```mermaid
flowchart LR
  subgraph HomeCommitEnd["Home commit end (publication.ts:334-370)"]
    C1["cleanupReleases()"] --> C2["Filter release-* to known = current ∪ priors"]
    C2 --> C3["Apply 1 / 7d / 512MiB only to known; ignore unknown"]
  end

  subgraph Recovery["Recovery & pre-publish (publication-recovery.ts)"]
    R1["recoverAndMigrate{Home,Project}StateUnlocked()"] --> R2["recoverPublicationUnlocked()"]
    R2 --> R3["finishedRecord() + keptRelease(): honor complete marker's existing retained release"]
    R3 --> R4["clearLeftovers(): skip if journal or .legacy-cleanup.json exists"]
    R4 --> R5["removeEmptyWorkspaces() (publication-leftovers.ts)"]
    R5 --> R6["rmdirSync empty stage/progress/root for unnamed regex matches"]
  end
```

```diff
 src/distribution/
+├── publication-leftovers.ts   # rmdirSync-only empty orphan workspace cleanup (60 lines)
 ├── publication-recovery.ts    # finishedRecord/keptRelease + clearLeftovers hook (+39/-4)
 └── publication.ts             # cleanupReleases ignores unknown release-* folders (+3/-4)
 tests/distribution/
 ├── publication-kill-helpers.mjs      # workspaceFolders, stricter assertNoLeftovers (+25/-8)
+├── publication-kill-home.test.mjs    # 74 home kill, commit-end, unknown & empty tests (+259)
 └── publication-kill-publish.test.mjs # assert stage/-only project orphan cleanup (+6/-12)
```

## Risk Card

**Merge risk: medium**

**Alignment:** good ✅
- Changed files match `phase-04-leftover-folders.md` `allowed_files` 6-for-6 (`git diff --stat 860765b3..c6ca1659`) with zero drive-bys.
- Satisfies all four phase 4 requirements and preserves frozen interfaces: journal/marker/progress/lock formats, CLI payloads/exit codes, `src/index.ts` and `src/distribution/index.ts` exports, phase 1 lock behavior, and phase 2 publish order.

**Impact:** medium 👀
- Touches core release retention (`src/distribution/publication.ts:334-370`), committed-journal finalization (`src/distribution/publication-recovery.ts:1121-1137,1320-1406`), and adds directory removal (`src/distribution/publication-leftovers.ts:1-60`) executed on every `publish --apply` and `recover` across home and project scopes.
- Blast radius is contained: deletion uses `rmdirSync` only on exact 32-hex unnamed directories holding at most empty `stage/` and `progress/` real subdirectories; unknown folders with backups or user files are untouched (`publication.ts:341-342`, `publication-leftovers.ts:11-41`).

**Verification:** decent 👀
- Directly verified `npx tsc --noEmit` (exit 0) and independent tester evidence (`plans/reports/tester-261223-publish-recovery-phase-04.md`): `npm run build` (exit 0), `publication-kill-home.test.mjs` 74/74 pass (4/4 runs; 85 s solo), `publication-kill-publish.test.mjs` 94/94 pass (4/4 runs; 97 s solo), `publication-recovery.test.mjs` 32/32 pass, `npm run test:primitives` 42/42 pass, `npm run test:publication` 585/585 pass (0 skip), and base-SHA failure reproduction (53/66 fail).
- Gaps: `.legacy-cleanup.json` guard is tested for home only (`tests/distribution/publication-kill-home.test.mjs:247-259`), not project (`stateRoot !== projectRoot`); unreachable defense-in-depth journal guard (`publication-recovery.ts:934-936`) has no direct test; full repo `npm test` / `release:check` / `distribute:check` are deferred to phase 7 by plan.

**Rollback cost:** low ✅
- Pure two-way door: no schema, wire, marker, journal, or lock format mutations, and no destructive data migrations.
- Reverting commit `c6ca1659784a84bbca2632b94d9864ffc37f31e4` cleanly restores base behavior without stranding user files or backups.

**Error detection:** decent 👀
- Core recovery and known-release checks fail closed with `ControlPlaneError` (`PATH_UNSAFE` / `RECOVERY_FAILED`) at `publication.ts:343-357` and `publication-recovery.ts:1320-1336`.
- `removeEmptyWorkspaces` (`src/distribution/publication-leftovers.ts:50-59`) wraps all work (including `namedWorkspaces`, `assertNoSymlinkAncestors`, `rmdirSync`, and `syncDirectory`) in a blanket `catch {}` with no diagnostic output, silently hiding unexpected programming or `EIO`/permission failures during empty-orphan cleanup.

## Evidence Table

| Category | Verdict | Evidence Cited |
|---|---|---|
| Alignment | good ✅ | `plans/261223-1745-publish-recovery/phase-04-leftover-folders.md:27-57`; `git diff --stat 860765b3..c6ca1659`; `src/index.ts:1-19`; `src/distribution/index.ts:1-29` |
| Impact | medium 👀 | `src/distribution/publication.ts:334-370`; `src/distribution/publication-recovery.ts:933-1030,1121-1137,1320-1406`; `src/distribution/publication-leftovers.ts:1-60` |
| Verification | decent 👀 | `npx tsc --noEmit` (exit 0); `plans/reports/tester-261223-publish-recovery-phase-04.md` (`npm run build` exit 0, `npm run test:publication` 585/585 exit 0, kill-home 74/74 × 4, kill-publish 94/94 × 4); gap at `tests/distribution/publication-kill-home.test.mjs:247-259` |
| Rollback cost | low ✅ | `git diff 860765b3..c6ca1659`: zero format/schema/migration changes; `rmdirSync`-only empty-folder removal |
| Error detection | decent 👀 | Fail-closed checks in `src/distribution/publication.ts:343-357` and `src/distribution/publication-recovery.ts:1335`; blanket `catch {}` in `src/distribution/publication-leftovers.ts:50-59` |

## Unresolved Questions

- None.
