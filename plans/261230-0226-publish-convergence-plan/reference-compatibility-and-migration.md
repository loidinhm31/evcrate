# Reference: Compatibility, Migration, `393aea7a` Triage, Ceilings, and Benchmarks

Companion to [plan.md](./plan.md). All baseline facts verified against `39eca1e6289eaddfff214063ba0b62efdecf5dc2` and `393aea7a1c3f9e7f5cc0d3c1fb5c14e84f7b9728`. Reviews addressed: [0235 review](./reports/code-reviewer-261230-0235-publish-convergence-plan-review.md), [0240 reassessment](./reports/code-reviewer-261230-0240-publish-convergence-reassessment.md), [0249 reassessment](./reports/code-reviewer-261230-0249-publish-convergence-reassessment.md), [0256 reassessment](./reports/code-reviewer-261230-0256-publish-convergence-reassessment.md), [0718 reassessment](./reports/code-reviewer-261230-0718-publish-convergence-reassessment.md), [0724 reassessment](./reports/code-reviewer-261230-0724-publish-convergence-reassessment.md), and [0736 reassessment](./reports/code-reviewer-261230-0736-publish-convergence-reassessment.md).

## 1. Compatibility & Breaking-Change Matrix

| Surface | Before (`39eca1e6`) | After (Phases 1–4) | Breaking? | Migration / Compatibility Note |
|---|---|---|---|---|
| `PROTOCOL_VERSION` | `1` | **`1` (unchanged)** | No | Legacy v1 full-only `changes[]` (`dam-hopper-v1/publish-apply.json`) keeps validating unmodified. |
| `evcrate publish --dry-run\|--apply` | Supported | Supported + `--changes summary\|full` (Phase 2, `acceptsChanges` guard: `USAGE_INVALID` exit 2 on ineligible commands, `VALIDATION_INVALID` exit 3 on invalid value), `--clean` (Phase 3, mutually exclusive with `--dry-run`, `--apply`, **and `--changes`**) | Additive | Default JSON output switches to compact `summaries[]` (`changesMode: 'summary'`). |
| `evcrate distribute publish\|all` | Supported | Supported + `--changes summary\|full` | Additive | Forwarded via `local-build.ts` + `compatibility-distribution.ts`. |
| `publish --json` stdout payload | `phases[0].changes[]` inline (~1.52 MiB all-7) | `phases[0].summaries[]` (< 4 KiB); `changes[]` only in `'full'` mode | **Yes (default JSON callers)** | `targetDigest` hashes `[path, action, intendedHash]` sorted with zero-alloc `compareCanonicalPaths`. External consumers pass `--changes=full`. |
| `publish.clean` operation | Absent | Routed in `RESOURCE_OPERATIONS`, `publicationResultSize`, `resource-payloads.ts`, `dispatch.ts:339-341` (pre-handler `assertCleanRequestCorrelation`, post-handler `validateCleanResultPayload`, Phase 3 `runTypedPublication` fallback) | Additive | Returns `status: 'ok'`, `{ scope, projectIdentity, action: 'none' \| 'cleaned', adoptedCount, removedTempCount, removedLegacyCount }`. TTY: `'cleaned'` / `'nothing to clean'`. Throws `CAPABILITY_UNSUPPORTED` in Phase 2 until Phase 3 wires `cleanPublication`. |
| `PublicationHandler.clean?` | Absent | Optional method on `PublicationHandler` | No | Existing test mocks (`dispatch.test.mjs:120,160`, `orchestration-command.test.mjs:19`) keep passing unmodified. |
| `evcrate recover` CLI | Rolls back/finishes journal v1–v4; creates `recovered-<id>/` | Thin compatibility alias calling `cleanPublication`; `action: 'none' \| 'cleaned'` (`phases: []`) | **Behavioral (owner-approved)** | Supersedes `261223-1745-publish-recovery` #1–#5. Emits `recovery: { kind: 'required', identity: 'cleaned' }` in `dispatch.ts` and `compatibility-distribution.ts:104-121`; Phase 2 checks `releaseId === null` post-handler (`assertRecoveryCorrelation`), Phase 3 rejects pre-mutation (`recoverPublication` + `assertRecoveryRequestCorrelation`). Interactive `recover-flow.ts:61` keeps calling `['recover', ...]`. |
| `REPLACED_SETTINGS` | `src/cli/interactive/replaced-settings.ts` | Moved to `src/protocol/replaced-settings.ts` (re-exported from interactive path) | Internal | Avoids reverse `src/distribution -> src/cli` dependency. |
| `locking.ts` marker helpers & sync | `readReleaseMarker`/`writeReleaseMarker` + `:89` `fsyncSync` | **Retained unchanged** | No | Keeps `distribution-primitives.test.mjs:132-146, 234-235` and `:476` (`EIO` sync failure) green. |
| `process-identity.ts` Windows probe | `Get-WmiObject` | **Retained unchanged** | No | WinPS 5.1 measured 394 ms vs 410 ms CIM; runs only on reused-PID stale locks (not hot path). |
| Persistent state files | `release-marker.json` v1–v3 (incl. Python v1), `publication-journal.json` v1–v4, `.legacy-cleanup.json`, `release-*`/`.evcrate-publish-*`, `stage/`, `backups/`, `progress/<n>.json` | `ownership.json` v4 (nullable `build_manifest_*` for Python v1 `--clean` synthesis; empty `selected_targets`/`binding_order` if legacy-only) & per-target `intent.json` v1 (records `create`, `update`, AND `noop` + carried-forward `delete`/`update`, `<=2`/path), `publish.lock`, `.evcrate-tmp-<pid>-<16hex>.tmp` (Phase 3) | **Forward-only** | Legacy journal decodes v1 flat vs v2–v4 nested `previous_managed_paths` and filters adoption to `file` `create`/`update` non-`advisor-controller`/non-`gemini` hash matches. `--clean` always deletes leftover markers/journals/`.legacy-cleanup.json` even when `ownership.json` exists, and short-circuits `'none'` on absent HOME or project `stateRoot`. File deletes use `unlinkSync`. |
| `installedPublicationTargets` | Reads `release-marker.json`; throws `RECOVERY_FAILED` on journal | Reads `ownership.json` v4 (fallback legacy marker); `PUBLICATION_FAILED` on corrupt marker/ownership; `RECOVERY_FAILED` on legacy journal, `promoting`/Python v1 `in_progress` marker, or corrupt `intent.json`; tolerates valid `intent.json` | No | Preserves `publication-installed-targets.test.mjs:145-149, 171` and `interactive-targets.test.mjs:436-447`. |
| `build-manifest.json` | Schema v3; hashes all 7 targets | Schema v3; keeps full `applicableOutputPaths` for `assertOwners`/key equality, hashes only `selectedTargets` keys | No | Single manifest path; `distribute:check` & installer `.sha256` still hash full package. |
| Rollout gate (`installed-lifecycle-assertions.cjs`) | Op-0 failure, asserts rollback | **Op-1 failure**, asserts partial write + `--clean`/`recover` + convergence (HOME hash unchanged) | Internal | `npm run test:distribution:rollout` verifies real partial convergence. |
| Rollback of this upgrade | N/A | **Not required (forward-only)** | Explicit | Downgrading to older EVCrate requires `evcrate publish --clean` and republishing with that older binary. |

## 2. Scaling Ceilings (Complete Verified Map)

| Ceiling | Location (`39eca1e6`) | Current Limit | Measured ($H=7$, 5,830 files) | Breaks At | New Limit / Fix |
|---|---|---|---|---|---|
| `MAX_PUBLICATION_BINDINGS` | `src/protocol/publication-payloads.ts:60` | 16 | 12 project (75.0%), 8 HOME | $H = 9–11$ | **256** (Phase 2; pure unit test) |
| `MAX_PUBLICATION_RESULT_BYTES` | `src/protocol/publication-payloads.ts:48` | 2 MiB (2,044 KiB reserve) | 1,519.4 KiB (74.3%) update | $H \approx 10$ | **< 4 KiB** default summary (Phase 2) |
| `MAX_PUBLICATION_CHANGES` | `src/protocol/publication-payloads.ts:59` | 10,000 | 5,830 (58.3%) | $H \approx 12$ | **100,000** (Phase 2; 15,050-file E2E stress) |
| `assertLegacyWorkspaceTree` cap | `src/distribution/publication-recovery.ts:671` | 10,000 nodes | 17,481 nodes on full update | $N \ge 3,333$ | **Removed** (Phase 3 iterative safe cleaner) |
| `MAX_PUBLICATION_STATE_BYTES` | `src/protocol/publication-payloads.ts:49` | 16 MiB | 3.32–4.44 MiB journal; 573 KiB marker | $H \approx 25$ | **64 MiB** + compact `ownership.json` (Phase 2–3) |
| `readBoundedFile` JS copy | `src/filesystem/hashing.ts:107` | `Uint8Array.from` | 102 MiB copied byte-by-byte | Linear $O(B)$ | **Zero-copy `Uint8Array` view** (Phase 1) |
| RAM triple-buffering | `publication-plan.ts:318-331` | ~512 MiB / heap | ~200–300 MiB peak | $H \approx 20–30$ | **Single buffer / lazy read** (Phase 1) |
| Code-point sort allocs | `canonical-json.ts:24-31`, `hashing.ts:112-119` | 2 arrays / comparison | $O(N \log N)$ churn | 15k-file serialization | **Zero-alloc `codePointAt` loop** (Phase 1) |
| `managed.includes(stale)` / leftovers | `publication-plan.ts:460`, `legacy-leftovers.ts:300-314` | $O(F^2)$ / $O(L \times F)$ | Slows steeply with $F$ | Large $F$ | **`Set` lookups + skip absent parents** (Phase 1) |
| `MAX_RETAINED_RELEASE_BYTES` | `src/distribution/publication.ts:36` | 512 MiB | 102.35 MiB backup | $H \approx 35$ | **Removed** (no backup retention in Phase 3) |
| `JsonReader.number` slicing | `src/protocol/json.ts:108` | CPU time | ~35k slices on 4.44 MiB | Multi-MB JSON | **Sticky `/y` regex** (Phase 2) |
| `MAX_BUILD_MANIFEST_BYTES` | `src/distribution/manifest.ts:9` | 8 MiB | 417.9 KiB aggregate | $H \approx 137$ | Unchanged |
| `PERSISTED_TARGETS` allowlist | `src/protocol/validation.ts:6` | 7 targets (closed) | 7/7 | 8th harness | **Kept closed** (out of scope; YAGNI) |

## 3. Triage of Candidate `feat/publication-test-speed` (`393aea7a`)

| Artifact in `393aea7a` | Disposition | Rationale |
|---|---|---|
| `.github/workflows/publication-stress.yml` | **REUSE (cherry-pick in Phase 2)** | Isolates multi-minute stress job from default `test:publication`; note currently watches `push` to `main` only (see `plan.md` Open Decisions for `develop`). |
| `package.json` `test:publication:stress` script | **REUSE (Phase 2)** | Clean split between fast dev tests and heavy stress suite. |
| `tests/distribution/publication-result-budget.test.mjs` | **REUSE (adapt, no `WeakMap`)** | Pure unit checks for byte-length-before-schema, `maxChanges`, 4-key error privacy, 50-summary sizing. |
| `tests/distribution/stress-publication-result-limit.test.mjs` | **REUSE (adapt)** | Replace obsolete `stage/` path check with direct `.evcrate-tmp-*` Windows 260-char path check; expand to 15,050 files across 7 real targets. |
| `src/distribution/publication-result-budget.ts` `WeakMap` seam | **SUPERSEDE** | Unneeded once summary receipts + pure unit guard tests exist. |
| Merging `393aea7a` before Phase 1 | **NOT RECOMMENDED** | Creates merge conflicts in `publication.ts`, `publication-plan.ts`, and `publication-apply.test.mjs`. |

## 4. Benchmark Protocol

Prior scratch numbers came from external Orca chat-scratch reports not checked into git. Run `scripts/benchmarks/publication-benchmark.mjs` at **Baseline (`39eca1e6`)**, **Post-Phase 1**, and **Post-Phase 4** for reproducible in-repo measurements:

- **Scenarios:** (1) 1-target `omp` create/update/noop (HOME & project); (2) all 7 real targets create/update/noop (HOME & project); (3) **15,050 files across 7 real targets** create/noop (Phase 4); (4) `npm run test:publication` & `npm run test:publication:smoke` wall times.
- **Sampling:** 1 warmup (discarded) + 3 measured runs; report median + min/max.
- **Metrics:** `wallMs`, non-overlapping `phaseMs` (`verify`, `plan`, `apply` via `onPhaseTiming`), `peakRssMb`, `resultBytes`, `stateBytes`, `platform`, `nodeVersion`.
- **Durability & environment notes:** Record Windows Defender/AV status and filesystem (`NTFS` vs `ext4`/tmpfs). Linux production retains intentional per-file `fsyncSync(descriptor)` in `atomic.ts:89` when `shouldSync()` is true (prevents 0-byte files on ext4/XFS). Mark unrun platforms explicitly.

## 5. Rejected Alternatives

- **`node:sqlite` WAL:** `BEGIN IMMEDIATE` conflicts with per-file commits (needs `EXCLUSIVE` mode or external OS lock); does not eliminate DB-vs-FS split-brain; Node `22.19` `ExperimentalWarning`; NFS/SMB WAL corruption; Windows `-shm` `EBUSY`.
- **Directory/junction switch:** Incompatible with shared user dirs (`.claude/`, `.gemini/config/`, `.codex/`, `.agents/`), Git project scope, and symlink-hostile harnesses.
- **NDJSON WAL keeping 1,467-LOC rollback engine:** Superseded by owner directive (2026-12-30).
- **Dynamic plugin/target registry (>7 targets):** Out of scope (YAGNI) while repo enforces closed 7-target `PERSISTED_TARGETS`.
