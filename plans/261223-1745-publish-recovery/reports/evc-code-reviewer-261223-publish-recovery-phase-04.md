# Code Review: Publish Recovery Phase 4 (Leftover Release Folders)

- **Head SHA:** `c6ca1659784a84bbca2632b94d9864ffc37f31e4` (`feat/publish-recovery`)
- **Base SHA:** `860765b34119292610c6f2533e889fa02d263682`
- **Plan / Phase:** `plans/261223-1745-publish-recovery/phase-04-leftover-folders.md` (task `publish-leftover-folders`)
- **Merge Risk Report:** `plans/reports/merge-risk-261223-publish-recovery-phase-04.md`
- **Score:** **9 / 10**

## Scope

### Reviewed files (diff: 6 files, +391 / -25)

- `src/distribution/publication-leftovers.ts` (new, 60 lines)
- `src/distribution/publication-recovery.ts` (modified, +39 / -4, 1411 lines)
- `src/distribution/publication.ts` (modified, +3 / -4, 987 lines)
- `tests/distribution/publication-kill-helpers.mjs` (modified, +25 / -8, 369 lines)
- `tests/distribution/publication-kill-home.test.mjs` (new, 259 lines)
- `tests/distribution/publication-kill-publish.test.mjs` (modified, +6 / -12, 226 lines)

### Supporting files inspected

- `src/index.ts`, `src/distribution/index.ts` (frozen package exports verified unchanged)
- `src/distribution/publication-inventory.ts`, `src/distribution/publication-recovery-evidence.ts`, `src/distribution/publication-set-aside.ts`
- `src/filesystem/atomic.ts`, `src/filesystem/paths.ts`, `src/filesystem/locking.ts`
- `tests/distribution/publication-kill-preload.cjs`
- `plans/261223-1745-publish-recovery/plan.md`, `phase-04-leftover-folders.md`, `reference-kill-points.md`
- `plans/reports/tester-261223-publish-recovery-phase-04.md`, `docs/code-standards.md`, `README.md`

### Verification evidence

- `git diff --stat 860765b34119292610c6f2533e889fa02d263682 c6ca1659784a84bbca2632b94d9864ffc37f31e4` (exit 0): 6 files, exact match to `phase-04-leftover-folders.md` `allowed_files`.
- `npx tsc --noEmit` (exit 0): zero TypeScript errors.
- Independent tester report (`plans/reports/tester-261223-publish-recovery-phase-04.md`): `npm run build` exit 0; `publication-kill-home.test.mjs` 74/74 pass (4/4 runs, 85 s solo); `publication-kill-publish.test.mjs` 94/94 pass (4/4 runs, 97 s solo); `publication-recovery.test.mjs` 32/32 pass; `npm run test:primitives` 42/42 pass; `npm run test:publication` 585/585 pass, 0 skip; base-SHA repro failed 53/66 on `publication-kill-home.test.mjs`.

## Overall Assessment

Clean, minimal, well-tested implementation. All phase 4 requirements and frozen interfaces hold: unknown `release-*` folders with backups or user content are left untouched and no longer break future home publishes; committed-commit recovery preserves a newer complete marker's retained release when its folder exists and drops dangling pointers when gone; empty orphan workspaces (`stage/` and/or `progress/` only) are removed solely with `rmdirSync` after symlink and marker-name checks. Zero critical issues, zero data-loss paths, 1 warning (blanket `catch {}` in leftover cleanup), and 4 low-priority suggestions.

## Visual Summary

```mermaid
flowchart TD
  A["publishApply / recoverPublication (under publish.lock)"] --> B["recoverAndMigrate{Home,Project}StateUnlocked()"]
  B --> C["recoverPublicationUnlocked()"]
  C --> D{"committed journal & complete marker for same release?"}
  D -- "yes: finishedRecord()" --> E["allow missing workspace; keptRelease() checks release-id real dir"]
  D -- "no" --> F["existing journal.retained_release_id & workspace rules"]
  E --> G["writeReleaseMarker() + cleanup() removes journal"]
  F --> G
  G --> H["legacy marker migration / retryLegacyCleanup()"]
  H --> I["clearLeftovers(): skip if journal or .legacy-cleanup.json exists"]
  I --> J["removeEmptyWorkspaces(): anchored regex, skip marker names, rmdirSync empty stage/progress/root"]
  A -. "home publish commit end" .-> K["cleanupReleases(): enforce 1/7d/512MiB only on current + marker priors; ignore unknown release-*"]
```

```text
cleanupReleases() [publication.ts:334]
  known = Set([current, ...priors])
  for name of readdirSync(stateRoot):
    skip unless name starts with "release-" && name !== "release-marker.json" && known.has(id)
  enforce 1 release / 7 days / 512 MiB on known candidates only

recoverAndMigrate{Home,Project}StateUnlocked() [publication-recovery.ts:941,1005]
  ├── recoverPublicationUnlocked()
  │     ├── finished = finishedRecord(journal, currentMarker)
  │     ├── allow !transactionPresent when committed && finished !== null
  │     └── committed: retained = finished ? keptRelease(stateRoot, finished) : journal.retained_release_id
  ├── migrate / retryLegacyCleanup
  └── clearLeftovers(stateRoot, workspaceParent, scope)
        ├── abort if publication-journal.json or .legacy-cleanup.json exists (lstatSync)
        └── removeEmptyWorkspaces(workspaceParent, scope, currentMarker) [publication-leftovers.ts:48]
              ├── assertNoSymlinkAncestors(root); exclude namedWorkspaces(marker)
              └── for exact regex match: rmdirSync(stage/progress if empty real dirs) -> rmdirSync(root) -> syncDirectory(root)
```

## Critical Issues

None.

## Warnings

1. **R4-W1 — Blanket `catch {}` in `removeEmptyWorkspaces` masks non-filesystem and I/O errors**
   - **Location:** `src/distribution/publication-leftovers.ts:50-59`
   - **Failure scenario:** `attempt()` catches every thrown value across `assertNoSymlinkAncestors`, `namedWorkspaces`, `readdirSync`, `removeEmptyWorkspace`, and `syncDirectory`. If a future marker schema refactor causes `publicationMarkerRecord` inside `namedWorkspaces(marker)` (`:24`) to throw, or if `syncDirectory(root)` (`:59`) fails with `EIO`, the error is swallowed with zero diagnostic and leftover cleanup silently stops working in production. Likewise, a persistent permission problem (e.g., a root-owned empty `.evcrate-publish-<id>` in a project) stays on disk indefinitely while `recover` exits 0 with `action: 'none'`.
   - **Recommended fix:** Keep non-fatal handling for expected per-candidate filesystem cleanup errors (`ENOENT`, `ENOTEMPTY`, `EEXIST`, `EACCES`, `EPERM`, `EBUSY`, `EROFS`, `ENOTDIR`), but compute `namedWorkspaces(marker)` outside `attempt()` (since `marker` was already validated by `readOptionalPublicationMarker`) and restrict `attempt()` to expected `ErrnoException` codes rather than swallowing programming errors.

## Suggestions

1. **R4-S1 — Project-scope `.legacy-cleanup.json` guard untested**
   - **Location:** `tests/distribution/publication-kill-home.test.mjs:247-259` (guard at `src/distribution/publication-recovery.ts:933-940`, project call at `:1030`)
   - **Failure scenario:** In home scope `stateRoot === workspaceParent`, whereas in project scope `stateRoot` (`project-publication/<id>`) differs from `workspaceParent` (`projectRoot`). If a refactor swapped `stateRoot` and `projectRoot` in `clearLeftovers(stateRoot, projectRoot, 'project')` or checked `.legacy-cleanup.json` under `workspaceParent`, home-only coverage would miss the regression and project leftover cleanup could delete an empty workspace while `.legacy-cleanup.json` is still pending.
   - **Recommended fix:** Parameterize the `.legacy-cleanup.json` test over `['home', 'project']` (placing `.legacy-cleanup.json` next to `markerPath(item)`).

2. **R4-S2 — Unwrapped `lstatSync` error in `keptRelease` maps to `INTERNAL_ERROR` instead of `RECOVERY_FAILED`**
   - **Location:** `src/distribution/publication-recovery.ts:1132-1137`
   - **Failure scenario:** If `lstatSync(join(resolve(stateRoot), 'release-' + id), { throwIfNoEntry: false })` encounters a non-ENOENT error (e.g., transient `EACCES`/`EIO`), it throws a raw `ErrnoException` rather than `ControlPlaneError('RECOVERY_FAILED')`, causing the CLI boundary to report `INTERNAL_ERROR` (exit 6) instead of `RECOVERY_FAILED` (exit 5).
   - **Recommended fix:** Wrap `lstatSync` in a small `try/catch` that calls `fail('RECOVERY_FAILED')`, matching `workspacePresent` (`:1070-1079`).

3. **R4-S3 — `namedWorkspaces` inserts `undefined` and `'release-null'` into `ReadonlySet<unknown>`**
   - **Location:** `src/distribution/publication-leftovers.ts:23-28`
   - **Failure scenario:** When `record.workspace_name` is `undefined` (v1 home marker) or `record.retained_release_id` is `null`, template interpolation yields `'release-null'` / `'.evcrate-publish-null'` and `undefined` in `Set<unknown>`. Harmless today because `WORKSPACE_NAMES` requires 32 hex chars, but weak typing (`ReadonlySet<unknown>`) prevents TypeScript from catching field-name typos.
   - **Recommended fix:** Filter to `typeof id === 'string'` and return `ReadonlySet<string>`.

4. **R4-S4 — Pre-existing 200-line source limit exceeded in `publication-recovery.ts` (and test duration under parallel load)**
   - **Location:** `src/distribution/publication-recovery.ts:1-1411` (+35 lines from 1376); `tests/distribution/publication-kill-home.test.mjs:109-135`
   - **Failure scenario:** Continued growth of `publication-recovery.ts` increases review and maintenance cost; adding 74 kill-home tests (~85 s solo, 187 s under 4-job load) pushes `npm run test:publication` further past 10+ minutes.
   - **Recommended fix:** Out of phase 4 scope (new module `publication-leftovers.ts` is cleanly 60 lines). Track splitting `publication-recovery.ts` in a dedicated refactor and watch cumulative `test:publication` runtime in phase 7.

## Judgment of Reported Points (Context Pack)

| # | Source | Point | Judgment | Evidence & Rationale |
|---|---|---|---|---|
| 1 | Implementer | Journal guard has no test because recovery always removes the journal before `clearLeftovers`. | **Dismissed (reason holds)** | `clearLeftovers` (`src/distribution/publication-recovery.ts:933-940`) is private and called only at `:964` and `:1030` after `recoverPublicationUnlocked` returns normally. Every non-throwing path in `recoverPublicationUnlocked` (`:1255-1410`) either observed `ENOENT` in `readPublicationJournal` (`:575`) or unlinked `publication-journal.json` in `cleanup` (`:1054-1062`) via `:1316`, `:1327`, `:1333`, `:1406`, or `:1409`. The journal check is unreachable defense-in-depth under the publish lock without fault injection between `cleanup` and `clearLeftovers`. |
| 2 | Implementer | An error in `publication-leftovers.ts` never fails the command; can it hide a problem? | **Warning (`R4-W1`)** | Not failing `publish`/`recover` on expected fs cleanup errors (`ENOENT`/`ENOTEMPTY`/`EACCES`/`EBUSY`) is right—failing would violate phase 4's availability goal without protecting user data. However, the blanket `catch {}` at `publication-leftovers.ts:50-59` also hides programming bugs (`namedWorkspaces`), `syncDirectory` `EIO`, and persistent undeletable empty project folders with zero diagnostic. |
| 3 | Implementer | Kill before the second marker write leaves the older release unnamed on disk as an unknown folder. | **Dismissed (accepted limit)** | Between `publication.ts:655` (1st `writeRelease`, drops `older`) and `:669` (2nd `writeRelease`, restores `older`), `publication-journal.json` does not carry `previousMarker`'s `retained_release_id` (format frozen by `plan.md`). Documented in `reference-kill-points.md:27` and plan Risk Assessment; older backups stay intact and future publishes succeed. |
| 4 | Implementer | `publication-recovery.ts` grew 1376 → 1411 lines (>200 limit, no split in plan). | **Suggestion (`R4-S4`)** | Pre-existing tech debt outside phase 4 `allowed_files`. New code was properly isolated in `publication-leftovers.ts` (60 lines); only +35 integration lines were added to `publication-recovery.ts`. |
| 5 | Tester | `.legacy-cleanup.json` guard tested for home only, not project. | **Suggestion (`R4-S1`)** | Both scopes share `clearLeftovers` (`publication-recovery.ts:933-940`), so risk is low, but home masks `stateRoot` vs `workspaceParent` equality (`stateRoot === workspaceParent` in home vs `stateRoot !== projectRoot` in project). Cheap to cover both. |
| 6 | Tester | Home kills between journal write and first file change (Table A rows 9–24) run for project only. | **Dismissed** | Matches `phase-04-leftover-folders.md:39` and `reference-kill-points.md:14` (assigned to project `Sweep`). Home rollback leaving an older release as an unknown folder is already exercised across all 5 pre-commit rollback points in `older release replaced` (`publication-kill-home.test.mjs:110-121`). |
| 7 | Tester | Message at `publication-kill-home.test.mjs:94` does not match its assertion. | **Dismissed** | In `node:assert`, the 3rd arg of `assert.equal(kept, older, 'the older release is forgotten')` is the *failure* message printed when `kept !== older`. Matches `:92` (`'the marker names a folder that is gone'`), `publication-kill-helpers.mjs:215`, and `publication-kill-publish.test.mjs:57`. (Trivial style inconsistency with invariant-phrased messages at `:64` and `:105`.) |
| 8 | Tester | Under load `publication-kill-publish.test.mjs` took 258 s and `publication-kill-home.test.mjs` 187 s vs ~3 min guide (solo: 97 s, 85 s). | **Suggestion (`R4-S4`)** | `package.json:27` runs `test:publication` with `--test-concurrency=1` (sequentially), where solo runtimes (97 s, 85 s) are well under ~180 s and `CHILD_LIMIT = 4` holds. Contention numbers came from running 4 heavy suites in parallel. Keep watching cumulative `test:publication` duration in phases 5–7. |

## Positive Observations

- Strict safety invariants in `publication-leftovers.ts`: anchored 32-hex regexes, `assertNoSymlinkAncestors`, `lstatSync` real-directory checks on root and children, all-or-nothing emptiness validation before any `rmdirSync`, and zero recursive deletion.
- Clean reuse of `publicationMarkerRecord`, `assertNoSymlinkAncestors`, `syncDirectory`, and `readOptionalPublicationMarker` (DRY, KISS, YAGNI).
- Strong kill-test rigor in `publication-kill-home.test.mjs`: verifies `SIGKILL` and exact target step (`describeStep`), covers all 32 end-of-commit kill steps across 3 scenarios (including shifted clock via `LATER` + `utimesSync`), tests symlink escapes/partial emptiness/near-miss names, and kills empty-workspace cleanup at every `rmdir` step.
- Stricter `assertNoLeftovers` in `publication-kill-helpers.mjs:207-216` strengthens project and home guarantees without weakening any existing check.

## Merge Risk Summary

See full assessment in `plans/reports/merge-risk-261223-publish-recovery-phase-04.md`:
- **Overall merge risk:** `medium`
- **Alignment:** `good ✅` | **Impact:** `medium 👀` | **Verification:** `decent 👀` | **Rollback cost:** `low ✅` | **Error detection:** `decent 👀`

## Unresolved Questions

- None.
