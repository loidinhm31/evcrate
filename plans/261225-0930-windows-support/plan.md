---
title: "Windows support for the menu, publish and recovery"
description: "On Windows the menu offers Publish, Recover and Orca mode, printed commands run in PowerShell and cmd.exe, a reused process ID no longer blocks publishing, and tests prove it."
status: pending
priority: P2
effort: large
branch: feat/windows-support-plan
tags: [windows, cli, interactive, publish, recovery]
created: 2026-12-25
---

# Windows support for the menu, publish and recovery

Goal: what [interactive CLI](../261222-2118-interactive-cli/plan.md) and [publish recovery](../261223-1745-publish-recovery/plan.md) deliver on Linux also works on Windows.
Base: `develop` 6da42f14. Evidence: a Windows 11 audit at that commit (NTFS, Node 24.21.0, PowerShell 5.1) plus probes.

## Phases (serial, one writer)
| # | Phase | Result |
|---|---|---|
| 1 | [Windows test baseline](phase-01-windows-test-baseline.md) | Existing tests give a true answer on Windows |
| 2 | [Lock owner identity](phase-02-lock-owner-identity.md) | A reused process ID does not leave the lock stuck |
| 3 | [Printed commands](phase-03-printed-commands.md) | Printed commands run in PowerShell and cmd.exe |
| 4 | [Menu on Windows](phase-04-menu-on-windows.md) | Publish, Recover and Orca mode are enabled |
| 5 | [Windows terminal tests](phase-05-windows-terminal-tests.md) | The menu is driven through a real Windows terminal |
| 6 | [Windows gate and docs](phase-06-windows-gate-and-docs.md) | CI runs the suites; support is documented |

Phase 4 is the only one that exposes new behaviour; reverting its commit disables the entries again.

## Owner decisions (2026-12-25)
- Windows only, not macOS. Printed commands work in PowerShell and cmd.exe.
- A lock also records the process start time, to fix the reused process ID.
- Menu tests are automatic, with a development-only library that drives a Windows terminal.
- Publish speed is not part of this work.
- Values that cannot be written one way for both shells (for example `R&D`, `$`) print one labelled line per shell; values neither shell can take (`%NAME%`, `"`, control characters) print no command.

## Constraints for every phase
- The interfaces the source plans froze stay frozen: commands, flags, output formats, error codes and messages, JSON payloads, and the format of journals, markers, progress records and lock files.
- Linux behaviour and output do not change. macOS keeps its current behaviour.
- Zero production dependencies (`tests/cli/package-smoke.test.mjs`).
- Root `package.json` and `package-lock.json` stay unchanged: both are VS Code companion build inputs (`scripts/build-vscode-companion.mjs:196-205`), so a change forces regenerating the VSIX, receipts and manifests.
- On Windows, run tests with `HOME`, `USERPROFILE`, `APPDATA`, `LOCALAPPDATA`, `TEMP` and `TMP` in an empty sandbox, never the real profile.
- A test skipped on Windows states why in the skip text. No assertion on file content or error code is dropped to pass.

## Done when
- On Windows 11 the menu publishes, recovers and sets Orca mode through a real terminal.
- Every printed command either runs unchanged in both shells, comes as one line per shell, or says why it cannot be written.
- Protocol, CLI, bots, primitives, registry, scopes, companion and publication suites pass on Windows and Linux.
- No test child writes outside its sandbox.

## Not covered
macOS; publish speed; power loss; file systems without hard links; ARM64; pi-specific paths; the nine adapter tests that need Python.

## Unresolved questions (none blocks implementation; the owner can overturn a default)
1. Node cannot create a file on Windows without following a dangling link. Default: accept it, because lock temporary names hold 64 random bits.
2. Install Python on this PC for the nine adapter tests? Not decided; they stay outside the Windows gate.
3. Linux checks need Linux Node. WSL Ubuntu-22.04 here has none: install it, or rely on the CI job of phase 6 before merge.
