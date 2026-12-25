# Phase 12: Docs validator paths on Windows

## Context Links
- [Overview](plan.md) · [Phase 11](phase-11-hook-folder-lookup.md) · [Phase 13](phase-13-phase-01-review-warnings.md)
- `.evcrate/source/.claude/scripts/validate-docs.cjs`, `tests/integration/docs-validator.test.mjs`

## Overview
Priority P2 · pending. Runs after phase 11 and before phase 13. The docs validator must report the same file paths on Windows as on Linux.

## Key Insights (measured at c869bbb4)
- On Windows four tests in `docs-validator.test.mjs` fail (lines 82, 131, 147, 165): the report says `docs\guide.md`, the tests expect `docs/guide.md`.
- One cause: `relPath = path.relative(projectRoot, filepath)`, used for every path in the report.
- Tried in a temporary clone with the one-line change: the file gave 9 passes, 0 failures, 3 skips on Windows; regeneration changed seven script copies and eight build manifests; `distribute:check`, `release:check` and `check:vscode-companion` passed.

## Requirements
- Report paths use `/` on every system.
- Linux output is unchanged.

## Architecture
In the canonical script, split `relPath` on `path.sep` and join with `/`. The generators copy it to the other tools.

## Related Code Files
Modify: the canonical script. Regenerate: the six other copies and the build manifests. Create and delete: none.

## Implementation Steps
1. Run `docs-validator.test.mjs` on Windows and see the four failures; they are the regression.
2. Change the canonical script.
3. `npm run build`, `npm run distribute:build`, `npm run generate:manifests`, `npm run generate:registry`; check the changed files.

## Tasks
- [ ] <!-- evcrate-task:win-docs-validator-paths --> Report docs validator paths with forward slashes

```evcrate-tasks
[
  {
    "id": "win-docs-validator-paths",
    "title": "Report docs validator paths with forward slashes",
    "blocked_by": ["win-hook-folder-lookup"],
    "allowed_files": [
      ".evcrate/source/.claude/scripts/validate-docs.cjs",
      ".evcrate/source/.claude-projection/scripts/validate-docs.cjs",
      ".evcrate/source/.antigravity/scripts/validate-docs.cjs",
      ".evcrate/source/.codex/scripts/validate-docs.cjs",
      ".evcrate/source/.copilot/evcrate/scripts/validate-docs.cjs",
      ".evcrate/source/.omp/evcrate/scripts/validate-docs.cjs",
      ".evcrate/source/.pi/agent/evcrate/scripts/validate-docs.cjs",
      ".evcrate/build-manifest.json", ".evcrate/build-manifest-antigravity.json", ".evcrate/build-manifest-claude.json",
      ".evcrate/build-manifest-codex.json", ".evcrate/build-manifest-copilot.json", ".evcrate/build-manifest-omp.json",
      ".evcrate/build-manifest-pi.json", ".evcrate/build-manifest-vscode.json"
    ],
    "constraints": ["Change the canonical script; generated copies come from the generators", "No assertion in the validator tests is changed", "Do not run generate:all or build:vscode-companion unless the local Node major is the committed one", "Leave artifacts/extracted-candidate as it is"],
    "acceptance": ["docs-validator.test.mjs has no failure on Windows and Linux", "Regeneration changes only the named script copies and build manifests"],
    "verification": ["npm run build", "npm run distribute:build", "npm run generate:manifests", "npm run generate:registry", "npm run distribute:check", "npm run release:check", "npm run check:vscode-companion", "node --test tests/integration/docs-validator.test.mjs on Windows and Linux", "npm run test:adapters on Windows and Linux", "git status --porcelain"]
  }
]
```

## Success Criteria
The same docs give the same report on both systems.

## Risk Assessment
Little: one line, and `/` is what Linux already prints. Rollback: revert the commit.

## Security Considerations
None; only report text changes.

## Next Steps
[Phase 13](phase-13-phase-01-review-warnings.md).
