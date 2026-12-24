# Tester report: publish-recovery phase 02, second round after fixes W1 to W4

Operation: `run` (validation only). Head SHA under test: `a0ba19d4de06c311a34c8c53ee648c02a85dcdcf` (feat/publish-recovery). Base: `8fed24227e39d75d72990916814f86ba7acc75a1`. Fix range: `96da82e6..a0ba19d4`.
Procedure read: `~/.claude/skills/test/references/test-principles.md`, `code-validation.md`. Temp root `/var/tmp/evc-tester-v3DLeR` (kept, see Environment). No product, test, config, plan or doc file edited.

## Commands on head SHA

| Command | Exit | Pass / Fail / Skip | Duration | Load (1-min) at start / end | Notes |
|---|---|---|---|---|---|
| `npm run build` | 0 | n/a | short | n/a | run first |
| `npm run test:primitives` | 0 | 42 / 0 / 0 | 15 s | 8.4 / 14.0 | beside kill run 2 |
| kill file, run 1 (`node --test tests/distribution/publication-kill-publish.test.mjs`) | 0 | 94 / 0 / 0 | 110 s (109.7 s internal) | 8.9 / 8.3 | **alone**, nothing else from me running |
| kill file, run 2 | 0 | 94 / 0 / 0 | 126 s | 13.5 / 14.0 | beside primitives and `test:publication` |
| kill file, run 3 | 0 | 94 / 0 / 0 | 156 s | 8.7 / 11.0 | beside `test:publication` |
| `npm run test:publication` (one npm command, background, real exit read from file) | 0 | 242 / 0 / 0 | 872.8 s (14.5 min) | 7.7 / 21.9 | the kill file is in its glob (4th pass of it) |
| state listing `~/.local/state/evcrate`, sha256 of 93 files, before and after | n/a | identical (`cmp`) | n/a | n/a | names and hashes unchanged |
| `git status --porcelain` | 0 | empty | n/a | n/a | tracked files unchanged |

Skipped tests: none in any run (`ℹ skipped 0`, `ℹ todo 0`). Failures: none. ENOSPC in test runs: none (`/var/tmp` 1000 GB free; all TMPDIRs were under `/var/tmp`).

## Checklist

- [x] **Every command run on head SHA, exit and counts:** table above. Each run exit 0. No skipped test.
- [x] **Acceptance items and constraints → tests** (names are the `test(...)` titles in `publication-kill-publish.test.mjs`):
  - Sweep passes at every step of a project upgrade → `a project upgrade killed at any step can be recovered` (63 subtests, all pass in 3 kill runs and in `test:publication`).
  - Empty-project, vscode, omp, pi samples → `a first publish to an empty project...` (claude, 4 points), `killed upgrades of the other targets...` (vscode, omp, pi at update and create), `a kill at the merged Pi settings file...` (pi merge actions). Pass.
  - Publish straight after a kill, no `recover`, at update, create, delete, committed → `publishing straight after a kill recovers first` (pass).
  - Older build after killed upgrade → `the older build can be published after a killed upgrade` (pass). "Seen failing before the change": **gap** (not run on base).
  - File changed between record and replacement → `CAS_CONFLICT` in home, bytes kept → first subtest of `a file the person writes during a publish is kept` (pass).
  - Seen failing at update, create, delete before the fix: **gap** (no base build run).
  - Existing publication tests unchanged: `git diff --numstat 8fed..a0ba -- tests` lists only the three new kill files; no existing test file in the diff. `test:publication` 242/0/0.
  - Constraint "no format change of journal, marker, progress": src diff changes only ordering, the empty `stage/i` for delete, the `stagedSnapshot` check and the temp-name skip. No type or wire-format change found in the diff.
  - Constraint "skip only the exact temp name": regex `^\.[0-9]+\.json\.[0-9]+\.[a-f0-9]{16}\.tmp$`; see W3 below.
  - Constraint "kill by step number": `EVCRATE_TEST_KILL_AT` in preload; each kill checks `describeStep` equals the reference step.
  - Constraint "early project check only with journal or promoting marker": `hasUnfinishedPublication` in diff; covered by existing `publication-apply` tests in `test:publication` (pass).
  - Constraint "at most 4 child processes": see the last checklist item.
  - Constraint "build only needed targets": `buildPackages(['claude','vscode','omp','pi'])`.
  - Constraint "tests never touch real home or state": state listing identical; each child env sets `HOME`, `TMPDIR`, `EVCRATE_STATE_HOME` inside case folders (`runCli` in helpers).
- [x] **Requirements, Architecture, Risk, Security, Success Criteria → test or diff evidence:**
  - No published file changed without its record: diff moves `writeProgress` before `promoteOperation`; sweep kills before each rename. Covered.
  - Temp records do not block recovery: sweep kill points at `.N.json.tmp`; W3 test. Covered.
  - Publish after kill recovers first: covered above.
  - Kill by step number, not time: covered.
  - Architecture per file (`assertBefore`, stage, snapshot, promoted, record, backup, replace, check): diff matches; sweep covers all steps.
  - Delete stages an empty `stage/i` until its file is in `backups/`: sweep steps 49 to 51 show `rename ... backups/203`, then `rm stage/203`, then `rm stage`. Covered.
  - Fixtures: v1 and v2 differ by one update, one create, one delete; built per file with only four targets. Covered.
  - Risk (conflict leaves record; recovery refuses until phase 5): test stops at `CAS_CONFLICT`; no recovery asserted here, as planned.
  - Security (minimal child env, temp home and state): covered by `runCli` and state hashes.
  - Success Criteria (table A rows 25-28, 35-38, 43-44): covered by the sweep subtests for those steps (update, create, delete points), which pass.
- [x] **Sweep:** 63 steps (`ℹ steps of the project upgrade: 63`, same in all runs). Kill proof: the child must exit with signal SIGKILL (`assertKilled`), and `describeStep(killed.steps.at(-1))` must equal the reference step for `killAt`. After each kill, `assertRecovers`: `recover` exit 0; tree equals `before` (undone) or `after` (finished, step > commit step); `assertPersonFiles`; `assertNoLeftovers`. Compared with the plan's step list: update 25 to 28 and delete 43 to 51 match the step log (checked in run 1); the commit ranges were not compared step by step. The step numbering is 63 because the delete now stages a file (the reference doc says 57; noted there).
- [x] **W1 and W2 fixed; each of W1 to W4 → passing test:**
  - W1 (redundant `removePath(destination)` on delete): removed in `promoteOperation`. Test: `created again during its delete` (third subtest of `a file the person writes during a publish is kept`). It writes the person's file right after the backup rename; the code now yields `CAS_CONFLICT` and keeps the file. By reading, the old line (`removePath(destination)`) would have unlinked that file, so the test's assertions would fail there; this is inferred, not run. Red on unfixed source: **not re-run by me** (implementer claim).
  - W2 (`stagedSnapshot` ignores `intendedHash`): check added (`staged.hash !== operation.intendedHash → fail()`). Test: `a staged file damaged before its record undoes the publish` (2 subtests, update and create). It damages `stage/i` after its rename and expects `PUBLICATION_FAILED`, the original tree, no leftovers, then a next publish that gives v2. Pass. Red on unfixed source: **not re-run** (implementer claim).
  - W3 (no negative test for unknown `progress/` names): test `recovery refuses unknown names in progress/`. It writes 9 bad names (`extra.txt`, `0.json.tmp`, `.0.json.tmp`, bad index, short hex, uppercase hex, `.bak` suffix, prefix junk). Each must give `RECOVERY_FAILED` with the tree unchanged, then the good temp name is accepted and recovery finishes. Pass. Loosened-regex red: not re-run.
  - W4 (post-replacement `CAS_CONFLICT` at `publication.ts:248` untested): test `changed right after its replacement` (`actionAfter: placeStep`, so the write lands after the rename and before the check). Expects `CAS_CONFLICT` and the person's bytes. Pass. Pre-fix red: not re-run.
- [x] **Rewritten conflict test vs first version (96da, `git diff 8fed..96da`):**
  - Kept without change: `errorCode === 'CAS_CONFLICT'`, the person's bytes, `assertPersonFiles`, the `actionAt = backupStep` point, the write text.
  - Replaced: the record check. Old: some `rename .../progress/N.json` before the action (any file). New: for the last stage/progress rename pair before the action, the `progress/N.json` record must match the `stage/N` just before it. This is stricter on the same file. Empty pair throws, so it cannot pass vacuously.
  - Dropped: `done` (the describeStep list) and the `actionAt` variable name; neither is an assertion on its own.
  - Result: no assertion dropped or weakened. The exit code is still not asserted (as in the first version).
- [x] **Stated limits of the implementer:**
  1. Recursive removal counted as one step, so a kill halfway through a recursive `rmSync` is not tested: **confirmed**. `preload` sets `nested` and suppresses inner calls. Not in the sweep.
  2. After a W1 or W4 conflict, recovery refuses the person's file until phase 5: **not exercised** (no test calls `recover` after these conflicts). Code read: recovery checks the file against the staged device and inode (reviewer's read of `publication-recovery.ts:1317-1340`), so it fails closed. Read-only claim.
  3. A staged file damaged after its record but before its replacement ends in a conflict that recovery refuses: **not exercised**. The W2 test damages before the record only. Read-only claim.
  4. For an update or create, a file the person creates just before the final rename is overwritten: **confirmed by code, not tested**. `promoteOperation` runs `assertBefore`, then backup (update only), `ensureDestinationParent`, then `renameSync(stage, dest)`, which replaces any file at `dest`. The `sameSnapshot` check runs after the rename and compares the new file, so it cannot catch this. The changed-after-replacement test covers the window after the rename only.
- [x] **Child processes ≤ 4, duration vs about 3 min:** Code bound: `CHILD_LIMIT = 4`; `test.before` runs 4 `undisturbedUpgrade`s at once (one per target); sweep and sample subtests use `{ concurrency: 4 }`, the person test 3 subtests, the staged-damage test 2. Not sampled by process count (no fourth kill run was made, to keep the "3 times" limit). Duration: 110 s alone, 126 s and 156 s beside other work, all under 3 min. Load 1-min: 8.3 to 14.0 during kill runs, 21.9 at the end of `test:publication`.
- [x] **No existing assertion dropped or weakened (from the diff):** no existing test file changed; the fixes touch only the three new kill files plus the two sources.
- [x] **No kill test unstable:** kill file 94/94 in 3 separate runs (including one alone) and 4 times inside `test:publication`, which passed. No retry was needed; no failure seen.
- [x] **No change in the real state folder:** `~/.local/state/evcrate`, 93 files, sha256 before and after identical.
- [x] **What could not be checked:**
  - Red on unfixed source for W1, W2, W3, W4, and the 'seen failing at update, create, delete' and 'older build' acceptance items. These need a base build; `dist` and `node_modules` cannot be used in commands, and no copy was made. Implementer's claims stand unverified.
  - Process-count sampling of the 4-child limit.
  - Recovery after the W1/W4 conflict and after a damaged staged file (phase 5 scope).
  - Power-cut order (the harness sets `EVCRATE_DISABLE_FSYNC=1`; out of scope per plan).
  - `npm run lint` and typecheck beyond `npm run build` (not in this scope).
  - Phases 1 and 3 to 7, and the `publication-kill-home|recovery|person|stuck` files (not in this phase).
- [x] **Failures quoted, none repaired:** no failures in any run. Output lines: `ℹ tests 94 / pass 94 / fail 0 / skipped 0` (kill, three runs); `ℹ tests 242 / pass 242 / fail 0 / skipped 0` (`test:publication`, exit 0); `ℹ tests 42 / pass 42` (primitives).
- [x] **Tracked files unchanged after the run:** `git status --porcelain` empty. This report is the only new file, under `plans/reports/`.

## Environment note (not a product failure)

- `/tmp` is a 12 GB tmpfs at 100% used, and Claude's temp directory lives on it. Some tool output of this run was lost to "Disk full" errors. No test used `/tmp` (TMPDIR was `/var/tmp/evc-tester-v3DLeR/...`). `/var/tmp` had ~1000 GB free.
- Temp root `/var/tmp/evc-tester-v3DLeR` (logs, state hashes, TMPDIR folders) was left in place: the spec says to delete only that folder at the end and the logs are evidence. Remove it when no longer needed.

## Disposition

- The fixes W1 to W4 are in the source and each has a passing test that exercises it, as read from the test code. Red-before-fix for these tests is not re-verified here.
- No failing tests, no skipped tests, no instability in 3 kill runs and 1 full `test:publication` run on head `a0ba19d4`.
- Gaps: the pre-fix red runs, child-process sampling, and the stated limits 2 and 3 (not exercised); limit 4 is a real overwrite window with no test.

## Unresolved questions

- Should the limit-4 window (a person's file created between the `assertBefore` and the final rename is overwritten for update and create) be covered by a test in phase 5, or accepted as a stated limit? I have not decided that; it is outside this round.
