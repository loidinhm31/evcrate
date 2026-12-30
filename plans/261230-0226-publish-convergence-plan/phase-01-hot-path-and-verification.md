# Phase 1: Hot-path I/O, per-target verification, and baseline benchmark

## Context Links

- Overview: [plan.md](./plan.md)
- Reference: [reference-compatibility-and-migration.md](./reference-compatibility-and-migration.md)
- Reviews addressed: [0235 review](./reports/code-reviewer-261230-0235-publish-convergence-plan-review.md) (#5, #7b, #9), [0240 reassessment](./reports/code-reviewer-261230-0240-publish-convergence-reassessment.md) (#3, #7), [0249 reassessment](./reports/code-reviewer-261230-0249-publish-convergence-reassessment.md) (#2, #6a/b), and [0256 reassessment](./reports/code-reviewer-261230-0256-publish-convergence-reassessment.md) → [0718 reassessment](./reports/code-reviewer-261230-0718-publish-convergence-reassessment.md) (#5a)
- Source baseline (`39eca1e6`): `src/filesystem/{hashing,paths,atomic}.ts`, `src/protocol/canonical-json.ts`, `src/distribution/{manifest,build-resolution,publication-inventory,publication-plan,publication,legacy-leftovers}.ts`
- External context: `researcher-261230-0209-publication-scaling-architecture.md` and `code-reviewer-261230-0219-publication-scaling-assessment.md` (Orca chat-scratch, outside git; `baseline-publish-benchmark` records reproducible in-repo baselines).

## Overview

- **Priority:** P1 (universal win; establishes reproducible in-repo baseline before removing rollback)
- **Status:** completed
- **Effort:** 4h
- **Evidence:** [phase1-comparison-summary.md](./benchmarks/phase1-comparison-summary.md) (4-cell `39eca1e6` vs `4d97463e`, `--warmup 1 --runs 3`, isolated `maxRSS`)
- **Description:** Capture phase-instrumented baseline benchmarks, then remove compounding I/O amplification: per-file 1 MiB buffers, `Uint8Array.from` copy, `Buffer.from(bytes)` write copy (`atomic.ts:86`), array-allocating code-point sorts, repeated ancestor `lstatSync` walks above roots, aggregate $H$-target hashing, duplicate/triple reads & RAM copies, $O(F^2)$ stale-delete/leftover scans, and clean-project double planning — while keeping every `test:primitives` security and lock-sync invariant intact.

## Key Insights

- `hashFile` (`src/filesystem/hashing.ts:48`) allocates 1 MiB per file; `readBoundedFile` (`:107`) calls `Uint8Array.from(bytes)` (full JS copy).
- **Windows symlink security invariant (`O_NOFOLLOW === 0`):** Standalone `hashFile`/`readBoundedFile` MUST keep pre-open leaf `lstatSync` (on Windows `openSync` follows symlinks so `fstatSync(fd).isFile()` is `true`!) and standalone `hashFile` MUST keep post-read swap verification (`tests/filesystem/distribution-primitives.test.mjs:61-91`). Only tree walkers use internal `hashFileOpened`/`readBoundedFileOpened` after `dirent` inspection (with `lstatSync` fallback on unknown/Windows reparse dirents), returning `{ ..., size }` from `fstatSync(fd)`.
- **`containedPath` relative walk invariant:** `src/filesystem/paths.ts:47-58` MUST validate `resolvedRoot` ancestry once AND walk every relative segment below `resolvedRoot` (rejecting intermediate symlink dirs even when leaf does not exist — `distribution-primitives.test.mjs:114`).
- **`assertBefore` ordering in Phase 1:** Remove the duplicate call at `publication.ts:242` (inside `promoteOperation`), **KEEP `:626`** (before `stageOperation`) so CAS mismatch fails BEFORE creating `stage/` or `progress/` artifacts.
- **Zero-alloc code-point comparison:** `compareCodePoints` (`src/protocol/canonical-json.ts:24-31`) and `compareCanonicalPaths` (`src/filesystem/hashing.ts:112-119`) allocate 2 arrays per comparison ($O(N \log N)$); replacing with zero-alloc `codePointAt` loops speeds up 15k-file state serialization.
- **`Get-WmiObject` left untouched:** Empirical WinPS 5.1 probe measured `Get-WmiObject` 394 ms vs `Get-CimInstance` 410 ms (and it runs only on reused-PID stale locks, never hot path). Leaving `process-identity.ts` unchanged avoids zero-benefit churn in `publication-lock-owner.test.mjs:184-259`.
- **Cross-drive project & Windows `rmdirSync`:** Project pre-lock preflight skips `preflightStateVolume` (supports `C:` state / `D:` repo and `/tmp` vs `$HOME`). Post-lock non-recursive `rmdirSync(projectState)` ignores `ENOENT`, `ENOTEMPTY`, `EBUSY`, and `EPERM`.
- **`locking.ts:89` `fsyncSync` left unconditional:** `tests/filesystem/distribution-primitives.test.mjs:476` overrides `fs.fsyncSync` to throw `EIO` under `node --test` (`shouldSync() === false`) and asserts `withPublishLock` fails without running the callback! Gating it breaks `test:primitives` with zero production gain (runs once per publish, ~1 ms).
- **Linux `fsyncSync` note:** `atomic.ts:89` keeps per-file `fsyncSync(descriptor)` when `shouldSync()` is true on Linux production (intentional power-loss durability preventing 0-byte files on ext4/XFS); `atomic.ts:86` drops the redundant `Buffer.from(bytes)` copy by passing `bytes` directly to `writeSync`.

## Requirements

- **Functional:**
  - Single/multi-target publish hashes only `selectedTargets` entries inside `build-manifest.json` `output_hashes`; `resolveBuild` keeps `applicableOutputPaths` FULL so `assertOwners` (`:151`) and `output_hashes` key equality (`:152`) stay valid; `distribute:check` still hashes all targets.
  - All `tests/filesystem/distribution-primitives.test.mjs` security checks pass (root/nested/leaf symlinks, `containedPath(root, 'escape/file')`, standalone `hashFile` post-read swap check).
  - `writeAtomicProjectionFile` accepts optional `{ executable?, syncDir? }` (default `syncDir: true`). **Note:** keep existing `atomic.ts:82` temp filename pattern in Phase 1 (defer `.evcrate-tmp-*` rename to Phase 3 so `publication-recovery.ts:480` stays intact through Phases 1–2!).
  - `PublicationOptions` gains optional `onPhaseTiming?: (phase: 'verify' | 'plan' | 'apply', ms: number) => void` hook so benchmark `phaseMs` never double-counts.
- **Non-functional:**
  - Zero new npm dependencies; zero wire/CLI breaking changes.
  - Reproducible baseline & post-Phase-1 numbers recorded inside repo benchmark output.

## Architecture

1. **Single-pass fs & zero-alloc helpers (`hashing.ts`, `paths.ts`, `atomic.ts`, `canonical-json.ts`):**
   - Module-level `HASH_SCRATCH = Buffer.allocUnsafe(64 * 1024)` (synchronous `readSync` loop).
   - Standalone `hashFile` / `readBoundedFile`: keep pre-open leaf `lstatSync`, swap verification (`hashFile`), and POSIX `O_NOFOLLOW`; drop only redundant *ancestor* re-walk inside `hashFile`'s post-read check (verify leaf `lstat` + `fstat` dev/ino/size).
   - Internal `hashFileOpened(path)` / `readBoundedFileOpened(path, maxBytes)`: return `{ hash, size }` / `{ bytes, size }` via `fstatSync(fd)` for trusted DFS walkers (`collectTree`, `completeTreeHash`, `listPublicationFiles`).
   - Replace `Uint8Array.from(bytes)` (`hashing.ts:107`) with zero-copy `new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)`.
   - Zero-alloc `codePointAt` loop in `compareCanonicalPaths` (`hashing.ts:112-119`) and `compareCodePoints` (`canonical-json.ts:24-31`).
   - `containedPath` (`paths.ts:47-58`): call `assertNoSymlinkAncestors(resolvedRoot)` once, then walk ONLY relative segments below `resolvedRoot` checking `lstatSync` (rejecting symlinks even for non-existent leaves!).
   - `atomic.ts`: pass `bytes` directly to `writeSync` (drop `Buffer.from(bytes)` copy at `:86`), check parent once before write (keep leaf `lstat` before rename), add `syncDir?: boolean` option to `writeAtomicProjectionFile` (keeping boolean 3rd arg compatibility), and note optional bounded short retry on Windows `EPERM`/`EBUSY` `renameSync` (`:103`). Keep `atomic.ts:82` temp name unchanged until Phase 3!
2. **Subset output hashing (`manifest.ts`, `build-resolution.ts`):**
   - Add `subsetKeys?: ReadonlySet<string>` to `BuildVerificationOptions` and forward through `verifyBuild` (`src/distribution/manifest.ts:127-142`) into `verifyOutputHashes(manifest, outputs, subsetKeys)` (only when `isConsumer` and partial target selection; `distribute:check` stays full).
   - `resolveBuild`: keep `applicableOutputPaths` FULL for `assertOwners` + key equality; pass `subsetKeys` for `selected` targets ONLY into `verifyBuild`.
3. **Single-pass planning & lock hygiene (`publication*.ts`, `legacy-leftovers.ts`):**
   - Fix `existing()` duplicate `readBoundedFile` (`publication-plan.ts:313`), triple `.slice()` in `plannedOperation` (`:318-331`), double `publicationNode` (`publication-inventory.ts:160,165`), duplicate `assertBefore` at `publication.ts:242` (keep `:626`!), $O(F^2)$ `managed.includes(stale)` (`publication-plan.ts:460` → `Set`), and `legacy-leftovers.ts:300-314` (`Set` ownership lookup + skip `existsSync` under missing parent dirs).
   - Pre-lock project `publishApply`: check `assertNoSymlinkAncestors(projectRoot)`, `assertRealDirectory(projectRoot)`, `assertNoSymlinkAncestors(projectState)` only (NO `preflightStateVolume`). Track `createdState = !existsSync(projectState)`; on pre-mutation failure **after** `withPublishLock` releases, run non-recursive `rmdirSync(projectState)` ignoring `ENOENT`, `ENOTEMPTY`, `EBUSY`, `EPERM`.
   - Leave `locking.ts:89` (`fsyncSync`) and `process-identity.ts` (`Get-WmiObject`) untouched.

## Related Code Files

- **Create:** `scripts/benchmarks/publication-benchmark.mjs`
- **Modify:**
  - `src/filesystem/hashing.ts`
  - `src/filesystem/paths.ts`
  - `src/filesystem/atomic.ts`
  - `src/protocol/canonical-json.ts`
  - `src/distribution/manifest.ts`
  - `src/distribution/build-resolution.ts`
  - `src/distribution/publication-inventory.ts`
  - `src/distribution/publication-plan.ts`
  - `src/distribution/publication.ts`
  - `src/distribution/legacy-leftovers.ts`
- **Test modify / verify:**
  - `tests/filesystem/distribution-primitives.test.mjs` (keep all security/swap/marker assertions green!)
  - `tests/manifests/distribution-manifests.test.mjs`

## Implementation Steps

### `baseline-publish-benchmark`
1. Create `scripts/benchmarks/publication-benchmark.mjs` measuring median (+ min/max) of 3 runs after 1 warmup for: 1-target `omp` create/update/noop, all-7 create/update/noop, both HOME and project scopes.
2. Capture `wallMs`, `phaseMs` (`verify`, `plan`, `apply` via `onPhaseTiming` when available, else `null`), `peakRssMb`, `resultBytes`, `stateBytes`, `nodeVersion`, `platform`, and Defender/AV env note.
3. Run baseline against `39eca1e6` build in isolated tempdirs and record exact output.

### `single-pass-fs-hashing`
1. Add `HASH_SCRATCH = Buffer.allocUnsafe(64 * 1024)` and internal `{ hash, size }` / `{ bytes, size }` opened helpers in `src/filesystem/hashing.ts`.
2. Keep standalone `hashFile` pre-open leaf `lstatSync` + post-read swap check (`dev`/`ino`/`size`) and standalone `readBoundedFile` pre-open leaf `lstatSync`; keep POSIX `O_NOFOLLOW`.
3. Replace `Uint8Array.from(bytes)` (`hashing.ts:107`) with zero-copy `Uint8Array` view; replace `compareCanonicalPaths` (`hashing.ts:112-119`) and `compareCodePoints` (`canonical-json.ts:24-31`) with zero-alloc `codePointAt` loops.
4. Update `containedPath` (`paths.ts:47-58`): check `assertNoSymlinkAncestors(resolvedRoot)` once, then walk ONLY relative segments below `resolvedRoot` checking `lstatSync` even when leaf does not exist.
5. Update `atomic.ts`: pass `bytes` directly to `writeSync` (drop `Buffer.from(bytes)` at `:86`), check parent once before write, keep leaf `lstat` before rename, add optional `syncDir?: boolean` on `writeAtomicProjectionFile`. Keep `atomic.ts:82` temp filename unchanged until Phase 3 (`publication-recovery.ts:480` expects it).
6. Run `npm run test:primitives` verifying all existing symlink, `containedPath`, and swap checks pass.

### `selected-target-verification`
1. Add optional `subsetKeys?: ReadonlySet<string>` to `BuildVerificationOptions`, forward through `verifyBuild` (`manifest.ts:127-142`) to `verifyOutputHashes` in `src/distribution/manifest.ts` (only when `isConsumer` and partial target selection).
2. In `src/distribution/build-resolution.ts`: keep `applicableOutputPaths` full inside `resolveBuild`; pass `subsetKeys` for `selected` targets ONLY to `verifyBuild`.
3. Add tests in `tests/manifests/distribution-manifests.test.mjs`: tampered selected target fails; tampered *unselected* target does not block single-target publish; `distribute:check` still catches every target.

### `eliminate-duplicate-plan-io`
1. Fix `existing()` duplicate `readBoundedFile` (`publication-plan.ts:313`), triple `.slice()` in `plannedOperation` (`:318-331`), and `managed.includes(stale)` (`:460` → `Set`).
2. Update `publication-inventory.ts` (`listPublicationFiles` using `dirent` + opened helper; single `publicationNode` in `publicationSnapshot` `:160,165`; stream via `hashFile` unless `sharedOperation` at `publication-plan.ts:404` requests `content`, avoiding 102 MiB RAM allocation on non-shared files).
3. Update `legacy-leftovers.ts:300-314` to use `Set` lookups and skip `existsSync` under missing parent dirs.
4. In `publication.ts`: add optional `onPhaseTiming` hook; replace clean-project pre-lock `createPublicationPlanSet` with root-ancestry/real-dir check only (NO `preflightStateVolume`); remove empty newly-created `projectState` via non-recursive `rmdirSync` **after** `withPublishLock` releases (ignoring `ENOENT`/`ENOTEMPTY`/`EBUSY`/`EPERM`); remove duplicate `assertBefore` at **`:242`** (keep `:626`!); replace `stagedSnapshot` disk re-read with `fstatSync` + `intendedHash`.
5. Leave `locking.ts:89` (`fsyncSync`) and `process-identity.ts` (`Get-WmiObject`) untouched.
6. Re-run `publication-benchmark.mjs` and record before/after delta.

## Todo List

```evcrate-tasks
[
  {
    "id": "baseline-publish-benchmark",
    "title": "Create phase-instrumented publish benchmark and record baseline",
    "blocked_by": [],
    "allowed_files": ["scripts/benchmarks/publication-benchmark.mjs"],
    "constraints": ["Do not mutate checked-in repo or real HOME.", "Use isolated tempdirs and median of 3 runs after 1 warmup.", "Report platform, Node version, and Defender/AV note."],
    "acceptance": ["Benchmark outputs valid JSON with wallMs, phaseMs, peakRssMb, resultBytes, and stateBytes for 1-target omp and all-7 create/update/noop."],
    "verification": ["Run node scripts/benchmarks/publication-benchmark.mjs --scope project --target omp --json; verify exit 0 and record exact baseline numbers."]
  },
  {
    "id": "single-pass-fs-hashing",
    "title": "Reuse 64 KiB buffer, zero-copy reads/writes, zero-alloc sorts, safe symlink walks",
    "blocked_by": [],
    "allowed_files": ["src/filesystem/hashing.ts", "src/filesystem/paths.ts", "src/filesystem/atomic.ts", "src/protocol/canonical-json.ts", "tests/filesystem/distribution-primitives.test.mjs"],
    "constraints": ["Keep standalone hashFile/readBoundedFile pre-open leaf lstatSync (Windows O_NOFOLLOW=0) and hashFile post-read swap check.", "containedPath MUST walk relative segments below resolvedRoot even when leaf is absent.", "Keep POSIX O_NOFOLLOW and atomic.ts:89 per-file fsyncSync when shouldSync() is true."],
    "acceptance": ["64 KiB scratch buffer, zero-copy Uint8Array view, no Buffer.from(bytes) copy at atomic.ts:86, zero-alloc compareCodePoints/compareCanonicalPaths, syncDir option (temp rename deferred to Phase 3), and all test:primitives security checks pass."],
    "verification": ["Run npm run build && npm run test:primitives; verify exit 0."]
  },
  {
    "id": "selected-target-verification",
    "title": "Forward subsetKeys through verifyBuild while keeping aggregate key checks",
    "blocked_by": ["single-pass-fs-hashing"],
    "allowed_files": ["src/distribution/manifest.ts", "src/distribution/build-resolution.ts", "tests/manifests/distribution-manifests.test.mjs"],
    "constraints": ["Forward subsetKeys through BuildVerificationOptions/verifyBuild only when isConsumer and partial selection.", "Keep applicableOutputPaths full in resolveBuild so assertOwners and output_hashes key equality stay valid.", "Keep single build-manifest.json path and full distribute:check verification."],
    "acceptance": ["Single-target publish hashes only selectedTargets entries; tampered selected target fails; tampered unselected target does not block single-target publish; distribute:check catches all targets."],
    "verification": ["Run npm run build && npm run test:primitives && npm run distribute:check; verify exit 0."]
  },
  {
    "id": "eliminate-duplicate-plan-io",
    "title": "Remove duplicate reads, O(F^2) lookups, and double project planning",
    "blocked_by": ["selected-target-verification", "baseline-publish-benchmark"],
    "allowed_files": ["src/distribution/publication-inventory.ts", "src/distribution/publication-plan.ts", "src/distribution/publication.ts", "src/distribution/legacy-leftovers.ts"],
    "constraints": ["Zero wire/CLI breaking changes in Phase 1.", "Remove duplicate assertBefore at publication.ts:242 (KEEP :626).", "Do NOT run cross-volume preflightStateVolume on project scope.", "Remove empty newly-created projectState AFTER withPublishLock releases, ignoring ENOENT/ENOTEMPTY/EBUSY/EPERM.", "Leave locking.ts:89 fsyncSync and process-identity.ts Get-WmiObject untouched."],
    "acceptance": ["No duplicate readBoundedFile at :313, no triple-slice at :318-331, Set-based stale-delete & legacy-leftovers lookups, single project plan under lock, onPhaseTiming hook works, and test:primitives lock sync check stays green."],
    "verification": ["Run npm run build && npm run test:primitives && node --test tests/distribution/publication-lock-owner.test.mjs tests/distribution/publication-plan.test.mjs && node scripts/benchmarks/publication-benchmark.mjs --scope project --target omp --json; verify exit 0 and record before/after delta."]
  }
]
```

- [x] <!-- evcrate-task:baseline-publish-benchmark --> Create phase-instrumented publish benchmark and record baseline
- [x] <!-- evcrate-task:single-pass-fs-hashing --> Reuse 64 KiB buffer, zero-copy reads/writes, zero-alloc sorts, safe symlink walks
- [x] <!-- evcrate-task:selected-target-verification --> Forward subsetKeys through verifyBuild while keeping aggregate key checks
- [x] <!-- evcrate-task:eliminate-duplicate-plan-io --> Remove duplicate reads, O(F^2) lookups, and double project planning

## Success Criteria

- `npm run build`, `npm run test:primitives`, `npm run distribute:check`, and lock/plan tests exit 0.
- `publication-benchmark.mjs` records concrete measured delta in `wallMs`, `phaseMs`, and `peakRssMb`.
- Zero wire format, symlink security, swap check, or cross-drive project regressions.

## Risk Assessment

- **Risk:** `Uint8Array` view aliases dedicated `Buffer.alloc` slab.
  - **Mitigation:** Audit `readBoundedFile` callers in `src/distribution/` to confirm read-only usage; copy only at explicit mutation sites.
- **Risk:** Linux production still executes per-file `fsyncSync(descriptor)` inside `atomic.ts:89`.
  - **Mitigation:** Documented as intentional crash durability (prevents 0-byte files on ext4/XFS); benchmark expectations reflect Linux `fsync` cost honestly.

## Security Considerations

- Standalone `hashFile`/`readBoundedFile` retain leaf `lstat` on Windows (`O_NOFOLLOW === 0`) and swap detection.
- `containedPath` walks every relative segment below `resolvedRoot` even when target leaf does not exist.
- Temp filename prefix `.evcrate-tmp-<pid>-<16hex>.tmp` lands in Phase 3 alongside retiring `publication-recovery.ts:480` so Phase 1–2 rollback recovery stays unbroken.

## Next Steps

- Proceed to [Phase 2](./phase-02-protocol-v2-and-ceilings.md).
