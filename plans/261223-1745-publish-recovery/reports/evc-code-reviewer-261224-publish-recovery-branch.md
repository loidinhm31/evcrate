# Code Review: Whole-Branch Review (`feat/publish-recovery`)

- **Base SHA:** `d7fdcc0f9b4d8fd6f466309eafb4a802ea1fe1fc` (`develop`)
- **Head SHA:** `3d2bfd0ff9165753506ac2530030c4c84a46982f` (`feat/publish-recovery`, 6 commits)
- **Plan:** [plan.md](../261223-1745-publish-recovery/plan.md) (Phases 01–07) & [reference-kill-points.md](../261223-1745-publish-recovery/reference-kill-points.md)
- **Companion Merge-Risk Report:** [merge-risk-261224-publish-recovery-branch.md](./merge-risk-261224-publish-recovery-branch.md)
- **Score:** **9.3 / 10** (Ready for owner merge decision to local `develop`; 0 critical, 0 new warnings, 2 minor new low suggestions)

## 1. Scope & Verification

- **Commits reviewed (`git log --oneline d7fdcc0f..3d2bfd0f`):**
  1. `8fed24227` — Phase 01: atomic lock creation + >60 s empty-lock clearing
  2. `a0ba19d4d` — Phase 02: record-before-replace + delete stage sentinel + skip early project check on unfinished state + kill harness
  3. `860765b34` — Phase 03: stuck-install recovery, restartable recovery (`onlyCleanupLeft`), `restoreNoPromotion` order, journal-less `promoting` marker clear, `recovered` set-aside module
  4. `c6ca16597` — Phase 04: ignore unknown `release-*` folders in `cleanupReleases`, committed-end marker preservation, `rmdirSync`-only empty-workspace cleanup
  5. `029fe6d5f` — Phase 05: keep person-changed/deleted files, save both versions in `recovered`, bounded retries, `publication-file-plan.ts` split, plus R3-W1/R4-W1/R4-S1/R4-S2 fixes
  6. `3d2bfd0ff` — Phase 06: menu prompt text, guide/architecture/changelog docs, `publication-kill-advice.test.mjs`
- **Diff stat (`d7fdcc0f..3d2bfd0f`):** 23 files changed, 4530 insertions(+), 167 deletions(-) (8 `src/` files +722/-112; 3 `docs/` files +90/-3; 12 `tests/` files +3718/-52).
- **Direct verification on `3d2bfd0f`:**
  - `git diff --check d7fdcc0f..3d2bfd0f` → exit 0 (clean)
  - `npm run build` → exit 0 (strict TypeScript compilation clean)
  - `npm run distribute:check` → exit 0 (`ok`)
  - `npm run release:check` → exit 0 (runtime closure valid)
  - `npm run lint` → exit 0 (echo-only per `docs/code-standards.md:11`)
  - `git status --porcelain` → clean tracked tree (only untracked `plans/reports/tester-261224-publish-recovery-phase-07.md` before writing these reports)
  - Source/doc LOC limits: `locking.ts` 199, `publication-file-plan.ts` 143, `publication-leftovers.ts` 71, `publication-recovery-evidence.ts` 107, `publication-set-aside.ts` 200, `recover-flow.ts` 69 (all `<= 200`); `docs/interactive-cli.md` 325, `docs/system-architecture.md` 799, `docs/project-changelog.md` 795 (all `<= 800`).
- **Independent Phase 7 tester evidence ([tester-261224-publish-recovery-phase-07.md](./tester-261224-publish-recovery-phase-07.md)):** all `npm test` suites exit 0 (`test:publication` 1227/0, `test:cli` 345/0 + 1 Windows skip, `test:adapters` 247/0, `test:bots` 130/0, `test:build-generation` 75/0, `test:integration` 51/0 + 1 VS Code CLI skip, `test:primitives` 42/0, `test:registry` 32/0, `test:installer:linux` 28/0, `test:release` 21/0, `test:protocol` 17/0, `test:cutover` 7/0, `test:validation-rollout` 6/0 alone, `test:scopes` 5/0, `test:distribution:rollout` 5/0, `test:vscode-companion` exit 0); real timed kills 24/24 project + 24/24 home; base-stuck recovery + menu + direct `publish --apply` over kills all PASS; real home/state SHA-256 unchanged.
- **Unchecked due to tool-hook boundary:** build-output and dependency directories were not inspected directly via shell commands.

## 2. Show-Me Visual (Cross-Phase Lifecycle)

```mermaid
flowchart TD
  L["P1: locking.ts\nwrite+fsync .tmp -> linkSync -> publish.lock\n(>60s empty lock quarantined)"] --> P0
  P0{"P2: Project early check\nhasUnfinishedPublication?"} -- "No" --> EP["Early preflight (no state created)"]
  P0 -- "Yes (journal or promoting marker)" --> LK["Acquire publish.lock"]
  EP --> LK
  LK --> REC["recoverAndMigrate{Home,Project}StateUnlocked"]
  REC --> J{"Journal exists?"}
  J -- "No" --> CM["P3: clearPromotingMarker\n(v2/v3 only, workspace absent)"] --> MIG["Legacy v1/v2 migration & .legacy-cleanup"]
  J -- "Yes" --> OC{"P3/P5: onlyCleanupLeft?\n(exact recoveredMarker)"}
  OC -- "Yes" --> SFC["P5: saveFilesBeforeCleanup (3x retry)"] --> FR["finishRollback (clearPartialCopy + cleanup)"]
  OC -- "No" --> UB{"P3/P5: undoneBeforeFirstFile?\n(staged or prevMarker+known)"}
  UB -- "Yes" --> SCF["P5: saveChangedFiles"] --> FR
  UB -- "No" --> PF["P5: Pre-check all ops via planFile\n(exit 5 before any mutation)"]
  PF --> SF["P3/P5: settleFile (<=3 attempts)\nkeep -> copyAside+moveAside/copyAside\nset-aside -> moveAside\nrestore -> rm dest, rm progress, rename backup"]
  SF --> CE{"committed?"}
  CE -- "Yes" --> P4C["P4: finishedRecord + keptRelease\nwrite complete marker + cleanup"] --> MIG
  CE -- "No" --> WR["write recoveredMarker"] --> FR
  FR --> MIG --> CL["P4: clearLeftovers -> removeEmptyWorkspaces\n(rmdirSync empty stage/progress only)"]
  CL --> TX["P2: applyTransaction\nstage (empty stage/i for delete) -> stagedSnapshot ->\nwriteProgress -> backup -> rename/unlink -> commit"]
  TX --> CR["P4: cleanupReleases\n(enforce limits on known IDs only;\nleave unknown release-* untouched)"]
  TX -. "pre-promotion error" .-> RNP["P3: restoreNoPromotion\nmarker -> workspace -> journal last"]
```

```text
Cross-phase ownership & invariants (verified end-to-end):
  P1 locking.ts (199 LOC)              -> atomic lock file; .tmp/.stale-* ignored by P4 cleanup/leftovers
  P2 publication.ts (+47/-15)          -> writeProgress before mutate; delete stage/i sentinel; skip early check
  P3 publication-recovery-evidence.ts  -> onlyCleanupLeft, isPreviousMarker, undoneBeforeFirstFile, clearPromotingMarker
  P3/P5 publication-set-aside.ts (200) -> 0700 recovered-<id>/{at-recovery,before-publish}, .partial, link+keepOnly
  P4 publication-leftovers.ts (71)     -> anchored 32-hex regex, rmdirSync-only, gated on no journal/.legacy-cleanup
  P5 publication-file-plan.ts (143)    -> planFile, readable (exit 5), isChangedFile/isCopyable, saveChangedFiles
  P6 recover-flow.ts + 3 docs          -> menu warns on kept edits/deletes & recovered-<id>, docs match code
```

## 3. Overall Cross-Phase Assessment

Across all six commits, the phases fit together cleanly into one coherent transaction and recovery model. No phase contradicts or weakens an earlier phase:
- **Lock + Leftovers + Recovery (P1 + P4):** `.publish.lock.*.tmp` and `.publish.lock.stale-*` are ignored by `cleanupReleases` (`src/distribution/publication.ts:340`) and `removeEmptyWorkspaces` (`src/distribution/publication-leftovers.ts:68`).
- **Record-first + Set-aside + Person files (P2 + P3 + P5):** Every mutating operation records `progress/<i>.json` before touching the destination (`publication.ts:650-653`) and creates an empty `stage/<i>` for deletes (`publication.ts:194-198`) until backup completes (`publication.ts:242-244`). `planFile` (`publication-file-plan.ts:81-97`) uses that exact `stage/<i>` sentinel to distinguish "recorded, not yet replaced/deleted" from "replaced/deleted, backup lost" without changing any wire format.
- **Committed home end + Person files (P4 + P5):** When `cleanupReleases` drops a too-old/oversized `release-NEW` and updates the marker to `OLDER`, killing before `removePath(journal)` still lets `recover` keep `OLDER` (`publication-recovery.ts:1123-1139, 1361, 1461`), preserve a retained release's backups via `copyAside` rather than `moveAside` (`publication-recovery.ts:1269`), and save any post-commit user edit to `at-recovery/` without failing on the missing workspace.
- **Security & data preservation:** All ancestor/symlink guards (`assertNoSymlinkAncestors`, `assertRealDirectory`, `assertRegularFile`, `O_NOFOLLOW`), bounded reads (`MAX_PUBLICATION_FILE_BYTES`, `MAX_PUBLICATION_STATE_BYTES`), `0o700` `recovered` folder creation, mode preservation, `rmdirSync`-only orphan deletion, and scope isolation remain intact. A person's file or old version cannot be silently deleted or overwritten across any cross-phase interaction (outside the explicitly accepted limits on record).

## 4. Findings (New Only — Separated from Points on Record)

### Critical Issues
None.

### Warnings
None.

### Suggestions (Low)

1. **`B-S1` — `clearPromotingMarker` workspace presence check hashes file contents (`INTERNAL_ERROR` exit 6 on >16 MiB / unreadable file)**
   - **Location:** `src/distribution/publication-recovery.ts:1310`
   - **Concrete failure scenario:** When no journal exists and a v2/v3 `promoting` marker is present, line 1310 runs `if (publicationNode(cleared.workspaceRoot).present) fail();`. Unlike `workspacePresent` (`:1066-1075`) or `isPresent` (`publication-file-plan.ts:46-48`), `publicationNode` calls `readBoundedFile` on regular files (`publication-inventory.ts:146`). If someone placed a regular file `> 16 MiB` or `chmod 000` at the exact workspace path (`release-<id>` or `.evcrate-publish-<id>`), `recover` throws raw `RangeError`/`EACCES` → `INTERNAL_ERROR` (exit 6) instead of `RECOVERY_FAILED` (exit 5). No file is mutated or lost.
   - **Recommendation:** Check `assertNoSymlinkAncestors(cleared.workspaceRoot)` + `isPresent(cleared.workspaceRoot)` (or a `lstatSync`-only check) so refusal always exits 5 (`RECOVERY_FAILED`) or 3 (`PATH_UNSAFE` on symlink ancestors).

2. **`B-S2` — `LINK_UNSUPPORTED` errno set duplicated across two modules**
   - **Location:** `src/filesystem/locking.ts:15` and `src/distribution/publication-set-aside.ts:13`
   - **Concrete failure scenario:** Both define `new Set(['EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'ENOSYS'])`. If a future platform/filesystem requires adding another errno (e.g., `EXDEV` or `EMLINK`), updating one file without the other causes inconsistent hard-link fallback behavior between locking and set-aside moves.
   - **Recommendation:** Optional low-priority DRY cleanup: share one constant from `src/filesystem/` if touched later.

## 5. Points on Record (Verified Not Worse & Not Combining into New Failures)

All previously recorded and owner-accepted items from Phases 1–6 (`orca-run-ledger.md`) were re-checked across phase boundaries. None worsened or combined into a new failure:
- **Phase 1:** No-hard-link fallback partial-write leftover (`locking.ts:122-123`); `.tmp` leftover after `SIGKILL`; R1 S1–S4.
- **Phase 2:** Pre-existing POSIX `renameSync` overwrite window (`publication.ts:237-241`, `phase-05:98`); post-loop `assertIntended` error code (`publication.ts:654`); R2 S1–S5.
- **Phase 3:** Four accepted set-aside timing windows (R3-W1 was fixed in Phase 5 at `publication-set-aside.ts:112-141`); R3 W4 (`kill-recovery` duration) and S1–S5.
- **Phase 4:** Kill between first and second home commit marker write leaves older release unnamed (`publication.ts:656-672`, `reference-kill-points.md:27`); `R4-S3` (`namedWorkspaces` `ReadonlySet<unknown>`); `R4-S4` (`publication-recovery.ts` 1472 LOC). (R4-W1, R4-S1, R4-S2 were fixed in Phase 5.)
- **Phase 5:** `R5-2-S1` (`assertRefused` does not pin exit 5 in `kill-person:632-642`), `R5-2-S2` (`isCopyable` returns `false` on non-`ENOENT` `lstatSync`/`accessSync` errors at `publication-file-plan.ts:107`), `R5-2-S3` (`assertKilled` omits last-step check at `kill-helpers.mjs:162`).
- **Phase 6:** Accepted rare limit: older evcrate unrecorded replace + deleted backup silently drops old version (`docs/interactive-cli.md:254-256`); `R6-S2` (doc line counts 799/795); `R6-2-S1..S5` (summary wording omitting 2.1–2.11 `staged` no-identity window, minor `PATH_UNSAFE` doc omissions, menu omitting `before-publish/`, `kill-advice:197` rewrite, schema-1 damaged/backup tests).

## 6. Kill-Point Tables Verification (`plan.md` Goal)

| Table | Goal Holds? | Evidence (`file:line` and/or test name) |
|---|---|---|
| **A. Publish killed** (steps 1–57, project & home, older-build republish, `restoreNoPromotion`) | **YES** | Lock atomic: `locking.ts:112-131` (`distribution-primitives.test.mjs:419-470`). Record-first + delete `stage/<i>`: `publication.ts:194-254,640-653`. Temp `.tmp` skipped: `publication-recovery.ts:479` (`publication-kill-publish.test.mjs:193-212`). Early project check skipped on unfinished state: `publication.ts:860-874` (`publication-kill-publish.test.mjs:153-162`). Home commit end & unknown folders: `publication.ts:334-371`, `publication-recovery.ts:1123-1139,1361,1461`, `publication-leftovers.ts:61-71` (`publication-kill-home.test.mjs:110-155,184-245`). `restoreNoPromotion` order: `publication.ts:505-512` (`publication-kill-recovery.test.mjs:256-306`). Project 63-step sweep + empty-project + direct `publish --apply`: `publication-kill-publish.test.mjs:67-162` + Phase 7 timed kills (48/48). |
| **B. Recovery killed** (steps 1–15, project & home, half-removed/missing workspace) | **YES** | Atomic lock (`locking.ts:112-131`). Exact `recoveredMarker` restart (`onlyCleanupLeft`): `publication-recovery-evidence.ts:21-25`, `publication-recovery.ts:1340-1346`. Safe restore order (rm dest → rm `progress/<i>.json` → rename backup): `publication-recovery.ts:1285-1292`. Full every-step recovery sweeps for undone & finished in both scopes + half-removed/missing workspace + v2/v3 `promoted` fixtures: `publication-kill-recovery.test.mjs:89-151`, `publication-kill-stuck.test.mjs:270-291`, `publication-kill-person.test.mjs:465-503`. |
| **C. Already-stuck installs** (old order update/create/delete, temp record, empty lock, killed recovery, extra `release-*`, deleted workspace) | **YES** | Unrecorded update/create evidence (`stage/` real dir + `stage/<i>` absent): `publication-file-plan.ts:81-89`, `publication-set-aside.ts:150-169` (`publication-kill-stuck.test.mjs:96-160`). Empty lock >60 s: `locking.ts:76-88` (`distribution-primitives.test.mjs:276-288`, Phase 7 row 17). Killed recovery & journal-less `promoting` marker: `publication-recovery-evidence.ts:84-106`, `publication-recovery.ts:1303-1315` (`publication-kill-recovery.test.mjs:113-151,316-399`). Extra `release-*`: `publication.ts:340` (`publication-kill-home.test.mjs:137-155`). Deleted workspace still refused until old files back: `publication-recovery-evidence.ts:65-77` (`publication-kill-recovery.test.mjs:225-248`). |
| **D. Person changed or deleted files** (edits & deletes before/after commit, v2–v4 with workspace identity) | **YES** | `keepsPersonFiles` + `planFile` + `settleFile` + `saveChangedFiles` + `saveFilesBeforeCleanup`: `publication-file-plan.ts:23-143`, `publication-recovery.ts:1258-1294,1344,1364-1370`. All 10 Table D rows + kept home release + double-edit between killed recoveries + mid-recovery edits + bounded 3× retry + refusals: `publication-kill-person.test.mjs:153-770` (553 tests, both scopes). |
| **E. Other harnesses** (`claude`, `vscode`, `omp`, `pi`, plus `codex`, `antigravity`, `copilot`) | **YES** (see caveat in §10) | Engine has zero target-specific branches (`publication.ts`, `publication-recovery.ts`, `publication-file-plan.ts`); `planFile` decides by `before.present` and `mutates` (`action !== 'noop' && action !== 'preserve'`), never by action or target name. Direct kill tests cover `claude`, `vscode`, `omp`, and `pi` (incl. `merge-create`/`merge-update` on `.pi/agent/settings.json` and stuck `pi` settings): `publication-kill-publish.test.mjs:104-162`, `publication-kill-stuck.test.mjs:142-160`, `publication-apply.test.mjs:295-370,464-525`. |

## 7. Older-EVCrate Compatibility Judgment

- **Journal v1 (`<= 2.0`, Home, no workspace identity):** `keepsPersonFiles` returns `false` (`publication-file-plan.ts:23-25`), `onlyCleanupLeft` and `undoneBeforeFirstFile` return `false` (`publication-recovery-evidence.ts:21,66`), and `clearPromotingMarker` returns `null` for v1 markers (`:87`). Legacy strict branch (`publication-recovery.ts:1371-1459`) still recovers unmodified v1 installs and refuses changed files/v1 promoting markers without mutating them (tested in `publication-kill-stuck.test.mjs:211-229`, `publication-kill-recovery.test.mjs:382-391`, `publication-kill-advice.test.mjs:289-359`, and unchanged base test `publication-recovery.test.mjs:472`).
- **Journals v2 & v3 (`2.1–2.11`, Home `combined`/`shared` + Project `harness`):**
  - With `workspace_device !== null`: full stuck-install recovery, restartable recovery, person-file preservation (for `kind === 'file'`; `advisor-controller` directory op retains strict rules at `publication-file-plan.ts:24,132`), and `promoting` marker clearing next to a `complete` `shared` record all work (`publication-kill-stuck.test.mjs:134-140`, `publication-kill-recovery.test.mjs:141-150,350-370`, `publication-kill-person.test.mjs:213-223`, `publication-recovery.test.mjs:1066-1081`).
  - With `workspace_device === null` (`staged` window in `2.1–2.11`): refused cleanly (`PATH_UNSAFE` project, `RECOVERY_FAILED` home on edit); deleting the empty working folder hits `publication-recovery.ts:1358-1360` and recovers cleanly (`publication-kill-advice.test.mjs:315-327`).
- **Pre-fix v4 (`3.0–3.1` base `d7fdcc0f`):**
  - Stuck update/create/delete, half-written `progress/` `.tmp`, empty `publish.lock` (>60 s), extra `release-*` folders with backups, orphan empty workspaces, and old-order `restoreNoPromotion` states all recover cleanly (`publication-kill-stuck.test.mjs`, `publication-kill-home.test.mjs`, `publication-kill-recovery.test.mjs`, `distribution-primitives.test.mjs`, Phase 7 rows 17 & 21).
- **`.legacy-cleanup.json` & v1/v2 marker migration:** `clearLeftovers` (`publication-recovery.ts:911-918`) runs strictly *after* legacy migration/cleanup and aborts if `.legacy-cleanup.json` or `publication-journal.json` exists (`publication-kill-home.test.mjs:247-274`).

## 8. Contradictions, Duplicates & Dead Code Across Phases

- **Contradictions:** None.
- **Dead code / unused exports:** None. Every export of `publication-file-plan.ts` (10), `publication-leftovers.ts` (1), `publication-recovery-evidence.ts` (5), and `publication-set-aside.ts` (6) is imported and invoked by production code; zero `TODO`/`FIXME` comments added.
- **Minor duplicates (non-blocking):**
  - `LINK_UNSUPPORTED` set duplicated in `src/filesystem/locking.ts:15` and `src/distribution/publication-set-aside.ts:13` (`B-S2`).
  - Small 1-line `lstatSync(..., { throwIfNoEntry: false })` wrappers (`isPresent`/`isFolder` in `publication-file-plan.ts:46-51`, `exists` in `publication-set-aside.ts:26`, `isRealDirectory` in `publication-leftovers.ts:30-32`) wrap intentionally different error policies (`readable` vs `guarded` vs `attempt`).
  - Pre-existing (not introduced by this branch): `sameSnapshot` (`publication.ts:91`) vs `sameNode` (`publication-file-plan.ts:15`); identical `if (journal) ... else ...` call in `publication-recovery.ts:925-930,999-1005`.

## 9. Changed Commands, Messages, Exit Codes & Stored Formats vs `plan.md`

| Surface | Diff vs Base `d7fdcc0f` | Matches `plan.md`? |
|---|---|---|
| CLI commands, flags, JSON payloads, public exports (`src/index.ts`, `src/distribution/index.ts`) | **Unchanged** | Yes (frozen) |
| Error codes, categories, messages, exit-code map (`src/errors/control-plane-error.ts`) | **Unchanged** | Yes (frozen) |
| Exit-code outcomes on previously-stuck / person-changed cases | Cases that previously exited 5 (`RECOVERY_FAILED` / `PUBLICATION_FAILED`) now exit 0 and recover (including person-changed/deleted files for v2–v4 with workspace identity, empty locks >60 s, unknown `release-*`, stuck installs, killed recoveries). Refusal cases named in `plan.md` still exit 3/4/5/6 as appropriate. | Yes (`plan.md` Frozen + Decisions 1 & 2) |
| Journal (v1–v4), marker (v1–v3), progress record, lock JSON formats | **Unchanged.** Only write timing changed (`writeProgress` before replacement; empty `stage/<i>` file for deletes until backup rename; `.publish.lock.<pid>.<16hex>.tmp` before `linkSync`). | Yes (`plan.md` Frozen) |
| New on-disk folder created only when saving files | `<project>/.evcrate-recovered-<releaseId>/` and `~/.evcrate/publication/recovered-<releaseId>/` (`0o700`, subdirs `at-recovery/` and `before-publish/`, temporary `.partial` cleared on completion). | Yes (`plan.md` Decision 1, Phase 03/05) |
| Interactive menu pre-confirm prompt (`src/cli/interactive/recover-flow.ts:50-58`) | Replaced "It can fail (exit code 5)" warning with kept-edits, missing-deletes, `recovered-<id>` path, and do-not-commit warning; kept "Stop all agent processes". | Yes (`plan.md` Decision 3, Phase 06) |
| Docs (`docs/interactive-cli.md`, `docs/system-architecture.md`, `docs/project-changelog.md`) | Updated Recover section, refusal table, older-evcrate steps, architecture section 4, and 2026-12-24 changelog entry. | Yes (Phase 06) |

## 10. Judgment of Phase 7 Tester Reported Points (Context Pack)

1. **Empty lock file blocks `recover`/`publish` with `PUBLICATION_FAILED` for 60 seconds:**
   - **Verdict: Expected by design; not a defect.** On HEAD with standard Linux hard links (`locking.ts:112-131`), a kill can no longer create an empty `publish.lock` at all—only `.publish.lock.<pid>.<16hex>.tmp` (ignored by all readers), so recovery is immediate (0 s). The 60 s age threshold (`EMPTY_LOCK_STALE_MS = 60_000`) applies **only** to an empty lock left by an older evcrate (which the Phase 7 tester triggered by killing the *base* build at step 2) or on a no-hard-link filesystem fallback. Because a 0-byte lock has no PID, an age floor is necessary to prevent stealing a live process's just-created lock. Documented in `reference-kill-points.md` (Tables A & C), `phase-01-lock-file.md`, and `docs/interactive-cli.md:211`.
2. **Are `npm run test:publication` (1227/1227) tests strong enough evidence for Tables B, C (most rows), D, and E where Phase 7 tester ran no by-hand check?**
   - **Verdict: Yes, strong enough for merge to `develop`, with two explicit caveats.** The `publication-kill-*.test.mjs` suites do not mock recovery—they spawn the real compiled CLI against real `runLocalBuild` packages on real temp filesystems and send real `SIGKILL` deterministically before *every* mutating `node:fs` syscall across both scopes, which is strictly more exhaustive than random timed kills for Tables B and D.
   - **Caveats to record:** (a) *Table C:* `publication-kill-stuck.test.mjs` builds stuck fixtures by removing/renaming `progress/<i>.json` on HEAD-killed runs (validated against measured old-order disk listings at `:100-108` and corroborated by Phase 7 real base-binary kills at steps 2, 10, 25, 43, though real base-binary `recover` was not run individually on steps 35–38 or 43–44); (b) *Table E:* `claude`, `vscode`, `omp`, and `pi` (incl. merged settings) have real kill tests, while `codex`, `antigravity`, and `copilot` rely on verified engine target-agnosticism (zero target-specific branches in `publication.ts`, `publication-recovery.ts`, `publication-file-plan.ts`).
3. **`test:validation-rollout` EEXIST failure during parallel run (`dist/release/evcrate-v3.1.0-linux-x64.tar.gz`), passed 6/6 alone:**
   - **Verdict: Unrelated to this branch (pre-existing test-isolation race).** Both `tests/distribution/validation-and-rollout.test.mjs:75-87` and `scripts/verify-private-linux-release.cjs:47-61` (invoked by `test:distribution:rollout`) lazily run `scripts/prepare-release-assets.cjs` into the shared directory `dist/release` when absent. Running them in parallel caused concurrent writes to the same archive path (`EEXIST`). This branch modifies none of those files, and `package.json:33` (`npm test`) runs them sequentially with `&&`.

## 11. Reviewed Files

- **Changed source (8):** `src/filesystem/locking.ts`, `src/distribution/publication.ts`, `src/distribution/publication-recovery.ts`, `src/distribution/publication-recovery-evidence.ts`, `src/distribution/publication-set-aside.ts`, `src/distribution/publication-leftovers.ts`, `src/distribution/publication-file-plan.ts`, `src/cli/interactive/recover-flow.ts`
- **Changed docs (3):** `docs/interactive-cli.md`, `docs/system-architecture.md`, `docs/project-changelog.md`
- **Changed/new tests (12):** `tests/filesystem/distribution-primitives.test.mjs`, `tests/cli/interactive-targets.test.mjs`, `tests/distribution/publication-apply.test.mjs`, `tests/distribution/publication-recovery.test.mjs`, `tests/distribution/publication-kill-preload.cjs`, `tests/distribution/publication-kill-helpers.mjs`, `tests/distribution/publication-kill-publish.test.mjs`, `tests/distribution/publication-kill-recovery.test.mjs`, `tests/distribution/publication-kill-stuck.test.mjs`, `tests/distribution/publication-kill-home.test.mjs`, `tests/distribution/publication-kill-person.test.mjs`, `tests/distribution/publication-kill-advice.test.mjs`
- **Supporting files inspected:** `README.md`, `docs/code-standards.md`, `package.json`, `src/index.ts`, `src/distribution/index.ts`, `src/filesystem/index.ts`, `src/errors/control-plane-error.ts`, `src/distribution/publication-inventory.ts`, `src/distribution/publication-plan.ts`, `tests/distribution/validation-and-rollout.test.mjs`, `tests/distribution/private-unpack-rollout.test.mjs`, `scripts/verify-private-linux-release.cjs`, `scripts/prepare-release-assets.cjs`, `plans/261223-1745-publish-recovery/*`, `plans/reports/tester-261224-publish-recovery-phase-07.md`, historical git tags `v2.1.0`/`v2.4.0`/`v2.11.0`/`v3.0.0` & base `d7fdcc0f` `publication-recovery.ts`, plus `/home/loidinh/WS/evcrate/plans/261223-1745-publish-recovery/reports/{orca-run-ledger.md,evc-code-reviewer-261223-publish-recovery-phase-*.md}`.

## 12. Merge Risk Summary & Rollback Impact on New Journals

Full brief: [merge-risk-261224-publish-recovery-branch.md](./merge-risk-261224-publish-recovery-branch.md).

- **Overall merge risk:** **medium**
- **Alignment:** good ✅ | **Impact:** medium 👀 | **Verification:** decent 👀 | **Rollback cost:** low ✅ | **Error detection:** decent 👀
- **Rollback impact on a journal written by the new version:** Because journal (v4), marker (v3), progress, and lock formats are strictly unchanged, rolling back to `d7fdcc0f` is a two-way door for normal completed installs and even for a new-version publish killed mid-promotion after `writeProgress` (`d7fdcc0f:src/distribution/publication-recovery.ts:1325-1350` already recovers recorded-but-not-yet-replaced files and ignores `stage/<i>`). Only if an install is rolled back *while holding* an unfinished journal in one of the narrow new intermediate states—a half-written `.N.json.*.tmp` in `progress/`, a `restoreNoPromotion` kill between restoring the marker and unlinking the journal, a killed recovery past `recoveredMarker` or a `before-publish/` move, or pre-existing unknown `release-*` dirs—will `d7fdcc0f` fail closed with `RECOVERY_FAILED` (exit 5) without losing or mutating user files.

## 13. Unresolved Questions

None.
