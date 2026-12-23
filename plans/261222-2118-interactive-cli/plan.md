---
title: "Interactive mode for the evcrate CLI"
description: "Running evcrate alone in a terminal opens a menu that lists bots and harnesses, previews changes and applies them through the existing commands. Also makes the Coordinator bot installable and updatable with evcrate."
status: completed
priority: P2
effort: 48m
branch: feat/interactive-cli-plan
tags: [feature, cli, interactive, bots, publish]
created: 2026-12-22
---

# Interactive mode for the `evcrate` CLI

Goal: the owner no longer has to remember commands. `evcrate` + Enter opens a menu; bots and harnesses are listed and selected, not typed. It is still the evcrate CLI: this is its **interactive mode**. Every existing command keeps working for scripts. The plan also covers installing the Coordinator bot on a new machine and updating it later, as commands and in the menu.

<!-- evcrate-progress:start -->
- bots-install-flow: completed
- bots-overwrite-edits: completed
- bots-update-flow: completed
- bots-without-project: completed
- closed-output-pipe: completed
- coordinator-bots-commands: completed
- coordinator-install-flow: completed
- coordinator-kit-integration: completed
- coordinator-template-kit: completed
- installed-harness-reader: completed
- interactive-full-gates: completed
- interactive-mode-docs: completed
- menu-entry-wiring: completed
- menu-gate-and-command-bridge: completed
- menu-line-prompts: completed
- menu-list-prompts: completed
- menu-shell-and-bot-status: completed
- menu-terminal-and-text: completed
- orca-mode-command: completed
- orca-mode-menu: completed
- publish-selected-harnesses: completed
- targets-area-and-recovery: completed
<!-- evcrate-progress:end -->

## Phases (serial: 1, 2, 9, then 3 → 8)

| # | Phase | Status | Effort | Link |
|---|---|---|---|---|
| 1 | Terminal and prompt kit | Done (2026-12-23) | 6m | [phase-01](./phase-01-terminal-and-prompt-kit.md) |
| 2 | Menu shell, entry point, bot status | Done (2026-12-23) | 6m | [phase-02](./phase-02-menu-shell-and-entry.md) |
| 9 | Output pipe that closes early (runs here, before phase 3) | Done (2026-12-23) | 3m | [phase-09](./phase-09-closed-output-pipe.md) |
| 3 | Coordinator kit and library support | Done (2026-12-23) | 5m | [phase-03](./phase-03-coordinator-kit-and-library.md) |
| 4 | Coordinator commands, Orca mode command | Done (2026-12-23) | 6m | [phase-04](./phase-04-coordinator-commands.md) |
| 5 | Bot update, overwrite and install | Done (2026-12-23) | 7m | [phase-05](./phase-05-bot-update-and-install.md) |
| 6 | Publish to selected harnesses, recovery, Orca mode | Done (2026-12-23) | 8m | [phase-06](./phase-06-publish-and-recovery.md) |
| 7 | Docs | Done (2026-12-23) | 4m | [phase-07](./phase-07-docs.md) |
| 8 | Full verification gates | Done (2026-12-23) | 3m | [phase-08](./phase-08-verification-gates.md) |

Effort is agent working time; test-suite runs, review and owner gates come on top. One writer; phases share files, so never run them in parallel. Phase 9 was added on 2026-12-23; numbers 1 to 8 stay because reports refer to them.

## Owner decisions (2026-12-22)

- **D1 Opening.** `evcrate` with no arguments opens a menu of areas (bot, target, and so on). Incomplete commands such as `evcrate publish` keep today's usage error and exit code 2.
- **D2 Publishing.** Publish writes everything as today; the menu selects which harnesses.
- **D6 Coordinator (added scope).** "add scope for install/update coordinator bot on the new machine".
- **A1** Bot update lists every bot with state and versions, outdated ones preselected. Preview → confirm → one by one; a conflict in one does not stop the others.
- **A2** Publish: choose home or this project, choose harnesses (installed ones with changes preselected), see changes and settings files that will be replaced, confirm.
- **A3** Bot status, bot install and publish recovery are in the menu. `resources`, `imports`, `scopes`, `changes` and `distribute` stay command-only.
- **A4** Each action prints the equivalent full command.
- **A5 (changed)** "Allow overwriting edits": the menu also offers to overwrite a bot that has local edits, after an extra confirmation.
- **A6** The menu returns after each action until Quit.
- **A7** Publish uses the build already in the installed package; no rebuild from the menu.
- **B1 Coordinator installed by hand:** adopted through install. After the extra confirmation (`--force` on the command) the whole `SOUL.md` and the ability files are replaced, with a backup. Memory is kept; only missing lines are added.
- **B4 Orca mode (scope added):** home publish asks about Orca mode when a Coordinator is installed. Owner: "ask it, but review for publish orca mode in .evcrate, because it will rerun whole targets publish and take time while it only needs to publish for orca mode". So turning it on must not need a harness publish (P1).
- **Windows is a separate scope.** This plan is done on the owner's Linux machine. The owner later continues Windows support on a Windows machine, through a pushed feature branch. Windows publish and recovery, and their menu entries, are follow-up work with their own plan; this plan does not add them.
- **P1 Orca mode without publishing.** New command `evcrate orchestration set --orchestration-mode orca|native [--scope home|project] [--project-root <path>] [--home <path>] [--json]`. It writes only `.evcrate/orchestration.json` and publishes nothing. Today only `publish --apply --orchestration-mode` writes that file, after publishing every selected harness. Results and exit codes: [phase 4](./phase-04-coordinator-commands.md).
- **B2 Windows, macOS, until the Windows work is done:** the menu opens and Bots works; Publish, Recover and Orca mode are shown disabled. The commands do not change.
- **B3 Project publish inside an evcrate checkout:** disabled in the menu only. Home publish and the command do not change. Home publish there uses that checkout's build, and the menu says so.
- **B5 Existing Orca mode file:** never changed, even when it holds the other mode. evcrate says which file to edit.
- **Closed output pipe (scope added 2026-12-23).** When the reader of evcrate's output closes the pipe early, evcrate stops writing quietly, without a stack trace, and exits with the command's own code (not 141, and not 1 as today). Its own small phase, right after phase 2 and before phase 3, with its own test and review: [phase 9](./phase-09-closed-output-pipe.md).

## Design decisions

- **D3 Reuse.** The menu builds normal argument lists and calls the existing `main()`; parsing, locks, drift checks, backups and rollback stay there.
- **D4 Terminal only.** The menu needs stdin, stdout and stderr to be terminals, no CI and `TERM` other than `dumb`; otherwise bare `evcrate` stays a usage error. `main([])` is unchanged.
- **D5 No dependency.** `tests/cli/package-smoke.test.mjs` requires zero production dependencies.

## Interface changes (everything else stays, flags and exit codes included)

1. Bare `evcrate` in a terminal opens the menu (was exit 2).
2. `bots install|update|list --template orca-coordinator` works (was `CAPABILITY_UNSUPPORTED`, exit 3). Install needs only `--template` and `--name`; project options, `--branch` and `--stack` are usage errors (exit 2) for it.
3. `bots` output has `project: null` for an installed Coordinator, and its manifest stores `project: null`; an older evcrate reports that manifest as invalid. `--all` includes the Coordinator.
4. New command `orchestration set` (P1), which reuses the flag `--orchestration-mode` and today's exit codes. `publish --orchestration-mode` is unchanged.
5. A command whose output pipe closes early exits with its own code and prints no stack trace (was exit 1 with `Error: write EPIPE`). Other write errors still fail.

## Related plans, acceptance, non-goals

- Builds on `261213-2319-orca-project-bot-implementor` (CLI phases DONE). `261215-2350-coordinator-evc-cmd-routing` (completed) last changed the Coordinator kit. No unfinished plan blocks this one.
- Bots are updated, the Coordinator installed and harnesses published from `evcrate` alone, without typing a bot name, harness name or flag. Nothing is written before a confirmation that defaults to No; Ctrl-C exits 130 with the terminal restored. `npm run build`, `npm test`, `npm run release:check` and `npm run distribute:check` pass.
- Non-goals: full-screen UI, colours, mouse, configuration file, new flags, creating bots in Orca, editing `workers.roles`, per-skill selection, release.
- Unresolved: none.
