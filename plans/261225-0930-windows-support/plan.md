---
title: "Windows support for the menu, publish and recovery"
description: "On Windows the menu offers Publish, Recover and Orca mode, printed commands run in PowerShell and cmd.exe, a reused process ID no longer blocks publishing, the listing scripts and the env resolver work with captured output, a UTF-8 .env is not skipped, and tests prove it."
status: pending
priority: P2
effort: large
branch: feat/windows-support-plan
tags: [windows, cli, interactive, publish, recovery]
created: 2026-12-25
---

# Windows support for the menu, publish and recovery

Goal: what [interactive CLI](../261222-2118-interactive-cli/plan.md) and [publish recovery](../261223-1745-publish-recovery/plan.md) deliver on Linux also works on Windows.
Base: `develop` 6da42f14, revised after review at 20d0009a. Evidence: a Windows 11 audit (NTFS, Node 24.21.0, PowerShell 5.1) plus probes.

## Phases (serial, one writer; rows are in run order)
| # | Phase | Result |
|---|---|---|
| 1 | [Windows test baseline](phase-01-windows-test-baseline.md) | Existing tests give a true answer on Windows |
| 7 | [Listing script output](phase-07-listing-script-output.md) | Command and skill listings no longer crash when piped |
| 8 | [Env resolver](phase-08-env-resolver.md) | No crash when captured; a UTF-8 `.env` is read |
| 2 | [Lock owner identity](phase-02-lock-owner-identity.md) | A reused process ID does not leave the lock stuck |
| 3 | [Printed commands](phase-03-printed-commands.md) | Printed commands run in PowerShell and cmd.exe |
| 4 | [Menu on Windows](phase-04-menu-on-windows.md) | Publish, Recover and Orca mode are enabled |
| 5 | [Windows terminal tests](phase-05-windows-terminal-tests.md) | The menu is driven through a real Windows terminal |
| 6 | [Windows gate and docs](phase-06-windows-gate-and-docs.md) | CI runs the suites; support is documented |

Phase 4 is the only one that exposes new menu behaviour; reverting its commit disables the entries again.

## Owner decisions (2026-12-25)
- Windows only, not macOS. Printed commands work in PowerShell and cmd.exe.
- A lock also records the process start time, to fix the reused process ID.
- Menu tests are automatic, with a development-only library that drives a Windows terminal.
- Publish speed is not part of this work.
- Values that cannot be written one way for both shells (for example `R&D`, `$`) print one labelled line per shell; values neither shell can take (`"`, control characters, an empty argument, two `%`) print no command.
- All review findings are fixed. The listing-script crash is part of this plan, for every tool's copy.
- Python: nothing to install; 3.14 is present.
- `resolve_env.py`: both Windows defects are fixed, the crash on captured output and the skipped UTF-8 project `.env`.
- Linux is checked on this PC's WSL Ubuntu-22.04 (install Node there) before any implementation is merged.

## Constraints for every phase
- The interfaces the source plans froze stay frozen: commands, flags, output formats, error codes and messages, JSON payloads, and the format of journals, markers, progress records and lock files.
- Linux behaviour and output do not change. macOS keeps its current behaviour.
- Zero production dependencies (`tests/cli/package-smoke.test.mjs`).
- Root `package.json` and `package-lock.json` stay unchanged: both are VS Code companion build inputs (`scripts/build-vscode-companion.mjs:196-205`), so a change forces regenerating the VSIX, receipts and manifests.
- Windows test runs: `HOME`, `USERPROFILE`, `APPDATA`, `LOCALAPPDATA`, `TEMP` and `TMP` in an empty sandbox, never the real profile. Before sandboxing, set `EVCRATE_TEST_PYTHON` to the output of `python -c "import sys; print(sys.executable)"`; also set `PYTHON_MANAGER_AUTOMATIC_INSTALL=false` (phase 7).
- Local Windows runs of the CLI, bots, primitives and publication suites need Developer Mode or an elevated shell (they create symlinks). A run without it is reported, not skipped.
- "On Linux" means WSL Ubuntu-22.04 with the Linux Node of `win-linux-node`, in a clone inside the WSL file system.
- A test skipped on Windows states why in the skip text. No assertion on file content or error code is dropped to pass.

## Done when
- On Windows 11 the menu publishes, recovers and sets Orca mode through a real terminal.
- Every printed command either runs unchanged in both shells, comes as one line per shell, or says why it cannot be written.
- The listing scripts exit 0 with piped output on Windows.
- `resolve_env.py` does not crash with captured output on Windows and, without python-dotenv, reads a UTF-8 project `.env`.
- Protocol, CLI, bots, primitives, adapters, registry, scopes, companion and publication suites pass on Windows and Linux.
- `npm test` in WSL has no new failure against the base, before any implementation is merged.
- No test child writes outside its sandbox.

## Review findings and where they are settled
C1, W1, W4, empty argument: phase 3. C2, W3, S1: phase 1. C3: phases 1 and 2. W2, W5, `^C` echo, library on Node 26: phase 5. S2, S3: phase 4. Symlink privilege: constraints above and phase 6.

## Not covered
macOS; publish speed; power loss; file systems without hard links; ARM64; pi-specific paths; scripts other than the listing scripts and `resolve_env.py` that print non-ASCII without a UTF-8 wrapper (not tested); `.env` files that are neither UTF-8 nor in the system code page.

## Unresolved questions (none blocks implementation; the owner can overturn a default)
1. Node cannot create a file on Windows without following a dangling link. Default: accept it, because lock temporary names hold 64 random bits.
2. `pwsh` is not installed on this PC, so PowerShell 7 quoting is proven only by CI.
