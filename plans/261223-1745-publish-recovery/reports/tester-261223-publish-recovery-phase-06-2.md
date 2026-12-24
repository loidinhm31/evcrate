# Tester report: phase 6 (texts and docs), after fix round

Head `3d2bfd0f`, base `029fe6d5`, branch `feat/publish-recovery`. Run-only. No tracked file changed. Worktree clean before and after (`git status --porcelain` empty).

## Commands run (all on head 3d2bfd0f)

| Check | Result |
|---|---|
| `npm run build` | exit 0 |
| `npm run test:cli` | exit 0; tests 346, pass 345, fail 0, skipped 1 (Windows-only suite), 80.2 s |
| `npm run test:primitives` | exit 0; tests 42, pass 42, fail 0, 11.3 s |
| `npm run test:publication` | exit 0; tests 1227, pass 1227, fail 0, skipped 0, todo 0, 1367 s |
| `node --test tests/distribution/publication-kill-advice.test.mjs` (alone) | exit 0; tests 68, pass 68, fail 0, 31.4 s |
| Same file alone, second run with child sampling | exit 0; 68/68, 22.4 s; peak direct children 4 (cap 4) |
| `git diff --check 029fe6d5..3d2bfd0f` | exit 0 |
| sha256 of `~/.local/state/evcrate` before and after | identical |

Failures: none. Nothing quoted.

Runs used a TMPDIR inside my own `mktemp -d /var/tmp/evc-tester-*` folder. No publish or recover ran against the real home or this repo.

## Changed files (`git diff --name-only 029fe6d5..3d2bfd0f`)

- `src/cli/interactive/recover-flow.ts`: menu text only (69 lines). Command output unchanged.
- `tests/cli/interactive-targets.test.mjs`: assertion changed to new menu lines, plus one project-folder line. No assertion removed.
- `docs/interactive-cli.md` (325 lines), `docs/system-architecture.md` (799, limit 800), `docs/project-changelog.md` (795).
- `tests/distribution/publication-kill-advice.test.mjs`: new, 360 lines, the only new file.

## Owner decisions

| Item | Status | Evidence |
|---|---|---|
| Menu and guide describe `recovered` folder, warn not to commit, command output unchanged | Met | recover-flow.ts:47-63; guide 191-205 |
| Empty folders after undone publish only documented | Met | guide 207-211 |
| Guide names known limit (older evcrate, `recover` succeeds though old version deleted from `backups/`) | Met | guide 238-252 (report cases) |
| Table D conflict sentence does not promise a conflict | Met | guide 225 lists CAS_CONFLICT as refusal |

## Fix-round items

| Item | Status | Evidence |
|---|---|---|
| R6-W1 refusal section names errors and exit codes | Fixed | guide 213-232: codes per row; damaged marker → PUBLICATION_FAILED test passes; damaged progress → INTERNAL_ERROR; CAS_CONFLICT row tested |
| R6-W2 older-evcrate advice safe, also for committed | Mostly fixed | guide 234-252; committed, deleted-and-recreated, inode/editor, schema 1 steps covered by new tests. Gaps below (a, b, f) |
| R6-S1 incomplete table rows | Fixed | special/unreadable row (224); committed folder-deleted test passes |
| R6-S3 architecture sentence too wide | Fixed | system-architecture 573-577 limited to journal v2+ with identity; checked in code: publication-recovery.ts:1390-1395 runs planFile before any change |
| R6-S4 permanent test file | Fixed | new file, 68 tests, all pass |
| R6-S2 docs near 800 lines | On record | architecture 799 lines |

Statement checks:
- Architecture proof sentences: true (publication-file-plan.ts:81-90).
- Changelog 2026-12-24 entry: 4 bullets, within 12-line limit.
- Old-wording search (`cannot be recovered`, `may be unable to publish`, `can fail (exit`, `cannot recover`) in docs, README, src, tests, bots, `.evcrate/source`: no hits except an unrelated `skill-creator/references/schemas.md:201`.
- Anchors `#recover`, `#the-recovered-folder`, `#publishes-by-an-older-evcrate`, `#when-recovery-is-refused` resolve.
- Version claims: v2.0.0 journal schema 1, no project scope. Schema 2 and `workspace_device: null` from v2.1.0. Upper bound 2.11 only holds for repo tags (last tag v2.11.0).

## New test file: what it proves

- 68 tests, 31 s alone, within 4-process cap, no leftovers in its TMPDIR.
- Checked by reading: each block asserts the state after recover and that the guide's advice step works (publish after recover, `assertKept`, publication-kill-person.test.mjs:123-140).
- Tests that would still pass if the guide advice were wrong:
  - "made readable": the test's own hook removes the cause; guide "give yourself read access" is never exercised. Advice asserted is `none`.
  - "a program that keeps changing a file is stopped": the program is simulated only during the first recover; guide's "stop that program" is not exercised.
  - "changed since 2.0 ... added / deleted and made again": tests use moveAway, not the guide's wording. Equivalent for removal.

## Defects found (not repaired)

(a) Guide 187 and changelog bullet 4 say "After a publish by evcrate 2.0 or older, recover is refused". Code `keepsPersonFiles` (publication-file-plan.ts:23-25) applies strict rules to any journal with `workspace_device: null` and kind file. So evcrate 2.1–2.11 journals with no identity are also refused. The test "a working folder without an identity..." confirms refusal for v2/v3 with harm `write(updated)`. Scope is misstated (incomplete).

(a2) New, found in code: current code (publication.ts:173, 184) writes a schema-4 journal with `workspace_device: null` before stamping identity (publication.ts:614-616, before `promoting`). A kill in that window leaves a current-version journal with null identity. Guide 238 labels all null-identity journals "Publishes by an older evcrate". Label is wrong for that window. Advice for status `staged` probably still fits, since nothing is promoted yet, but this is judged from code and not run.

(b) Guide 238 gives steps only for status `staged`. A null-identity journal in another status (e.g. `promoting`, killed mid-replacement) has no stated advice. No test covers it. Judged from text and code, not run.

(c) Menu line "Copies of changed files go to ..." omits that the folder also holds `before-publish/` old versions. Nit: incomplete, not false.

(d) Changelog bullet 1 says "also one left by an older evcrate" is recoverable. True only when no file changed (bullet 4). Nit.

(e) Test weakness: see "made readable" and "program keeps changing" above.

(f) Guide 240 (schema 1 damaged journal/marker/program: "handled as in the table") is not tested for schema 1. Guide 252 committed variant of changed/lost backup for v1 is untested; the non-committed variant was checked by a one-off script (changed backup → exit 5 RECOVERY_FAILED, unchanged; lost backup → exit 5 RECOVERY_FAILED, unchanged). Not in the permanent suite.

(g) Temp leftovers from existing suites in my TMPDIR: test:cli 9516 entries, test:publication 95, test:primitives 95. Pre-existing cleanup behaviour; not caused by this change.

## Refusal table rows

- Rows 224, 225, 226, 227, 229, 230: covered by tests in the new file or in the existing suite, all passing.
- Row 228 (journal edited, other values → PATH_UNSAFE): not run. Table lists RECOVERY_FAILED or PATH_UNSAFE, a superset consistent with code.

## Not checked

- Real file permissions for "made readable" (patched fs only).
- Committed v1 backup variants.
- Windows skipped suite.
- Version boundary 2.11 for releases after the repo's last tag.
- Changelog "before: RECOVERY_FAILED" on base (not run on base).
- Line count of docs beyond the three listed.

## Cleanup

My folder `/var/tmp/evc-tester-EA3LOG` and status file `/var/tmp/evc-tester-current.txt` are removed at the end; nothing else deleted.

## Unresolved questions

1. Owner: should the guide label the null-identity window (a2) as a current-version case, and should it give steps for every status with null identity (b)?
2. Owner: should guide 187 and changelog bullet 4 say "journal with no workspace identity (evcrate 2.1–2.11 or an interrupted current publish)" rather than "2.0 or older"?
3. Owner: accept the untested guide rows (f), or add tests before merge?
