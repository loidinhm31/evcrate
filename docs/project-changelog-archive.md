# Project Changelog Archive

Historical phase entries moved from [project-changelog.md](./project-changelog.md) to keep the maintained phase mirror below the repository's 800-line documentation limit. Paths and evidence are preserved; active milestone status remains in the main changelog.

### 2026-09-24 — fix(auth): guard production auth without breaking development

**Status:** Phase 00 DONE (2026-09-24); review approved **9.4/10**; user approved.
**Plan:** [All-project advisor history](../plans/260924-1055-all-project-advisor-history/plan.md) · [Phase 00](../plans/260924-1055-all-project-advisor-history/phase-00-secure-auth-prerequisite.md)
**Evidence:** [source review](../plans/260924-1055-all-project-advisor-history/reports/summary-review.md)

- Production startup with missing MongoDB configuration is guarded, and missing DB no longer triggers token issuance by itself.
- Explicit development/test token bootstrap and test-server login remain available; browser default-profile seeding is limited to development/test, and test-server access stays scoped to the fixture actor.
- Verification: **1,876/1,876 tests passed**.

### 2026-09-24 — feat(history): freeze cross-project advisor data contract (Phase 01)

**Status:** Phase 01 DONE (2026-09-24); review approved **9.5/10**; user approved.
**Plan:** [All-project advisor history](../plans/260924-1055-all-project-advisor-history/plan.md) · [Phase 01](../plans/260924-1055-all-project-advisor-history/phase-01-cross-project-contract.md)

- Froze `evcrate-advisor-data` v2 while preserving strict v1 schema/behavior support, all eight method names, and on-disk execution/outcome history v1.
- Added `project_id: string | null` to v2 summary/page queries: `null` means All Projects only in owner-root context; single-project context remains bound.
- Defined a same-snapshot per-project inventory, capped at 500 entries and independent of active query filters, plus a versioned owner-safe display-name sidecar.
- Added runner scope contract `ContextScopeKind` (`project` | `history-root`) and `ContextScopeDescriptor` with optional root identity/source revision.
- Verification: **92/92 test executions passed** (86 test suite + 6 runner); review approved **9.5/10**.

### 2026-09-24 — feat(auth): complete owner-root history authorization and context (Phase 02)

**Status:** Phase 02 DONE (2026-09-24); review complete; user approved. **Plan:** [All-project advisor history](../plans/260924-1055-all-project-advisor-history/plan.md) · [Phase 02](../plans/260924-1055-all-project-advisor-history/phase-02-host-authorization-context.md). **Evidence:** [validation](../plans/reports/tester-260924-1424-phase02-host-root-authorization-context.md); [review](../plans/reports/code-review-260924-1436-phase-02-host-root-authorization.md)

- Bound history to the trusted owner source with authenticated admission, on-demand runner hydration, invoke-time reauthorization, and lifecycle revocation; kept project mode default-deny and non-history operations grant-protected. Original suite report: 2,550 pass, one Windows skip; later targeted checks cover restart/cache, ancestor-symlink, and wrong-owner UID. Phases 03–05 are complete; see their linked completion entries.

### 2026-09-24 — feat(history): complete owner-safe all-project worker (Phase 03; DONE, 9.5/10 review score)

**Plan:** [Phase 03](../plans/260924-1055-all-project-advisor-history/phase-03-worker-history-provider.md). **Evidence:** [tests](../plans/reports/testerphase03final-260924-1621-phase-03-owner-safe-history-worker.md) · [review](../plans/reports/code-review-260924-1628-phase-03-owner-safe-history-worker.md). **Results:** 354/354 tests passed (0 failed, 0 skipped); review 9.5/10; canonical advisor checkpoint complete. Candidate manifest check: tester FAIL; later review PASS.
- Descriptor-pinned owner-root file checks; safe project names persist, and malformed/unknown metadata does not hide records (legacy unnamed projects show abbreviated IDs); HMAC-bound cursors tie-break `started_at DESC → project_id ASC → task_run_id ASC → consultation_id ASC`; candidate inventory reuses `collectPluginPackageRecords`. Phase 04 and the paired Phase 05 qualification/release are complete; see the Phase 05 record above.

### 2026-09-21 — feat(plugin): complete Phase E00 domain contracts and parity qualification

**Status:** Phase E00 DONE (2026-09-21); review approved **9.5/10**.
**Plan:** [Phase E00 plan](../plans/260920-1603-dam-hopper-advisor-plugin/phase-00-domain-contracts-and-parity.md)
**Evidence:** [validation](../plans/reports/tester-260921-0805-phase-e00-domain-contracts-parity.md); [code review](../plans/reports/code-review-260921-0808-phase-e00-domain-contracts-and-parity.md)

- Completed the `evcrate-advisor-data` v1 domain contracts, strict schemas,
  generated manifest, positive/negative wire fixtures, exact path identity,
  canonical checkpoint digest, metric/evaluation parity fixtures, and reviewed
  read-closure feasibility artifact.
- Qualified the E00 verification matrix: build, schema generation check,
  advisor-plugin tests, advisor metrics, advisor parity, and evaluation tests
  passed **28/28** with no failures or skips.
- G0 budget/cancellation/UI-memory assumptions are recorded; E01 and E02 are
  complete; E03–E05 remain pending.

### 2026-09-21 — feat(plugin): complete Phase E01 owner-safe read provider

**Status:** Phase E01 DONE (2026-09-21; 100%); review approved **9.5/10**.
**Plan:** [Phase E01 plan](../plans/260920-1603-dam-hopper-advisor-plugin/phase-01-owner-safe-provider.md)
**Evidence:** [verification](../plans/reports/audit-260921-1139-phase-e01-verification.md); [re-review](../plans/reports/code-review-260921-1216-phase-e01-fixes-re-review.md)

- Delivered a read-only, context-bound provider for all eight E00 operations:
  history refresh/summary/page/detail, current policy, and evaluation
  list/read/compare.
- Backend modules: `provider.cjs` dispatch/validation; `provider-errors.cjs`
  safe typed errors; `binding.cjs` target/owner identity; `snapshot-store.cjs`
  bounded retention; `cursor-manager.cjs` signed pagination;
  `history-scanner.cjs` cooperative scanning; `history-detail.cjs` fingerprinted
  rereads; `history-provider.cjs` refresh/summary/page/detail;
  `policy-provider.cjs` current policy; and `evaluation-provider.cjs` bound
  evaluation operations.
- Descriptor-pinned TOCTOU protection opens policy, evaluation, and history
  files with `O_RDONLY | O_NOFOLLOW`, rechecks descriptor ownership, regular-file,
  single-link, and size invariants, and closes the descriptor. History
  fingerprints include device/inode identity.
- Preserved cancellation/deadline behavior, same-context stale retention,
  cross-context isolation, deterministic code-point ordering, and `<= 1 MiB`
  pages. No provider mutators, HOME scan, path rebinding, or controller dispatch.
- The controller closure remains exactly 33 files: inventory delta `0`; no
  controller, installer, or distribution projection files changed.
- Verification: **56/56 tests passed** across 8 files: 9 plugin-provider tests,
  38 advisor-controller regressions, and 9 protocol/parity tests. E02 worker/SDK
  integration is complete; joint G1 owner-worker qualification remains unclaimed.

### 2026-09-21 — feat(plugin): complete Phase E02 framed Node plugin worker

**Status:** Phase E02 DONE (2026-09-21; implementation closure); Cycle 2 review approved **9.5/10**.
**Plan:** [Phase E02 plan](../plans/260920-1603-dam-hopper-advisor-plugin/phase-02-plugin-worker.md)
**Evidence:** [Cycle 2 review](../plans/reports/code-review-260921-1441-phase-e02-cycle2.md); [advisor checkpoint](../plans/reports/advisor-260921-1445-phase-e02-cycle2-checkpoint.json)

- Delivered pinned D00 SDK handshake, strict framed JSON-RPC worker, bounded
  context/revision lifecycle, capability dispatch, cancellation/settlement,
  safe error mapping, stdout purity, and process-failure handling.
- Built deterministic backend-only candidate with exact content-hash inventory;
  no root runtime dependency or standalone picker/UI.
- Verification: **53/53 plugin tests passed** (22 focused worker tests +
  31 plugin tests); candidate check and deterministic build passed. Joint G1
  owner-worker qualification remains downstream; E03 is next.

### 2026-09-21 — feat(plugin): complete Phase E03 embedded provider-neutral four-view UI

**Status:** Phase E03 DONE (2026-09-21; implementation closure); review approved **9.2/10**.
**Plan:** [Phase E03 plan](../plans/260920-1603-dam-hopper-advisor-plugin/phase-03-embedded-four-view-ui.md)
**Evidence:** [validation](../plans/reports/tester-260921-1717-phase-e03-embedded-four-view-ui.md); [review](../plans/reports/code-review-260921-1718-phase-e03-embedded-four-view-ui.md)

- Replaced view-owned acquisition with shared provider/reducer/views and a temporary standalone picker (later removed by E05); DamHopper uses bounded `MessagePort` without credentials, paths, sockets, or arbitrary network.
- Added bridge 1.0.0's eight validated envelopes, single-use nonce ack, session/generation fences, cancellation, late-response suppression, availability, and revocation cleanup.
- Kept Overview, paged History/detail, current account-wide policy labels, and bound-source Evaluations with provenance and candidate masking.
- Built `plugin/ui/index.html` as opaque-srcdoc inlined CSS/IIFE (328,337 bytes, <=5 MiB), with no external assets/network/filesystem picker, `eval`, or `Function`. Manifest/candidate include UI, `/plugins/evcrate.advisor` navigation, and its SHA-256 inventory entry (64 records).
- Verification: **68/68 tests passed** — 23 focused E03 UI tests, 14 viewer browser/build tests, 22 worker tests, and 9 plugin contract tests. Host-enforced CSP/sandbox, joint G2 LAN acceptance, E04 packaging, and G4 cutover remain downstream gates.

### 2026-09-22 — feat(plugin): qualify E04 independent package and Gate G3

- Qualified independently installable package `evcrate.advisor` v0.1.0: 45 members, 176,842 bytes compressed, archive SHA-256 `1ada5334...`. Staging excluded from root npm packaging.
- Qualification evidence: plugin lifecycle 5/5, package integrity 5/5, root isolation 1/1, companion DamHopper lifecycle 8/8. Gate G3 qualified; review approved 9.3/10.

### 2026-09-19 — feat(viewer): historical packaging, CSP, preview, and release inventory (Phase 08)

- Added viewer TypeScript, Vite, and Playwright boundaries: strict ES2020 browser typechecking, loopback HTTP CSP on `127.0.0.1:4173`, and package inventory under 5 MiB (39/39 tests passed). Detailed records preserved in [changelog archive](./project-changelog-archive.md#2026-09-19--featviewer-complete-packaging-csp-preview-and-release-inventory-phase-08).

### 2026-09-18–2026-09-19 — feat(viewer, advisor): historical React Explorer, browser traversal, and controller closure (Phases 02–07)

- Completed React Explorer under `viewer/src/` (Phase 07), browser traversal scanner/metrics/counsel (Phases 04–06), and deterministic metrics kernel/controller closure (Phases 02–03). Detailed records preserved in [changelog archive](./project-changelog-archive.md).

### 2026-09-14–2026-09-15 — docs(release): historical Windows qualification and bounded support cutover (Phases 05–10)

- Completed the hosted `windows-2025` x64 matrix for PowerShell 5.1/7 and Node `22.19.0`/`24.21.0` for standalone installer lifecycle (Phases 09–10) and self-contained qualification harness/CI workflows (Phases 05–08). Detailed records preserved in [changelog archive](./project-changelog-archive.md).

### 2026-09-19 — feat(viewer): complete packaging, CSP, preview, and release inventory (Phase 08)

**Status:** Phase 08 DONE (2026-09-19; 100%); **39/39 focused tests passed**.  
**Plan:** [Phase 08 plan](../plans/260917-2308-advisor-visual-metrics/phase-08-packaging-csp-preview-and-release-inventory.md)  
**Evidence:** `tests/viewer/package-inventory.test.mjs`; `tests/distribution/private-release-artifacts.test.mjs`

- Added the viewer TypeScript, Vite, and Playwright boundaries: strict ES2020 browser typechecking, relative static assets, no sourcemaps, and one Chromium project served from the built preview.
- Added `build:viewer`, `build:all`, `viewer:preview`, and `test:advisor-viewer`; release preparation now builds the root and viewer together before collecting package inventory.
- Preview binds strictly to loopback `127.0.0.1:4173` and emits the exact HTTP CSP: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`.
- Package inventory includes only built `viewer/dist/**` viewer assets; source, configs, tests, maps, and `node_modules` remain excluded. The measured bundle is **298.5 kB <= 5 MiB**.
- Exact-seven top-level release assets and the exact 33-file controller closure remain unchanged. The viewer is packed inside platform archives, never added as a release asset.
- Handoff: **Phase 09 — Focused qualification and performance benchmark**.

### 2026-09-15 — feat(ci): unprivileged Windows PR smoke and qualified asset labels (Phase 08)

**Status:** Phase 08 DONE (2026-09-15; 100%).  
**Plan:** [Phase 08 plan](../plans/260914-0636-windows-release-qualification/phase-08-unprivileged-windows-pr-smoke-and-labels.md)  
**Evidence:** `tests/distribution/release-orchestration.test.mjs` (WRQ-042–044).

- Added `.github/workflows/windows-smoke.yml`: `pull_request`/manual-only, read-only `contents`, canceling concurrency, `windows-2025` x64, Node `22.19.0`, pinned v4 actions, `npm ci`, checked-in version/SHA fixture build, exact-seven verify, and explicit `pwsh.exe` smoke harness.
- Fixture identity uses `--allow-fixture-identity` and is diagnostic only: no secrets, write scope, upload, semantic-release, or privileged follow-up/handoff.
- `.releaserc.json` now labels the Windows ZIP `Windows x64 Archive` and `install.ps1` `Windows Installer Entrypoint (install.ps1)`; other labels, paths/order, and prepare command remain unchanged.
- WRQ-042 covers workflow isolation, WRQ-043 fixture/exact-seven/smoke wiring, and WRQ-044 exact labels plus preserved asset configuration. Native matrix, publication, and final byte proof remain Phase 09/operator gates.

### 2026-09-15 — feat(ci): split release workflow into producer, matrix, and publisher (Phase 07)

**Status:** Phase 07 DONE (2026-09-15; 100%); Cycle 2 review approved 10/10.  
**Plan:** [Phase 07 plan](../plans/260914-0636-windows-release-qualification/phase-07-release-workflow-producer-matrix-publisher.md)  
**Evidence:** [Cycle 2 review](../plans/reports/code-review-260915-0155-phase-07-cycle-2.md)

- Replaced the monolithic release job with an unprivileged Ubuntu producer, a four-row `windows-2025` x64 qualification matrix, and a success-only publisher.
- Producer gates remain ordered; release handoff uses one immutable artifact ID, receipt, and producer hashes. Matrix rows consume the artifact without checkout/npm.
- Publisher is the sole writer, copies exactly seven assets, and runs semantic-release in verify mode. All eight action uses are pinned to full v4 SHAs.
- Static YAML/permissions/action-pin/expression checks passed; release orchestration passed 12/12. Native Windows execution and live publication remain Phase 09/operator gates.

### 2026-09-14 — feat(release): canonical semantic-release candidate, receipt, and publisher (Windows qualification Phase 06)

**Status:** Phase 06 DONE (2026-09-14; 100%); Cycle 2 code review approved 10/10.  
**Plan:** [Phase 06 plan](../plans/260914-0636-windows-release-qualification/phase-06-semantic-release-candidate-receipt-and-publisher.md)  
**Evidence:** [Cycle 2 review](../plans/reports/code-review-260914-2236-phase-06-cycle-2-release-orchestration.md)

- Added the canonical candidate runner with strict `.releaserc.json` loading, disposable bare-mirror semantic-release execution, GitHub-plugin removal only, build-mode asset preparation, release-token stripping, clean checkout/source identity checks, exact seven/four staging, canonical `candidate.json`, atomic promotion, and exactly nine safe GitHub output scalars.
- Added the verify-only publisher wrapper: receipt and hash preflight, exact assets-only `dist/release` copy, forced `EVCRATE_RELEASE_ASSET_MODE=verify`, canonical semantic-release invocation, and version/tag/source equality checks.
- Bound `semantic-release`, `release:candidate`, `release:verify-assets`, `test:release`, and `test:installer:windows` in `package.json`; no new dependency or orchestration-only lockfile edit.
- `release-orchestration.test.mjs` passes 12/12; `npm run test:release` passes 29/29; build and CLI help checks pass. Native Windows execution and live npm/GitHub publication remain downstream gates.

### 2026-09-14 — feat(test): self-contained Windows qualification harness (Phase 05)

**Status:** Phase 05 DONE (2026-09-14; 100%); Cycle 2 review approved 10/10.  
**Plan:** [Phase 05 plan](../plans/260914-0636-windows-release-qualification/phase-05-self-contained-windows-qualification-harness.md)  
**Evidence:** [Cycle 2 review](../plans/reports/code-review-260914-2030-phase-05-self-contained-windows-qualification-harness-cycle-2.md)

- Delivered the Node-builtins-only qualification CLI with strict host, receipt, and exact-byte preflight; safe PowerShell/`cmd.exe` runners; smoke/full lifecycle controllers; immutable-state and PATH observers; and isolated negative scenarios.
- Scoped checks passed 60/60: distribution/harness 28/28, release artifacts 17/17, and Linux installer wildcard 15/15. Direct `--help` invocation exited 0, confirming the standalone entrypoint.
- Native Windows smoke/full execution remains an explicit downstream Phase 09 evidence gate; Phase 07 workflow wiring is complete but does not execute hosted rows. This deterministic host-independent evidence makes no runtime support claim.
- Handoff advanced to Phase 06 — semantic-release candidate, receipt, and publisher.

### 2026-09-14 — feat(release): deterministic Windows fixture and predecessor resolver (Phase 04)

**Status:** Phase 04 DONE (2026-09-14; 100%); Cycle 2 review approved 10/10.
**Plan:** [Phase 04 plan](../plans/260914-0636-windows-release-qualification/phase-04-deterministic-windows-fixture-and-predecessor.md)
**Evidence:** [Cycle 2 tests](../plans/reports/tester-260914-1803-phase-04-deterministic-windows-fixture-predecessor-cycle-2.md) and [Cycle 2 review](../plans/reports/code-review-260914-1805-phase-04-deterministic-windows-fixture-predecessor-cycle-2.md).

- Factored shared fixture record ordering, controller/build-manifest digests, real installer bytes, and fixed timestamp metadata; `buildWindowsTestReleaseSet` now uses `buildReleaseArchives` and emits exactly four Windows assets.
- Added bounded stable-release enumeration and exact-label/canonical-name predecessor resolution. Bootstrap uses verified `1.0.0`/`v1.0.0` bytes with lowercase `a`×40 identity only before qualification history; latest stable is mandatory afterward, with no older/bootstrap fallback.
- Added private staged streaming downloads with cross-origin token stripping, bounded error/stream bytes, pre/post-promotion exact-four verification, strict CLI flags, and cleanup of partial output on failure.
- Focused Phase 04, release, and Linux installer suites pass 39/39 (100%). This deterministic Linux evidence does not qualify native Windows runtime.

### 2026-09-13 — docs(distribution): post-verification operator and architecture documentation (Phase 09)

- Reconciled code and design contracts against Phase 08 evidence. [Phase 09 plan](../plans/260912-0051-hook-materialization-scope-distribution/phase-09-post-verification-operator-documentation.md).
- Updated `README.md`, `docs/system-architecture.md`, `docs/project-overview-pdr.md` (FR-10), `docs/code-standards.md`, `docs/codebase-summary.md`, `docs/pi-native-migration.md`, `docs/project-roadmap.md`, and `docs/project-changelog.md` with two-phase transaction execution, HOME-then-project lock ordering, schema-2 state roots, scope-isolated recovery, and `npm test` (512/512) verification (review 10/10).

### 2026-09-13 — feat(distribution): installed Linux release fixtures and regeneration (Phase 08)

- Extended `verifyInstalledLauncherAndInvariance` and modularized `scripts/release/installed-lifecycle-assertions.cjs` (< 200 LOC) to verify HOME non-mutation on install, all-seven HOME publication, project publication isolation, partial failure rollback, and snapshot byte invariance (`test:release` 10/10, `test:installer:linux` 15/15, `test:validation-rollout` 6/6, `test:distribution:rollout` 5/5, `npm test` 512/512). [Phase 08 plan](../plans/260912-0051-hook-materialization-scope-distribution/phase-08-installed-release-fixtures-and-regeneration.md).

### Advisor mentoring, recovery, and audit — Phase 01

**Updated:** 2026-09-07  
**Status:** Complete for contract freeze and policy migration; later runtime phases pending  
**Plan:** [Phase plan](../plans/260907-1208-advisor-mentoring-recovery-audit/phase-01-contracts-and-policy-migration.md)  
**Review:** [Code review](../plans/reports/code-review-260907-1648-phase-01-v2-contracts-and-policy-migration.md)

- Frozen policy v2 with explicit primary/backup routes, wait warnings, bounded
  history, candidate/enabled backend boundaries, and strict 16 KiB validation.
- Frozen checkpoint/result/controller v2 plus task-state, execution-history, and
  outcome v1 records with identity, evidence, attempt, cleanup, audit, and
  correction bounds.
- Kept CJS and TypeScript validators in their independent runtime closures;
  parity and sanitized typed errors remain explicit boundaries.
- Added read-only legacy policy inspection and explicit
  `get -> prepare v2 -> preview -> apply` migration. Existing revision/CAS,
  single-use preview, owner/mode, and byte-safe journal recovery remain.
- No automatic HOME rewrite, invented route/default, runtime retry/wait cutover,
  task-state command, history tool, or live vendor qualification is claimed.

The review records 139 focused assertions passing and no critical issues. Its
non-blocking follow-up is dedicated v2 validator boundary coverage before later
phases consume the records.

### Advisor mentoring, recovery, and audit — Phase 02

**Updated:** 2026-09-07  
**Status:** Complete (100%)  
**Plan:** [Phase plan](../plans/260907-1208-advisor-mentoring-recovery-audit/phase-02-wait-cancellation-and-cleanup.md)

- Split runner timing into finite `probe` mode and indefinite `generation` mode.
  Generation has no deadline; input, streams, output, and termination remain
  bounded.
- Added monotonic elapsed progress warnings on `stderr`, separate from the
  single terminal JSON result, with bounded non-blocking delivery and suppression
  after the warning cap.
- Made cancellation dominant across construction, spawn, process, parsing,
  cleanup, and other asynchronous boundaries; no provisional advice can win
  after cancellation.
- Termination uses detached POSIX process groups with TERM/KILL escalation and
  leader/group liveness plus close/reap verification.
- Workspace cleanup is observable: removal is confirmed only when the absence
  probe returns **ENOENT**; other results remain `unconfirmed` and cannot coexist
  with successful advice.
- The runner/controller boundary carries cleanup uncertainty from probes and
  generation, preserving the primary probe or execution error while exposing
  the cleanup outcome.
- The implementation and focused-test closure covers `runner.cjs`,
  `isolated-workspace.cjs`, `controller.cjs`, `profile.cjs`, `errors.cjs`,
  `controller-envelope.cjs`, `evcrate-advisor`, the runner/controller tests,
  the real 31-second smoke scenario, and the fake Codex fixture.

Verification recorded for this phase: 65/65 advisor-controller tests passed; the
real smoke scenario completed in 31.25s with one launch and three elapsed
warnings; `npm run distribute:check` and `npm run release:check` exited
successfully. Sol Cycle 3 signed off at 9/10, and Astra mentor approval was
recorded.

Phase 03, adapter qualification and terminal parsing, is ready to start and
consumes the Phase 02 timing interface.

### Phase 04: Regeneration, documentation, and release gates

**Updated:** 2026-09-07  
**Status:** Complete  
**Plan:** [Phase plan](../plans/260906-2300-scan-command-skill-catalogs/phase-04-regeneration-documentation-and-release-gates.md)  
**Evidence:** [validation report](../plans/reports/tester-260907-1123-phase04-validation-matrix.md) and [final code review](../plans/reports/code-review-260907-1457-phase-04-final-post-fixes.md)

- Rebuilt all seven target scanner/data/layout closures and eight manifests through
  distribution tooling; generated projections remain distribution-owned.
- Canonical and projected script READMEs document exact command/skill schemas,
  managed authorities, native formats, CWD-independent scanner invocations,
  atomic/fail-closed generation, and scanner/generator separation.
- Focused release gates pass 85/85; the foreign-CWD scanner/generator matrix
  passes 35/35; `npm run distribute:check` returns `status: "ok"`.
- `ev-help.py` remains independent from scanners and generated data; architecture
  ownership boundaries remain unchanged.

Phase 04 closes the command/skill catalog plan. Live vendor qualification,
npm publication, rollout, and Windows validation remain separate operator gates.

### Phase 03: Seven-target scanner and catalog adapters

**Updated:** 2026-09-07  
**Status:** Complete  
**Plan:** [Phase plan](../plans/260906-2300-scan-command-skill-catalogs/phase-03-seven-target-scanner-and-catalog-adapters.md)  
**Evidence:** [test report](../plans/reports/tester-260907-0959-phase-03-seven-target-adapters.md) and [code review](../plans/reports/code-review-260907-1004-phase-03-seven-target-scanner-and-catalog-adapters.md)

#### Shared catalog and layout contract

- Added `src/adapters/catalog-types.ts` for the exact command/skill record
  schemas, category allowlists, safe relative POSIX paths, scanner-layout type,
  YAML parsing, and deterministic serialization.
- Added `src/adapters/catalog-data.ts` for canonical record validation,
  adapter-supplied source-to-native mapping, staged regular-file checks, and
  projection of target-native `commands_data.yaml`, `skills_data.yaml`, and
  `scanner-layout.json`.
- Standardized the projected sidecar on `evcrate-scanner-layout-v1`: target,
  command format/root/output/authority, and skill root/output/authority.
  Authority always comes from an existing adapter map, inventory, migration
  matrix, or canonical managed data; no compatibility alias registry is added.

#### Projected scanners

- `scan_commands.py` and `scan_skills.py` now resolve layout, roots, authority,
  and adjacent output files from their own `Path(__file__)` location, so
  invocation from a repository root, script directory, or unrelated temporary
  CWD is equivalent.
- Command scanning supports the seven native layouts: Claude recursive
  Markdown; Gemini TOML; Pi archived Markdown; OMP flattened `cmd-*.md`;
  Codex `cmd-*` command-skills; Antigravity `cmd_*` command-skills; and
  Copilot prefixed command-skills.
- Authority maps/inventories produce managed-entry allowlists. Missing,
  duplicate, symlinked, traversal, or otherwise unsafe target entries fail
  closed; unrelated user commands/skills planted beside managed resources are
  ignored.
- Scanner writes use adjacent temporary UTF-8 YAML plus atomic replacement.
  Invalid input leaves existing catalog bytes unchanged.

#### Adapter coverage

| Target | Command authority | Skill authority |
|---|---|---|
| Claude | Canonical resource graph/data set | Canonical managed skill set |
| Gemini | Migration behavior matrix | Matrix mappings with target-name/path transforms |
| Antigravity | Migration behavior matrix | Matrix mappings |
| Codex | Migration inventory and generated command-skills | Inventory and explicit exclusions |
| Pi | `inventory.json` archived command list | Native skill inventory |
| OMP | `evcrate-omp-command-map-v1` | OMP skill map/inventory |
| Copilot | `evcrate-copilot-command-map-v1` | Copilot skill map/inventory |

OMP now consumes its generated command map at runtime instead of brittle
canonical source-string rewrites. Gemini, Antigravity, Codex, Pi, and Copilot
retain native hook/runtime/advisory transforms while exposing their generated
paths to the common scanner contract. Frontmatter and advisory capability
rendering remain target-valid, and Claude remains the canonical authoring
projection.

#### Verification

- `npm run build`: pass.
- `node --test tests/adapters/contracts.test.mjs`: 10/10 pass, including
  seven-target foreign-CWD scanner/catalog execution and fail-closed authority
  mutation cases.
- `node --test tests/adapters/python-parity.test.mjs`: 1/1 pass with explicit
  intentional projection deltas.
- `python3 .evcrate/source/.claude/scripts/test-scan-catalogs.py`: 7/7 suites
  pass, including all three command formats, managed allowlists, CWD
  independence, schema/freshness, and atomic output.
- `python3 .evcrate/source/.claude/scripts/test-evcrate-help.py`: 19/19 pass;
  help behavior remains independent from scanner modules and generated data.

The Phase 03 test report records 37/37 focused cases passing with no skips or
failures. Phase 04 now closes regeneration, documentation, manifest, and release
gates for the command/skill catalog plan.

### Phase 02: Catalog schema and freshness

**Updated:** 2026-09-07  
**Status:** Complete  
**Plan:** [Phase plan](../plans/260906-2300-scan-command-skill-catalogs/phase-02-catalog-data-schema-and-freshness.md)  
**Evidence:** [test report](../plans/reports/tester-260907-0152-catalog-regression-freshness.md) and [code review](../plans/reports/code-review-260907-0153-phase-02-catalog-schema-freshness.md)

#### Frozen data contract

- `commands_data.yaml` is a strict list of records with exactly six keys, in
  order: `source`, `name`, `path`, `description`, `argument_hint`, `category`.
  All values are strings; all fields except `argument_hint` are non-empty.
- `skills_data.yaml` is a strict list of records with exactly seven keys, in
  order: `source`, `name`, `path`, `description`, `category`, `has_scripts`,
  `has_references`. The first five values are non-empty strings; the last two
  are strict booleans.
- Both schemas require unique normalized `source`, `name`, and `path`
  identities. `source` is the stable canonical relative identity for adapter
  and freshness joins; `name` and `path` retain the current native
  representation.
- The retired `power_level` field is rejected as an unknown key and is absent
  from the 70-record command input. `template-skill` and unmanaged skill
  entries are excluded from the 36-record skill input.

#### Validation, path safety, and atomic generation

- `generate_catalogs.py` validates exact keys/types, required values,
  allowlisted categories, uniqueness, and normalized relative POSIX paths
  before grouping or serialization.
- Path validation rejects absolute paths, backslashes, traversal or empty
  segments, `./` prefixes, non-canonical spellings, and embedded NUL bytes.
  The explicit NUL check prevents poisoned metadata from reaching filesystem
  operations.
- `scan_commands.py` and `scan_skills.py` write through adjacent temporary
  UTF-8 files and atomically replace their data files, cleaning temporary
  files on success or failure. Generator `--output` fully validates and
  serializes first, then flushes, `fsync`s, closes, and atomically replaces the
  destination; an existing destination survives a failed generation.
- Generated grouped catalog presentation intentionally omits only `source`;
  source remains in committed inputs for identity and freshness checks.

#### Freshness and verification

- `generate_catalogs.py --freshness` reloads both committed data files, runs
  authoritative canonical command/skill scans in memory, and deep-compares
  sorted records, including source identity, native names/paths, metadata, and
  skill flags. A count, identity, or field mismatch exits 1 with concise
  `stderr` and performs no write.
- Scanner and generator roots/data paths resolve from `Path(__file__).resolve()`,
  so invocation is independent of the caller's current working directory.
- `test-scan-catalogs.py` passed 7/7 suites covering schema errors, NUL/path
  safety, duplicates, freshness, canonical counts, all three command formats,
  managed-entry exclusion, CWD independence, generated totals, and atomic
  preservation. The accompanying `test-evcrate-help.py` independence and
  behavior suite passed 19/19.

The six implementation/data/test files changed for this phase are
`generate_catalogs.py`, `scan_commands.py`, `scan_skills.py`,
`commands_data.yaml`, `skills_data.yaml`, and `test-scan-catalogs.py`.

### Phase 01: Canonical metadata and scanner contracts

**Updated:** 2026-09-07  
**Status:** Complete  
**Plan:** [Phase plan](../plans/260906-2300-scan-command-skill-catalogs/phase-01-canonical-metadata-and-scanner-contracts.md)  
**Evidence:** [test report](../plans/reports/tester-260907-0036-canonical-metadata-and-scanner-contracts.md) and [code review](../plans/reports/code-review-260907-0038-canonical-metadata-and-scanner-contracts.md)

#### Canonical metadata

- Normalized all 70 canonical `.claude/commands/**/*.md` files to YAML mapping
  frontmatter with a non-empty string `description` and explicit string
  `argument-hint`; no-argument commands use `argument-hint: ""`.
- Kept changes frontmatter-only so command bodies remain unchanged.
- Regenerated `commands_data.yaml` with 70 deterministic records and
  `skills_data.yaml` with 36 deterministic records.

#### Scanner contracts

- `scan_commands.py` now exposes a frozen CommandLayout binding for root,
  Markdown/TOML/command-skill format, output, managed entries, and target naming
  maps/resolvers. Strict format-specific parsers reject malformed metadata,
  wrong consumed-field types, invalid UTF-8, missing managed entries, and
  duplicate names.
- Command scanning uses deterministic POSIX-relative records and an atomic
  adjacent temporary-file replacement. CLI roots and catalog outputs derive from
  `Path(__file__).resolve()`, making invocation independent of the caller's CWD.
- `scan_skills.py` now exposes a frozen SkillLayout binding with authoritative
  managed-entry and exclusion allowlists. It preserves arbitrary nesting in skill
  names, excludes the declared template skill, rejects missing/unsafe entries,
  and uses the same atomic-write boundary.
- `test-scan-catalogs.py` adds regressions for 70 commands/36 skills, all three
  command formats, Unicode and deep nesting, allowlists, malformed input,
  sentinel preservation, and root/script/temporary-CWD execution.
- `test-evcrate-help.py` adds an independence regression proving `ev-help.py`
  does not import scanner modules or generated catalog data while retaining
  existing guide and intent-routing behavior.

#### Verification

| Focused evidence | Result |
|---|---:|
| `test-scan-catalogs.py` | 5/5 suites passed |
| `test-evcrate-help.py` | 19/19 cases passed |
| Standalone command and skill scans | 70 and 36 records written atomically |

Phase 01 supplied the strict canonical inputs for the remaining scan/catalog plan.
Phase 02 now completes schema/freshness validation; seven-target adapter bindings
and projection regeneration remain later phases. `ev-help.py` remains intentionally
separate.

### Phase 01: Core hook enhancements

**Updated:** 2026-09-06  
**Status:** Complete for canonical hook behavior and focused tests

#### Features

- Split Bash input on top-level `&&`, `||`, `;`, `|`, newline, and background
  separators without splitting quoted or escaped text.
- Strip consecutive leading `KEY=value` assignments and grouping wrappers without
  evaluating shell input.
- Recognize anchored package-manager, language-runner, and build-tool forms,
  including Python module/setup builds, Node build scripts, Deno, Zig, .NET,
  Swift, and existing virtual-environment/package-manager forms.
- Apply the build exemption per segment rather than bypassing a complete command
  chain. A later `cat`, `grep`, `ls`, or equivalent read of protected output is
  still evaluated.
- Make path extraction invocation-aware: build-runner subcommand syntax is not
  emitted as a path, exploration operands become directory candidates with
  trailing `/`, and malformed quoting or shell substitutions receive
  conservative handling.

#### Verification

The three changed canonical suites were run directly on 2026-09-06:

| Suite | Passed | Failed |
|---|---:|---:|
| `test-scout-block.js` | 66 | 0 |
| `test-path-extractor.js` | 55 | 0 |
| `test-build-command-allowlist.js` | 95 | 0 |
| **Total** | **216** | **0** |

Coverage includes compound/env-prefixed builds, Python/Node/Deno/Zig/.NET/Swift
runner forms, direct and nested generated-directory exploration, adversarial
chains, quote/escape handling, `$(...)`/backtick/process substitution, and
virtual-environment executable allowance.

#### Boundary

Phase 01 established canonical hook behavior. Phases 02-04 completed ignore-file
directory semantics, target projections, and active runtime synchronization. The
hook remains a context-protection control, not a general shell authorization
allowlist.

### Phases 02-04: Ignore policy, projections, and verification

**Updated:** 2026-09-07  
**Status:** Complete  
**Evidence:** [Phase 04 test report](../plans/reports/tester-260907-0209-unblock-build-commands-phase-04.md) and [code review](../plans/reports/code-review-260907-0209-unblock-build-commands-phase-04.md)

#### Standardized ignore policy

- Canonical `.evcrate/source/.claude/.evcrateignore` and matcher fallback
  defaults now contain the same twelve heavy-directory rules, all with trailing
  `/`: `node_modules/`, `dist/`, `build/`, `.next/`, `.nuxt/`, `__pycache__/`,
  `.venv/`, `venv/`, `vendor/`, `target/`, `.git/`, and `coverage/`.
- Trailing `/` preserves directory-only semantics: bare lexical tokens such as
  `build` remain usable, while directory operands and descendants such as
  `build/`, `dist/app.js`, and `node_modules/pkg/index.js` remain blocked.
- Legacy custom bare-name rules and ordered negation behavior remain compatible;
  no `!dist` or `!build` workaround is required.

#### Projection and runtime parity

- Regenerated seven generated projection roots (`.agents`, `.omp`, `.pi`,
  `.copilot`, `.codex`, `.gemini`, `.antigravity`) from canonical Claude resources;
  each carries the standardized policy and segment-aware hook closure.
- Manifest and distribution checks report no projection drift. Published OMP
  policy, hook closure, and runtime helper match the generated OMP projection.

#### Verification matrix

| Evidence | Result |
|---|---:|
| Build, distribution build, and distribution check | 0 / pass |
| Allowed package/language/tool build forms, including compound and environment-prefixed commands | 0 / pass |
| Direct reads/searches of heavy directories and descendants | 2 / blocked |
| Adversarial build-plus-read chains | 2 / blocked |
| Canonical hook suites | 299 / 299 passed |
| Projected and published OMP runtime smoke (`0, 0, 2, 2`) | pass |

Focused suites cover path extraction, pattern matching, production build-command
classification, canonical ignore integration, hook process behavior, and
monorepo scenarios. Heavy-directory protections remain active while standard
build commands are unblocked.

The 2026-09-07 evidence records six focused suites at 299/299 passed,
`npm run distribute:check` as `status: "ok"` across seven adapters, and 21/21
bounded matrix rows (63 evaluations) passing across canonical, projected OMP, and
published OMP hooks.

### Documentation centralization

- Folded advisor distribution, checkpoint supervision, policy, wire, isolation,
  publication, and migration facts into the six core documents.
- Removed the two standalone advisor documents so
  [system architecture](./system-architecture.md) is the detailed controller and
  distribution authority.
- Standardized documented slash command/resource examples on `/cmd-*`, OMP `__`
  flattening, and Copilot `evcrate-cmd-*` projection names. This is a
  documentation/target convention; current scanner/parser enforcement remains a
  follow-up and no source command was renamed.
- Added cross-links among the [PDR](./project-overview-pdr.md),
  [code standards](./code-standards.md), [codebase summary](./codebase-summary.md),
  [roadmap](./project-roadmap.md), and [Pi migration](./pi-native-migration.md).

### Phase 9: DamHopper and Agent Store integration

#### Features

- Added the Phase 9 integration command and packed-consumer closure for canonical
  source, resource registry, and build manifests.
- Resolved package roots from explicit package/source/cwd inputs and preserved
  shared-JSON source fragments during publication planning.
- Kept DamHopper outside EVCrate artifact ownership; no direct registry, scope,
  manifest, or HOME mutation belongs to that adapter.

#### Adapter and compatibility evidence

- The integration client invokes the packed `evcrate` CLI as a bounded short-lived
  subprocess with fixed arguments and sanitized environment.
- Resource discovery/get, import preview/apply, scope, changes, publish, recover,
  and qualification-only health paths were covered by recorded fixtures.
- Historical evidence reports 14/14 Phase 9 integration tests and an aggregate
  212/212 focused result. Those numbers describe the feature worktree evidence and
  are not a live release claim.

#### Release boundary

Phase 9 proves the packed npm/adapter contract only. It does not claim a live
DamHopper or Agent Store release, installed vendor-CLI qualification, target cutover,
Python-free distribution, rollout, or `main` merge. Generated projections,
controller files, advisor policy, manifests, registry, scopes, and HOME roots remain
EVCrate-owned boundaries.

### Phase 10: TypeScript release packaging and per-target cutover

#### Features

- `scripts/build-manifests.mjs` builds each persisted target and the aggregate
  schema-2 build manifest through the TypeScript local-build path.
- The npm package allow-list ships compiled `dist/**`, target manifests, verified
  build manifests, generated target assets, and one exact CommonJS controller
  closure.
- TypeScript is authoritative by default for `claude`, `gemini`, `antigravity`,
  `codex`, `pi`, `omp`, and `copilot`; `agy` remains input-only for Antigravity.
- Cutover receipts record parity, closure, schema, timestamp, and notes; mixed
  Python/TypeScript atomic selection is rejected rather than split.
- The supported npm CLI build/check/publish/all/recover, version, health,
  advisor-settings, and publication paths execute through TypeScript. Compatibility
  engine types remain explicit transition boundaries.

#### Release boundary

The historical Phase 10 evidence records completed per-target cutover contracts and
255/255 full validation. That evidence covers the feature worktree and packed
artifact boundary; live vendor qualification, npm publication, rollout, and `main`
merge remain separate gates.

### Phase 11: Validation and staged rollout

**Updated:** 2026-09-04  
**Status:** Historical validation gate recorded complete; release and rollout remain
operator-controlled

#### Features

- Consumer-mode build resolution verifies bundled complete schema-2 manifests, output
  hashes, controller closure, ownership, and HOME policy without requiring authoring
  adapters.
- Consumer publication runs from an external working directory, preserves the
  installed package root, and supports dry-run, apply, repeat apply, and recovery.
- Deterministic tree hashes exclude `.gitignore` entries while retaining bounded
  traversal, mode/identity, symlink, and special-entry checks.

#### Release boundary

Historical Phase 11 evidence records a 7/7 rollout suite and 241/241 full
validation. These are separate historical totals from Phase 10's broader evidence,
not a new release claim. Phase 11 does not itself perform live vendor qualification,
npm publication, deployment, or `main` merge.

## [2.0.0] - 2026-09-09

**Release commit:** `628183eb` (`chore(release): 2.0.0 [skip ci]`)  
**Status:** Phase 10 deterministic acceptance complete.

- Aligns the v2.0.0 release with the pure TypeScript control plane, seven-target
  projections, schema-2 manifests, and v2 advisor routing/retry orchestration.
- Deterministic acceptance: 272/272 tests, 29/29 controller-closure files, and
  9/9 sanitized mentoring baseline cases passed.
- Live vendor qualification and production `$HOME/.evcrate/` publication remain
  operator-gated; no live quality or rollout claim is made.

### 2026-09-08 — test(advisor): verify deterministic Phase 10 acceptance and establish synthetic improvement baseline (phase-10)

- Completed deterministic Phase 10 acceptance (`272/272` tests, `29/29` closure files, `9/9` synthetic mentoring corpus cases) using disposable-HOME fake-CLI fixtures (`tests/fixtures/mentoring-evaluation/corpus.json`, `evaluator.mjs`) without claiming live vendor qualification.

### 2026-09-08 — feat(distribution): generate projections, synchronize build manifests, and stage coherent cutover (phase-09)

- Synchronized all seven target projections, `.evcrate/registry.json`, `.evcrate/build-manifest-*.json`, and the 29-file `ADVISOR_CONTROLLER_FILES` closure (`npm run distribute:check`, `npm run release:check`, and Linux network-namespace unpack tests passed).

### 2026-09-08 — feat(advisor): integrate cooperative V2 mentoring gates across commands and harnesses (phase-08)

- Added the `evcrate-advisor-checkpoint/v2` dispatcher across 16 canonical commands with four explicit dispositions, durable 3-correction `needs_human` blocking, and `TARGET_MENTORING_CAPABILITIES` (`279/279` fixture tests passed).

### 2026-09-08 — feat(advisor): add sanitized audit history and outcome review tools (phase-07)

- Added bounded `$HOME/.evcrate/advisor-history/...` execution/outcome records (128 KiB / 64 KiB), CAS settlement, sanitized `evcrate-advisor history list|show|export|prune` tools, and expanded the closure to 29 files (`204/204` controller tests passed).

### 2026-09-08 — feat(advisor): add durable task and correction gates (phase-06)

- Added 64 KiB task state, Git/file baseline checks, short locks, atomic CAS writes, and three-failure `needs_human` blocking across 25 closure files (`185/185` controller tests passed).

### 2026-09-08 — feat(advisor): add bounded primary retry and one-shot backup orchestration (phase-05)

- Added sequential retry state machine (up to 4 primary launches with 10/20/30s backoff, one-shot backup, executable identity recheck; `140/140` controller tests passed).

### 2026-09-08 — feat(advisor): package canonical mentoring brief and preserve structured V2 advice (phase-04)

- Established `brief-contract.md` -> `runtime-brief.generated.cjs` (`ADVISOR_BUILD_IDENTITY`), shared `formatMentorPrompt`, strict 7-field JSON advice parsing (`contracts-v2.cjs`), and `validateEnvelopeV2` (`118/118` controller tests passed).

### 2026-09-08 — feat(advisor): qualify adapters, enforce strict terminal parsing, and adapt generation limits (phase-03)

- Qualified Claude, Pi, OMP, and Codex adapter terminal parsing, probe timeouts vs bounded indefinite generation mode (`resolveInvocationLimits`), and strict rejection of disallowed side effects.
## Current unresolved questions

- Confirm whether this docs-facing changelog should remain the package's phase mirror when a separate release authority is introduced.
- Reconcile the historical 255/255 and 241/241 totals only if release documentation needs one aggregate denominator; do not infer a new total from those records.
- Decide where future source enforcement should validate the documented `cmd` prefix without renaming existing canonical resources.
