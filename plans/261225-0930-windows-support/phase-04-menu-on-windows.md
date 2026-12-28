# Phase 04: Enable the menu entries on Windows

## Context Links
- [Overview](plan.md) · [Phase 02](phase-02-lock-owner-identity.md) · [Phase 03](phase-03-printed-commands.md)
- `src/cli/interactive/targets-area.ts:21-37`, `orca-mode-flow.ts:21-28`

## Overview
Priority P2 · pending. Runs after phase 3 and before phase 5. Publish, Recover and Orca mode become usable on Windows.

## Key Insights
- Only `targetsWork` blocks them. Forced on in a temporary build, a Codex project publish through the menu succeeded. Recover and Orca mode were not run by hand.
- The Coordinator next steps use the same function (`bots-install-flow.ts:23-28`).
- When `.evcrate` is a file, `lstat` of its child reports "missing" on Windows instead of an error, so the menu offers Orca mode. The command already refuses (`orchestration-mode-seed.ts`).
- Tests force `platform: 'linux'` (`interactive-targets.test.mjs:37`, `interactive-bots.test.mjs:30`), which breaks path handling on Windows and never exercises the real path.
- `interactive-targets.test.mjs:739` needs mode 000, which Windows has not.
- `interactive-targets.test.mjs:51` and `interactive-bots.test.mjs:80` collect printed commands with `/\$ evcrate …/`. A sandbox path with `&` or `$` prints two labelled lines that this misses.
- Docs also name the printed form and the Linux limit at `docs/interactive-cli.md:5` and `docs/project-roadmap.md:57`; `:245` gives a manual `cp` step.

## Requirements
- Windows behaves as Linux does. macOS keeps the entries disabled.
- The Orca mode reason is `error PATH_UNSAFE` when `.evcrate` is not a folder.

## Architecture
- `targetsWork` accepts `linux` and `win32`. The disabled text becomes "supported on Linux and Windows only"; it now shows only on other systems.
- `exists` in `orca-mode-flow.ts` first follows the parent with `stat`; an existing non-folder is `PATH_UNSAFE`. A linked folder behaves as before on Linux.

## Related Code Files
Modify: the two source files, `bots-install-flow.ts` (next-step text), two tests, the docs in the task list.

## Implementation Steps
1. Fix the Orca mode check.
2. Enable Windows and update the next-step text.
3. In tests use the real platform on Windows and Linux; disabled-entry loops keep only `darwin`. Compare the printed lines with what `commandLines` returns for the expected arguments, instead of matching `$ evcrate`.
4. Update the docs.

## Tasks
- [ ] <!-- evcrate-task:win-orca-mode-parent --> Notice that `.evcrate` is a file
- [ ] <!-- evcrate-task:win-enable-targets --> Enable Publish, Recover and Orca mode on Windows
- [ ] <!-- evcrate-task:win-menu-docs --> Document the menu, commands and lock on Windows

```evcrate-tasks
[
  {
    "id": "win-orca-mode-parent",
    "title": "Notice that .evcrate is a file",
    "blocked_by": ["win-linux-node"],
    "allowed_files": ["src/cli/interactive/orca-mode-flow.ts", "tests/cli/interactive-targets.test.mjs"],
    "constraints": ["Error code stays PATH_UNSAFE", "Linux results are unchanged", "Skip the mode 000 sample on Windows with its reason"],
    "acceptance": ["With .evcrate as a file the entry is disabled with error PATH_UNSAFE on Windows and Linux"],
    "verification": ["npm run build", "node --test tests/cli/interactive-targets.test.mjs"]
  },
  {
    "id": "win-enable-targets",
    "title": "Enable Publish, Recover and Orca mode on Windows",
    "blocked_by": ["win-orca-mode-parent", "win-lock-identity", "win-command-callers"],
    "allowed_files": ["src/cli/interactive/targets-area.ts", "src/cli/interactive/bots-install-flow.ts", "tests/cli/interactive-targets.test.mjs", "tests/cli/interactive-bots.test.mjs"],
    "constraints": ["macOS stays disabled", "Commands do not change", "Expected command text comes from commandLines, not copied strings", "Both test files match printed lines against commandLines output, not a $ evcrate pattern"],
    "acceptance": ["On Windows the three entries are enabled and the Coordinator next steps show the four Linux steps", "On darwin the entries are disabled", "test:cli passes on Windows and Linux", "The two interactive test files also pass on Windows when the temp folder name holds & and $"],
    "verification": ["npm run build", "npm run test:cli on Windows and Linux", "On Windows run the two interactive test files with TEMP and TMP set to a folder whose name holds & and $", "npm run test:bots"]
  },
  {
    "id": "win-menu-docs",
    "title": "Document the menu, commands and lock on Windows",
    "blocked_by": ["win-enable-targets"],
    "allowed_files": ["docs/interactive-cli.md", "docs/project-changelog.md", "docs/system-architecture.md", "docs/codebase-summary.md", "docs/project-roadmap.md", "README.md"],
    "constraints": ["Fix the Linux-only statements at interactive-cli.md:59 and :325, README.md:107 and project-roadmap.md:57, keeping the roadmap row as history with a dated note", "interactive-cli.md:5 names the labelled two-line form and the no-command case besides $ evcrate", "At interactive-cli.md:245 give a Windows command beside cp only after recover accepted its result on Windows; otherwise say the step is verified on Linux only", "State the labelled two-line form, the no-command case, and that a lock written by an older evcrate on Windows may need manual removal", "Do not edit CHANGELOG.md; semantic-release writes it"],
    "acceptance": ["No current doc says the menu entries or publish and recover are Linux only"],
    "verification": ["Search docs and README.md for Linux only, Linux-only and $ evcrate and review each hit", "Try the manual recovery step on Windows before documenting a command for it", "Check every new link resolves"]
  }
]
```

## Success Criteria
The three entries work on Windows with fake-terminal tests running the real commands; phase 5 repeats it on a real terminal.

## Risk Assessment
The menu run of Recover and Orca mode on Windows is new; a failing test here is a product defect to report, not a skip. Rollback: revert the enable commit.

## Security Considerations
No new write path; the existing commands keep their refusals.

## Next Steps
[Phase 05](phase-05-windows-terminal-tests.md).
