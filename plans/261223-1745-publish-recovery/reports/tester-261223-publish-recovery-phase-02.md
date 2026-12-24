# Tester report: publish-recovery phase 02 (publish-record-first)

Head SHA: 96da82e6dac02d3a522ea8a14286e50f8be05453 (feat/publish-recovery). Base: 8fed24227e39d75d72990916814f86ba7acc75a1.
Operation: `run`, validation only. No product, test, config or plan files edited. Read: `~/.claude/skills/test/references/test-principles.md`, `code-validation.md` (procedure). Temp folder `/var/tmp/evc-tester-v2zEXz` (deleted at end).

## Commands run on head SHA

| Command | Exit | Pass / Fail / Skip | Duration | Notes |
|---|---|---|---|---|
| `npm run build` | 0 | n/a | n/a | run first |
| `npm run test:primitives` | 0 | 42 / 0 / 0 | 6 s | ran in parallel with others |
| `node --test tests/distribution/publication-kill-publish.test.mjs`, run 1 | 0 | 87 / 0 / 0 | 104 s | run alone, nothing else running |
| same, run 2 | 0 | 87 / 0 / 0 | 137 s | parallel with test:publication and primitives |
| same, run 3 | 0 | 87 / 0 / 0 | 138 s | parallel with test:publication and primitives |
| `npm run test:publication` (single command) | 0 | 235 / 0 / 0 | 648 s (10.8 min) | includes the kill file (4th pass of it) |
| state listing `~/.local/state/evcrate` before/after (sha256, 93 files) | n/a | identical | n/a | names and hashes identical |
| `git status --porcelain` | 0 | empty | n/a | tracked files unchanged |

Skipped tests: none. No ENOSPC (disk 1.1 T free; `/tmp` not used for TMPDIR). Failures: none.

## Acceptance items of `publish-record-first`

- Sweep passes at every step of a project upgrade: `a project upgrade killed at any step can be recovered`, 63 subtests, all pass.
- Empty-project, vscode, omp, pi samples: `a first publish to an empty project...` (claude, 4 kill points), `killed upgrades of the other targets...` (vscode/omp/pi at update and create), `a kill at the merged Pi settings file...` (merge-create, merge-update). Pass.
- Publish straight after a kill, no `recover`, at update, create, delete, committed: `publishing straight after a kill recovers first` (5 points, claude). Pass.
- Older build published after killed upgrade: `the older build can be published after a killed upgrade` (vscode, kill before delete's backup). Pass. "Seen failing before the change": not checked (see gaps).
- Changed file between record and replacement gives `CAS_CONFLICT` in home, bytes kept: `a file changed between its record and its replacement is kept`. Test code asserts the `progress/N.json` rename happened before the action, `errorCode === 'CAS_CONFLICT'`, the person's bytes, and `assertPersonFiles`. Pass. Exit code not asserted directly (errorCode implies failure).
- "Seen failing at update, create and delete before the fix": not checked (needs a base build; not run).
- Existing publication tests unchanged: `git diff ... -- tests` shows 0 removed lines; only 3 new test files. `test:publication` (includes publication-apply.test.mjs:268/:395 paths) passes 235/235.

## Constraints

- No change to journal/marker/progress format: src diff only changes ordering and adds stage writes for delete and a temp-name skip. Format unchanged by reading.
- Delete: `stage/<i>` exists from before its record until its file is in backups/: diff order is `backupDestination` (rename to backups) → `removePath(stage/i)`. Sweep steps 43-51 show the stage file and its removal. Pass by code and log.
- Skip only the exact temp-name pattern: regex `^\.[0-9]+\.json\.[0-9]+\.[a-f0-9]{16}\.tmp$` matches the `writeAtomicFile` name (`.${basename}.${pid}.${16 hex}.tmp`). Sweep steps 25-26, 45-46 kill with a temp record in `progress/`, and recovery passes. Unknown names still fail: no kill test checks this directly (existing `publication-recovery.test.mjs` covers unknown names generally, not run separately).
- Kill by step number: `EVCRATE_TEST_KILL_AT`. Pass.
- Build only needed targets: `buildPackages(['claude','vscode','omp','pi'])`. Pass by code.
- Early project check skipped only with journal file or `promoting` marker: `hasUnfinishedPublication`. Pass by code; behaviour covered by existing publication-apply tests (in `test:publication`).
- At most 4 child processes: by reading only. `CHILD_LIMIT = 4` for sweep and sample concurrency, `forEachLimited` for builds, `test.before` runs 4 publishes at once. Not measured by process sampling.
- Duration about 3 min: 104 s alone, 137-138 s under load. Pass.
- Tests never touch real home/state: env is minimal (`HOME`, `TMPDIR`, `EVCRATE_STATE_HOME` set to case folders); state hashes identical after runs. Pass.

## Requirements / Architecture / Risk / Security / Success criteria

- No published file changed without its record: `promoteOperation` runs after `writeProgress` with `entry.promoted` and `intended` set. Sweep kills before each rename, after each record. Covered by sweep plus code.
- Temp record files do not block recovery: sweep kill points with `.N.json.tmp` present. Covered.
- Publish straight after a kill recovers first: covered (above).
- Tests kill by step number: covered.
- Per-file order (assertBefore, stage, snapshot, promoted, writeProgress, backup, replace, check): covered by code and sweep. The post-replacement check is now a snapshot compare (`sameSnapshot` → `CAS_CONFLICT`); the old `assertIntended` remains only in the final loop (`publication.ts:651`).
- Delete stages an empty file: covered by sweep steps 43-51.
- Early check skip: covered (see constraints).
- Kill harness and fixtures: covered; SIGKILL check plus step-log comparison proves the kill hit the intended step (see sweep).
- Risk: conflict between record and replacement leaves record; project scope `ROLLBACK_FAILED` not tested here. Test uses home, as planned. Gap for phase 5.
- Security (minimal child env, temp home/state): covered by code and state-hash check.
- Success criteria (table A rows 25-28, 35-38, 43-44 OK): covered by sweep. Note: step numbers now run to 63, not the 57 in reference-kill-points.md (delete staging adds steps), so row numbers in the reference do not map 1:1.

## Sweep

- Steps: 63 (`steps of the project upgrade: 63`), one subtest per step.
- Kill proof: child gets SIGKILL (`assertKilled`); the step log line for the killed step is written before the kill, so `describeStep(killed.steps.at(-1))` must equal `describeStep(reference.steps[killAt-1])`. Each kill matches the reference step by description.
- After each kill, `assertRecovers`: `recover` exit 0; tree equals v1 (undone) or v2 (finished, step > commit step), apart from folders; `assertPersonFiles`; `assertNoLeftovers` (no journal, lock, or workspace with files; empty workspace allowed); next `publish` exit 0 gives v2; again person files and leftovers.
- Compared with Implementation Steps: matches. Plan step 1 (sweep fails at update/create/delete) and step 3 (vscode delete sample) are present. Pre-fix failure not re-run.

## Implementer's stated limits

1. Recursive folder removal counts as one step: confirmed. `wrap('rmSync')` counts the outer call; `nested` suppresses inner calls. A kill halfway through a recursive removal is not tested.
2. Recovery after a file changed between record and replacement belongs to phase 5: confirmed. Test stops at `CAS_CONFLICT` in home.
3. Delete race: a file created at the destination after the old one moved to backups would be removed: confirmed by code. `promoteOperation` calls `removePath(destination)` after the backup rename, so a file created in that window is removed. Same as base.

## Gaps and observations

- Pre-fix failures (28 of 83 at steps 27-30, 37-40, 45-46 and samples; older-build test failing only with vscode): not checked. Needs a base build; not run.
- Power loss and fsync ordering: the harness sets `EVCRATE_DISABLE_FSYNC=1` and sends SIGKILL, so durability ordering after a power cut is not tested.
- Preload counts only sync `node:fs` calls. None found in `publication*.ts`, `filesystem/atomic.ts` or `locking.ts` (grep for `fs/promises` / `fs.promises`: none).
- Error code change: a post-rename mismatch now gives `CAS_CONFLICT` (old `assertIntended` gave `PUBLICATION_FAILED`). This follows the plan's architecture, but it is an observable error-code change; no test pins the new code outside the home conflict test.
- 200-line limit (owner: source files only): `src/distribution/publication.ts` 981 lines (base 960), `src/distribution/publication-recovery.ts` 1354 (base 1352). Both were already over the limit; this phase adds 23 lines. Test helpers (235), test (183) and preload (73) are not source files.
- Concurrency limit (4 children): read from code, not sampled by process count.
- Not run: lint, typecheck beyond `npm run build`, base-SHA comparison, phases 3-7 tests (`publication-kill-home`, `-recovery`, `-person`, `-stuck` are not in this phase).

## Unresolved questions

- Is the `PUBLICATION_FAILED` → `CAS_CONFLICT` change for a post-rename mismatch allowed under the frozen error codes? Plan says yes; confirm.
- Should the sweep also run under the project-scope `CAS_CONFLICT` (phase 5 owns it)?
