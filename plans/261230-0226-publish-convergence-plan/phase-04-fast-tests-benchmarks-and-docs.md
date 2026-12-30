# Phase 4: Fast 4-tier tests, 15k-file benchmarks, and docs

## Context Links

- Overview: [plan.md](./plan.md)
- Reference: [reference-compatibility-and-migration.md](./reference-compatibility-and-migration.md)
- Previous phase: [phase-03-convergence-engine-and-clean.md](./phase-03-convergence-engine-and-clean.md)
- Reviews addressed: [0235 review](./reports/code-reviewer-261230-0235-publish-convergence-plan-review.md) (#1, #4, #6, #7c, #9), [0240 reassessment](./reports/code-reviewer-261230-0240-publish-convergence-reassessment.md) (#6, #7c), [0249 reassessment](./reports/code-reviewer-261230-0249-publish-convergence-reassessment.md) (#1, #3), [0256 reassessment](./reports/code-reviewer-261230-0256-publish-convergence-reassessment.md) (#1), [0718 reassessment](./reports/code-reviewer-261230-0718-publish-convergence-reassessment.md) (#1), [0724 reassessment](./reports/code-reviewer-261230-0724-publish-convergence-reassessment.md) (#1, #2), and [0736 reassessment](./reports/code-reviewer-261230-0736-publish-convergence-reassessment.md) (#1)

## Overview

- **Priority:** P1 (makes dev/CI loops fast without weakening safety gates)
- **Status:** pending
- **Effort:** 4h
- **Description:** Build a shared synthetic fixture that **always materializes all 7 real `PERSISTED_TARGETS`** (satisfying `assertAggregateBuild`, including valid `pi`/`copilot` `sharedJson` fragments!), update all affected publication tests, replace 6 rollback kill suites with 1 bounded convergence/clean/cross-target/v2→v3 kill suite, add 1 read-only real-repo smoke test, benchmark **15,050 files across the 7 real targets**, and update repository docs.

## Key Insights

- **Aggregate 7-target fixture requirement (Reassessment #6 fix):** `resolveCurrentPublicationBuild` (`src/distribution/build-resolution.ts:74-89, 145-152, 199-203`) and `assertAggregateBuild` (`publication-plan.ts:579-586`) require **all 7 targets** in `home_policy`, `output_hashes`, and on-disk `expectedOutputPaths` (plus valid `sharedJson` fragments for `pi`/`copilot`). Therefore `synthetic-package-fixture.mjs` ALWAYS materializes all 7 targets: active test targets get `filesPerTarget` files, inactive targets get 1 minimal placeholder file each, and `pi`/`copilot` include minimal valid `sharedJson` fragments. Zero `cpSync` of the 102 MiB `.evcrate/source`!
- **Concurrency safety:** Keep kill test execution bounded so Windows NTFS does not thrash.
- **4-tier target budgets (measure, never guess):**
  - Tier 1 (pure unit/contracts): < 2 s
  - Tier 2 (synthetic 7-target minimal fixture E2E + convergence kill tests): < 15 s on Windows
  - Tier 3 (1 read-only real-repo 7-target smoke test, `test:publication:smoke`): < 10–15 s on Windows
  - Tier 4 (15,050 files across 7 real targets + `--changes=full` boundary + Windows direct-tmp `MAX_PATH` guard, `test:publication:stress`): separate CI job

## Requirements

- **Functional:**
  - `tests/distribution/synthetic-package-fixture.mjs` always generates valid schema-v3 packages with **all 7 real `PERSISTED_TARGETS`**, configurable `filesPerTarget` per active target (default 6 for Tier 2, 2,150 for Tier 4 = 15,050 files!), 1 placeholder file per inactive target, and valid `pi`/`copilot` `sharedJson` fragments.
  - Preserve all non-rollback safety assertions: unmanaged collision refusal, ownership deletion, legacy leftovers, `pi` settings merge, `vscode` project/HOME isolation, `CAS_CONFLICT` (`publication-vscode-home.test.mjs:103-131`), symlink rejection, cross-project isolation, summary & full receipts.
  - `tests/distribution/publication-convergence-kill.test.mjs` covers real `SIGKILL`:
    1. Killed mid-write → `publish --apply` converges cleanly.
    2. Killed before `ownership.json` write → `publish --apply` converges without collision deadlock.
    3. **Killed initial publish → `publish --clean` → `publish --apply`** (synthesizes valid `ownership.json` from `intent.json` and adopts hash-matched files; zero collision deadlock!).
    4. **Cross-target interrupt:** killed `--target claude` → `--target omp` succeeds without wiping `claude`'s intent → `--target claude` converges cleanly.
    5. **Double-interrupted initial publish & v2→v3 retry/`--clean`:** kill Run 1 after op 1 → kill Run 2 after op 2 (prior-intent `noop`s preserved!) → verify Run 3 `--apply` AND `--clean -> --apply` converge; also carries forward `beforeSnapshot.hash` for `delete` (`[beforeHash]`) and `update` (`[newHash, beforeHash]`) with zero deadlock!
    6. User file created/modified after kill (even at an `intent.json` path!) → hash mismatch keeps it as `conflict` (never overwritten) and skips stale-delete in both `directoryBinding` and `documentBinding` (never deleted).
    7. Corrupt `intent.json`, legacy journal (adopting ONLY `previous_managed_paths` + hash-matched `operations[].intendedHash`, NOT unwritten `managed_paths`!), `promoting`/`in_progress` `release-marker.json` (cleaned/removed so next `publish --apply` succeeds!), killed first upgrade preserving settled `release-marker.json` targets, >10k-node workspace, and `.legacy-cleanup.json` via `--clean` and `recover` alias.
  - Migrate `tests/distribution/publication-installed-targets.test.mjs` onto the 7-target synthetic fixture (export check already updated in Phase 3; `:171` legacy-journal `RECOVERY_FAILED` stays green).
  - Run `npm run test:distribution:rollout` (validates op-1 failure injection in `installed-lifecycle-assertions.cjs`).
  - Docs mark `261223-1745-publish-recovery` owner decisions #1–#5 superseded and record exact measured benchmarks (noting intentional Linux per-file `fsyncSync` durability in `atomic.ts:89`).

## Related Code Files

- **Create:**
  - `tests/distribution/synthetic-package-fixture.mjs`
  - `tests/distribution/publication-convergence-kill.test.mjs`
- **Modify:**
  - `tests/distribution/publication-apply.test.mjs`
  - `tests/distribution/publication-phase08-prune-and-upgrade.test.mjs`
  - `tests/distribution/publication-native-document-ownership.test.mjs`
  - `tests/distribution/publication-plan.test.mjs`
  - `tests/distribution/publication-installed-targets.test.mjs`
  - `tests/distribution/publication-vscode-home.test.mjs`
  - `tests/distribution/publication-vscode-project.test.mjs`
  - `tests/distribution/publication-parity.test.mjs`
  - `tests/distribution/publication-kill-helpers.mjs`
  - `tests/distribution/publication-kill-preload.cjs`
  - `tests/distribution/stress-publication-result-limit.test.mjs`
  - `tests/cli/publication.test.mjs`
  - `scripts/benchmarks/publication-benchmark.mjs`
  - `package.json`
  - `README.md`, `docs/system-architecture.md`, `docs/interactive-cli.md`, `docs/upgrade-backup-and-leftover-guidance.md`, `docs/code-standards.md`, `docs/codebase-summary.md`, `docs/project-roadmap.md`, `docs/project-changelog.md`
- **Delete:**
  - `tests/distribution/publication-recovery.test.mjs`
  - `tests/distribution/publication-kill-advice.test.mjs`
  - `tests/distribution/publication-kill-home.test.mjs`
  - `tests/distribution/publication-kill-person.test.mjs`
  - `tests/distribution/publication-kill-publish.test.mjs`
  - `tests/distribution/publication-kill-recovery.test.mjs`
  - `tests/distribution/publication-kill-stuck.test.mjs`

## Implementation Steps

### `synthetic-fixture-and-convergence-tests`
1. Create `tests/distribution/synthetic-package-fixture.mjs` always materializing all 7 `PERSISTED_TARGETS` (1 placeholder file for inactive targets, `filesPerTarget` for active targets, valid `pi`/`copilot` `sharedJson` fragments, valid aggregate schema-v3 `build-manifest.json`).
2. Migrate `publication-apply`, `publication-phase08-prune-and-upgrade`, `publication-native-document-ownership`, `publication-plan`, `publication-installed-targets` (update export check `:179-189`, keep `:171`), `publication-vscode-{home,project}` (keep `CAS_CONFLICT` `:103-131`), `publication-parity`, and `tests/cli/publication.test.mjs`.
3. Add 1 read-only real-repo smoke test wired as `test:publication:smoke` publishing actual checked-in 7 targets to temp HOME & project roots without copying `.evcrate`.
4. Simplify `publication-kill-helpers.mjs` + `publication-kill-preload.cjs` and create `tests/distribution/publication-convergence-kill.test.mjs` covering all 7 scenarios in Requirements.
5. Delete `publication-recovery.test.mjs` and the 6 obsolete rollback kill suites.
6. Update `package.json`: `test:publication` runs Tier 1+2 with bounded concurrency; add `test:publication:smoke`.

### `scale-benchmark-and-verification`
1. Extend `scripts/benchmarks/publication-benchmark.mjs` and `tests/distribution/stress-publication-result-limit.test.mjs` with **15,050 files across all 7 real targets** (`filesPerTarget = 2150`), verifying summary receipt `< 64 KiB`, no 10k/16-binding wall, and Windows direct `.evcrate-tmp-<pid>-<16hex>.tmp` 260-char path boundary.
2. Run full before/after benchmark matrix (baseline `39eca1e6` vs Phase 1 vs Phase 4): 1-target `omp` create/update/noop, all-7 create/update/noop, 15,050-file stress, `test:publication`, and `test:publication:smoke`.
3. Record exact measured numbers (wall ms, phaseMs, RSS, resultBytes, stateBytes, platform, Node version, Defender/AV note); note intentional Linux per-file `fsyncSync` durability in `atomic.ts:89`.

### `update-docs-and-migration-guide`
1. Update `README.md`: replace rollback description with "publish, or clean and republish", document `--clean` and `--changes summary|full`, document `evcrate recover` alias, preserve pre-upgrade backup warning.
2. Update `docs/system-architecture.md`, `docs/interactive-cli.md`, `docs/upgrade-backup-and-leftover-guidance.md` with complete `ownership.json` v4 / `intent.json` v1 schemas, `PROTOCOL_VERSION = 1` compatibility, lifted caps, legacy migration rules, and `261223` supersession.
3. Update `docs/code-standards.md`, `docs/codebase-summary.md`, `docs/project-roadmap.md`, `docs/project-changelog.md` with deleted modules, net LOC delta, and measured benchmark table.

## Todo List

```evcrate-tasks
[
  {
    "id": "synthetic-fixture-and-convergence-tests",
    "title": "Build 7-target synthetic fixture, migrate publication tests, add convergence kill suite",
    "blocked_by": ["retire-rollback-recovery-code", "update-interactive-recover-ux"],
    "allowed_files": ["tests/distribution/synthetic-package-fixture.mjs", "tests/distribution/publication-apply.test.mjs", "tests/distribution/publication-phase08-prune-and-upgrade.test.mjs", "tests/distribution/publication-native-document-ownership.test.mjs", "tests/distribution/publication-plan.test.mjs", "tests/distribution/publication-installed-targets.test.mjs", "tests/distribution/publication-vscode-home.test.mjs", "tests/distribution/publication-vscode-project.test.mjs", "tests/distribution/publication-parity.test.mjs", "tests/distribution/publication-convergence-kill.test.mjs", "tests/distribution/publication-recovery.test.mjs", "tests/distribution/publication-kill-advice.test.mjs", "tests/distribution/publication-kill-home.test.mjs", "tests/distribution/publication-kill-person.test.mjs", "tests/distribution/publication-kill-publish.test.mjs", "tests/distribution/publication-kill-recovery.test.mjs", "tests/distribution/publication-kill-stuck.test.mjs", "tests/distribution/publication-kill-helpers.mjs", "tests/distribution/publication-kill-preload.cjs", "tests/cli/publication.test.mjs", "package.json"],
    "constraints": ["synthetic-package-fixture.mjs MUST always materialize all 7 PERSISTED_TARGETS with valid pi/copilot sharedJson fragments.", "Zero 102 MiB .evcrate copies in Tier 1/2 tests.", "Test killed initial publish -> --clean -> --apply, corrupt transient --clean, cross-target interrupt, double-interrupt v2->failed v3->retry v3 prune, and CAS_CONFLICT.", "Update publication-installed-targets.test.mjs export check while keeping :171 legacy journal RECOVERY_FAILED check."],
    "acceptance": ["All migrated suites pass on 7-target synthetic fixture; 7 convergence/clean/legacy kill scenarios pass; test:publication:smoke runs read-only real repo; rollout gate passes; 6 rollback kill suites and publication-recovery.test.mjs deleted."],
    "verification": ["Run npm run test:publication && npm run test:publication:smoke && npm run test:cli && npm run test:distribution:rollout; verify exit 0 and record exact wall times and pass/skip/fail counts."]
  },
  {
    "id": "scale-benchmark-and-verification",
    "title": "Run 15,050-file 7-target stress test and final before/after benchmark matrix",
    "blocked_by": ["synthetic-fixture-and-convergence-tests"],
    "allowed_files": ["tests/distribution/stress-publication-result-limit.test.mjs", "scripts/benchmarks/publication-benchmark.mjs"],
    "constraints": ["Use all 7 real PERSISTED_TARGETS (2,150 files/active target = 15,050 files).", "Report exact measured numbers only; mark unrun platforms explicitly.", "Note Windows Defender/AV status and Linux per-file fsyncSync durability."],
    "acceptance": ["15,050-file publish completes in summary mode with result <64 KiB and no ceiling failures; Windows direct .evcrate-tmp-* path guard passes; before/after benchmark table complete."],
    "verification": ["Run npm run test:publication:stress && node scripts/benchmarks/publication-benchmark.mjs --scope home --json; verify exit 0 and record exact metrics."]
  },
  {
    "id": "update-docs-and-migration-guide",
    "title": "Update README and docs for convergence, compact receipts, migration, and benchmarks",
    "blocked_by": ["scale-benchmark-and-verification"],
    "allowed_files": ["README.md", "docs/system-architecture.md", "docs/interactive-cli.md", "docs/upgrade-backup-and-leftover-guidance.md", "docs/code-standards.md", "docs/codebase-summary.md", "docs/project-roadmap.md", "docs/project-changelog.md"],
    "constraints": ["Do not claim rollback-on-kill or recovered-<id>/ copies.", "Keep pre-upgrade backup warning intact.", "Cite exact measured benchmark results, not estimates."],
    "acceptance": ["README and docs match implemented CLI (--clean, --changes), state schemas, PROTOCOL_VERSION=1 compatibility, superseded 261223 decisions, migration path, and benchmarks."],
    "verification": ["Check markdown links and search docs/ for stale recovered-<id> or rollback-on-kill claims; record exact command outputs."]
  }
]
```

- [ ] <!-- evcrate-task:synthetic-fixture-and-convergence-tests --> Build 7-target synthetic fixture, migrate publication tests, add convergence kill suite
- [ ] <!-- evcrate-task:scale-benchmark-and-verification --> Run 15,050-file 7-target stress test and final before/after benchmark matrix
- [ ] <!-- evcrate-task:update-docs-and-migration-guide --> Update README and docs for convergence, compact receipts, migration, and benchmarks

## Success Criteria

- `npm run test:publication`, `npm run test:publication:smoke`, `npm run test:publication:stress`, `npm run test:cli`, `npm run test:distribution:rollout`, `npm run test:integration`, `npm run test:primitives`, and `npm run distribute:check` all exit 0.
- 15,050-file 7-target publish completes cleanly with summary receipt `< 64 KiB`.
- Docs accurately reflect shipped behavior and measured benchmark deltas.

## Risk Assessment

- **Risk:** Synthetic fixtures miss real-repo filename/nesting edge cases.
  - **Mitigation:** Tier 3 read-only real-repo smoke test publishes actual 7 targets every run; Tier 4 stress checks Windows 260-char direct `.evcrate-tmp-*` path lengths.

## Security Considerations

- `synthetic-package-fixture.mjs` writes only inside `tmpdir()`.
- Benchmark script never touches real HOME or disables AV.

## Next Steps

- Run full repository release gate (`npm test`, `npm run release:check`, `npm run distribute:check`) before merging.
