# Phase 2: Backward-compatible compact receipts (`PROTOCOL_VERSION = 1`), caps, and CI split

## Context Links

- Overview: [plan.md](./plan.md)
- Reference: [reference-compatibility-and-migration.md](./reference-compatibility-and-migration.md)
- Previous phase: [phase-01-hot-path-and-verification.md](./phase-01-hot-path-and-verification.md)
- Reviews addressed: [0235 review](./reports/code-reviewer-261230-0235-publish-convergence-plan-review.md) (#2, #3, #4, #9d), [0240 reassessment](./reports/code-reviewer-261230-0240-publish-convergence-reassessment.md) (#1, #5), [0249 reassessment](./reports/code-reviewer-261230-0249-publish-convergence-reassessment.md) (#4), [0256 reassessment](./reports/code-reviewer-261230-0256-publish-convergence-reassessment.md) (#3, #4, #5a), [0718 reassessment](./reports/code-reviewer-261230-0718-publish-convergence-reassessment.md) (#3, #5b), [0724 reassessment](./reports/code-reviewer-261230-0724-publish-convergence-reassessment.md) (#3, #4b), and [0736 reassessment](./reports/code-reviewer-261230-0736-publish-convergence-reassessment.md) (#3, #4, Low)
- Candidate assessed: `feat/publication-test-speed` @ `393aea7a1c3f9e7f5cc0d3c1fb5c14e84f7b9728`
- Source baseline (`39eca1e6`): `src/protocol/{validation,publication-payloads,resource-control,resource-payloads,json}.ts`, `src/distribution/{publication,local-build}.ts`, `src/cli/{arguments,dispatch,compatibility-distribution,output}.ts`, `src/cli/interactive/{replaced-settings,publish-summary,publish-flow}.ts`, `tests/cli/publication.test.mjs`, `tests/fixtures/dam-hopper-v1/publish-apply.json`

## Overview

- **Priority:** P1 (removes production scaling cliffs without breaking `dam-hopper` v1 fixtures)
- **Status:** pending
- **Effort:** 4h
- **Description:** Ship **end-to-end** backward-compatible compact summary receipts (`PROTOCOL_VERSION = 1`, `changesMode: 'summary'` default, `< 4 KiB` all-7 receipt emitted by `publication.ts`), route `'publish.clean'` completely through `resource-control.ts` + `resource-payloads.ts` + `publication-payloads.ts` + `dispatch.ts` + `compatibility-distribution.ts` (keeping `PublicationHandler.clean?` optional so existing mocks stay green!), defer the `--clean` CLI flag itself to Phase 3 where `cleanPublication` lands, fix `targetDigest` to match `PublicationChange` + `compareCanonicalPaths`, lift protocol caps, and cherry-pick `393aea7a`'s CI stress split + pure unit guards (no `WeakMap` seam).

## Key Insights (Reassessment Fixes)

- **Clean staging — NO dead CLI flag in Phase 2:**
  - Phase 2 ships **live compact receipts** (`publication.ts` emits `summaries[]`, `local-build.ts` + `compatibility-distribution.ts` forward `changesMode`, `dispatch.ts` validates summaries) AND defines/routes the full `'publish.clean'` + `action: 'cleaned'` protocol contract (including `resource-payloads.ts:113-118, 150-152` and `resource-control.ts:153-169`).
  - `PublicationHandler.clean?` is **optional** so mocks in `tests/cli/dispatch.test.mjs:120,160` and `tests/cli/orchestration-command.test.mjs:19` keep passing unmodified.
  - The user-facing `evcrate publish --clean` CLI flag is wired in **Phase 3** alongside the real `cleanPublication` implementation.
- **Exact `validateResourceRecovery` contract (`resource-control.ts:153-160`):**
  - `kind === 'none'` requires `identity === 'none'`; `kind === 'required'` requires `identity !== 'none'`.
  - Therefore when `recover` returns `action: 'cleaned'` (`phases: []`), both `dispatch.ts` and `compatibility-distribution.ts:104-121` emit `status: 'recovered'` and **`recovery: { kind: 'required', identity: 'cleaned' }`**.
  - **`assertRecoveryCorrelation` (`dispatch.ts:261-277`):** in **Phase 2**, enforce `request.releaseId === null && payload.phases.length === 0` post-handler when `payload.action === 'cleaned'` (do NOT reject non-null `releaseId` pre-handler in `assertRecoveryRequestCorrelation` during Phase 2, because Phase 2 still runs the rollback engine!). Phase 3 moves the pre-mutation rejection to `recoverPublication` + `assertRecoveryRequestCorrelation`.
  - `publish.clean` returns `ResourceResult.status: 'ok'`, payload `{ scope, projectIdentity, action: 'none' | 'cleaned', adoptedCount, removedTempCount, removedLegacyCount }`; `output.ts` TTY text renders `'cleaned'` or `'nothing to clean'`.
- **Exact `targetDigest` & `buildTargetSummaries` formula:** `buildTargetSummaries(selectedTargets, scope, changes)` emits one entry per target in `selectedTargets` (empty targets hash `canonicalJsonBytes([])`), filters `REPLACED_SETTINGS[target][scope]` on **`action === 'update'` only** (`publish-summary.ts:47`), and hashes `[path, action, intendedHash]` sorted with zero-alloc `compareCanonicalPaths` (code-point order).
- **Exact `validatePhase` invariants on `summaries[]`:**
  - Exact 1:1 coverage of `selectedTargets` (no missing/duplicate/extra targets).
  - Every count/`*Total` is a non-negative safe integer; **sum of all 8 `counts` across ALL `summaries[]` is `<= MAX_PUBLICATION_CHANGES`**.
  - `conflictsTotal === counts.conflict`, `deletionsTotal === counts.delete`, `replacedSettingsTotal <= counts.update`.
  - Exact array lengths: `conflicts.length === Math.min(500, conflictsTotal)`, `deletions.length === Math.min(50, deletionsTotal)`, `replacedSettings.length === Math.min(50, replacedSettingsTotal)` (prevents `conflictsTotal: 3, conflicts: []`!).
  - `targetDigest` matches `/^[a-f0-9]{64}$/u`.
  - Every path in `conflicts`, `deletions`, and `replacedSettings` passes `relativeMetadataPath` + single-active-binding correlation check (matching `changes()` at `publication-payloads.ts:346-365`).
- **`validatePublishRequestPayload` (`:471`):** accepts exact keys `['scope', 'selectedTargets']` OR `['scope', 'selectedTargets', 'changesMode']`.
- **Closed 7-target allowlist reality:** 50-summary sizing & `MAX_PUBLICATION_BINDINGS = 256` are tested in pure unit helpers; Phase 4 E2E stress runs **15,050 files across all 7 real targets**.
- **`dam-hopper` v1 compatibility:** Keep `PROTOCOL_VERSION = 1` and accept legacy full-only `changes[]` payloads (`tests/fixtures/dam-hopper-v1/publish-apply.json` untouched).

## Canonical Compact Receipt Schema (Single Source of Truth)

- **`PublishRequestPayload`:** `{ scope, selectedTargets, changesMode?: 'summary' | 'full' }` (omitted defaults to `'summary'` for new CLI calls).
- **`CleanRequestPayload` / `CleanResultPayload` (`'publish.clean'`):**
  - Request: `{ scope, projectIdentity }`
  - Result (`status: 'ok'`): `{ scope, projectIdentity, action: 'none' | 'cleaned', adoptedCount: number, removedTempCount: number, removedLegacyCount: number }`
- **`RecoverResultPayload`:** `action: 'none' | 'recovered' | 'cleaned'`:
  - `'none'` → `phases: []`, `recovery: { kind: 'none', identity: 'none' }`
  - `'cleaned'` → `phases: []`, `recovery: { kind: 'required', identity: 'cleaned' }`
  - `'recovered'` → existing `phases` validation intact for legacy fixtures
- **`TargetSummaryRecord`:**
  ```ts
  {
    target: PersistedTarget,
    counts: {
      create: number, update: number, delete: number, preserve: number,
      'merge-create': number, 'merge-update': number, noop: number, conflict: number
    },
    conflicts: string[],        // capped at 500
    conflictsTotal: number,
    replacedSettings: string[], // capped at 50 (from src/protocol/replaced-settings.ts)
    replacedSettingsTotal: number,
    deletions: string[],        // capped at 50
    deletionsTotal: number,
    targetDigest: string        // sha256(canonicalJsonBytes(sorted [path, action, intendedHash]))
  }
  ```
  - **Dry-run / Apply phase record exact keys (`assertExactKeys`):**
    - **Summary mode (explicit `changesMode: 'summary'`):** `['phase', 'scope', 'selectedTargets', 'bindingOrder', 'changesMode', 'summaries']` (+ `['status', 'releaseId', 'retainedReleaseId']` for apply). **Omits** `changes`.
    - **Full mode (explicit `changesMode: 'full'`):** same as summary mode **plus** `'changes'`.
    - **Legacy v1 (compat):** exact legacy keys (`['phase', 'scope', 'selectedTargets', 'bindingOrder', 'changes']`, + apply status keys); omits `changesMode` and `summaries` (`dam-hopper-v1/publish-apply.json` passes unmodified).
  - **`assertPhaseCorrelation` (`dispatch.ts:218-234`):** accepts explicit summary records (`summaries` binding-prefix check), full records (checks both), AND legacy `{ changes: [] }` mock payloads (keeps `publication.test.mjs:24-36` and `interactive-targets.test.mjs:100-143` green).
  - **`'publish.clean'` routing in `dispatch.ts`:** add explicit branch in `dispatchRequest` (`dispatch.ts:339-341`) with **pre-handler `assertCleanRequestCorrelation`** (`projectIdentity` match before handler access!), calling `runtime.publicationHandler?.clean` (throwing `CAPABILITY_UNSUPPORTED` when absent until Phase 3 wires `cleanPublication` + `runTypedPublication('publish.clean', ...)`), and **post-handler `validateCleanResultPayload` + scope/identity correlation**. Note: `src/cli/request-file.ts` only reads bounded JSON and needs NO edits in Phase 2 or 3.

## Requirements

- **Functional:**
  - `--changes summary|full` wired on `evcrate publish` and `evcrate distribute publish|all` (default `'summary'`). Add explicit `acceptsChanges` guard in `arguments.ts` matching `acceptsScope` (`:226-237`): reject `--changes` on ineligible commands (`version`, `recover`, `distribute build|check|recover`, `--request-file`) with `USAGE_INVALID` (exit 2); reject invalid values (e.g. `--changes=bogus`) with `VALIDATION_INVALID` (exit 3, matching `--scope` and `--orchestration-mode` in `arguments.test.mjs:75, 89`).
  - `publication.ts` emits real compact `summaries[]` in default summary mode (omitting `changes[]`) and both `summaries[]` + `changes[]` in full mode; `local-build.ts` + `compatibility-distribution.ts` forward `changesMode`.
  - `'publish.clean'` routed in `RESOURCE_OPERATIONS`, `publicationResultSize` (`resource-control.ts:165-169`), `validateResourceRequestPayload` (`resource-payloads.ts:113-118`), `validateResourceResultPayload` (`resource-payloads.ts:150-152`), and `validatePublication*Payload`.
  - `PublicationHandler.clean?` is optional (mocks stay green).
  - `publish-summary.ts` and `publish-flow.ts` (`:95, :117`) guard on `conflictsTotal > 0` / `deletionsTotal > 0` (and carry `deletionsTotal`/`conflictsTotal` on `HarnessSummary`, never deriving totals from capped 50/500 arrays!; falls back to `phase.changes` only for legacy v1 payloads).
  - `assertApplyResultBudget` / `assertProjectApplyResultBudget` (`publication.ts:467-490, 786`) validate the payload matching `request.changesMode ?? 'summary'` (and pass `scanLeftovers = false` so project apply does not run `detectLegacyLeftovers` twice!).
- **Non-functional:**
  - All-7 HOME update summary receipt **< 4 KiB** (down from ~1.52 MiB); pure 50-summary budget test **< 64 KiB**.
  - Caps lifted: `MAX_PUBLICATION_BINDINGS = 256`, `MAX_PUBLICATION_CHANGES = 100_000`, `MAX_PUBLICATION_STATE_BYTES = 64 MiB`.
  - `JsonReader.number` uses sticky `/y` regex (zero `.slice()` per number).

## Related Code Files

- **Create:**
  - `src/protocol/replaced-settings.ts`
  - `.github/workflows/publication-stress.yml` (cherry-picked/adapted from `393aea7a`)
  - `tests/distribution/publication-result-budget.test.mjs` (adapted from `393aea7a`, no `WeakMap`)
  - `tests/distribution/stress-publication-result-limit.test.mjs` (adapted from `393aea7a`, direct `.evcrate-tmp-*` path guard)
- **Modify:**
  - `src/protocol/publication-payloads.ts`
  - `src/protocol/resource-control.ts`
  - `src/protocol/resource-payloads.ts`
  - `src/protocol/json.ts`
  - `src/distribution/publication.ts` (emit `summaries[]` based on `changesMode`; add optional `clean?` on `PublicationHandler`)
  - `src/distribution/local-build.ts` (forward `changesMode`)
  - `src/cli/interactive/replaced-settings.ts` (re-export from `src/protocol/replaced-settings.ts`)
  - `src/cli/arguments.ts` (`--changes summary|full` on `publish` and `distribute publish|all`)
  - `src/cli/dispatch.ts` (thread `changesMode`, summary correlation, `action: 'cleaned'` correlation & `recovery` tuple)
  - `src/cli/compatibility-distribution.ts` (forward `changesMode`, handle `action: 'cleaned'` `recovery` tuple)
  - `src/cli/output.ts` (TTY text for `publish.clean`: `'cleaned'` / `'nothing to clean'`)
  - `src/cli/interactive/publish-summary.ts` (consume `phase.summaries`)
  - `src/cli/interactive/publish-flow.ts` (summary preview)
  - `package.json` (`test:publication:stress`)
- **Test modify / verify:**
  - `tests/protocol/contracts.test.mjs`
  - `tests/cli/arguments.test.mjs`
  - `tests/cli/dispatch.test.mjs` (existing mocks stay green with optional `clean?`!)
  - `tests/cli/publication.test.mjs` (update `:117` to read `summaries` or pass `--changes=full`; part of `npm run test:cli`!)
  - `tests/cli/orchestration-command.test.mjs` (verify green unmodified!)
  - `tests/cli/interactive-targets.test.mjs` (update `:175-178` `assert.deepEqual` with `deletionsTotal`/`conflictsTotal`, `:236` dry run to pass `'--changes=full'` for `:252` `intendedHash`, and `:274` to pass `deletionsTotal: count`!)
  - `tests/distribution/publication-apply.test.mjs` (update `:412` 9,170-file result-limit test to pass `changesMode: 'full'` AND `:469` for summary/`--changes=full` so `test:publication` stays green after Phase 2!)
  - `tests/distribution/publication-vscode-home.test.mjs` (update `:91` for summary/`--changes=full`)
  - `tests/distribution/publication-phase08-prune-and-upgrade.test.mjs` (update `:777` for summary/`--changes=full`)
  - `tests/distribution/publication-kill-publish.test.mjs` (update `:128` to pass `--changes=full` until Phase 4 deletes it!)
  - `tests/distribution/publication-recovery.test.mjs` (update `:1199-1203` to pass `changesMode: 'full'` until Phase 4 deletes it!)
  - `tests/distribution/validation-and-rollout.test.mjs` (update `:116-118` to assert `summaries` or pass `--changes=full` instead of vacuous `flatMap(({ changes }) => changes)`!)
  - `tests/integration/dam-hopper-fixtures.test.mjs` (verify green unmodified!)

## Implementation Steps

### `compact-receipt-protocol-v2`
1. Create `src/protocol/replaced-settings.ts` (moved from `src/cli/interactive/replaced-settings.ts`); re-export from interactive file.
2. In `src/protocol/publication-payloads.ts`:
   - Lift `MAX_PUBLICATION_BINDINGS` `16 → 256`, `MAX_PUBLICATION_CHANGES` `10_000 → 100_000`, `MAX_PUBLICATION_STATE_BYTES` `16 → 64 MiB`.
   - Allow optional `changesMode?: 'summary' | 'full'` in `validatePublishRequestPayload` (accepting exact keys `['scope', 'selectedTargets']` or `['scope', 'selectedTargets', 'changesMode']`).
   - Implement `TargetSummaryRecord`, `buildTargetSummaries(selectedTargets, scope, changes)` (1 entry per selected target, `REPLACED_SETTINGS[target][scope]` on `action === 'update'` only, `[path, action, intendedHash]` sorted with `compareCanonicalPaths`).
   - Enforce all `validatePhase` invariants on `summaries[]` (1:1 `selectedTargets`, safe ints `<= MAX_PUBLICATION_CHANGES`, `*Total` equality/bounds, array caps, 64-hex `targetDigest`, `relativeMetadataPath` + single-binding checks) and accept legacy v1 full-only `changes[]` payloads.
   - Add `validateCleanRequestPayload`, `validateCleanResultPayload`, and extend `RecoverResultPayload` with `action: 'cleaned'` (`phases: []`).
3. Route `'publish.clean'` in `src/protocol/resource-control.ts` (`RESOURCE_OPERATIONS` + `publicationResultSize`) AND `src/protocol/resource-payloads.ts` (`:113-118`, `:150-152`).
4. Switch `JsonReader.number` (`src/protocol/json.ts:108`) to sticky `/y` regex.
5. Add tests in `tests/protocol/contracts.test.mjs` covering summary, full, legacy v1, `publish.clean` via `validateResourceRequest`/`validateResourceResult`, `action: 'cleaned'` `recovery` tuple, binding boundary (256/257), and `targetDigest` code-point sorting.

### `wire-compact-cli-consumers`
1. Update `src/distribution/publication.ts`: emit `summaries[]` (and omit `changes[]` in `'summary'` mode!) from `publishDryRun` / `publishApply`; thread `request.changesMode ?? 'summary'` into `assertApplyResultBudget` / `assertProjectApplyResultBudget` (`:467-490, 786`, passing `scanLeftovers = false` in budget check!); add optional `clean?` on `PublicationHandler`.
2. Forward `changesMode` in `src/distribution/local-build.ts`, `src/cli/compatibility-distribution.ts`, `src/cli/arguments.ts` (`--changes summary|full` with explicit `acceptsChanges` guard matching `acceptsScope` at `:226-237`; `USAGE_INVALID` on ineligible commands, `VALIDATION_INVALID` on invalid value matching `--scope`/`--orchestration-mode`), and `src/cli/dispatch.ts`.
3. Update `dispatch.ts`: route `'publish.clean'` in `dispatchRequest` (`:339-341`) with pre-handler `assertCleanRequestCorrelation` (`projectIdentity` match before handler access!), post-handler `validateCleanResultPayload` + scope/identity correlation (throwing `CAPABILITY_UNSUPPORTED` if `handler?.clean` absent until Phase 3); update `assertPhaseCorrelation` for `summaries[]` while keeping legacy `{ changes: [] }` mock payloads valid; update `assertRecoveryCorrelation` (post-handler check requiring `request.releaseId === null && payload.phases.length === 0` for `action === 'cleaned'`, emitting `recovery: { kind: 'required', identity: 'cleaned' }`; do NOT reject non-null `releaseId` pre-handler in Phase 2!). Same `recovery` tuple in `compatibility-distribution.ts:104-121`.
4. Update `output.ts` TTY text for `publish.clean` (`'cleaned'` / `'nothing to clean'`).
5. Update `publish-summary.ts` + `publish-flow.ts` (`:95, :117`) to read `phase.summaries`, carry `deletionsTotal`/`conflictsTotal` on `HarnessSummary`, and guard on `*Total > 0`! Update `tests/cli/publication.test.mjs:122`, `tests/cli/interactive-targets.test.mjs` (`:175`, `:236` `--changes=full`, `:274` `deletionsTotal: count`), `tests/distribution/validation-and-rollout.test.mjs:116-118`, and all 5 `test:publication` readers (`publication-apply.test.mjs:412, 469`, `publication-vscode-home.test.mjs:91`, `publication-phase08-prune-and-upgrade.test.mjs:777`, `publication-kill-publish.test.mjs:128`, `publication-recovery.test.mjs:1199-1203`). Verify `dam-hopper-fixtures.test.mjs` and `orchestration-command.test.mjs` pass.

### `reuse-stress-workflow-and-guards`
1. Add `test:publication:stress` to `package.json` and `.github/workflows/publication-stress.yml` (cherry-picked/adapted from `393aea7a`; note `push` branch trigger decision in `plan.md`).
2. Create `tests/distribution/publication-result-budget.test.mjs` (pure unit tests, zero `WeakMap`): byte-length-before-schema, `maxChanges`, 4-key error privacy, and 50-object `buildTargetSummaries` `< 64 KiB`.
3. Create `tests/distribution/stress-publication-result-limit.test.mjs`: `--changes=full` 2 MiB boundary + direct `.evcrate-tmp-<pid>-<16hex>.tmp` Windows 260-char path guard (replacing obsolete `stage/` check).

## Todo List

```evcrate-tasks
[
  {
    "id": "compact-receipt-protocol-v2",
    "title": "Add summary receipts, publish.clean routing in resource-payloads, caps, sticky JsonReader",
    "blocked_by": ["eliminate-duplicate-plan-io"],
    "allowed_files": ["src/protocol/publication-payloads.ts", "src/protocol/resource-control.ts", "src/protocol/resource-payloads.ts", "src/protocol/replaced-settings.ts", "src/protocol/json.ts", "src/cli/interactive/replaced-settings.ts", "tests/protocol/contracts.test.mjs"],
    "constraints": ["Keep PROTOCOL_VERSION = 1 and accept legacy v1 full-only changes[] payloads.", "validatePublishRequestPayload accepts ['scope','selectedTargets'] or plus 'changesMode'; validatePhase enforces exact preview lengths (=== Math.min(cap, *Total)), sum of all 8 counts across summaries[] <= MAX_PUBLICATION_CHANGES, 1:1 targets, 64-hex targetDigest, relativeMetadataPath + single-binding checks.", "buildTargetSummaries(selectedTargets, scope, changes) filters REPLACED_SETTINGS[target][scope] on action==='update' only and hashes [path, action, intendedHash] sorted with compareCanonicalPaths.", "Route publish.clean in BOTH resource-control.ts and resource-payloads.ts; no WeakMap seams."],
    "acceptance": ["validateResourceRequest/Result validate publish.clean and all summaries[] invariants; action 'cleaned' allows empty phases; MAX_PUBLICATION_BINDINGS=256, MAX_PUBLICATION_CHANGES=100000, MAX_PUBLICATION_STATE_BYTES=64 MiB; REPLACED_SETTINGS in src/protocol/; sticky JsonReader.number."],
    "verification": ["Run npm run build && npm run test:protocol; verify exit 0."]
  },
  {
    "id": "wire-compact-cli-consumers",
    "title": "Emit real compact summaries from publication.ts and wire CLI/dispatch/compatibility layers",
    "blocked_by": ["compact-receipt-protocol-v2"],
    "allowed_files": ["src/distribution/publication.ts", "src/distribution/local-build.ts", "src/cli/arguments.ts", "src/cli/dispatch.ts", "src/cli/compatibility-distribution.ts", "src/cli/output.ts", "src/cli/interactive/publish-summary.ts", "src/cli/interactive/publish-flow.ts", "tests/cli/arguments.test.mjs", "tests/cli/dispatch.test.mjs", "tests/cli/publication.test.mjs", "tests/cli/orchestration-command.test.mjs", "tests/cli/interactive-targets.test.mjs", "tests/distribution/publication-apply.test.mjs", "tests/distribution/publication-vscode-home.test.mjs", "tests/distribution/publication-phase08-prune-and-upgrade.test.mjs", "tests/distribution/publication-kill-publish.test.mjs", "tests/distribution/publication-recovery.test.mjs", "tests/distribution/validation-and-rollout.test.mjs", "tests/integration/dam-hopper-fixtures.test.mjs"],
    "constraints": ["Keep PublicationHandler.clean? optional so existing mocks pass.", "Add acceptsChanges guard in arguments.ts (USAGE_INVALID on ineligible commands; VALIDATION_INVALID on invalid value matching --scope/--orchestration-mode).", "Thread request.changesMode ?? 'summary' into assertApplyResultBudget and assertProjectApplyResultBudget (passing scanLeftovers = false).", "Carry deletionsTotal/conflictsTotal on HarnessSummary in publish-summary.ts, guard conflictsTotal/deletionsTotal > 0 in publish-flow.ts (:95, :117), and update interactive-targets.test.mjs (:175, :236 --changes=full, :274 deletionsTotal: count).", "Route publish.clean in dispatch.ts:339-341 with pre-handler assertCleanRequestCorrelation + post-handler validateCleanResultPayload (CAPABILITY_UNSUPPORTED until Phase 3).", "Enforce releaseId===null for action 'cleaned' post-handler in assertRecoveryCorrelation (do NOT reject pre-handler in Phase 2).", "Update all 5 test:publication readers (publication-apply:412,469, publication-vscode-home:91, publication-phase08:777, publication-kill-publish:128, publication-recovery:1199-1203), publication.test.mjs:122, and validation-and-rollout:116-118; do not modify dam-hopper-v1/publish-apply.json."],
    "acceptance": ["publish and distribute publish|all emit <4 KiB summaries[] by default; --changes=full enforces 2 MiB; acceptsChanges rejects ineligible commands; publish-summary shows exact totals past 50/500 caps; all Phase 2 CLI and test:publication readers pass."],
    "verification": ["Run npm run build && node --test tests/cli/arguments.test.mjs tests/cli/dispatch.test.mjs tests/cli/publication.test.mjs tests/cli/orchestration-command.test.mjs tests/cli/interactive-targets.test.mjs tests/distribution/validation-and-rollout.test.mjs tests/distribution/publication-vscode-home.test.mjs tests/distribution/publication-recovery.test.mjs tests/integration/dam-hopper-fixtures.test.mjs; verify exit 0."]
  },
  {
    "id": "reuse-stress-workflow-and-guards",
    "title": "Add publication-stress CI workflow and pure budget guard tests (no WeakMap seam)",
    "blocked_by": ["wire-compact-cli-consumers"],
    "allowed_files": ["package.json", ".github/workflows/publication-stress.yml", "tests/distribution/publication-result-budget.test.mjs", "tests/distribution/stress-publication-result-limit.test.mjs"],
    "constraints": ["Test 50-summary sizing in pure unit helper without inventing fake targets past PERSISTED_TARGETS.", "Check direct .evcrate-tmp-* Windows path length instead of obsolete stage/ path."],
    "acceptance": ["test:publication:stress isolated in CI workflow; pure guard tests verify 50-summary <64 KiB, full-mode >2 MiB rejection, maxChanges validation, and 4-key error privacy."],
    "verification": ["Run node --test tests/distribution/publication-result-budget.test.mjs; verify exit 0."]
  }
]
```

- [ ] <!-- evcrate-task:compact-receipt-protocol-v2 --> Add summary receipts, publish.clean routing in resource-payloads, caps, sticky JsonReader
- [ ] <!-- evcrate-task:wire-compact-cli-consumers --> Emit real compact summaries from publication.ts and wire CLI/dispatch/compatibility layers
- [ ] <!-- evcrate-task:reuse-stress-workflow-and-guards --> Add publication-stress CI workflow and pure budget guard tests (no WeakMap seam)

## Success Criteria

- `npm run build`, `npm run test:protocol`, scoped CLI tests, `orchestration-command.test.mjs`, `dam-hopper-fixtures.test.mjs`, and `publication-result-budget.test.mjs` exit 0.
- Real `publication.ts` all-7 HOME update receipt drops to **< 4 KiB** in default summary mode; pure 50-summary test **< 64 KiB**.

## Risk Assessment

- **Risk:** External scripts reading `phases[0].changes[]` break on default summary mode.
  - **Mitigation:** `--changes=full` restores inline `changes[]`; `PROTOCOL_VERSION = 1` + legacy v1 validator preserves existing fixtures.

## Security Considerations

- Bounded `conflicts` (500), `deletions` (50), `replacedSettings` (50) prevent stdout amplification while preserving exact `*Total` counts.
- 4-key error envelope strips internal `detail` unless `--debug`.

## Next Steps

- Proceed to [Phase 3](./phase-03-convergence-engine-and-clean.md).
