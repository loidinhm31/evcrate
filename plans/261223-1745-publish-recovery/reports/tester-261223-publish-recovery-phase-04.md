# Tester report: publish recovery, phase 4 (leftover release folders)

**Head under test:** c6ca1659784a84bbca2632b94d9864ffc37f31e4 (feat/publish-recovery). **Base:** 860765b34119292610c6f2533e889fa02d263682.
**Operation:** `run` (validation only). **Authority:** no edits to product code, tests, config, docs or plans. No commits, no push.
**Procedure loaded:** `test-principles.md`, `code-validation.md` (global test skill; the worktree has no `.claude/skills/test`).

**Overall: PASS for the verification commands. Requirements are met by tests, with four gaps listed below. No test failed on the head.**

## 1. Commands run on the head

| # | Command | Exit | Pass / Fail / Skip | Duration | Notes |
|---|---|---|---|---|---|
| 1 | `npm run build` | 0 | n/a | 2 s | no output |
| 2 | `npm run test:primitives` | 0 | 42 / 0 / 0 | 10 s | ran beside batch |
| 3 | `node --test tests/distribution/publication-kill-home.test.mjs` run A, solo | 0 | 74 / 0 / 0 | 84.7 s | nothing else running |
| 4 | same, run B, beside batch | 0 | 74 / 0 / 0 | 187 s | 4 jobs at once |
| 5 | same, run C, beside batch | 0 | 74 / 0 / 0 | 187 s | 4 jobs at once |
| 6 | same, run D, sampled for child count | 0 | 74 / 0 / 0 | 68 s | |
| 7 | `node --test tests/distribution/publication-kill-publish.test.mjs` run A, solo | 0 | 94 / 0 / 0 | 97.3 s | nothing else running |
| 8 | same, run B, beside batch | 0 | 94 / 0 / 0 | 258 s | 4 jobs at once |
| 9 | same, run C, beside batch | 0 | 94 / 0 / 0 | 258 s | 4 jobs at once |
| 10 | same, run D, sampled for child count | 0 | 94 / 0 / 0 | 138 s | |
| 11 | `node --test tests/distribution/publication-recovery.test.mjs` | 0 | 32 / 0 / 0 | 94 s | ran beside batch |
| 12 | `npm run test:publication` (single command) | 0 | 585 / 0 / 0 | 1138 s (19 min) | ran partly beside the others |

- **Skipped tests:** none in any run. Every summary shows `skipped 0`, `todo 0`, `cancelled 0`. No `.only`, `skip` or `todo` in the three test files.
- **Failures:** none on the head. No ENOSPC, no load-induced failure in any run, so no rerun was needed.
- **Stability:** kill-home passed 4 of 4 runs (74 each). kill-publish passed 4 of 4 runs (94 each).

## 2. Implementer claims: confirmed or corrected

- kill-home 74 tests, 76 s; kill-publish 94 tests, 118 s, run beside it. **Counts confirmed.** Solo durations are 85 s and 97 s. Beside each other they were 187 s and 258 s. Corrected: the timing depends on load.
- `test:publication` as one command: **confirmed**, 585 pass, 0 fail, 0 skipped, exit 0. The script has 18 files (3 named, 14 by glob, plus `shared-json`).
- Kill-home on the base sources: **confirmed**, 66 tests, 13 pass, 53 fail, exit 1. The first failures are in `first upgrade` at `only stage/ made` and `workspace made`. Across the run: 28 × `publish of v2 after recover: exit 5 RECOVERY_FAILED`, 5 × `recover: exit 5 RECOVERY_FAILED`, 4 × `workspace left behind`. Run in a copy (`git checkout` of the two source files at the base SHA, then rebuilt).
- Sweep counts (steps): project upgrade 63 (confirmed from the log; the plan's reference says 57, which is stale). End of a home commit: 8 (older release replaced), 12 (new release too old), 12 (nothing to replace), confirmed. Removal of empty workspaces in a project: 8 `rmdir` steps, confirmed. Home upgrade kill points: 8 for a first upgrade and 8 with a kept older release, confirmed.
- Journal guard has no test of its own: **confirmed** by reading the tests. The reason (recovery always removes the journal first) is the implementer's claim and was not checked further.

## 3. Acceptance items and constraints (task `publish-leftover-folders`)

| Item | Evidence (test, read from code) | Status |
|---|---|---|
| After each home kill point, `recover` and two more publishes exit 0 | `publication-kill-home.test.mjs` `assertRecovers`: `recover` must succeed; then publish v2 and v1, each asserted successful with no leftovers and person files intact | PASS |
| After a kill at each step of the home commit end, the marker names a kept release only if its folder exists; names the older one if it did before the kill | `assertRecovers` lines 91–96: marker names an existing folder; if it named the older one before `recover`, it still does. Sweep runs every step after commit (8/12/12) | PASS (message at line 94 says "forgotten" but asserts "kept"; nit) |
| An install with several unknown release folders publishes with exit 0 and keeps them unchanged | `unknown release folders with backups…` (3 copies with backups, one with `progress/`, one with the person's `notes.md`): publish v2, v1, v1; `files()` compared before/after | PASS |
| Empty orphans (also `stage/` only, or nothing) gone after `recover` or publish, home and project | `empty workspaces are removed`: 4 shapes × 2 scopes × 2 commands; plus the project sweep at the `stage/`-only point | PASS |
| A link or a folder with other content is left alone | `links and folders with anything else…`: symlink root, file, `stage` with a file, `progress/folder`, `backups/`, symlinked `stage`, `stage` as file; resembling names | PASS |
| Constraint: only `rmdir`, never recursive | `publication-leftovers.ts` imports only `rmdirSync`; test above | PASS (code read) |
| Constraint: unknown folder with content never deleted | rmdir fails on content and is caught; the two tests above | PASS |
| Constraint: limits for known releases unchanged | `unknown release folders…` asserts exactly one known release folder kept per publish. Diff of `cleanupReleases` only skips unknown ids | PASS (diff read) |
| Constraint: marker-named folder never touched; nothing while a journal or `.legacy-cleanup.json` exists | `an empty release folder stays while…`: marker-named empty folder and unknown empty folder both kept while `.legacy-cleanup.json` exists; removed after | PARTIAL: legacy guard tested for home only; journal guard untested (gap 1, 2) |

## 4. Requirements, Architecture, Risk, Security, Success Criteria

- **R1 Unknown folders never fail a publish:** PASS. Unknown-folder test; diff removes the `RECOVERY_FAILED` on unknown names in `cleanupReleases`.
- **R2 Unknown folders with content never deleted:** PASS. See above.
- **R3 Installs already in this state work on next publish:** PASS for publish (unknown-folder test runs publish with no prior `recover`). Gap: no fixture built from the old code's real state for the phase-3 stuck cases.
- **R4 Kill at home commit end keeps the older release:** PASS. End-of-commit sweeps, 32 kill points across three scenarios (8, 12, 12).
- **A1 `cleanupReleases` limits only on current and marker-named releases:** PASS (diff, unknown-folder test).
- **A2 End-of-commit rule (keep `retained_release_id` if folder exists, else none; journal value otherwise):** PASS. `new release too old` covers the "none" branch, `older release replaced` the "kept" branch. Code read: `finishedRecord`, `keptRelease`.
- **A3 New module, rmdir only, real directories, exact names:** PASS (60 lines, code read, see link test).
- **A4 Called at end of both recover paths, under lock, only when no journal and no legacy file:** PARTIAL. Called in both (diff). Legacy guard tested for home only; journal guard untested (gap 1, 2). `recover` still reports `none`: PASS (`empty workspaces are removed`, line 188).
- **Risk (unknown folder up to 512 MiB stays):** PASS. Unknown folders stay after publish. Documentation is phase 6, not checked here.
- **Security (exact name patterns, reject links before reading):** PASS for test of links and resembling names (`ID0.bak`, `IDA`, `notes`, symlink root, symlink `stage`). Code: `assertNoSymlinkAncestors`, `lstatSync` checks, anchored regexes.
- **Success criteria (no kill makes a later home publish fail):** PASS for home kill points in the sweeps and the 4 home runs. Project kill points covered by the project sweep, which is in `publication-kill-publish.test.mjs`.

## 5. Sweeps: steps, proof of kill, assertions

Kill mechanism: `EVCRATE_TEST_KILL_AT` preload, child killed with SIGKILL. Each kill test asserts `signal === 'SIGKILL'` (`assertKilled`) and that the last recorded step equals the reference step (`describeStep`). So the kill happened at the intended step.

| Sweep | Steps | After each kill, asserts | Compared with Implementation Steps |
|---|---|---|---|
| Project upgrade (`publication-kill-publish.test.mjs`) | 63 | exact tree before/after, person files, no leftovers (strict for project: no workspace folder at all); `stage/`-only point checked | Step 4 (project orphan, `stage/` between `progress/`) done |
| Home, first upgrade | 8 (`only stage/`, `workspace made`, 4 change points, all replaced, committed) | recover tree, person files, no leftovers, marker/folder check, 2 more publishes | Step 1 done for first upgrade |
| Home, older release replaced | 8 (same points) | as above, plus older release files unchanged when required | Step 1 done |
| Home, end of commit, older kept | 8 (steps after commit) | as above; kept/older marker check at each step | Step 1 done (`publication.ts:655-675`) |
| Home, end of commit, new release too old (shifted clock) | 12 | as above | Step 1 done |
| Home, end of commit, nothing to replace | 12 | as above | Step 1 done |
| Removal of empty workspaces (project) | 8 `rmdir` | second `recover` succeeds; no leftovers | Not in the plan; extra |

**Gap in the home sweep:** the home points start at the update's backup step. Home kills between the journal write and the first file change (plan rows 9–24) are not run in the home file. The project sweep covers them.

## 6. Reference tables

- **Table A, home rows:** orphan `release-<id>` → kill-home `only stage/`, `workspace made` (PASS). Kept older release (45–49, 50–56) → `all replaced`, `committed`, end-of-commit sweep (PASS). Last steps of commit → end-of-commit sweep (PASS). Own backups dropped for age → `new release too old` (PASS). Two `release-<id>` folders → covered by the same. Rows 9–24 at home → not run in the home file (gap 3).
- **Table A rows for project:** orphan workspace (4–8), journal-no-file (9–24), create/update/delete/commit points → project sweep (in `publication-kill-publish.test.mjs`, PASS, run 4 times).
- **Table C rows in phase 4:** "Home publishes that fail after writing" → unknown-folder test and home sweeps (PASS). Other table C rows belong to phase 1–3 (`publication-kill-stuck.test.mjs`, in the glob, PASS in `test:publication`).
- **Phase 5 (rows left to phase 5):** table D (`publication-kill-person.test.mjs`) is not phase 4. It ran inside `test:publication` (PASS), but was not reviewed here.

## 7. Child processes and duration limit

- Sampling of the test file process's direct children (runs D of both files): **max 4**, matching `CHILD_LIMIT = 4`. Limit met.
- Duration against about 3 minutes: solo kill-home 85 s and kill-publish 97 s: within. Beside other jobs: kill-home 187 s, kill-publish 258 s: **over** the limit under load. Runs under load are not a failure, but the timing claim holds only when run alone.

## 8. Diff checks

- No existing assertion removed or weakened in tests. In `publication-kill-helpers.mjs` the old project check (no files inside `.evcrate-publish-*`) is replaced by a stricter check (no workspace folder at all for project). For home, `assertNoLeftovers` now also fails on an empty `release-*` folder. This is stronger. `changePoints` moved, body unchanged.
- Test changes are additive: new `progressFolderStep`, `workspaceFolders`, one new assertion in the publish file.
- Source: `cleanupReleases` no longer fails on unknown names. Other behaviour unchanged except the end-of-commit rule.

## 9. Line counts

- New module `src/distribution/publication-leftovers.ts`: **60 lines**, under the 200 limit.
- Existing sources over 200 (pre-existing, not created here): `publication-recovery.ts` 1376 at base, 1411 at head (+35). `publication.ts` 988 at base, 987 at head.

## 10. State folder and tracked files

- `~/.local/state/evcrate`: 93 entries, sha256 list and tree before and after all runs: **identical**. Listing is read-only.
- `git status --porcelain` on the worktree after all runs: **empty**. No tracked file changed. The only new file is this report.
- **Incident, corrected:** a copy of the worktree (in the temp folder) ran `git checkout <base> -- <two source files>`. The copy shares the worktree index with this worktree, so the index showed two staged files. Fixed with `git reset -q -- <the two files>` (index only, no file content touched). `git status` is now clean and `git diff --cached` is empty.

## 11. Gaps (not checked by tests on this head)

1. The journal guard in `clearLeftovers` (no leftover removal while `publication-journal.json` exists) has no test, on home or project.
2. The `.legacy-cleanup.json` guard is tested for home only, not project.
3. Home kill points between journal write and first file change (plan rows 9–24) are not run in the home file. Only the project sweep covers them.
4. Phase 3 stuck-install states created by the old code were not rebuilt for this phase; R3 is covered only by a fresh install that already has unknown folders.
5. Load timing: publish test 258 s under load, over the 3-minute guide.
6. Nit: `publication-kill-home.test.mjs:94` message "the older release is forgotten" does not match its assertion (it asserts the older release is kept).

## 12. What could not be checked

- Real Orca bot home, real `~/.evcrate`, and the real repository state: not touched by design. The state folder check above covers only `~/.local/state/evcrate`.
- Phase 5 and 6 items, and phases 1–3 beyond what `test:publication` runs.
- Mutation checks of the new guards: not requested, not run.
- Windows and other platforms: not run.

## 13. Unresolved questions

- Should gap 1 (journal guard) get a test, or is it defensive code that is unreachable after a successful recovery? That decides whether a test is needed.
- Should the 3-minute limit apply only to solo runs?

## Cleanup

- Temp folder `/var/tmp/evc-tester-pblpV2` (logs, base copy) is deleted at the end of the run. Also left behind: `/var/tmp/evc-tester-current.txt`, a one-line file I wrote holding the folder path. It is outside the folder and was not deleted.
