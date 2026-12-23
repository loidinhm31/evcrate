# Phase 01: Terminal and prompt kit

## Context Links

- [plan.md](./plan.md) (D5)
- Existing one-question prompts: `src/cli/vscode-settings-prompt.ts`, `src/cli/vscode-companion-prompt.ts`
- Private `printable` helper to compare with: `src/cli/output.ts`

## Overview

Priority P2, status Done (2026-12-23). Small reusable prompts on Node built-ins: pick one, pick many, type a line, confirm. No evcrate knowledge in this phase.

## Key Insights

- Checked in a pseudo-terminal while planning (Node 26): `readline.emitKeypressEvents` plus raw mode, then a `readline/promises` question, then keypress again works and leaves no listeners. Existing VS Code prompts can therefore follow a menu prompt.
- Esc alone is recognised after about 500 ms. Ctrl-C arrives as a key (`ctrl` + `c`) in raw mode, not as SIGINT.
- Raw mode must stay on for the whole life of a prompt; switching it per key echoes input.
- `evcrate.ts` sets `process.exitCode` and lets the event loop drain. A stdin left flowing after a prompt keeps the process alive, so every prompt must pause it again.
- With autowrap off, text wider than the terminal overwrites the last column. Absolute project paths are often that long.
- In raw mode Ctrl-D arrives as a key, not as end of input.

## Requirements

- `selectOne`, `selectMany`, `askText`, `confirm`, each returning a value, "back" (Esc) or an interrupt.
- `selectMany`: Up/Down, Space toggles, `a` toggles all enabled, Enter confirms; disabled rows show a reason and cannot be selected; Enter with nothing selected shows a hint.
- Lists longer than the terminal scroll; long rows are cut to the width.
- `confirm` defaults to No. `askText` supports a default and a validator that shows its message and asks again.
- `askText` scrolls sideways: the cursor stays visible and the full value is kept when it is wider than the terminal.
- Ctrl-D means "back", like Esc, in every prompt; in `askText` only when the line is empty, otherwise it does nothing. Closed input ends the prompt as an interrupt.

## Architecture

- `menu-terminal.ts`: `MenuTerminal` interface (`columns`, `rows`, `write`, `prompt(run)`), so tests inject a fake. The real one writes to stderr, resumes stdin, enables raw mode, hides the cursor and disables autowrap; `finally` restores all of it, removes its listeners and calls `stdin.pause()`. End of input and an aborted signal also end the prompt.
- `terminal-text.ts`: replaces control, bidirectional and line-separator characters; truncates to a width.
- `list-prompts.ts` and `line-prompts.ts`: state plus redraw in place; no alternate screen, no colour.

## Related Code Files

- Create: `src/cli/interactive/menu-terminal.ts`, `src/cli/interactive/terminal-text.ts`, `src/cli/interactive/list-prompts.ts`, `src/cli/interactive/line-prompts.ts`, `tests/cli/interactive-test-helpers.mjs`, `tests/cli/interactive-prompts.test.mjs`
- Modify: none. Delete: none.

## Implementation Steps

1. Define `MenuTerminal`, key type and prompt outcome type; implement acquire/release with `finally`, `stdin.resume()` and `stdin.pause()`.
2. Implement text sanitising and truncation.
3. Implement list prompts with viewport and disabled rows.
4. Implement line prompts.
5. Write a fake terminal helper that feeds keys and records output, then the tests.

```evcrate-tasks
[
  {
    "id": "menu-terminal-and-text",
    "title": "Add the menu terminal and safe terminal text",
    "blocked_by": [],
    "allowed_files": ["src/cli/interactive/menu-terminal.ts", "src/cli/interactive/terminal-text.ts", "tests/cli/interactive-test-helpers.mjs", "tests/cli/interactive-prompts.test.mjs"],
    "constraints": ["Node built-ins only", "Each file under 200 lines", "Importing a module must not touch stdin or start listeners"],
    "acceptance": ["Raw mode, cursor and autowrap are restored after success, error, abort and end of input", "No keypress listener remains after a prompt ends, and stdin is paused", "A child process that shows one prompt and returns exits by itself within 2 seconds, without process.exit", "Control and bidirectional characters never reach the terminal from displayed values"],
    "verification": ["npm run build", "node --test tests/cli/interactive-prompts.test.mjs"]
  },
  {
    "id": "menu-list-prompts",
    "title": "Add select-one and select-many prompts",
    "blocked_by": ["menu-terminal-and-text"],
    "allowed_files": ["src/cli/interactive/list-prompts.ts", "tests/cli/interactive-prompts.test.mjs"],
    "constraints": ["Disabled rows can never be returned", "Keep the file under 200 lines"],
    "acceptance": ["Arrow keys, Space, a, Enter, Esc, Ctrl-D and Ctrl-C behave as listed under Requirements", "A 50-row list works on a 10-row terminal", "Enter with nothing selected shows a hint and stays open"],
    "verification": ["npm run build", "node --test tests/cli/interactive-prompts.test.mjs"]
  },
  {
    "id": "menu-line-prompts",
    "title": "Add text and confirm prompts",
    "blocked_by": ["menu-list-prompts"],
    "allowed_files": ["src/cli/interactive/line-prompts.ts", "tests/cli/interactive-prompts.test.mjs"],
    "constraints": ["Confirm defaults to No", "Keep the file under 200 lines"],
    "acceptance": ["Enter on confirm returns No", "A rejected value shows the validator message and keeps the prompt open", "Backspace and pasted text work", "A 200-character path in a 40-column terminal shows the cursor end while typing and returns complete", "Ctrl-D goes back on an empty line and does nothing on a filled one"],
    "verification": ["npm run build", "node --test tests/cli/interactive-prompts.test.mjs"]
  }
]
```

## Todo List

- [x] <!-- evcrate-task:menu-terminal-and-text --> Add the menu terminal and safe terminal text
- [x] <!-- evcrate-task:menu-list-prompts --> Add select-one and select-many prompts
- [x] <!-- evcrate-task:menu-line-prompts --> Add text and confirm prompts

## Success Criteria

- Build passes and the prompt tests cover every key, scrolling, disabled rows, abort, terminal restore and process exit.

## Risk Assessment

- Terminal left in raw mode, or the process hanging after Quit: release and pause in `finally`, tested on every exit path.
- Wide characters misalign rows: autowrap is off during a prompt, so redraw height stays correct.

## Security Considerations

- Bot names, project names and paths come from files on disk; sanitise them before display to prevent terminal escape injection.

## Next Steps

- [Phase 02](./phase-02-menu-shell-and-entry.md) builds the menu on these prompts.
