# Tester report: phase 5, files the person changed or deleted

Head tested: b6b154305b1a28f06f9f8f5aa9091e4830914f6e (feat/publish-recovery). Base: c6ca1659784a84bbca2632b94d9864ffc37f31e4. Operation `run`, procedure `code-validation.md`, principles `test-principles.md` (installed skill). No product, test, config or doc file edited. `git status --porcelain` empty before and after the run.

## 1. Commands on head SHA

| Command | Exit | Pass | Fail | Skip | Duration / note |
|---|---|---|---|---|---|
| `npm run build` | 0 | - | - | - | build only |
| `npm run test:primitives` | 0 | 42 | 0 | 0 | 9 s, ran beside the batch |
| `node --test …publication-kill-person.test.mjs`, run 1 (alone) | 0 | 484 | 0 | 0 | 404 s |
| same, run 2 (with the batch) | 0 | 484 | 0 | 0 | 745 s; peak helper children 4 |
| same, run 3 (with the batch) | 0 | 484 | 0 | 0 | 746 s; peak helper children 4 |
| `node --test …publication-kill-home.test.mjs` | 0 | 93 | 0 | 0 | 221 s |
| `node --test …publication-kill-stuck.test.mjs` | 0 | 109 | 0 | 0 | 228 s |
| `node --test …publication-apply.test.mjs` | 0 | 19 | 0 | 0 | 605 s |
| `node --test …publication-recovery.test.mjs` | 0 | 33 | 0 | 0 | 90 s |
| `npm run test:publication` (single npm command) | 0 | 1090 | 0 | 0 | 2122 s (35 min 22 s) |

Skipped tests: none in any run. Each run had its own TMPDIR inside one folder under `/var/tmp`. Runs 2 and 3, the four single-file runs and the npm run all ran together, so the four single files were not each run strictly by themselves. Run 1 was the only run alone. No ENOSPC: the two grep hits were passing test names (R4-W1 "ENOSPC while …").

Real state folder `~/.local/state/evcrate`: 93 files, sha256 list and name listing identical before and after all runs.

## 2. Implementer claims

- `test:publication` 1090 pass, 0 fail, 0 skip: **confirmed** (1090/0/0). Duration 35 min 22 s, not 30 min 20 s (under load).
- kill-person + apply + recovery = 536 pass: **confirmed** (484 + 19 + 33).
- kill-home + kill-stuck = 202 pass: **confirmed** (93 + 109).
- kill-person 484 tests: **confirmed**. Duration 569 s **not reproduced**: 404 s alone, 745 s and 746 s with the batch.
- Sweep counts (diagnostic lines in the run log): undone project 52, undone home 52; finished project 52, finished home 57; undo before first file, staged 13 (both scopes), announced 17 (both scopes): **confirmed**.
- Old behaviour put back for R3-W1, R4-W1, R4-S2 gives three failing tests: **not checked**. Building a base copy needs the dependency folder, which the tool hook forbids. Only reading the code: old `keepOnly` would move the saved file back into an emptied place, so the test at `kill-person.test.mjs:600` asserts the opposite. Unverified.
- Line counts: `publication-recovery.ts` 1464 (1411 at base), `publication-recovery-evidence.ts` 200, `publication-set-aside.ts` 200, `publication-leftovers.ts` 71. **Confirmed.** 200 is at the limit, not over it.
- Table D sentence on the next publish (conflict): **corrected**. Test at `kill-person.test.mjs:243` holds only for a guarded `evc-cmd-*` path. Run at head with an unmanaged file at ordinary skill path `.claude/skills/research/kill-added/new.md`: normal publish returned code 0 and replaced the file with v2 content. Head only; base not built, but `publication.ts` is not in the diff.
- Folder at a destination now refused in an undo before the first file, also staged journals v2/v3 without workspace: **not verified against base**. Consistent with the phase's "Still refused" rule. No test covers the folder plus no-workspace combination (gap).

## 3. Test-by-test check of the existing assertions (base line numbers)

- apply 292 and 341: the publish step (ROLLBACK_FAILED) is replaced by a SIGKILL of the child, as owner decision allows. Recovery assertion (PATH_UNSAFE/RECOVERY_FAILED) kept. Added byte-equality of the project and state folders. Kept.
- apply 464: renamed. Removed: "recovery fails with RECOVERY_FAILED" and the early collision check. Kept: CAS sentinel, journal retained, `external-collision` bytes kept, rollback to `harness`. Added: saved copy checked. Allowed by owner decision.
- recovery 472: no hunk in diff. Unchanged.
- recovery 1036: only the ninth case (`user changed destination`) moved to a new test `historical recovery keeps a changed destination and saves both versions`. Eight cases and the `operations.push` case unchanged. Allowed.
- kill-stuck 161: five of nine samples moved to `a file without a record that evcrate did not place stays as the file of the person` (update still staged, create still staged, update no backup, update other content, create other content). Four kept with the same body (no stage folder ×2, link, other backup). Allowed.
- kill-stuck 211: no hunk in diff. Unchanged.
- No other assertion dropped or weakened.

## 4. Requirements, architecture, risk, security, success criteria

- Person's file stays byte for byte: `assertState` in `kill-person.test.mjs:110` for every table row and each kill step. **Covered.**
- Person's version and old version saved in `recovered` folder: `savedFiles` checks in EDITS, NO_BACKUP, changed-run sweep. **Covered.**
- Deleted file stays missing; updated/deleted-by-publish file with backup still there is restored: DELETIONS table. **Covered.**
- Other files restored or finished: `without(...)` checks in `assertState`. **Covered.**
- Journals v2 to v4 with workspace only; v1 refused: v2 and v3 in "older journals keep the files of the person too"; v1 refusal in kill-stuck 190. **v4 not tested separately**; current format used by the sweeps. Gap for v4 explicitly.
- Table D rows (10): all mapped and passing, in project and home: EDITS "an updated file is edited"; "…between its record and its replacement"; "a created file is edited"; "a file is made where a create had not run"; "a managed file that the publish does not touch is edited"; "files are edited after the commit"; DELETIONS "a file that the publish does not touch", "…had not reached", "files after the commit", "a created file", "an updated file, which comes back from its backup". Also "a file is edited between its record and its deletion" (extra). **Covered.**
- "No backup" table, each row: no record and progress/ there (NO_BACKUP); record and staged file (NO_BACKUP); old file saved under another numbered name (NO_BACKUP); old file back in place (NO_BACKUP); no record, progress/ gone, old file there (NO_BACKUP); committed finished (test "a committed publish is finished without its backups"). **Covered.**
- "Still refused": folder, empty folder, link, oversize file at path (`what recovery can neither compare nor copy`). **Covered, except special files (FIFO, socket, device): gap.** Changed backup: "a changed backup is refused". Lost old version: "a lost old version is refused". Workspace gone with changed file: "update, no workspace" and "update, no progress/ and backups/". **Covered.**
- Kill at every step (Implementation step 1): sweeps for undone/finished in both scopes (52/52, 52/57 steps) and undo-before-first-file (13 and 17 steps, both scopes). Each kill: `assertKilled` checks `signal === 'SIGKILL'`. After each kill: each changed file has its bytes, the old version is in backup or saved copy. After second run: state asserted. **Covered.**
- Second edit between two killed recoveries: "a file that is edited again between killed recoveries keeps every version". **Covered.**
- Kept home release keeps backups: "a home release that is kept keeps all its backups". **Covered.**
- Edit during recovery (risk): "a file that changes while recovery runs is kept" and the sync test "a saved file that changed during the sync never comes back to its place" (R3-W1). **Covered.**
- Security: folder mode 0700 at `publication-set-aside.ts:47`; **no test asserts it**. Same file mode on copies: `copyAside` keeps the source mode (line 187), but no test compares the full mode. Guide warning about `.evcrate-recovered-*` **not found** in any markdown file or test. **Gap; documentation item not implemented in this head.**
- Success criterion: no edited or deleted file blocks recovery except listed refusals: covered by the tables above.

## 5. The four earlier findings

- R3-W1 (saved file changed during sync never returns to an emptied source): test `kill-person.test.mjs:600` (three samples plus a lstat race). Passing. Old-behaviour failure **not verified** (see section 2).
- R4-W1 (clean-up passes over expected failures only): test `kill-home.test.mjs` "only an expected failure to remove an empty workspace is passed over": EACCES, EPERM, EBUSY, ENOTEMPTY, EROFS pass; EIO, ENOSPC, TypeError give exit 6. Passing. Old-behaviour failure **not verified**.
- R4-S1 (empty project workspaces stay while an old clean-up is unfinished): test "empty project workspaces stay while an old clean-up is unfinished". Passing. Old-behaviour failure **not verified**.
- R4-S2 (older release unreadable = RECOVERY_FAILED, exit 5): test "an older release that cannot be read is a failed recovery, not an internal error". Passing. Old-behaviour failure **not verified**.

## 6. Stability and environment

- kill-person: 3 runs, 484/484 each. No flake observed.
- Helper child processes: sampled peak 4 in runs 2 and 3 (`CHILD_LIMIT = 4`). Limiter in `publication-kill-helpers.mjs:18`. **Within limit.** Run 1 alone not sampled.
- Duration of kill-person against guideline of about 3 minutes: **exceeded**. 404 s alone, 745 s under load.
- Real state folder: unchanged (section 1).

## 7. Code observations (not tests)

- `settleFile` in `publication-recovery.ts` recurses when a file changes between check and rename, with no bound. A person who edits a file on every check would make recovery loop until stack overflow. Not tested. Minor.

## 8. Could not check

- Old-behaviour mutation runs for R3-W1, R4-W1, R4-S1, R4-S2 (needs dependency folder: forbidden).
- Base SHA behaviour for the folder-at-destination undo and for the table D claim.
- Guide warning and folder mode 0700 (no test, no doc found).
- Special files (FIFO/socket) at a destination.
- Schema v4 journal tested separately.

## Unresolved questions

1. Is the guide warning for `.evcrate-recovered-*` (phase 5 Security Considerations) required before phase 6, or deferred?
2. Owner: accept the new refusal of a folder at a destination in an undo before the first file, for journals v2/v3 without workspace (it finished at base)?
3. Run the old-behaviour mutation check in an environment that can build base, to confirm the four regression tests fail as the implementer claims?
