# Tester report: interactive menu, phase 2, after fix cycle 1

**Operation:** `run` (evc-cmd-test), scope: phase 2 acceptance items, Success Criteria, Warning 1 and Suggestions 1-4
**Head SHA under test:** 42e77d55ffd6f97d53bd181f6c28289b0fd06e9b (branch feat/interactive-cli)
**Previous head:** 7861b5264800b0ff5f5d84ce8ceaa6ac91e27c6e. **Base:** d754d69535e4a1b159cfb9287b3dc046bca48182
**Environment:** Linux 6.12, 16 CPUs, load average about 40 during the runs (other processes). `/usr/bin/script` present, so pty tests ran.
**Authority:** validation only. No product, test, config, plan or doc edits. No commit, push, publish or bot update.
**Procedure loaded:** `/home/loidinh/.claude/skills/test/references/test-principles.md` and `code-validation.md` (the project has no `.claude/skills/`).
**Logs (outside repo):** `/tmp/claude-1000/-home-loidinh-orca-workspaces-evcrate-interactive-cli/1092b642-ec54-4547-9254-db1dd9e81541/scratchpad/` (`build.log` not kept, see below; `menu.log`, `prompts.log`, `entry-1.log` to `entry-5.log`, `test-cli.log`)

**Overall disposition: FAIL.** The fix's new tests pass in every run, but a phase 2 acceptance test failed in 2 of 6 full runs of the entry file, and nothing in this run proves that it is only load-related.

## 1. Command results on the head SHA

| Check | Command | Exit | Pass | Fail | Skip | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Build | `npm run build` | 0 | - | - | - | PASS |
| Menu | `node --test tests/cli/interactive-menu.test.mjs` | 0 | 18 | 0 | 0 | PASS |
| Entry, run 1 | `node --test tests/cli/interactive-entry.test.mjs` | 1 | 10 | 1 | 0 | FAIL |
| Entry, run 2 | same | 0 | 11 | 0 | 0 | PASS |
| Entry, run 3 | same | 0 | 11 | 0 | 0 | PASS |
| Entry, run 4 | same | 0 | 11 | 0 | 0 | PASS |
| Entry, run 5 | same | 0 | 11 | 0 | 0 | PASS |
| Prompts | `node --test tests/cli/interactive-prompts.test.mjs` | 0 | 48 | 0 | 0 | PASS |
| Full CLI | `npm run test:cli` | 1 | 250 | 1 | 1 | FAIL |
| Tracked files | `git status --porcelain` | 0 | empty | - | - | PASS (see section 5) |

- Skipped test, `npm run test:cli`: `Windows native context and reparse contract suite` (`# Windows-only suite`). Not run on Linux; pre-existing, not from phase 2. No test in the three phase 2 files was skipped in any run.
- Implementer claimed `test:cli` 251 pass, 0 fail, 1 skip. This run gave 252 tests: 250 pass, 1 fail, 1 skip. Run time 173 s.
- Implementer claimed menu 18 and prompts 48: reproduced. Entry 11 pass: reproduced in 4 of 5 runs, not in run 1.
- `npm run build` printed nothing unusual and exited 0; its log was not written to the scratchpad. Hand-written `node` probes of the built CLI were blocked by the local hook (it denies any command naming the build-output folder), so no manual CLI run was made. This is a gap, see section 6.

## 2. First failure (preserved, not repaired)

Entry run 1, and again in `npm run test:cli`, same test:

`without a terminal bare evcrate and incomplete commands exit 2 with the error of main([])` (`tests/cli/interactive-entry.test.mjs:142`, assertion at `:151`).

- Run 1 (entry file): `AssertionError [ERR_ASSERTION]: publish` / `null !== 2`. `spawnSync` returned `status: null`, which means it was killed by its 10 s timeout. The loop had already passed `[]`, `bots`, `bots status`, `bots install --dry-run` (each with and without `CI=1`). The test took 14.7 s.
- `npm run test:cli` run: `AssertionError [ERR_ASSERTION]: publish` / `1 !== 2`. Exit 1, not a timeout, so a different result for the same argv.
- Code read: `src/cli/arguments.ts:120` does not match bare `publish` (`dryRun !== apply` is false when neither flag is set), so it should fall through to `USAGE_INVALID`, exit 2. The exit 1 is therefore unexplained. It was not reproduced by hand (see section 6).
- This test is untouched by the fix diff (`git diff 7861b52..42e77d5` changes only the Ctrl-C test and the two helper tests in the entry file, plus the new menu tests). The flake therefore predates the fix. The earlier tester run (on 7861b52) passed it once.
- Retries: 4 later entry runs passed, including the same test. The fail-then-pass is instability, not a clean PASS.

## 3. Warning 1 and Suggestions 1-4 mapping

| Item | Test that exercises it | Result | Note |
| --- | --- | --- | --- |
| Warning 1: real Ctrl-C during a running command | `Ctrl-C while a command runs ends the menu with 130 and restores the terminal` (entry file) | PASS 5/5 runs, same result each time | See 3a. |
| Suggestion 1: `--json` already present; non-JSON output | `query accepts a command that already asks for JSON` (menu file) | PASS | Covers the `--json` dedup only. The `JSON.parse` guard is not implemented (the implementer left it as is), so no test covers non-JSON output: gap. |
| Suggestion 2: `runtime.signalCode` getter in `query()` | `a query sees a signal that comes while it runs` (menu file) | PASS | Asserts the getter value `undefined` then `143` inside the call. Not checked against the pre-fix spread by mutation (not authorized). |
| Suggestion 3: stop after an action when a signal came | `a signal during an action ends the menu without another question` (menu file) | PASS | Two keys only; a reopened Bots prompt would have no key and fail. Not checked by mutation. |
| Suggestion 4: `platformHome` forwarded without `EVCRATE_HOME` | `without EVCRATE_HOME a command uses the platform home of the runtime` (menu file) | PASS | Sets `env: {}`, temp `platformHome`, and fake `HOME`/`USERPROFILE`. Asserts the bot is found in the temp home. |

### 3a. What the Ctrl-C test really exercises

- Shell: `trap : INT; node --require <hold module> <entry>`. The `trap` lets the shell go on to print `code=`.
- Hold module wraps `fs.readdirSync` for the bots folder. It writes `status is running` to stderr and then busy-waits (`Atomics.wait`, 10 ms steps) until a `release` file exists. So `bots status` is stuck inside a synchronous call.
- Steps: menu opens, Help, Bots, Status; wait for `status is running`; send `\x03` (Ctrl-C, cooked mode during the action); wait for the `^C` echo (the tty echoes it after sending SIGINT); then create `release`.
- Assertions: `code=130`; the text after `^C` does not contain the menu help line or `No bots found.`.
- What it shows: the kernel SIGINT reaches the real process during a real command, and after the command ends the menu exits 130 with the terminal restored (the shared `runMenu` checks: icanon, echo, cursor, wrap, under 5 s).
- Limit: the JS signal handler cannot run while the busy-wait holds the thread. The signal is therefore handled after the release, so this checks the post-command path, not an interrupted syscall. Still, the wait steps are event-driven (no fixed sleep for the signal), and the result matched in all 5 runs.

## 4. Phase 2 acceptance items

| Item | Covered by | Status |
| --- | --- | --- |
| Gate closed for non-TTY, CI, `TERM=dumb` (any case, spaces) | menu test "the menu opens only with three terminals..." | PASS (menu 18/18 run) |
| `query` returns parsed JSON and exit code for success, conflict, error | menu test "query returns the exit code and parsed JSON..." | PASS |
| Injected runtime reaches `main`; test home used | menu test "run prints the command..." and the new platformHome test | PASS |
| Printed commands with spaces, quotes, leading dashes round-trip | menu test "a printed command parses back..." | PASS |
| Bot status shows every bot from `bots status --all` | menu test "bot status shows every bot..." | PASS |
| Menu returns after an action; Esc one level up | menu test "the menu returns after an action..." | PASS |
| Quit 0, Ctrl-C 130 | menu test "Ctrl-C returns 130 on every level"; entry Quit/Esc/Ctrl-C tests | PASS |
| Each source file under 200 lines (owner decision: source only) | `wc` not rerun; implementer and reviewer report all source files under 200 | PASS (not re-measured) |
| Bare `evcrate` in a pty opens the menu | entry tests | PASS |
| Bare `evcrate` without a terminal, `main([])`, incomplete commands still exit 2 | entry test at `:142` | **FAIL (intermittent)**, section 2 |
| After Quit and Ctrl-C the process ends within 5 s, terminal usable | `runMenu` assertions in entry tests | PASS |
| No `process.exit` added | not re-grepped in this run | not checked in this run |
| Success Criteria: `npm run test:cli` shows no change for existing commands | `test:cli` 250 pass, 1 fail (the phase 2 test above) | **FAIL** |

## 5. Changes and artifacts

- Product code, tests, config, plans and docs: not changed by this run. The only new file is this report.
- `git status --porcelain` after the runs: empty. The report is written after that check, so it shows as one untracked file: `plans/reports/tester-261223-interactive-cli-phase-02-fix-1.md`.
- No Orca workers, subagents, or other `evc-cmd-*` commands were run.

## 6. Gaps and blockers

1. The hook blocked any command naming the build-output folder, including a manual probe of the built CLI for bare `publish`. The exit 1 vs 2 difference is not explained by a manual run. Needs a run of the built CLI with temp `EVCRATE_HOME`/`EVCRATE_STATE_HOME` by someone with hook access.
2. The entry test uses a 10 s `spawnSync` timeout per command. Under this load (load average about 40), a timeout can occur; this is a hypothesis for run 1 only, not confirmed.
3. No pty test covers a real Ctrl-C during the non-hold path or a longer command (phase 5/6 concern).
4. The JSON guard in `query()` (reviewer Suggestion 1 first half) has no test; not implemented.
5. Windows suite not run (Linux host).

## 7. Disposition

- Build: PASS. Menu: PASS. Prompts: PASS. Entry: 4 of 5 PASS, 1 FAIL (intermittent). `test:cli`: FAIL (250 pass, 1 fail, 1 skip).
- Ctrl-C test: same result in all 5 entry runs (passing), exercising the kernel-signal path after a blocked `bots status`.
- Warning 1 and Suggestions 1-4 each mapped to a passing test; Suggestion 1's JSON guard is a gap.
- The fix does not change the intermittent failure (the test is unchanged by the fix).

## Unresolved questions

1. Is the bare `publish` exit 1 (test:cli run) and the timeout (entry run 1) caused by load, or by a real behavior of the built CLI? Needs a manual run of bare `publish` with temp homes, which the hook blocked here.
2. Should the 10 s `spawnSync` timeout in the entry test be raised, or the test made independent of load? Not changed by this run (no test edits allowed).
3. Should the JSON-parse guard (reviewer Suggestion 1) get a test or be implemented before phase 2 is accepted?
