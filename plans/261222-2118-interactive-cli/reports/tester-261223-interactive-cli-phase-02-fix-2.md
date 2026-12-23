# Tester report: phase 02 after fix 2

**Operation:** `run` (evc-cmd-test, code-validation procedure). **Scope:** head `23e2758b`, base `d754d695`. **Authority:** validation only. No product, test, config, plan or doc edits. No publish, no bot update.
**Policy loaded:** `/home/loidinh/.agents/skills/test/references/test-principles.md`, `code-validation.md`. (`.claude/skills/test` is absent from this worktree; the copy at `~/.agents/skills/test` was used.)
**Environment:** `TMPDIR=/var/tmp/evc-tester-56d4s9` (created with mktemp, deleted at end). `/tmp` not used. Real home not touched; tests use their own temp homes. No ENOSPC in any run. `git status --porcelain` empty before and after all runs.

## Execution

| Check | Command | Exit | pass / fail / skip | Load avg (1 min) before → after |
| --- | --- | --- | --- | --- |
| build | `npm run build` | 0 | n/a | 7.78 |
| menu | `node --test tests/cli/interactive-menu.test.mjs` | 0 | 18 / 0 / 0 | 8.42 → 8.42 |
| entry run 1 | `node --test tests/cli/interactive-entry.test.mjs` | 0 | 11 / 0 / 0 | 7.82 → 7.83 |
| entry run 2 | same | 0 | 11 / 0 / 0 | 7.83 → 7.52 |
| entry run 3 | same | 0 | 11 / 0 / 0 | 7.52 → 7.20 |
| entry run 4 | same | 0 | 11 / 0 / 0 | 7.20 → 6.95 |
| entry run 5 | same | 0 | 11 / 0 / 0 | 6.95 → 6.71 |
| prompts | `node --test tests/cli/interactive-prompts.test.mjs` | 0 | 48 / 0 / 0 | about 8.4 (start of menu run) |
| test:cli | `npm run test:cli` | 0 | 251 / 0 / 1 (252 total, 63 s) | 5.39 → 9.25 |

Every count matches the implementer's claim.

**Skipped test:** `Windows native context and reparse contract suite` (Windows-only, `# Windows-only suite`). Not run here. Nothing else was skipped.

**Not checked:** Windows behavior, and the `CI`/`TERM` gate on a real Windows terminal.

## Repaired test: "without a terminal bare evcrate and incomplete commands exit 2 with the error of main([])"

- Passed in 5 of 5 entry runs and in `test:cli`.
- Code (`interactive-entry.test.mjs:142-159`): runs 5 argv sets (`[]`, `bots`, `bots status`, `bots install --dry-run`, `publish`) each with and without `CI=1`. Per run it asserts, in order: no spawn error (so the guard did not stop it), `stderr === ''`, `status === 2`, and the JSON error equals `main([])`'s error.
- Changes against fix 1: timeout 10 s → `HANG_GUARD_MS` 60 s; new first assertion on `result.error`; a label added to messages. Nothing was dropped or weakened. The 5 s limit after Quit or Ctrl-C is unchanged (`runMenu`, line 46).
- `runInTerminal` (helpers): the old silent 20 s kill became a 60 s guard that asserts the command was not signalled. That is stricter, not looser.
- Limit, stated from code: the guard only stops a hang. A slow but correct run still passes.

## Ctrl-C test: "Ctrl-C while a command runs ends the menu with 130 and restores the terminal"

- Result: pass in 5 of 5 runs and in `test:cli`. Same result every run.
- What it exercises: a real pty Ctrl-C (`/usr/bin/script`) sent while `bots status --all` is blocked in `readdirSync`. The block is an `Atomics.wait` on a release file that the test writes only after the `^C` echo. So the signal is always sent during the command, not before or after it. Deterministic, no sleep.
- What it does not prove: `trap : INT` in the wrapper shell makes `code=130` appear even when node dies from SIGINT. I checked this with a probe in `$TMPDIR` (node with no handler, killed by SIGINT, shell prints `code=130`). So a regression that removes evcrate's SIGINT handler would still pass the exit-code and "menu does not come back" checks. The `stty` check also passes, since the action runs in cooked mode. **Weak oracle (gap), not a failure.**

## Review findings

| Finding | Test that exercises it | Status |
| --- | --- | --- |
| Warning 1: real SIGINT during a menu command | `interactive-entry.test.mjs:93-109` (the Ctrl-C test above) | Covered, with the weak-oracle limit above |
| Suggestion 1: `--json` already in argv | `interactive-menu.test.mjs:103` ("query accepts a command that already asks for JSON"). Reasoned from the reviewer's Suggestion 1 (not run on old code): duplicate `--json` would give exit 2. | Covered for `--json` dedup |
| Suggestion 1: non-JSON or empty output in `query()` | None. `command-bridge.ts:62-66` still calls raw `JSON.parse`. | **Gap**, left by implementer (no command produces non-JSON) |
| Suggestion 2: spread snapshots `signalCode` | `interactive-menu.test.mjs:109` ("a query sees a signal that comes while it runs"): asserts `[undefined, 143]`. Reasoned from the reviewer's Suggestion 2 (not run on old code): the old spread would read `undefined` twice. | Covered |
| Suggestion 3: check `stopCode()` after an action | `interactive-menu.test.mjs:288`: fake terminal does not bind the abort signal. `bots-area.ts:22-23` now has the check. | Covered |
| Suggestion 4: `platformHome` without `EVCRATE_HOME` | `interactive-menu.test.mjs:126`: `env: {}`, `HOME` and `USERPROFILE` set to a fallback. Reasoned, not run: dropping `platformHome` would send the bot lookup to the fallback and fail. | Covered |

## Phase 2 acceptance items

- Task 1 gate: closed for any non-TTY stream, CI (`1`, `true`, `yes`), `TERM=dumb` in any case and with spaces. Open for `''`, `' '`, `0`, `false`. Tested at `interactive-menu.test.mjs:63`.
- Task 1 bridge: `query` parses JSON and exit code for success, conflict, error (`:79`). Injected home reaches `main` (`:126`, `:144`). Printed command parses back in a shell (`:192`, skipped on Windows only). Escape sequences in the printed line are blocked (`:210`).
- Task 2 bot status: every bot from `bots status --all` (`:218`). No-bots line (`:245`). Failure shown and menu continues (`:250`). Menu returns after action, Esc goes up, Quit exits 0 (`:258`). Ctrl-C returns 130 on every level (`:272`).
- Task 3 entry: bare `evcrate` in a pty opens the menu (`entry:56`). Quit, Esc, Ctrl-C each end by themselves under 5 s with `icanon`, `echo`, cursor and wrap restored (`runMenu`). SIGTERM gives 143 (`entry:73`). Without a terminal, `main([])` and incomplete commands exit 2 with the same error and empty stderr (`entry:142`). In a pty, incomplete commands stay usage errors (`entry:130`); CI and `TERM=dumb` stay usage errors (`entry:111`); one redirected stream stays a usage error (`entry:120`).
- No `process.exit` in `src/cli/interactive` or `src/cli/evcrate.ts` (grep). Exit is by `process.exitCode`.
- Success criterion: `npm run test:cli` passes with no change to existing command tests (251 pass, 0 fail, 1 Windows-only skip).

## Failures

None in this run. No first failure to preserve: all runs passed on the first attempt. No retries were needed. The fix-1 ENOSPC from `/tmp` did not reproduce, since all runs used the `/var/tmp` temp folder.

## Changes and artifacts

- No edits to tracked files. `git status --porcelain` empty after runs.
- Only new file: this report.
- Logs were in `/var/tmp/evc-tester-56d4s9` and were deleted with that folder at the end. The results above are quoted from them.
- The command that named no build-output folder was not blocked; no hook denial happened.

## Disposition

Phase 2 implementation at `23e2758b` passes every command in scope, and the repaired test is stable over 5 runs. Its only weakness is the Ctrl-C oracle: it proves the exit code and terminal state, not that evcrate's own handler ran. Remaining gaps: Suggestion 1 non-JSON guard (not implemented), Windows-only suite not run. No product repair is handed off.

## Unresolved questions

1. Should the Ctrl-C test check evcrate's own exit path (for example a marker written by the handler), so that removing the SIGINT handler fails it?
2. Should the non-JSON guard in `query()` (Suggestion 1, part a) be added now or in a later phase?
