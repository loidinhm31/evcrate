# Tester report: publish recovery, phase 3 (stuck installs and restartable recovery)

**Head under test:** `1b3cc502e6ab33394471ba211f565a6d23b49449` (branch `feat/publish-recovery`), base `a0ba19d4`. Worktree was clean before and after the run.
**Operation:** `run` (validation only). No source, test, config, plan or doc edits. No publish or recover against the real home or repository.
**Overall:** all commands pass, 0 fail, 0 skip. Several requirement and architecture items are gaps or unverified (listed below).

## 1. Request and authority

- Command file `evc-cmd-test` read; scope is `run` on phase 3 only.
- Procedure read: `~/.claude/skills/test/references/test-principles.md` and `code-validation.md` (the repo path `.claude/skills/test/references/` does not exist; the installed skill was used).
- Temp root: `/var/tmp/evc-tester-hHFgoA` (one `mktemp -d`). Each run had its own TMPDIR and log under it. No ENOSPC anywhere (`/var/tmp` had 979 GB free).
- Node/npm: project scripts only. No install, no manual CLI run.

## 2. Command results (head `1b3cc502`)

| # | Command | Exit | Pass / fail / skip | Wall time | Notes |
|---|---|---|---|---|---|
| 1 | `npm run build` | 0 | n/a | short | `build.log` |
| 2 | `npm run test:primitives` | 0 | 42 / 0 / 0 | 6 s | ran in parallel with #4 to #6 |
| 3a | `node --test tests/distribution/publication-kill-stuck.test.mjs`, run 1, solo | 0 | 73 / 0 / 0 | 63 s | nothing else running |
| 3b | same, run 2 | 0 | 73 / 0 / 0 | 103 s | parallel with other jobs |
| 3c | same, run 3, solo, sampled | 0 | 73 / 0 / 0 | 160 s | peak 4 helper processes (5 descendants incl. test file) |
| 4a | `node --test tests/distribution/publication-kill-recovery.test.mjs`, run 1, solo | 0 | 161 / 0 / 0 | 103 s | nothing else running |
| 4b | same, run 2 | 0 | 161 / 0 / 0 | 190 s | parallel with other jobs |
| 4c | same, run 3, solo, sampled | 0 | 161 / 0 / 0 | 211 s | peak 4 helper processes (5 descendants incl. test file) |
| 5 | `node --test tests/distribution/publication-recovery.test.mjs` | 0 | 32 / 0 / 0 | 65 s | file unchanged in diff |
| 6 | `npm run test:publication` (single npm command) | 0 | 476 / 0 / 0 | 843 s (14.0 min) | ran in parallel with #2 to #5 for its first ~5 min |

- Skipped tests: none in any run (`skipped 0`, `todo 0` in every summary). No test was skipped, so none to name.
- No failures occurred, so no failure text to quote. No retries were needed; no test changed status between runs.
- Duration: the solo stuck run ranged 63 to 160 s, and the solo recovery run 103 to 211 s. The 190 s and 211 s recovery runs exceed the "about 3 minutes" limit. I did not measure machine load, so the cause of the spread is undetermined.

## 3. Implementer claims: confirmed or corrected

- Stuck 73 and recovery 161 pass: **confirmed** (every run).
- "About 170 s each", "one run took 83 s": **partly corrected**. I measured 63 to 160 s (stuck) and 103 to 211 s (recovery). No 83 s run appeared.
- `npm run test:publication` 476 pass, 0 fail, 0 skip: **confirmed**. Duration 843 s, not 20.5 min.
- Sweep counts: **all confirmed** from the step-count diagnostics in the logs:
  - recovery with a moved file: 29
  - copy: 8 steps (7 without hard links); copy of a second version: 5; copy of already-saved content: **0** (see below)
  - move: 5 (4 without hard links); move of a second version: 2; move of already-saved content: 1
  - undo of an upgrade: project 7, home 7; undo of a first publish: project 4, home 4
  - recovery of an undone publish: project 25, home 25; of a finished publish: project 19, home 16
- `publication-recovery.test.mjs`, including line 472: **confirmed unchanged** (`git diff --quiet` on the file reports no change; the file passes 32/32).
- `copyAside` and `before-publish` tested, no source caller until phase 5: **confirmed**. `grep` of `src/` finds `copyAside` and `before-publish` with no callers. `moveAside` and `clearPartialCopy` are called by recovery.

## 4. Sweeps: steps, proof of the kill, assertions after the kill

Every sweep kills the child with a self-kill at a recorded step. `assertKilled` requires `signal === 'SIGKILL'`, so a run that finished normally cannot pass.

| Sweep (test file, line) | Steps | Kill proven by | Asserted after the kill | Matches Implementation Steps |
|---|---|---|---|---|
| Recovery with moved file (stuck:200) | 29 | SIGKILL; no step-description check | second recover ok; published tree = before; saved = one file; person files and leftovers as expected; next publish = after | Step 3/4 |
| Copy (stuck:238, copyAside rows) | 8 / 7 no links / 5 second version | SIGKILL | after kill: every final name holds its expected content (no `.partial` in a final name); second run exit 0; exact tree = one file per content, no `.partial`, mode 0751 kept | Step 3 |
| Move (stuck:238, moveAside rows) | 5 / 4 no links / 2 second version / 1 already saved | SIGKILL | same as copy | Step 3 |
| Undone publish recovery (kill-recovery:91) | 25 project, 25 home | SIGKILL and the stopped step's description equals the reference step | second recover; tree = before; no saved files; next publish works | Step 4 |
| Finished publish recovery (kill-recovery:91) | 19 project, 16 home | same | tree = after; next publish works | Step 4 |
| Recovery with clean-up killed, half-removed workspace (kill-recovery:114) | 4 damage kinds x 2 scopes, plus journal v2/v3 with `promoted` and no `progress/` | kill before workspace removal is the only step left; SIGKILL asserted | roll-back and next publish work | Step 4 |
| Undo before first file (kill-recovery:262) | 7 per scope | SIGKILL (in `killedCase`); no step-description check | recover; tree = before; next publish works | Step 5 |
| Undo of first publish (kill-recovery:282) | 4 per scope | SIGKILL (in `killedCase`) | tree = before, then after; next publish works | Step 5 |

**Notes on the sweeps:**
- The copy sample "of content already saved" has **0** steps. Its only check is the first run's output. This is correct (nothing to write), but it has no kill point.
- The undo sweeps and the copy/move sweeps check SIGKILL only. Only the recovery sweep also checks that the stopped step matches the reference step.

## 5. Kill-points tables B, C, E: mapping

**Table B (recovery killed):**
- Rows 1 to 4, 6 to 12, 15: covered by the recovery sweep (kill-recovery:91). The table numbers 15 steps measured in the old engine, but the new recovery records 25 (project) and 25 (home). Mapping is by behaviour, not by number. **Gap:** the table's step 5 (empty lock) cannot be matched to a recorded step by number. It is covered only if the sweep's 25 recorded steps include that lock step. Not verified.
- Row 13 (marker written, workspace being removed): killBeforeCleanup (kill-recovery:71, used by :114). Covered.
- Row 14 (workspace gone, journal present): covered by the recovery sweep and by :114 "no workspace".

**Table C (installs already stuck):**
- Replaced update, no record: stuck:96 (update, project and home), :118 (publish over), :129 (journal v3), :160 (refusals).
- Placed create, no record: stuck:96 (create); moved to `at-recovery/`, folder mode 0700; :189 (never replaces saved file).
- Temporary record in `progress/`: stuck:96 (delete rows; the fixture renames the record to `.tmp`).
- Empty `publish.lock`: `tests/filesystem/distribution-primitives.test.mjs` line 284 ("an old empty lock is cleared and a fresh one is busy"); 42/42 pass.
- Recovery killed at 13 or 14, promoting marker without journal: kill-recovery:91, :114, :339, :376.
- Home publish failing after writing (`release-*` folders): `publication-kill-home.test.mjs` **does not exist on this branch**. Left to phase 4.
- Person deleted the workspace of an unfinished publish: kill-recovery:232 (update and delete, both scopes).
- Person changed a file meanwhile: Table D, phase 5. No test file exists (`publication-kill-person.test.mjs` absent). Left to phase 5.

**Table E (other harnesses):** `pi` `merge-update` and `merge-create`: stuck:137 (both pass). `vscode` and `omp` kills are in `publication-kill-publish.test.mjs` (phase 2), part of the 476-test suite (pass).

**Table A (publish killed):** outside phase 3; not checked here, except that the suite runs it (pass).

## 6. Requirements, architecture, risk, security, success criteria

**Requirements**
- All rows of B and C work: covered per section 5, except the two gaps above.
- Deleted only when provably evcrate's: covered (stuck:96 create moves, stuck:160 refusals).
- A kill during any copy or move leaves a state the next run finishes: covered (stuck:238, stuck:200).
- Damaged or forged state refused as before: covered (stuck:160; kill-recovery:155, :176, :232, :376).

**Architecture**
- Unrecorded file, four branches: covered (stuck:96 and :160).
- Restore order (remove published file, remove record, rename backup): covered by the recovery sweep.
- Compare again just before removing and renaming: code present (`removeUnchanged`, `publicationNode` check). **Gap:** no test changes a file between the check and the remove.
- Plain rename, not link plus unlink: code present (`renameSync`). **Gap:** no test of the `:1303` refusal path.
- `recovered` folder names (`.99` limit, equal content saved once, refuse links and non-regular files): stuck:311 and :329.
- Move: link, then unlink; rename where links are unsupported: stuck:238 "without hard links" rows (simulated by patching `linkSync` to EPERM; no real non-link filesystem run).
- Copy: exclusive `.partial`, fsync, byte check, final name only when complete: stuck:238, :293 (file changes while saved, refused and kept), :194 (old `.partial` removed).
- Restart (only clean-up left): kill-recovery:176 (exact marker, any field changed refused), :155 (replaced workspace refused in clean-up), :114.
- Undo before first file, journal last: kill-recovery:262 and :282. Code order confirmed in `publication.ts` diff (marker, workspace, journal).
- Refuse `promoting` marker with workspace present: kill-recovery:376.
- v1 marker refused: kill-recovery:376 (third sample).
- Dry run and installed-harness reader still refuse a promoting marker: `publication-installed-targets.test.mjs` lines 162 to 164, passing in the suite.
- Home harness record taken over as it is (must be complete or recovered): **not directly tested**.
- Journal v1 refused by the evidence branch ("without those, refuse as today"): **not tested**.

**Risk assessment**
- A person's file with evcrate's content moved (create, not yet staged): accepted by design; the move path is tested (stuck:96 create).
- Workspace deleted by hand: kill-recovery:232.
- Accepting more states hides tampering: identity check tested (kill-recovery:155); digest check tested (stuck:160 "other backup", "other content").

**Security**
- Recovered folder mode 0700: stuck:96 (create rows, both scopes; checks `0o700`).
- Reject links in its path: stuck:329 (folder link, area link, name link, partial link). Ancestors above the folder are not checked by any test.
- Keep file modes: stuck:238 ("the mode is kept", 0751).

**Success criteria:** every row of B and C is OK except phases 4 and 5; see the gaps in section 5.

## 7. Constraints and source checks

- New source modules: `publication-recovery-evidence.ts` 147 lines; `publication-set-aside.ts` 154 lines. Both under the 200-line limit (the owner's decision applies it to source files only).
- Existing assertions: the test diff removes only helper lines (`runCli` replaced by `runSteps`/`runScript`, one `runLocalBuild` import, one `createHash` line in helpers). No `assert` line removed. In `src/`, the old `assertMarkerMatches` now runs after the previous-marker branch, which returns earlier. That is the relaxation the plan describes, guarded by `isPreviousMarker`.
- Child processes: sampled peak was 4 helper processes plus the test file process in both third solo runs, so each new file stays at or under 4 helper children. Solo run 1 was not sampled.
- Stability: no kill test failed or changed status across 3 runs each. Only the durations varied (section 2).

## 8. Real state folder

- Listing with SHA-256 of `~/.local/state/evcrate` taken before and after the run: 268 entries each. Sorted comparison is identical (same names, sizes, hashes, metadata). The raw listing order differed, from `find` traversal only.
- No change from these runs.

## 9. Tracked files

- `git status --porcelain` at the end: empty before this report was written. This report is the only new file (plans/reports, owned path).

## 10. Denied commands

- A local hook denied two Bash commands with "Access to 'build/' denied". The first named the dependency folder. The second was denied on a pattern I could not identify from its text. I did not retry either command or reword it to get past the hook. I used the Read tool and separate plain commands that name no folder. The denial did not affect any test result. I did not verify the dependency folder directly; the npm scripts ran and passed.

## 11. What could not be checked

- Power-loss durability: kills are SIGKILL at recorded step boundaries. The sweeps test process death, not a crash that loses unflushed data.
- A real filesystem without hard links: simulated by patching `linkSync` in one sample.
- Phases 4 and 5 (home release folders, Table D person changes): their test files are not on this branch.
- Coverage: none configured for these scripts; no coverage figure is reported.
- Mutation spot-checks: not requested; not run.
- Full `npm test`, and other `test:*` groups: outside this scope; not run.
- Concurrency for solo run 1: not sampled. Sampled runs are 3c and 4c only.

## 12. Checklist

- [x] Every command run on head `1b3cc502`, exit code and counts: section 2.
- [x] Acceptance items and constraints of both tasks mapped to tests: sections 4 to 7. Gaps: no journal v1 refusal test; no home-harness restart test; the lock step of table B not matched by number.
- [x] Requirements, architecture, risk, security, success criteria covered or listed as gaps: section 6.
- [x] Each sweep: steps, kill proof, assertions after the kill: section 4.
- [x] Tables B and C mapped or gap-listed; phases 4 and 5 rows named: section 5.
- [x] Implementer claims confirmed or corrected: section 3.
- [x] New test files: at most 4 helper processes at once; durations 63 to 211 s, two recovery runs above "about 3 minutes": section 2 and 7.
- [x] Source line counts: 147 and 154.
- [x] No existing assertion dropped or weakened: section 7.
- [x] No kill test unstable over repeated runs: section 7.
- [x] No change in the real state folder: section 8.
- [x] What could not be checked: section 11.
- [x] Failures quoted, none repaired: no failures occurred.
- [x] Tracked files unchanged: section 9.

## 13. Unresolved questions

- Why did the same solo stuck run take 63 s once and 160 s another time? Machine load was not measured.
- Table B step 5 (empty lock): is it among the 25 recorded recovery steps?
- Should a test check a home harness record that the journal lacks, and a v1 journal in the evidence branch?
