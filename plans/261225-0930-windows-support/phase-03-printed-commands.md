# Phase 03: Printed commands for PowerShell and cmd.exe

## Context Links
- [Overview](plan.md)
- `src/cli/interactive/command-bridge.ts:28-47`

## Overview
Priority P2 · pending. A command the menu prints must give evcrate the same arguments when pasted into either shell.

## Key Insights
- `commandLine` writes POSIX quoting. cmd.exe passes the quotes to evcrate.
- The installed `evcrate.cmd` is `node "%~dp0launcher.cjs" %*`, so cmd.exe reads the line a second time, also from PowerShell. All probes used such a shim (cmd.exe, PowerShell 5.1).
- A double-quoted argument works in both for spaces, `()`, `;`, `,`, `@`, `'`, `{}`, `#`, non-ASCII text, and `& ^ | < >` only when it also has a space.
- No common form exists for `& ^ | < >` without a space, `$`, backtick or curly double quotes. A `%NAME%` pair expands in cmd even when quoted.
- Callers: `command-bridge.ts:47`, `bot-rows.ts:43`, `bots-install-flow.ts:91`, `bots-update-flow.ts:145`. Only line 91 and `show` can carry free text (project name, stack, folder).

## Requirements
Linux and macOS output is byte for byte the same. On Windows each argument list gives one of the three results below.

## Architecture
New `src/cli/interactive/command-line.ts`: `commandLines(argv, platform)` returns the lines to print.

1. **One line**: arguments matching `^[A-Za-z0-9_.\\/:=+-]+$` stay bare, others are double-quoted whole, with trailing backslashes doubled. Printed as `$ evcrate …`, as today.
2. **Two lines**, when (1) cannot carry a value: `PowerShell: evcrate …` and `cmd.exe: evcrate …`.
   - PowerShell: single quotes; double each of `' U+2018 U+2019 U+201A U+201B`; a value with `& | < > ^` and no whitespace is wrapped as `'"…"'`; with whitespace, double trailing backslashes.
   - cmd.exe: the double-quoted form; `$`, backtick, `& ^` and curly quotes are fine there.
3. **No command**: a sentence naming the reason, for `"`, control characters or two `%` in one argument. The menu runs commands itself, so nothing stops working.

"Cannot carry" for (1): `$`, backtick, `U+201C U+201D U+201E`, or `& | < > ^` without whitespace.

Rejected: one POSIX form; changing the installed launcher or adding a `.ps1` shim (installer scope); a note instead of commands (common folders such as `R&D` would get none).

## Related Code Files
Create: `src/cli/interactive/command-line.ts`, `tests/cli/windows-command-line.test.mjs`. Modify: the four callers and `tests/cli/interactive-menu.test.mjs`.

## Implementation Steps
1. Write the renderer with platform as a parameter, so the rules are testable on Linux.
2. Route every caller through it; a multi-line result follows its lead sentence on separate lines.
3. Round-trip on Windows through a `.cmd` shim in cmd.exe, `powershell.exe` and `pwsh.exe` when present.

## Tasks
- [ ] <!-- evcrate-task:win-command-renderer --> Render command lines per platform
- [ ] <!-- evcrate-task:win-command-callers --> Use the renderer in every printed command

```evcrate-tasks
[
  {
    "id": "win-command-renderer",
    "title": "Render command lines per platform",
    "blocked_by": [],
    "allowed_files": ["src/cli/interactive/command-line.ts", "tests/cli/windows-command-line.test.mjs"],
    "constraints": ["Platform is a parameter", "Non-Windows output equals the current commandLine output", "Keep the source file under 200 lines"],
    "acceptance": ["Every rendered line returns the original arguments through the shim in its shell", "The test set covers spaces, quotes, shell operators with and without spaces, $, backtick, single percent, trailing backslash, a bare drive root, dots after a double dash, empty and non-ASCII values", "Values with a percent pair, a double quote or a control character yield the reason line and no command"],
    "verification": ["npm run build", "node --test tests/cli/windows-command-line.test.mjs on Windows and Linux", "Record which PowerShell versions ran"]
  },
  {
    "id": "win-command-callers",
    "title": "Use the renderer in every printed command",
    "blocked_by": ["win-command-renderer"],
    "allowed_files": ["src/cli/interactive/command-bridge.ts", "src/cli/interactive/bot-rows.ts", "src/cli/interactive/bots-install-flow.ts", "src/cli/interactive/bots-update-flow.ts", "tests/cli/interactive-menu.test.mjs"],
    "constraints": ["The platform comes from the CLI runtime", "Control characters are still replaced before writing", "Linux text is unchanged", "The escape-sequence test fixes its platform instead of assuming POSIX"],
    "acceptance": ["On Windows no printed command uses POSIX quoting", "interactive-menu tests pass on Windows", "A project folder containing R&D is printed as two labelled lines", "The only quoting failures left in test:cli on Windows are in tests that force platform linux, which phase 4 changes"],
    "verification": ["npm run build", "npm run test:cli on Windows and Linux"]
  }
]
```

## Success Criteria
Round-trip tests pass in both shells and no caller formats a command itself.

## Risk Assessment
- PowerShell 7 quoting is unverified here; CI runs the round trip with `pwsh.exe`. A failure there is fixed before phase 4 ships.
- A dot after a double dash may split in PowerShell; the round trip covers it, and `.` leaves the bare set if it does.
- Rollback: revert the two commits.

## Security Considerations
A wrong line could run another command when pasted. Values that cannot be written safely produce no command.

## Next Steps
[Phase 04](phase-04-menu-on-windows.md).
