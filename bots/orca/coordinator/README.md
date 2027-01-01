# EVCrate coordinator bot kit for Orca

## Purpose

Two layers:

- **EVCrate** supplies the roles, commands and rules. It runs natively in whatever harness loads it.
- **This kit** makes one Orca bot the coordinator: it runs EVCrate lifecycles as steps, sends each listed role to an Orca worker on its route, checks the evidence and asks you at the gates.

The kit is plain files. It has no scripts and grants no permissions. `evcrate bots` installs and updates it.

## Contents

| File | What it is |
|---|---|
| `template.json` | Template ID, version and the managed targets |
| `SOUL.md` | The bot's purpose, plus two managed blocks: `how-i-work` and `never` |
| `memory-seed.md` | Lines added once to the bot's `MEMORY.md` |
| `skills/evc-orca-coordinator/SKILL.md` | The coordination ability: 12 steps, rules, run ledger |
| `skills/evc-orca-coordinator/references/workflow-map.md` | EVCrate lifecycles as role steps and gates, plus the command and fix route tables |
| `skills/evc-orca-coordinator/references/task-spec-template.md` | Worker spec template with examples |
| `skills/evc-orca-coordinator/references/harness-invocation.md` | Command and actor forms and file paths per harness (path resolution matrix) |
| `skills/evc-orca-coordinator/references/terminal-workers.md` | Opt-in: run workers in terminals instead of chats |
| `skills/evc-orca-coordinator/references/project-bot-implementor.md` | Send code changes to a project's own bot |

## Prerequisites

- Orca with experimental orchestration enabled, and a bot **created in the Orca UI first** for this role, so that `<bot-home>/bot.json` exists.
- **The bot is idle** whenever you run `--apply`: no running chat turn. Pause the bot in Orca when possible.
- The CLI of every harness you route to, installed and signed in.
- The EVCrate CLI. Install step 3 publishes it to your home folder.
- Node.js on `PATH`.
- Optional: project bots installed with `evcrate bots install` ([project-bot kit](../project-bot/README.md)).

`<bot-home>` is `~/.orca/bots/<bot-name>`. `<state-home>` is `~/.local/state/evcrate` by default. The [project-bot kit](../project-bot/README.md#prerequisites) has the rules for both.

## Install or update

1. Install the kit. Preview, then apply with the same flags:

   ```bash
   evcrate bots install --template orca-coordinator --name <bot-name> --dry-run
   evcrate bots install --template orca-coordinator --name <bot-name> --apply
   ```

   The Coordinator belongs to no project, so a project option such as `--project-id` is a usage error. `--bot-home`, `--template-dir`, `--force` and `--json` work as for a project bot.

2. For a bot installed this way before, update it instead. Install returns `ALREADY_INSTALLED` for it.

   ```bash
   evcrate bots update --name <bot-name> --dry-run
   evcrate bots update --name <bot-name> --apply
   ```

   Update replaces the ability's files and the managed blocks of `SOUL.md`, and adds new memory lines. Your own `SOUL.md` text outside the blocks stays. `evcrate bots update --all` includes the Coordinator; local edits to managed content of any bot stop that whole run with `DRIFT_DETECTED`.

3. Publish EVCrate to your home folder, unless this version is published already. Orca mode has no effect until one harness is published.

   **Back up first:** `publish --apply` replaces whole settings files in your home folder, and your own changes in them are lost. These commands copy each one you have. Compare it with its copy afterwards. The backup guidance is in `docs/upgrade-backup-and-leftover-guidance.md` of the EVCrate repository.

   ```bash
   for f in .claude/settings.json .claude/.evcrate.json .claude/.evcrateignore \
     .codex/config.toml .codex/hooks.json .codex/.evcrateignore \
     .gemini/config/hooks.json .gemini/config/.evcrate.json .gemini/config/.evcrateignore \
     .pi/.evcrate.json .pi/.evcrateignore .pi/agent/evcrate/.evcrateignore \
     .omp/agent/.evcrate.json .omp/agent/.evcrateignore .omp/agent/evcrate/.evcrateignore \
     .copilot/.evcrate.json .copilot/.evcrateignore .copilot/evcrate/.evcrateignore \
     .evcrate-vscode/.evcrateignore .evcrate-vscode/evcrate/.evcrateignore; do
     if [ -f ~/"$f" ]; then cp -p ~/"$f" ~/"$f".before-publish; fi
   done
   evcrate publish --apply
   ```

4. Turn on Orca mode. This publishes nothing.

   ```bash
   evcrate orchestration set --orchestration-mode orca
   ```

   It creates `~/.evcrate/orchestration.json` with only `"mode": "orca"`. An existing file is never changed: if it holds the other mode, the command returns `conflict` and names the file to edit. Then add `workers.roles` as under [Routes](#routes), or every role runs natively.

5. Restart the bot.

The commands leave everything under `memory/`, existing `MEMORY.md` lines, `AGENTS.md`, `CLAUDE.md` and `bot.json` alone. Do not edit the last three by hand: Orca writes them.

### A bot set up by hand

A `SOUL.md` you wrote, or a Coordinator copied in from an older kit, makes install stop with `DRIFT_DETECTED`. It lists the files and writes nothing. To replace them, add `--force`:

```bash
evcrate bots install --template orca-coordinator --name <bot-name> --force --dry-run
evcrate bots install --template orca-coordinator --name <bot-name> --force --apply
```

- The files it replaces are first copied to `<state-home>/bot-backups/<bot-name>-<timestamp>[-N]/`. The command prints that path.
- The whole `SOUL.md` is replaced. Bring your own lines back from the backup, outside the managed blocks.
- Only missing memory lines are added.
- Files the kit no longer has stay in the ability folder. Remove this one by hand if it is there: `<bot-home>/skills/evc-orca-coordinator/references/antigravity-cli-surface.md`.

## Verify

1. The bot lists `evc-orca-coordinator` among its abilities, and both harness links resolve:

   ```bash
   ls -L <bot-home>/.claude/skills/evc-orca-coordinator/references <bot-home>/.agents/skills/evc-orca-coordinator/references
   ```

2. The kit is reported as `current`:

   ```bash
   evcrate bots status --name <bot-name>
   ```

3. Before any bot chat turn, memory shows additions only, compared with the backup of the run. Skip this if the backup has no `MEMORY.md`.

   ```bash
   diff <state-home>/bot-backups/<bot-name>-<timestamp>/MEMORY.md <bot-home>/MEMORY.md
   ```

4. Dry run in the bot chat: "For plan `<path>`, phase `<n>`: list the steps, the route each role resolves to and the worktree you would use. Start no workers and change nothing."

## Routes

The bot takes routes only from `orchestration.json`: the workspace file `.evcrate/orchestration.json` if present, else `~/.evcrate/orchestration.json`. The two are not merged.

```json
{
  "mode": "orca",
  "workers": {
    "roles": {
      "evc-tester": { "harness": "<orca agent id>", "model": "<base model id>", "effort": "<level>" }
    }
  }
}
```

A role under `workers.roles` runs as its own Orca worker. Other roles run as native subagents. `"mode": "native"` turns Orca dispatch off. `model` is optional, and so is `effort`, which needs `model`.

Before you add `effort`, publish every target installed in your home folder (back up first, as in install step 3), then update this bot to kit `1.1.0` and restart it. An older selector stops all dispatch on the field, and an older kit ignores it. Level spelling, what is verified per harness and rollback are under [coordinator bot routing](../../../docs/system-architecture.md#coordinator-bot-routing).

### Quota fallback

So that a step keeps going when a worker hits a quota or rate limit, give a route an ordered `fallbacks` list of up to four complete routes, or set `workers.fallbacks` for every route without its own list:

```json
{
  "mode": "orca",
  "workers": {
    "fallbacks": [{ "harness": "claude", "model": "<base model id>" }],
    "onQuotaExhausted": "native",
    "roles": {
      "evc-tester": {
        "harness": "omp", "model": "<base model id>", "effort": "<level>",
        "fallbacks": [{ "harness": "agy", "model": "<base model id>" }]
      }
    }
  }
}
```

On a quota stop the bot stops that worker and starts a fresh one on the next route, in the same worktree, then reports which routes hit a limit. A route's own list replaces `workers.fallbacks`; `"fallbacks": []` turns the shared list off for that route. After the last route, `onQuotaExhausted` decides: `stop` (the default) stops the step, `native` runs it as a native subagent. Any other failure still stops the step. Publish every installed target, then update this bot to kit `1.2.0`, before you add these fields: an older selector stops all dispatch on them, and an older kit ignores them.

## Project bots

A [project bot](../project-bot/README.md) implements code changes for one project.

- Add one line per project to the coordinator's `MEMORY.md`: `project <project-id> -> bot:<orcaBotName>`.
- The coordinator checks that line against `evcrate bots status --all --json` and addresses the bot as `bot:<orcaBotName>`, the name in its `bot.json`.
- The coordinator passes `evc-cmd-*` commands to the bot as a file path and the steps to follow, and the actor body only on a new chat. This needs project-bot template `1.2.0`.
- **Rollout of a new project-bot template.** After installing the EVCrate release that carries it, run `evcrate bots update --all --dry-run`, then `evcrate bots update --name <bot-name> --apply` for each bot, only while that bot is idle. Until then an older bot is reported as `outdated` and the coordinator's discovery stops.
- When the owner names a model or effort, the coordinator runs `orca bot set` while the bot is idle. The setting is bot-wide and stays until changed.
- The permission mode a project bot needs is recorded in `docs/orca-bot-architecture.md`.

## Updating the workflow map

`references/workflow-map.md` cites the command section each lifecycle mirrors. After EVCrate commands change, compare those sections, edit the map in an EVCrate checkout and raise `templateVersion` in `template.json`. Then update the bot from that copy of the kit:

```bash
evcrate bots update --name <bot-name> --template-dir <checkout>/bots/orca/coordinator --apply
```

The routing test checks the two route tables against the command files and `evc-cmd-fix.md`. It reads repository files only: no model and no network.

```bash
node --test tests/bots/workflow-map-routing.test.mjs
```

## Uninstall

1. Stop or pause the bot.
2. Remove `<bot-home>/skills/evc-orca-coordinator/`.
3. In `SOUL.md`, delete both managed blocks with their markers and the purpose line. If the install replaced your own `SOUL.md`, take that text from its backup.
4. Delete `<bot-home>/.evcrate/`.
5. If `evcrate bots status --all` still lists the bot as `missing`, remove its entry from `<state-home>/orca-bots.json`.
6. Restart the bot. Memory lines added at install can stay.
