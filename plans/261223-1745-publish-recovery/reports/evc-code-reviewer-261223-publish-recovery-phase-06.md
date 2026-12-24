# Code Review Report: Publish Recovery — Phase 06 (Texts and Docs)

- **Branch:** `feat/publish-recovery`
- **Base SHA:** `029fe6d5f7428d6a633cacf22dc8cab449c02187`
- **Head SHA:** `f2cfd7798b13aa0db94e945a0e0ee7a0d1702306`
- **Plan:** `plans/261223-1745-publish-recovery/plan.md` / `phase-06-texts-and-docs.md`
- **Score:** **7.5 / 10** (Needs doc fixes in `docs/interactive-cli.md:215` and `:226` before accepting phase 6)

## Scope & Reviewed Files

Changed files (`git diff --stat 029fe6d5f7428d6a633cacf22dc8cab449c02187 f2cfd7798b13aa0db94e945a0e0ee7a0d1702306`, 5 files, +74 / -6):
- `src/cli/interactive/recover-flow.ts` (69 lines, +6/-2)
- `tests/cli/interactive-targets.test.mjs` (+7/-1)
- `docs/interactive-cli.md` (297 lines, +47/-2)
- `docs/system-architecture.md` (798 lines, +6/-0)
- `docs/project-changelog.md` (795 lines, +8/-1)

Code & evidence inspected at HEAD:
- `src/distribution/publication.ts`, `publication-recovery.ts`, `publication-file-plan.ts`, `publication-recovery-evidence.ts`, `publication-set-aside.ts`, `publication-inventory.ts`, `publication-leftovers.ts`
- `src/filesystem/locking.ts`, `src/filesystem/paths.ts`, `src/filesystem/hashing.ts`
- `src/errors/control-plane-error.ts`, `src/cli/arguments.ts`, `src/cli/dispatch.ts`, `src/context/invocation-context.ts`, `src/context/path-resolution.ts`, `src/cli/interactive/publish-flow.ts`
- `tests/distribution/publication-kill-person.test.mjs`, `publication-kill-stuck.test.mjs`, `publication-kill-recovery.test.mjs`, `publication-kill-home.test.mjs`
- `plans/reports/tester-261223-publish-recovery-phase-06.md`, `plans/261223-1745-publish-recovery/{plan.md,phase-06-texts-and-docs.md,reference-kill-points.md}`

Verification run on HEAD:
- `npm run test:cli` — exit 0 (346 tests, 345 pass, 0 fail, 1 skipped Windows-only suite)
- `git diff --check 029fe6d5f7428d6a633cacf22dc8cab449c02187 f2cfd7798b13aa0db94e945a0e0ee7a0d1702306` — exit 0
- `wc -l docs/system-architecture.md docs/project-changelog.md docs/interactive-cli.md src/cli/interactive/recover-flow.ts` — 798 / 795 / 297 / 69
- Note: build-output and dependency directories were not searched/inspected via shell due to local tool-hook restriction.

## Show-Me Visual

```mermaid
flowchart LR
  subgraph Changed["Phase 6 Diff (+74/-6)"]
    RF["src/cli/interactive/recover-flow.ts\n4 pre-confirm lines (home/project path)"]
    TT["tests/cli/interactive-targets.test.mjs\nassertInOrder for home & project text"]
    GUIDE["docs/interactive-cli.md\nRecover, recovered/, leftovers, refusals, limit"]
    ARCH["docs/system-architecture.md\n§4 record-first, restart, proof, recovered"]
    CHLOG["docs/project-changelog.md\n2026-12-24 fix(publish) entry"]
  end

  RF -->|"verified true"| SA["publication-set-aside.ts:31-37\npublication-file-plan.ts:59-99"]
  ARCH -->|"verified true (minor v2+ scope nuance)"| PR["publication.ts:650-653\npublication-recovery.ts:1364"]
  GUIDE -->|"W1: missing codes"| ERR["publication-inventory.ts:47,144 (PUBLICATION_FAILED, CAS_CONFLICT)\npublication-recovery.ts:458 (INTERNAL_ERROR)"]
  GUIDE -->|"W2: v1 committed/delete/inode/v2.0"| LEG["publication-file-plan.ts:23-25\npublication-recovery.ts:1369-1429"]
```

## Overall Assessment

Code and test changes (`recover-flow.ts`, `interactive-targets.test.mjs`) are clean, minimal, adhere to YAGNI/KISS/DRY, keep all frozen commands/flags/output/exit codes untouched, and pass all CLI tests. No advice in the menu or docs risks deleting a person's own files or old versions (every remediation row copies user edits elsewhere or moves obstructing entries away). Two documentation defects in `docs/interactive-cli.md` need correction: the refused-recovery error code list (`:215`) omits three codes actually emitted for causes in the table, and the legacy-publish row (`:226`) misstates affected versions and gives advice that breaks recoverability for committed or delete-phase legacy publishes.

## Critical Issues

None.

## Warnings

### W1. Refusal error codes omit `PUBLICATION_FAILED`, `CAS_CONFLICT`, and `INTERNAL_ERROR`
- **Location:** `docs/interactive-cli.md:215` (and table `:219-226`)
- **Code evidence:**
  - Damaged/edited `release-marker.json` (Row 5): `readOptionalPublicationMarker` (`src/distribution/publication-inventory.ts:47, 392-413`) throws `PUBLICATION_FAILED` (exit 5), not `RECOVERY_FAILED` or `PATH_UNSAFE`.
  - Damaged JSON or oversized `progress/<n>.json` (Row 5): `readProgress` (`src/distribution/publication-recovery.ts:458-460`) calls `parseJsonDocument(readBoundedFile(path, MAX_PUBLICATION_STATE_BYTES), ...)` outside any `try/catch`, so `SyntaxError`/`RangeError` escapes to `serializeControlPlaneError` (`src/errors/control-plane-error.ts:95`) as `INTERNAL_ERROR` (exit 6).
  - Another program keeps changing a file (Row 2): `publicationNode` (`src/distribution/publication-inventory.ts:141-152`) throws `CAS_CONFLICT` (exit 4) when stat/size/inode changes mid-read, and `readable()` (`src/distribution/publication-file-plan.ts:27-32`) rethrows every `ControlPlaneError` unchanged. (Mid-read drift in `readBoundedFile`, `src/filesystem/hashing.ts:90-103`, throws `PATH_UNSAFE`, exit 3.)
  - Oversized file (`> 16 MiB`) under a v1 journal (Row 1 + Row 6): `recoverPublicationUnlocked` (`src/distribution/publication-recovery.ts:1371`) calls `snapshot()` directly without `readable()`, so `RangeError('File is oversized')` escapes as `INTERNAL_ERROR` (exit 6).
- **Failure scenario:** A user whose `release-marker.json` was truncated gets `PUBLICATION_FAILED` (exit 5) — matching the empty-lock line (`:211`), not `:215` — so they wait 60 s and retry instead of restoring the marker. A user with a truncated `progress/0.json` gets `INTERNAL_ERROR` (exit 6), or with an active writer gets `CAS_CONFLICT` (exit 4), and cannot match the error to the refusal table.
- **Recommended fix:** Update `docs/interactive-cli.md:215` (or add a Code column per row) to document `PUBLICATION_FAILED` (exit 5) for damaged `release-marker.json`, `CAS_CONFLICT` (exit 4) for concurrent edits, and `INTERNAL_ERROR` (exit 6) for damaged `progress/` JSON (unless a separate code change maps those to `RECOVERY_FAILED`).

### W2. Legacy-publish refusal row misstates versions and fails on committed, deleted, and atomic-save cases
- **Location:** `docs/interactive-cli.md:226`
- **Code evidence:**
  - `src/distribution/publication-file-plan.ts:23-25`: strict legacy branch applies whenever `schema_version < 2 || workspace_device === null || operation.kind !== 'file'`. Git history (`git show v2.0.0:src/distribution/publication.ts`) confirms `evcrate 2.0.0` also wrote `schema_version: 1` (`v2.1.0` introduced v2 + `workspace_device`).
  - `src/distribution/publication-recovery.ts:1375-1379`: if `journal.status === 'committed'`, legacy recovery requires `matchesIntended` (`same(current, intended)` — exact `dev`, `ino`, `size`, `hash`).
  - `src/distribution/publication-recovery.ts:1412`: for a `delete` operation already moved to `backups/`, `intended` is `null`; if the user recreated the file, `current.present && !matchesIntended` fails unless the file is deleted.
  - `src/distribution/publication-recovery.ts:1381, 1409`: untouched files require `same(current, before)` including exact `dev` and `ino`.
- **Failure scenario:** (1) On a `committed` v1/v2.0.0 publish, following *"If the publish had replaced or added the file, delete it"* destroys the original inode so `same(current, intended)` can never pass again, leaving recovery permanently refused (user's own copy is safe because they copied it elsewhere first). (2) On an uncommitted `delete` op whose file the user recreated, writing old content back still fails `:1412` (the file had to be deleted so `backups/<index>` could be renamed back). (3) On an untouched file edited by an atomic-save editor (temp-file + rename), rewriting old content into the file still fails `same(current, before)` because the inode changed.
- **Recommended fix:** Change cause to "evcrate 2.0 or older (or a journal without workspace identity)"; scope the delete-then-recover steps to uncommitted publishes (and include files the publish deleted); state that if `status` in `publication-journal.json` is `"committed"` or recovery still refuses (e.g. an editor replaced the file's inode), keep everything and report it.

## Suggestions

### S1. Minor completeness edge cases in Refusal Rows 1, 3, and 4
- **Location:** `docs/interactive-cli.md:221, 223, 224`
- **Failure scenario:** (1) Row 1 (`:221`) omits special files (FIFOs/sockets, `src/filesystem/paths.ts:57`, tested in `publication-kill-person.test.mjs:365`) and unreadable files (`chmod 000`, `publication-file-plan.ts:27-32`); a user hitting those gets `PATH_UNSAFE`/`RECOVERY_FAILED` without a matching row. (2) Row 3 (`:223`) gives no fallback when no external copy of the old version exists (e.g., an untracked HOME config not in Git); also, on a `committed` publish with an edited file + changed backup (`publication-file-plan.ts:70-71`), moving the changed backup out of `backups/` suffices without overwriting destination with the old version. (3) Row 4 (`:224`) does not clear a home publish killed in the narrow window after writing `status: "committed"` (`retain_transaction: true`) and before writing the `complete` marker (`publication.ts:666-670`, refused at `publication-recovery.ts:1362`), or a v1 journal with deleted workspace (`undoneBeforeFirstFile` returns `false`).
- **Fix:** Add brief "special/unreadable file" mention to Row 1 and a "Without the old version, keep everything and report it" fallback to Rows 3/4.

### S2. Doc line budgets almost full
- **Location:** `docs/system-architecture.md` (798/800), `docs/project-changelog.md` (795/800)
- **Failure scenario:** Both pass the 800-line cap today, but only 2 and 5 lines remain; the next phase or PR adding lines to either file will breach `docs.maxLoc`.
- **Fix:** No immediate change required for phase 6; archive older entries from `docs/project-changelog.md` to `docs/project-changelog-archive.md` and trim older wording in `docs/system-architecture.md` on the next edit.

### S3. Pre-change refusal scope nuance in architecture doc
- **Location:** `docs/system-architecture.md:573`
- **Failure scenario:** Sentence says *"For journals v2 and later it finds what it refuses before its first change."* In `src/distribution/publication-recovery.ts:1364-1366` and `src/distribution/publication-file-plan.ts:23-25`, the pre-pass skips journals with `workspace_device === null` and non-file ops (`.evcrate/bin`), and only catches static `planFile` refusals (concurrent mid-recovery edits/I/O errors can still occur during `settleFile`).
- **Fix:** Qualify as "v2+ file journals with workspace identity" to match `:577`.

### S4. Lasting automated tests for refusal-table recovery advice
- **Location:** `docs/interactive-cli.md:221-226`
- **Failure scenario:** Only Row 4 (`tests/distribution/publication-kill-recovery.test.mjs:232-254`) has a lasting automated test for the documented recovery steps; future recovery refactors could silently invalidate advice in Rows 1, 3, 5, or 6.
- **Fix:** Add compact regression tests for Rows 1 and 3 (and corrected Row 6) in Phase 7 or follow-up.

## Statement-by-Statement Verification Table

| File:Line | Statement about behaviour | Verdict | Code evidence (`file:line`) |
|---|---|---|---|
| `src/cli/interactive/recover-flow.ts:50-51,56` | Copies go to `~/.evcrate/publication/recovered-<id>/` (home) or `.evcrate-recovered-<id>/` (project); do not commit (can hold settings) | **True** | `src/distribution/publication-set-aside.ts:31-37`, `src/distribution/publication.ts:87` |
| `src/cli/interactive/recover-flow.ts:53` | Recovery finishes or undoes an interrupted publish | **True** | `src/distribution/publication-recovery.ts:1314-1472` |
| `src/cli/interactive/recover-flow.ts:54` | Changed files stay; deleted files stay missing | **True** | `src/distribution/publication-file-plan.ts:23-25,59-99`, `publication-recovery.ts:1265-1274` (v1 refuses, still leaves files untouched) |
| `src/cli/interactive/recover-flow.ts:55` | Deleted file comes back only if evcrate still has to put its old version back | **True** | `src/distribution/publication-file-plan.ts:68,72-74,98` (`hasBackup && !current.present` → `restore`) |
| `docs/interactive-cli.md:181` | Finishes/undoes interrupted publish; menu asks `Recover now?` after stopping agents | **True** | `src/cli/interactive/recover-flow.ts:47-63` |
| `docs/interactive-cli.md:183` | `evcrate recover --scope home` or `--scope project` (in project); `publish --apply` recovers first; interrupted recovery can be run again | **True** | `src/cli/arguments.ts:227`, `src/context/path-resolution.ts:131-136`, `src/distribution/publication.ts:878-880,914-925`, `publication-recovery-evidence.ts:21-25,81-106`, `publication-set-aside.ts:57-64` |
| `docs/interactive-cli.md:187-189` | Changed file stays; deleted file stays missing except when old version must go back; next publish works as usual and can replace changed files | **True** | `src/distribution/publication-file-plan.ts:59-99`, `src/distribution/publication.ts:878-928` |
| `docs/interactive-cli.md:193-196` | `recovered` folder created only when needed; home/project paths | **True** | `src/distribution/publication-set-aside.ts:31-37,57-64,156,189` |
| `docs/interactive-cli.md:200-201` | `at-recovery/` holds changed files + unproved evcrate-content files moved there; `before-publish/` holds old versions not put back | **True** | `src/distribution/publication-file-plan.ts:85-89`, `publication-recovery.ts:1267-1282` |
| `docs/interactive-cli.md:203` | Multiple versions end in `.1`, `.2`, ... | **True** | `src/distribution/publication-set-aside.ts:74-78` (up to `.99`) |
| `docs/interactive-cli.md:205` | Do not commit `recovered` (settings/secrets); safe to delete after error-free `recover` | **True** | `publication-file-plan.ts:94`, `publication-recovery.ts:1051` (only read while journal exists) |
| `docs/interactive-cli.md:209` | Extra/unknown `release-*` kept; safe to delete older ones after error-free `recover`; keep `release-marker.json` | **True** | `src/distribution/publication.ts:340-377`, `src/distribution/publication-leftovers.ts:62-71` |
| `docs/interactive-cli.md:210` | Empty folders left by undone publish; safe to delete | **True** | `src/distribution/publication-recovery.ts:1287`, `src/distribution/publication.ts:218` |
| `docs/interactive-cli.md:211` | Empty lock fails with `PUBLICATION_FAILED`; cleared after 60 s on retry | **True** | `src/filesystem/locking.ts:14,76-88,140-149` |
| `docs/interactive-cli.md:215` | Refused `recover` ends with `RECOVERY_FAILED` (exit 5) or `PATH_UNSAFE` (exit 3); error does not name the file; keep working folder until success | **False** (error codes) / **True** (no filename, keep folder) | `publication-inventory.ts:47,144,392-413` (`PUBLICATION_FAILED` exit 5, `CAS_CONFLICT` exit 4); `publication-recovery.ts:458-460,1371` (`INTERNAL_ERROR` exit 6); `control-plane-error.ts:19-31`; `publication.ts:62-64` |
| `docs/interactive-cli.md:217` | `publication-journal.json` lists `destination` and `backup`; locations in home and `~/.local/state/evcrate/project-publication/` | **True** | `src/distribution/publication.ts:87,163-165,734`, `src/context/path-resolution.ts:127` |
| `docs/interactive-cli.md:221` | Folder/link/`> 16 MiB` at target path refused → move it away | **True** | `src/filesystem/paths.ts:56-57`, `publication-file-plan.ts:34-35`, `src/filesystem/hashing.ts:86,161` (S1: special/unreadable files also refused) |
| `docs/interactive-cli.md:222` | Another program keeps changing a file → stop that program | **True** | `publication-recovery.ts:1261-1294`, `publication-file-plan.ts:110-117` (W1: may emit `CAS_CONFLICT` exit 4) |
| `docs/interactive-cli.md:223` | Changed/lost backup → copy own version, put old version back, move changed backup out | **True** | `src/distribution/publication-file-plan.ts:70,73,91-97` (S1: fallback if no old copy; committed edge) |
| `docs/interactive-cli.md:224` | Working folder deleted → copy own changes, put old files back, remove added files | **True** | `src/distribution/publication-recovery-evidence.ts:65-75`, `publication-recovery.ts:1358-1363` (S1: committed-retain & v1 edges) |
| `docs/interactive-cli.md:225` | Damaged/edited journal, marker, or `progress/` record → restore from computer backup or report without private contents | **True** | `publication-recovery.ts:241-486,1199-1273`, `publication-inventory.ts:392-413` (W1: error codes) |
| `docs/interactive-cli.md:226` | Interrupted `evcrate 1.x` + changed file → copy version, delete if replaced/added, else write old content into same file | **False / Unclear** | `publication-file-plan.ts:23-25` (also `2.0.0`/no workspace id), `publication-recovery.ts:1375-1379` (committed breaks if deleted), `:1412` (delete op), `:1381,1409` (inode check) |
| `docs/interactive-cli.md:228` | Known limit: older evcrate killed after replace before record + deleted backup → `recover` succeeds, file stays, old version gone | **True** | `src/distribution/publication-file-plan.ts:91-97`; tested at `tests/distribution/publication-kill-stuck.test.mjs:185-209` |
| `docs/system-architecture.md:547` | `progress/<n>.json` written before file `<n>` replaced | **True** | `src/distribution/publication.ts:650-653` |
| `docs/system-architecture.md:573` | Recovery restartable at any step; v2+ finds refusals before first change | **True** (minor scope nuance S3) | `publication-recovery.ts:1314-1472,1364-1366`, `publication-file-plan.ts:23-25` |
| `docs/system-architecture.md:574-575` | Proof = record + identity; without record = published content + absent `stage/<n>`; unproved created file moved aside, not removed | **True** | `src/distribution/publication-file-plan.ts:81-90`, `publication-recovery.ts:1282` |
| `docs/system-architecture.md:576-577` | Other files stay with copy in `recovered`; v1 or no workspace identity refuses | **True** | `src/distribution/publication-file-plan.ts:23-25,98`, `publication-recovery.ts:1265-1273,1369-1429` |
| `docs/project-changelog.md:10-13` | `recover`/`publish --apply` recovers kills at any step (incl. older evcrate), record-first, changed/deleted files kept + `recovered` folder, 60 s empty lock, unknown `release-*` kept, remaining refusals linked | **True** | `publication.ts:340-377,650-653,878-925`, `locking.ts:14,76-88`, `publication-file-plan.ts:59-99`, `publication-recovery.ts:1261-1472` |

## Judgment on Context Pack Reported Points

1. **Tester — `docs/interactive-cli.md:215` omits `PUBLICATION_FAILED` for damaged `release-marker.json` (+ other causes with other codes):** **Confirmed (Warning W1).** Verified in `src/distribution/publication-inventory.ts:47,392-413`. Additional causes emitting other codes: damaged/oversized `progress/<n>.json` → `INTERNAL_ERROR` (exit 6, `publication-recovery.ts:458-460`); concurrent file writer → `CAS_CONFLICT` (exit 4, `publication-inventory.ts:144`, rethrown by `publication-file-plan.ts:27-32`); oversized file under v1 journal → `INTERNAL_ERROR` (exit 6, `publication-recovery.ts:1371`).
2. **Implementer — Refusal-table advice verified by non-committed script (only Row 4 has lasting test); safety & completeness per row:** **Mixed — Row 6 is Warning W2; missing lasting tests is Suggestion S4.** Rows 1–5 are safe against user-file loss (Rows 1, 3, 4 have minor completeness edges noted in S1; Row 5 is complete). Row 6 is safe for the user's own edit (copied elsewhere first) but breaks `committed` v1 recovery, mishandles recreated `delete` ops, fails on atomic-save inode changes, and misstates versions (`1.x` vs `<=2.0.0`/no workspace id).
3. **Implementer — Three statements rest on code alone (`recovered` folder deletable, older `release-*` deletable, empty folders stay):** **All three True — Dismissed as non-blocking.** Verified directly in `src/` (`publication-file-plan.ts:94`, `publication-recovery.ts:1051,1287`, `publication.ts:340-377`, `publication-leftovers.ts:62-71`). All three are explicitly required by `phase-06-texts-and-docs.md` and owner decisions 3–4; none introduces risk or violates the spirit of not promising untested recovery behavior.
4. **Tester — Known limit (`docs/interactive-cli.md:228`) confirmed in code path only:** **Dismissed (tester misread the suite).** `tests/distribution/publication-kill-stuck.test.mjs:53-70` (`stuckUpgrade('update', 'project')`) + `:185-209` (sample `'update, no backup'` at `:189`) directly reproduces the exact limit (older evcrate kill after replace before progress record, backup deleted via `rmSync(backup)`, `recover` succeeds, file stays, no `before-publish/` entry) and passed in the tester's own run (`stuck` 109/0/0).
5. **Implementer — Architecture doc 798/800 and changelog 795/800 lines:** **Confirmed — Suggestion S2.** Strictly compliant today (`wc -l` verified 798 and 795); next edit to either file will need trimming/archiving.

## Merge Risk Summary

Full assessment saved to `plans/reports/merge-risk-261223-publish-recovery-phase-06.md`.
- **Overall merge risk:** `low`
- **Alignment:** `decent 👀` | **Impact:** `small ✅` | **Verification:** `decent 👀` | **Rollback cost:** `low ✅` | **Error detection:** `good ✅`

## Unresolved Questions

1. Should the error-code mismatch in W1 (`PUBLICATION_FAILED` for damaged `release-marker.json`, `INTERNAL_ERROR` for damaged `progress/<n>.json`, `CAS_CONFLICT` for concurrent file edits) be resolved strictly as a doc update in `docs/interactive-cli.md:215`, or should any of those (notably uncaught `SyntaxError` in `readProgress` at `src/distribution/publication-recovery.ts:458-460`) be normalized to `RECOVERY_FAILED` in code?
