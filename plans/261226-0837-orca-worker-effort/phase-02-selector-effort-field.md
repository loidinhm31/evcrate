# Phase 2: Selector `effort` field

## Context Links
- [Plan](plan.md)
- `.evcrate/source/.claude/scripts/orchestration-mode.cjs` (`validateRoute`, `selectWorker`)
- `tests/integration/orchestration-mode.test.mjs`
- `README.md` "Development and modification workflow"

## Overview
Priority P2 · completed · Accept, validate and pass through `effort` on every route.

## Key Insights
- Every route is validated, used or not; one bad route stops all dispatch.
- The selector returns the route object verbatim, so no output code changes.
- The parser already allows only objects and strings and rejects duplicate keys.
- `evcrate orchestration set` reads only `mode` and never rewrites an existing file, so it needs no change.

## Requirements
- `effort` allowed on `workers.default`, `workers.classes.*`, `workers.roles.*`.
- Valid value: `validIdentifier(route.effort, HARNESS_PATTERN)` (lowercase token, at most 64 characters).
- `effort` without `model` → `CONFIG_INVALID`.
- No new error code, no per-provider level list, no suffix parsing.
- Without `effort`, output is byte-identical to today.

## Architecture
```js
assertKeys(route, ['harness', 'model', 'effort']);
// existing harness and model checks
if (Object.hasOwn(route, 'effort') && (!Object.hasOwn(route, 'model')
  || !validIdentifier(route.effort, HARNESS_PATTERN))) fail('CONFIG_INVALID');
```

## Related Code Files
- Modify: `.evcrate/source/.claude/scripts/orchestration-mode.cjs`
- Modify: `tests/integration/orchestration-mode.test.mjs`
- Regenerate, never hand-edit: the seven copies under `.evcrate/source/`, `.evcrate/targets/`, `.evcrate/build-manifest*.json`, `.evcrate/registry.json`
- Delete: none

## Implementation Steps
1. Run the selector tests at the base and record the result, so older failures are not attributed to this change.
2. Add tests: `effort` returned for role, class and default; reject effort without model, empty, uppercase, spaced, 65 characters, object value, escaped duplicate key; invalid unused route fails in `native` mode; no-effort output unchanged.
3. Change `validateRoute`.
4. `npm run build`, `npm run distribute:build`, `npm run distribute:check`, `npm run generate:all`.
5. Check the diff holds only the selector, its copies, the tests and generated metadata.

## Todo List
```evcrate-tasks
[
  {
    "id": "add-effort-to-selector",
    "title": "Accept and validate route effort in orchestration-mode.cjs",
    "blocked_by": [],
    "allowed_files": [
      ".evcrate/source/.claude/scripts/orchestration-mode.cjs",
      ".evcrate/source/.antigravity/scripts/orchestration-mode.cjs",
      ".evcrate/source/.claude-projection/scripts/orchestration-mode.cjs",
      ".evcrate/source/.codex/scripts/orchestration-mode.cjs",
      ".evcrate/source/.copilot/evcrate/scripts/orchestration-mode.cjs",
      ".evcrate/source/.evcrate-vscode/evcrate/scripts/orchestration-mode.cjs",
      ".evcrate/source/.omp/evcrate/scripts/orchestration-mode.cjs",
      ".evcrate/source/.pi/agent/evcrate/scripts/orchestration-mode.cjs",
      "tests/integration/orchestration-mode.test.mjs",
      ".evcrate/targets",
      ".evcrate/build-manifest.json",
      ".evcrate/build-manifest-antigravity.json",
      ".evcrate/build-manifest-claude.json",
      ".evcrate/build-manifest-codex.json",
      ".evcrate/build-manifest-copilot.json",
      ".evcrate/build-manifest-omp.json",
      ".evcrate/build-manifest-pi.json",
      ".evcrate/build-manifest-vscode.json",
      ".evcrate/registry.json"
    ],
    "constraints": ["Edit only the canonical selector by hand; regenerate the rest", "Keep existing output, error codes, limits and precedence", "Escalate if regeneration changes unrelated files"],
    "acceptance": ["Routes with a valid effort and model are returned with effort", "Effort without model or malformed effort is CONFIG_INVALID", "Configs without effort give unchanged output", "All eight selector copies are identical"],
    "verification": ["node --test tests/integration/orchestration-mode.test.mjs", "npm run distribute:check", "npm run test:adapters", "npm run test:registry", "git diff --check"]
  }
]
```

- [x] <!-- evcrate-task:add-effort-to-selector --> Add effort to the selector

## Success Criteria
Tests pass and regeneration leaves no further diff.

## Completion Evidence
- Commit: `990ecc487cfcc74f0ca1a94e5be1e4233db4cf60`.
- Windows: selector 16 passed with one POSIX-only skip, adapters 251/251, registry 32/32, distribution check passed.
- WSL Ubuntu-22.04: selector 17/17, adapters 251/251, registry 32/32, distribution check passed.
- `git diff --check` passed and the worktree remained clean.
- Independent review: 9.5/10, low merge risk, zero critical findings. No dependency audit finding was attributable to this phase.
- Owner approved Phase 02 closeout. Phases 01 and 03–05 remain pending.

## Risk Assessment
- Regeneration brings unrelated drift: stop and report it.
- Older installed selectors reject the new key: rollout order in [plan.md](plan.md).

## Security Considerations
Errors must not echo config content; extend the existing leak assertions.

## Next Steps
Phase 3.
