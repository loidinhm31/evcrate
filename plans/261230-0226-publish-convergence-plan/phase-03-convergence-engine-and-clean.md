# Phase 3: Pre-intent convergence engine, `--clean`, legacy import, and release gates

## Context Links

- Overview: [plan.md](./plan.md)
- Reference: [reference-compatibility-and-migration.md](./reference-compatibility-and-migration.md)
- Previous phase: [phase-02-protocol-v2-and-ceilings.md](./phase-02-protocol-v2-and-ceilings.md)
- Reviews addressed: [0235 review](./reports/code-reviewer-261230-0235-publish-convergence-plan-review.md) (#1, #2, #6, #7a/c, #8), [0240 reassessment](./reports/code-reviewer-261230-0240-publish-convergence-reassessment.md) (#2, #4, #7e), [0249 reassessment](./reports/code-reviewer-261230-0249-publish-convergence-reassessment.md) (#1, #3, #5, #6c), [0256 reassessment](./reports/code-reviewer-261230-0256-publish-convergence-reassessment.md) (#1, #2, #4b, #5b/c), [0718 reassessment](./reports/code-reviewer-261230-0718-publish-convergence-reassessment.md) (#1, #2, #3b/c, #4, #5a/c), [0724 reassessment](./reports/code-reviewer-261230-0724-publish-convergence-reassessment.md) (#1, #2, #4a), and [0736 reassessment](./reports/code-reviewer-261230-0736-publish-convergence-reassessment.md) (#1, #2, Low)
- Supersedes: `plans/261223-1745-publish-recovery/plan.md` (owner directive 2026-12-30)
- Key release gate: `scripts/release/installed-lifecycle-assertions.cjs:79-115` (`verifyInstalledFailureRecovery`, run by `npm run test:distribution:rollout`)

## Overview

- **Priority:** P1 (core architectural simplification)
- **Status:** pending
- **Effort:** 6h
- **Description:** Replace the multi-file rollback engine (`stage/`, `backups/`, `progress/<n>.json`, v1–v4 journals, ~1,880 LOC) with **Pre-Intent Idempotent Convergence**: complete `ownership.json` v4 & per-target `intent.json` v1 schemas (both carrying `destination_root`, `build_manifest_path`, `build_manifest_digest`), defined `legacy_ownership` round-trip, direct `.evcrate-tmp-*`→`dest` atomic rename with CAS check and batched `syncDirectory`. Wire `evcrate publish --clean` (adopts hash-matched intent entries, deletes corrupt transient files safely while keeping valid `ownership.json`), wire `recover` alias (`action: 'cleaned' | 'none'`), keep `locking.ts` marker helpers deprecated through `3.x`, and update `verifyInstalledFailureRecovery` to inject failure on **op 1**.

## Complete State Schemas (Reassessment #2 Fix)

- **`ownership.json` (schema v4):**
  ```ts
  {
    schema_version: 4,
    scope: 'home' | 'project',
    project_identity: string | null,
    destination_root: string,            // enforced on read (matches publication-installed-targets.test.mjs:159-162)
    release_id: string,
    selected_targets: string[],                                                  // empty allowed ONLY when legacy_ownership is non-empty!
    binding_order: string[],                                                     // empty allowed ONLY when legacy_ownership is non-empty!
    managed_hashes: Record<string, Record<string, Record<string, string | null>>>, // target -> binding -> relPath -> sha256|null
    legacy_ownership?: Record<string, Record<string, string[]>>,                   // residual gemini / codex['.agents']
    build_manifest_path: string | null,                                          // non-null on publishApply; null allowed on Python v1 --clean synthesis
    build_manifest_digest: string | null,                                        // non-null on publishApply; null allowed on Python v1 --clean synthesis
    status: 'complete'
  }
  ```
- **`intent.json` (schema v1):**
  ```ts
  {
    schema_version: 1,
    scope: 'home' | 'project',
    project_identity: string | null,
    destination_root: string,            // enforced on read
    release_id: string,
    build_manifest_path: string,         // enables synthesizing valid ownership.json on killed initial publish --clean!
    build_manifest_digest: string,
    targets: Record<string, {
      binding_order: string[],
      intended_hashes: Record<string, Record<string, readonly string[]>> // binding -> relPath -> [newHash] or [newHash, priorHash] (<= 2!)
    }>
  }
  ```

## Key Invariants & Edge Cases

1. **`--clean` seeding, adoption, & legacy marker cleanup (Reassessment `0724` #1 fix):**
   - When `ownership.json` is absent, `--clean` MUST **first seed base ownership** from: (a) any valid settled `release-marker.json` v1–v3 (using full 7-target Python v1 mapping + `legacy_ownership`), OR (b) `previous_managed_paths` of a legacy `publication-journal.json` / `promoting` / Python v1 `in_progress` marker. (Never drop `codex`/`gemini` on killed first upgrade!)
   - Next, `--clean` applies **hash-gated adoption** from `intent.json` (and/or legacy journal `operations[].intendedHash`, excluding `sharedJson` & `preserve`).
   - Atomically write `ownership.json` v4 whenever any seeded-owned or adopted paths exist (only omit creating `ownership.json` when NO prior ownership existed AND `adoptedCount === 0`!).
   - **Only after** `ownership.json` v4 commits, **ALWAYS** delete any leftover `intent.json`, legacy `publication-journal.json`, `.legacy-cleanup.json`, migrated settled OR cleaned `promoting`/`in_progress` `release-marker.json`, AND referenced legacy `release-*`/`.evcrate-publish-*` workspaces — **even when `ownership.json` already exists** (makes interrupted `--clean` retries idempotent! Likewise `publishApply` deletes any leftover settled `release-marker.json` post-commit).
2. **`ownership.json` v4 validator & corrupt-state boundary (explicit!):**
   - `ownership.json` v4 validator allows ANY `PersistedTarget` key inside `managed_hashes` (even targets absent from the latest `selected_targets`!) so prior targets survive partial publishes.
   - **`publish --clean` (escape hatch):** Deletes corrupt/truncated **transient** files (`intent.json`, legacy `publication-journal.json`, `.legacy-cleanup.json`) AND cleaned `promoting`/`in_progress` `release-marker.json`, incrementing `removedLegacyCount`/`removedTempCount`, while preserving valid `ownership.json` (or seeded ownership). Fails closed (`PUBLICATION_FAILED` on corrupt `ownership.json` or corrupt non-JSON/unknown-version `release-marker.json`; `PATH_UNSAFE` on symlinked state/root or cross-project `destination_root`/`project_identity` mismatch).
   - **Read-only `publishDryRun` / `installedPublicationTargets` & `publishApply` on legacy/corrupt state:**
     - Corrupt `release-marker.json` (non-JSON / unknown schema version) or corrupt `ownership.json` throws **`PUBLICATION_FAILED`** (preserving `publication-installed-targets.test.mjs:145-149` and `interactive-targets.test.mjs:436-447` unmodified!).
     - Legacy `publication-journal.json` (valid or corrupt), `release-marker.json` with `status: 'promoting'`, **Python v1 `status: 'in_progress'`**, or corrupt `intent.json` throws **`RECOVERY_FAILED`** (directing user to `evcrate publish --clean`; matches `publication-installed-targets.test.mjs:171`).
     - On a **settled** `release-marker.json` (`complete`/`recovered`), **Python v1 markers (`transaction_type === undefined`) map `managed_paths` against ALL 7 targets' HOME bindings (+ `.gemini`/`.agents` into `legacy_ownership`)**, NOT `build.selectedManifests` — so partial `--target omp` never drops other harnesses when deleting `release-marker.json` post-commit! `publishApply` commits `ownership.json` v4 atomically first, then deletes `release-marker.json` and referenced legacy retained `release-*`/`.evcrate-publish-*` backups.
     - Valid `intent.json` is tolerated by `installedPublicationTargets` and passed into `publication-plan.ts` by `publishDryRun`/`publishApply` for hash-gated convergence.
3. **`legacy_ownership` round-trip:**
   - `toPriorManagedOwnership(ownership)` merges `managed_hashes` keys + `legacy_ownership` (`gemini`, `codex['.agents']`) into `PriorManagedOwnership` so `reconcileRetiredBindings` (`publication-plan.ts:588-625`) and `codex['.agents']` rebasing (`:213-223`) work identically.
   - `fromManagedOwnership(nextManaged, existingHashes, nextOwnership)` extracts non-active/residual keys (`gemini`, residual `codex['.agents']`) back into `ownership.json.legacy_ownership` (key omitted when empty) — so retired entries are actually pruned!
4. **Hash-gated `intentHashes` (`<= 2` hashes/path; Reassessment `0256` #1 + `0718` #1 fixes):**
   - Pass `intentHashes` directly into `publication-plan.ts` (zero double-hash pass, zero TOCTOU).
   - `isIntentHashMatch` and `adoptIntentMatches` check **`hashes.includes(currentHash)`**.
   - An `intent`-only path (not in `ownership.json`) is treated as owned **ONLY when `current.hash !== null && hashes.includes(current.hash)`** in **all three** places:
     - `actionForFile` (`publication-plan.ts:346`): unmatched hash → emit `conflict` (never overwrite user file!).
     - `directoryBinding` stale-delete (`:458`): unmatched hash → **skip deletion** (never delete user file!).
     - `documentBinding` stale-delete (`:508`): unmatched hash → **skip deletion** (never delete user file!).
   - `intent.json` merges/clears per target (`--target omp` never wipes killed `--target claude`).
   - **Record `create`, `update`, AND `noop` + carry-forward `delete`/`update` (`0736` #1 fix!):** When writing new `intent.json.targets[t]`, record EVERY planned non-`sharedJson`/non-`preserve` `create`, `update`, **AND `noop`** (NOT just `work` mutating ops at `publication.ts:617`!) AND carry forward `beforeSnapshot.hash` for every still-present, hash-matched prior-intent path on `delete` (`[beforeHash]`) and `update` (`[newIntendedHash, beforeHash]`, deduplicated if equal) until `ownership.json` commits! Per-path array length stays strictly `<= 2` forever (O(1) bounded, zero extra disk I/O). Prevents deadlock on double-interrupted initial publishes and new-file upgrades!
   - Exclude `sharedJson` (`pi`/`copilot` `settings.json`) and `preserve` (HOME `.codex/.evcrate.json`) from both `managed_hashes` and `intent.json`.
   - Retain pre-write `assertBefore(op)` CAS check; pass `syncDir: false` inside apply loop and batch `syncDirectory` once per touched directory; **explicitly DROP `assertIntended` post-write disk re-read/re-hash (`publication.ts:659`)** (`writeAtomicProjectionFile` already writes verified `operation.content`; dropping it avoids doubling write-path reads & Defender scans!).
5. **Safe temp sweep, `stateRoot`, `.evcrate-tmp-*` rename, uninitialized `--clean`, & `releaseId` pre-check:**
   - **Rename `atomic.ts:82` temp filename to `.evcrate-tmp-${process.pid}-${randomBytes(8).toString('hex')}.tmp` NOW in Phase 3** (alongside retiring `publication-recovery.ts:480`!).
   - Sweep **`stateRoot`** non-recursively (catches `.evcrate-tmp-*` left by killed `intent.json`/`ownership.json` writes!).
   - Derive non-recursive document-parent sweep directories directly from `PUBLICATION_PROJECT_TARGET_BINDINGS` (automatically includes `.agents/rules/`, `projectRoot`, `.agents/`, `.github/`).
   - Restrict recursive sweeps to owned/intended harness roots (or existing non-symlink target roots after corrupt `intent.json` deletion); **skip symlink `dirent`s and `IGNORED_ARTIFACT_DIRECTORIES` (`node_modules`, `__pycache__`) with `PUBLICATION_TRAVERSAL_LIMITS.maxDepth`** (never crash `--clean` on a user's symlinked unused harness dir or custom skill!).
   - When `stateRoot` (`projectState` OR HOME `publicationStateRoot`) is absent in `cleanPublication`, validate root/state ancestor symlinks and return `action: 'none'` immediately **without** creating an empty state directory or running an unlocked temp sweep.
   - Reject non-null `request.releaseId` in `assertRecoveryRequestCorrelation` / `recoverPublication` **before** calling `cleanPublication`.
6. **Retain `locking.ts` marker helpers through `3.x` & rollout op-1 failure:**
   - Keep `readReleaseMarker` / `writeReleaseMarker` in `src/filesystem/locking.ts` (deprecated through `3.x`).
   - In `scripts/release/installed-lifecycle-assertions.cjs:89`, inject failure on **op 1** (after op 0 writes!) to prove real partial write → `--clean` adoption → convergence without touching HOME state.

## Related Code Files

- **Create:**
  - `src/distribution/publication-state.ts`
  - `src/distribution/publication-legacy-state.ts`
  - `tests/distribution/publication-state.test.mjs`
- **Modify:**
  - `src/distribution/publication.ts` (direct convergence, `cleanPublication`, `recoverPublication` alias)
  - `src/distribution/publication-plan.ts` (unified merged ownership for `actionForFile` + stale-delete)
  - `src/distribution/publication-installed-targets.ts` (`ownership.json` + legacy fallback, `RECOVERY_FAILED` on legacy journal/corrupt intent)
  - `src/distribution/publication-leftovers.ts` (empty-workspace sweep integration)
  - `src/distribution/index.ts` (export `cleanPublication`; remove rollback internals)
  - `src/distribution/local-build.ts` (wire `clean` / `recover` alias)
  - `src/filesystem/atomic.ts` (switch `:82` temp filename to `.evcrate-tmp-${process.pid}-${randomBytes(8).toString('hex')}.tmp` now that `publication-recovery.ts:480` is retired!)
  - `src/cli/arguments.ts` (add `--clean` flag on `publish`, mutually exclusive with `--dry-run`/`--apply`, **and reject `--changes` with `--clean`**, exit 2 `USAGE_INVALID`)
  - `src/cli/compatibility-distribution.ts` (wire `clean` + `recover` alias)
  - `src/cli/dispatch.ts` (route `publish --clean` to `cleanPublication`, falling back to `runTypedPublication('publish.clean', ...)` when `runtime.publicationHandler` is unset!)
  - `src/cli/interactive/recover-flow.ts`, `src/cli/interactive/publish-flow.ts`, `src/cli/interactive/targets-area.ts`
  - `scripts/release/installed-lifecycle-assertions.cjs` (inject failure on op 1; assert partial write + `--clean` + convergence)
- **Delete:**
  - `src/distribution/publication-recovery.ts` (1,467 LOC)
  - `src/distribution/publication-file-plan.ts` (131 LOC)
  - `src/distribution/publication-set-aside.ts` (183 LOC)
  - `src/distribution/publication-recovery-evidence.ts` (99 LOC)
  - `src/distribution/publication-cleanup.ts` (fold into `publication-legacy-state.ts` after verifying imports)
- **Test modify:**
  - `tests/cli/interactive-menu.test.mjs`
  - `tests/cli/interactive-targets.test.mjs`
  - `tests/cli/interactive-windows-targets.test.mjs`
  - `tests/distribution/publication-installed-targets.test.mjs` (update export check `:179-189` in Phase 3!)
  - `tests/cli/publication.test.mjs` (update `:113-119` from `readReleaseMarker` `schema_version: 3` to `ownership.json` v4 so `test:cli` stays green in Phase 3!)

## Implementation Steps

### `ownership-and-intent-store`
1. Create `src/distribution/publication-state.ts`: validators + atomic R/W for complete `ownership.json` v4 (allowing any `PersistedTarget` in `managed_hashes`) and `intent.json` v1 (`intended_hashes` values are `readonly string[]` of length 1–2!), `toPriorManagedOwnership`/`fromManagedOwnership` round-trip, `isIntentHashMatch` (`hashes.includes(currentHash)`), `adoptIntentMatches` (synthesizes valid `ownership.json` v4 from `intent.json` only when `adoptedCount > 0`!), and `sweepEvcrateTempFiles` (non-recursive **`stateRoot`** + non-recursive document parents derived from `PUBLICATION_PROJECT_TARGET_BINDINGS` incl. `.agents/rules/`; recursive only inside owned/intended harness roots skipping symlink `dirent`s and `node_modules`/`__pycache__` with `PUBLICATION_TRAVERSAL_LIMITS.maxDepth`).
2. Enforce `scope`, `project_identity`, and `destination_root` checks on both `ownership.json` and `intent.json`.
3. Create `src/distribution/publication-legacy-state.ts`:
   - Import `release-marker.json` v1–v3 (incl. Python v1 `status: 'none' | 'in_progress'`; **map Python v1 `managed_paths` against ALL 7 targets' HOME bindings + `.gemini`/`.agents` into `legacy_ownership`**, never `build.selectedManifests`!).
   - Import `publication-journal.json` v1–v4 (**Reassessment `0724` #2 + `0736` #2b fixes — NEVER blind `managed_paths` union!**): decode **v1 flat** `previous_managed_paths` via `publicationFlatOwnership` vs **v2–v4 nested** via `publicationStateOwnership`; **ONLY** adopt paths from `operations[]` where `kind === 'file' && (action === 'create' || action === 'update') && target !== 'advisor-controller' && target !== 'gemini'` AND the on-disk regular file exists and matches `operation.intendedHash` (excluding `sharedJson` & `preserve`). For Python v1 `status: 'in_progress'` markers (no per-op hashes), import **only** `previous_managed_paths`.
   - Safe iterative removal of `.legacy-cleanup.json`, journal, migrated/cleaned `release-marker.json` (incl. `promoting`/`in_progress`), and `.evcrate-publish-*`/`release-*` workspaces (symlink-safe, NO 10k-node cap).
   - Helper `deleteCorruptTransientState(...)` used by `--clean` only (never touches valid `ownership.json`).
4. Add unit tests in `tests/distribution/publication-state.test.mjs` covering: complete schema fields (incl. nullable manifest fields & legacy-only empty targets), `<=2`-hash `intended_hashes` arrays, `managed_hashes` containing non-selected target, killed first upgrade `--clean` preserving settled `release-marker.json` targets, interrupted `--clean` retry deleting leftover `promoting` marker even when `ownership.json` already exists, Python v1 `--clean` synthesis with null manifest fields, v1 flat journal decoding + filtering out `advisor-controller`/`gemini`/`merge-*` ops, unwritten legacy journal `managed_paths` NOT adopted, `>10k`-node workspace removal, `stateRoot` + `.agents/rules/` temp sweep, and symlink/`node_modules` skip.

### `convergence-publish-and-clean`
1. Update `src/filesystem/atomic.ts:82` to `.evcrate-tmp-${process.pid}-${randomBytes(8).toString('hex')}.tmp` (safe now that `publication-recovery.ts:480` is retired).
2. Update `src/distribution/publication-plan.ts`: pass `intentHashes` directly and gate intent-only ownership on `current.hash !== null && hashes.includes(current.hash)` in `actionForFile` (`:346`), `directoryBinding` stale-delete (`:458`), and `documentBinding` stale-delete (`:508`).
3. Rewrite `publishApply` & `publishDryRun` in `src/distribution/publication.ts`:
   - Keep **`PUBLICATION_FAILED`** on corrupt `release-marker.json` / `ownership.json` (preserving `publication-installed-targets.test.mjs:145-149` and `interactive-targets.test.mjs:436-447`!); throw **`RECOVERY_FAILED`** on legacy `publication-journal.json`, `status: 'promoting'` or Python v1 `status: 'in_progress'` marker, or corrupt `intent.json`.
   - On settled `release-marker.json` (`complete`/`recovered`), import across all 7 targets for Python v1, commit `ownership.json` v4 atomically, then delete `release-marker.json` and referenced legacy retained `release-*`/`.evcrate-publish-*` backups.
   - Use direct `.evcrate-tmp-*`→`dest` promotion, retained pre-write `assertBefore` CAS check, `syncDir: false` + batched `syncDirectory`, **`unlinkSync(op.destination)` (NEVER recursive `removePath`!) after `assertBefore` for `action === 'delete'`** (plus optional bounded Windows `EPERM`/`EBUSY` retry if enabled for `renameSync`), **explicitly drop `assertIntended` post-write re-read (`publication.ts:659`)**, per-target `intent.json` recording **ALL planned non-`sharedJson`/non-`preserve` `create`, `update`, AND `noop`** plus carried-forward `beforeSnapshot.hash` on `delete` (`[beforeHash]`) and `update` (`[newHash, beforeHash]`) until `ownership.json` commits, and no rollback on failure.
4. Implement `cleanPublication(context, request)` (early `'none'` if `stateRoot` — `projectState` OR HOME `publicationStateRoot` — is absent, after ancestor symlink checks; NO `mkdirSync`, NO unlocked sweep!; seeds base ownership when `ownership.json` absent; applies hash-gated adoption from `intent.json` / filtered journal `operations[]`; writes `ownership.json` v4 if any owned/adopted paths exist; **always** deletes leftover transient files, migrated/cleaned `release-marker.json` incl. `promoting`/`in_progress`, and legacy backup workspaces even when `ownership.json` already exists; sweeps `stateRoot`, doc parents, and owned/intended harness roots skipping symlinks/`node_modules`/`__pycache__` with `maxDepth`).
5. Convert `recoverPublication` to thin alias rejecting non-null `request.releaseId` **pre-mutation** (in both `recoverPublication` and `assertRecoveryRequestCorrelation`).
6. Wire `--clean` in `src/cli/arguments.ts` (mutually exclusive with `--dry-run`/`--apply`, **rejecting `--changes` with `USAGE_INVALID`**), `src/cli/dispatch.ts` (falling back to **`runTypedPublication('publish.clean', ...)`** when `runtime.publicationHandler` is unset!), `src/cli/compatibility-distribution.ts`, `src/distribution/local-build.ts`, and `src/distribution/index.ts`.
7. Update `publication-installed-targets.ts` (keep `PUBLICATION_FAILED` on corrupt marker/ownership; `RECOVERY_FAILED` on legacy journal, `promoting`/`in_progress` marker, or corrupt `intent.json`; tolerate valid `intent.json`), `tests/distribution/publication-installed-targets.test.mjs:179-189` export check, and `tests/cli/publication.test.mjs:113-119`.
8. Update `scripts/release/installed-lifecycle-assertions.cjs:79-115` (`verifyInstalledFailureRecovery`): inject failure on **op 1**, verify `publish --clean` returns `'cleaned'`, republish converges cleanly, HOME hash unchanged.
9. Leave `src/filesystem/locking.ts` marker helpers and `:89` `fsyncSync` intact.

### `retire-rollback-recovery-code`
1. Move `retiredBindingCleanupDestination` (if still imported) into `publication-legacy-state.ts`, then delete the 5 obsolete rollback modules (~1,880 LOC).
2. Clean up `src/distribution/index.ts` and `src/distribution/local-build.ts`; confirm `npm run build` and `npm run release:check` exit 0.

### `update-interactive-recover-ux`
1. Update `recover-flow.ts`, `publish-flow.ts`, and `targets-area.ts` wording to "Clean interrupted publish state" (adopts completed files, clears temps/intent/corrupt transient state, never rolls back or creates `recovered-<id>/`). **Keep `recover-flow.ts:61` invoking `['recover', ...]`** (stdout `'recovered'`, preserving `interactive-windows-targets.test.mjs:97` while the `recover` alias remains active through `3.x`).
2. Update `tests/cli/interactive-menu.test.mjs`, `tests/cli/interactive-targets.test.mjs`, and `tests/cli/interactive-windows-targets.test.mjs:102-106` (read `ownership.json` v4 instead of `release-marker.json`).

## Todo List

```evcrate-tasks
[
  {
    "id": "ownership-and-intent-store",
    "title": "Implement complete ownership v4, per-target intent v1, legacy round-trip, and safe cleaner",
    "blocked_by": ["wire-compact-cli-consumers"],
    "allowed_files": ["src/distribution/publication-state.ts", "src/distribution/publication-legacy-state.ts", "src/distribution/publication-leftovers.ts", "tests/distribution/publication-state.test.mjs"],
    "constraints": ["Include destination_root, build_manifest_path, build_manifest_digest on intent.json v1; allow nullable build_manifest_path/build_manifest_digest on ownership.json v4 (for Python v1 --clean synthesis) and empty selected_targets/binding_order when only legacy_ownership exists.", "intent_hashes values are readonly string[] (<=2 hashes/path); allow any PersistedTarget in ownership.json managed_hashes.", "Seed --clean base ownership from settled release-marker.json (all 7 targets for Python v1) or previous_managed_paths of legacy journal (v1 flat vs v2-v4 nested) / promoting / in_progress marker; filter journal adoption to kind==='file' && (action==='create'||action==='update') && target!=='advisor-controller' && target!=='gemini' && hash match.", "Always delete leftover marker/journal/.legacy-cleanup.json even when ownership.json already exists.", "sweepEvcrateTempFiles sweeps stateRoot + doc parents non-recursively and skips symlink dirents, node_modules, __pycache__ with maxDepth."],
    "acceptance": ["Unit tests verify nullable Python v1 synthesis, v1 flat journal decoding + op filtering, interrupted --clean retry deleting leftover promoting marker, unwritten legacy journal managed_paths NOT adopted, <=2-hash arrays, stateRoot + .agents/rules/ temp sweep, symlink/node_modules skip, and >10k workspace removal."],
    "verification": ["Run npm run build && node --test tests/distribution/publication-state.test.mjs; verify exit 0."]
  },
  {
    "id": "convergence-publish-and-clean",
    "title": "Implement hash-gated convergence, .evcrate-tmp rename, --clean CLI, and rollout gate",
    "blocked_by": ["ownership-and-intent-store", "reuse-stress-workflow-and-guards"],
    "allowed_files": ["src/filesystem/atomic.ts", "src/distribution/publication.ts", "src/distribution/publication-plan.ts", "src/distribution/publication-installed-targets.ts", "src/distribution/index.ts", "src/distribution/local-build.ts", "src/cli/arguments.ts", "src/cli/compatibility-distribution.ts", "src/cli/dispatch.ts", "scripts/release/installed-lifecycle-assertions.cjs", "tests/distribution/publication-installed-targets.test.mjs", "tests/cli/publication.test.mjs"],
    "constraints": ["Leave locking.ts marker helpers and :89 fsyncSync intact.", "Rename atomic.ts:82 to .evcrate-tmp-<pid>-<16hex>.tmp in Phase 3; use unlinkSync(op.destination) (never recursive removePath) for action==='delete'; explicitly drop assertIntended re-read at publication.ts:659.", "Record ALL planned non-sharedJson/non-preserve create, update, AND noop in intent.json plus carried-forward beforeSnapshot.hash on delete ([beforeHash]) and update ([newHash, beforeHash]) until ownership.json commits.", "Keep PUBLICATION_FAILED on corrupt marker/ownership; RECOVERY_FAILED on legacy journal, promoting/in_progress marker, or corrupt intent.", "cleanPublication short-circuits 'none' on absent HOME or project stateRoot without mkdirSync/unlocked sweep, and always deletes leftover marker/journal/.legacy-cleanup.json even when ownership.json exists.", "Reject --changes with --clean (USAGE_INVALID); fall back to runTypedPublication('publish.clean', ...) when handler unset; reject non-null releaseId pre-mutation; inject failure on op 1 in verifyInstalledFailureRecovery."],
    "acceptance": ["Double-interrupt update & delete both converge/clean without deadlock; settled marker + backups cleaned post-commit; export check :179-189, corrupt-marker tests :145-149, publication.test.mjs:113-119, and rollout gate pass."],
    "verification": ["Run npm run build && npm run typecheck:omp-runtime && node --test tests/distribution/publication-installed-targets.test.mjs tests/cli/publication.test.mjs; verify exit 0."]
  },
  {
    "id": "retire-rollback-recovery-code",
    "title": "Delete obsolete rollback recovery modules and clean up exports",
    "blocked_by": ["convergence-publish-and-clean"],
    "allowed_files": ["src/distribution/publication-recovery.ts", "src/distribution/publication-file-plan.ts", "src/distribution/publication-set-aside.ts", "src/distribution/publication-recovery-evidence.ts", "src/distribution/publication-cleanup.ts", "src/distribution/index.ts", "src/distribution/local-build.ts"],
    "constraints": ["Move any still-imported helper to publication-legacy-state.ts before deleting."],
    "acceptance": ["~1,880 LOC of rollback state machine deleted; zero dangling imports in src/ or scripts/release/."],
    "verification": ["Run npm run build && npm run release:check; verify exit 0."]
  },
  {
    "id": "update-interactive-recover-ux",
    "title": "Update interactive menu wording and Windows target tests for clean-and-republish",
    "blocked_by": ["convergence-publish-and-clean"],
    "allowed_files": ["src/cli/interactive/recover-flow.ts", "src/cli/interactive/publish-flow.ts", "src/cli/interactive/targets-area.ts", "tests/cli/interactive-menu.test.mjs", "tests/cli/interactive-targets.test.mjs", "tests/cli/interactive-windows-targets.test.mjs"],
    "constraints": ["Keep recover-flow.ts:61 invoking ['recover', ...] while alias stays active through 3.x (preserves interactive-windows-targets.test.mjs:97).", "Update interactive-windows-targets.test.mjs:102-106 to assert ownership.json v4.", "Do not claim rollback or recovered-<id>/ copies; keep menu navigation and exit codes intact."],
    "acceptance": ["Interactive flows accurately describe clean-and-republish and all interactive tests pass."],
    "verification": ["Run npm run build && node --test tests/cli/interactive-menu.test.mjs tests/cli/interactive-targets.test.mjs tests/cli/interactive-windows-targets.test.mjs; verify exit 0."]
  }
]
```

- [ ] <!-- evcrate-task:ownership-and-intent-store --> Implement complete ownership v4, per-target intent v1, legacy round-trip, and safe cleaner
- [ ] <!-- evcrate-task:convergence-publish-and-clean --> Implement hash-gated convergence, .evcrate-tmp rename, --clean CLI, and rollout gate
- [ ] <!-- evcrate-task:retire-rollback-recovery-code --> Delete obsolete rollback recovery modules and clean up exports
- [ ] <!-- evcrate-task:update-interactive-recover-ux --> Update interactive menu wording and Windows target tests for clean-and-republish

## Success Criteria

- ~1,500+ net LOC removed from `src/distribution/`; zero `stage/`, `backups/`, or `progress/<n>.json`.
- Killed initial publish `--clean`, corrupt transient `--clean`, `legacy_ownership` pruning, cross-target interrupt, v2→v3 prune, and `CAS_CONFLICT` all pass.
- `npm run build`, `npm run typecheck:omp-runtime`, `npm run release:check`, `npm run test:primitives` (marker helpers retained!), state tests, and interactive tests exit 0.

## Risk Assessment

- **Risk:** Deleting a corrupt `intent.json` drops hash records for files written just before corruption.
  - **Mitigation:** Accepted as explicit escape hatch so "clean and republish" never deadlocks; valid `ownership.json` is preserved; user can back up custom files per `README.md:201-208`.

## Security Considerations

- Legacy workspace removal checks containment and `lstat` non-symlink; no 10k-node DoS failure.
- Non-recursive doc-parent temp sweep + strict `.evcrate-tmp-<pid>-<16hex>.tmp` regex protects user repo files.
- `destination_root` + `project_identity` mismatches fail closed even on `--clean`.

## Next Steps

- Proceed to [Phase 4](./phase-04-fast-tests-benchmarks-and-docs.md).
