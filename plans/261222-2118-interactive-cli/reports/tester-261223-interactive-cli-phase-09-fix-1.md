# Tester report: phase 9 closed output pipe, fix cycle 1

**Head under test:** 3b09fcb8 (feat/interactive-cli). **Base:** 3a746a69. **Previous head:** 6aa95bec.
**Operation:** run (code validation), no edits. Temp `TMPDIR=/var/tmp/evc-tester-tlQQxK` (created by me, deleted at end).
**Loaded:** `/home/loidinh/.claude/commands/evc-cmd-test.md`, `~/.claude/skills/test/references/test-principles.md`, `code-validation.md`. The repo worktree has no `.claude/skills/test`, so the home copies were used.
**Host load:** 18.1 at start (16 cores), 9.5 at the last read. Per-run load below.

## Commands run on 3b09fcb8

| Check | Command | Exit | pass / fail / skip |
|---|---|---|---|
| Build | `npm run build` | 0 | n/a |
| New test file, runs 1 to 5 | `node --test tests/cli/closed-output-pipe.test.mjs` | 0 in each run | 9/0/0 in all 5 runs |
| Interactive entry | `node --test tests/cli/interactive-entry.test.mjs` | 0 | 11/0/0 |
| Full CLI suite | `npm run test:cli` | 0 | 260 pass, 0 fail, 1 skip (261 total), 62.6 s |
| Tracked state | `git status --porcelain` | empty before and after the runs | see end |

Skipped in `test:cli`: "Windows native context and reparse contract suite" (`# Windows-only suite`). Not a closed-pipe test. The closed-pipe file skipped nothing here (`/dev/full` exists, Linux).

Not run: `git diff --check` (not in the spec's verify list; not repeated here).

## Checklist

- [x] **Every command run on head SHA, counts and exit codes.** Table above. Build, new file, entry and `test:cli` all ran on 3b09fcb8.
- [x] **Same result in 5 runs.** All 5 runs: exit 0, 9 pass, 0 fail, 0 skip, about 3 s each. Load 16.7 to 13.5 across the loop (12.7 after it).
- [x] **Acceptance items mapped to tests, from the test code.**
  1. Reader of stdout gone: `version` exits 0 and `publish` exits 2, stderr empty. Tests 1 to 3 (`onPosix` loop, lines 58-64): `assert.equal(result.code)` and `assert.equal(result.stderr, '')`. **Covered.**
  2. Stderr or both closed: `publish --debug` exits 2. Tests 4 and 5 (lines 66-75). Test 5 also parses stdout and expects `error.code === 'USAGE_INVALID'`. **Covered.**
  3. Write after `run()` ended keeps the code: test 6 (lines 77-86). It first asserts `/late write$/` on stdout with an open reader, then closes stdout and expects code 0 and empty stderr. **Covered.**
  4. Full disk: test 7 (lines 115-121), `/dev/full` as stdout, expects code 1 and `/ENOSPC/` in stderr. **Covered**, run here and passed.
  5. Menu exits 130 when its terminal is gone: test 8 (lines 123-146). Waits for `Esc: back`, kills `script`, then expects `code=130`. **Covered**, passed here.
- [x] **Requirements mapped.**
  - Reader gone, no trace or message, same code: success (`version`, `version --json`), failure (`publish`, `publish --debug`), `--json` and `--debug` covered. **Gaps:** no success command with stderr closed or both closed; no failing `--json` case; no `--debug` success case.
  - Other write errors fail as before: only `ENOSPC` tested. **Gap:** no test for other codes such as `EIO` or `EACCES`.
  - Open reader unchanged: partly covered (late-write test shows stdout with an open reader; menu 130 test; existing SIGINT/SIGTERM tests in `interactive-entry.test.mjs`, which passed). **Gap:** no direct comparison of output and code with open and closed readers for the same command.
  - Command runs to its end: now covered by the new publish test (lines 88-113). It runs `publish --apply` for vscode with stderr closed, then checks `~/.evcrate/orchestration.json` content (under temp HOME) and the editor call list `--version, --list-extensions, --install-extension, --list-extensions`. **Covered** for a file write and editor calls that come after the failed notice.
- [x] **Warning 1 (kill, pid file) resolved.** The diff removes the `pid` file, the `process.kill(-pid)` in `finally`, and the `try/finally`. `grep -nE 'kill|pid'` on the test file now shows only spawn `killSignal`/`terminal.kill` lines (44, 132, 138). Hang bound is `timeout --foreground -s KILL 60` inside `setsid`, which writes `code=137` on a hang. Checked by reading the test: the menu test's `assert.equal(readCode(), 'code=130\n')` fails on 137 with the code shown. **Resolved.** Note: the wait for the code file is now `2 * HANG_GUARD_MS` instead of `HANG_GUARD_MS`. That is a longer wait, not a weaker assertion.
- [x] **Suggestion 1 resolved.** The `stdout: ''` deep-equals are gone from tests 1 to 3 and test 6 (lines 61-62, 83-85). They now check only exit code and stderr. The stdout field was always `''` for closed streams, so no information was lost. No other assertion was removed in the diff: the stdout check with an open reader (line 82) is kept.
- [x] **Suggestion 2 resolved** (code-level). The publish test is at lines 88-113 and runs a real `publish --apply --target vscode` with a stand-in editor at `root/code`. The test passed in 5 runs and in `test:cli`. The check is on the side effect after the closed-stderr notice, not on the notice itself.
- [ ] **New publish test writes only inside its temporary folder, starts only its stand-in editor.** From the code: `setup(t)` makes `root` under `tmpdir()`, sets `HOME=root/home`, `EVCRATE_HOME=root/home`, `EVCRATE_STATE_HOME=root/state`, and drops `CI` and `EVCRATE_DEBUG`. `LOCAL_MACHINE` blanks the SSH/Codespaces/WSL/container markers. `PATH` is inherited (not overridden). The editor is passed as an absolute path (`--vscode-editor root/code`), and the script writes only to `root/calls` and `root/installed`. `rmSync` in `t.after` removes `root`.
  - Real `~/.vscode`: absent before and after my runs (`test -e` false both times). **No change.**
  - Real `~/.evcrate`, `~/.config/evcrate`: diff of a `find` snapshot before and after is empty. **No change.**
  - **Real `~/.local/state/evcrate`: CHANGED by `npm run test:cli`, not by the new file.** Five `project-publication/<hash>/` entries and their `release-marker.json` files were added between 07:41:43 and 07:42:13 (inside the `test:cli` window). The `project-publication` directory mtime also changed. The `release-marker.json` files name temporary `destination_root` paths (`/var/tmp/.../evcrate-cli-settings-test-*`) and a real `durable_state_root`. The writer is `tests/cli/vscode-settings-registration.test.mjs` (pre-existing, unchanged by this range). Its `spawn` uses `env: { CI: '' }` and does not set `EVCRATE_STATE_HOME`, so durable state goes to the real state home. My runs of the new file used temp state and wrote nothing there.
    - Paths added (not removed by me): `~/.local/state/evcrate/project-publication/25bfe27348df1f3c28caa6c683cdf94d36b770af28b3f25182083233e910c61b/`, `bfcafdd52636e439908a60ed518aaad817ecccdb80b59e6854e67600e12ec7a1/`, `c1917ddce734b9d198a8fbaac0083e52a5bdfdbd3c1b930abe164e7f2681b0f5/`, `e3aa0bbcda7e9b1f441e28a2bfeb6ceaab4f2e14e571a76efaad70d7bf0d6879/` (each with `release-marker.json`). I did not delete them: they are in the user's real home, and deletion needs the owner's OK.
    - **Result: FAIL for this checklist line.** The real evcrate state home was changed by a pre-existing test in the `test:cli` run, which is outside phase 9's change set. Not a phase-9 defect, but it breaks the "no real-home change" criterion.
- [x] **No process started by the new file left running after the 5 runs.** `ps` after the runs shows no `evcrate`, `script`, `setsid`, `timeout` or stand-in `code` processes from this session. Two `sleep` processes (pids 250381, 250669) and two `sh` watchers belong to other sessions (a `robo-fleet` measure script and orca daemon watchers), not to these runs.
- [x] **Can the tests pass without the reader really gone at write time?** Partly. The parent calls `destroy()` on the reader right after `spawn`, and the child needs about 100 ms to start (the test comment says so). So the closed reader is practically in place before the first write. But **no test asserts that EPIPE happened**. A test passes whenever the child writes nothing to the closed stream, and tests 1, 2 and 6 emit no stderr output on the success path. The claimed proof that the closed-stream path is hit (the unchanged-source failures) was **not reproduced**: that needs a build without the listener. **Gap, not verified.**
- [ ] **What could not be checked.**
  - `evcrate version | true` with `${PIPESTATUS[0]}` in bash: **not checked.** `evcrate` is not on PATH, and running the built entry from the command line names the build-output folder, which the local hook denies. Not reworded or routed around. Test 1 covers the same behavior through `spawn`.
  - Mutations of `src/cli/evcrate.ts` (`process.exit` in the listener, `once`, every code ignored, no terminal check, no listener) and the unchanged-source failure claim: **not run.** Each needs a modified build, which is out of scope here (no product edits) and the build-output path is denied. Not reproduced.
  - Windows: not measured (the owner's separate scope).
- [x] **Failures quoted, none repaired.** No failures on 3b09fcb8 in the closed-pipe file, the entry file or the `test:cli` run (0 fail). The one real-home change above is quoted in full. No product, test or doc edit made.
- [x] **Tracked files unchanged.** `git status --porcelain` was empty before the runs. The only new file is this report (untracked, in `plans/reports/`). Nothing was committed or pushed.

## Code notes (from reading the diff)

- `src/cli/evcrate.ts`: `ignoreClosedPipe` rethrows every code except `EPIPE`. Listeners go on `process.stdout` and `process.stderr` only when `!isTTY`, use `on`, are never removed, and do not touch `exitCode` or call `process.exit`. `main()` and the other modules are unchanged. This matches the phase plan.
- Weak spots left: the late-write test and the publish test are the only ones that exercise a write after the reader closed. Other closed-stream cases only check the exit code and empty stderr, so a silent no-op command would pass too.

## Disposition

On 3b09fcb8: build passes; the closed-pipe file passes 9/9 in 5 of 5 runs; the entry file passes 11/11; `test:cli` passes 260/260 with 1 Windows-only skip. Warning 1 and Suggestions 1 and 2 are resolved in the test code. Acceptance items 1 to 5 each have a test that runs the real path. The `evcrate version | true` criterion, the mutation checks and the failure-on-base claim were not checked. The real `~/.local/state/evcrate` gained 4 test-written entries from a pre-existing test in `test:cli` (not phase 9's change).

## Unresolved questions

1. Should the pre-existing `tests/cli/vscode-settings-registration.test.mjs` get a temp `EVCRATE_STATE_HOME`? The 4 entries in the real state home are listed above; delete them now, or leave them?
2. Does the owner accept the gaps in Requirements (no success case with stderr closed, no other errno than `ENOSPC`, no direct open-vs-closed comparison) for phase 9, or should they be added?
3. Should a test assert that the write error actually happened (for example, through a counter on the stream), so a pass cannot come from a silent no-op?
4. The `evcrate version | true` criterion and the mutation and base-failure claims need a run where the build path is allowed. Who should do it?
