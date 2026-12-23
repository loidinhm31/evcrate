# Phase 06: Publish to selected harnesses, recovery and Orca mode

## Context Links

- [plan.md](./plan.md) (D2, A2, A3, A7, B2, B3, B4, B5, P1)
- `src/distribution/publication.ts` (dry run, ownership), `src/distribution/publication-inventory.ts` (`readOptionalPublicationMarker`), `src/protocol/publication-payloads.ts` (change actions, `legacyLeftovers`), `src/protocol/validation.ts` (`PERSISTED_TARGETS`), `src/cli/dispatch.ts` (steps after publish)
- [Upgrade and backup guidance](../../docs/upgrade-backup-and-leftover-guidance.md) (files replaced, not merged)

## Overview

Priority P2, status Done (2026-12-23). Publish skills, agents and commands to chosen harnesses, with the changes shown first. Recovery is offered when an earlier publish was interrupted. Orca mode can be turned on without publishing (P1).

## Key Insights

- The dry-run payload lists changes, not ownership. A user's own `~/.claude/settings.json` shows as `update` even when evcrate was never published there, so "installed" must come from the release marker, never from `changes[]`.
- `publication.ts` already reads prior ownership per harness from every marker version (`homePriorOwnership`, `projectPriorOwnership`). `publicationMarkerRecord` alone returns null for version 1 markers, so reuse those two functions.
- One broken harness (`PATH_UNSAFE` for a symlinked folder, `PUBLICATION_FAILED` for a bad settings file) fails a dry run of all seven. That payload is also large: about 5,800 files, roughly 1.2–1.65 MiB against the 2 MiB limit (`VALIDATION_INVALID`).
- A dry run fails with `RECOVERY_FAILED` when an interrupted publish is waiting: send the owner to Recover.
- Any `conflict` change makes apply stop before writing (`PUBLICATION_FAILED`, exit 5), so the menu stops at the preview.
- Project scope writes other paths than home, for example `.antigravity/hooks.json` instead of `.gemini/config/hooks.json`.
- `--orchestration-mode` with `publish --dry-run` is a usage error (`src/cli/arguments.ts:232-236`), so it may only be added to the apply command.
- `src/distribution/index.ts:11` re-exports all of `publication.ts` to the package entry point, so a new export there would become public.
- `defaultPackageRoot` uses the current folder as the package when it is an evcrate checkout, so the menu there publishes that checkout's build.

## Requirements

- Publish: scope (home, or this project using the current folder) → dry run of all harnesses with "Checking harnesses…" → list of the seven harnesses with a summary each.
- If that dry run fails with anything but `RECOVERY_FAILED`, repeat it per harness. A harness that still fails is disabled and shows its error code; the others stay usable. `RECOVERY_FAILED` leads to Recover.
- Row per harness: installed or not installed (from the marker), then counts.

| Change action | Counted as |
|---|---|
| `create`, `merge-create` | add |
| `update`, `merge-update` | update |
| `delete` | delete |
| `noop`, `preserve` | unchanged, not shown |
| `conflict` | conflict, blocks this harness |

- Preselect a harness only when the marker records it, it has at least one add, update or delete, and it has no conflict. A harness that is not installed or is up to date stays selectable but is not preselected. A harness with conflicts is disabled and lists their paths.
- After selection, run a dry run for exactly that selection. Show per harness: counts, every settings file that will be replaced, deleted files (capped, with the remaining number), and old files listed in `legacyLeftovers`, which evcrate will not remove. Advise a backup. A conflict or error stops here.
- Replaced settings files: match the paths of the chosen scope and warn on `update` only. `merge-update` keeps the user's own keys.

| Harness | Home | Project |
|---|---|---|
| claude | `.claude/settings.json`, `.claude/.evcrateignore` | same |
| codex | `.codex/config.toml`, `.codex/hooks.json`, `.codex/.evcrateignore` | same |
| antigravity | `.gemini/config/hooks.json`, `.gemini/config/.evcrateignore` | `.antigravity/hooks.json`, `.agents/hooks.json`, `.antigravity/.evcrateignore` |
| omp | `.omp/agent/.evcrateignore`, `.omp/agent/evcrate/.evcrateignore` | `.omp/.evcrateignore`, `.omp/evcrate/.evcrateignore` |
| pi | `.pi/.evcrateignore`, `.pi/agent/evcrate/.evcrateignore` | same |
| copilot | `.copilot/.evcrateignore`, `.copilot/evcrate/.evcrateignore` | same |
| vscode | `.evcrate-vscode/.evcrateignore`, `.evcrate-vscode/evcrate/.evcrateignore` | same |

- Project scope passes `--project-root=<current folder>` explicitly and shows that folder in the confirmation. It is disabled with a reason when the current folder is an evcrate checkout or the package itself (B3).
- Confirm (default No), then run `publish --apply --scope … --target …`. The existing VS Code questions still appear. When the build does not come from the installed package, the confirmation names the folder it comes from.
- Orca mode question (B4): in home scope, when a Coordinator is installed and `.evcrate/orchestration.json` does not exist in the home root, ask whether to turn on Orca mode (default No). On Yes, add `--orchestration-mode orca` to the apply command only. The question never adds a harness to the selection.
- Orca mode entry (P1): Targets also has "Orca mode", which runs `orchestration set --orchestration-mode orca` after a confirmation (default No) that names the file. It publishes nothing. When every harness is up to date and none is selected, Publish points to this entry. It is disabled with a reason when no harness is installed in the home ("publish a harness first") or the file exists ("already set", with its path, which the owner edits to change it).
- After Orca mode is turned on, say that `workers.roles` must still be set.
- Recover: choose scope, warn to stop agent processes first, confirm, run `recover --scope …`.
- Not on Linux: Targets shows Publish, Recover and Orca mode disabled with the reason "supported on Linux only" (B2). The commands themselves do not change.

## Architecture

- `src/distribution/publication-installed-targets.ts`: `installedPublicationTargets(context, scope)`, read-only, returns the harnesses that own at least one path in the marker. It uses the two ownership functions, the state-path helpers and `assertProjectMarkerBinding`, which `publication.ts` exports for it. No marker means none installed.
- The reader applies the checks of `publishDryRun` first: scope must be `home` for home markers of versions 2 and 3, and project markers must pass `assertProjectMarkerBinding`. It returns only names in `PERSISTED_TARGETS`, so the retired `gemini` is ignored.
- `src/distribution/index.ts` lists the names it re-exports from `publication.ts` instead of `export *`, so the package entry point stays the same. The menu imports the reader directly.
- `publish-summary.ts`: pure functions from payload plus installed list to rows, replaced settings files, deletions and leftovers. `replaced-settings.ts`: the table above.
- `publish-flow.ts`, `recover-flow.ts`: prompts plus the command bridge. `targets-area.ts`: sub-menu, registered in `main-menu.ts`; it checks `(runtime.platform ?? process.platform) !== 'linux'`, as `vscode-settings-registration.ts` does, so tests can set the platform. `orca-mode-flow.ts`: the question and the entry; it finds the file through `resolveHomeRoot` with the runtime's `env` and `platformHome`, never `os.homedir()`.
- A marker error in the reader is shown with its code and leads back to the menu; it never counts as "nothing installed".
- Take the harness list from `PERSISTED_TARGETS`, so a new harness appears without a menu change.

## Related Code Files

- Modify: `src/cli/interactive/main-menu.ts`, `src/distribution/publication.ts` (export existing helpers only), `src/distribution/index.ts` (explicit re-exports)
- Create: `src/distribution/publication-installed-targets.ts`, `src/cli/interactive/replaced-settings.ts`, `src/cli/interactive/publish-summary.ts`, `src/cli/interactive/publish-flow.ts`, `src/cli/interactive/recover-flow.ts`, `src/cli/interactive/targets-area.ts`, `src/cli/interactive/orca-mode-flow.ts`, `tests/distribution/publication-installed-targets.test.mjs`, `tests/cli/interactive-targets.test.mjs`
- Delete: none.

## Implementation Steps

1. Capture dry-run payloads for both scopes in temporary folders. Check the settings table against them, and record size and duration of the full dry run in the phase report.
2. Write the installed-harness reader; test no marker, versions 1, 2 and 3, project scope, a wrong scope and a retired harness. Record the package's exported names before the change and compare them after it.
3. Write the summary functions with tests for every change action, a never-installed harness that has user settings, and both scopes.
4. Write the publish flow with the per-harness fallback; test with the injected `publicationHandler` from `CliRuntime`.
5. Write the recover flow and the targets area; link `RECOVERY_FAILED` to Recover.
6. Test one real publish of one harness into a temporary home, then check that a second run shows it as installed and up to date.
7. Add the Orca mode question and the Orca mode entry.

```evcrate-tasks
[
  {
    "id": "installed-harness-reader",
    "title": "Read which harnesses evcrate has installed",
    "blocked_by": ["coordinator-install-flow"],
    "allowed_files": ["src/distribution/publication.ts", "src/distribution/publication-installed-targets.ts", "src/distribution/index.ts", "tests/distribution/publication-installed-targets.test.mjs"],
    "constraints": ["Read-only: no lock, recovery or migration", "In publication.ts add only the export keyword to existing functions", "Do not derive ownership from the dry-run payload", "The names exported by the package entry point stay the same"],
    "acceptance": ["No marker returns an empty list", "Markers of versions 1, 2 and 3 return the harnesses that own files, for home and project scope", "A bad marker, a marker of the wrong scope or a project marker for another folder fails closed with the existing error", "A retired harness in an old marker is not returned", "A test compares the exported names of publication.ts on the package entry point with the list before this change"],
    "verification": ["npm run build", "node --test tests/distribution/publication-installed-targets.test.mjs", "npm run test:publication"]
  },
  {
    "id": "publish-selected-harnesses",
    "title": "Preview and publish to selected harnesses",
    "blocked_by": ["installed-harness-reader"],
    "allowed_files": ["src/cli/interactive/replaced-settings.ts", "src/cli/interactive/publish-summary.ts", "src/cli/interactive/publish-flow.ts", "tests/cli/interactive-targets.test.mjs"],
    "constraints": ["Publish everything for a harness as today; no per-skill selection", "Apply exactly the scope, folder and harnesses that were previewed", "Tests never publish to the real home or this repository", "Each file under 200 lines"],
    "acceptance": ["All harnesses in PERSISTED_TARGETS are listed with their pending changes", "A harness that was never published is not preselected, even when its settings file exists", "When one harness fails its dry run, it is disabled with its error code and the others can still be published", "Replaced settings files are named for home and project scope before the confirmation, which defaults to No", "The home table contains at least every path that the upgrade guidance lists as replaced", "A marker error is shown with its code and publishes nothing", "Old files evcrate will not remove are listed", "A conflict in the preview shows its paths and no apply command runs", "Project scope is refused in an evcrate checkout, and otherwise the printed command holds the project folder"],
    "verification": ["npm run build", "node --test tests/cli/interactive-targets.test.mjs"]
  },
  {
    "id": "targets-area-and-recovery",
    "title": "Add the targets area with recovery",
    "blocked_by": ["publish-selected-harnesses"],
    "allowed_files": ["src/cli/interactive/recover-flow.ts", "src/cli/interactive/targets-area.ts", "src/cli/interactive/main-menu.ts", "tests/cli/interactive-targets.test.mjs"],
    "constraints": ["Never start recovery without its own confirmation", "Each file under 200 lines"],
    "acceptance": ["Targets appears in the main menu with Publish and Recover", "With runtime.platform set to win32 or darwin the entries are disabled with the reason, and Bots still works", "An interrupted publish leads to the Recover entry instead of a bare error", "Publishing one harness to a temporary home leaves the other harness folders untouched, and a second preview shows it installed and up to date"],
    "verification": ["npm run build", "node --test tests/cli/interactive-targets.test.mjs", "npm run test:cli", "npm run test:publication"]
  },
  {
    "id": "orca-mode-menu",
    "title": "Offer Orca mode with and without publishing",
    "blocked_by": ["targets-area-and-recovery"],
    "allowed_files": ["src/cli/interactive/orca-mode-flow.ts", "src/cli/interactive/publish-flow.ts", "src/cli/interactive/targets-area.ts", "tests/cli/interactive-targets.test.mjs"],
    "constraints": ["Never pass --orchestration-mode to a dry run", "Each file under 200 lines"],
    "acceptance": ["The publish question appears only in home scope with a Coordinator installed and no mode file in the runtime's home, and defaults to No", "On Yes only the apply command holds --orchestration-mode orca, for exactly the selected harnesses", "The Orca mode entry creates the mode file and no publish command runs", "The entry is disabled with a reason when no harness is installed or the file exists"],
    "verification": ["npm run build", "node --test tests/cli/interactive-targets.test.mjs", "npm run test:cli"]
  }
]
```

## Todo List

- [x] <!-- evcrate-task:installed-harness-reader --> Read which harnesses evcrate has installed
- [x] <!-- evcrate-task:publish-selected-harnesses --> Preview and publish to selected harnesses
- [x] <!-- evcrate-task:targets-area-and-recovery --> Add the targets area with recovery
- [x] <!-- evcrate-task:orca-mode-menu --> Offer Orca mode with and without publishing

## Success Criteria

- From `evcrate` alone, the owner can publish to two chosen harnesses in a temporary home, seeing the replaced settings files first. A temporary home that holds only user settings files preselects nothing.
- With a Coordinator and one published harness, Orca mode is turned on from the menu without a publish.

## Risk Assessment

- Files change between preview and apply: the publication engine plans again and fails closed on a conflict.
- Slow dry run: show progress text and do not cache between menu visits. The second dry run stays because it is the exact preview of what is applied. If step 1 measures more than 5 seconds for the full run, report it to the Coordinator before changing this.
- The settings table goes stale: step 1 checks it against real payloads, and a test requires it to contain every home path in the guidance document. It may hold more: the guidance names only three of the `.evcrateignore` files.

## Security Considerations

- Show paths and counts only, never contents of settings files, which may hold tokens.

## Next Steps

- [Phase 07](./phase-07-docs.md) documents the final behaviour.
