# EVCrate project bot kit for Orca

## Purpose

Two layers:

- **EVCrate** supplies the roles, commands and rules. It runs natively in whatever harness loads it.
- **This kit** makes one Orca bot the implementer for one project: it edits only the worktree the [coordinator bot](../coordinator/README.md) hands it, commits locally there, replies with evidence and keeps the project's memory.

Since template `1.1.0` the bot also runs scoped EVCrate commands. When a Coordinator handoff or question carries a `## Command Reference`, the bot reads each cited `evc-cmd-*` file once and does only its Execute scope: code (`evc-cmd-code` Steps 1–2), fix (`evc-cmd-fix-x-*`), plan writing (`evc-cmd-plan*`, `evc-cmd-cook`) and brainstorm. It never runs a command's test, review, subagent, docs, journal, commit-to-main or publish steps, and a missing command file stops the turn with `Status: blocked`.

The kit is plain files. It has no scripts and grants no permissions. `evcrate bots` installs and updates it.

## Contents

| File | What it is |
|---|---|
| `template.json` | Template ID, version and the managed targets |
| `SOUL.template.md` | The bot's purpose and identity, plus two managed blocks: `how-i-work` and `never` |
| `memory-seed.md` | Lines added once to the bot's `MEMORY.md` |
| `skills/evc-project-implementor/SKILL.md` | The implementation ability: turn table, intake, commit limits and Stop rules |
| `skills/evc-project-implementor/references/scoped-command-execution.md` | Read when the mail carries a `## Command Reference` |
| `skills/evc-project-implementor/references/fix-loop.md` | Read for fix, resume, mitigation and decision turns |
| `skills/evc-project-implementor/references/plan-writing.md` | Read for plan writing turns |
| `skills/evc-project-implementor/references/wrap-up.md` | Read for wrap-up turns |
| `skills/evc-project-implementor/references/reply-and-handoff.md` | Reply contract and handoff fields |
| `skills/evc-project-implementor/references/verification-checklist.md` | Checks before a `done` reply |
| `skills/evc-project-implementor/references/memory-protocol.md` | Where knowledge lives and when it is written |

The template hash covers the `managed` list of `template.json` and every file under its sources. `README.md` and `template.json` are not hashed as files.

A new template version must not turn a managed file path into a folder, or a folder into a file: `update` cannot apply that change.

## Prerequisites

- A bot **created in the Orca UI first**, so that `<bot-home>/bot.json` exists with a string `id` and `name`.
- The EVCrate CLI.
- A local git checkout of the project.
- **The bot is idle** whenever you run `--apply`: no running chat turn. Pause the bot in Orca when possible.

`<bot-home>` is `~/.orca/bots/<bot-name>`. `<bot-name>` is that folder's name: lowercase letters, digits and hyphens, starting with a letter or digit, at most 63 characters.

`<state-home>` is `~/.local/state/evcrate` by default (`--home` moves it). With `EVCRATE_STATE_HOME` or `XDG_STATE_HOME` set, it is the `evcrate` folder inside that path. `--state-home` names the folder itself.

## Install

Preview, then apply with the same flags:

```bash
evcrate bots install --template orca-project-bot --name <bot-name> \
  --project-id <id> --project-name "<display name>" --project-root <absolute-path> \
  --dry-run

evcrate bots install --template orca-project-bot --name <bot-name> \
  --project-id <id> --project-name "<display name>" --project-root <absolute-path> \
  --apply
```

| Option | Meaning |
|---|---|
| `--branch <ref>` | Default branch. Read from `.git/HEAD` when omitted; pass it for a detached checkout or a linked worktree. |
| `--stack "<text>"` | Stack summary for the SOUL, up to 120 characters |
| `--bot-home <absolute-path>` | A bot home outside the default folder |
| `--template-dir <path>` | Another copy of this template (development) |
| `--force` | Overwrite existing content after a backup (see below) |
| `--json` | Machine-readable result |

`--project-name` is at most 60 characters.

**Existing content.** When `SOUL.md` is customised (not Orca's `Describe <name> here: …` placeholder), or a file of the skill already exists, install returns `conflict` `DRIFT_DETECTED` and writes nothing. Merge by hand, or rerun with `--force` (a backup is taken). A bot that already has a manifest returns `ALREADY_INSTALLED`: use `update`.

Restart the bot after install. Then add your own practices under `## Project Practices` in its `SOUL.md`, and tell the coordinator bot which project this bot serves.

## List, status and update

```bash
evcrate bots list [--template orca-project-bot] [--json]
evcrate bots status (--name <bot-name> | --all) [--json]
evcrate bots update (--name <bot-name> | --all) [--template orca-project-bot] \
  [--template-dir <path>] [--force] (--dry-run | --apply) [--json]
```

Run `update` with `--dry-run` first, then with `--apply`.

- `update` replaces the skill's tracked files and the managed blocks of `SOUL.md`, and adds new seed lines. A block the template dropped is removed and a new one is appended. Everything else in `SOUL.md` stays as it is.
- Local edits to managed content return `DRIFT_DETECTED`; `--force` overwrites them after a backup.
- **Unreadable markers.** When a marker of `SOUL.md` was removed or edited, or the file was saved with CRLF line endings, `update` returns `markers-corrupted`, with or without `--force`. Fix the markers, or delete `SOUL.md` and run `update --force` to render it again.
- **Identity.** The manifest stores the bot's Orca ID and name. The coordinator addresses it as `bot:<orcaBotName>`. If `bot.json` gets another ID, `status` reports `identity-mismatch` and `update` returns `IDENTITY_MISMATCH` unless you pass `--force`.
- **Copies.** A copied bot home such as `<bot-name>.bak-*` is listed as `orphan` and never updated.

## What the CLI never touches

`AGENTS.md`, `CLAUDE.md`, `bot.json` (Orca writes them), everything under `memory/`, existing `MEMORY.md` lines, and your own skill folders.

The CLI keeps its own record in `<bot-home>/.evcrate/bot-manifest.json` and an index in `<state-home>/orca-bots.json`.

## Project skills

A project skill can come from either place. Template updates leave both alone:

- Orca's per-bot project skills (`skillProjects`), for local Claude, Codex or Pi repository skills.
- Folders copied to `<bot-home>/skills/<project>-*/`, for bot-only workflows, remote hosts, shared bots or Antigravity bots.

## Memory

See the [memory protocol](skills/evc-project-implementor/references/memory-protocol.md). A line retired with `orca bot memory forget` is not seeded again.

## Permissions

The bot edits worktrees outside its own folder (`~/orca/workspaces/<repo>/<worktree>/`). In Phase 7 live smoke (`plans/261213-2319-orca-project-bot-implementor/reports/phase-07-smoke-a-b.md`), an `antigravity` Orca bot ran with default Orca bot settings (`"agent": "antigravity"`, no extra permission overrides) and edited external worktrees with zero interactive prompts; other harnesses were not tested in that role. See `docs/orca-bot-architecture.md#7-orca-permission-mode-verified-in-live-smoke`.

## Restore and uninstall

Every `--apply` that replaces something first copies it to `<state-home>/bot-backups/<bot-name>-<timestamp>[-N]/`, with a `backup.json`.

**Never copy a backed-up `SOUL.md` or `MEMORY.md` over the current file.** Both grow after a run, and that would erase the practices and memory added since.

To undo a run by hand (the newest one first):

1. Stop or pause the bot.
2. Open `backup.json` in that run's backup folder.
3. Copy each backed-up file except `SOUL.md` and `MEMORY.md` back to `<bot-home>/<path>`.
4. In `SOUL.md`, compare with the backup and bring back only what the run replaced. Retire the lines the run added to `MEMORY.md` with `orca bot memory forget`.
5. Delete the other files it lists as absent before. Then remove the folders it lists as created, deepest first, if empty.
6. Check with `evcrate bots status --name <bot-name>`. After undoing an install, also do uninstall step 6.

To uninstall, including files that later updates added:

1. Stop or pause the bot.
2. Delete `<bot-home>/skills/evc-project-implementor/`. If `--force` replaced your own files there, copy them back from that run's backup.
3. In `SOUL.md`, delete both managed blocks with their markers, and rewrite the purpose line and `## Project Identity`, which came from the template. Keep `## Project Practices`. If the install replaced your own `SOUL.md`, take that text from its backup.
4. Retire each seed line: `orca bot memory forget --bot <name> --fact '<whole line>'`, where `<name>` is the bot's name in `orca bot list` (write an apostrophe as `'\''`).
5. Delete `<bot-home>/.evcrate/`.
6. If `status` still lists the bot as `missing`, remove its entry from `<state-home>/orca-bots.json`.
