# Tester report, round 2: publish recovery phase 3 after fixes W1 to W3

**Head:** 5122ca19 (feat/publish-recovery). **Base:** a0ba19d4. **Fix range:** 1b3cc502..5122ca19.
**Overall:** all commands pass, 0 fail, 0 skip. Test-run evidence is good. W1 and W2 are fixed and tested. W3 is tested, but the test cannot show that the v1 guard is what refuses. Several gaps from round 1 remain (section 5). No failure to quote, nothing repaired.

## 1. Request and authority
- Operation `run`, scope as in the spec. Procedure read: `~/.claude/skills/test/references/{test-principles,code-validation}.md` (the repo path `.claude/skills/test/...` does not exist in this worktree).
- No product, test, config, or doc edits. No publish or recover against real homes. All CLI runs done by the test suite, each with its own TMPDIR under `/var/tmp/evc-tester-LQx18A` (deleted at the end).
- Real state folder `~/.local/state/evcrate`: 93 files, sha256 listing identical before and after (`diff` empty).

## 2. Command results (head 5122ca19)

| # | Command | Exit | Pass / fail / skip | Duration | Note |
|---|---|---|---|---|---|
| 1 | `npm run build` | 0 | n/a | n/a | |
| 2 | `npm run test:primitives` | 0 | 42 / 0 / 0 | 7 s | run in parallel with 4 others |
| 3 | `node --test tests/distribution/publication-kill-stuck.test.mjs` run 1 | 0 | 102 / 0 / 0 | 124 s | under load (batch 1) |
| 3 | same, run 2 | 0 | 102 / 0 / 0 | 85 s | solo, nothing else running |
| 3 | same, run 3 | 0 | 102 / 0 / 0 | 181 s | parallel with kill run 3 |
| 4 | `node --test tests/distribution/publication-kill-recovery.test.mjs` run 1 | 0 | 161 / 0 / 0 | 211 s | under load (batch 1) |
| 4 | same, run 2 | 0 | 161 / 0 / 0 | 267 s | solo, nothing else running |
| 4 | same, run 3 | 0 | 161 / 0 / 0 | 256 s | parallel with stuck run 3 |
| 5 | `node --test tests/distribution/publication-recovery.test.mjs` | 0 | 32 / 0 / 0 | 45 s | |
| 6 | `npm run test:publication` (single npm command) | 0 | 505 / 0 / 0 | 1549 s | ran beside 4 other runs |
| 7 | state folder listing, before and after | n/a | identical | n/a | 93 entries |
| 8 | `git status --porcelain` before and after | 0 | empty both times | n/a | |

Skipped tests: none in any run, so none to name. Failed names: none. ENOSPC: none in any log.
Repeats: the three runs of each kill file have identical counts, so no instability was seen.

## 3. Implementer claims
- "Stuck file with `publication-recovery.test.mjs`: 134 pass". Corrected: this is a sum, not one run. stuck file 102 + publication-recovery 32 = 134. Confirmed as a sum.
- "kill-recovery 161 pass, 250 s under load". 161 pass confirmed. Durations were 211 s (under load), 256 s and 267 s. 250 s was not reproduced; all three kill-recovery runs are above about 3 minutes.
- "`npm run test:publication`: 505 pass, 0 fail, 0 skip, 1105 s". 505/0/0 confirmed. Duration was 1549 s, because it ran beside four other runs. Not comparable to 1105 s.
- W1, W2, W3 fixes: confirmed by code reading and by the tests in section 4. Details below.
- Stated limits (not tested; confirmed by reading):
  - An edit after the last check and before the source is removed stays in `recovered/`: `moveAside` removes the source after `sameFile` and `unlinkSync` (`publication-set-aside.ts` `place`).
  - A replacement in the window between the `sameFile` check and `unlinkSync` would be removed: same code path.
  - Without hard links, `takeBack` checks `!exists(source)` and then `renameSync`s, so a file created in between could be replaced: a race, not tested.
  - A link put at the source before the move, with a kill before it is taken back: not tested.

## 4. Mapping: tasks, requirements, tables

### 4.1 `recover-stuck-installs` acceptance and constraints (`publication-kill-stuck.test.mjs`)
- Update, create, delete fixtures recover, and the next publish works, in project and home: `:97` (6 cases: 2 scopes × 3 kinds). `assertUndone` (helpers `:75-87`) runs recover, tree check, second recover, and then `publish`. Pass.
- Stuck `pi` settings file: `:138`, both `merge-update` and `merge-create`. Pass.
- Journal v3 fixtures: `:130`, `toOlderState(item, 3)` for all six cases. Pass.
- No stage folder, a link as stage folder, still staged, other backup, no backup, other content: `:161` (9 samples, all `RECOVERY_FAILED`, file and backup unchanged, no saved files). Pass.
- Moved file keeps bytes and a second recovery never overwrites it: `:237` (`.partial` present, saved content kept, content goes to `.1`), `:419` (names `.1`…`.99`, then refusal), sweep `:292`. Pass.
- Kill at any step of copy or move, second run, one intact saved file per content: `:292` (section 4.3). Pass.
- Constraint "never delete a created file without record; move it": `:97` create (folder `recovered-*` with mode 0700) and `:161` create cases. Pass.
- Constraint "remove an updated file without record only with all conditions": `:161` (each condition broken in turn) and `:97` update. Pass.
- Constraint "decide by `before.present`, not action name": `:138` covers both action names. Pass.
- Constraint "every copy gets its final name only when complete; nothing overwritten": `:292`, `:419`. Pass.
- Constraint "new modules under 200 lines": `publication-recovery-evidence.ts` 147, `publication-set-aside.ts` 187. Pass.
- Constraint "do not change `publication-recovery.test.mjs:472`": no change to that file in base..head. Pass.

### 4.2 `recovery-restartable` acceptance and constraints (`publication-kill-recovery.test.mjs`)
- Recovery killed at any step finishes when run again, project and home: sweep at `:91-112`, 4 loops (undone/finished × project/home) with 25, 19, 25 and 16 steps (85 subtests). Pass.
- Half-removed workspace, including journal v2 and v3 with `promoted` and no `progress/`: `:114`. Pass.
- Replaced workspace refused during clean-up: `:155` (another folder, a link, a file). Pass.
- Recovered marker with any field changed, or next to a committed journal, refused and workspace kept: `:176` (every harness field changed one at a time, top-level keys, release, one path less, no marker; committed journal with recovered marker). Pass.
- Kill past update or delete, workspace deleted by hand: refused, no change; old content back, recovers: `:232`. Pass.
- Publish killed while undoing before its first file recovers at every step: `:262` (7 steps each, project and home), `:282` (first publish, 4 steps each). Pass.
- Promoting marker without journal and workspace cleared, no file changes, complete record unchanged: `:339` (project and home next to a complete record). Pass.
- Constraint "restart never applies to a committed journal": `:176` committed case. Pass.
- Constraint "remove the journal last in every path": not asserted directly. Indirect: every-step sweeps (`:91`, `:262`, `:282`) assert the final tree after a second run. Partial.
- Constraint "refuse a promoting marker without journal while its workspace exists": `:376` ("its workspace exists"). Pass.
- Constraint "never change a marker record that is not promoting": `:339` home case (complete record unchanged). Pass.

### 4.3 Sweeps (steps, kill proof, assertions after kill)

| Sweep | Steps | Kill proof | Asserted after each kill |
|---|---|---|---|
| Recovery, undone/finished, project/home (`kill-recovery:91`) | 25 / 19 / 25 / 16 | SIGKILL signal, and the last logged step equals the intended step (`describeStep` equality) | second recover exit 0; tree equals before or after; no saved files; person files; no leftovers |
| Recovery of created file (`stuck:248`) | 29 | SIGKILL signal | second recover; tree equals before; saved file equals new content; publish works |
| Copy/move of saved file (`stuck:292`) | copy 8 / 7 / 5 / 0; move 5 / 4 / 2 / 1 (32 kills) | SIGKILL signal only; the step is not compared | no non-`.partial` file differs from expected; second run exit 0; exact contents, mode 0751, nlink 1, source gone (move) or kept (copy) |
| Publish killed while undoing (`kill-recovery:262`) | 7 project, 7 home | SIGKILL signal | recover exit 0; tree equals before; no saved files |
| First publish killed while undoing (`:282`) | 4 project, 4 home | SIGKILL signal | recover exit 0; tree equals before |

Sweep totals: 85 + 29 + 32 + 22 = 168 kill points (the 22 are the `:262` and `:282` undo sweeps). All passed in all runs. Note the "1 saved with this content" copy case has 0 steps, so no kill is made there.

Compared with Implementation Steps:
1. Stuck fixtures (update, create, delete; v3 journal; pi merge-update) — covered (4.1).
2. Two modules, called from loop — covered; modules 147 and 187 lines.
3. Recovered folder: copy and move killed at every step, second run, one intact copy, no `.partial`, no source — covered by `:292`. The `.partial` check is "no non-`.partial` mismatch", not a direct "no `.partial` left". Partial.
4. Recovery killed at every step, undone and finished, with half the workspace removed, and journal v2 with `promoted` — covered (`:91`, `:114`).
5. Reordered `restoreNoPromotion`, killed at every step — covered for undo of a publish (`:262`, `:282`). The old-order states are covered by `:322`.
6. `promoting` marker without journal, project and home v2 with complete record — covered (`:339`, `:376`).
7. Checks run — this report.

### 4.4 Kill-points tables B and C
- **B** rows 1-4, 6-12, 15: kill-recovery sweeps (`:91`). Pass.
- **B** rows 13 and 14 (clean-up killed; workspace gone, journal still there): `:114` (`killBeforeCleanup`, and the "no workspace" sample). Pass.
- **B** row 5 (empty lock): not mapped to any recorded step. Gap (round 1 gap, unchanged).
- **C** replaced update: `:97` update. Pass.
- **C** placed create without record (moved): `:97` create, `:161`, `:211`. Pass.
- **C** temporary record in `progress/`: `:97` delete fixture (`.4242.0123456789abcdef.tmp`). Pass.
- **C** empty `publish.lock`: `distribution-primitives.test.mjs` (in `test:primitives`, 42 pass). Not re-checked by name here.
- **C** recovery killed at 13 or 14; `promoting` marker without journal: `:114`, `:339`. Pass.
- **C** home publishes that fail after writing, extra `release-*` folders: phase 4 (`publication-kill-home.test.mjs`, passed inside `test:publication`). Rows left to phase 4, not mapped here.
- **C** person deleted the workspace: `:232`. Pass.
- **C** person changed a file meanwhile: phase 5 (`publication-kill-person.test.mjs`, passed inside `test:publication`). Rows left to phase 5, not mapped here.

### 4.5 Requirements, architecture, risk, security, success criteria
- Requirement "a file is deleted only when evcrate provably wrote it": `:161`, `:97` create, `:211`. Covered.
- Requirement "a kill during any copy or move leaves a state the next run finishes": `:292`. Covered.
- Requirement "damaged or forged state is refused as today": `:161`, `:176`, `:376`. Covered.
- Architecture "restore order: remove, progress, rename back; a kill in between is restored": sweeps `:91`, `:248`. Covered indirectly.
- Architecture "compare again just before removing and renaming": no test changes an updated file between the check and removal. Gap (round 1 gap, unchanged). The `:211` and `:237` tests cover the create and move paths only.
- Architecture "plain rename, not link plus unlink; `:1303` refusal path": no test for the `:1303` refusal. Gap (round 1 gap, unchanged).
- Architecture "undo before the first file: accept only when every destination has old content, no backup": `:322`. Covered.
- Architecture "marker without journal, v2 or v3, refuse for v1 marker, two records, workspace exists": `:339`, `:376`. Covered.
- Risk "person's own file with evcrate's content is moved too": `:97` create and `:161` cases (no record). Covered.
- Risk "workspace deleted by hand": `:232`. Covered.
- Security "`recovered` folder mode 0700; reject links in its path; keep file modes": `:97` (mode 0700), `:437` (links refused), `:292` (mode 0751 kept). Covered. The W1 case below extends the link check to ancestors.
- Success criteria "every row of tables B and C OK except phases 4 and 5": see 4.4. Gaps listed in section 5.

### 4.6 Fixes W1 to W3 (round 1 warnings)

- **W1, ancestor symlinks** (`publication-set-aside.ts`: `openFolder`, `clearPartialCopy`, now `assertNoSymlinkAncestors` before `mkdir` and before any `.partial` removal). Test: `:437` ("a link further up"). The test makes a symlink `root/link -> elsewhere` before the call. It then calls `copyAside`, `moveAside`, `clearPartialCopy`, with and without a `.partial` in the real folder, and asserts `PATH_UNSAFE`, with the real folder listing and contents unchanged. The change happens before the call (static setup, not a race). Before the fix, `mkdir` through the link would add `recovered-1` in the real folder, and `clearPartialCopy` would remove `.partial` through it; the snapshot would differ. Pass. Confirmed by code reading; not mutation-tested.
- **W2, re-check at placement** (`place` checks `hashOf(source)` before `linkSync`/`renameSync`, and `holds(target)` after it; `moveAside` takes `expected`). Test: `:359` ("a file that changes while it is moved is refused and stays"). The change is made by the preload hook at an exact step: before the first folder (step 1), before the first `link` or `rename` (after `findVersion` and `createParents`), or right after the `link` step. Changes: edit in place, replace by file, replace by dangling link, replace by folder. Each with and without hard links (the after-link moment is not run without links). Asserts exit 1, `RECOVERY_FAILED` or `PATH_UNSAFE`, the person's content stays, the saved folder matches, and a later try works. Test `:410` ("only the content that allowed the move is moved"): a wrong expected hash is refused and the source untouched. Before the fix, an edit before placement would be hard-linked and the source unlinked, so the person's file would be gone and the test would fail. Pass. A symlink to a file with matching content is not tested; `readBoundedFile` refuses links via `assertRegularFile`, so by reading it is refused.
- **W3, v1 journal refusal** (`publication-recovery-evidence.ts:51`). Test: `:190` ("a version 1 journal never proves who made a file without a record"). The fixture is a home stuck publish for update and create, rewritten to a v1 journal (`toVersion1`). The stage folder is present (asserted in `:97`). Asserts `RECOVERY_FAILED`, file, backup and journal unchanged, no saved files. A v2 control recovers. **Limit:** the fixture rewrites the marker to v1 too (`toVersion1` writes `schema_version: 1` to the marker). So the refusal may come from the v1 marker reader, not from line 51. The test cannot isolate line 51. Not verified by mutation, because product edits are out of scope. Partial.

### 4.7 Constraints of this round
- No existing assertion dropped or weakened. The fix diff (`1b3cc502..5122ca19`) removes only import lines and the move of a `const module` line out of the test body. No `assert` line removed. Across the whole phase (`a0ba19d4..5122ca19`) the removed test lines are an import change and the helper refactor (`runCli` to `runSteps`), not assertions. `publication-recovery.test.mjs` is unchanged.
- No kill test unstable: three runs each, identical counts.
- Child processes: each `limited` test has concurrency `CHILD_LIMIT = 4`, and each subtest runs one CLI child at a time, so by code the limit is 4 per file. **Not measured:** a local hook denied the sampling command (its text named the build folder), and I did not retry it. Gap.
- Durations against about 3 minutes: stuck 85 to 181 s; kill-recovery 211 to 267 s in all three runs, above the limit. Recorded, not repaired. (W4, round 1, on record.)
- Real state folder: unchanged (section 1).
- Tracked files: `git status --porcelain` is empty before and after; HEAD unchanged. `dist/` was rebuilt and is not tracked.

## 5. What could not be checked, and gaps
1. W3 isolation of line 51 (section 4.6): not shown; the v1 marker may refuse first.
2. Child-process peak: not sampled (hook denial), only read from code.
3. Table B row 5 (empty lock) step mapping; first-round gap, unchanged.
4. Compare-then-remove race for updated files, and the `:1303` refusal path; first-round gaps, unchanged.
5. Home harness-record take-over (round 1, S4): no test.
6. Stated limits of section 3: not tested.
7. Table C empty-lock row: checked only through `distribution-primitives.test.mjs`, not re-run by name here.
8. Phase 4 and phase 5 rows: passed inside `test:publication`, not mapped by this round.
9. Durations above 3 minutes (kill-recovery): measured, not reduced.

## 6. Checklist
- [x] Every command run on head 5122ca19, with exit, pass, fail, skip counts (section 2). Skipped named: none.
- [x] Acceptance items and constraints mapped to tests (4.1, 4.2). Gaps listed.
- [x] Requirements, architecture, risk, security, success criteria mapped or gap-listed (4.5).
- [x] Each sweep: steps, kill proof, post-kill assertions, compared with Implementation Steps (4.3).
- [x] Tables B and C mapped or gap-listed; phase 4 and 5 rows named (4.4).
- [x] Each implementer claim confirmed or corrected (section 3).
- [ ] Each new test file at most 4 child processes: by code only; peak not measured (section 5, item 2).
- [x] Line counts of the two new modules: 147 and 187, under 200.
- [x] W1, W2, W3 mapped to tests with how the change is made (4.6). W3 partial.
- [x] No existing assertion dropped or weakened (4.7).
- [x] No kill test unstable over repeated runs (section 2).
- [x] No change in the real state folder (section 1).
- [x] What could not be checked (section 5).
- [x] Failures quoted: none failed; none repaired.
- [x] Tracked files unchanged after the run (4.7).

## 7. Unresolved questions
- Should W3's test be changed to keep the marker at v2 while the journal is v1, so that only line 51 can refuse? Owner decision.
- Is a child-process sampler, run without naming the build folder, acceptable for the next round? Hook policy, owner decision.
