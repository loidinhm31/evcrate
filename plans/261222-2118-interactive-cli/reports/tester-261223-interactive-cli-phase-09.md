# Tester report: phase 9, closed output pipe

**Head under test:** 6aa95bec (feat/interactive-cli). **Base:** 3a746a69. **Operation:** run (code validation), no edits.
**Authority:** read/execute only. Temp dir `TMPDIR=/var/tmp/evc-tester-MomsBC` (created by me, deleted at end). No manual CLI runs against real homes.
**Loaded:** `/home/loidinh/.claude/commands/evc-cmd-test.md`, `~/.claude/skills/test/references/test-principles.md`, `code-validation.md`.
**Host load:** 7.88 / 10.37 / 6.70 at start (16 cores). During runs 6.7 to 11.3.

## Commands and results

| Check | Command | Exit | pass / fail / skip |
|---|---|---|---|
| Build | `npm run build` | 0 | n/a |
| Closed-pipe, run 1 to 5 | `node --test tests/cli/closed-output-pipe.test.mjs` | 0 each | 8/0/0 in all 5 runs |
| Interactive entry | `node --test tests/cli/interactive-entry.test.mjs` | 0 | 11/0/0 |
| Full CLI suite | `npm run test:cli` (about 60 s) | 0 | 259/0/1 (260 total) |
| Whitespace | `git diff --check 3a746a69..6aa95bec` | 0 | n/a |
| Tracked state | `git status --porcelain` | clean before run | see end |

Skipped in `test:cli`: "Windows native context and reparse contract suite" (`# Windows-only suite`). Not a closed-pipe test. The closed-pipe file skipped none: it runs on Linux and `/dev/full` exists here.

## Checklist

- [x] **Every command run on head SHA**, with exit codes and counts. Table above. Build and tests ran on 6aa95bec with a clean tree.
- [x] **Same result in 5 runs.** All 5 runs: exit 0, 8 pass, 0 fail, 0 skip. Load 6.8 to 7.3 (1 min) during the loop.
- [x] **Acceptance items mapped** (from test code, not from the implementer's claims):
  1. Stdout closed: `version` 0, `publish` 2, empty stderr. Tests 1 to 3 (`onPosix` loop). Assertion is `deepEqual {code, stdout:'', stderr:''}`. The `stdout` field is always `''` because stdout is not captured, so it asserts nothing. Exit code and stderr do the work. **Covered.**
  2. Stderr or both closed: `publish --debug` exits 2. Tests 4 and 5. Test 5 also checks that stdout still holds `error.code === USAGE_INVALID`. **Covered.**
  3. Write after `run()` ended keeps code: test 6 uses `--import data:` with a `beforeExit` write. It first proves the late write reaches an open reader (`/late write$/`), then closes stdout and expects `{code 0, stderr ''}`. **Covered**, with the caveat below.
  4. Full disk: test 7, `/dev/full` as stdout, exit 1 and `ENOSPC` on stderr. **Covered.**
  5. Menu exit 130 when terminal gone: test 8, `script` plus `setsid`. Output must show `Esc: back`, then file must read `code=130`. **Covered.** It passes here, so it did not skip.
- [x] **Requirements mapped.**
  - Stdout, stderr or both gone, no trace, no message, same code: covered for `version`, `version --json`, `publish` (stdout closed), `publish --debug` (both or stderr closed). **Gaps:** no success case with stderr-only or both closed (only `publish --debug`, a failure); no `--json` with a failing command or with stderr closed; no `--debug` on a success command.
  - Other write errors still fail (exit 1, error on stderr): covered for `ENOSPC` only. **Gap:** no test for other codes such as `EIO` or `EACCES`, nor for a full disk on stderr.
  - Open reader: output and codes unchanged. Only indirect: the late-write test checks stdout with an open reader. The menu test checks 130. **Gap:** SIGINT 130 and SIGTERM 143 are covered by existing tests in `interactive-entry.test.mjs` (lines 53 to 76, pass). No new test compares output with an open reader for a closed-pipe scenario.
  - Command runs to its end: **Gap.** No test shows a side effect completes with the reader gone. The tested commands (`version`, `publish` usage error) have no effect to check.
- [x] **Can the tests pass without the reader really gone at write time?** The reader is closed in the parent right after `spawn`, before the child (Node startup, about 100 ms) writes. That ordering is a practical guarantee, not a formal one: `destroy()` closes the handle on the next loop turn. A missed EPIPE would still exit 0 with no stderr, so a test could pass with no write attempt. The tests do not assert that EPIPE happened. The unchanged-source failure claim (6 closed-pipe tests fail) would show the path is hit. I did **not** reproduce it, since that needs an unmodified build, and the rules block the build-output path. **Unverified.**
- [ ] **Mistake mutations** (implementer claim: each of 4 mistakes fails a test). **Not run.** Mutants need product edits, out of scope.
- [ ] **Unchanged-source failure** (implementer claim: 6 closed-pipe tests fail on base). **Not run**, same reason.
- [ ] **`evcrate version | true` criterion** (`${PIPESTATUS[0]}` is 0, no trace). **Not run.** No `evcrate` on PATH. Running the built entry needs the build-output path, which the local hook denies. Covered only indirectly by test 1. **Not checked.**
- [x] **Failures quoted, none repaired.** No failures in the head SHA runs. No product, test, or doc edit made.
- [x] **Tracked files unchanged.** No tracked file edited. Only new file: this report. See the status line below.

## Code review notes (`src/cli/evcrate.ts`, +10 lines, only file changed)

- `ignoreClosedPipe` rethrows everything except `EPIPE`. Listener added with `on` only when `!stream.isTTY`. Never removed, no `process.exit`, no `exitCode` change. Matches the plan's architecture.
- Listeners are attached at module top level, so `main()` and library importers are unchanged.
- Test oracles are exit codes and stderr, which is sound. Weak points: the `stdout: ''` assertion is vacuous; a silent no-op command would also pass tests 1 to 3.

## Disposition

Head 6aa95bec: build passes, 8 new tests pass 5 of 5, interactive entry 11/11, `test:cli` 259 pass, 0 fail, 1 Windows-only skip. Acceptance items each have a test that exercises them. Requirement gaps are listed above. Not checked: the failure-on-base and mistake-mutation claims, and the literal `evcrate version | true` criterion. Those need an unmodified build or a runnable entry, which the hook blocks.

## Unresolved questions

1. Does the owner accept the requirement gaps (no test for success with stderr closed, other errno codes, or a side effect after the reader closes), or should phase 9 add them?
2. Should the implementer's failure-on-base and mutation claims be reproduced in a run where the build path is allowed?
3. Should `evcrate version | true` be run from a context where the hook allows it, to close the PIPESTATUS criterion?
