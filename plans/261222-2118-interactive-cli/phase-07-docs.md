# Phase 07: Docs

## Context Links

- [plan.md](./plan.md), phases 01–06 and 09
- Files listed under Related Code Files

## Overview

Priority P2, status Done (2026-12-23). One guide for interactive mode, and short edits where current docs say the CLI is one-shot only or that the Coordinator is installed by hand.

## Key Insights

- `README.md` has 293 lines (keep under 300). `docs/system-architecture.md` has 791 and `docs/project-changelog.md` 780 (keep both under 800), so edit in place or add very little.
- "One-shot" also appears in `docs/project-overview-pdr.md` (FR-4, line 103). The matches in `docs/snyk-expert-cli.md` and `docs/project-changelog-archive.md` are about other features and stay.
- `docs/orca-bot-architecture.md` (lines 110 and 148) and `docs/codebase-summary.md` (line 53) say the Coordinator template is unsupported.

## Requirements

- The guide covers opening, keys, each menu entry, when the menu does not open, exit codes, and what stays command-only.
- State the behaviour changes: bare `evcrate` in a terminal opens the menu instead of failing with exit code 2; `--template orca-coordinator` is accepted; `bots update --all` includes an installed Coordinator; an older evcrate cannot read its manifest; the new command `evcrate orchestration set` turns on Orca mode without publishing; a command whose output pipe closes early exits with its own code instead of 1 with a stack trace. The last one goes in one line in the CLI lifecycle section of `docs/code-standards.md` and one in the changelog.
- The guide has a "New machine" section: create the bot in Orca, install the Coordinator, publish to a harness, turn on Orca mode, set `workers.roles`, restart the bot.
- Reword those passages to "single commands plus an interactive mode", without the term "one-shot", so the check below can require zero matches.

## Architecture

- `docs/interactive-cli.md` is the only full description; other files link to it.

## Related Code Files

- Create: `docs/interactive-cli.md` (it says that Windows support is follow-up work)
- Modify: `README.md`, `docs/project-overview-pdr.md` (FR-4), `docs/code-standards.md` (lines 110 and 142), `docs/system-architecture.md` (line 467, `src/cli/`), `docs/codebase-summary.md` (`src/cli/` and `src/bots/` rows, links), `docs/orca-bot-architecture.md`, `docs/project-changelog.md`, `docs/project-roadmap.md`
- Delete: none.

## Implementation Steps

1. Write the guide from the implemented behaviour, not from this plan.
2. Add bare `evcrate`, the Coordinator install and the Orca mode command to the README command reference and link the guide. Update the README and architecture passages that say only publish creates the mode file.
3. Update the PDR, standards, architecture, summary, bot architecture, changelog and roadmap entries.
4. Check line counts and links.

```evcrate-tasks
[
  {
    "id": "interactive-mode-docs",
    "title": "Document interactive mode",
    "blocked_by": ["orca-mode-menu"],
    "allowed_files": ["docs/interactive-cli.md", "README.md", "docs/project-overview-pdr.md", "docs/code-standards.md", "docs/system-architecture.md", "docs/codebase-summary.md", "docs/orca-bot-architecture.md", "docs/project-changelog.md", "docs/project-roadmap.md"],
    "constraints": ["README.md stays under 300 lines", "docs/system-architecture.md and docs/project-changelog.md stay under 800 lines", "Describe only implemented behaviour"],
    "acceptance": ["The guide covers every menu entry, key and exit code", "No document in the list still says the CLI is only one-shot or the Coordinator template is unsupported", "The changelog names every behaviour change under Requirements", "The New machine section matches the implemented flow", "Every new link resolves"],
    "verification": ["wc -l README.md docs/system-architecture.md docs/project-changelog.md", "! grep -n -i 'one-shot' README.md docs/project-overview-pdr.md docs/code-standards.md docs/system-architecture.md docs/codebase-summary.md", "! grep -n -i -E 'not bundled|not an .evcrate bots. template' docs/orca-bot-architecture.md docs/codebase-summary.md", "git diff --check"]
  }
]
```

## Todo List

- [x] <!-- evcrate-task:interactive-mode-docs --> Document interactive mode

## Success Criteria

- A reader can update a bot, publish to a harness and set up the Coordinator on a new machine from the guide alone.

## Risk Assessment

- Docs drift from behaviour: write them after phase 6 and compare with the running menu.

## Security Considerations

- Use placeholder names and paths in examples.

## Next Steps

- [Phase 08](./phase-08-verification-gates.md) runs all gates.
