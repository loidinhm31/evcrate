# Phase 05: Menu tests on a real Windows terminal

## Context Links
- [Overview](plan.md) · [Phase 04](phase-04-menu-on-windows.md)
- `tests/cli/interactive-test-helpers.mjs`

## Overview
Priority P2 · pending. The real-terminal tests run on Windows too.

## Key Insights
- Real-terminal tests need `/usr/bin/script` (`interactive-entry`, `interactive-prompts`, `closed-output-pipe`); 15 skip on Windows.
- Seven closed-pipe tests skip as "not measured". A probe shows a Windows child gets `EPIPE`, which `src/cli/evcrate.ts:23` handles.
- `FakeScreen` accepts only a few escape sequences and throws on others; a Windows pseudo console sends more.
- Windows cannot deliver `SIGTERM` to a child, and has no `stty` or `trap`.
- A root dev dependency would change the companion build identity (see overview).

## Requirements
- Development only; nothing reaches the package or Linux installs.
- Missing library: tests skip with the install command. With `EVCRATE_REQUIRE_WINDOWS_TERMINAL=1` they fail instead.

## Architecture
`tests/windows-terminal/` holds its own `package.json` and lock file with one exact-pinned `@lydell/node-pty`; install with `npm ci --prefix tests/windows-terminal`. It ships prebuilt binaries per platform and needs no install script. `windows-terminal.mjs` offers the same shape as `runInTerminal` and is loaded only on Windows.

Rejected: `node-pty` (large, can compile at install); a root `devDependencies` entry (companion regeneration); a second screen-emulator library (extend `FakeScreen`, still strict).

| Linux check | Windows check |
|---|---|
| `stty -a` shows `icanon`, `echo` | child reports `process.stdin.isRaw === false` before exit |
| cursor and wrap restored | same escape sequences `?25h`, `?7h` |
| `SIGTERM` → 143 | skip, with reason |
| Ctrl-C → 130 | write `\u0003` to the terminal |

## Related Code Files
Create: `tests/windows-terminal/package.json`, `tests/windows-terminal/package-lock.json`, `tests/cli/windows-terminal.mjs`, `tests/cli/interactive-windows-targets.test.mjs`. Modify: the helper and three test files, `.gitignore` if the nested install is not ignored.

## Implementation Steps
1. Spike: spawn a child in a pseudo console, read, type, get the exit code on Node 22.19 and 24. If it cannot work, stop with `needs-decision`.
2. Add the backend and the screen sequences observed.
3. Port the terminal tests; add the publish → recover → Orca mode run.
4. Enable the closed-pipe tests.

## Tasks
- [ ] <!-- evcrate-task:win-terminal-library --> Add and prove the Windows terminal library
- [ ] <!-- evcrate-task:win-terminal-tests --> Run the menu tests on a Windows terminal
- [ ] <!-- evcrate-task:win-closed-pipe --> Run the closed output pipe tests on Windows

```evcrate-tasks
[
  {
    "id": "win-terminal-library",
    "title": "Add and prove the Windows terminal library",
    "blocked_by": [],
    "allowed_files": ["tests/windows-terminal/package.json", "tests/windows-terminal/package-lock.json", "tests/cli/windows-terminal.mjs", ".gitignore"],
    "constraints": ["Pin one exact version; prefer a stable release over a beta", "Root package.json and package-lock.json stay unchanged", "Read the library documentation for the pinned version before use", "Install it only with npm ci in that folder"],
    "acceptance": ["A child in a pseudo console sees all three streams as terminals, receives typed keys and returns its exit code", "Installed files are ignored by git"],
    "verification": ["npm ci --prefix tests/windows-terminal", "Run the spike on Node 22.19 or later and record the versions", "git status --porcelain"]
  },
  {
    "id": "win-terminal-tests",
    "title": "Run the menu tests on a Windows terminal",
    "blocked_by": ["win-terminal-library", "win-enable-targets"],
    "allowed_files": ["tests/cli/windows-terminal.mjs", "tests/cli/interactive-test-helpers.mjs", "tests/cli/interactive-entry.test.mjs", "tests/cli/interactive-prompts.test.mjs", "tests/cli/interactive-windows-targets.test.mjs"],
    "constraints": ["Linux keeps /usr/bin/script and its current assertions", "FakeScreen still throws on unknown sequences", "Menu runs use sandbox home, profile, state and temp folders", "Product defects found here are reported, not skipped"],
    "acceptance": ["The terminal tests run on Windows except those that need SIGTERM", "A real-terminal run publishes a harness, recovers and sets Orca mode", "With the require variable set and no library the tests fail"],
    "verification": ["npm run build", "npm run test:cli on Windows with EVCRATE_REQUIRE_WINDOWS_TERMINAL=1", "npm run test:cli on Linux"]
  },
  {
    "id": "win-closed-pipe",
    "title": "Run the closed output pipe tests on Windows",
    "blocked_by": ["win-terminal-tests"],
    "allowed_files": ["tests/cli/closed-output-pipe.test.mjs", "src/cli/evcrate.ts"],
    "constraints": ["Change the source only if Windows reports a closed pipe with another code", "Replace the shell editor script with a .cmd file on Windows", "The /dev/full test stays skipped there"],
    "acceptance": ["Closed-pipe tests pass on Windows", "The open-menu case ends with 130 when its terminal is closed, or is skipped with the measured reason"],
    "verification": ["npm run build", "node --test tests/cli/closed-output-pipe.test.mjs on Windows and Linux"]
  }
]
```

## Success Criteria
`test:cli` on Windows skips only cases with a stated platform reason.

## Risk Assessment
- Pseudo console output can arrive split or redrawn: wait for text, as now; keep the hang guard.
- Library support for a new Node version can lag; the pin and the spike show it early.

## Security Considerations
A native binary enters development only, pinned with a lock file.

## Next Steps
[Phase 06](phase-06-windows-gate-and-docs.md).
