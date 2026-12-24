# Phase 06: Texts and docs

## Context Links

- [plan.md](./plan.md) decisions 1 to 4
- `src/cli/interactive/recover-flow.ts:44-48`, `tests/cli/interactive-targets.test.mjs:593`
- `docs/interactive-cli.md:179-183`, `docs/system-architecture.md` section 4, `docs/project-changelog.md`

## Overview

Priority P2, status completed. The menu and the guide say that recovery can fail for good. Describe what is true after phases 1 to 5.

## Key Insights

- `docs/interactive-cli.md` is the only full description of the menu; other docs link to it.
- Line counts today, limit 800: `docs/system-architecture.md` 792, `docs/project-changelog.md` 788. Replace text there instead of adding.
- `docs/project-changelog.md` has 12 lines left, so the new entry is at most 12 lines.
- The error text of `RECOVERY_FAILED` in `src/errors/control-plane-error.ts` is command output and stays as it is.

## Requirements

- The person learns: run `recover` or publish again; where the `recovered` folder is and what its two parts mean; what may be deleted and when; which cases are still refused and what to do then.

## Architecture

- Menu, before `Recover now?`: replace the sentence that evcrate may be unable to publish or recover there. Say that files changed or deleted since stay that way, that copies go to the `recovered` folder, and that it should not be committed. Keep "Stop all agent processes".
- Guide, section Recover: replace the warning. Cover the `recovered` folder, extra `release-*` folders, empty folders after an undone publish, an empty lock (wait 60 seconds), and that a deleted file stays missing until the next publish, except one whose old version evcrate still has to put back.
- Guide, remaining refusals and what to do: a folder, link or oversized file at a path (move it away, run `recover` again); a changed or lost backup; a deleted working folder of the killed publish (put the old files back, for example from Git, then run `recover` again); damaged or forged state; an unfinished publish of format v1 with a changed file.
- Architecture, section 4: record before replacement; recovery can be restarted; what counts as proof.

## Related Code Files

- Modify: `src/cli/interactive/recover-flow.ts`, `tests/cli/interactive-targets.test.mjs`, `docs/interactive-cli.md`, `docs/system-architecture.md`, `docs/project-changelog.md`
- Create, delete: none

## Implementation Steps

1. Change the menu lines and the assertion that quotes them.
2. Update the three docs; add one changelog entry of at most 12 lines under `## Unreleased`.
3. Check line counts and links.

```evcrate-tasks
[
  {
    "id": "recover-publish-docs",
    "title": "Update the menu texts, the guide and the changelog",
    "blocked_by": ["recover-keep-person-files"],
    "allowed_files": ["src/cli/interactive/recover-flow.ts", "tests/cli/interactive-targets.test.mjs", "docs/interactive-cli.md", "docs/system-architecture.md", "docs/project-changelog.md"],
    "constraints": ["Do not change command output or error messages", "Each doc stays at or under 800 lines", "Describe only behaviour that a test covers"],
    "acceptance": ["No text says that a killed publish cannot be recovered by a command", "The guide names the recovered folder and its two parts, says what may be deleted, and warns not to commit it", "The menu says before recovery that changed files are kept and deleted files stay missing, where copies go, and not to commit that folder", "The guide lists the cases that are still refused and what to do"],
    "verification": ["npm run build", "npm run test:cli", "wc -l docs/system-architecture.md docs/project-changelog.md docs/interactive-cli.md", "git diff --check"]
  }
]
```

## Todo List

- [x] <!-- evcrate-task:recover-publish-docs --> Update the menu texts, the guide and the changelog

## Success Criteria

- A person with a killed publish can follow the guide without further help.

## Risk Assessment

- Docs promise more than is tested: compare each sentence with the kill-point tables.

## Security Considerations

- Say that the `recovered` folder can contain settings and should not be committed.

## Next Steps

- Phase 7.
