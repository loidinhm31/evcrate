# EVCrate coordinator bot kit for Orca

## Purpose

Two layers:

- **EVCrate** supplies the roles, commands and rules. It runs natively in whatever harness loads it.
- **This kit** makes one Orca bot the coordinator: it runs EVCrate lifecycles as steps, sends each listed role to an Orca worker on its route, checks the evidence and asks you at the gates.

The kit is plain files. It has no scripts and grants no permissions.

## Contents

| File | What it is |
|---|---|
| `SOUL.md` | The bot's purpose, how it works, what it never does |
| `memory-seed.md` | Lines to add to the bot's `MEMORY.md` |
| `skills/evc-orca-coordinator/SKILL.md` | The coordination ability: 12 steps, rules, run ledger |
| `skills/evc-orca-coordinator/references/workflow-map.md` | EVCrate lifecycles as role steps and gates, plus the command and fix route tables |
| `skills/evc-orca-coordinator/references/task-spec-template.md` | Worker spec template with examples |
| `skills/evc-orca-coordinator/references/harness-invocation.md` | Command and actor forms and file paths per harness (path resolution matrix) |
| `skills/evc-orca-coordinator/references/terminal-workers.md` | Opt-in: run workers in terminals instead of chats |
| `skills/evc-orca-coordinator/references/project-bot-implementor.md` | Send code changes to a project's own bot |

## Prerequisites

- Orca with experimental orchestration enabled, and a bot created for this role.
- The CLI of every harness you route to, installed and signed in.
- EVCrate installed and published to your home folder, in a version whose route selector reports `source`.
- Node.js on `PATH`.
- Optional: project bots installed with `evcrate bots install` ([project-bot kit](../project-bot/README.md)).

## Install or update

Run from the kit folder. `<bot-home>` is the bot's folder, usually `~/.orca/bots/<bot-name>`, written without a trailing slash. Install only adds or replaces; it never removes memory.

1. Back up the bot home. Do not go on without the backup.

   ```bash
   cp -a <bot-home> <bot-home>.bak-<yymmdd>
   ```

2. Copy the SOUL. It replaces the existing one; the old one stays in the backup.

   ```bash
   cp SOUL.md <bot-home>/SOUL.md
   ```

3. Replace the ability folder, and only that folder.

   ```bash
   mkdir -p <bot-home>/skills
   rm -rf <bot-home>/skills/evc-orca-coordinator
   cp -r skills/evc-orca-coordinator <bot-home>/skills/
   ```

4. Publish EVCrate with Orca routing on. An existing `~/.evcrate/orchestration.json` is kept as it is, mode included; a new one holds only `"mode": "orca"`. Either way, set `mode` and `workers.roles` as under [Routes](#routes), or every role runs natively.

   **Back up first:** `publish --apply` can overwrite your own settings and hooks in `~/.claude/settings.json`, `~/.codex/config.toml`, `~/.codex/hooks.json` and `~/.gemini/config/hooks.json`. Compare each with its copy afterwards.

   ```bash
   for f in .claude/settings.json .codex/config.toml .codex/hooks.json .gemini/config/hooks.json; do
     if [ -f ~/"$f" ]; then cp -p ~/"$f" ~/"$f".before-publish; fi
   done
   evcrate publish --apply --orchestration-mode orca
   ```

5. Add the memory lines. For each bullet in `memory-seed.md`, check whether its text (without the date) is already in `<bot-home>/MEMORY.md`. Add only the missing ones, with today's date in place of `YYYY-MM-DD`.
6. Leave the rest alone: do not delete or rewrite anything under `memory/` or any existing `MEMORY.md` line, and do not edit `AGENTS.md`, `CLAUDE.md` or `bot.json` (Orca writes them).
7. Restart the bot.

## Verify

1. The bot lists `evc-orca-coordinator` among its abilities, and both harness links resolve:

   ```bash
   ls -L <bot-home>/.claude/skills/evc-orca-coordinator/references <bot-home>/.agents/skills/evc-orca-coordinator/references
   ```

2. Before any bot chat turn, memory shows additions only, compared with the backup:

   ```bash
   diff <bot-home>.bak-<yymmdd>/MEMORY.md <bot-home>/MEMORY.md
   diff -r <bot-home>.bak-<yymmdd>/memory <bot-home>/memory
   ```

   Skip the second command if the bot had no `memory/` folder.

3. Dry run in the bot chat: "For plan `<path>`, phase `<n>`: list the steps, the route each role resolves to and the worktree you would use. Start no workers and change nothing."

## Routes

The bot takes routes only from `orchestration.json`: the workspace file `.evcrate/orchestration.json` if present, else `~/.evcrate/orchestration.json`. The two are not merged.

```json
{
  "mode": "orca",
  "workers": {
    "roles": {
      "evc-tester": { "harness": "<orca agent id>", "model": "<model id>" }
    }
  }
}
```

A role under `workers.roles` runs as its own Orca worker. Other roles run as native subagents. `"mode": "native"` turns Orca dispatch off. `model` is optional.

## Project bots

A [project bot](../project-bot/README.md) implements code changes for one project.

- Add one line per project to the coordinator's `MEMORY.md`: `project <project-id> -> bot:<orcaBotName>`.
- The coordinator checks that line against `evcrate bots status --all --json` and addresses the bot as `bot:<orcaBotName>`, the name in its `bot.json`.
- The coordinator passes `evc-cmd-*` commands to the bot as a file path and the steps to follow, and the actor body only on a new chat. This needs project-bot template `1.2.0`.
- **Rollout of a new project-bot template.** After installing the EVCrate release that carries it, run `evcrate bots update --all --dry-run`, then `evcrate bots update --name <bot-name> --apply` for each bot, only while that bot is idle. Until then an older bot is reported as `outdated` and the coordinator's discovery stops.
- When the owner names a model or effort, the coordinator runs `orca bot set` while the bot is idle. The setting is bot-wide and stays until changed.
- The permission mode a project bot needs is recorded in `docs/orca-bot-architecture.md`.

## Updating the workflow map

`references/workflow-map.md` cites the command section each lifecycle mirrors. After EVCrate commands change, compare those sections, edit the map, and repeat install steps 1 and 3.

The routing test checks the two route tables against the command files and `evc-cmd-fix.md`. It reads repository files only: no model and no network.

```bash
node --test tests/bots/workflow-map-routing.test.mjs
```

## Uninstall

1. Remove `<bot-home>/skills/evc-orca-coordinator/`.
2. Restore the SOUL from the backup: `cp <bot-home>.bak-<yymmdd>/SOUL.md <bot-home>/SOUL.md`.
3. Restart the bot. Memory lines added at install can stay.
