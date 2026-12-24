# Tester report: publish-recovery phase 5 fix round (recover-keep-person-files)

Date: 2026-12-23. Worker task task_19db16ee7968, dispatch ctx_3b5859895736.
Head tested: 029fe6d5f7428d6a633cacf22dc8cab449c02187 (feat/publish-recovery).
Base: c6ca1659784a84bbca2632b94d9864ffc37f31e4. Earlier head: b6b154305b1a28f06f9f8f5aa9091e4830914f6e.
Worktree clean before and after all runs (`git status --porcelain` empty). No commits, no stage, no stash, no product edits.
Temp work: /var/tmp/evc-tester-UxEa2j only (removed at end). Real ~/.local/state/evcrate: read-only listing and hashing, identical before/after.

## Verdict

Pass on all executed checks at head 029fe6d5. Build exit 0. All suites green on repeated runs.
Gaps: old-code failure check not run (dependency folder blocked by local hook), b6b count/timing not verified, a few assertions weaker than the plan claims (see open questions).

## Checklist evidence

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | Build | PASS | `npm run build` exit 0; log in /var/tmp/evc-tester-UxEa2j/evc-build-514713.log |
| 2 | kill-person suite, solo run 1 | PASS | 553 pass, 0 fail, 0 skip; 137.0 s; exit 0; peak 4 child processes of any one process, 5 descendants (runner + 4 workers) |
| 3 | kill-person, run 2 (under parallel load) | PASS | 553/0/0; 278 s; exit 0; person2.log |
| 4 | kill-person, run 3 (solo) | PASS | 553/0/0; 241.6 s; exit 0; peak children 4, descendants 5; person3.log |
| 5 | test:primitives | PASS | 42/0/0; 6.9 s; exit 0 |
| 6 | kill-home (solo) | PASS | 93/0/0; 109 s; exit 0. Parallel run also 93/0/0 (148 s) |
| 7 | kill-stuck (solo) | PASS | 109/0/0; 101 s; exit 0. Parallel run also 109/0/0 (162 s) |
| 8 | apply (solo) | PASS | 19/0/0; 253 s; exit 0. Parallel run also 19/0/0 (380 s under load) |
| 9 | recovery (solo) | PASS | 33/0/0; 51 s; exit 0. Parallel run also 33/0/0 (57 s) |
| 10 | npm run test:publication (single command, alone) | PASS | tests 1159, pass 1159, fail 0, cancelled 0, skipped 0, todo 0; 1145 s; exit 0. Counts match implementer claim; duration was 19 min 5 s, not 18 min 10 s |
| 11 | Sweep step counts (person run 1 log) | PASS | undone project 52, undone home 52; finished project 52, finished home 57; undo before first file "staged" 13/13; "announced" 17/17. Total 273 "killed before step" samples |
| 12 | Kill proof | PASS (partial) | assertKilled checks signal SIGKILL on every sample; kill points derived from reference step log. Last logged step before kill is not asserted |
| 13 | Home state folder unchanged | PASS | sha256 listing before/after identical (state-before.txt, state-after.txt, state-after-hashes.txt) |
| 14 | Source line limits (200, source only) | PASS with note | set-aside 194 → 200 (at limit, passes); leftovers 60 → 71; evidence 147 → 107; file-plan 0 → 143. publication-recovery.ts 1411 → 1472, already over at base. Owner rule: 200-line limit for source files, so this file breaks it at head. Acceptance is open question 6 |
| 15 | Test name carry-over from b6b | PASS | all 18 b6b kill-person test names present at head; 'home release kept' changed from async () to withKilled(...), same name |
| 16 | Table D row: "file made where a create had not run" | MISMATCH | see open question 1 |
| 17 | Round 5 fixes covered by tests | PASS by reading | R5-W1 'saved while only clean-up left'; R5-W2 'file that keeps changing ends recovery'; R5-W3 'what cannot be read is failed recovery'; R5-S2 'folder that disappears is no internal error'; R3-W1 'saved file changed during sync never returns'; R4-W1 expected-failure-only leftovers (kill-home); R4-S1 clean-up waits for journal and legacy file (kill-home); R4-S2 unreadable older release is code 5 (kill-home) |
| 18 | Old behaviour fails the new tests | NOT RUN | could not build b6b or c6ca sources: dependency folder denied by hook, not reworded. Mapping by code reading only |
| 19 | b6b kill-person count (484 tests, 411 s) | NOT VERIFIED | cannot build b6b |
| 20 | test:publication alongside other load | NOT RUN as stated | my run was alone; counts only confirmed |
| 21 | Repeat stability | PASS | no kill test failed in any of 4 kill-person runs, 2 kill-home, 2 kill-stuck, 2 apply, 2 recovery runs |

## Reuse and restore review (static)

- recordCase / restoreCase: restore rewrites journal workspace_inode when the workspace folder was recreated; hard links raise nlink to 2 (nlink not used in src).
- restoreCase throws on inode or parent mismatch, which fails the test. It does not verify the full tree after restore.
- Pool cases whose task throws are not returned to the pool. Harmless to results.
- assertRefused accepts PATH_UNSAFE or RECOVERY_FAILED and does not pin exit 5.
- savedFiles compares content only. Mode of saved copies and 0700 saved folder are not asserted in kill-person.

## Table D and "No backup" mapping

- Table D rows map to EDITS/DELETIONS tests in kill-person and the v2/v3 older-journals test; home kept-release test present.
- "No backup" rows map to 'a missing backup...' (NO_BACKUP), 'a lost old version is refused', 'a committed publish is finished'.
- Still-refused rows map to 'what recovery can neither compare nor copy is refused', 'a changed backup is refused', 'a lost old version', 'nothing replaced, no proof, no workspace'.

## Apply and recovery test changes (owner-permitted)

- apply tests 292 and 341: CAS conflict setup replaced by killAfterFirstFile (SIGKILL after first file). PATH_UNSAFE|RECOVERY_FAILED assertions kept. Byte-equality before/after added.
- apply test 464 renamed to '... recovery rolls back around the colliding file'. Recovery now succeeds; collision bytes stay; at-recovery copy exists; published file undone.
- recovery test: 'user changed destination' case removed from forged-refusal list; new 'historical recovery keeps a changed destination and saves both versions'.
- kill-stuck: 'proof incomplete' keeps 4 samples; 5 samples moved to 'a file without a record that evcrate did not place stays as the file of the person' (success expected). Owner decision applied.

## Not run

- Real CLI sanity run with temp EVCRATE_HOME: not done.
- Mutation runs and old-code runs: not done (hook block).
- No manual CLI runs against real home or repo.

## Unresolved questions

1. Table D (reference-kill-points.md section D) says a file made where a create had not run is "reported as a conflict, like any unmanaged file". Test 'a file is made where a create had not run' asserts the next `publish --apply` succeeds and overwrites it, with the person's copy in at-recovery. Which one is the intended behaviour? Table or test/implementation must change.
2. assertRefused does not pin exit 5. R5-W3 test ('what cannot be read is a failed recovery') checks non-zero exit and errorCode only. Should it pin code 5 like kill-home R4-S2 does?
3. Saved copies: mode checks (0700 folder, file modes) are not asserted in kill-person. Add them or accept the gap?
4. Old-behaviour check (R3-W1, R4-W1, R4-S1, R4-S2, R5-W1, R5-W2, R5-W3, R5-S2, R5-S3) not run. Needs a run where the dependency folder is available, or an approved alternative.
5. b6b count (484 tests) and 411 s not verified.
6. publication-recovery.ts is 1472 lines, over the 200-line source rule (1411 at base, so the breach predates this round). Is it accepted for this phase, or must it be split?
