# Phase 06: Windows gate and support statement

## Context Links
- [Overview](plan.md) · [Phase 05](phase-05-windows-terminal-tests.md) · [Phase 07](phase-07-listing-script-output.md) · [Phase 08](phase-08-env-resolver.md) · [Phase 09](phase-09-omp-pi-settings-lookup.md) · [Phase 10](phase-10-copilot-shared-code.md) · [Phase 14](phase-14-gemini-fallback-precedence.md)
- `.github/workflows/windows-smoke.yml`, `release.yml`

## Overview
Priority P2 · pending. Keep Windows working after this change and state exactly what is supported.

## Key Insights
- The only Windows job runs installer smoke; no unit test runs on Windows. `release.yml` runs tests on Linux, only on pushes to `main`.
- `windows-smoke.yml` content is pinned by `release-orchestration.test.mjs` (WRQ-042, WRQ-043).
- `README.md:52` says general Windows runtime parity is not claimed.
- Build-generation was only partly run on Windows; integration, cutover, release and rollout suites were not.
- Adapter tests need `python3` and PyYAML (`.evcrate/source/.claude/scripts/requirements.txt`); neither workflow sets up Python.
- CI runners may create symlinks; a local Windows account needs Developer Mode or an elevated shell for the CLI, bots, primitives, adapters and publication suites.

## Requirements
Pull requests run the named suites on Windows and Linux with read-only permissions.

## Architecture
New `.github/workflows/windows-tests.yml`, so the smoke workflow stays as pinned. Jobs on `windows-2025` and Linux, Node 26.13.1, the same pinned action commits, `pull_request` and `workflow_dispatch`, `contents: read`, no secrets. Separate steps for protocol, CLI, bots, primitives, adapters, registry, scopes, companion and publication; publication gets its own long timeout. Both jobs set up Python with `actions/setup-python` pinned by commit, on one exact version (3.14.7, as measured; Python 3.15 turns UTF-8 mode on by default and would hide the crash), install one exact PyYAML version and set `EVCRATE_TEST_PYTHON` to that interpreter; the Windows job also sets `PYTHON_MANAGER_AUTOMATIC_INSTALL=false` and puts Git's `bin` folder first on `PATH`. The Windows job installs the terminal library, loads it at once and requires it.

## Related Code Files
Create: `.github/workflows/windows-tests.yml`. Modify: `README.md`, `docs/system-architecture.md`, `docs/interactive-cli.md`.

## Implementation Steps
1. Add the workflow.
2. State the tested boundary and the local test setup in the docs.
3. Run the full verification on Windows, then `npm test` in WSL Ubuntu-22.04; record results. No implementation is merged before the WSL run.

## Windows failures after phase 01
The tester's run at bf183af4, with causes checked in a temporary clone of c869bbb4. Linux-only failures are outside this table.

| Suite and failures | Cause | Cleared by |
|---|---|---|
| CLI 4: install, project publish (2), Recover command text | Tests force `linux`, so paths print in POSIX quotes | Phase 3 (renderer), phase 4 (tests use the real platform) |
| CLI 1: both VS Code questions | Forced `linux`; passes with the real platform | Phase 4 |
| CLI 4: `.evcrate` is a file (2), cannot be read (2) | A child of a file looks missing; mode 000 is ignored | Phase 4 (`win-orca-mode-parent`: fix and skip) |
| Adapters 9: `contracts` (2), `help-consumer` (7) | `python3` is the Windows launcher, which finds no runtime in the sandbox | Phase 7 (`win-adapter-python`) |
| Adapters: 1 of those 9, once Python runs | The listing script cannot print non-ASCII text | Phase 7 (`win-listing-output`) |
| Adapters 30: `antigravity-context` | The `bash` on PATH is WSL's, which has no `node`; with Git's first, 31 of 31 pass | No phase, no code or test change: the `PATH` rule in the [overview](plan.md) constraints |
| Integration 4: `docs-validator` | Report paths use `\` | Phase 12 |
| Publication 1: exit 5 `PUBLICATION_FAILED`, intermittent | Accepted with phase 01 | Phase 2 |

## Tasks
- [ ] <!-- evcrate-task:win-ci-workflow --> Run the suites on Windows and Linux in pull requests
- [ ] <!-- evcrate-task:win-support-statement --> State the tested Windows boundary
- [ ] <!-- evcrate-task:win-final-verification --> Verify the whole change

```evcrate-tasks
[
  {
    "id": "win-ci-workflow",
    "title": "Run the suites on Windows and Linux in pull requests",
    "blocked_by": ["win-closed-pipe", "win-lock-regression", "win-busy-file-advice", "win-dangling-link-sample", "win-bots-test-paths", "win-listing-output", "win-omp-pi-lookup", "win-copilot-shared-lookup", "win-env-resolver", "win-gemini-fallback-env", "win-hook-folder-lookup", "win-docs-validator-paths", "win-test-skip-notes", "win-test-profile-isolation"],
    "allowed_files": [".github/workflows/windows-tests.yml"],
    "constraints": ["Leave windows-smoke.yml and release.yml unchanged", "Read-only permissions, no secrets, pinned actions, one exact Python version and one exact PyYAML version", "The Windows job puts Git's bin folder first on PATH, so tests that run bash get Git's"],
    "acceptance": ["Both jobs pass on the pull request, test:adapters included", "The Windows job fails if the terminal library is missing or does not load on Node 26.13.1"],
    "verification": ["node --test tests/distribution/release-orchestration.test.mjs", "Read the job results with gh once the pull request exists; until then report them as not run"]
  },
  {
    "id": "win-support-statement",
    "title": "State the tested Windows boundary",
    "blocked_by": ["win-ci-workflow", "win-menu-docs"],
    "allowed_files": ["README.md", "docs/system-architecture.md", "docs/interactive-cli.md"],
    "constraints": ["Claim only what the suites test: windows-2025 x64 and the versions CI runs", "Name what is not covered: ARM64, power loss, file systems without hard links", "README.md development workflow states the local Windows test needs: Developer Mode or an elevated shell for all suites that create links (CLI, bots, primitives, adapters, publication), the six sandboxed folders, EVCRATE_TEST_PYTHON, PYTHON_MANAGER_AUTOMATIC_INSTALL=false and Git's bin folder first on PATH"],
    "acceptance": ["The support text matches the workflow", "The local test prerequisites are written down"],
    "verification": ["Compare each claim with a CI step or a test"]
  },
  {
    "id": "win-final-verification",
    "title": "Verify the whole change",
    "blocked_by": ["win-support-statement"],
    "allowed_files": [],
    "constraints": ["Change nothing; send failures back to their phase", "Use sandbox profile folders", "Run npm test in a WSL Ubuntu-22.04 clone with Node 26.13.1 before any implementation is merged and compare it with the baseline of win-linux-node", "Run test:build-generation, test:integration, test:cutover, test:validation-rollout, test:release and test:distribution:rollout once on Windows and record each result"],
    "acceptance": ["Every suite in the workflow passes on Windows and Linux", "Each other suite passes or its failure is explained as unrelated with evidence or reported as open", "npm test in WSL has no new failure against the baseline", "The installer smoke harness still passes"],
    "verification": ["npm run build", "The workflow suites on both systems", "wsl -d Ubuntu-22.04: in the clone at the final commit, npm ci && npm test", "npm run check:vscode-companion", "npm run release:check"]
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
