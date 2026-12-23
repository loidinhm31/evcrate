# Tester report: interactive menu, phase 2

**Date:** 2026-12-23
**Operation:** `run` (evc-cmd-test), scope: phase 2 acceptance items and Success Criteria
**Head SHA under test:** 7861b5264800b0ff5f5d84ce8ceaa6ac91e27c6e (branch feat/interactive-cli)
**Base SHA:** d754d69535e4a1b159cfb9287b3dc046bca48182 (phase 1)
**Environment:** Linux 6.12, Node via npm scripts, `/usr/bin/script` present (pty tests ran, none skipped)
**Authority:** validation only. No edits to product code, tests, config, plans or docs. No commits, no push, no publish, no bot update.
**Procedure loaded:** `~/.claude/skills/test/references/test-principles.md` and `code-validation.md`. The project has no `.claude/skills/`, so the skill was resolved from the user-level install.
**Logs:** `/tmp/claude-1000/-home-loidinh-orca-workspaces-evcrate-interactive-cli/803afcf0-9527-4fbe-8789-064a5e50baa1/scratchpad/` (`build.log`, `menu.log`, `entry.log`, `prompts.log`, `test-cli.log`)

## 1. Command results (run on head SHA)

| Check | Command | Exit | Pass | Fail | Skip |
| --- | --- | --- | --- | --- | --- |
| Build | `npm run build` | 0 | - | - | - |
| Menu | `node --test tests/cli/interactive-menu.test.mjs` | 0 | 14 | 0 | 0 |
| Entry (pty) | `node --test tests/cli/interactive-entry.test.mjs` | 0 | 10 | 0 | 0 |
| Prompts | `node --test tests/cli/interactive-prompts.test.mjs` | 0 | 48 | 0 | 0 |
| Full CLI | `npm run test:cli` | 0 | 246 | 0 | 1 |
| Tracked files | `git status --porcelain` | 0 | empty before and after the runs | | |

- Skipped in `npm run test:cli`: `Windows native context and reparse contract suite` (`# Windows-only suite`). Not run on Linux. Pre-existing, not from phase 2.
- No test in the three phase 2 files was skipped. The pty tests ran because `/usr/bin/script` exists.
- `npm run test:cli` took 66.6 s, not the 2.5 min the implementer reported.
- Before the recorded run, I ran `npm run test:cli` once with output sent to a temp file, which I then deleted. The recorded run is the one in the scratchpad log above.

## 2. Acceptance mapping

### Task `menu-gate-and-command-bridge`

| Acceptance item | Evidence | Status |
| --- | --- | --- |
| Gate closed when a stream is not a TTY, in CI, or TERM=dumb in any case or with spaces | Menu test "the menu opens only with three terminals..." checks stdin/stdout/stderr non-TTY, CI `1`/`true`/`yes`/` TRUE `, and TERM `dumb`/`DUMB`/` Dumb `. Also checks CI `''`, `' '`, `0`, `false`, ` False ` stay open. Gate code `menu-gate.ts:12` matches the `vscode-companion-installation.ts:219` rule. | PASS |
| `query` returns parsed JSON and exit code for success, conflict, error | Menu test "query returns the exit code and parsed JSON..." (exit 0 success; exit 4 `DRIFT_DETECTED` conflict; error result; usage exit 2). | PASS |
| Injected runtime reaches `main`; test home used | Menu test "run prints the command, keeps its normal output and uses the injected home" checks the bot manifest is written in the temp home. The runtime sets `EVCRATE_HOME` and `EVCRATE_STATE_HOME` to temp paths. It does not assert that the real home is untouched. | PASS (note) |
| Printed commands round-trip, with spaces, quotes and leading dashes | "a printed command parses back to the same arguments in a shell" runs `/bin/sh` on 11 values, including `--worker`, `-w`, `$(id)`, backslash and non-ASCII. | PASS |

### Task `menu-shell-and-bot-status`

| Acceptance item | Evidence | Status |
| --- | --- | --- |
| Bot status shows every bot from `bots status --all` | "bot status shows every bot..." runs 4 bots (alpha, bravo drifted, charlie, delta broken manifest) and checks name, state, versions, project, drift, error lines. "bot status says so when there are no bots" checks `No bots found.`. | PASS |
| Menu returns after an action; Esc goes one level up | "the menu returns after an action, Esc goes one level up and Quit returns 0" checks the screen sequence main → bots → status → main. Pty test "Esc" covers Esc to exit. | PASS |
| Quit returns 0; Ctrl-C returns 130 | Menu test "Ctrl-C returns 130 on every level"; entry tests for Quit (0), Esc (0), Ctrl-C (130) and Ctrl-C in bots (130). | PASS |
| Each file under 200 lines | Source files: `menu-terminal.ts` 176, `list-prompts.ts` 122, `command-bridge.ts` 85, `bots-area.ts` 51, `main-menu.ts` 50, `menu-gate.ts` 14. The 200-line limit applies to source files only (owner decision). Test files exceed it and are out of scope. | PASS |
| Show only areas and actions that work | Menu has only Bots > Status and Quit. Targets is deferred to phase 6. | PASS |

### Task `menu-entry-wiring`

| Acceptance item | Evidence | Status |
| --- | --- | --- |
| Bare `evcrate` in a pty opens the menu | Entry tests "opens the menu in a terminal and ends by itself after Quit / Esc / Ctrl-C / Ctrl-C in the bots menu" check the `EVCrate <version>` line. Pty run through `/usr/bin/script`. | PASS |
| Bare `evcrate` without a terminal, `main([])` and incomplete commands still exit 2 with the same error | "without a terminal bare evcrate and incomplete commands exit 2..." (spawned, non-TTY, with and without `CI=1`; `[]`, `bots`, `bots status`, `bots install --dry-run`, `publish`). "incomplete commands in a terminal stay usage errors" (8 commands). "bare evcrate in a terminal stays a usage error in CI and with TERM=dumb". "one stream redirected" (4 redirects). | PASS |
| After Quit and Ctrl-C the process ends by itself within 5 s and the terminal is usable | `runMenu` asserts elapsed < 5000 ms, `icanon` and `echo` restored, cursor shown, line wrap restored. SIGTERM test gives 143 and restores the terminal. | PASS |
| No `process.exit` added | `grep process.exit` in `src/cli/interactive` and `evcrate.ts`: none. The diff adds none. The existing `process.exitCode` assignments are kept. | PASS |
| `npm run test:cli` passes | Exit 0, 246 pass, 0 fail, 1 skip (Windows-only, pre-existing). | PASS |

### Phase Success Criteria

- Bare `evcrate` opens the menu in a terminal: PASS (pty tests).
- `npm run test:cli` shows no change for existing commands: PASS on Linux (246 pass, 0 fail). Windows suite not run.

## 3. Gaps

1. **Real Ctrl-C during a running menu command is not tested.** Only a simulated signal is used (`withSignal`/`stop` in the menu test, "after a signal a run returns 130 or 143..."). No pty test sends Ctrl-C or SIGINT while a command is still running. The implementer reported the same gap.
2. **No pty test for a long-running command.** `bots status` finishes quickly, so the "signal while a command runs" path is only covered at the injected level.
3. **Windows behavior not run.** The one skipped suite is Windows-only, and the pty tests need `/usr/bin/script`.

## 4. Observations (not failures)

- `src/cli/evcrate.ts`: `runtime.signalCode` is now a getter, not `undefined`. `main.ts:59` and `:69` return `runtime.signalCode ?? ...`, so `main()` now returns 130/143 after a signal during a non-menu command. Before, it returned the command's own exit code. The process exit is unchanged because `evcrate.ts` still sets `process.exitCode = signalCode ?? exitCode`. No test checks `main()`'s return value in this case. Worth a note in review; this is a frozen-interface area.
- `command-bridge.ts` `query()` calls `JSON.parse(text)` on whatever `main(... --json)` wrote. If a command writes no JSON, this throws. No test hit this. This is a hypothesis, not an observed defect.

## 5. Changes and artifacts

- Product code, tests, config, plans, docs: none changed. `git status --porcelain` is empty before and after the runs.
- `dist/` is build output and git-ignored.
- Scratchpad logs are listed in the header. No artifacts in the repo except this report.
- The local hook blocked no commands in this run.

## 6. Disposition

- Checks: build PASS; menu PASS (14/0/0); entry PASS (10/0/0); prompts PASS (48/0/0); `test:cli` PASS (246 pass, 0 fail, 1 skip, Windows-only); git status PASS (clean).
- Acceptance items: all 11 mapped to tests that exercise them. Gap 1 is the only acceptance-relevant gap: a real Ctrl-C during a running menu command.
- Overall: PASS for the phase 2 scope on Linux, with gap 1 open.

## Unresolved questions

1. Should phase 2 require a pty test that sends a real Ctrl-C or SIGINT during a running command before it is accepted?
2. Is the `signalCode` getter change in `evcrate.ts` (observation 1) intended as a change to `main()`'s return value after a signal?
