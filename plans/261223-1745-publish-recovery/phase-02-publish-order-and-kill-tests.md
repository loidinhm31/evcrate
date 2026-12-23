# Phase 02: Publish order and kill tests

## Context Links

- [plan.md](./plan.md), [kill points](./reference-kill-points.md) A and E
- `src/distribution/publication.ts:119` (`writeProgress`), `:219` (`promoteOperation`), `:562` (`applyTransaction`)
- `src/distribution/publication-recovery.ts:458` (`readProgress`), `:1191` (`recoverPublicationUnlocked`)
- Evidence: `plans/261222-2118-interactive-cli/reports/tester-261223-interactive-cli-phase-08-3.md`

## Overview

Priority P1, status Pending. Record each file before replacing it, and add tests that kill a real publish at every step.

## Key Insights

- A rename keeps device, inode, size and hash. The staged file's snapshot is therefore already the exact snapshot of the published file.
- Recovery already handles "recorded, not yet replaced": the current file still equals the old one, or is absent with its backup present.
- Tried on a scratch copy: with this change and the temporary-name rule, all kills at steps 20-52 of the project upgrade recovered and the next publish worked. The repository tests were not run on that copy.
- `assertBefore` runs before staging, so a file the person placed earlier still gives `CAS_CONFLICT` without a record (tests `publication-apply.test.mjs:436` and `:464`).

## Requirements

- No moment where a published file has changed without its record.
- Temporary record files do not block recovery. Any other unknown name still does.
- Tests kill by step number, not by timing.

## Architecture

- Per file: `assertBefore`, stage, snapshot `stage/<i>`, `promotionStarted = true`, `writeProgress`, then backup and replace. Afterwards require the published snapshot to equal the staged one, else `CAS_CONFLICT`. For a delete the staged snapshot is "absent".
- `readProgress` skips names matching exactly `^\.[0-9]+\.json\.[0-9]+\.[a-f0-9]{16}\.tmp$`.
- Kill harness: a preload script wraps the changing `node:fs` calls, counts them, writes a step log, and sends SIGKILL to its own process before step `KILL_AT`. An undisturbed run gives the step list; named points (first update replaced, first create placed, committed, ...) are found in that log, never hard-coded.
- Fixtures: two built package copies, v1 and v2, that differ by one update, one create in a new folder and one delete. Build once per test file with `runLocalBuild(root, PERSISTED_TARGETS, { emitAllManifests: true })`. Each case has its own temporary home, project and state folder, plus files of the person that must stay unchanged.

## Related Code Files

- Modify: `src/distribution/publication.ts`, `src/distribution/publication-recovery.ts`
- Create: `tests/distribution/publication-kill-preload.cjs`, `tests/distribution/publication-kill-helpers.mjs`, `tests/distribution/publication-kill-publish.test.mjs`
- Delete: none

## Implementation Steps

1. Write the harness and the sweep; confirm it fails today at the update, create and delete points and nowhere else (step 2 is fixed by phase 1).
2. Change the order in `applyTransaction`; add the temporary-name rule.
3. Add samples: first publish to an empty project; `vscode` and `omp`; publish again without `recover`.
4. Run the checks.

After every kill the tests assert: `recover` exits 0; the tree equals v1 (undone) or v2 (finished), apart from empty folders; the person's files are unchanged; the next publish exits 0 and gives v2; no journal, lock or workspace is left (the empty orphan workspace is asserted from phase 4 on).

```evcrate-tasks
[
  {
    "id": "publish-record-first",
    "title": "Record each file before replacing it, with kill tests",
    "blocked_by": ["publish-lock-atomic"],
    "allowed_files": ["src/distribution/publication.ts", "src/distribution/publication-recovery.ts", "tests/distribution/publication-kill-preload.cjs", "tests/distribution/publication-kill-helpers.mjs", "tests/distribution/publication-kill-publish.test.mjs"],
    "constraints": ["No change to the format of journals, markers or progress records", "Skip only the exact temporary-file name pattern in progress/", "Kill by step number, never by time", "At most 4 child processes at once; the file finishes in about 3 minutes", "Tests never touch the real home or state folder"],
    "acceptance": ["The sweep passes at every step of a project upgrade", "The empty-project, vscode and omp samples pass", "A publish straight after a kill, without recover, works at the update, create, delete and committed points", "The test was seen failing at the update, create and delete points before the fix", "Existing publication tests pass unchanged"],
    "verification": ["npm run build", "node --test tests/distribution/publication-kill-publish.test.mjs", "npm run test:publication"]
  }
]
```

## Todo List

- [ ] <!-- evcrate-task:publish-record-first --> Record each file before replacing it, with kill tests

## Success Criteria

- Rows 25-28, 35-38 and 43-44 of table A are OK.

## Risk Assessment

- A conflict between record and replacement now leaves a record for a file that was not replaced. Recovery handles it; cover it with a test that changes the file at that moment.
- `test:publication` already takes 6 to 11 minutes. If the sweep exceeds its limit, reduce the samples, not the sweep.

## Security Considerations

- Test children get a minimal environment with temporary home and state folders.

## Next Steps

- Phase 3 reuses the harness for recovery.
