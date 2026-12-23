# Phase 08: Full verification gates

## Context Links

- [plan.md](./plan.md) (Acceptance), `package.json` scripts

## Overview

Priority P2, status Done (2026-12-23). Run every repository gate and a hands-on check on the final tree. No file changes; a failure reopens the task that owns the file.

## Key Insights

- `test:adapters` and `test:integration` need `TMPDIR` under `/tmp` or `/var/tmp`.
- Changes under `src/cli/`, `src/bots/`, `src/distribution/` and `bots/` are not expected to need regenerated manifests; `npm run distribute:check` and the publication tests show it if they do.

## Requirements

- All gates pass on one commit, with pass, fail and skip counts recorded. Name any skipped pseudo-terminal test.

## Architecture

- None; verification only.

## Related Code Files

- Modify, create, delete: none.

## Implementation Steps

1. Run the gates in the task below.
2. In a terminal with temporary `EVCRATE_HOME` and `EVCRATE_STATE_HOME`: open the menu; install the Coordinator into an Orca-made test home; update one of two outdated test bots; overwrite one bot with local edits; publish one harness; turn on Orca mode without a publish; decline one confirmation; leave with Esc and Quit, then with Ctrl-C. The process must end by itself each time.
3. Check that the shell still echoes input, and that the real home's bot and harness folders did not change.

```evcrate-tasks
[
  {
    "id": "interactive-full-gates",
    "title": "Run all gates and the hands-on check",
    "blocked_by": ["interactive-mode-docs"],
    "allowed_files": [],
    "constraints": ["Never run --apply against the real home", "Do not weaken or skip a test to pass"],
    "acceptance": ["Every gate exits 0 on the final commit", "The hands-on check passes in temporary home and state directories", "The package still has no production dependencies"],
    "verification": ["npm run build", "npm test", "npm run release:check", "npm run distribute:check", "git status --porcelain"]
  }
]
```

## Todo List

- [x] <!-- evcrate-task:interactive-full-gates --> Run all gates and the hands-on check

## Success Criteria

- Every item under Acceptance in [plan.md](./plan.md) has recorded evidence.

## Risk Assessment

- A gate fails for an unrelated reason: compare with the base commit and report it; do not fix it here.

## Security Considerations

- Remove the temporary homes afterwards; keep no copied settings files.

## Next Steps

- Independent review, then the owner decides on merge and release.
