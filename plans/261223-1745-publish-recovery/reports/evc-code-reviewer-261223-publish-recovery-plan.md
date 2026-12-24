# Plan Review: Recover from a Publish Killed at Any Moment

- **Status:** Complete (plan-only, read-only; no build, test, or code edits)
- **Target:** `plans/261223-1745-publish-recovery/` (base `1aacaea3`, head `1247c24a`, branch `feat/publish-recovery-plan`)
- **Verdict:** **NOT ready for owner approval — 6.5/10.** Root-cause diagnosis, atomic lock design, and record-before-replace order are sound, but 3 critical blockers (broken existing tests outside scope, crash-unsafe set-aside copy/retry/backup semantics, restart path gap on half-removed workspaces) and 4 warnings must be revised before approval.

## Critical Findings

### C1. Phase 5 breaks three existing tests outside its allowed changes
- **Plan:** `plan.md:41,49`; `phase-05-person-changed-files.md:27-35,61-62`; `phase-03-stuck-installs-and-restart.md:62`
- **Code:** `tests/distribution/publication-apply.test.mjs:346-402`; `tests/distribution/publication-recovery.test.mjs:472-511,940-982,1036-1065`; `src/distribution/publication.ts:877-885`
- **Failure scenarios:**
  1. `publication-apply.test.mjs:346` uses the same `afterOperation` collision + `CAS_CONFLICT` hook (`:363-368`) as `:292`, expecting `ROLLBACK_FAILED` (`:372`) and reading `publication-journal.json` (`:382`). Under Phase 5, project `publishApply`'s catch (`publication.ts:880`) succeeds and deletes the journal, causing `CAS_CONFLICT` instead of `ROLLBACK_FAILED` and `ENOENT` at `:382`. Plan allows changing only `:292` and `:464`.
  2. `publication-recovery.test.mjs:1036` (mutation #9, `:1046`) edits `item.destination` on `recordedJournal` (`:940-982`), which is `schema_version: 2` **with** non-null `workspace_device`/`inode`/parent identity (`:973-975`). `phase-05:33` mistakenly claims `:1036` lacks a recorded workspace. Under `plan.md:41` (v2–v4), mutation #9 succeeds instead of throwing; `publication-recovery.test.mjs` is not in Phase 5 `allowed_files`.
  3. `publication-recovery.test.mjs:472` builds a `schema_version: 1` journal (`:31-75`) **with** non-null workspace identity (`:479-485`) and no `stage/`. Phase 3 keeps `:472` failing via the `stage/` gate (`phase-03:62` forbids editing `:472`), but Phase 5 gates only on "recorded workspace" and succeeds on `:472`, breaking it.
- **Impact:** `npm run test:publication` fails in Phase 5; implementer blocked by constraints. **Confidence:** High.
- **Correction:** Add `publication-apply.test.mjs:346` to owner decision 1 / Phase 5 (same killed-child fixture as `:292`). Gate Phase 5's person-changed rule on `schema_version >= 3` (matches v2.10+ per `phase-03:18`, keeping v1 `:472` and v2 `:1036` refusing) and narrow `plan.md:41` to v3–v4 — or obtain owner approval to update `:1036` and gate on `schema_version >= 2`.

### C2. `publication-set-aside.ts` copy, move, retry, and missing-backup rules have crash/corruption gaps
- **Plan:** `phase-03-stuck-installs-and-restart.md:37`; `phase-05-person-changed-files.md:20,27-35,62-63`
- **Code:** `src/distribution/publication-recovery.ts:1286-1342`; `src/filesystem/atomic.ts:62-97`
- **Failure scenarios:**
  1. **Kill mid-copy:** Phase 5 step 1 (`Copy it to at-recovery/<path>`) omits atomic write. A SIGKILL mid-`copyFileSync` leaves a truncated file; on rerun, "same content is skipped, other content gets a numbered name" preserves the corrupt truncated file at `<path>` and writes `<path>.1`.
  2. **Move with equal target:** On moves (Phase 3 unrecorded create; Phase 5 step 2 `backups/i -> before-publish/<path>`), skipping when target already has matching bytes without unlinking `src` leaves the unrecorded create in place (blocking next publish) or leaves `backups/i` behind.
  3. **Numbered-copy idempotency:** If Run 1 saves `P1` at `<path>`, person edits to `P2`, Run 2 saves `P2` at `<path>.1` and is killed, Run 3 must check `<path>` and existing `<path>.1..K` (bounded) for equal content before creating `<path>.2`; otherwise reruns duplicate files unboundedly.
  4. **Missing backup ambiguity:** Under Phase 2's new order, an `update` killed between `writeProgress` and `backupDestination` legitimately has `promoted: true`, `stage/i` present, and no `backups/i`; if the person then edits `destination`, no backup exists to put in `before-publish/` (contradicting `phase-05:20,63` blanket claims). Conversely, if `backups/i` was deleted after replacement (`stage/i` absent, `before-publish/<path>` absent), "if a backup exists, move it" silently succeeds despite losing the only copy of `before`.
- **Impact:** Corrupt set-aside copy on killed recovery, broken idempotency, or silent backup loss. **Confidence:** High.
- **Correction:** Require atomic copy (`O_CREAT|O_EXCL|O_WRONLY|O_NOFOLLOW` temp + `fsync` + preserve mode + `linkSync` + `unlinkSync`, symlink/dir checks on all components); unlink `src` on move only after confirming regular equal-SHA-256 target; bounded duplicate scan across `<path>` and `<path>.1..K`; for `promoting` updates with `before.present`, require `backups/i` or `before-publish/<path>` matching `before` whenever `stage/i` is absent, and clarify `before-publish/` exists only when a backup existed.

### C3. Phase 3 restart misses `assertPromotionEvidence` and leaves journal-less `promoting` marker underspecified
- **Plan:** `phase-03-stuck-installs-and-restart.md:39,44,74`
- **Code:** `src/distribution/publication-recovery.ts:545-558,1168-1171,1273-1276`; `src/distribution/publication.ts:442-463,922-932`
- **Failure scenarios:**
  1. When recovery is killed mid-`removePath(workspaceRoot)` (step 13) after `rmSync` deletes `progress/` but before removing `workspaceRoot`, `transactionPresent` is still true. On rerun, `assertPromotionEvidence` (`:545-558`) runs at `:1275` before the op loop and throws `RECOVERY_FAILED` for v2/v3 journals with inline `promoted: true`.
  2. For journal-less v2/v3 `promoting` markers (`phase-03:44`), the plan omits `recoverPublicationUnlocked`'s return value (`rolled-back` vs `none`) and v2 HOME dual-record handling: `recoveryPayload` (`publication.ts:448-449`) throws `RECOVERY_FAILED` if `(selectedTargets.length === 0) !== (harnessBindings.length === 0)`, and flipping a sibling `complete` record would corrupt ownership.
- **Impact:** Half-removed workspace restart fails on v2/v3; journal-less v2 HOME marker can fail or revert complete ownership. **Confidence:** High.
- **Correction:** In restart mode (`marker.status === 'recovered'` matching journal), run `assertWorkspaceIdentity` if `transactionPresent`, skip `assertPromotionEvidence` and the op loop, and run `cleanup`. For journal-less v2/v3 `promoting` markers, flip only `promoting` record(s) to `recovered` (preserving any `complete` sibling) and return `rolled-back` with that record's targets/bindings.

## Warnings

### W1. Project `publishApply` runs unlocked `earlyPlans` + `preflightTransaction` before recovery
- **Plan:** `plan.md:14`; `phase-02-publish-order-and-kill-tests.md:54`
- **Code:** `src/distribution/publication.ts:849-864` (vs HOME `:892-907`)
- **Failure scenario:** Project v1 owns `old.md`; upgrade v2 deletes `old.md`, writes `promoting` marker (`managed_paths` without `old.md`), and is killed before deleting `old.md`. A subsequent `publish --apply --scope project` (e.g., a build still containing `old.md`) reads the uncommitted `earlyMarker` unlocked, sees `old.md` as an unmanaged `conflict`, and fails in `preflightTransaction` (`:861`) before `withPublishLock` and recovery ever run.
- **Impact:** Direct re-publish fails to recover a killed project publish. **Confidence:** High.
- **Correction:** Skip conflict rejection in unlocked preflight when a journal or `promoting` marker exists (or defer planning/conflict preflight until after locked `recoverAndMigrateProjectStateUnlocked`, preserving `publication-apply.test.mjs:270` unusable-destination refusal).

### W2. Phase 2 → Phase 5 conflict-test contradiction and missing `allowed_files`
- **Plan:** `phase-02-publish-order-and-kill-tests.md:74`; `phase-05-person-changed-files.md:61`
- **Code:** `src/distribution/publication-recovery.ts:1324,1337`
- **Failure scenario:** Phase 2 Risk Assessment asks for a test modifying a file between `writeProgress` and `promoteOperation` ("Recovery handles it"). In Phase 2 (before Phase 5), recovery throws `RECOVERY_FAILED`; in Phase 5 it exits 0. Asserting either breaks across phases, and `publication-kill-publish.test.mjs` is not in Phase 5 `allowed_files`.
- **Impact:** Cross-phase test failure. **Confidence:** High.
- **Correction:** Assert `CAS_CONFLICT` + user-file preservation in Phase 2 and either place the recovery-succeeds check in Phase 5's `publication-kill-person.test.mjs` or add `publication-kill-publish.test.mjs` to Phase 5 `allowed_files`.

### W3. Unlisted kill points and unmeasured harness/action gaps
- **Plan:** `reference-kill-points.md:10-27,65-79`; `plan.md:57-59`; `phase-03:30-35`; `phase-05:30,34`
- **Code:** `src/distribution/publication.ts:648-673`; `src/distribution/pi-settings.ts:13,106`; `src/distribution/publication-recovery.ts:392,1283,1295,1344`
- **Failure scenarios:**
  1. **`merge-update` / `merge-create` (`pi`):** Only `pi` emits these actions (`pi-settings.ts:106`); Phase 2 samples only `vscode`/`omp`, and `phase-03:32-34` names only "Update"/"Create". Switching on `action === 'update'|'create'` leaves stuck `pi` publishes unrecoverable.
  2. **Commit-tail kills (`publication.ts:661-673`):** If `retain === false` and `cleanupReleases` kept prior `R1` (`:666`), a kill before `:673` causes `recoverPublicationUnlocked` (`:1344`) to overwrite `retained_release_id` back to `null`, orphaning `R1`. If `retain === true` and `cleanupReleases` evicted `current` (e.g., clock jump >7d), a kill before `:673` leaves `journal.retain_transaction: true` with missing workspace, failing at `publication-recovery.ts:1283`. Neither kill point is in `reference-kill-points.md`.
  3. **Retained HOME backup mutated:** In Table D row 5 (`committed` + person edit), moving `backups/i` (`phase-05:30`) removes it from retained `release-<id>/backups/` when `retain_transaction === true`.
  4. **Deleted untouched file:** `phase-05:34` still refuses "no backup and no file" (e.g., person deleted a `noop` file or unreached `update` after kill, or deleted a file after commit), leaving recovery permanently blocked; absent from Table D.
- **Impact:** Stuck `pi` recovery; commit-tail HOME failure/orphaning; mutated retained release; unrecoverable deleted-`noop` state. **Confidence:** High (1–3), Medium-High (4).
- **Correction:** Branch Phase 3 evidence on `before.present` (covering `merge-update`/`merge-create`) and add a `pi` kill sample; add `publication.ts:661-673` to `reference-kill-points.md` and preserve `complete` marker `retained_release_id` / allow evicted workspace when marker already matches `release_id`; copy (not move) backup when `retain_transaction === true`; confirm product disposition for deleted `noop`/post-commit files.

### W4. Phase 4 orphan cleanup misses `{stage}`-only kill point and legacy-cleanup ordering
- **Plan:** `phase-04-leftover-folders.md:27`
- **Code:** `src/distribution/publication.ts:547-567`; `src/distribution/publication-recovery.ts:931-1019`
- **Failure scenario:** A kill between `mkdirSync(stage)` (`:547`) and `mkdirSync(progress)` (`:565`) leaves only empty `stage/` (no `progress/`). Requiring both skips step 5. Running leftover cleanup before `retryLegacyCleanup` or without excluding `retainedMarkerIds(marker)` and `.legacy-cleanup.json` risks colliding with legacy cleanup.
- **Impact:** Step-5 orphans stay behind; potential interference with legacy cleanup. **Confidence:** High.
- **Correction:** Clean any real non-symlink orphan (excluding `retainedMarkerIds(marker)`) whose entries are any subset of `{stage, progress}` (each a real empty dir) via `rmdirSync`, only after recovery and legacy migration finish with no journal and no `.legacy-cleanup.json`.

## Suggestions

- **S1 (`phase-01:27-35`, `src/filesystem/locking.ts:86-120`):** Use `dirname(path)`/`basename(path)` for temp lock path; always unlink temp in `finally` (including `EEXIST` and fallback); use `lstatSync` + `isFile() && !isSymbolicLink() && size === 0 && Number.isFinite(mtimeMs)` for empty-lock staleness; add `node --test tests/distribution/vscode-settings.test.mjs` to Phase 1 verification (not in any `package.json` `test:*` script). Note 200-line cap on `locking.ts` (currently 160) is tight.
- **S2 (`phase-02:32,53`, `package.json:32`):** `test:publication` already takes ~497 s and globs `tests/distribution/publication-*.test.mjs` serially. Five new kill files building all 7 `PERSISTED_TARGETS` twice each = 10 full builds; build only targets each file tests.
- **S3 (`phase-05:27,34,71`, `publication-recovery.ts:1323,1331`):** Re-check `snapshot(destination)` before `removePath(destination)` as well as before `renameSync`; prefer `linkSync(backup, destination)` + `unlinkSync(backup)` (fallback `renameSync`) to prevent overwriting a concurrently created file; guard Phase 5 file-copy with `operation.kind === 'file'` so v2/v3 `advisor-controller` directory ops stay refused.
- **S4 (`phase-07:34`, `phase-06:18,50`, `src/cli/interactive/publish-flow.ts:46-49,77`):** Menu `Targets > Publish` runs `publish --dry-run` first, which returns `RECOVERY_FAILED` and routes to `Recover now?` rather than direct `publish --apply`; clarify Phase 7 Step 4 to test both menu recovery-on-publish and CLI `publish --apply`. `docs/project-changelog.md` has 12 lines to 800 (`docs/project-changelog-archive.md` is not in Phase 6 `allowed_files`); keep the entry ≤12 lines or trim older prose.

## "Judge at Least" Assessment

1. **Stated cause & kill-point completeness:** Stated primary cause (`publication.ts:562-575` promoting before `writeProgress` -> `publication-recovery.ts:1301-1308` refusal) is **verified accurate** against source and both tester reports (`tester-261223-interactive-cli-phase-08-2.md:36-46`, `-3.md:52-55`). Most kill points are in `reference-kill-points.md`, but commit-tail HOME `cleanupReleases` / marker-rewrite (`publication.ts:661-673`) and deleted-`noop`/post-commit deletions are missing (see **W3**), and project unlocked `earlyPlans` preflight (`publication.ts:849-861`) is an unaddressed failure path (**W1**).
2. **Recovery killed or run twice — data/backup safety:** Existing restore path (`publication-recovery.ts:1308-1339`) and Phase 3 unrecorded-update/create moves are safe on kill/retry, **except** C2 (non-atomic copy to `at-recovery/`, move-skip leaving `src`, unbounded numbered-copy retries, and missing-backup ambiguity after Phase 2's reorder) and C3 (`assertPromotionEvidence` failing on half-removed v2/v3 workspaces).
3. **Lock safety (concurrent evcrate & shared `withLock` users):** **Safe.** `linkSync` is atomic and rejects existing paths (`EEXIST`, including symlinks). Stale empty-lock quarantine (>60 s, 0-byte regular file, dev/ino/size re-check after rename) preserves mutual exclusion even against a paused fallback/older evcrate because `locking.ts:112` verifies its own token at `path` after writing. Verified via grep across all `withLock` callers (`publication.ts`, `promotion.ts`, `bot-operations.ts`, `vscode-settings.ts`, `scopes/mutations.ts`, `scopes/changes.ts`): none scan lock dirs for `.tmp` files; stray `.tmp` on kill is harmless.
4. **Frozen formats & older/newer version interoperability:** **Unchanged and interoperable.** Journals (v4), markers (v3), progress records, lock metadata, CLI flags, JSON payloads, and error codes keep exact schemas. Verified against base `publication-recovery.ts:1318-1339`: an older evcrate recovers Phase 2's record-first states cleanly (pre-backup, post-backup, post-rename), fails closed without data loss on temp progress / reordered `restoreNoPromotion` / restart states, and ignores `recovered-*` / `.evcrate-recovered-*` folders (`publication.ts:325` checks only `release-`). Mutual exclusion between older (`O_CREAT|O_EXCL`) and newer (`linkSync`) locks holds.
5. **Task order, ownership, acceptance, verification & red-before-green tests:** Dependency DAG (`publish-lock-atomic` → `publish-record-first` → `recover-stuck-installs` → `recovery-restartable` → `publish-leftover-folders` → `recover-keep-person-files` → `recover-publish-docs` → `publish-recovery-gates`) is linear and coherent; all referenced `npm` scripts exist in `package.json`. Planned new tests in Phases 1–5 **will fail on today's code** (empty lock >60 s, update/create/delete kills, stuck fixtures, recovery kills 13–14, home unknown `release-*`, Table D edits). **Blockers:** C1 (3 broken existing tests outside `allowed_files`/constraints) and W2 (Phase 2→5 conflict test contradiction).
6. **Risk in unmeasured claims (`plan.md:57-59`):**
   - **Other harnesses (High risk):** `pi` is the only harness emitting `merge-create`/`merge-update` (`pi-settings.ts:106`) and is not in Phase 2's samples (**W3**).
   - **`restoreNoPromotion` kills (Medium risk):** Reordering to marker → workspace → journal last is sound once `assertMarkerMatches` allows `promoting` + 0 promoted ops + all destinations matching `before` with previous/missing marker; Phase 3 tests cover it.
   - **Legacy format conversion kills (Low risk):** Inspected `publication-recovery.ts:750-994`; `.legacy-cleanup.json` + `retryLegacyCleanup` + `assertLegacyWorkspaceTree` already handle kills at every step of schema-1 → schema-2 migration safely.

## Reviewed Files

- Plan: `plans/261223-1745-publish-recovery/{plan.md,reference-kill-points.md,phase-01-lock-file.md,phase-02-publish-order-and-kill-tests.md,phase-03-stuck-installs-and-restart.md,phase-04-leftover-folders.md,phase-05-person-changed-files.md,phase-06-texts-and-docs.md,phase-07-verification-gates.md}`
- Evidence reports: `plans/261222-2118-interactive-cli/reports/tester-261223-interactive-cli-phase-08-{2,3}.md`
- Source: `src/filesystem/{locking.ts,atomic.ts,paths.ts}`, `src/distribution/{publication.ts,publication-recovery.ts,publication-inventory.ts,publication-plan.ts,promotion.ts}`, `src/cli/interactive/{recover-flow.ts,publish-flow.ts}`, `tsconfig.json`, `package.json`
- Tests: `tests/filesystem/distribution-primitives.test.mjs`, `tests/distribution/{publication-apply.test.mjs,publication-recovery.test.mjs,publication-installed-targets.test.mjs}`, `tests/cli/interactive-targets.test.mjs`
- Docs: `README.md`, `docs/{system-architecture.md,code-standards.md,interactive-cli.md,project-changelog.md}`
- Checks performed: static code/plan/test cross-verification, `grep` of `withLock`/`readdirSync`/`merge-*`/test assertions, `wc -l` on docs. Checks not performed: build, test execution, or runtime kills (excluded by plan-only read-only assignment).

## Unresolved Questions

1. **Owner scope for C1:** Should Phase 5 restrict person-changed recovery to `schema_version >= 3` (narrowing `plan.md:41` from v2–v4 to v3–v4 so `publication-recovery.test.mjs:472` and `:1036` stay unchanged), and should `publication-apply.test.mjs:346` be added to owner decision 1 alongside `:292` and `:464`?
2. **Deleted untouched files (W3.4):** If a person deletes a `noop` file, an unreached `update` file, or a post-commit file after a kill, should `recover` stay fail-closed (requiring manual intervention, documented in Phase 6) or proceed while leaving the file absent?
