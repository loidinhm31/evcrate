---
title: "Simplify publication for scale via pre-intent convergence"
description: "Replace rollback-heavy file-by-file publication with fast per-target verification, backward-compatible compact receipts, and pre-intent idempotent convergence (publish, or clean and republish)."
status: in-progress
priority: P1
effort: 18h
branch: feat/publish-convergence-plan
tags: [refactor, publish, performance, tech-debt]
created: 2026-12-30
---

# Simplify publication for scale via pre-intent convergence

Owner directive (2026-12-30): **no rollback recovery — publish, or clean and republish, is enough.** Replace EVCrate's $O(H \times F \times D)$ verification, per-file `stage/`/`backups/`/`progress/*.json` transaction loop, 2 MiB inline `changes[]` cap, and 1,467-LOC rollback engine with **Pre-Intent Idempotent Convergence** (per-target `intent.json` + hash-bearing `ownership.json`, direct `.evcrate-tmp-*`→`dest` atomic rename with CAS check) and compact receipts keeping `PROTOCOL_VERSION = 1`.

Supersedes `plans/261223-1745-publish-recovery/plan.md` owner decisions #1–#5 (automatic rollback-on-kill, `recovered-<id>/` copies, v1–v4 rollback). Preserves core safety: unmanaged collision refusal, ownership-based deletion, symlink rejection, pre-upgrade backup warnings, and cross-process locking. No `node:sqlite`.

<!-- evcrate-progress:start -->
Tasks: 4/14 completed; remaining: 10.
<!-- evcrate-progress:end -->

## Phases

| # | Phase | Status | Effort | Link |
|---|---|---|---|---|
| 1 | Hot-path I/O, per-target verify, baseline benchmark | Completed | 4h | [phase-01](./phase-01-hot-path-and-verification.md) |
| 2 | Compact receipts (`PROTOCOL_VERSION=1`), caps, CI split | Pending | 4h | [phase-02](./phase-02-protocol-v2-and-ceilings.md) |
| 3 | Pre-intent convergence, `--clean`, legacy import, gates | Pending | 6h | [phase-03](./phase-03-convergence-engine-and-clean.md) |
| 4 | 4-tier fast tests, 15k-file benchmarks, docs | Pending | 4h | [phase-04](./phase-04-fast-tests-benchmarks-and-docs.md) |

Reference: [compatibility, migration, `393aea7a` triage, ceilings, and benchmark protocol](./reference-compatibility-and-migration.md).
Reviews addressed: [0235 review](./reports/code-reviewer-261230-0235-publish-convergence-plan-review.md), [0240 reassessment](./reports/code-reviewer-261230-0240-publish-convergence-reassessment.md), [0249 reassessment](./reports/code-reviewer-261230-0249-publish-convergence-reassessment.md), [0256 reassessment](./reports/code-reviewer-261230-0256-publish-convergence-reassessment.md), [0718 reassessment](./reports/code-reviewer-261230-0718-publish-convergence-reassessment.md), [0724 reassessment](./reports/code-reviewer-261230-0724-publish-convergence-reassessment.md), and [0736 reassessment](./reports/code-reviewer-261230-0736-publish-convergence-reassessment.md).

## Key Decisions

1. **Per-target `intent.json` (`<= 2` hashes/path, incl. `noop`) + safe `--clean` & legacy import:** `intent.json` v1 records every non-`sharedJson`/non-`preserve` planned `create`, `update`, AND `noop` plus carried-forward prior-intent `delete`s (`[beforeHash]`) and `update`s (`[newHash, beforeHash]`) until `ownership.json` commits. `ownership.json` v4 allows nullable `build_manifest_path`/`build_manifest_digest` (for Python v1 `--clean` synthesis) and empty `selected_targets`/`binding_order` when only `legacy_ownership` exists. `--clean` always deletes leftover markers/journals/`.legacy-cleanup.json` even if `ownership.json` already exists (idempotent retry!), and short-circuits `'none'` on uninitialized HOME or project. Legacy journals decode v1 flat vs v2–v4 nested `previous_managed_paths` and filter adoption strictly to `file` `create`/`update` non-`advisor-controller`/non-`gemini` ops.
2. **Backward-compatible `PROTOCOL_VERSION = 1`:** Keep `PROTOCOL_VERSION = 1` and legacy full-only `changes[]` validation (`dam-hopper-v1` untouched; `assertPhaseCorrelation` accepts legacy `{ changes: [] }` mocks). Default calls emit explicit `changesMode: 'summary'` with validated `summaries[]` (< 4 KiB all-7); `buildTargetSummaries(selectedTargets, scope, changes)` hashes `[path, action, intendedHash]` sorted with zero-alloc `compareCanonicalPaths`. `assertApplyResultBudget` checks the requested `changesMode`. `publish.clean` returns `status: 'ok'`; `recover` `action: 'cleaned'` returns `phases: []` with `recovery: { kind: 'required', identity: 'cleaned' }` (Phase 2 checks post-handler; Phase 3 rejects non-null `releaseId` pre-mutation).
3. **Closed 7-target allowlist honesty:** Keep `PERSISTED_TARGETS` (7 targets). E2E stress tests **15,050 files across all 7 real targets**; `synthetic-package-fixture.mjs` always materializes all 7 targets (satisfying `assertAggregateBuild`). 50-summary sizing & `MAX_PUBLICATION_BINDINGS = 256` tested via pure unit helpers.
4. **Candidate `393aea7a` (`feat/publication-test-speed`):** Recommended **do not merge separately**. Cherry-pick `.github/workflows/publication-stress.yml` and pure unit guard tests into Phase 2; supersede `WeakMap` seam.
5. **Compatibility & per-phase greenness:** Keep `process-identity.ts` (`Get-WmiObject`), `locking.ts:89` unconditional `fsyncSync`, and `locking.ts` marker helpers deprecated through `3.x`. Defer `atomic.ts:82` `.evcrate-tmp-*` rename to Phase 3; patch all 5 `test:publication` readers (incl. `publication-kill-publish.test.mjs:128` and `publication-recovery.test.mjs:1199-1203`) in Phase 2 so `test:publication` stays green per phase.

## Dependencies & Overlaps

- **Related unmerged branch:** `feat/publication-test-speed` (`393aea7a`). Reconcile before Phase 1 (recommended: cherry-pick workflow + unit tests in Phase 2).
- **Superseded plan:** `plans/261223-1745-publish-recovery/plan.md` (completed; rollback decisions retired here).
- **External evidence note:** Prior scratch reports (`researcher-261230-0209`, `code-reviewer-261230-0219`) live outside git; Phase 1 `baseline-publish-benchmark` records reproducible in-repo baselines.
- **Parallelism:** Phase 1 runs `baseline-publish-benchmark` and `single-pass-fs-hashing` concurrently; Phase 3 runs `retire-rollback-recovery-code` and `update-interactive-recover-ux` concurrently. All other tasks serialize.

## Open Decisions for Owner

1. **`recover` `action: 'cleaned'` recovery tuple:** Confirm `{ kind: 'required', identity: 'cleaned' }` (default in plan; satisfies `validateResourceRecovery`) vs `{ kind: 'none', identity: 'none' }`.
2. **`publish --clean` on corrupt transient files:** Confirm delete corrupt `intent.json` / legacy journal / `.legacy-cleanup.json` while preserving valid `ownership.json` (recommended so clean-and-republish always unblocks) vs fail closed.
3. **Explicit `changesMode` & Windows `renameSync` retry:** Confirm explicit `changesMode: 'summary' | 'full'` phase key (default in plan) vs inferring from field presence; confirm whether `atomic.ts:103` adds short retry (e.g. 3× 10–40 ms) on transient Windows `EPERM`/`EBUSY`.
4. **CI workflow trigger:** Should `.github/workflows/publication-stress.yml` run on `push` to `develop` as well as `main`?
5. **Alias lifetime & `--purge`:** Interactive `recover-flow.ts` keeps invoking `['recover', ...]` while alias stays active through `3.x` (drop in `4.0.0` or keep permanently?); keep `--clean` state-only or add explicit `--purge` later?
