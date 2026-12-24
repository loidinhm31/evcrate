# Code Review Report: Publish Recovery — Phase 06 (Fix Round 1)

- **Branch:** `feat/publish-recovery`
- **Base SHA:** `029fe6d5f7428d6a633cacf22dc8cab449c02187`
- **Prior Review SHA:** `f2cfd7798b13aa0db94e945a0e0ee7a0d1702306`
- **Head SHA:** `3d2bfd0ff9165753506ac2530030c4c84a46982f`
- **Plan:** `plans/261223-1745-publish-recovery/plan.md` / `phase-06-texts-and-docs.md`
- **Score:** **9.0 / 10** (Ready to accept; all first-review warnings fixed, 0 critical, 0 warnings, 5 minor low-severity suggestions)

## Scope & Reviewed Files

Changed files (`git diff --stat 029fe6d5f7428d6a633cacf22dc8cab449c02187 3d2bfd0ff9165753506ac2530030c4c84a46982f`, 6 files, +463 / -6):
- `src/cli/interactive/recover-flow.ts` (69 lines, +6/-2; unchanged in fix round)
- `tests/cli/interactive-targets.test.mjs` (+7/-1; unchanged in fix round)
- `docs/interactive-cli.md` (325 lines, +75/-2; fix round +53/-3)
- `docs/system-architecture.md` (799 lines, +7/-0; fix round +2/-1)
- `docs/project-changelog.md` (795 lines, +8/-1; fix round +1/-1)
- `tests/distribution/publication-kill-advice.test.mjs` (360 lines, new in fix round)

Code, tests & history inspected at HEAD (`3d2bfd0ff9165753506ac2530030c4c84a46982f`):
- `src/distribution/publication.ts`, `publication-recovery.ts`, `publication-file-plan.ts`, `publication-recovery-evidence.ts`, `publication-inventory.ts`
- `tests/distribution/publication-kill-helpers.mjs`
- Historical git tags `v1.0.0` through `v3.1.0` (`src/distribution/publication.ts` and `publication-inventory.ts` at `v2.0.1`, `v2.1.0`, `v2.4.0`, `v2.11.0`, `v3.0.0`, `v3.1.0`)
- `plans/reports/tester-261223-publish-recovery-phase-06-2.md`, prior phase-6 review/merge-risk/implementation reports, `plans/261223-1745-publish-recovery/{plan.md,phase-06-texts-and-docs.md,reference-kill-points.md}`, `README.md`, `docs/code-standards.md`

Verification directly run on HEAD (`3d2bfd0ff9165753506ac2530030c4c84a46982f`, isolated `/var/tmp` `TMPDIR`, cleaned up):
- `node --test tests/distribution/publication-kill-advice.test.mjs` — exit 0 (68 tests, 68 pass, 0 fail, 21.3 s)
- `npm run test:cli` — exit 0 (346 tests, 345 pass, 0 fail, 1 skipped Windows-only suite, 33.6 s)
- `git diff --check 029fe6d5f7428d6a633cacf22dc8cab449c02187 3d2bfd0ff9165753506ac2530030c4c84a46982f` — exit 0
- `wc -l docs/system-architecture.md docs/project-changelog.md docs/interactive-cli.md src/cli/interactive/recover-flow.ts tests/distribution/publication-kill-advice.test.mjs` — 799 / 795 / 325 / 69 / 360
- Independent tester (`plans/reports/tester-261223-publish-recovery-phase-06-2.md`) also observed `npm run build` exit 0, `npm run test:primitives` 42/42, `npm run test:publication` 1227/1227 on this HEAD.
- Evidence gap: build-output and dependency directories were not inspected via shell due to local tool-hook restriction.

## Show-Me Visual

```diff
 Phase 6 (base 029fe6d5 -> head 3d2bfd0f, fix round f2cfd779 -> 3d2bfd0f):
 src/cli/interactive/recover-flow.ts            # +6/-2   pre-confirm prompt lines (unchanged in fix round)
 tests/cli/interactive-targets.test.mjs         # +7/-1   home & project prompt assertions (unchanged)
 docs/interactive-cli.md                        # +75/-2  refusal error column, older-evcrate section, committed/fallback rules
 docs/system-architecture.md                    # +7/-0   v2+ identity pre-check scope + part-way stop caveat (799/800)
 docs/project-changelog.md                      # +8/-1   2026-12-24 entry updated with special/unreadable/<=2.0 refusals (795/800)
+tests/distribution/publication-kill-advice.test.mjs  # +360    68 tests verifying refusal table + older-evcrate advice
```

```mermaid
flowchart LR
  subgraph FixRound["Fix Round 1 (f2cfd779 -> 3d2bfd0f)"]
    GUIDE["docs/interactive-cli.md:187-256\nError codes per row + older-evcrate guide"]
    ARCH["docs/system-architecture.md:573-574\nv2+ identity pre-check scope"]
    CHLOG["docs/project-changelog.md:13\nRefusal list"]
    TEST["tests/distribution/publication-kill-advice.test.mjs\n68 end-to-end refusal + advice tests"]
  end

  GUIDE -->|"R6-W1/W2/S1 fixed"| CODE["publication-recovery.ts\npublication-file-plan.ts\npublication-inventory.ts"]
  ARCH -->|"R6-S3 fixed"| PLAN["publication-recovery.ts:1364-1366\npublication-file-plan.ts:23-25"]
  TEST -->|"R6-S4 fixed (68/68 pass)"| GUIDE
```

## Overall Assessment

Fix round 1 resolves all first-review warnings (`R6-W1`, `R6-W2`) and actionable suggestions (`R6-S1`, `R6-S3`, `R6-S4`) cleanly without touching any publication source, CLI output, or exit code. Every remediation step in the menu, guide, architecture doc, and changelog is safe to follow: no advice can make a person lose a file or an old version. The new test file `tests/distribution/publication-kill-advice.test.mjs` is concise, DRY (reusing `publication-kill-helpers.mjs` and bounded `CHILD_LIMIT = 4`), isolated in temp directories, and passes 68/68. Only five low-severity documentation/test polish suggestions remain; none blocks phase 6 acceptance.

## Prior Findings Resolution (`R6-W1`, `W2`, `S1`, `S3`, `S4`)

| ID | Verdict | Evidence |
|---|---|---|
| **R6-W1** | **Fixed** | `docs/interactive-cli.md:222-230` adds an `Error (exit code)` column covering `PUBLICATION_FAILED` (5), `CAS_CONFLICT` (4), `INTERNAL_ERROR` (6), `PATH_UNSAFE` (3), and `RECOVERY_FAILED` (5); `:211` links persistent `PUBLICATION_FAILED` to the table; `:240` adds `INTERNAL_ERROR` (6) for schema-1 files `> 16 MiB`. Tested in `publication-kill-advice.test.mjs:162-265, 289-302`. (Tiny remaining edge for `PATH_UNSAFE` on edited marker/symlinked progress filed as S2 below.) |
| **R6-W2** | **Fixed** | `docs/interactive-cli.md:217-220` directs checking `schema_version`, `workspace_device`, `status` first; `:234-252` separates `"workspace_device": null` (`staged`, 2.1–2.11) and `"schema_version": 1` (<=2.0, Home), restricts delete-then-recover to non-`committed`, covers recreated deleted files via `backup` check, specifies `cp <old version> <file>` (warning against Git/editors), and warns not to delete changed files on `committed`. Tested in `publication-kill-advice.test.mjs:289-359`. (Minor summary consistency nit at `:187` / changelog `:13` filed as S1 below.) |
| **R6-S1** | **Fixed** | `docs/interactive-cli.md:224` adds special & unreadable files (with read-access alternative); `:226-227` add `"status": "committed"` rules; `:232` adds no-backup/still-refused fallback; `:252` covers schema-1 deleted working folder & bad backups. Tested at `publication-kill-advice.test.mjs:153-244, 340-359`. |
| **R6-S3** | **Fixed** | `docs/system-architecture.md:573-574` scopes pre-change refusal checks strictly to *"a journal v2 or later that has workspace identity"* and notes *"a file that changes after that check, or any other journal, can still stop it part-way"*, matching `src/distribution/publication-recovery.ts:1364-1366` and `src/distribution/publication-file-plan.ts:23-25`. |
| **R6-S4** | **Fixed** | New `tests/distribution/publication-kill-advice.test.mjs` (360 lines, 68 tests, picked up by `npm run test:publication`), directly verified 68/68 pass. |
| **R6-S2** | *On record (settled)* | `docs/system-architecture.md` 799/800, `docs/project-changelog.md` 795/800, `docs/interactive-cli.md` 325/800. |

## Critical Issues

None.

## Warnings

None.

## Suggestions

### S1. Summary lines omit the narrow evcrate 2.1–2.11 `staged` / no-identity refusal window (Tester (a))
- **Location:** `docs/interactive-cli.md:187`, `docs/project-changelog.md:13`
- **Code evidence:** `keepsPersonFiles` (`src/distribution/publication-file-plan.ts:23-25`) requires `workspace_device !== null`, and `assertWorkspaceIdentity` (`src/distribution/publication-recovery.ts:526`) throws `PATH_UNSAFE` (3) on project journals with `workspace_device: null`. Historical tags `v2.1.0`–`v2.11.0` wrote `status: 'staged'` with `workspace_device: null` before creating the workspace (`v2.1.0`/`v2.11.0:src/distribution/publication.ts:645`).
- **Failure scenario:** A user hitting a `v2.1`–`v2.11` publish killed in the `staged` window reads `:187` or changelog `:13` and expects automatic recovery, then gets `RECOVERY_FAILED` (5) (home with changed file) or `PATH_UNSAFE` (3) (project). Nothing is mutated; following `:219` → `:238` deletes the empty working folder and recovers cleanly with zero file or old-version loss.
- **Suggested fix:** Optionally broaden `:187` / changelog `:13` to *"after some older-evcrate publishes"* or *"evcrate 2.0 or older (or an older journal without workspace identity)"*.

### S2. Minor `PATH_UNSAFE` / `INTERNAL_ERROR` error-code omissions in Row 229, Row 230, and Schema-1 paragraph
- **Location:** `docs/interactive-cli.md:229`, `:230`, `:240`
- **Code evidence:**
  - Edited `release-marker.json` with mismatched `scope`/`destination_root`/`durable_state_root`/`project_identity` (or symlink/non-file marker) throws `PATH_UNSAFE` (3) (`src/distribution/publication-recovery.ts:1166, 1188-1189, 1221-1224, 1300-1305`, `src/distribution/publication-inventory.ts:395`), omitted by Row 229 (`PUBLICATION_FAILED (5) or RECOVERY_FAILED (5)`).
  - Non-regular/symlink entry in `progress/` throws `PATH_UNSAFE` (3) (`publication-recovery.ts:456`, `src/filesystem/paths.ts:56-57`), omitted by Row 230.
  - Under `schema_version: 1`, a link/special target file throws `PATH_UNSAFE` (3) (`publication-inventory.ts:138`) and an unreadable target file throws `EACCES` → `INTERNAL_ERROR` (6) (uncaught at `publication-recovery.ts:1371`), omitted by `:240`.
- **Failure scenario:** A user who hits one of these rare variants sees exit 3 or 6 and does not match the exact error label in that row, though the journal/marker inspection and fallback at `:232` prevent any file or old-version loss.
- **Suggested fix:** Add `or PATH_UNSAFE (3)` to Row 229 (matching Row 228) if edited again.

### S3. Menu line omits `before-publish/` (Tester (c))
- **Location:** `src/cli/interactive/recover-flow.ts:56`
- **Code evidence:** `settleFile` (`src/distribution/publication-recovery.ts:1265-1273`) writes both `at-recovery/` and `before-publish/` into `recovered-<id>/`, while the menu line reads `Copies of changed files go to ${folder}. Do not commit that folder: it can hold settings.`
- **Failure scenario:** Minor surprise when inspecting `recovered-<id>/` and seeing `before-publish/` alongside `at-recovery/`. The guide (`docs/interactive-cli.md:198-201`) documents both; zero file or old-version loss risk.
- **Suggested fix:** Optional wording tweak (e.g. *"Copies of changed and old files go to..."*) only if menu text is touched later.

### S4. Post-race rewrite in concurrent-writer test (Tester (e))
- **Location:** `tests/distribution/publication-kill-advice.test.mjs:179-200`
- **Code evidence:** Both `'made readable'` (`:182`) and `'a program that keeps changing a file'` (`:197`) inject the fault via one-shot `options` (`whenOpened`) passed only to the first `run()`. That simulation is pragmatic (root-safe `EACCES`, deterministic race), but `:197` passes `advice: write(updated)` which overwrites the post-race file back to `MINE` before the second `recover`—an action not in the guide (*"Stop that program"*).
- **Failure scenario:** If a regression ever broke recovery on files modified by the race (e.g. appended bytes or a newly renamed inode), resetting to `MINE` before the second `recover` would hide it. No user file loss; guide advice itself is verified true in code (`publication-file-plan.ts:62-99`, `publication-recovery.ts:1261-1294`).
- **Suggested fix:** Drop `advice: write(updated)` at `:197` and assert `files`/`saved` match the actual post-race content (`'saved again'` / `MINE + 'more'`).

### S5. Schema-1 damaged-state and backup-refusal cases lack permanent tests (Tester (f))
- **Location:** `docs/interactive-cli.md:240, 252`; `tests/distribution/publication-kill-advice.test.mjs:289-359`
- **Code evidence:** `publication-kill-advice.test.mjs` does not test schema-1 with a damaged journal/marker or with a changed/lost backup (uncommitted or committed). Code inspection confirms all are safe: damaged journal (`publication-recovery.ts:232-249, 424-426`) → `RECOVERY_FAILED` (5); damaged marker (`publication-inventory.ts:392-413`) → `PUBLICATION_FAILED` (5); uncommitted changed/lost backup (`publication-recovery.ts:1407-1413`) → `RECOVERY_FAILED` (5) leaving files intact; committed v1 never reads backups when destination matches `intended` (`:1375-1379`), and fails on changed destination (`:1376`, already tested at `:345`).
- **Failure scenario:** A future refactor of legacy schema-1 recovery could regress those specific refusal paths without a failing test in `publication-kill-advice.test.mjs`. Zero risk to current users following `:240` / `:252`.
- **Suggested fix:** Optionally add compact schema-1 cases to `publication-kill-advice.test.mjs` in Phase 7 or follow-up.

## Statement-by-Statement Verification (Fix Round & Full Phase 6 Diff)

| File:Line | Statement about behaviour | Verdict | Code evidence (`file:line`) |
|---|---|---|---|
| `src/cli/interactive/recover-flow.ts:50-56` | Finishes/undoes interrupted publish; changed files stay; deleted stay missing except when old version must go back; copies go to `recovered-<id>/`; do not commit | **True** (nit S3: omits `before-publish/` mention) | `publication-set-aside.ts:31-37`, `publication-file-plan.ts:59-99`, `publication-recovery.ts:1265-1282` |
| `docs/interactive-cli.md:181-183` | `recover --scope home`/`project`, `publish --apply` recovers first, interrupted recovery restartable | **True** | `src/cli/arguments.ts:227`, `publication.ts:878-925`, `publication-recovery-evidence.ts:21-25,81-106` |
| `docs/interactive-cli.md:187` | Changed file stays; after publish by evcrate 2.0 or older, `recover` is refused | **Unclear / Incomplete** (S1: also refused for 2.1–2.11 `staged` w/o identity) | `publication-file-plan.ts:23-25`, `publication-recovery.ts:526,1381,1409` |
| `docs/interactive-cli.md:188-189` | Deleted file stays missing except when old version must go back; next publish works as usual and can replace changed files | **True** | `publication-file-plan.ts:68,72-74,98`, `publication.ts:878-928` |
| `docs/interactive-cli.md:193-205` | `recovered` folder paths, `at-recovery/`, `before-publish/`, `.1`/`.2`, do not commit, deletable after error-free `recover` | **True** | `publication-set-aside.ts:31-37,57-78`, `publication-file-plan.ts:85-95`, `publication-recovery.ts:1051,1267-1282` |
| `docs/interactive-cli.md:209-211` | Extra `release-*` kept/deletable after success (keep `release-marker.json`); empty folders deletable; empty lock fails `PUBLICATION_FAILED`, cleared after 60 s, else see below | **True** | `publication.ts:340-377`, `publication-leftovers.ts:62-71`, `publication-recovery.ts:1287`, `src/filesystem/locking.ts:14,76-88,140-149` |
| `docs/interactive-cli.md:215-220` | Refused `recover` ends with table error, does not name file; keep working folder except older-evcrate case; check `schema_version`, `workspace_device`, `status` in `publication-journal.json` | **True** | `src/errors/control-plane-error.ts:19-31`, `publication.ts:62-64,87,163-165,734`, `publication-file-plan.ts:23-25,72-74`, `publication-recovery.ts:1357-1363` |
| `docs/interactive-cli.md:224` | Folder/link/special/`>16 MiB`/unreadable → `RECOVERY_FAILED` (5) or `PATH_UNSAFE` (3) for link/special → move away or grant read access | **True** | `src/filesystem/paths.ts:56-57`, `publication-inventory.ts:138`, `publication-file-plan.ts:27-35`, `src/filesystem/hashing.ts:86,161` |
| `docs/interactive-cli.md:225` | Another program keeps changing a file → `RECOVERY_FAILED` (5), `CAS_CONFLICT` (4), or `PATH_UNSAFE` (3) → stop that program | **True** | `publication-recovery.ts:1261-1294`, `publication-file-plan.ts:110-117`, `publication-inventory.ts:141-152`, `src/filesystem/hashing.ts:90-103` |
| `docs/interactive-cli.md:226` | Changed/lost backup → `RECOVERY_FAILED` (5) → copy own, put old back, move changed backup out; with `"status": "committed"` only move changed out | **True** | `publication-file-plan.ts:70-75,91-97` |
| `docs/interactive-cli.md:227` | Working folder deleted → `RECOVERY_FAILED` (5) → copy changes, put old files back, remove added; with `"status": "committed"` change nothing and report | **True** | `publication-recovery-evidence.ts:64-76`, `publication-recovery.ts:1357-1363` |
| `docs/interactive-cli.md:228` | Journal damaged/edited → `RECOVERY_FAILED` (5) or `PATH_UNSAFE` (3) → restore original from computer backup | **True** | `publication-recovery.ts:232-427,520-543,1317-1334` |
| `docs/interactive-cli.md:229` | `release-marker.json` damaged/edited → `PUBLICATION_FAILED` (5) or `RECOVERY_FAILED` (5) → restore original | **True** (minor omission S2: edited scope/root or symlink marker emits `PATH_UNSAFE` 3) | `publication-inventory.ts:392-413`, `publication-recovery.ts:1166,1188-1240,1300-1305` |
| `docs/interactive-cli.md:230` | `progress/` record damaged/edited → `INTERNAL_ERROR` (6) or `RECOVERY_FAILED` (5) → restore original | **True** (minor omission S2: symlink/non-file emits `PATH_UNSAFE` 3) | `publication-recovery.ts:446-476`, `src/errors/control-plane-error.ts:95` |
| `docs/interactive-cli.md:232` | Without old version/original or still refused → change nothing, keep everything, report without private contents | **True** | Safe terminal guidance |
| `docs/interactive-cli.md:238` | `"workspace_device": null` with `"status": "staged"` (2.1–2.11): nothing replaced yet; `PATH_UNSAFE` (3) project, `RECOVERY_FAILED` (5) home on changed file; delete working folder → succeeds, keeps files | **True** | `v2.1.0`..`v2.11.0:publication.ts:645-675`; `publication-recovery.ts:520-528,1357-1360,1381,1409` |
| `docs/interactive-cli.md:240-246` | `"schema_version": 1` (<=2.0, Home): `RECOVERY_FAILED` (5) on changed file, `INTERNAL_ERROR` (6) `>16 MiB`; can put other files back first; damaged journal/marker & changing file as in table; non-`committed` steps 1–3 (`cp` preserves inode) | **True** (minor omission S2: link/special → `PATH_UNSAFE` 3, unreadable → `INTERNAL_ERROR` 6) | `v2.0.1:publication.ts:85,293-334`; `publication-recovery.ts:1369-1429`, `publication-file-plan.ts:14-16` |
| `docs/interactive-cli.md:248-252` | Schema 1: change nothing and report for `committed` (do not delete), deleted/replaced step-3 file, deleted working folder, or changed/lost backup | **True** | `publication-recovery.ts:1361,1375-1381,1407-1413` |
| `docs/interactive-cli.md:254-256` | Known limit: older evcrate replace before record + deleted backup → `recover` succeeds, file stays, old version gone | **True** | `publication-file-plan.ts:91-97`; `tests/distribution/publication-kill-stuck.test.mjs:185-209` |
| `docs/system-architecture.md:547` | `progress/<n>.json` written before file `<n>` replaced | **True** | `publication.ts:650-653` |
| `docs/system-architecture.md:573-578` | Restartable at any step; v2+ with workspace identity checks all files before first change; mid-recovery change or other journal can stop part-way; proof rules; unproved created file moved aside; v1/no-identity refuses | **True** | `publication-recovery.ts:1261-1472`, `publication-file-plan.ts:23-25,81-99` |
| `docs/project-changelog.md:10-13` | Recoverable at any step incl. older evcrate; record-first; changed/deleted kept + `recovered`; 60 s empty lock; unknown `release-*` kept; remaining refusals listed | **True** (nit S1 on line 13: omits 2.1–2.11 `staged` no-identity window) | `publication.ts:340-377,650-653,878-925`, `locking.ts:14,76-88`, `publication-file-plan.ts:23-25,59-99`, `publication-recovery.ts:526,1261-1472` |

## Judgment on Every Context Pack Reported Point

1. **Tester (a) — guide `:187` and changelog `:13` name only evcrate 2.0 or older for refused changed files, omitting 2.1–2.11 without workspace identity:**
   - **Holds — Suggestion (S1).** Confirmed at `src/distribution/publication-file-plan.ts:23-25` and `src/distribution/publication-recovery.ts:526`.
   - **User impact / loss check:** User gets a non-mutating refusal (`RECOVERY_FAILED` 5 home, `PATH_UNSAFE` 3 project), inspects `publication-journal.json` per `:219`, follows `:238`, deletes the empty working folder, and recovers cleanly. **No file or old version can be lost.**
2. **Tester (a2) — claim that current code writes `"workspace_device": null` before recording identity:**
   - **Dismissed (False).** `src/distribution/publication.ts:184` only initializes the in-memory object; `applyTransaction` (`publication.ts:593-620`) creates the workspace, validates `lstatSync`, sets `mutable.workspace_device/inode/parent_*` at `:614-617`, and only then calls `writeJournal` for the first time at `:620` (confirmed identically in `v3.0.0`, `v3.1.0`, and HEAD). A schema-4 journal with `workspace_device: null` cannot come from a killed current publish; if forged/corrupted, `readJournal` (`publication-recovery.ts:288`) immediately rejects it with `PATH_UNSAFE` (3) and `:1358` excludes schema 4 from working-folder-deleted rollback, so `:238`'s label `(evcrate 2.1 to 2.11)` is accurate.
3. **Tester (b) — whether `workspace_device: null` can occur with a status other than `staged`, for home or project, and in which versions:**
   - **Dismissed (Guide `:238` is complete for all real evcrate releases).** Checked every git tag `v1.0.0`–`v3.1.0`:
     - `v1.0.0`–`v2.0.1`: schema 1, home only, omits `workspace_device` key completely (handled by `:240-252`).
     - `v2.1.0`–`v2.3.2` (schema 2) and `v2.4.0`–`v2.11.0` (schema 3), both home and project: write `status: 'staged'` with `workspace_device: null` at `publication.ts:645` (`:651` in `v2.2.0`–`v2.3.2`), then populate all four identity fields before writing `status: 'promoting'` (`:670`/`680`/`674`). No real release ever wrote `promoting` or `committed` with `workspace_device: null`.
     - `v3.0.0`–HEAD (schema 4): never writes `workspace_device: null` in any status.
     - Because `:238` explicitly requires `with "status": "staged"`, a user with a hand-edited non-`staged` journal will not delete a working folder containing backups and will fall back to `:232` (report it). **No file or old version can be lost.**
4. **Tester (c) — menu line omits `before-publish/`:**
   - **Holds — Suggestion (S3, nit).** Confirmed at `src/cli/interactive/recover-flow.ts:56` vs `publication-recovery.ts:1265-1273`.
   - **User impact / loss check:** Menu names the exact `recovered-<id>/` path and warns not to commit it; guide `:198-201` explains both subdirectories. **No file or old version can be lost.**
5. **Tester (d) — first changelog bullet says a publish left by an older evcrate can be recovered too:**
   - **Dismissed (Nit; qualified by bullet 4).** `docs/project-changelog.md:10` describes stuck pre-fix publishes (tested in `publication-kill-stuck.test.mjs`) and `:13` qualifies the remaining refusal and links to `#recover`. **No file or old version can be lost.**
6. **Tester (e) — `'made readable'` and `'a program that keeps changing a file'` tests would pass even if guide advice were wrong:**
   - **Partly holds — Suggestion (S4).** Both tests (`publication-kill-advice.test.mjs:179-200`) pass the fault hook only to the first `run()`, which is an intentional root-safe / deterministic simulation choice, and the guide advice itself is verified true in code. However, `:197`'s `advice: write(updated)` rewrites `MINE` unnecessarily instead of testing `recover` on the post-race file content. **No file or old version can be lost.**
7. **Tester (f) — no permanent test for schema 1 with damaged journal/marker or changed/lost backup (committed or not):**
   - **Holds — Suggestion (S5).** Coverage gap confirmed in `publication-kill-advice.test.mjs:289-359`. All paths were verified safe in code (`publication-recovery.ts:232-249, 424-426, 1375-1379, 1407-1413`; `publication-inventory.ts:392-413`): uncommitted bad backup refuses without loss; committed v1 does not read backups when destination matches `intended` and refuses on changed destination (tested at `:345`). **No file or old version can be lost.**
8. **Tester — guide `:228` journal edited with other values (`PATH_UNSAFE`), judged from code:**
   - **Verified True (non-defect).** `readJournal` (`publication-recovery.ts:253-408`), `assertWorkspaceIdentity` (`:520-543`), and `recoverPublicationUnlocked` (`:1317-1334`) emit `PATH_UNSAFE` (3) without mutating disk state; restoring the original journal resolves it. **No file or old version can be lost.**
9. **Implementer — older evcrate test states built by rewriting a killed current publish (`asEvcrate20`, `withoutIdentity`):**
   - **Verified faithful on all recovery-relevant semantics (non-defect).** Compared against git tags `v2.0.1`, `v2.1.0`, `v2.4.0`, `v2.11.0`:
     - `asEvcrate20` (`publication-kill-advice.test.mjs:275-287`) matches `v2.0.1`: schema 1, home-only, no `progress/`, no v2+ keys, `promoted: false`/`intended: null` mid-promotion with backups, and `committed` journal with `promoting` marker. Benign differences: omits optional `mode` field (discarded by `readJournal` at `publication-recovery.ts:127-137`, ignored by `sameNode`), uses `noop` for `.evcrate/bin`, and puts `.evcrate/bin: []` in `managed_paths` (accepted by `publicationFlatOwnership`).
     - `withoutIdentity` (`:306-314`) matches `v2.1.0`–`v2.11.0`: schema 2/3, `status: 'staged'`, four null `workspace_*` fields, previous marker intact, empty `stage/` in workspace. Benign differences: omits optional `mode` for schema 2 and omits optional empty `progress/` dir (if killed after `mkdirSync(progress)`), neither affecting recovery or folder deletion.

## Merge Risk Summary

Full assessment saved to `plans/reports/merge-risk-261223-publish-recovery-phase-06-2.md`.
- **Overall merge risk:** `low`
- **Alignment:** `good ✅` | **Impact:** `small ✅` | **Verification:** `good ✅` | **Rollback cost:** `low ✅` | **Error detection:** `good ✅`

## Unresolved Questions

None.
