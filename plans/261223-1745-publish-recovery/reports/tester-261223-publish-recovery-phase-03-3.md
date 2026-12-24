# Tester report, round 3: publish recovery phase 3 after fixes R2-W1 and R2-S1

**Head:** 860765b3 (feat/publish-recovery). **Base:** a0ba19d4. **Fix range:** 5122ca19..860765b3 (2 files: `publication-set-aside.ts`, `publication-kill-stuck.test.mjs`).
**Overall:** all commands exit 0, 0 fail, 0 skip. R2-W1 and R2-S1 have passing tests that exercise them by code reading. Not mutation-tested (product edits out of scope). Gaps listed in section 6.

## 1. Request and authority
- Operation `run`, scope as in spec. Procedure read: `~/.claude/skills/test/references/{test-principles,code-validation}.md` (repo `.claude/skills/test/` absent in this worktree).
- No product, test, config, plan or doc edits. No publish or recover against real homes; every CLI run is a test-suite child with its own `TMPDIR`, `EVCRATE_HOME`, `EVCRATE_STATE_HOME` under `/var/tmp/evc-tester-gnjGH1` (deleted at the end).
- Real state folder `~/.local/state/evcrate`: 93 files, sha256 listing identical before and after (`cmp` silent).

## 2. Command results (head 860765b3)

| # | Command | Exit | Pass / fail / skip | Duration | Note |
|---|---|---|---|---|---|
| 1 | `npm run build` | 0 | n/a | short | solo, first |
| 2 | `npm run test:primitives` | 0 | 42 / 0 / 0 | 15.7 s | phase A, with 4 others |
| 3 | `node --test tests/distribution/publication-kill-stuck.test.mjs` run 1 | 0 | 108 / 0 / 0 | 168 s | phase A, under load; peak 4 helpers |
| 3 | same, run 2 | 0 | 108 / 0 / 0 | 119 s | solo; peak 4 helpers |
| 3 | same, run 3 | 0 | 108 / 0 / 0 | 136 s | with kill run 3; peak 4 helpers |
| 4 | `node --test tests/distribution/publication-kill-recovery.test.mjs` run 1 | 0 | 161 / 0 / 0 | 275 s | phase A, under load; peak 4 helpers |
| 4 | same, run 2 | 0 | 161 / 0 / 0 | 200 s | solo; peak 4 helpers |
| 4 | same, run 3 | 0 | 161 / 0 / 0 | 213 s | with stuck run 3; peak 4 helpers |
| 5 | `node --test tests/distribution/publication-recovery.test.mjs` | 0 | 32 / 0 / 0 | 86 s | phase A |
| 6 | `npm run test:publication` (single npm command) | 0 | 511 / 0 / 0 | 1356 s | overlapped phase A for its first ~275 s |
| 7 | state folder listing, before and after | n/a | identical | n/a | 93 entries |
| 8 | `git status --porcelain` before and after | 0 | empty both times | n/a | |

- Skipped tests: none in any run (`skipped 0`, `todo 0` in every summary). None to name.
- Failed names: none. No retries. No ENOSPC in any log.
- Stability: all three runs of each kill file: identical counts (108 and 161).
- Solo runs: stuck run 2 (119 s) and kill-recovery run 2 (200 s) ran with nothing else running. The three runs of each file are: one under load (phase A), one solo, one alongside the other kill file.

## 3. Implementer claims: confirmed or corrected
- "Stuck file with `publication-recovery.test.mjs`: 140 pass": **confirmed as a sum**, 108 + 32 = 140 (two files, two runs).
- "`publication-kill-recovery.test.mjs`: 161 pass, 232 s under load": 161 **confirmed**. Durations were 275 s under load, 200 s solo, 213 s in parallel. **Corrected:** 232 s was not reproduced.
- "`npm run test:publication`: 511 pass, 0 fail, 0 skip, 1009 s": 511 / 0 / 0 **confirmed**. Duration **corrected** to 1356 s (22.6 min); it overlapped four other runs for its first ~275 s.
- Three new tests exist and pass: **confirmed** (section 4.2, lines 427, 466, 479).
- "Number of steps in kill sweeps did not change": **confirmed** against round 2 counts (section 4.3). Round 2 report (5122ca19) gave the same numbers.

## 4. Fix mapping (R2-W1, R2-S1), from the test code

Fix diff in source (`publication-set-aside.ts`, `place`):
- R2-W1: `catch` branch now runs `if (hashOf(source) !== hash) fail();` before `renameSync(source, target)`. A folder at `source` makes `hashOf` throw (not a regular file) before any rename.
- R2-S1: `keepOnly(source, target, hash)` runs before `syncDirectory` and again after it. A wrong file is taken back (`takeBack`) and the move is refused.

### 4.1 R2-W1: test `what takes the place of a file while it is linked never leaves that place` (`publication-kill-stuck.test.mjs:427`)
- How the change is made: `changeDuring` injects code into the moving child through the preload. Sample "a folder": `rmSync` + `mkdirSync` on `source` at the `link` step (`actionAt`, a static step found in a reference run). Samples "a folder, without hard links" and "an edit, without hard links": `linkSync` is stubbed to throw `EPERM` (the code the fix's branch handles) and the change runs at the first `linkSync` call, when the saved file is absent. So the change happens at the intended moment, before the placement.
- Assertions: exit 1; stderr `RECOVERY_FAILED|PATH_UNSAFE`; the person's folder or edited file stays at `source`; the `recovered` folder is empty; the list of `rename`/`unlink` steps taken is `[]`. Then a kill at each such step (none in the passing case).
- Without the fix: for all three samples the old `catch` calls `renameSync(source, target)` (EPERM from a directory, or stubbed EPERM). The `rename` step is recorded, so `assert.deepEqual(moves, [])` fails. Judged by code reading. Not run.
- Passed in all 4 runs (3 kill-stuck runs and the `test:publication` run).

### 4.2 R2-S1: test `an edit while the folder is synced to disk stays in its place` (`:466`)
- How the change is made: `changeDuring(..., 'fsyncSync', edit, saved=true, '')` runs the edit (`writeFileSync(source, 'changed meanwhile')`) at the first `fsyncSync` call while the saved file exists, that is inside `syncDirectory(dirname(target))`. Live binding is patched by `syncBuiltinESMExports`. The child env does not carry `NODE_TEST_CONTEXT` (`runNode` env is explicit), so `shouldSync()` is true and the hook fires. The test would otherwise see exit 0 and fail its `code === 1` assertion; it passes, so the hook fired.
- Because `source` and `target` share an inode after the link, the edit also changes `target`. The second `keepOnly` then fails, `takeBack` unlinks `target`, and the move is refused. Assertions: edited content at `source`; exit 1; `RECOVERY_FAILED`; `recovered` folder empty; a later try saves the edited content.
- Without the R2-S1 check: `sameFile(source, target)` is true, `unlinkSync(source)` runs, and `readFileSync(item.source)` throws `ENOENT`. Judged by code reading. Not run.
- Passed in all 4 runs.

### 4.3 Test `a wrong file is taken back before the folder is synced to disk` (`:479`)
- Change: `writeFileSync(source, 'changed meanwhile')` at the `link` step, so the link points at the wrong content; the `fsyncSync` hook carries `SIGKILL`.
- Result: the first `keepOnly` takes the wrong file back before any sync, so the kill never runs. `assert.equal(result.signal, null)` guards that.
- It protects the first check (existing W2 behaviour), not the R2-S1 second check. It would fail without the first check, because the sync would run and the kill would hit (signal `SIGKILL`). Judged by code reading.

### 4.4 Test-file change check
- Removed test lines in the fix range: only the `script` helper move to `moveScript` and the `if (!holds)` block moved into `keepOnly`. **No `assert` line removed or weakened** (diff check: `git diff 5122ca19..860765b3 | grep '^-'`).
- `publication-recovery.test.mjs`: 0 diff lines from base to head (unchanged; line 472 untouched).

## 5. Requirements, acceptance and sweeps (carried forward; fix did not touch these)

Round 2 mapping (`tester-261223-publish-recovery-phase-03-2.md` sections 4.1–4.5) is cited, not repeated. Checked again this round: the test titles are present, and each file passed in all runs.

- `recover-stuck-installs` acceptance (update, create, delete in project and home; pi merge settings; journal v3; refusals; moved file kept; kill at any copy/move step): tests at `stuck:97, :119, :130, :138, :161, :190, :211, :237, :248, :295, :345, :362`. Passed.
- `recovery-restartable` acceptance (kill at any recovery step; half-removed workspace, journal v2 with promoted; replaced workspace refused; exact marker only; deleted workspace; undo killed at every step; promoting marker without journal): `kill-recovery:91, :114, :155, :176, :232, :262, :282, :339, :376`. Passed.
- Constraint "remove the journal last in every path": indirect only (sweeps assert the final tree). Partial.
- Constraint "restart never applies to a committed journal": `kill-recovery:176` (committed case). Passed.

### 5.1 Sweeps: steps, kill proof, assertions after each kill

| Sweep (file, line) | Steps this run | Kill proof | Asserted after each kill |
|---|---|---|---|
| Recovery of undone publish, project/home (`kill-recovery:91`) | 25 / 25 | SIGKILL and the stopped step equals the reference step (round 2 §4.3) | second recover exit 0; tree equals before; no saved files; next publish works |
| Recovery of finished publish (`:91`) | 19 / 16 | same | tree equals after |
| Recovery with moved file (`stuck:248`) | 29 | SIGKILL (round 2 §4.3) | second recover; tree equals before; saved file equals new content |
| Copy (`stuck:295`) | 8 / 7 no links / 5 second version / 0 already saved | SIGKILL | every final name holds expected content; second run exit 0; one file per content; mode 0751 kept |
| Move (`stuck:295`) | 5 / 4 no links / 2 second version / 1 already saved | SIGKILL | same; source gone |
| Undo before first file (`kill-recovery:262`) | 7 project / 7 home | SIGKILL | recover exit 0; tree equals before |
| First publish undo (`:282`) | 4 / 4 | SIGKILL | tree equals before, then after |

Compared with Implementation Steps: 1 (fixtures) covered by `stuck:97–161`; 2 (modules called from loop) covered, modules 147 and 194 lines; 3 (copy/move kill sweep) covered by `stuck:295`; 4 (recovery sweep, half workspace, v2 promoted) covered by `kill-recovery:91, :114`; 5 (undo before first file) covered by `:262, :282`; 6 (promoting marker without journal) covered by `:339, :376`.
- Kill proof for copy/move and undo sweeps: SIGKILL only (`assertKilled`), not step identity. Stated in round 2 §4.3. Not re-read this round.
- Child-process limit: sampled this round. Peak helper children (descendants of the `node --test` root at depth ≥2, i.e. the test-file child's children) = **4** in every sampled kill-file run (stuck 1/2/3, kill-recovery 1/2/3). Limit 4: **met**.

### 5.2 Tables B and C (kill-points reference)
- B rows 1–4, 6–12, 15: `kill-recovery:91` (step count 25 vs table's 15 is the new engine; mapping by behaviour). Passed.
- B row 5 (empty lock): cannot occur after phase 1 (table says so). Covered only by `distribution-primitives.test.mjs:284` (in `test:primitives`, 42/42 pass). **Gap:** not matched to a recorded step.
- B rows 13, 14: `kill-recovery:114`, `:339`. Passed.
- C replaced update, placed create (moved), temporary record, recovery killed at 13/14, promoting marker, person deleted workspace: `stuck:97–161`, `:211`, `kill-recovery:114, :232, :339`. Passed.
- C home publishes that fail after writing: `publication-kill-home.test.mjs` is **not on this branch** (`git ls-files tests/distribution` confirms). Left to phase 4.
- D (person changed files): `publication-kill-person.test.mjs` is **not on this branch**. Left to phase 5.
- E (pi merge-create / merge-update): `stuck:138`. Passed.

## 6. Requirements, architecture, risk, security, success criteria
- Requirements: "delete only when provably written": `stuck:97, :161`. "Kill during copy/move leaves a state the next run finishes": `stuck:295`. "Damaged or forged state refused": `stuck:161`, `kill-recovery:155, :176, :232, :376`. Covered.
- Architecture "compare again just before removing and renaming" (`removeUnchanged`): **gap**, no test changes a file between the check and the remove (round 2 gap, unchanged).
- Architecture "plain rename; `:1303` refusal path": **gap**, no test for the refusal path (round 2 gap, unchanged).
- Home harness record taken over as it is: **gap** (round 2 §5 item 5, S4 on record).
- Journal v1 evidence branch (line 51): `stuck:190` passes; the v1 marker may refuse first (W3 isolation, round 2 §7 question 1). Unchanged by this fix; round-2 reviewer judged it isolated.
- Risk "person's own file with evcrate's content is moved": `stuck:97`, `:161`. Covered.
- Security "recovered folder mode 0700, reject links": `stuck:97` (0700), `:329`, `:521` (links refused). Ancestor-link check (round 2 W1, round 2 §4.6): not re-located this round; covered by round 2 evidence. Covered.
- Success criteria "every row of B and C OK except phases 4, 5": see 5.2 gaps.

## 7. Gaps and what could not be checked
1. No mutation run: R2-W1 and R2-S1 "would fail without the fix" is by code reading. Product edits are out of scope.
2. Copy/move and undo sweeps: kill proof is SIGKILL only (round 2 §4.3); step identity not re-checked.
3. Table B row 5 (empty lock): not matched to a recorded step.
4. Compare-then-remove race and `:1303` refusal path: no test.
5. Home harness-record take-over: no test.
6. Phases 4 and 5 test files: not on branch.
7. Durations: kill-recovery was 275 s (load), 200 s (solo), 213 s (parallel): **above ~3 minutes in all 3 runs** (W4 on record). Kill-stuck: 119–168 s, within the limit.
8. Load effects: the 275 s and 168 s runs were under load (phase A). Solo runs were not repeated more than once per file.
9. Power-loss durability: not tested (SIGKILL only). A real filesystem without hard links: simulated by stub only.

## 8. Denied commands
- One Bash command was denied by the local hook for naming the build-output folder (`build/`) in a path I had created. I did not retry it. I reran `npm run build` with a log name that does not name that folder; it exited 0. No other denials.

## 9. Real state folder and tracked files
- `~/.local/state/evcrate`: 93 files before and after, sha256 listing identical.
- `git status --porcelain`: empty before the run and empty after the runs; this report is the only new file.
- HEAD: `860765b3…` unchanged.

## 10. Checklist
- [x] Every command run on head 860765b3, exit, counts, skips named (section 2): all exit 0, 0 fail, 0 skip.
- [x] Acceptance and constraints mapped to tests (section 5; gaps in section 7).
- [x] Requirements, architecture, risk, security, success criteria mapped or listed as gaps (section 6).
- [x] Each sweep: steps, kill proof, assertions (section 5.1).
- [x] Tables B and C mapped or gap-listed; phase 4 and 5 rows named (section 5.2).
- [x] Implementer claims confirmed or corrected (section 3).
- [x] New test files: at most 4 helper children sampled (section 5.1); duration above 3 min for kill-recovery (section 7.7).
- [x] Line counts: `publication-recovery-evidence.ts` 147; `publication-set-aside.ts` 194 (limit 200).
- [x] R2-W1 and R2-S1 mapped to tests with how the change is made and whether they fail without the fix (section 4). Judged by code reading, not run.
- [x] No existing assertion dropped or weakened (section 4.4).
- [x] No kill test unstable over three runs (section 2).
- [x] No change in the real state folder (section 9).
- [x] What could not be checked (section 7).
- [x] Failures quoted: none failed; none repaired.
- [x] Tracked files unchanged after the run (section 9).

## 12. Unresolved questions
- Should R2-W1 and R2-S1 be mutation-checked in a disposable copy? Needs owner authority (out of scope for this run).
- Should kill-recovery (200–275 s) be split to meet the 3-minute target? Owner decision (W4 on record).
