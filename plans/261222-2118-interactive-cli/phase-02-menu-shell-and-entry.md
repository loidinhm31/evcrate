# Phase 02: Menu shell, entry point and bot status

## Context Links

- [plan.md](./plan.md) (D1, D3, D4, A4, A6)
- `src/cli/evcrate.ts` (bin entry, signals), `src/cli/main.ts`, `src/cli/types.ts` (`CliRuntime`), `src/cli/arguments.ts`
- `src/bots/bot-inventory.ts` (status fields)

## Overview

Priority P2, status Done (2026-12-23). `evcrate` alone opens the menu. Bot status is the first working entry, which proves the whole path end to end.

## Key Insights

- `main(argv, runtime)` already accepts an injected output, so the menu can read JSON from it and also run a command with normal output. `main.ts` needs no change.
- Existing VS Code questions after a publish read stdin themselves; the menu must hold no prompt open while a command runs.
- On a terminal, error text is only `error CODE: message`; the cause appears with `--debug`.

## Requirements

- Menu: `EVCrate <version>` → `Bots`, `Targets` (added in phase 6), `Quit`. Areas are a list, so another area is one more entry.
- Open only when there are no arguments and D4 holds. `TERM` is trimmed and compared without case, so ` Dumb ` also closes the gate. Any argument, including `evcrate --home X`, behaves as today.
- After an action, return to the menu. Quit exits 0, Ctrl-C 130, SIGTERM 143.
- Bot status shows name, state, installed and available version, project, and any drift or error.
- Before a command that writes, print its full command line, quoted for a POSIX shell. If it fails, suggest rerunning it with `--debug`.

## Architecture

- `menu-gate.ts`: pure `canOpenMenu({ stdin, stdout, stderr, env })`. Treat `CI` as set unless empty, `0` or `false`, as `vscode-companion-installation.ts` does.
- `command-bridge.ts` is created with the `CliRuntime` of the entry point and passes it on (`env`, `cwd`, `platformHome`, `packageRoot`, `abortSignal`, handlers), replacing only `output`. Tests therefore never reach the real home. `query(argv)` runs `main([...argv, '--json'])` with a collecting output and returns `{ exitCode, result }`; `run(argv)` prints the command, then runs `main` with the real output. After `run`, yield once and check the abort signal; an aborted run returns 130 or 143 and no further command starts. Free text is passed as `--option=value`, so a value starting with `--` is not read as a flag.
- `main-menu.ts`: area list and loop. `bots-area.ts`: bots sub-menu.
- `evcrate.ts`: with no arguments and an open gate, call the menu; otherwise call `main` as now. Its signal handling and exit-code override stay.

## Related Code Files

- Modify: `src/cli/evcrate.ts`
- Create: `src/cli/interactive/menu-gate.ts`, `src/cli/interactive/command-bridge.ts`, `src/cli/interactive/main-menu.ts`, `src/cli/interactive/bots-area.ts`, `tests/cli/interactive-menu.test.mjs`, `tests/cli/interactive-entry.test.mjs`
- Delete: none.

## Implementation Steps

1. Write the gate and the bridge, with a round-trip test that parses each printed command back to the same arguments.
2. Write the menu loop and bot status from `bots status --all --json`; show a clear line when there are no bots.
3. Wire `evcrate.ts`.
4. Add a pseudo-terminal test through `/usr/bin/script` (skip with a reason if it is missing): open, Quit, Ctrl-C. Each must exit by itself within 5 seconds, with no `process.exit` in the code. Use temporary `EVCRATE_HOME` and `EVCRATE_STATE_HOME`.
5. Add regression tests: `main([])`, bare `evcrate` without a terminal or with `CI=1`, and incomplete commands all still exit 2.

```evcrate-tasks
[
  {
    "id": "menu-gate-and-command-bridge",
    "title": "Add the terminal gate and the bridge to existing commands",
    "blocked_by": ["menu-line-prompts"],
    "allowed_files": ["src/cli/interactive/menu-gate.ts", "src/cli/interactive/command-bridge.ts", "tests/cli/interactive-menu.test.mjs"],
    "constraints": ["Call main() and do not duplicate parsing or dispatch", "Do not change src/cli/main.ts or src/cli/dispatch.ts"],
    "acceptance": ["The gate is closed when any stream is not a terminal, in CI, or with TERM=dumb in any case or with spaces", "query returns parsed JSON and the exit code for success, conflict and error results", "The injected runtime reaches main: a test home is used, never the real one", "Printed commands with spaces, quotes and leading dashes parse back to the same values"],
    "verification": ["npm run build", "node --test tests/cli/interactive-menu.test.mjs"]
  },
  {
    "id": "menu-shell-and-bot-status",
    "title": "Add the main menu and bot status",
    "blocked_by": ["menu-gate-and-command-bridge"],
    "allowed_files": ["src/cli/interactive/main-menu.ts", "src/cli/interactive/bots-area.ts", "tests/cli/interactive-menu.test.mjs", "tests/cli/interactive-test-helpers.mjs"],
    "constraints": ["Show only areas and actions that work", "Each file under 200 lines"],
    "acceptance": ["Bot status shows every bot returned by evcrate bots status --all", "The menu returns after an action and Esc goes one level up", "Quit returns 0 and Ctrl-C returns 130"],
    "verification": ["npm run build", "node --test tests/cli/interactive-menu.test.mjs"]
  },
  {
    "id": "menu-entry-wiring",
    "title": "Open the menu from bare evcrate",
    "blocked_by": ["menu-shell-and-bot-status"],
    "allowed_files": ["src/cli/evcrate.ts", "tests/cli/interactive-entry.test.mjs"],
    "constraints": ["Only an empty argument list may open the menu", "Tests use temporary home and state directories"],
    "acceptance": ["Bare evcrate in a pseudo-terminal opens the menu", "Bare evcrate without a terminal, main([]) and incomplete commands still exit 2 with the same error", "After Quit and Ctrl-C the process ends by itself within 5 seconds and the terminal is usable", "No process.exit call is added"],
    "verification": ["npm run build", "node --test tests/cli/interactive-entry.test.mjs", "npm run test:cli"]
  }
]
```

## Todo List

- [x] <!-- evcrate-task:menu-gate-and-command-bridge --> Add the terminal gate and the bridge to existing commands
- [x] <!-- evcrate-task:menu-shell-and-bot-status --> Add the main menu and bot status
- [x] <!-- evcrate-task:menu-entry-wiring --> Open the menu from bare evcrate

## Success Criteria

- Bare `evcrate` opens the menu in a terminal; `npm run test:cli` shows no change for any existing command.

## Risk Assessment

- A script that runs bare `evcrate` with a terminal attached would now wait for input: accepted by D1 and noted in the changelog.
- A signal during a command: the existing handler aborts it, and the menu then exits instead of redrawing.

## Security Considerations

- Commands run in-process with argument arrays; the printed command line is never executed by a shell.

## Next Steps

- [Phase 09](./phase-09-closed-output-pipe.md) comes next: an output pipe that closes early.
- [Phase 03](./phase-03-coordinator-kit-and-library.md) follows it and prepares the Coordinator template that the bots area offers in phase 5.
