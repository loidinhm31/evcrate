---
title: "Windows support for the menu, publish and recovery"
description: "On Windows the menu offers Publish, Recover and Orca mode, printed commands run in PowerShell and cmd.exe, a reused process ID no longer blocks publishing, the listing scripts and the env resolver work with captured output, a UTF-8 .env is not skipped, omp and pi read user .env files from their agent folder, terminal values win in the Gemini batch fallback, Copilot skills load the shared code, and tests prove it."
status: pending
priority: P2
effort: large
branch: feat/windows-support-plan
tags: [windows, cli, interactive, publish, recovery]
created: 2026-12-25
---

# Windows support for the menu, publish and recovery

Goal: what [interactive CLI](../261222-2118-interactive-cli/plan.md) and [publish recovery](../261223-1745-publish-recovery/plan.md) deliver on Linux also works on Windows.
Base: `develop` 6da42f14, revised after reviews at 20d0009a and 40ad1396. Evidence: a Windows 11 audit (NTFS, Node 24.21.0, PowerShell 5.1) plus probes.

## Phases (serial, one writer; rows are in run order)
| # | Phase | Result |
|---|---|---|
| 1 | [Windows test baseline](phase-01-windows-test-baseline.md) | **Delivered** (merged c869bbb4): existing tests give a true answer on Windows |
| 7 | [Listing script output](phase-07-listing-script-output.md) | Command and skill listings no longer crash when piped |
| 9 | [omp and pi settings lookup](phase-09-omp-pi-settings-lookup.md) | User `.env` files are read from the `agent` folder, on every system |
| 8 | [Env resolver](phase-08-env-resolver.md) | No crash when captured; a UTF-8 `.env` is read |
| 10 | [Copilot shared code](phase-10-copilot-shared-code.md) | Copilot skill scripts load the published resolver and UTF-8 helper, on every system |
| 14 | [Gemini fallback precedence](phase-14-gemini-fallback-precedence.md) | Terminal values win over `.env` files in the batch script's fallback, on every system |
| 13 | [Phase 01 review warnings](phase-13-phase-01-review-warnings.md) | Windows test runs say what they skip and stay in temporary profiles |
| 2 | [Lock owner identity](phase-02-lock-owner-identity.md) | A reused process ID does not leave the lock stuck |
| 3 | [Printed commands](phase-03-printed-commands.md) | Printed commands run in PowerShell and cmd.exe |
| 11 | [Hook folder lookup](phase-11-hook-folder-lookup.md) | Copilot and omp reminders find the published files, on every system |
| 12 | [Docs validator paths](phase-12-docs-validator-paths.md) | The validator reports `/` paths on Windows too |
| 4 | [Menu on Windows](phase-04-menu-on-windows.md) | Publish, Recover and Orca mode are enabled |
| 5 | [Windows terminal tests](phase-05-windows-terminal-tests.md) | The menu is driven through a real Windows terminal |
| 6 | [Windows gate and docs](phase-06-windows-gate-and-docs.md) | CI runs the suites; support is documented |

Phase 4 is the only one that exposes new menu behaviour; reverting its commit disables the entries again.

## Owner decisions (2026-12-25)
- Windows only, not macOS. Printed commands work in PowerShell and cmd.exe. Publish speed is not part of this work.
- A lock also records the process start time. Menu tests are automatic, with a development-only Windows terminal library.
- Values that cannot be written one way for both shells (for example `R&D`, `$`) print one labelled line per shell; values neither shell can take (`"`, control characters, an empty argument, two `%`) print no command.
- The findings of both reviews are fixed, and the listing-script crash for every tool's copy. Python: nothing to install. In `resolve_env.py` both Windows defects are fixed, the crash on captured output and the skipped UTF-8 project `.env`.
- The omp and pi user `.env` lookup is fixed too, replacing the earlier choice to keep it. The location comes from evidence. All pi scripts are fixed, the four standalone loaders included (phase 9).
- The Copilot skill scripts' shared-code lookup is tested and, being broken, fixed here (phase 10).
- Follow-ups after phase 01: the hook folder lookups (phase 11), the docs validator on Windows (phase 12) and the four warnings W1-W4 of the phase 01 code review (phase 13). Phase 01 is accepted with its known intermittent exit 5 `PUBLICATION_FAILED`, which phase 2 fixes. After phase 9: the Gemini batch fallback's override of terminal values, older than phase 9, is fixed with a regression (phase 14).
- Windows test runs use Git's `bash` through `PATH` (constraints below), with no code or test change. The `.codex` and `.antigravity` reminders, which name another venv folder than they check (seen in code, not run), stay as they are.
- Linux is checked on this PC's WSL Ubuntu-22.04 (install Node there) before any implementation is merged.

## Constraints for every phase
- The interfaces the source plans froze stay frozen: commands, flags, output formats, error codes and messages, JSON payloads, and the format of journals, markers, progress records and lock files.
- Linux behaviour and output do not change and macOS keeps its current behaviour, except the lookups of phases 9, 10 and 11 and the precedence of phase 14, which change on every system.
- Zero production dependencies (`tests/cli/package-smoke.test.mjs`).
- Root `package.json` and `package-lock.json` stay unchanged: both are VS Code companion build inputs (`scripts/build-vscode-companion.mjs:196-205`), so a change forces regenerating the VSIX, receipts and manifests.
- Windows test runs: `HOME`, `USERPROFILE`, `APPDATA`, `LOCALAPPDATA`, `TEMP` and `TMP` in an empty sandbox, never the real profile. Before sandboxing, set `EVCRATE_TEST_PYTHON` to the output of `python -c "import sys; print(sys.executable)"`; also set `PYTHON_MANAGER_AUTOMATIC_INSTALL=false` (phase 7). Put Git's `bin` folder (`C:\Program Files\Git\bin`) first on `PATH`, so `bash` is Git's and not WSL's.
- Local Windows runs of the CLI, bots, primitives, adapters and publication suites need Developer Mode or an elevated shell (they create symlinks). A run without it is reported, not skipped.
- "On Linux" means WSL Ubuntu-22.04 with the Linux Node of `win-linux-node`, in a clone inside the WSL file system.
- A test skipped on Windows states why in the skip text. No assertion on file content or error code is dropped to pass.

## Done when
- On Windows 11 the menu publishes, recovers and sets Orca mode through a real terminal.
- Every printed command either runs unchanged in both shells, comes as one line per shell, or says why it cannot be written.
- On Windows the listing scripts exit 0 with piped output, and `resolve_env.py` neither crashes when captured nor skips a UTF-8 project `.env` without python-dotenv.
- omp and pi find a key saved in their `agent/.env`; Copilot skill scripts load the published resolver and `win_compat`; the Gemini batch fallback keeps values set in the terminal.
- Copilot and omp reminders name the published workflow files; the docs validator tests pass on Windows.
- Protocol, CLI, bots, primitives, adapters, registry, scopes, companion and publication suites pass on Windows and Linux.
- `npm test` in WSL has no new failure against the base, before any implementation is merged, and no test child writes outside its sandbox.

## Review findings and where they are settled
C1, W1, W4, empty argument: phase 3. C2, W3, S1: phase 1. C3: phases 1 and 2. W2, W5, `^C` echo, library on Node 26: phase 5. S2, S3: phase 4. Symlink privilege: constraints above and phase 6.
Follow-up review: F-C1, F-S2, F-S3: phase 8. F-C2: phases 9 and 8. F-W1: phase 7. F-S1: phases 7 and 6. F-W2: constraints above and phase 6.
Plan-fix review: W1-W3, S2, S3: phase 9. S1: phases 1 and 7. S4: run `plan-tasks.cjs sync` after merging, as `tasks.json` is older.
Phase 09 fix review: its deferred `override=True`: phase 14. Phase 01 code review: W1-W4: phase 13. Its Windows test failures: [phase 06](phase-06-windows-gate-and-docs.md) lists the phase that clears each.

## Not covered
macOS; publish speed; power loss; file systems without hard links; ARM64; other harness paths than those of phases 9-11, and moved config folders such as `COPILOT_HOME`; project-level `.env` paths; scripts other than the listing scripts and `resolve_env.py` that print non-ASCII without a UTF-8 wrapper (not tested); `.env` files that are neither UTF-8 nor in the system code page.

## Unresolved questions (each has a default the owner can overturn)
1. Node cannot create a file on Windows without following a dangling link. Default: accept it, because lock temporary names hold 64 random bits.
2. `pwsh` is not installed on this PC, so PowerShell 7 quoting, like the terminal library on Node 26.13.1, is proven only by CI.
3. `~/.omp/.env` and `~/.pi/.env` stay readable below the `agent` file; `~/.omp/skills` `.env` files are no longer read (phase 9).
