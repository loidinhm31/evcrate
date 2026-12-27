# Phase 03: Printed commands for PowerShell and cmd.exe

## Context Links
- [Overview](plan.md) · [Phase 02](phase-02-lock-owner-identity.md) · [Phase 11](phase-11-hook-folder-lookup.md)
- `src/cli/interactive/command-bridge.ts:28-47`

## Overview
Priority P2 · pending. Runs after phase 2 and before phase 11. A command the menu prints must give evcrate the same arguments when pasted into either shell.

## Key Insights
- `commandLine` writes POSIX quoting. cmd.exe passes the quotes to evcrate.
- The installed `evcrate.cmd` is `node "%~dp0launcher.cjs" %*`, so cmd.exe reads the line a second time, also from PowerShell. All probes used such a shim (cmd.exe, PowerShell 5.1).
- A double-quoted argument works in both for spaces, `()`, `;`, `,`, `@`, `'`, `{}`, `#`, non-ASCII text, and `& ^ | < >` only when it also has a space.
- No common form exists for `& ^ | < >` without a space, `$`, backtick or curly double quotes. A `%NAME%` pair expands in cmd even when quoted.
- Callers: `command-bridge.ts:47`, `bot-rows.ts:43`, `bots-install-flow.ts:91`, `bots-update-flow.ts:145`. Only line 91 and `show` can carry free text (project name, stack, folder).
- `bot-rows.ts:43` is inside a one-line row reason, and `bots-update-flow.ts:145` inside a one-line result printed at `:91`; `writeLines` turns a line break into `?`.
- Probe of the rules below through an `evcrate.cmd`-shaped shim, cmd.exe and PowerShell 5.1 (92 one-value cases, one 18-argument line): all carried values arrive unchanged. It showed that PowerShell drops `""`, splits a bare `-a.b` into `-a` and `.b`, delivers `"a(b)\\"` with two backslashes, and lets `'"R&D\"'` swallow the next argument.

## Requirements
Linux and macOS output is byte for byte the same. On Windows each argument list gives one of the three results below.

## Architecture
New `src/cli/interactive/command-line.ts`: `commandLines(argv, platform)` returns `{ kind, lines }`; `lines` is what gets printed, without the `$ ` prefix.

A token is **bare** when it matches `^[A-Za-z0-9_.\\/:=+-]+$` and is not a single-dash token holding a `.`.

1. **`one`**: bare tokens stay as they are, others are double-quoted whole with trailing backslashes doubled. The menu shows it as `$ evcrate …`, as today.
2. **`shells`**, when (1) cannot carry a value: `PowerShell: evcrate …` and `cmd.exe: evcrate …`.
   - PowerShell: bare tokens stay; others go in single quotes, doubling each of `' U+2018 U+2019 U+201A U+201B`. With `& | < > ^` and no whitespace the value is wrapped as `'"…"'`, its trailing backslashes doubled inside. With whitespace, double trailing backslashes. Otherwise change nothing: `a(b)\` is `'a(b)\'`.
   - cmd.exe: the form of (1); `$`, backtick, `& ^` and curly quotes are fine there.
3. **`none`**: one sentence naming the reason, for `"`, control characters, an empty argument, or two or more `%` in the whole command (cmd expands `%…%` across arguments). The menu runs commands itself, so nothing stops working.

"Cannot carry" for (1): `$`, backtick, `U+201C U+201D U+201E`, `& | < > ^` without whitespace, or a token that is not bare, has no whitespace and ends in `\`.

Empty arguments cannot come from the menu, which passes free text as `--option=value`.

Callers that have room for one line only:
- `updateRows(bots, platform)`: unless the kind is `one`, the reason names no command and says to run `bots update --dry-run` with the bot's name.
- `bots-update-flow.ts`: a result with several command lines keeps them separated by line breaks, and the printing at `:91` splits them before `writeLines`.

Rejected: one POSIX form; changing the installed launcher or adding a `.ps1` shim (installer scope); a note instead of commands (common folders such as `R&D` would get none); printing `'""'` for an empty argument (unproven in PowerShell 7 and never needed).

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
    "blocked_by": ["win-linux-node"],
    "allowed_files": ["src/cli/interactive/command-line.ts", "tests/cli/windows-command-line.test.mjs"],
    "constraints": ["Platform is a parameter", "Non-Windows output equals the current commandLine output, including '' for an empty argument", "Keep the source file under 200 lines"],
    "acceptance": ["Every rendered line returns the original arguments through the shim in its shell", "The test set covers spaces, quotes, shell operators with and without spaces, $, backtick, single percent, non-ASCII values, a bare drive root, a(b)\\, a non-ASCII name ending in a backslash, R&D\\, R & D\\, dots after one and two dashes", "A double quote, a control character, an empty argument, or two % in one or in two arguments yield the reason line and no command"],
    "verification": ["npm run build", "node --test tests/cli/windows-command-line.test.mjs on Windows and Linux", "Record which PowerShell versions ran"]
  },
  {
    "id": "win-command-callers",
    "title": "Use the renderer in every printed command",
    "blocked_by": ["win-command-renderer"],
    "allowed_files": ["src/cli/interactive/command-bridge.ts", "src/cli/interactive/bot-rows.ts", "src/cli/interactive/bots-install-flow.ts", "src/cli/interactive/bots-update-flow.ts", "tests/cli/interactive-menu.test.mjs", "tests/cli/windows-command-line.test.mjs"],
    "constraints": ["The platform comes from the CLI runtime", "Control characters are still replaced before writing", "Linux text is unchanged", "The escape-sequence test fixes its platform instead of assuming POSIX"],
    "acceptance": ["On Windows no printed command uses POSIX quoting", "interactive-menu tests pass on Windows", "A project folder containing R&D is printed as two labelled lines", "A bot row never holds a line break or a ?, also for a name that needs two lines or none", "An interrupted update result with two command lines is printed as separate lines", "The only quoting failures left in test:cli on Windows are in tests that force platform linux, which phase 4 changes"],
    "verification": ["npm run build", "npm run test:cli on Windows and Linux"]
  }
]
```

## Success Criteria
Round-trip tests pass in both shells and no caller formats a command itself.

## Risk Assessment
- PowerShell 7 quoting is unverified here (`pwsh` is not installed); CI runs the round trip with `pwsh.exe`. A failure there is fixed before phase 4 ships.
- A dot after a double dash passed in PowerShell 5.1; the round trip repeats it in 7.
- Rollback: revert the two commits.

## Security Considerations
A wrong line could run another command when pasted. Values that cannot be written safely produce no command.

## Next Steps
[Phase 11](phase-11-hook-folder-lookup.md).
