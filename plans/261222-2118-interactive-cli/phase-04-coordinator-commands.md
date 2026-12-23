# Phase 04: Coordinator commands and Orca mode command

## Context Links

- [plan.md](./plan.md) (D6, B1, B4, B5, P1, Interface changes)
- `src/cli/bots-arguments.ts`, `src/cli/arguments.ts` (line 228), `src/cli/bots-command.ts`, `src/bots/bot-template-registry.ts`, `src/bots/bot-operations.ts`
- Orca mode: `src/cli/orchestration-mode-seed.ts`, `src/cli/dispatch.ts` (lines 446-464), `src/cli/output.ts`, `src/cli/main.ts` (`commandLabel`)

## Overview

Priority P2, status Done (2026-12-23). `evcrate bots install --template orca-coordinator --name <bot>` installs the Coordinator, and `bots update` keeps it current. A small command turns on Orca mode without publishing (P1). The menu in phases 5 and 6 calls these commands.

## Key Insights

- `UNBUNDLED_TEMPLATES` in the registry makes the template fail with `CAPABILITY_UNSUPPORTED` today. Two tests assert that and must change: `tests/bots/bot-template-loader.test.mjs:95` and `tests/cli/bots-cli.test.mjs:130-132`.
- `validateBotsOptions` sees only which options are present, not their values. Requiring project options per template needs the `--template` value too.
- `bots update --all` and `bots status --all` work on every manifest found, so they include the Coordinator without further change.
- The bot home must exist first: Orca creates it, and evcrate only reads `bot.json`.
- Most bot tests build their install options with `installOptions()` in `tests/bots/bots-test-helpers.mjs:55-60`, and `tests/bots/bot-change-plan.test.mjs:39-48` overrides single project fields. Both break when `InstallOptions` changes, so they belong to the same task.

How Orca mode is turned on today:
- `--orchestration-mode` is accepted only with `publish --apply` (`src/cli/arguments.ts:232-236`).
- The file is written only after a publish has committed (`src/cli/dispatch.ts:447-449`). That publish plans and applies every selected harness, all seven without `--target` (`src/distribution/publication.ts:844-907`); the VS Code steps follow (`dispatch.ts:451-464`).
- The write itself needs no harness data: it creates `{"mode":"orca"}` in `<root>/.evcrate/orchestration.json` and leaves an existing file alone (`src/cli/orchestration-mode-seed.ts:9-41`).
- The Coordinator reads the mode through `orchestration-mode.cjs` from an installed harness folder. The setting therefore has no effect until one harness has been published once; after that, no publish is needed.

## Requirements

- Install for `orca-coordinator` needs `--template` and `--name`. It accepts `--bot-home`, `--template-dir` and `--force`. `--project-id`, `--project-name`, `--project-root`, `--branch` and `--stack` are usage errors (exit 2), so a wrong template is noticed.
- Install for `orca-project-bot`, and for an unknown template id, keeps today's required options and errors.
- `list`, `status` and `update` accept the template and return `project: null` for it.
- A Coordinator installed by hand: install stops with `DRIFT_DETECTED` and lists the files; `--force` replaces them after the automatic backup and adds only missing memory lines (B1).

Orca mode command (P1):
- `evcrate orchestration set --orchestration-mode orca|native [--scope home|project] [--project-root <path>] [--home <path>] [--json]`. Scope defaults to home. No new flag. A missing mode or a publish-only option such as `--target` is a usage error (exit 2).
- It writes only the mode file, with the code publish uses today. It reads no build, takes no publish lock and touches no harness folder.

| File before | Result | Exit |
|---|---|---|
| Missing | Created, `applied` | 0 |
| Same mode | Unchanged, `ok` | 0 |
| Other mode | Unchanged, `conflict`; says which file to edit (B5) | 4 |
| Not valid JSON, or no valid mode | Unchanged, `VALIDATION_INVALID` | 3 |
| Symlink or not a regular file | Unchanged, `PATH_UNSAFE` | 3 |

## Architecture

- The registry entry gains `needsProject` (`false` only for `orca-coordinator`) and exports `templateNeedsProject(id)`, which returns `true` for an unknown id. The parser and `installBot` use the same function; the library rejects a missing or an unexpected project as well.
- `InstallOptions` carries `project: ProjectInputs | null`. `bots-command.ts` builds it from the options. The test helper `installOptions()` puts flat project overrides into `project`, so its callers stay unchanged.
- `src/cli/orchestration-command.ts` validates, calls the `seed` function exported from `orchestration-mode-seed.ts`, compares the mode of an existing file and returns an `evcrate-cli` result with scope, path and mode. `output.ts` renders it separately; today every successful `evcrate-cli` result is rendered as a bots result (line 107).

## Related Code Files

- Modify: `src/bots/bot-template-registry.ts`, `src/bots/bot-operations.ts`, `src/cli/bots-arguments.ts`, `src/cli/arguments.ts`, `src/cli/bots-command.ts`, `src/cli/orchestration-mode-seed.ts`, `src/cli/dispatch.ts`, `src/cli/main.ts`, `src/cli/output.ts`, `tests/bots/bot-template-loader.test.mjs`, `tests/bots/bot-operations.test.mjs`, `tests/bots/bot-change-plan.test.mjs`, `tests/cli/arguments.test.mjs`, `tests/bots/bots-kit-integration.test.mjs`, `tests/bots/bots-test-helpers.mjs`, `tests/cli/bots-arguments.test.mjs`, `tests/cli/bots-cli.test.mjs`, `tests/cli/package-smoke.test.mjs`, `bots/orca/coordinator/README.md`
- Create: `src/cli/orchestration-command.ts`, `tests/cli/orchestration-command.test.mjs`
- Delete: none.

## Implementation Steps

1. Register the template and add `templateNeedsProject`; remove the unbundled list.
2. Pass the parsed template value into `validateBotsOptions`; split the required options.
3. Make the project nullable in `installBot`, `bots-command.ts` and the test helper.
4. Change the two tests that expect `CAPABILITY_UNSUPPORTED`; keep that check for an unknown id.
5. Test through the CLI in a temporary home: install, second install (`ALREADY_INSTALLED`), update after a kit change, local edit, adoption of a hand-made install, and `update --all` with a project bot beside it.
6. Rewrite "Install or update" in the kit README around the commands. Keep the publish, routes, restart and verify steps. Say that an older hand install may leave files the kit no longer has in the ability folder; they are listed there for manual removal.
7. Add the Orca mode command with tests for every row of its table and both scopes. In kit README step 4, publish without the flag and then run the command.

```evcrate-tasks
[
  {
    "id": "coordinator-bots-commands",
    "title": "Accept the Coordinator template in evcrate bots",
    "blocked_by": ["bots-without-project"],
    "allowed_files": ["src/bots/bot-template-registry.ts", "src/bots/bot-operations.ts", "src/cli/bots-arguments.ts", "src/cli/arguments.ts", "src/cli/bots-command.ts", "tests/bots/bot-template-loader.test.mjs", "tests/bots/bot-operations.test.mjs", "tests/bots/bots-test-helpers.mjs", "tests/bots/bot-change-plan.test.mjs", "tests/cli/bots-arguments.test.mjs", "tests/cli/bots-cli.test.mjs"],
    "constraints": ["Project-bot commands, output and exit codes stay the same", "No new option and no new exit code", "Change test helpers only for the new InstallOptions shape; do not weaken an assertion"],
    "acceptance": ["Install with only template and name works for the Coordinator", "Each project option given for the Coordinator exits 2", "An unknown template id still exits 3 with CAPABILITY_UNSUPPORTED", "Install, update, list and status report project null for the Coordinator where they report a project"],
    "verification": ["npm run build", "npm run test:bots", "npm run test:cli"]
  },
  {
    "id": "coordinator-kit-integration",
    "title": "Prove Coordinator install, update and adoption with the shipped kit",
    "blocked_by": ["coordinator-bots-commands"],
    "allowed_files": ["tests/bots/bots-kit-integration.test.mjs", "tests/bots/bots-test-helpers.mjs", "tests/cli/package-smoke.test.mjs", "bots/orca/coordinator/README.md"],
    "constraints": ["Tests use temporary homes only", "The README keeps the publish backup warning and the routes section"],
    "acceptance": ["Install, update and a repeated update of the shipped kit pass in a temporary home beside a project bot", "A hand-made install stops with DRIFT_DETECTED without force", "Adopting it with force replaces the whole SOUL.md, keeps the old one in the backup and keeps every existing memory line", "The packed package contains the Coordinator template.json", "The README describes the commands and the steps left to do by hand"],
    "verification": ["npm run build", "npm run test:bots", "npm run test:cli", "git diff --check"]
  },
  {
    "id": "orca-mode-command",
    "title": "Set Orca mode without publishing",
    "blocked_by": ["coordinator-kit-integration"],
    "allowed_files": ["src/cli/orchestration-command.ts", "src/cli/orchestration-mode-seed.ts", "src/cli/arguments.ts", "src/cli/dispatch.ts", "src/cli/main.ts", "src/cli/output.ts", "tests/cli/orchestration-command.test.mjs", "tests/cli/arguments.test.mjs", "bots/orca/coordinator/README.md"],
    "constraints": ["Implement exactly the command, results and exit codes under Requirements; no other interface change", "publish --orchestration-mode keeps its behaviour, notices and exit codes", "Never change an existing orchestration.json", "No new flag and no new exit code"],
    "acceptance": ["In a temporary home with one published harness, the command creates the mode file and changes no other file", "It works when the publication handler would fail, which shows that nothing is published", "Every row of the result table is tested, for home and project scope", "The existing publish seeding tests pass unchanged"],
    "verification": ["npm run build", "node --test tests/cli/orchestration-command.test.mjs", "npm run test:cli", "npm run test:bots", "git diff --check"]
  }
]
```

## Todo List

- [x] <!-- evcrate-task:coordinator-bots-commands --> Accept the Coordinator template in evcrate bots
- [x] <!-- evcrate-task:coordinator-kit-integration --> Prove Coordinator install, update and adoption with the shipped kit
- [x] <!-- evcrate-task:orca-mode-command --> Set Orca mode without publishing

## Success Criteria

- In a temporary home that holds only an Orca-made bot folder, two commands install the Coordinator and later update it, with no project option.
- Once a harness is published, one command turns on Orca mode and publishes nothing.

## Risk Assessment

- `bots update --all` in a script now also updates an evcrate-installed Coordinator. That is the purpose. A Coordinator with local edits stops the whole `--all` run, as any bot does today. Name both in the changelog.
- Updating a running Coordinator: the README and the menu ask for an idle bot, as for project bots.

## Security Considerations

- Install never creates or edits `bot.json`, and never touches notes under `memory/`.

## Next Steps

- [Phase 05](./phase-05-bot-update-and-install.md) puts both bot kinds in the menu.
