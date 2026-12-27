# Phase 13: Phase 01 review warnings

## Context Links
- [Overview](plan.md) · [Phase 01](phase-01-windows-test-baseline.md) · [Phase 14](phase-14-gemini-fallback-precedence.md) · [Phase 11](phase-11-hook-folder-lookup.md) · [Phase 02](phase-02-lock-owner-identity.md)

## Overview
Priority P3 · pending. Runs after phase 14 and before phase 11. Test-only. Settles the four warnings of the phase 01 code review; its W numbers are not those of the plan reviews.

## Key Insights (code review of bf183af4)
- **W1** `publication-kill-stuck.test.mjs:511-524`, "a wrong file is taken back before the folder is synced to disk": Windows never syncs a folder, so the kill hook never runs and the ordering check passes without checking.
- **W2** `orchestration-mode.test.mjs:98-100`, `runSelector`: it names Windows profile folders beside `env.HOME` without creating them; only the fixture does.
- **W3** `publication-kill-helpers.mjs:134-141, 179-181`, `publication-apply.test.mjs:299-307`, `orchestration-mode.test.mjs:98-103`: a child started without its own `HOME` inherits the parent's Windows profile. No leak today.
- **W4** A `win32` skip has no reason at `publication-phase08-prune-and-upgrade.test.mjs:244`, `publication-recovery.test.mjs:1086` and `tests/bots/bot-update-safety.test.mjs:129`.

## Requirements
- A Windows run says which check it did not make.
- Every Windows test child gets a temporary profile, with its folders present.
- Linux runs execute the same assertions as before.

## Architecture
- W1: add a `t.diagnostic` when `NO_DIRECTORY_SYNC`; the other assertions stay.
- W2, W3: the Windows profile folders are created where they are named, and are set also when a child gets no `HOME`.
- W4: give each skip the reason found by running that test on Windows without it.

## Related Code Files
Modify: the six test files named above. Create and delete: none.

## Implementation Steps
1. Add the W1 note and the three skip reasons.
2. Isolate the profile in the helpers and in `runSelector`.
3. Run the changed files on both systems.

## Tasks
- [ ] <!-- evcrate-task:win-test-skip-notes --> Say what a Windows run does not check
- [ ] <!-- evcrate-task:win-test-profile-isolation --> Give every Windows test child a temporary profile

```evcrate-tasks
[
  {
    "id": "win-test-skip-notes",
    "title": "Say what a Windows run does not check",
    "blocked_by": ["win-publication-assertions", "win-bots-test-paths"],
    "allowed_files": ["tests/distribution/publication-kill-stuck.test.mjs", "tests/distribution/publication-phase08-prune-and-upgrade.test.mjs", "tests/distribution/publication-recovery.test.mjs", "tests/bots/bot-update-safety.test.mjs"],
    "constraints": ["No assertion is dropped", "No new skip", "A skip reason states what was observed on Windows"],
    "acceptance": ["On Windows the sync-order test reports that ordering is not checked", "The three named win32 skips show their reason", "Linux pass and skip counts are unchanged"],
    "verification": ["npm run build", "node --test on the four files on Windows and Linux"]
  },
  {
    "id": "win-test-profile-isolation",
    "title": "Give every Windows test child a temporary profile",
    "blocked_by": ["win-child-env"],
    "allowed_files": ["tests/integration/orchestration-mode.test.mjs", "tests/distribution/publication-kill-helpers.mjs", "tests/distribution/publication-apply.test.mjs"],
    "constraints": ["Folders are created where they are named", "Linux child environments are unchanged", "No test reads or writes the real profile"],
    "acceptance": ["On Windows the children of runScript, killAfterFirstFile and runSelector get USERPROFILE, APPDATA, LOCALAPPDATA, TEMP and TMP under a temporary folder, also without env.HOME", "The changed tests pass on Windows and Linux apart from the failure phase 2 fixes"],
    "verification": ["npm run build", "node --test tests/integration/orchestration-mode.test.mjs tests/distribution/publication-apply.test.mjs on Windows and Linux", "npm run test:publication on Windows and Linux"]
  }
]
```

## Success Criteria
No Windows result hides an unchecked assertion or an unexplained skip.

## Risk Assessment
The kill helpers serve every publication sweep, so the whole publication suite is run. Rollback: revert the commit.

## Security Considerations
Tighter test isolation protects the owner's real harness folders.

## Next Steps
[Phase 11](phase-11-hook-folder-lookup.md).
