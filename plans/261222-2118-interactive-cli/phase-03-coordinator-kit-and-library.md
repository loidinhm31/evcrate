# Phase 03: Coordinator kit and library support

## Context Links

- [plan.md](./plan.md) (D6, B1, Interface changes)
- `bots/orca/coordinator/README.md` (today's manual install), `bots/orca/project-bot/template.json` (model)
- `src/bots/bot-template-loader.ts`, `src/bots/bot-manifest.ts`, `src/bots/bot-install-plan.ts`, `src/bots/bot-update-plan.ts`

## Overview

Priority P2, status Done (2026-12-23). Turn the hand-installed Coordinator kit into a template that the existing bot engine can install and update, and let that engine handle a bot that belongs to no project. The CLI still refuses the template until phase 4.

## Key Insights

- The kit already has the three parts the engine manages: an ability folder, a `SOUL.md` and a `memory-seed.md`. It lacks `template.json`, managed-block markers and seed ids.
- `src/bots/bot-manifest.ts` requires a full `project` record. The Coordinator serves every project, so its manifest needs `project: null`.
- `bot-update-plan.ts:95` reads `manifest.project.id` to protect project skills. `bot-inventory.ts` already returns `project: null` when there is no manifest.
- `tests/bots/workflow-map-routing.test.mjs` reads `bots/orca/coordinator/SOUL.md`, so the file keeps its name and wording.

## Requirements

- Kit: template id `orca-coordinator`, version 1.0.0, same three managed modes as the project bot. SOUL blocks `how-i-work` and `never`; each memory seed has a stable id and keeps its text.
- Keep seed text unchanged, so a Coordinator installed by hand does not get the same lines twice: the engine skips a seed whose text is already in `MEMORY.md`.
- Library: install, update and status work with `project: null`. A template used without a project that contains a `{{project.*}}` placeholder fails with `VALIDATION_INVALID`.
- Project-bot manifests, output and hashes do not change.
- The Coordinator's discovery text says that a `bots status` entry with `project: null` (the Coordinator itself) is ignored, so its own `outdated` or `drifted` state never blocks project work.

## Architecture

- `BotManifest.project` becomes `BotProject | null`; `schemaVersion` stays 1. An older evcrate reports such a manifest as invalid and changes nothing.
- `InstallRequest.project` becomes nullable; `placeholderValues(name, null)` fills only `bot.name`.
- In `isProjectSkill`, a null project id matches no folder.

## Related Code Files

- Create: `bots/orca/coordinator/template.json`, `tests/bots/coordinator-kit.test.mjs`
- Modify: `bots/orca/coordinator/SOUL.md`, `bots/orca/coordinator/memory-seed.md`, `bots/orca/coordinator/skills/evc-orca-coordinator/references/project-bot-implementor.md`, `src/bots/bot-manifest.ts`, `src/bots/bot-soul-renderer.ts`, `src/bots/bot-install-plan.ts`, `src/bots/bot-update-plan.ts`, `src/bots/bot-inventory.ts`, `tests/bots/bot-manifest.test.mjs`, `tests/bots/bot-soul-renderer.test.mjs`
- Delete: none.

## Implementation Steps

1. Add `template.json`, the markers and the seed ids; load the kit with `loadBotTemplate` in a test.
2. Add the discovery sentence.
3. Allow a null project in the manifest, renderer, install plan, update plan and inventory.
4. Test plans against temporary bot homes: fresh, installed by hand, and update from 1.0.0 to a changed copy of the kit.

```evcrate-tasks
[
  {
    "id": "coordinator-template-kit",
    "title": "Make the Coordinator kit a loadable template",
    "blocked_by": ["closed-output-pipe"],
    "allowed_files": ["bots/orca/coordinator/template.json", "bots/orca/coordinator/SOUL.md", "bots/orca/coordinator/memory-seed.md", "bots/orca/coordinator/skills/evc-orca-coordinator/references/project-bot-implementor.md", "tests/bots/coordinator-kit.test.mjs"],
    "constraints": ["Only markers are added to SOUL.md; its wording stays", "Seed text stays the same; only the date placeholder is replaced by a seed id", "The template stays unsupported in the CLI until phase 4"],
    "acceptance": ["loadBotTemplate loads the kit as orca-coordinator 1.0.0", "Discovery text ignores status entries without a project", "The workflow-map routing test still passes"],
    "verification": ["npm run build", "node --test tests/bots/coordinator-kit.test.mjs", "node --test tests/bots/workflow-map-routing.test.mjs"]
  },
  {
    "id": "bots-without-project",
    "title": "Support bots that belong to no project",
    "blocked_by": ["coordinator-template-kit"],
    "allowed_files": ["src/bots/bot-manifest.ts", "src/bots/bot-soul-renderer.ts", "src/bots/bot-install-plan.ts", "src/bots/bot-update-plan.ts", "src/bots/bot-inventory.ts", "tests/bots/coordinator-kit.test.mjs", "tests/bots/bot-manifest.test.mjs", "tests/bots/bot-soul-renderer.test.mjs"],
    "constraints": ["Manifest schemaVersion stays 1", "Project-bot manifests stay byte-identical", "Each file stays under 200 lines"],
    "acceptance": ["A manifest with project null round-trips, and a partial project record is still rejected", "Install and update plans for the Coordinator kit need no project", "A project placeholder without a project fails with VALIDATION_INVALID", "A Coordinator installed by hand conflicts without force; with force its seed lines are not duplicated"],
    "verification": ["npm run build", "npm run test:bots"]
  }
]
```

## Todo List

- [x] <!-- evcrate-task:coordinator-template-kit --> Make the Coordinator kit a loadable template
- [x] <!-- evcrate-task:bots-without-project --> Support bots that belong to no project

## Success Criteria

- The Coordinator kit loads and plans an install and an update in a temporary home; every existing bots test passes unchanged except where it is extended.

## Risk Assessment

- A later kit edit without a version bump: status compares template hashes, so the bot still shows as outdated.
- Someone downgrades evcrate: the older version reports the Coordinator's manifest as invalid. Note it in the changelog.

## Security Considerations

- The engine's existing path, symlink and size checks apply to the Coordinator home as they do to project bots.

## Next Steps

- [Phase 04](./phase-04-coordinator-commands.md) opens the template in the CLI.
