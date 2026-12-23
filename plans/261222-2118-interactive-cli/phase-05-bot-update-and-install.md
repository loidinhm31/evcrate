# Phase 05: Bot update and install

## Context Links

- [plan.md](./plan.md) (A1, A3, A5, D6, B1)
- `src/bots/bot-operations.ts`, `src/bots/bot-inventory.ts`, `src/bots/bot-registry.ts`, `src/bots/bot-inputs.ts`, `src/bots/bot-update-plan.ts`
- `src/context/path-resolution.ts` (`resolveProjectRoot`, `resolveHomeRoot`), `src/protocol/validation.ts` (`validateProjectId`)
- Tests to follow: `tests/cli/bots-cli.test.mjs`, `tests/bots/bots-test-helpers.mjs`

## Overview

Priority P2, status Done (2026-12-23). The owner's main example: show all bots, select, Enter, updated. Also overwrite a bot that has local edits after an extra confirmation, and install a project bot or the Coordinator into a bot home that Orca has created.

## Key Insights

- `bots update --all` stops the whole run if any bot conflicts. Running `bots update --name <bot>` once per selected bot isolates failures.
- `bots status` reports `drifted` before `outdated`, so a bot with local edits can also be outdated.
- `resolveBotByName` (`bot-registry.ts:105-115`) ignores `orphan` copies and prefers a live bot over a stale `missing` entry. Counting equal names would wrongly disable a healthy bot that has a backup copy beside it.
- A dry run of a bot with local edits returns `DRIFT_DETECTED` and an empty action list (`bot-update-plan.ts:79`); only a dry run with `--force` shows what would be written. `bots install` does the same (`bot-install-plan.ts`). A dry run never locks or writes, with or without `--force` (`bot-operations.ts:58`).
- `--force` also skips the identity check, and it does not repair unreadable SOUL markers (`markers-corrupted`). The menu must therefore decide who may be overwritten; the flag does not.
- `main()` checks the project folder more strictly than `resolveProject`: a trailing slash or a symlinked parent gives `PATH_UNSAFE`. `resolveProject` without a branch fails in a linked worktree or on a detached HEAD, and an invalid project id has no explanation text.

## Requirements

Update:
- List every bot: name, state, installed → available version, project (`-` for the Coordinator).

| State | Row |
|---|---|
| `outdated` | Selectable, preselected |
| `current` | Disabled, "up to date" |
| `drifted`, readable, no `markers-corrupted` | Selectable, not preselected, "local edits: overwrite" and the changed files |
| `drifted` with `markers-corrupted`, or an `error` | Disabled, reason and the dry-run command to inspect it |
| `identity-mismatch`, `missing`, `orphan` | Disabled, reason |
| Name still ambiguous under the `resolveBotByName` rule | Disabled, "name used twice" |

- Enter runs a dry run without `--force` for every selected bot. For an `outdated` bot it shows the files it would change; a conflict drops the bot and names it.
- For a `drifted` bot, that first dry run must return `DRIFT_DETECTED` without `markers-corrupted`; its list is the local edits. `IDENTITY_MISMATCH` or any other failure drops the bot. If the edits are gone, treat it as a normal update. Only then run `--dry-run --force`, which shows every file to be created, overwritten or deleted.
- One confirmation for the normal updates, which says the bots must be idle. Then **one extra confirmation per bot with local edits** (default No): it names the local edits and the files from the second dry run, and says a backup is kept. No skips only that bot.
- `--apply --force` runs, and is printed, only for a bot confirmed this way. Before the confirmation, `--force` appears only in the read-only dry run above.
- Update in turn. A conflict or error in one does not stop the others. After each command check the abort signal; on abort stop at once, mark the rest `not run` and return 130 or 143. The summary lists updated, overwritten (with backup folder), failed, declined and not run.

Install:
- Pick a bot home, then what to install: Project bot or Coordinator. With no free home, say that the bot must be created in Orca first.
- Project bot (`--template orca-project-bot`): project folder (default: current folder if it is a Git checkout), project id, project name, branch (blank: read from the repository), stack (blank: not specified).
- Coordinator (`--template orca-coordinator`): no form.
- Dry run, preview, confirm, apply. A conflict shows its files and nothing is written.
- Coordinator installed by hand (the home already has `skills/evc-orca-coordinator/`): only when the dry run returns `DRIFT_DETECTED`, run `--dry-run --force` for the full file list and ask the extra confirmation (default No). It says that the whole `SOUL.md` and the ability files are replaced, that the old ones go to the backup, and that memory is kept. On Yes install with `--force`. For every other conflict, `ALREADY_INSTALLED` included, show the dry-run command and stop.
- After a Coordinator install, show what is left on a new machine: publish to a harness and turn on Orca mode (both in Targets), set `workers.roles`, restart the bot.

## Architecture

- `bot-rows.ts`: pure mapping from the status payload to rows, and the shared overwrite confirmation text. `bots-update-flow.ts`: preview, confirm, loop, summary.
- `src/bots/bot-candidates.ts`: `listInstallableBotHomes(homeRoot)` returns real directories under `~/.orca/bots/` whose name matches `BOT_NAME_PATTERN`, with a readable `bot.json` and no evcrate manifest, and tells whether the Coordinator ability folder is there. The home root comes from `resolveHomeRoot` with the runtime's `env` and `platformHome`.
- `project-form.ts`: normalise the folder with `resolve()`, check it with `resolveProjectRoot`, then with `resolveProject` and a placeholder branch; after the branch answer check again with the real or blank branch. If a blank branch cannot be read, ask for one. A bad project id shows "letters, digits, `.`, `_`, `-`; starts with a letter or digit; at most 128".

## Related Code Files

- Modify: `src/cli/interactive/bots-area.ts`
- Create: `src/cli/interactive/bot-rows.ts`, `src/cli/interactive/bots-update-flow.ts`, `src/cli/interactive/bots-install-flow.ts`, `src/cli/interactive/project-form.ts`, `src/bots/bot-candidates.ts`, `tests/cli/interactive-bots.test.mjs`, `tests/bots/bot-candidates.test.mjs`
- Delete: none.

## Implementation Steps

1. Map each state to a row; test every state, a backup copy beside a healthy bot, and two live bots with one name.
2. Implement preview, confirm, one-by-one apply, abort and summary.
3. Add the overwrite confirmation for bots with local edits.
4. Implement the bot-home listing with symlink, bad JSON and bad name cases.
5. Implement the project form and the project-bot install.
6. Implement the Coordinator install, adoption and next steps.
7. Add the actions to the bots area. If nothing is outdated or installable, say so.

```evcrate-tasks
[
  {
    "id": "bots-update-flow",
    "title": "Select and update bots from the menu",
    "blocked_by": ["orca-mode-command"],
    "allowed_files": ["src/cli/interactive/bot-rows.ts", "src/cli/interactive/bots-update-flow.ts", "src/cli/interactive/bots-area.ts", "tests/cli/interactive-bots.test.mjs"],
    "constraints": ["Run bots update --name once per bot, never --all", "Duplicate names follow the resolveBotByName rule", "Until bots-overwrite-edits lands, drifted rows are disabled", "Tests use temporary homes only"],
    "acceptance": ["Every bot, the Coordinator included, is listed with state and versions, and outdated bots are preselected", "Nothing is written before the confirmation, which defaults to No", "When one of three selected bots conflicts, the other two are updated and the summary names all three", "An abort during the second of three updates leaves the third as not run and returns 130 or 143", "A backup copy of a bot home does not disable the live bot"],
    "verification": ["npm run build", "node --test tests/cli/interactive-bots.test.mjs", "npm run test:bots"]
  },
  {
    "id": "bots-overwrite-edits",
    "title": "Offer to overwrite a bot that has local edits",
    "blocked_by": ["bots-update-flow"],
    "allowed_files": ["src/cli/interactive/bot-rows.ts", "src/cli/interactive/bots-update-flow.ts", "tests/cli/interactive-bots.test.mjs"],
    "constraints": ["Use --force with --apply only for a drifted bot confirmed in its own extra confirmation", "Use --force with --dry-run only after a dry run without it returned DRIFT_DETECTED and no markers-corrupted", "Never pass --force for identity-mismatch, missing, orphan, unreadable or markers-corrupted bots", "The extra confirmation defaults to No"],
    "acceptance": ["Drifted bots are selectable, not preselected, and show their changed files", "The extra confirmation lists every file to be created, overwritten or deleted", "A bot whose identity changed after the list was shown is dropped, and no command with --force runs for it", "Without the extra Yes the bot home stays unchanged and other bots still update", "With it the files are overwritten and the summary names the backup folder", "The printed apply command contains --force only for the confirmed bot"],
    "verification": ["npm run build", "node --test tests/cli/interactive-bots.test.mjs"]
  },
  {
    "id": "bots-install-flow",
    "title": "Install a project bot from the menu",
    "blocked_by": ["bots-overwrite-edits"],
    "allowed_files": ["src/bots/bot-candidates.ts", "src/cli/interactive/project-form.ts", "src/cli/interactive/bots-install-flow.ts", "src/cli/interactive/bots-area.ts", "tests/bots/bot-candidates.test.mjs", "tests/cli/interactive-bots.test.mjs"],
    "constraints": ["The listing is read-only and does not follow symlinks", "Validate with resolveProjectRoot and resolveProject; add no second rule set", "Never pass --force for a project-bot install"],
    "acceptance": ["Only Orca bot homes without an evcrate manifest are offered", "A folder with a trailing slash is accepted, and one with a symlinked parent is refused in the form, not after it", "A linked worktree passes the folder step, and a branch is asked for when it cannot be read", "An invalid project id shows the allowed characters and asks again", "A customised SOUL.md gives a conflict and leaves the bot home unchanged"],
    "verification": ["npm run build", "node --test tests/bots/bot-candidates.test.mjs", "node --test tests/cli/interactive-bots.test.mjs", "npm run test:bots"]
  },
  {
    "id": "coordinator-install-flow",
    "title": "Install the Coordinator from the menu",
    "blocked_by": ["bots-install-flow"],
    "allowed_files": ["src/cli/interactive/bots-install-flow.ts", "src/cli/interactive/bots-area.ts", "tests/cli/interactive-bots.test.mjs"],
    "constraints": ["Ask for no project details", "Offer overwriting only when the Coordinator ability folder already exists and the dry run returned DRIFT_DETECTED", "Each file under 200 lines"],
    "acceptance": ["On a new home with an Orca-made bot folder, the Coordinator is installed by selecting and confirming only", "A Coordinator installed by hand is adopted only after the extra Yes, with a backup and its memory lines kept", "That confirmation says the whole SOUL.md is replaced and defaults to No", "ALREADY_INSTALLED never leads to an overwrite offer", "The remaining setup steps are shown after the install", "The installed Coordinator then appears in Update"],
    "verification": ["npm run build", "node --test tests/cli/interactive-bots.test.mjs", "npm run test:bots"]
  }
]
```

## Todo List

- [x] <!-- evcrate-task:bots-update-flow --> Select and update bots from the menu
- [x] <!-- evcrate-task:bots-overwrite-edits --> Offer to overwrite a bot that has local edits
- [x] <!-- evcrate-task:bots-install-flow --> Install a project bot from the menu
- [x] <!-- evcrate-task:coordinator-install-flow --> Install the Coordinator from the menu

## Success Criteria

- With four bots in a temporary home (outdated, current, drifted, outdated Coordinator), Enter and one Yes update exactly the two outdated ones. The drifted one changes only after its own extra Yes.

## Risk Assessment

- Local edits lost by a wrong key: not preselected, a separate confirmation that defaults to No, files named, and the engine's backup.
- A bot changes between preview and apply: the existing apply step checks file hashes again and reports a conflict. A confirmed overwrite still leaves the replaced version in the backup.
- evcrate cannot tell whether a bot is idle: the confirmation asks the owner to check.

## Security Considerations

- Bot homes hold private memory; show only names, states, versions, project fields and file paths, never file contents.

## Next Steps

- [Phase 06](./phase-06-publish-and-recovery.md) adds the targets area.
