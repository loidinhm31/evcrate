# Phase 05: Menu tests on a real Windows terminal

## Context Links
- [Overview](plan.md) · [Phase 04](phase-04-menu-on-windows.md) · [Phase 11](phase-11-hook-folder-lookup.md)
- `tests/cli/interactive-test-helpers.mjs`

## Overview
Priority P2 · pending. Runs after phase 4 and before phase 11. The real-terminal tests run on Windows too.

## Key Insights
- Real-terminal tests need `/usr/bin/script` (`interactive-entry`, `interactive-prompts`, `closed-output-pipe`); 15 skip on Windows.
- Seven closed-pipe tests skip as "not measured". A probe shows a Windows child gets `EPIPE`, which `src/cli/evcrate.ts:23` handles.
- `FakeScreen` accepts only a few escape sequences and throws on others. It serves the in-process fake-terminal tests; the real-terminal tests read raw output and never use it.
- The real-terminal tests pass POSIX shell command strings (`; echo code=$?`, `trap`).
- `interactive-entry.test.mjs:104-106` releases the held command only after it sees the echoed `^C`, while the preload blocks the event loop with `Atomics.wait`. Whether a Windows pseudo console echoes then is unknown.
- `closed-output-pipe.test.mjs:25-29` sets only `HOME` and `EVCRATE_*`, so its real `publish` inherits the owner's `USERPROFILE`, `APPDATA`, `LOCALAPPDATA` and `TEMP`.
- `.gitignore:33` ignores every `package-lock.json` except listed ones.
- `@lydell/node-pty`: the npm `latest` tag is a beta (1.2.0-beta.19); the newest stable release is 1.1.0. Its win32-x64 1.1.0 modules are Node-API, so they are not built for one Node major. Loading them has not been tried.
- Windows cannot deliver `SIGTERM` to a child, and has no `stty` or `trap`.
- A root dev dependency would change the companion build identity (see overview).

## Requirements
- Development only; nothing reaches the package or Linux installs.
- Missing library: tests skip with the install command. With `EVCRATE_REQUIRE_WINDOWS_TERMINAL=1` they fail instead.

## Architecture
`tests/windows-terminal/` holds its own `package.json` and lock file with `@lydell/node-pty` pinned to exactly 1.1.0; install with `npm ci --prefix tests/windows-terminal`. It ships prebuilt binaries per platform and needs no install script. `.gitignore` gets `!tests/windows-terminal/package-lock.json`. `windows-terminal.mjs` is loaded only on Windows: it takes a program, its arguments, the environment and the key script, not a shell string, and returns the raw output and the exit code from the pseudo console. Text is awaited in that output, with `util.stripVTControlCharacters` when sequences break it up.

Rejected: `node-pty` (large, can compile at install); a root `devDependencies` entry (companion regeneration); sending pseudo console output through `FakeScreen` or another screen emulator (sequences differ between Windows 11 and `windows-2025`).

| Linux check | Windows check |
|---|---|
| `stty -a` shows `icanon`, `echo` | child reports `process.stdin.isRaw === false` before exit |
| cursor and wrap restored | same escape sequences `?25h`, `?7h` |
| `SIGTERM` → 143 | skip, with reason |
| Ctrl-C → 130 | write `\u0003`, wait 1 s, then release the held command; no wait for an echoed `^C` |
| `echo code=$?` | exit code from the pseudo console |

For the Ctrl-C row, the line `evcrate ended by itself with 130` proves that the signal arrived. The test waits for the echo instead of the delay only if the spike shows that the echo comes while the command is still held.

## Related Code Files
Create: `tests/windows-terminal/package.json`, `tests/windows-terminal/package-lock.json`, `tests/cli/windows-terminal.mjs`, `tests/cli/interactive-windows-targets.test.mjs`. Modify: the helper, three test files and `.gitignore`.

## Implementation Steps
1. Spike: spawn a child in a pseudo console, read, type, get the exit code. Measure whether `^C` is echoed while the child blocks in `Atomics.wait`, whether the signal still arrives afterwards, and whether menu text stays whole. If it cannot work, stop with `needs-decision`.
2. Add the backend.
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
    "constraints": ["Pin exactly 1.1.0; a beta only if the spike shows 1.1.0 cannot work, recorded with the reason", "Add !tests/windows-terminal/package-lock.json to .gitignore", "Root package.json and package-lock.json stay unchanged", "Read the library documentation for the pinned version before use", "Install it only with npm ci in that folder"],
    "acceptance": ["A child in a pseudo console sees all three streams as terminals, receives typed keys and returns its exit code", "The spike records the ^C echo, the signal after a blocked child and whether menu text stays whole", "The lock file is tracked by git and the installed files are ignored"],
    "verification": ["npm ci --prefix tests/windows-terminal", "Run the spike on Node 22.19 or later and record the versions", "git check-ignore -q tests/windows-terminal/package-lock.json exits 1", "git status --porcelain"]
  },
  {
    "id": "win-terminal-tests",
    "title": "Run the menu tests on a Windows terminal",
    "blocked_by": ["win-terminal-library", "win-enable-targets"],
    "allowed_files": ["tests/cli/windows-terminal.mjs", "tests/cli/interactive-test-helpers.mjs", "tests/cli/interactive-entry.test.mjs", "tests/cli/interactive-prompts.test.mjs", "tests/cli/interactive-windows-targets.test.mjs"],
    "constraints": ["Linux keeps /usr/bin/script and its current assertions", "FakeScreen stays for fake-terminal tests only; real-terminal output is asserted raw", "Every test child on Windows gets HOME, USERPROFILE, APPDATA, LOCALAPPDATA, TEMP and TMP inside its case folder", "The Windows Ctrl-C test does not depend on an echoed ^C unless the spike proved it", "Product defects found here are reported, not skipped"],
    "acceptance": ["The terminal tests run on Windows except those that need SIGTERM", "A real-terminal run publishes a harness, recovers and sets Orca mode", "With the require variable set and no library the tests fail"],
    "verification": ["npm run build", "npm run test:cli on Windows with EVCRATE_REQUIRE_WINDOWS_TERMINAL=1", "npm run test:cli on Linux"]
  },
  {
    "id": "win-closed-pipe",
    "title": "Run the closed output pipe tests on Windows",
    "blocked_by": ["win-terminal-tests"],
    "allowed_files": ["tests/cli/closed-output-pipe.test.mjs", "src/cli/evcrate.ts"],
    "constraints": ["On Windows the setup also points USERPROFILE, APPDATA, LOCALAPPDATA, TEMP and TMP into its case folder", "Change the source only if Windows reports a closed pipe with another code", "Replace the shell editor script with a .cmd file on Windows", "The /dev/full test stays skipped there"],
    "acceptance": ["Closed-pipe tests pass on Windows", "With the parent USERPROFILE pointed at an empty sentinel folder, the file leaves it empty", "The open-menu case ends with 130 when its terminal is closed, or is skipped with the measured reason"],
    "verification": ["npm run build", "node --test tests/cli/closed-output-pipe.test.mjs on Windows and Linux"]
  }
]
```

## Success Criteria
`test:cli` on Windows skips only cases with a stated platform reason.

## Risk Assessment
- Pseudo console output can arrive split or redrawn: wait for text, as now; keep the hang guard.
- Loading on Node 26.13.1 on `windows-2025` is proven only by the Windows CI job of phase 6, which loads the library right after installing it. A failure there returns to the library task.

## Security Considerations
A native binary enters development only, pinned with a lock file.

## Next Steps
[Phase 11](phase-11-hook-folder-lookup.md).
