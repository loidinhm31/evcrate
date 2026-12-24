# Phase 07: Full verification gates

## Context Links

- [plan.md](./plan.md), [kill points](./reference-kill-points.md), `package.json` scripts

## Overview

Priority P1, status completed. Run every gate and a hands-on check on the final commit. No file changes; a failure reopens the task that owns the file.

## Key Insights

- `test:adapters` and `test:integration` need `TMPDIR` in a folder under `/tmp`.
- No file under `src/adapters` changes, so no manifests are expected to change. `test:cli` and `test:publication` show it if they do.

## Requirements

- All gates pass on one commit, with pass, fail and skip counts recorded.
- Independent evidence besides the new tests: timed kills, as in the report that found the defect.

## Architecture

- None; verification only.

## Related Code Files

- Modify, create, delete: none.

## Implementation Steps

1. Run the gates in the task below.
2. With temporary home, project and state folders, repeat the tester's check: at least 20 publishes killed at different times, half into an empty project and half over an older publish. Then the same for home. Every one must recover, and the next publish must work.
3. Make one stuck project with the base commit's evcrate, then recover it with the new one.
4. Menu and command separately. Menu: recover one killed publish with Recover; for another choose Publish, which does a dry run first, fails and leads to `Recover now?`, and publish after it. Command: `evcrate publish --apply` directly over a killed publish, once with the same build and once with the older one.
5. Check that the real home and the main checkout did not change.

```evcrate-tasks
[
  {
    "id": "publish-recovery-gates",
    "title": "Run all gates and the kill check by hand",
    "blocked_by": ["recover-publish-docs"],
    "allowed_files": [],
    "constraints": ["Never publish to the real home", "Do not weaken or skip a test to pass"],
    "acceptance": ["Every gate exits 0 on the final commit", "All timed kills recover, in project and home", "A project left stuck by the base commit recovers with the new build", "The menu leads from a failed Publish to Recover now?, and publish --apply recovers by itself", "Each row of the kill-point tables has recorded evidence"],
    "verification": ["npm run build", "npm test", "npm run release:check", "npm run distribute:check", "git status --porcelain"]
  }
]
```

## Todo List

- [ ] <!-- evcrate-task:publish-recovery-gates --> Run all gates and the kill check by hand

## Success Criteria

- The goal in [plan.md](./plan.md) holds for every measured kill.

## Risk Assessment

- A gate fails for an unrelated reason: compare with the base commit and report it; do not fix it here.

## Security Considerations

- Remove the temporary homes afterwards; keep no copied settings files.

## Next Steps

- Independent review, then the owner decides on merge and release.
