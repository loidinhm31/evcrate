# Phase 06: Windows gate and support statement

## Context Links
- [Overview](plan.md) · [Phase 05](phase-05-windows-terminal-tests.md)
- `.github/workflows/windows-smoke.yml`, `release.yml`

## Overview
Priority P2 · pending. Keep Windows working after this change and state exactly what is supported.

## Key Insights
- The only Windows job runs installer smoke; no unit test runs on Windows. `release.yml` runs tests on Linux, only on pushes to `main`.
- `windows-smoke.yml` content is pinned by `release-orchestration.test.mjs` (WRQ-042, WRQ-043).
- `README.md:52` says general Windows runtime parity is not claimed.
- Build-generation was only partly run on Windows; integration, cutover, release and rollout suites were not.

## Requirements
Pull requests run the named suites on Windows and Linux with read-only permissions.

## Architecture
New `.github/workflows/windows-tests.yml`, so the smoke workflow stays as pinned. Jobs on `windows-2025` and Linux, Node 26.13.1, the same pinned action commits, `pull_request` and `workflow_dispatch`, `contents: read`, no secrets. Separate steps for protocol, CLI, bots, primitives, registry, scopes, companion and publication; publication gets its own long timeout. The Windows job installs the terminal library and requires it. Adapter tests stay out until the Python question is answered.

## Related Code Files
Create: `.github/workflows/windows-tests.yml`. Modify: `README.md`, `docs/system-architecture.md`, `docs/interactive-cli.md`.

## Implementation Steps
1. Add the workflow.
2. State the tested boundary in the docs.
3. Run the full verification on Windows, then on Linux; record results.

## Tasks
- [ ] <!-- evcrate-task:win-ci-workflow --> Run the suites on Windows and Linux in pull requests
- [ ] <!-- evcrate-task:win-support-statement --> State the tested Windows boundary
- [ ] <!-- evcrate-task:win-final-verification --> Verify the whole change

```evcrate-tasks
[
  {
    "id": "win-ci-workflow",
    "title": "Run the suites on Windows and Linux in pull requests",
    "blocked_by": ["win-closed-pipe", "win-lock-regression", "win-busy-file-advice", "win-dangling-link-sample", "win-bots-test-paths"],
    "allowed_files": [".github/workflows/windows-tests.yml"],
    "constraints": ["Leave windows-smoke.yml and release.yml unchanged", "Read-only permissions, no secrets, pinned actions"],
    "acceptance": ["Both jobs pass on the pull request", "The Windows job fails if the terminal library is missing"],
    "verification": ["node --test tests/distribution/release-orchestration.test.mjs", "Read the job results with gh once the pull request exists; until then report them as not run"]
  },
  {
    "id": "win-support-statement",
    "title": "State the tested Windows boundary",
    "blocked_by": ["win-ci-workflow", "win-menu-docs"],
    "allowed_files": ["README.md", "docs/system-architecture.md", "docs/interactive-cli.md"],
    "constraints": ["Claim only what the suites test: windows-2025 x64 and the versions CI runs", "Name what is not covered: ARM64, power loss, file systems without hard links"],
    "acceptance": ["The support text matches the workflow"],
    "verification": ["Compare each claim with a CI step or a test"]
  },
  {
    "id": "win-final-verification",
    "title": "Verify the whole change",
    "blocked_by": ["win-support-statement"],
    "allowed_files": [],
    "constraints": ["Change nothing; send failures back to their phase", "Use sandbox profile folders", "Run test:build-generation, test:integration, test:cutover, test:validation-rollout, test:release and test:distribution:rollout once on Windows and record each result"],
    "acceptance": ["Every suite in the workflow passes on Windows and Linux", "Each other suite passes or its failure is explained as unrelated with evidence or reported as open", "The installer smoke harness still passes"],
    "verification": ["npm run build", "The workflow suites on both systems", "npm run check:vscode-companion", "npm run release:check"]
  }
]
```

## Success Criteria
Green jobs on the pull request and a written result for every suite.

## Risk Assessment
- Windows runners are slower; the publication step may need a longer limit, not fewer tests.
- A suite outside this work may fail on Windows; report it rather than widen the change.

## Security Considerations
The workflow only reads the repository.

## Next Steps
The Coordinator reviews, opens the pull request and merges.
