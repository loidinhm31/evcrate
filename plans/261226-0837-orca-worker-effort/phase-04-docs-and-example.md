# Phase 4: Docs and example

## Context Links
- [Plan](plan.md)
- `README.md` "Coordinator bot routing", "First-time Orca worker setup"
- `docs/system-architecture.md` "Coordinator bot routing"
- `docs/interactive-cli.md` "Set up a new machine"
- `bots/orca/coordinator/README.md` "Routes"
- `docs/codebase-summary.md` (`bots/orca/coordinator/` row), `docs/orca-bot-architecture.md` (routing, model and effort)

## Overview
Status: completed
Priority P2 · completed · Document the field, verification limits and rollout order.

## Key Insights
- Users copy the example file into live config, so it must not outrun their installed selector and kit.
- README setup publishes `--target claude` only. The bot reads the first installed HOME copy (claude first), so that refreshes the copy it runs, but other published copies stay old and take over if that one is removed.
- `docs/codebase-summary.md` states the kit version `1.0.0`; `docs/orca-bot-architecture.md` describes model and effort handling for project bots only.
- The Windows support plan edits several of the same docs.

## Requirements
- `effort` is optional, needs `model`, uses a base model id; levels come from `orca agent models`. Never spell the level in both `model` and `effort`.
- What is verified per harness, using phase 1 results only; terminal workers may stay `requested, not confirmed`.
- Without `effort`, the harness default applies and is reported (Claude Haiku ran at `medium`).
- Rollout: publish every installed HOME target (back up first), update the idle coordinator and restart it, then add `effort`. Rollback removes `effort` first.
- README setup step 1: keep the `--target claude` example, and require one `--target` for every other harness already published, with a link to the backup guidance.
- Codebase summary: kit version `1.1.0` and route effort. Bot architecture: route `effort` applies to workers, not to project-bot turns.

## Architecture
`docs/system-architecture.md` holds the contract; other files link to it rather than repeat it.

## Related Code Files
- Modify: `README.md`, `docs/system-architecture.md`, `docs/interactive-cli.md`, `docs/project-changelog.md`
- Modify: `docs/codebase-summary.md`, `docs/orca-bot-architecture.md`
- Modify: `bots/orca/coordinator/README.md`, `.evcrate/orchestration.example.json`

## Implementation Steps
1. Rebase onto any merged Windows support doc changes (Coordinator owns integration).
2. Write the contract and rollout order; add one example route with `model` and `effort`.
3. Change the example's suffixed models to base id plus `effort`, keeping the same harness, model and level. Keep the suffix where phase 1 showed the harness does not accept `--effort`.
4. Run the selector on a temporary root holding the example.

## Todo List
```evcrate-tasks
[
  {
    "id": "document-route-effort",
    "title": "Document route effort, its limits and rollout order",
    "blocked_by": ["verify-effort-in-coordinator"],
    "allowed_files": [
      "README.md",
      "docs/system-architecture.md",
      "docs/interactive-cli.md",
      "docs/project-changelog.md",
      "docs/codebase-summary.md",
      "docs/orca-bot-architecture.md",
      "bots/orca/coordinator/README.md",
      ".evcrate/orchestration.example.json"
    ],
    "constraints": ["Do not edit live orchestration configs", "Claim only verification that phase 1 observed", "Do not change example route choices, only their spelling as model plus effort"],
    "acceptance": ["The contract points and rollout order are documented", "README setup requires publishing every installed HOME target", "Codebase summary states kit 1.1.0 and bot architecture states where route effort applies", "The example parses with the new selector and keeps the same harness, model and level per route"],
    "verification": ["Run the selector with --root on a temporary folder holding the example, for each role", "Check every new link resolves", "git diff --check"]
  }
]
```

- [x] <!-- evcrate-task:document-route-effort --> Document route effort

## Success Criteria
A user can add `effort` safely from the docs alone.

## Completion Evidence
- Commit: 74b63422558c03b41e45d5f65e9aceb88336dcc8.
- Windows and WSL checks each passed 13/13. Eleven route mappings were preserved and all 14 documentation links resolved within the configured cap.
- Independent review scored 9.8/10 with low merge risk and no critical or warning findings. Both prior warnings were fixed.
- No Phase 05 live checks, rollout or publication were performed. Phase 05 remains pending.

## Risk Assessment
Merge conflicts with Windows support docs: serialize.

## Security Considerations
No personal paths or account data in examples.

## Next Steps
Phase 5.
