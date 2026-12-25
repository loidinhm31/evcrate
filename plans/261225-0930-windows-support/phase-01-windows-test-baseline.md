# Phase 01: Windows test baseline

## Context Links
- [Overview](plan.md)
- `tests/distribution/publication-kill-helpers.mjs`, `publication-kill-preload.cjs`

## Overview
Priority P1 · delivered. Commit bf183af4, merged into `develop` at c869bbb4, accepted with an intermittent exit 5 `PUBLICATION_FAILED` that phase 2 fixes. [Phase 13](phase-13-phase-01-review-warnings.md) settles its review warnings. The task boxes below are written by `plan-tasks.cjs` from `tasks.json`.

Test-only, except one conditional error-code fix. Later phases need these tests to tell a real Windows defect from a test that assumes Linux.

## Key Insights (measured at 6da42f14 and 20d0009a)
- A self `process.kill(pid, 'SIGKILL')` ends a Windows child with exit 1 and no signal. Every kill test fails or cannot tell a kill from an error.
- `runCli` passes only `HOME` as the profile (`publication-kill-helpers.mjs:127-152`). Node on Windows copies `USERPROFILE`, `TEMP`, `SYSTEMROOT` and `WINDIR` (among others) from the parent into a child environment that lacks them, so a child can reach the real profile. `ComSpec`, `APPDATA`, `LOCALAPPDATA` and `TMP` are not copied.
- `publication-kill-advice` "the file is saved as a new one" expects `CAS_CONFLICT` and gets `RECOVERY_FAILED`. Windows refuses a rename over an open file (`EPERM`); the hook throws inside evcrate's read. Most likely a test artifact, not a product defect.
- With temporary Windows-aware copies: kill sweeps home 93/93, publish 94/94, recovery 161/161. Advice 62/68, stuck 91/109 focused, person 528/553. No file loss seen.
- Remaining failures come from Unix modes, `mkfifo`, link and path format, `import()` of a `C:\` path, and four tests that act during a directory sync that Windows skips (`src/filesystem/atomic.ts:66-70`).
- `publication-kill-publish.test.mjs:220` matches journal paths with `/` only; on Windows it throws `TypeError`.
- `publication-rules.ts` writes HOME paths with `/` into published hook and settings files, so `readTree` (`publication-kill-helpers.mjs:200`) and `describeStep` (`:234`) must treat both separators.
- `distribution-primitives.test.mjs:189` holds a lock with `spawnSync('sleep', ['30'])`; native Windows has no `sleep`.
- `publication-phase08-prune-and-upgrade` has a child with a 120 s limit that Windows publish exceeds (`:167`).
- Bots: `bot-manifest.test.mjs:17` replaces a raw Windows root inside JSON text; `bot-registry.test.mjs:27` splits a path on `/`.
- WSL Ubuntu-22.04 on this PC has Python 3.10 but no Linux Node.

## Requirements
- A killed child is recognised on both systems; an ordinary failure is never taken for a kill.
- Linux runs execute the same assertions as before.
- Test children are sandboxed before any kill suite runs.

## Architecture
`publication-kill-mark.cjs` holds one marker string and `wasKilled(result)`. A child writes the marker to file descriptor 2 with the unwrapped `writeSync` just before it kills itself. `wasKilled` accepts signal `SIGKILL`, or on Windows exit 1 with the marker. `runSteps` then reports `signal: 'SIGKILL'`, so `assertKilled` and the sweeps stay as they are. Rejected: treating any exit 1 as a kill (hides real failures).

## Related Code Files
Create: `tests/distribution/publication-kill-mark.cjs`. Modify: the test files listed in the tasks. Delete: none.

## Implementation Steps
1. Install Linux Node in WSL and record the Linux baseline.
2. Isolate child environments.
3. Add the marker and use it in the preload, `runSteps` and the hand-written kill scripts.
4. Run each suite; classify every remaining failure as test assumption or product defect.
5. A product defect not listed in this plan stops the phase with `needs-decision`.

## Tasks
- [ ] <!-- evcrate-task:win-linux-node --> Install Linux Node in WSL and record the baseline
- [ ] <!-- evcrate-task:win-child-env --> Keep test children inside their sandbox
- [ ] <!-- evcrate-task:win-kill-detection --> Recognise a killed child on Windows
- [ ] <!-- evcrate-task:win-publication-assertions --> Make publication assertions fit Windows
- [ ] <!-- evcrate-task:win-busy-file-advice --> Simulate a program that keeps saving a file
- [ ] <!-- evcrate-task:win-dangling-link-sample --> Record the dangling-link limit
- [ ] <!-- evcrate-task:win-bots-test-paths --> Fix Windows paths in two bot tests

```evcrate-tasks
[
  {
    "id": "win-linux-node",
    "title": "Install Linux Node in WSL and record the baseline",
    "blocked_by": [],
    "allowed_files": [],
    "constraints": ["WSL Ubuntu-22.04 only, Node 26.13.1 as CI uses, from the official Linux x64 archive with its checksum verified, installed under the WSL user's home without sudo", "Change no repository file", "Work in a clone inside the WSL file system, not under /mnt", "The Linux Node comes before the Windows paths in PATH"],
    "acceptance": ["In WSL, node is a Linux binary reporting v26.13.1", "npm ci and npm test ran at the base commit and the counts, failures and skips are written in the report"],
    "verification": ["wsl -d Ubuntu-22.04 -- bash -lc 'command -v node; node --version'", "In the WSL clone at the base commit: npm ci && npm test"]
  },
  {
    "id": "win-child-env",
    "title": "Keep test children inside their sandbox",
    "blocked_by": ["win-linux-node"],
    "allowed_files": ["tests/distribution/publication-kill-helpers.mjs", "tests/distribution/publication-apply.test.mjs", "tests/distribution/publication-installed-targets.test.mjs", "tests/integration/controller-free-installed.test.mjs", "tests/integration/orchestration-mode.test.mjs"],
    "constraints": ["On Windows set USERPROFILE, APPDATA, LOCALAPPDATA, TEMP and TMP to folders of the case wherever a child gets its own HOME", "On Windows the environment built in publication-kill-helpers.mjs also keeps SystemRoot and ComSpec", "Linux child environments stay as they are", "Edit only the listed files that actually start a child with its own HOME"],
    "acceptance": ["With the parent USERPROFILE pointed at an empty sentinel folder, the suites leave it empty; other Windows failures are judged by the later tasks", "Linux results equal the baseline"],
    "verification": ["On Windows run test:primitives, test:publication and test:integration with a sentinel USERPROFILE and list the sentinel folder afterwards", "Run the same three suites on Linux"]
  },
  {
    "id": "win-kill-detection",
    "title": "Recognise a killed child on Windows",
    "blocked_by": ["win-child-env"],
    "allowed_files": ["tests/distribution/publication-kill-mark.cjs", "tests/distribution/publication-kill-preload.cjs", "tests/distribution/publication-kill-helpers.mjs", "tests/distribution/publication-apply.test.mjs", "tests/distribution/publication-kill-stuck.test.mjs", "tests/filesystem/distribution-primitives.test.mjs"],
    "constraints": ["A kill is signal SIGKILL, or on Windows exit 1 together with the marker", "The marker is removed from stderr before tests compare it", "A kill sent by the parent keeps its current handling unless it fails on Windows", "The lock holder at distribution-primitives.test.mjs:189 waits with Atomics.wait instead of spawning sleep"],
    "acceptance": ["assertKilled passes for a self-killed child on Windows and Linux", "A child that exits 1 without the marker is reported as a failure", "The lock holder and lock kill tests pass on Windows"],
    "verification": ["npm run build", "node --test tests/distribution/publication-apply.test.mjs", "node --test --test-name-pattern=\"mutual exclusion|killed at any step\" tests/filesystem/distribution-primitives.test.mjs"]
  },
  {
    "id": "win-publication-assertions",
    "title": "Make publication assertions fit Windows",
    "blocked_by": ["win-kill-detection"],
    "allowed_files": ["tests/distribution/publication-kill-helpers.mjs", "tests/distribution/publication-kill-advice.test.mjs", "tests/distribution/publication-kill-home.test.mjs", "tests/distribution/publication-kill-person.test.mjs", "tests/distribution/publication-kill-publish.test.mjs", "tests/distribution/publication-kill-recovery.test.mjs", "tests/distribution/publication-kill-stuck.test.mjs", "tests/distribution/publication-phase08-prune-and-upgrade.test.mjs"],
    "constraints": ["Skip on Windows only Unix mode bits, mkfifo samples and the four cases that need a directory sync, each with its reason", "Import built modules with pathToFileURL", "Raise the 120 s child limit on Windows only", "Compare link targets and paths in the form the system returns, not by dropping the check", "Path patterns accept both separators, including publication-kill-publish.test.mjs:220", "readTree replaces the case root written with either separator, and describeStep reads both", "Tests that create links need Windows Developer Mode or an elevated shell; report it if missing"],
    "acceptance": ["test:publication on Windows has only reasoned skips and no failure other than the busy-file sample that the next task fixes", "The kill sweeps run to their last step on Windows", "Linux runs the same number of tests as the baseline"],
    "verification": ["npm run build", "npm run test:publication", "node --test --test-concurrency=1 tests/distribution/publication-kill-home.test.mjs tests/distribution/publication-kill-publish.test.mjs tests/distribution/publication-kill-recovery.test.mjs", "Run test:publication on Linux and compare test and skip counts with the baseline"]
  },
  {
    "id": "win-busy-file-advice",
    "title": "Simulate a program that keeps saving a file",
    "blocked_by": ["win-publication-assertions"],
    "allowed_files": ["tests/distribution/publication-kill-advice.test.mjs", "src/distribution/publication-file-plan.ts", "src/distribution/publication-inventory.ts"],
    "constraints": ["On Windows the action renames the open file away, writes a new file at its name, and removes the renamed one", "Change the two source files only if the corrected action still reports RECOVERY_FAILED", "Error codes and messages stay the same"],
    "acceptance": ["A file saved again during recovery reports CAS_CONFLICT on Windows and Linux", "The file growing sample still reports PATH_UNSAFE"],
    "verification": ["npm run build", "node --test --test-concurrency=1 tests/distribution/publication-kill-advice.test.mjs on Windows and Linux"]
  },
  {
    "id": "win-dangling-link-sample",
    "title": "Record the dangling-link limit",
    "blocked_by": ["win-kill-detection"],
    "allowed_files": ["tests/filesystem/distribution-primitives.test.mjs"],
    "constraints": ["Skip only the sample that plants a link to nothing, only on Windows, with the reason that Node has no no-follow exclusive create there", "The other samples of that test keep running"],
    "acceptance": ["test:primitives passes on Windows"],
    "verification": ["npm run build", "npm run test:primitives"]
  },
  {
    "id": "win-bots-test-paths",
    "title": "Fix Windows paths in two bot tests",
    "blocked_by": ["win-linux-node"],
    "allowed_files": ["tests/bots/bot-manifest.test.mjs", "tests/bots/bot-registry.test.mjs"],
    "constraints": ["Test files only", "The manifest byte comparison stays exact: replace the JSON-escaped project root", "Use basename for the bot home folder name"],
    "acceptance": ["test:bots passes on Windows and Linux"],
    "verification": ["npm run build", "npm run test:bots on Windows and Linux"]
  }
]
```

## Success Criteria
Protocol, bots, primitives, registry, scopes and publication suites pass on Windows with reasoned skips.

## Risk Assessment
- A wider skip could hide a defect: every skip names a reason and the report lists all of them.
- One kill at step 26 once returned `PUBLICATION_FAILED`, then passed twice. Cause unproven; phase 2 watches for it.
- The publication suite is slow on Windows. Run one file at a time while fixing.
- WSL has PyYAML 5.4.1 while the scripts ask for 6.0; a failure from that is reported, not patched around.

## Security Considerations
Sandboxing the profile keeps tests from changing the owner's real harness folders.

## Next Steps
[Phase 07](phase-07-listing-script-output.md), [phase 09](phase-09-omp-pi-settings-lookup.md), [phase 10](phase-10-copilot-shared-code.md), [phase 08](phase-08-env-resolver.md), [phase 11](phase-11-hook-folder-lookup.md), [phase 12](phase-12-docs-validator-paths.md), [phase 13](phase-13-phase-01-review-warnings.md), then [phase 02](phase-02-lock-owner-identity.md).
