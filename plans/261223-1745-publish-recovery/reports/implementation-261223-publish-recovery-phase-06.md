Status: done

Worktree: /home/loidinh/orca/workspaces/evcrate/publish-recovery · Branch: feat/publish-recovery · Base: 029fe6d5f7428d6a633cacf22dc8cab449c02187 · Head: f2cfd7798b13aa0db94e945a0e0ee7a0d1702306

## Changed files

- docs/interactive-cli.md
- docs/project-changelog.md
- docs/system-architecture.md
- src/cli/interactive/recover-flow.ts
- tests/cli/interactive-targets.test.mjs

## Verification

All run on the final tree; the git checks ran after the commit.

| Command | Exit | Result |
|---|---|---|
| `npm run build` | 0 | built |
| `npm run test:cli` | 0 | 346 tests, 345 pass, 0 fail, 1 skipped (Windows-only suite); own TMPDIR under /var/tmp, removed afterwards |
| `wc -l` of the three docs | 0 | architecture 798, changelog 795, guide 297 (limit 800); `recover-flow.ts` 69 |
| `git diff --check <base>..HEAD` | 0 | clean |
| `git diff --name-only <base>..HEAD` | 0 | the five owned files |
| `git status --porcelain` | 0 | empty; exactly one commit over base |
| commitlint, by hand (git skips the hook here) | 0 | message accepted |

Links and anchors: all new ones resolve. The architecture doc and changelog already had broken links to plan, report and journal files that are not in this worktree; I left them alone.

The kill and recovery tests cited below were read, not run again, because `test:publication` is not needed for this phase.

**Test change.** The assertion that quoted the old menu line now quotes the new lines. I also added one assertion in the same test for the project's folder name. No other test changed.

### Acceptance items

G = `docs/interactive-cli.md`, M = `src/cli/interactive/recover-flow.ts`

| Item | Covered by |
|---|---|
| 1. No text says a killed publish cannot be recovered by a command | Old sentences removed from M and G; a search of docs, README, src and bots for their wording finds nothing. New text: G:181-183 |
| 2. Guide names the folder and its two parts, what may be deleted, do not commit | G:191-205, and G:207-211 for the other leftovers |
| 3. Menu says files are kept or stay missing, where copies go, do not commit | M:50-51 (folder), M:54-56 (lines) |
| 4. Guide lists the refused cases and what to do | G:213-226 |

### Owner decisions

| Decision | Covered by |
|---|---|
| Menu and guide describe the `recovered` folder and warn not to commit it | M:50-56, G:191-205, changelog entry |
| Empty folders are only documented | G:210 |
| Limit 2 is mentioned in the guide | G:228. **It still holds**: `src/distribution/publication-file-plan.ts:92-97` |
| No promise of a conflict | G:189 says only that the next publish can replace changed files |

### Statements about behaviour

Test files are `tests/distribution/publication-kill-<name>.test.mjs`, unless a full name is given.

| Statement | Evidence |
|---|---|
| `recover` finishes or undoes a publish killed at any step | publish:67, :85, :105; home:111, :125 |
| `publish --apply` recovers first | publish:140; stuck:119 |
| An interrupted recovery can be run again | recovery:91, :114, :262, :282; stuck:271 |
| Installs left by an older evcrate can be recovered | stuck:97, :130; recovery:322 |
| Changed files stay, both versions are saved | person:226, :234 |
| Deleted files stay missing, except one whose old version still has to go back | person:230 (its last sample is the exception) |
| The next publish replaces changed files and puts missing ones back | `assertKept` in person, used by :226 and :230 |
| Folder paths, `at-recovery/`, `before-publish/`, `.1`, `.2` | person:226, :528; stuck:260, :526; `src/distribution/publication-set-aside.ts:31-37` |
| A file with evcrate's content but no proof is moved to `at-recovery/` | stuck:97 |
| The folder can hold settings | stuck:138 |
| The `recovered` folder may be deleted after success | Code: only an unfinished release reads it (`isSaved`, `publication-file-plan.ts:94-95`). No test deletes it |
| Unknown `release-*` folders stay and do not fail a publish; the last one can be kept | home:138; person:262 |
| Older `release-*` folders may be deleted | Code: `cleanupReleases` in `src/distribution/publication.ts` ignores them. No test deletes them |
| Empty folders stay after an undo | Code: `settleFile` in `src/distribution/publication-recovery.ts` removes only the file. The tests do not list folders |
| Empty lock: busy at first, cleared after 60 seconds | `tests/filesystem/distribution-primitives.test.mjs:284` |
| Refused: folder, link or oversized file | person:373 |
| Refused: a file that another program keeps changing | person:688 |
| Refused: lost or changed old version | person:326, :398 |
| Refused: deleted working folder, until old files are back and added files are gone | recovery:232 |
| Refused: damaged or edited state | publish:182; recovery:155, :176, :376; `publication-recovery.test.mjs:403`, :1036 |
| Refused: v1 publish with a changed file | stuck:213; `publication-recovery.test.mjs:472`. These cover files without a record; the edited-file case is from the one-off check below |
| Loss that is not reported (Limit 2) | stuck:185, sample "update, no backup"; code line above |
| Architecture: record before replacement; restart; refusal before the first change (v2 and later) | publish:203; recovery:91; person:326, :398 |
| Architecture: what counts as proof | stuck:97, :161, :185, :213 |

**One-off check of the advice in the refusal table.** Most tests cover the refusal, not the way out. I ran the real CLI on killed publishes in temporary homes and projects, each with its own state folder:

- Exit 5, then 0 after the advice, for home and project: folder moved away; lost old version put back; changed old version moved out of `backups/` with the old file put back; damaged journal restored.
- Same for a v1 home publish: replaced file and added file deleted; untouched file written back in place.
- For a changed old version, putting the file back was not enough: the changed one also has to leave `backups/`. For v1, an untouched file must get its old content back in the same file; a new file at that path is still refused. The guide says both.
- The error did not name the file in any of these cases, so the guide points to `publication-journal.json`.

This script is not in the commit, so no lasting test guards this advice, except for the deleted working folder (recovery:232).

## Candidate Memory Facts

- [ADD] `RECOVERY_FAILED` does not name the file concerned; `destination` and `backup` in `publication-journal.json` show which files a publish touched.
- [ADD] Recovery refuses a changed file in `backups/` until it is moved out, even when the old version is back in its place (`planFile` in `src/distribution/publication-file-plan.ts`).
- [ADD] The guide `docs/interactive-cli.md` ("Recover") is the only full description of the `recovered` folder and of the refused cases; a change in recovery must update it and the lines in `src/cli/interactive/recover-flow.ts`.
- [ADD] `docs/system-architecture.md` (798) and `docs/project-changelog.md` (795) are almost at the 800-line limit; the next entry needs older text shortened or moved.
- [FORGET] "Known defect, which the owner chose to fix as separate work after the interactive CLI merge: a publish killed between a file's rename and its progress record cannot be recovered": fixed on this branch; forget it once the branch is merged.

## Open questions

none



---

# Fix round 1 (reply msg_329804581515 to msg_af4741b0c4a5, verbatim)

Status: done
Cause: the text was wrong, not the code. The phase 6 guide (docs/interactive-cli.md:215-226 at f2cfd779) was written from the common case, a home or project publish by evcrate 2.12 or newer that was killed before it was committed. Other cases reach other checks: a damaged record in `progress/` ends as `INTERNAL_ERROR`, damaged `release-marker.json` as `PUBLICATION_FAILED`; journals of schema 1 or without workspace identity follow the strict file-by-file rules (identity check: src/distribution/publication-recovery.ts:520-543); and `committed` journals were not told apart. Only the advice for a deleted working folder had a test, so nothing showed the gaps.
Reroute: none

Worktree: /home/loidinh/orca/workspaces/evcrate/publish-recovery · Branch: feat/publish-recovery · Base: 029fe6d5f7428d6a633cacf22dc8cab449c02187 · Head: 3d2bfd0ff9165753506ac2530030c4c84a46982f

## Changed files

From `git diff --name-only <base-sha>`:

- docs/interactive-cli.md
- docs/project-changelog.md
- docs/system-architecture.md
- src/cli/interactive/recover-flow.ts (not changed in this turn)
- tests/cli/interactive-targets.test.mjs (not changed in this turn)
- tests/distribution/publication-kill-advice.test.mjs (new, the one new test file)

## Verification

Run on the final tree, before the amend; the commit holds the same files.

| Command | Exit | Result |
|---|---|---|
| `npm run build` | 0 | built |
| `npm run test:cli` | 0 | 346 tests, 345 pass, 0 fail, 1 skipped (Windows-only), 43.7 s |
| `node --test tests/distribution/publication-kill-advice.test.mjs` | 0 | 68 of 68 pass, 39.1 s, while test:cli ran beside it |
| `wc -l` of the three docs | 0 | system-architecture 799, project-changelog 795, interactive-cli 325 |
| `git diff --check <base>..HEAD` | 0 | clean |
| `git diff --name-only <base>..HEAD` | 0 | the 6 files above |
| `git status --porcelain` | 0 | empty |

No helper and no existing test file changed, so no other test file had to run again. `npm run test:publication` was not run, as the handoff says; its pattern `publication-*.test.mjs` includes the new file. The main checkout's status is the same as before the work.

**Findings.** "Guide" is docs/interactive-cli.md, "test" is the new test file.

| Finding | Resolved by |
|---|---|
| R6-W1 | Guide 222-230: every row names its errors and exit codes. Guide 211: what to do when `PUBLICATION_FAILED` stays after the wait for an empty lock. Guide 240: `INTERNAL_ERROR` for a file over 16 MiB under schema 1 |
| R6-W2 | Guide 217-220 tell the person to look at `schema_version`, `workspace_device` and `status` first. Guide 234-252 is a new section for schema 1 (evcrate 2.0 or older) and for journals without workspace identity (2.1 to 2.11). It says not to delete a changed file when the publish is `committed`, covers a deleted file that was made again, and says to use `cp` and not Git or an editor for an untouched file. Guide 187 and changelog line 13 name the exception too |
| R6-S1 | Guide 224: special and unreadable files. Guide 232: what to do without another copy of the old version. Guide 227 (home publish, `committed`) and 252 (schema 1): the two cases with a deleted working folder; no step repairs them, so the guide says to change nothing and report |
| R6-S3 | docs/system-architecture.md:573-574: the check before the first change is limited to journals v2 or later with workspace identity, and a file that changes after it can still stop recovery part-way. Tests 297-298 show the part-way stop under schema 1 |
| R6-S4 | The new test file, row by row below |

**Rows of the guide.** Unless noted, each test shows the refusal with error and exit code and that it changed nothing, then the advice, then a `recover` that succeeds, that the person's files and old versions are all there, and that the next publish works. "Both" is project and home.

| Guide row | Error (exit) | Test |
|---|---|---|
| 224 folder, file over 16 MiB | RECOVERY_FAILED (5) | 162, both |
| 224 link, special file (pipe) | PATH_UNSAFE (3) | 162, both |
| 224 unreadable file, moved away or made readable | RECOVERY_FAILED (5) | 175, both |
| 225 file replaced while it is read | CAS_CONFLICT (4) | 191, both |
| 225 file grows while it is read | PATH_UNSAFE (3) | 191, both |
| 225 file that keeps changing after the first check | RECOVERY_FAILED (5) | refusal only, existing publication-kill-person.test.mjs:688 |
| 226 changed or lost old version, also `committed` | RECOVERY_FAILED (5) | 210, both, 6 cases each |
| 227 working folder deleted | RECOVERY_FAILED (5) | 237, both |
| 227 the same, home, `committed` | RECOVERY_FAILED (5) | 340, stays refused and unchanged |
| 228 journal damaged or edited | RECOVERY_FAILED (5) | 246, both |
| 228 journal edited, other values | PATH_UNSAFE (3) | not tested with the advice; read from publication-recovery.ts:253-285 |
| 229 marker damaged / edited | PUBLICATION_FAILED (5) / RECOVERY_FAILED (5) | 246, both |
| 230 progress record damaged / edited | INTERNAL_ERROR (6) / RECOVERY_FAILED (5) | 246, both |
| 238 no workspace identity | PATH_UNSAFE (3) project, RECOVERY_FAILED (5) home | 319, journals v2 and v3 |
| 240-246 schema 1, changed file | RECOVERY_FAILED (5) | 289, 5 cases |
| 240 schema 1, file over 16 MiB | INTERNAL_ERROR (6) | 289 |
| 248-252 schema 1, nothing helps | RECOVERY_FAILED (5) | 340, 5 cases, stays refused and unchanged; 331 shows that a `committed` one without changes recovers |

Limits of these tests:

- **Unreadable file:** the test makes only evcrate's own access fail (a patched `fs`), so that it also works for a root user. It does not use real file permissions.
- **Changing file:** the other program is simulated inside the evcrate process, at the moment evcrate opens the file.
- **Old evcrate versions:** their state is made by rewriting the state of a killed current publish, not by running the old releases.
- **Schema 1 with a changed or lost old version in `backups/`** (guide 252): no test. The guide gives no repair there, only "change nothing and report".
- **Schema 1, file added, or deleted and made again:** the refused `recover` had already put some other files back. The test expects that, and the guide says it at 240.

The phase 6 owner decisions still hold: the menu texts are unchanged, and the guide still covers kept and deleted files, the `recovered` folder, empty folders and the loss that is not reported. That last one is now its own heading (254) because it would otherwise sit inside the new section.

**Amend:** `git branch --all --contains` listed only this branch. Two local `refs/orca/checkpoints/*` refs also hold the old commit f2cfd779; they are Orca's own turn snapshots, so I amended and left them alone. The commit-msg hook did not run, because it is not executable in this worktree.

## Candidate Memory Facts

- [ADD] `tests/distribution/publication-kill-advice.test.mjs` follows the table "When recovery is refused" in `docs/interactive-cli.md`; a change to that advice needs both.
- [ADD] Journals of schema 1 (evcrate 2.0 or older) are refused file by file, so a refused `recover` can already have put some files back; a `committed` one with a changed file, or one with a deleted working folder, has no repair.
- [TOPIC:test-and-build-env] In a home publish by evcrate 2.0 the marker stays `promoting` while the journal is `committed`. The helper `toVersion1` copies the journal status into the marker, so a test of a committed schema 1 publish must set it back.
- [TOPIC:test-and-build-env] An action in a patched `fs.openSync` must not read the same file through `fs`: it calls itself again and recovery ends with a misleading `RECOVERY_FAILED`.

## Open questions

- none that block. docs/system-architecture.md is now at 799 of 800 lines (R6-S2, on record), so the next addition there needs a trim first.

