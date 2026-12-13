---
title: "Persistent Orca delegation backend"
description: "Select Orca once per workspace and route every EVCrate delegate through it without changing native defaults."
status: superseded
priority: P2
effort: 20h
branch: develop
tags: [feature, orchestration, orca, omp, claude, antigravity]
created: 2026-11-28
---

# Persistent Orca delegation backend

Superseded by plans/261212-1033-native-rollback-and-orca-coordinator-bot/plan.md (2026-12-12).

**Historical plan.** The admission record, digest, and prequalification gates below were superseded. For current setup and worker behavior, use the [installed-policy source](../../.evcrate/source/.claude/workflows/orchestration-protocol.md) and [architecture notes](../../docs/system-architecture.md#workspace-delegation-mode).

**Repository implementation approved; live qualification deferred.** [Initial independent challenge](./reports/evc-code-reviewer-plan-261128-2307-orca-delegation-backend.md) and [targeted follow-up](./reports/evc-code-reviewer-followup-261128-2307-orca-delegation-backend.md) remain the plan review record. The H2 isolated recovery probe and other live acceptance are not rollout approvals or implementation checks.

## Outcome and architecture

Select Orca once per workspace and route every EVCrate delegate through it without changing native defaults. The coordinator can do its own work inline; a deliberate inline path is not a substitute for a required independent delegate. The owner-controlled `<project-root>/.evcrate/orchestration.json` is the only mode setting: absent or `{"mode":"native"}` → existing native behavior; `{"mode":"orca"}` → Orca only; unsafe, inaccessible or malformed → block delegation. No HOME, environment, command or role override.

`Selected workspace → read-only selector → canonical AGENTS + orchestration protocol → native host OR qualified Orca worker → verified terminal evidence → dependent work`. Resolve from the selected coordinator workspace, not the installation or worker CWD. Re-read before dispatch; in-flight work keeps its backend and identity. Qualification comes from trusted operator admission of exact candidate/profile/role evidence, rechecked on each dispatch and reacquired from the admitted host context after restart. Workspace assertions, worker text, stale records and effective bypass are not admission. Orca owns wakes and worker lifecycle; EVCrate retains the dependency and evidence decision. Yielding for a wake is not completion. No fallback or automatic retry.

EVCrate role ≠ Orca harness ID. Deliver the compatible role body and exact task, permissions, write ownership and evidence contract; workers execute directly, never delegate again. Use the same worktree for admitted read-only work; concurrent writers require individually qualified child worktrees and disjoint writable ownership. Antigravity Orca launches pin exact models by work class; native model mappings and overrides stay unchanged.

Before a worker can write, reserve its scope and record a recoverable prelaunch intent against native Orca Run/Task IDs. A lost receipt, including before any Dispatch ID arrives, never frees an active portable claim or permits reassigning the scope. Carry the hold through session loss and changes to the workspace switch; use existing Orca observations and operator reconciliation, not a new task engine or an exactly-once claim.

Architecture baseline: [one-shot control plane and seven existing projections](../../docs/system-architecture.md#1-system-shape), [single instruction authority](../../docs/system-architecture.md#instruction-authority-and-native-delivery), [owner/path checks](../../docs/code-standards.md#filesystem-locking-and-transaction-standards). Hybrid dispatch is rejected; no architecture-doc edit in this authoring assignment. The existing reminder must say not to delegate if installed policy/preflight is unavailable; it is not a tool guard. Profiles without observed policy delivery and blocked-path behavior are unqualified; simultaneous loss of all channels is not guaranteed safe.

## Phases and ownership

| Phase | Pending effort | Exit gate |
| --- | ---: | --- |
| [01 — Workspace mode](./phase-01-workspace-mode.md) | 3h | Strict read-only selector; safe absence is not an ownership or qualification decision |
| [02 — Instruction and projection cutover](./phase-02-instruction-cutover.md) | 6h | Audit dispatch and caller re-entry, including `take`; preserve native behavior and fail closed in delivered delegation guidance |
| [03 — Worker, model and completion contract](./phase-03-worker-contract.md) | 4h | Specify trusted admission, exact launch model, native wake, recoverable intent and terminal ownership barrier |
| [04 — Integration and real-host acceptance](./phase-04-runtime-acceptance.md) | 7h | Verify rebuilt candidate, then qualify admission, recovery and all mandatory worker tuples before separate OMP + Claude live acceptance |

DAG: `resolve-workspace-mode` → `migrate-delegation-guidance` → `define-orca-worker-contract` → `verify-orca-projections` → `qualify-orca-workers` → {`accept-omp-coordinator`, `accept-claude-coordinator`} → `close-orca-delivery`. Worker qualification owns both hosts' mandatory matrix, trusted profile admission and isolated recovery prerequisites, not ordinary-turn host acceptance. Both host runs require that gate; neither depends on the other's result. One integration owner after source writers settle; serialize live hosts if sharing Orca. Phase fences own literal write paths; no protected planning-helper edits.

## Acceptance and rollback

- Local: compile the TS generator, regenerate registry/manifests and existing seven projections, then typecheck the emitted OMP runtime. Bind that result, selector/reminder/caller/adapter checks and live sessions to one candidate identity. Local checks do not qualify a host.
- Live: before either host's persistence exercise, require exact qualified scout, real tester and reviewer tuples, including separately admitted alternatives. Set Orca once per workspace; use ordinary prompts without backend instructions, including fresh sessions and supported compaction. Capture complete native and Orca traces; verify mixed-harness role preservation and isolated writable fan-out.
- Controls: absent and explicit native preserve native behavior outside an unsettled Orca scope. Invalid config, unreadable preflight, unqualified tuple or unknown outcome block without fallback, re-entry, dependent launch or duplicates. Only verified product/test failure follows the owning route's authorized debug/fix/retest policy. Test forged/replaced qualification, already-bypass rejection, policy loss including OMP after compaction, and lost start before ID across restart and attempted rollback. Restore native or remove the file only after accounting for outstanding Orca work; no automatic merge, install, permission changes or publication.

## Evidence and remaining gates

- [Brainstorm](../reports/brainstorm-261128-1326-orca-worker-integration.md) and native OMP scout identified the persistence gap and dispatch conflicts; this is not a trace-backed diagnosis of every reported missed turn. Inspected canonical/target inputs, current package scripts and version-matched Orca guide/help; no worker launched in this assignment.
- Supplied Orca Flash scout: `task_b34bae205e06` / `ctx_5ddcc3439309`. Supplied earlier Neon success, plus the brainstorm's documented read-only Neon receipt `ctx_2d32d7b4b455` (do not assume two independent Neon runs). Phase 03 records limits; Phase 04 qualifies new candidate. Neither writable workers nor Claude repeat-turn behavior are qualified.
- Review dispositions: **H1** trusted admission and live rechecks ([03](./phase-03-worker-contract.md#trusted-tuple-admission), [04](./phase-04-runtime-acceptance.md#qualify-orca-workers--operator-with-verification-owner)); **H2** recovery contract and probe ordering are specified ([03](./phase-03-worker-contract.md#recoverable-launch-intent-and-ownership), [04](./phase-04-runtime-acceptance.md#qualify-orca-workers--operator-with-verification-owner)); **H3** `take` ownership and re-entry cutover ([02](./phase-02-instruction-cutover.md)); **M1** emitted-runtime check order; **M2** mandatory true tester/reviewer tuples; **M3** denial on missing policy with trace-visible limits ([04](./phase-04-runtime-acceptance.md) for M1–M3). Follow-up found H2's original order unsafe; the coordinator moved recovery proof ahead of other writers, but no additional review was available. H2 remains an execution blocker until the probe passes; remaining findings have design corrections only, not runtime evidence.
- Exact overlap: [scout/vision brainstorm](../reports/brainstorm-261109-1729-scout-and-vision-techniques.md), not an execution dependency. It proposes edits to the same scout guidance, Codex override and adapter assertion; serialize any future work and reconcile mode-specific behavior. No other active execution dependency established.
- **Remaining evidence blockers:** Orca CLI 1.4.281 help documents precreated Run/Task IDs and targeted lookup, but does not establish complete, exact no-ID recovery across coordinator loss and restart. The operator/verification owner must prove it and trusted fresh-session admission on the exact profiles before enabling writable qualification; if unsupported, keep the affected tuples and host acceptance blocked. Real tool traces, post-compaction policy delivery, ordinary OMP/Claude persistence, effective models/restrictions, writable isolation and hook coexistence still require same-candidate observations. No all-harness or platform parity claim.

See the [local verification record](./reports/local-verification.md) for implementation checks and the distinction between development work and host qualification.
